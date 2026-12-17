import { createHash, randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { CurrencyCode, Money } from '@/core/fintech/money';
import { WithdrawalStateMachine, WithdrawalStatus } from '@/core/fintech/state-machines';
import { LedgerService } from '@/modules/ledger/ledger-service';
import { validateAngolanIBAN, sanitizeIBAN } from '@/core/fintech/iban-ao';

export interface WithdrawalMethodRecord {
  id: string;
  userId: string;
  methodType: string;
  accountNumber: string;
  bankName: string;
  holderName: string;
  isVerified: boolean;
  createdAt: string;
}

export interface WithdrawalRecord {
  id: string;
  userId: string;
  withdrawalMethodId: string;
  amountMinor: bigint;
  currency: CurrencyCode;
  status: WithdrawalStatus;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  payoutReference?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
  method?: {
    bankName: string;
    accountNumber: string;
    holderName: string;
  };
}

export type WithdrawalSpeed = 'STANDARD' | 'EXPRESS';

export interface WithdrawalPayoutBreakdown {
  speed: WithdrawalSpeed;
  grossAmountMinor: bigint;
  feePercent: number;
  feeMinor: bigint;
  netPayoutMinor: bigint;
  etaLabel: string;
}

export interface RequestWithdrawalInput {
  withdrawalMethodId: string;
  amountMinor: bigint;
  currency: CurrencyCode;
  speed?: WithdrawalSpeed;
  idempotencyKey?: string;
}

export interface CreateWithdrawalMethodInput {
  methodType?: string;
  accountNumber: string;
  bankName: string;
  holderName: string;
}

export class WithdrawalService {
  private client: SupabaseClient;
  // Per-user in-memory serialization lock for concurrent requests
  private static userLocks: Map<string, Promise<unknown>> = new Map();

  // Minimum withdrawal thresholds
  static readonly MINIMUM_WITHDRAWAL_MINOR: Record<CurrencyCode, bigint> = {
    AOA: 500000n, // 5,000.00 AOA
    USD: 1000n,   // 10.00 USD
    EUR: 1000n,   // 10.00 EUR
    BRL: 5000n,   // 50.00 BRL
  };

  static readonly EXPRESS_FEE_PERCENT = 3;

  /**
   * Computes exact gross, fee (3% for EXPRESS, 0% for STANDARD), and net payout in minor units.
   */
  static calculatePayoutBreakdown(
    grossAmountMinor: bigint,
    speed: WithdrawalSpeed = 'STANDARD'
  ): WithdrawalPayoutBreakdown {
    if (speed === 'EXPRESS') {
      const feeMinor = (grossAmountMinor * BigInt(WithdrawalService.EXPRESS_FEE_PERCENT)) / 100n;
      const netPayoutMinor = grossAmountMinor - feeMinor;
      return {
        speed: 'EXPRESS',
        grossAmountMinor,
        feePercent: WithdrawalService.EXPRESS_FEE_PERCENT,
        feeMinor,
        netPayoutMinor,
        etaLabel: 'Mesmo dia / até 24h (Prioridade)',
      };
    }

    return {
      speed: 'STANDARD',
      grossAmountMinor,
      feePercent: 0,
      feeMinor: 0n,
      netPayoutMinor: grossAmountMinor,
      etaLabel: '3 a 5 dias úteis',
    };
  }

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  /**
   * Serializes execution for a specific user to prevent race conditions on balance.
   */
  private async withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const currentLock = WithdrawalService.userLocks.get(userId) || Promise.resolve();
    let releaseLock: () => void = () => {};

    const nextLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    WithdrawalService.userLocks.set(userId, nextLock);

    try {
      await currentLock;
      return await fn();
    } finally {
      releaseLock();
      if (WithdrawalService.userLocks.get(userId) === nextLock) {
        WithdrawalService.userLocks.delete(userId);
      }
    }
  }

  /**
   * Retrieves withdrawal history for a user.
   */
  async getUserWithdrawals(userId: string): Promise<WithdrawalRecord[]> {
    const { data, error } = await this.client
      .from('withdrawals')
      .select('*, withdrawal_methods(bank_name, account_number, holder_name)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !data) return [];

    return data.map((item) => ({
      id: item.id,
      userId: item.user_id,
      withdrawalMethodId: item.withdrawal_method_id,
      amountMinor: BigInt(item.amount_minor),
      currency: item.currency as CurrencyCode,
      status: item.status as WithdrawalStatus,
      reviewedBy: item.reviewed_by,
      reviewedAt: item.reviewed_at,
      payoutReference: item.payout_reference,
      rejectionReason: item.rejection_reason,
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      method: item.withdrawal_methods
        ? {
            bankName: item.withdrawal_methods.bank_name,
            accountNumber: item.withdrawal_methods.account_number,
            holderName: item.withdrawal_methods.holder_name,
          }
        : undefined,
    }));
  }

  /**
   * Retrieves registered payout methods for a user.
   */
  async getUserWithdrawalMethods(userId: string): Promise<WithdrawalMethodRecord[]> {
    const { data, error } = await this.client
      .from('withdrawal_methods')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !data) return [];

    return data.map((item) => ({
      id: item.id,
      userId: item.user_id,
      methodType: item.method_type,
      accountNumber: item.account_number,
      bankName: item.bank_name,
      holderName: item.holder_name,
      isVerified: item.is_verified,
      createdAt: item.created_at,
    }));
  }

  /**
   * Registers a new payout method (IBAN Angola).
   */
  async createWithdrawalMethod(
    userId: string,
    input: CreateWithdrawalMethodInput
  ): Promise<WithdrawalMethodRecord> {
    if (!input.accountNumber || input.accountNumber.trim().length < 5) {
      throw new Error('INVALID_ACCOUNT_NUMBER: Número de conta ou IBAN inválido');
    }
    if (!input.bankName || input.bankName.trim().length < 2) {
      throw new Error('INVALID_BANK_NAME: Nome do banco obrigatório');
    }
    if (!input.holderName || input.holderName.trim().length < 2) {
      throw new Error('INVALID_HOLDER_NAME: Titular da conta obrigatório');
    }

    const methodType = input.methodType || 'IBAN_AO';
    let savedAccountNumber = input.accountNumber.trim();
    let detectedBankName = input.bankName.trim();

    // Validação formal de IBAN Angolano (AO06)
    if (methodType === 'IBAN_AO' || sanitizeIBAN(input.accountNumber).startsWith('AO')) {
      const ibanCheck = validateAngolanIBAN(input.accountNumber);
      if (!ibanCheck.isValid) {
        throw new Error(`INVALID_IBAN_AO: ${ibanCheck.errorMessage || 'IBAN angolano inválido'}`);
      }
      savedAccountNumber = ibanCheck.ibanFormatted;
      if (ibanCheck.bankName) {
        detectedBankName = `${detectedBankName} (${ibanCheck.bankName})`;
      }
    }

    const { data, error } = await this.client
      .from('withdrawal_methods')
      .insert({
        user_id: userId,
        method_type: methodType,
        account_number: savedAccountNumber,
        bank_name: detectedBankName,
        holder_name: input.holderName.trim(),
        is_verified: true,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao cadastrar método de saque: ${error?.message || 'Erro'}`);
    }

    return {
      id: data.id,
      userId: data.user_id,
      methodType: data.method_type,
      accountNumber: data.account_number,
      bankName: data.bank_name,
      holderName: data.holder_name,
      isVerified: data.is_verified,
      createdAt: data.created_at,
    };
  }

  /**
   * Requests a withdrawal with strict balance lock and double-entry ledger hold.
   * Concurrency Lock: Prevents double-withdrawal race condition.
   */
  async requestWithdrawal(
    userId: string,
    input: RequestWithdrawalInput
  ): Promise<WithdrawalRecord> {
    return this.withUserLock(userId, async () => {
      const minMinor = WithdrawalService.MINIMUM_WITHDRAWAL_MINOR[input.currency] || 500000n;
      if (input.amountMinor < minMinor) {
        const minMoney = Money.fromMinor(minMinor, input.currency);
        throw new Error(
          `MINIMUM_WITHDRAWAL_NOT_MET: O valor mínimo para saque é de ${minMoney.toMajorString()} ${input.currency}`
        );
      }

      // Caminho oficial atómico PostgreSQL (Bloco 2 / P1)
      if (typeof this.client.rpc === 'function') {
        const speed: WithdrawalSpeed = input.speed === 'EXPRESS' ? 'EXPRESS' : 'STANDARD';
        const idempotencyKey =
          typeof input.idempotencyKey === 'string' && input.idempotencyKey.trim().length >= 8
            ? input.idempotencyKey.trim()
            : `wth_${randomUUID()}`;
        const requestHash = createHash('sha256')
          .update(
            JSON.stringify({
              op: 'REQUEST_WITHDRAWAL_V1',
              userId,
              withdrawalMethodId: input.withdrawalMethodId,
              amountMinor: input.amountMinor.toString(),
              currency: input.currency,
              speed,
            })
          )
          .digest('hex');

        const { data, error } = await this.client.rpc('request_withdrawal_atomic', {
          p_user_id: userId,
          p_withdrawal_method_id: input.withdrawalMethodId,
          p_amount_minor: Number(input.amountMinor),
          p_currency: input.currency,
          p_speed: speed,
          p_idempotency_key: idempotencyKey,
          p_request_hash: requestHash,
        });
        if (error) {
          throw new Error(`Falha ao registrar solicitação de saque: ${error.message}`);
        }
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
        if (!row || typeof row.outcome !== 'string') {
          throw new Error('Falha ao registrar solicitação de saque: resposta inválida da RPC.');
        }
        switch (row.outcome) {
          case 'REQUESTED':
          case 'ALREADY_REQUESTED':
            return {
              id: String(row.withdrawal_id),
              userId,
              withdrawalMethodId: input.withdrawalMethodId,
              amountMinor: BigInt(String(row.net_payout_minor)),
              currency: String(row.currency) as CurrencyCode,
              status: String(row.status) as WithdrawalStatus,
              reviewedBy: null,
              reviewedAt: null,
              payoutReference: speed === 'EXPRESS' ? 'EXPRESS_24H_3PCT' : null,
              rejectionReason: null,
              createdAt: String(row.created_at),
              updatedAt: String(row.updated_at),
              method: {
                bankName: String(row.bank_name || ''),
                accountNumber: String(row.account_number || ''),
                holderName: String(row.holder_name || ''),
              },
            };
          case 'MINIMUM_NOT_MET': {
            const minMoney = Money.fromMinor(minMinor, input.currency);
            throw new Error(
              `MINIMUM_WITHDRAWAL_NOT_MET: O valor mínimo para saque é de ${minMoney.toMajorString()} ${input.currency}`
            );
          }
          case 'METHOD_NOT_FOUND':
            throw new Error('METHOD_NOT_FOUND: Método de saque não encontrado ou não pertence ao usuário');
          case 'CREATOR_ACCOUNT_NOT_FOUND':
          case 'INSUFFICIENT_BALANCE': {
            const requestedMoney = Money.fromMinor(input.amountMinor, input.currency);
            const availMoney = Money.fromMinor(BigInt(String(row.available_before_minor ?? 0)), input.currency);
            throw new Error(
              `INSUFFICIENT_FUNDS: Saldo disponível insuficiente (${availMoney.toMajorString()} < ${requestedMoney.toMajorString()} ${input.currency})`
            );
          }
          case 'IDEMPOTENCY_CONFLICT':
            throw new Error('IDEMPOTENCY_CONFLICT: Chave de idempotência já utilizada para outro saque.');
          default:
            throw new Error('INVALID_REQUEST: Solicitação de saque inválida.');
        }
      }

      // 1. Verify withdrawal method belongs to user
      const { data: method, error: methodError } = await this.client
        .from('withdrawal_methods')
        .select('id, user_id, bank_name, account_number, holder_name')
        .eq('id', input.withdrawalMethodId)
        .maybeSingle();

      if (methodError || !method || method.user_id !== userId) {
        throw new Error('METHOD_NOT_FOUND: Método de saque não encontrado ou não pertence ao usuário');
      }

      // 2. Compute available balance under lock
      const ledgerService = new LedgerService(this.client);
      const balance = await ledgerService.getUserBalanceSummary(userId, input.currency);

      if (balance.availableAmountMinor < input.amountMinor) {
        const requestedMoney = Money.fromMinor(input.amountMinor, input.currency);
        throw new Error(
          `INSUFFICIENT_FUNDS: Saldo disponível insuficiente (${balance.availableAmount} < ${requestedMoney.toMajorString()} ${input.currency})`
        );
      }

      const speed: WithdrawalSpeed = input.speed === 'EXPRESS' ? 'EXPRESS' : 'STANDARD';
      const breakdown = WithdrawalService.calculatePayoutBreakdown(input.amountMinor, speed);

      // 3. Insert withdrawal request
      const { data: withdrawal, error: wthError } = await this.client
        .from('withdrawals')
        .insert({
          user_id: userId,
          withdrawal_method_id: input.withdrawalMethodId,
          amount_minor: breakdown.netPayoutMinor.toString(),
          currency: input.currency,
          status: 'REQUESTED',
          payout_reference: speed === 'EXPRESS' ? 'EXPRESS_24H_3PCT' : null,
        })
        .select('*')
        .single();

      if (wthError || !withdrawal) {
        throw new Error(`Falha ao registrar solicitação de saque: ${wthError?.message || 'Erro'}`);
      }

      // 4. Record Double-Entry Ledger Hold (INV-005, INV-006)
      // STANDARD: Debit User -> Credit WITHDRAWAL_ESCROW (100%)
      // EXPRESS:  Debit User (100%) -> Credit WITHDRAWAL_ESCROW (97%) + Credit PLATFORM_REVENUE (3% fee)
      const userAccount = await this.getOrCreateAccount(userId, 'SELLER_RECEIVABLE', input.currency);
      const escrowAccount = await this.getOrCreateAccount(null, 'WITHDRAWAL_ESCROW', input.currency);
      const platformAccount =
        breakdown.feeMinor > 0n
          ? await this.getOrCreateAccount(null, 'PLATFORM_REVENUE', input.currency)
          : null;

      const { data: txRecord } = await this.client
        .from('ledger_transactions')
        .insert({
          reference_id: withdrawal.id,
          transaction_type: 'WITHDRAWAL_HOLD',
          description:
            speed === 'EXPRESS'
              ? `Saque Expresso 24h #${withdrawal.id} (taxa antecipação 3%)`
              : `Retenção para solicitação de saque #${withdrawal.id}`,
          currency: input.currency,
        })
        .select('id')
        .single();

      if (txRecord) {
        const entries = [
          {
            transaction_id: txRecord.id,
            account_id: userAccount.id,
            direction: 'DEBIT',
            amount_minor: input.amountMinor.toString(),
          },
          {
            transaction_id: txRecord.id,
            account_id: escrowAccount.id,
            direction: 'CREDIT',
            amount_minor: breakdown.netPayoutMinor.toString(),
          },
        ];

        if (platformAccount && breakdown.feeMinor > 0n) {
          entries.push({
            transaction_id: txRecord.id,
            account_id: platformAccount.id,
            direction: 'CREDIT',
            amount_minor: breakdown.feeMinor.toString(),
          });
        }

        await this.client.from('ledger_entries').insert(entries);
      }

      // 5. Audit Log
      await this.client.from('audit_logs').insert({
        actor_id: userId,
        actor_role: 'CREATOR',
        action: speed === 'EXPRESS' ? 'EXPRESS_WITHDRAWAL_REQUESTED' : 'WITHDRAWAL_REQUESTED',
        entity: 'withdrawals',
        entity_id: withdrawal.id,
        request_id: `wth_${Date.now()}`,
        reason:
          speed === 'EXPRESS'
            ? `Saque Expresso 24h: bruto ${input.amountMinor}, taxa 3% (${breakdown.feeMinor}), líquido ${breakdown.netPayoutMinor} ${input.currency}`
            : `Solicitação de saque de ${input.amountMinor} ${input.currency}`,
      });

      return {
        id: withdrawal.id,
        userId: withdrawal.user_id,
        withdrawalMethodId: withdrawal.withdrawal_method_id,
        amountMinor: BigInt(withdrawal.amount_minor),
        currency: withdrawal.currency as CurrencyCode,
        status: withdrawal.status as WithdrawalStatus,
        reviewedBy: null,
        reviewedAt: null,
        payoutReference: null,
        rejectionReason: null,
        createdAt: withdrawal.created_at,
        updatedAt: withdrawal.updated_at,
        method: {
          bankName: method.bank_name,
          accountNumber: method.account_number,
          holderName: method.holder_name,
        },
      };
    });
  }

  /**
   * Approves a withdrawal (Operator / Finance action).
   */
  async approveWithdrawal(withdrawalId: string, reviewerId: string): Promise<void> {
    const { data: wth } = await this.client
      .from('withdrawals')
      .select('id, status')
      .eq('id', withdrawalId)
      .maybeSingle();

    if (!wth) throw new Error('WITHDRAWAL_NOT_FOUND: Saque não localizado');

    const nextStatus = WithdrawalStateMachine.transition(wth.status as WithdrawalStatus, 'APPROVED');

    await this.client
      .from('withdrawals')
      .update({
        status: nextStatus,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', withdrawalId);

    await this.client.from('audit_logs').insert({
      actor_id: reviewerId,
      actor_role: 'FINANCE',
      action: 'WITHDRAWAL_APPROVED',
      entity: 'withdrawals',
      entity_id: withdrawalId,
      request_id: `appr_${Date.now()}`,
      reason: 'Aprovação de saque pela equipe financeira',
    });
  }

  /**
   * Rejects a withdrawal and executes double-entry ledger reversal.
   * Funds are restored back to the user's available balance.
   */
  async rejectWithdrawal(
    withdrawalId: string,
    reason: string,
    reviewerId: string
  ): Promise<void> {
    if (typeof this.client.rpc === 'function') {
      const { data, error } = await this.client.rpc('reject_withdrawal_atomic', {
        p_withdrawal_id: withdrawalId,
        p_reviewer_id: reviewerId,
        p_reason: reason,
      });
      if (error) throw new Error(`Falha ao rejeitar saque: ${error.message}`);
      const row = (Array.isArray(data) ? data[0] : data) as { outcome?: string } | null;
      if (row?.outcome === 'WITHDRAWAL_NOT_FOUND') {
        throw new Error('WITHDRAWAL_NOT_FOUND: Saque não localizado');
      }
      if (row?.outcome === 'INVALID_TRANSITION') {
        throw new Error('INVALID_STATE_TRANSITION: Transição inválida para rejeição de saque');
      }
      return;
    }
    const { data: wth } = await this.client
      .from('withdrawals')
      .select('id, user_id, amount_minor, currency, status')
      .eq('id', withdrawalId)
      .maybeSingle();

    if (!wth) throw new Error('WITHDRAWAL_NOT_FOUND: Saque não localizado');

    const nextStatus = WithdrawalStateMachine.transition(wth.status as WithdrawalStatus, 'REJECTED');

    await this.client
      .from('withdrawals')
      .update({
        status: nextStatus,
        rejection_reason: reason,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', withdrawalId);

    // Ledger Reversal: Debit Escrow -> Credit User SELLER_RECEIVABLE
    const userAccount = await this.getOrCreateAccount(wth.user_id, 'SELLER_RECEIVABLE', wth.currency);
    const escrowAccount = await this.getOrCreateAccount(null, 'WITHDRAWAL_ESCROW', wth.currency);

    const { data: txRecord } = await this.client
      .from('ledger_transactions')
      .insert({
        reference_id: withdrawalId,
        transaction_type: 'WITHDRAWAL_REVERSAL',
        description: `Estorno de saque rejeitado #${withdrawalId}: ${reason}`,
        currency: wth.currency,
      })
      .select('id')
      .single();

    if (txRecord) {
      await this.client.from('ledger_entries').insert([
        {
          transaction_id: txRecord.id,
          account_id: escrowAccount.id,
          direction: 'DEBIT',
          amount_minor: wth.amount_minor,
        },
        {
          transaction_id: txRecord.id,
          account_id: userAccount.id,
          direction: 'CREDIT',
          amount_minor: wth.amount_minor,
        },
      ]);
    }

    await this.client.from('audit_logs').insert({
      actor_id: reviewerId,
      actor_role: 'FINANCE',
      action: 'WITHDRAWAL_REJECTED',
      entity: 'withdrawals',
      entity_id: withdrawalId,
      request_id: `rej_${Date.now()}`,
      reason,
    });
  }

  /**
   * Finalizes a withdrawal marking it as PAID with bank transfer reference.
   */
  async finalizePaidWithdrawal(
    withdrawalId: string,
    payoutReference: string,
    reviewerId: string
  ): Promise<void> {
    if (typeof this.client.rpc === 'function') {
      const { data, error } = await this.client.rpc('finalize_paid_withdrawal_atomic', {
        p_withdrawal_id: withdrawalId,
        p_reviewer_id: reviewerId,
        p_payout_reference: payoutReference,
      });
      if (error) throw new Error(`Falha ao liquidar saque: ${error.message}`);
      const row = (Array.isArray(data) ? data[0] : data) as { outcome?: string } | null;
      if (row?.outcome === 'WITHDRAWAL_NOT_FOUND') {
        throw new Error('WITHDRAWAL_NOT_FOUND: Saque não localizado');
      }
      if (row?.outcome === 'INVALID_TRANSITION') {
        throw new Error('INVALID_STATE_TRANSITION: Transição inválida para liquidação de saque');
      }
      return;
    }
    const { data: wth } = await this.client
      .from('withdrawals')
      .select('id, user_id, amount_minor, currency, status')
      .eq('id', withdrawalId)
      .maybeSingle();

    if (!wth) throw new Error('WITHDRAWAL_NOT_FOUND: Saque não localizado');

    let current = wth.status as WithdrawalStatus;
    if (current === 'APPROVED') {
      current = WithdrawalStateMachine.transition(current, 'PROCESSING');
    }
    const nextStatus = WithdrawalStateMachine.transition(current, 'PAID');

    await this.client
      .from('withdrawals')
      .update({
        status: nextStatus,
        payout_reference: payoutReference,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', withdrawalId);

    // Ledger Release: Debit Escrow -> Credit Cash Settlement
    const escrowAccount = await this.getOrCreateAccount(null, 'WITHDRAWAL_ESCROW', wth.currency);
    const cashAccount = await this.getOrCreateAccount(null, 'CASH_SETTLEMENT', wth.currency);

    const { data: txRecord } = await this.client
      .from('ledger_transactions')
      .insert({
        reference_id: withdrawalId,
        transaction_type: 'WITHDRAWAL_RELEASE',
        description: `Liquidação bancária de saque #${withdrawalId} (Ref: ${payoutReference})`,
        currency: wth.currency,
      })
      .select('id')
      .single();

    if (txRecord) {
      await this.client.from('ledger_entries').insert([
        {
          transaction_id: txRecord.id,
          account_id: escrowAccount.id,
          direction: 'DEBIT',
          amount_minor: wth.amount_minor,
        },
        {
          transaction_id: txRecord.id,
          account_id: cashAccount.id,
          direction: 'CREDIT',
          amount_minor: wth.amount_minor,
        },
      ]);
    }

    await this.client.from('audit_logs').insert({
      actor_id: reviewerId,
      actor_role: 'FINANCE',
      action: 'WITHDRAWAL_PAID',
      entity: 'withdrawals',
      entity_id: withdrawalId,
      request_id: `paid_${Date.now()}`,
      reason: `Transferência bancária liquidada com referência ${payoutReference}`,
    });
  }

  private async getOrCreateAccount(
    ownerId: string | null,
    accountType: string,
    currency: string
  ): Promise<{ id: string }> {
    let query = this.client
      .from('ledger_accounts')
      .select('id')
      .eq('account_type', accountType)
      .eq('currency', currency);

    if (ownerId) {
      query = query.eq('owner_id', ownerId);
    } else {
      query = query.is('owner_id', null);
    }

    const { data: existing } = await query.maybeSingle();
    if (existing) return existing;

    const { data: created, error } = await this.client
      .from('ledger_accounts')
      .insert({
        owner_id: ownerId,
        account_type: accountType,
        currency,
      })
      .select('id')
      .single();

    if (error || !created) {
      throw new Error(`Falha ao inicializar conta no ledger: ${error?.message || 'Erro'}`);
    }

    return created;
  }
}
