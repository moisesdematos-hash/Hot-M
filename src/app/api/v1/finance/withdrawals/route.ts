import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { WithdrawalService } from '@/modules/withdrawals/withdrawal-service';
import { CurrencyCode, Money } from '@/core/fintech/money';
import { validateAngolanKyc } from '@/core/fintech/kyc-ao';

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get('scope');

    if (scope === 'admin') {
      const hasAdminRole = session.roles.some((r) =>
        ['FINANCE', 'ADMIN', 'SUPER_ADMIN'].includes(r)
      );
      if (!hasAdminRole) {
        return NextResponse.json(
          { error: 'Acesso negado: Requer privilégios de FINANCE ou ADMIN' },
          { status: 403 }
        );
      }

      const adminDb = getAdminOrFallbackClient(supabase);
      const { data, error } = await adminDb
        .from('withdrawals')
        .select(
          'id, user_id, currency, amount_minor, status, payout_reference, rejection_reason, created_at, updated_at, withdrawal_methods(bank_name, account_number, holder_name)'
        )
        .order('created_at', { ascending: false })
        .limit(60);

      if (error) {
        return NextResponse.json({ error: `Erro ao listar saques globais: ${error.message}` }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        withdrawals: (data || []).map((w) => {
          const minor = BigInt(String(w.amount_minor || 0));
          const cur = (w.currency || 'AOA') as CurrencyCode;
          const rawMethod = Array.isArray(w.withdrawal_methods)
            ? w.withdrawal_methods[0]
            : w.withdrawal_methods;
          const m = rawMethod as
            | { bank_name?: string; account_number?: string; holder_name?: string }
            | null
            | undefined;
          return {
            id: w.id,
            userId: w.user_id,
            currency: cur,
            amountMinor: minor.toString(),
            amount: Money.fromMinor(minor, cur).toMajorString(),
            status: w.status,
            referenceCode: w.payout_reference,
            payoutReference: w.payout_reference,
            rejectionReason: w.rejection_reason,
            requestedAt: w.created_at,
            processedAt: w.updated_at,
            method: m
              ? {
                  bank_name: m.bank_name,
                  account_number: m.account_number,
                  holder_name: m.holder_name,
                }
              : null,
          };
        }),
      });
    }

    const withdrawalService = new WithdrawalService(supabase);
    const withdrawals = await withdrawalService.getUserWithdrawals(session.id);

    return NextResponse.json({
      success: true,
      withdrawals: withdrawals.map((w) => ({
        ...w,
        amountMinor: w.amountMinor.toString(),
        amount: Money.fromMinor(w.amountMinor, w.currency).toMajorString(),
      })),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar saques';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    // Compliance KYC Gate (Lei n.º 5/20 BCFT Angola): Creators/Affiliates must verify BI + NIF before withdrawals
    const isAdminExempt = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (!isAdminExempt) {
      const { data: authData } = await supabase.auth.getUser();
      const meta = (authData?.user?.user_metadata || {}) as Record<string, unknown>;
      const kycCheck = validateAngolanKyc({
        kycBiNumber: typeof meta.kyc_bi_number === 'string' ? meta.kyc_bi_number : '',
        kycNif: typeof meta.kyc_nif === 'string' ? meta.kyc_nif : '',
      });
      if (!kycCheck.isValid) {
        return NextResponse.json(
          {
            error:
              'KYC_REQUIRED: Para segurança bancária (Lei n.º 5/20), complete o seu Bilhete de Identidade (BI) e NIF em Meu Perfil antes de solicitar saques.',
          },
          { status: 403 }
        );
      }
    }

    const body = await request.json();
    const { withdrawalMethodId, amount, currency = 'AOA', speed = 'STANDARD' } = body;
    const normalizedSpeed = speed === 'EXPRESS' ? 'EXPRESS' : 'STANDARD';

    if (!withdrawalMethodId || !amount) {
      return NextResponse.json(
        { error: 'Campos withdrawalMethodId e amount são obrigatórios' },
        { status: 400 }
      );
    }

    const money = Money.fromMajor(amount.toString(), currency as CurrencyCode);
    const breakdown = WithdrawalService.calculatePayoutBreakdown(money.amount, normalizedSpeed);

    const withdrawalService = new WithdrawalService(supabase);
    const withdrawal = await withdrawalService.requestWithdrawal(session.id, {
      withdrawalMethodId,
      amountMinor: money.amount,
      currency: currency as CurrencyCode,
      speed: normalizedSpeed,
    });

    return NextResponse.json({
      success: true,
      speed: normalizedSpeed,
      feeAmount: Money.fromMinor(breakdown.feeMinor, currency as CurrencyCode).toMajorString(),
      netPayoutAmount: Money.fromMinor(breakdown.netPayoutMinor, currency as CurrencyCode).toMajorString(),
      withdrawal: {
        ...withdrawal,
        amountMinor: withdrawal.amountMinor.toString(),
        amount: Money.fromMinor(withdrawal.amountMinor, currency as CurrencyCode).toMajorString(),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao solicitar saque';
    const status = message.includes('INSUFFICIENT_FUNDS')
      ? 422
      : message.includes('MINIMUM_WITHDRAWAL')
      ? 400
      : message.includes('NOT_FOUND')
      ? 404
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
