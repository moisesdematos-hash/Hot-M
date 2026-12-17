import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import type { AiPlanTier } from '@/modules/ai-studio/ai-credits-service';

export const dynamic = 'force-dynamic';

type ActivatablePlanId = 'PRO' | 'STUDIO' | 'TOPUP_50' | 'TOPUP_200';

const ALLOWED_PLAN_IDS = new Set<ActivatablePlanId>(['PRO', 'STUDIO', 'TOPUP_50', 'TOPUP_200']);
const PLAN_DISPLAY_NAMES: Record<ActivatablePlanId, string> = {
  PRO: 'HOT-M PRO',
  STUDIO: 'HOT-M Studio & Agência',
  TOPUP_50: 'Recarga Rápida (+50 Créditos)',
  TOPUP_200: 'Pacote Escala (+200 Créditos)',
};
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,160}$/;

type ActivateAiPlanOutcome =
  | 'ACTIVATED'
  | 'ALREADY_ACTIVATED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'PLAN_DOWNGRADE_NOT_ALLOWED'
  | 'INSUFFICIENT_BALANCE'
  | 'CREATOR_ACCOUNT_NOT_FOUND'
  | 'INVALID_REQUEST';

interface ActivateAiPlanRpcRow {
  outcome: ActivateAiPlanOutcome;
  activation_id: string | null;
  ledger_transaction_id: string | null;
  credit_transaction_id: string | null;
  amount_minor: number | string | null;
  currency: string | null;
  credits_granted: number | null;
  available_before_minor: number | string | null;
  available_after_minor: number | string | null;
  balance_credits: number | null;
  plan_tier: AiPlanTier | null;
  monthly_allowance: number | null;
  total_consumed: number | null;
}

const VALID_OUTCOMES = new Set<ActivateAiPlanOutcome>([
  'ACTIVATED',
  'ALREADY_ACTIVATED',
  'IDEMPOTENCY_CONFLICT',
  'PLAN_DOWNGRADE_NOT_ALLOWED',
  'INSUFFICIENT_BALANCE',
  'CREATOR_ACCOUNT_NOT_FOUND',
  'INVALID_REQUEST',
]);

function jsonNoStore(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function computeActivationRequestHash(userId: string, planId: ActivatablePlanId): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        op: 'ACTIVATE_AI_PLAN_V1',
        userId,
        planId,
      })
    )
    .digest('hex');
}

function parseSingleRpcRow(data: unknown): ActivateAiPlanRpcRow | null {
  if (!Array.isArray(data) || data.length !== 1) return null;
  const candidate = data[0];
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const record = candidate as Record<string, unknown>;
  if (typeof record.outcome !== 'string' || !VALID_OUTCOMES.has(record.outcome as ActivateAiPlanOutcome)) {
    return null;
  }
  return record as unknown as ActivateAiPlanRpcRow;
}

function toSafeNonNegativeInt(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(num) && num >= 0 ? num : null;
}

function isValidPlanTier(value: unknown): value is AiPlanTier {
  return value === 'STARTER' || value === 'PRO' || value === 'AGENCY';
}

export async function POST(request: Request) {
  try {
    // 1. Autenticação obrigatória e validação cruzada de sessão
    const supabase = await createServerSupabaseClient();
    const {
      data: { user: authUser },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !authUser) {
      return jsonNoStore({ error: 'Não autenticado.' }, 401);
    }

    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session || session.id !== authUser.id) {
      return jsonNoStore({ error: 'Sessão inválida ou divergente.' }, 401);
    }

    // 2. Parsing estrito de JSON
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonNoStore({ error: 'Corpo JSON inválido.' }, 400);
    }

    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return jsonNoStore({ error: 'Estrutura do pedido inválida.' }, 400);
    }

    const bodyRecord = rawBody as Record<string, unknown>;

    // 3. Validação estrita de planId (ignora quaisquer valores comerciais enviados pelo cliente)
    if (typeof bodyRecord.planId !== 'string') {
      return jsonNoStore({ error: 'Plano ou pacote inválido.' }, 400);
    }

    const normalizedPlanId = bodyRecord.planId.trim().toUpperCase();
    if (!ALLOWED_PLAN_IDS.has(normalizedPlanId as ActivatablePlanId)) {
      return jsonNoStore({ error: 'Plano ou pacote inválido.' }, 400);
    }
    const planId = normalizedPlanId as ActivatablePlanId;

    // 4. Validação obrigatória de chave de idempotência exclusivamente no cabeçalho X-Idempotency-Key
    const rawHeaderKey = request.headers.get('x-idempotency-key');
    const headerKey = typeof rawHeaderKey === 'string' ? rawHeaderKey.trim() : '';
    const rawBodyKey = bodyRecord.idempotencyKey;
    const bodyKey = typeof rawBodyKey === 'string' ? rawBodyKey.trim() : '';

    if (rawBodyKey !== undefined && typeof rawBodyKey !== 'string') {
      return jsonNoStore({ error: 'Chave de idempotência inválida.' }, 400);
    }
    if (headerKey && bodyKey && headerKey !== bodyKey) {
      return jsonNoStore(
        { error: 'Chaves de idempotência divergentes entre cabeçalho e corpo.' },
        400
      );
    }

    const idempotencyKey = headerKey;
    if (
      !idempotencyKey ||
      idempotencyKey.toLowerCase().startsWith('ephemeral:') ||
      !IDEMPOTENCY_KEY_REGEX.test(idempotencyKey)
    ) {
      return jsonNoStore(
        { error: 'Cabeçalho X-Idempotency-Key obrigatório e em formato válido (8 a 160 caracteres).' },
        400
      );
    }

    // 5. Cálculo determinístico de requestHash (sem dados sensíveis)
    const requestHash = computeActivationRequestHash(authUser.id, planId);

    // 6. Execução exclusiva da RPC atómica no servidor (service_role)
    const admin = createAdminSupabaseClient();
    const { data, error: rpcError } = await admin.rpc('activate_ai_plan_atomic', {
      p_user_id: authUser.id,
      p_plan_id: planId,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
      p_metadata: {
        channel: 'BILLING_API_V1',
        authenticatedUserId: authUser.id,
      },
    });

    if (rpcError) {
      return jsonNoStore(
        { error: 'Não foi possível concluir a activação do plano neste momento.' },
        500
      );
    }

    const row = parseSingleRpcRow(data);
    if (!row) {
      return jsonNoStore(
        { error: 'Resposta inválida ao processar activação do plano.' },
        500
      );
    }

    // 7. Mapeamento rigoroso dos 7 outcomes
    switch (row.outcome) {
      case 'ACTIVATED':
      case 'ALREADY_ACTIVATED': {
        if (
          !row.activation_id ||
          !row.ledger_transaction_id ||
          !row.credit_transaction_id ||
          typeof row.credits_granted !== 'number' ||
          typeof row.balance_credits !== 'number' ||
          !isValidPlanTier(row.plan_tier) ||
          typeof row.monthly_allowance !== 'number' ||
          typeof row.total_consumed !== 'number'
        ) {
          return jsonNoStore(
            { error: 'Resposta incompleta ao confirmar activação do plano.' },
            500
          );
        }

        const amountMinor = toSafeNonNegativeInt(row.amount_minor);
        const availableBeforeMinor = toSafeNonNegativeInt(row.available_before_minor);
        const availableAfterMinor = toSafeNonNegativeInt(row.available_after_minor);

        if (
          amountMinor === null ||
          (row.available_before_minor !== null && availableBeforeMinor === null) ||
          (row.available_after_minor !== null && availableAfterMinor === null)
        ) {
          return jsonNoStore(
            { error: 'Resposta financeira inválida ao confirmar activação do plano.' },
            500
          );
        }

        return jsonNoStore(
          {
            success: true,
            outcome: row.outcome,
            activationId: row.activation_id,
            ledgerTransactionId: row.ledger_transaction_id,
            creditTransactionId: row.credit_transaction_id,
            planId,
            planName: PLAN_DISPLAY_NAMES[planId],
            amountMinor,
            currency: row.currency || 'AOA',
            creditsAdded: row.credits_granted,
            availableBeforeMinor,
            availableAfterMinor,
            wallet: {
              userId: authUser.id,
              planTier: row.plan_tier,
              balanceCredits: row.balance_credits,
              monthlyAllowance: row.monthly_allowance,
              totalConsumed: row.total_consumed,
              isUnlimited: false,
            },
          },
          200
        );
      }

      case 'IDEMPOTENCY_CONFLICT':
        return jsonNoStore(
          {
            error: 'Chave de idempotência já utilizada para um pedido diferente.',
            code: 'IDEMPOTENCY_CONFLICT',
          },
          409
        );

      case 'PLAN_DOWNGRADE_NOT_ALLOWED':
        return jsonNoStore(
          {
            error: 'Não é permitido rebaixar o plano AGENCY para PRO através desta activação.',
            code: 'PLAN_DOWNGRADE_NOT_ALLOWED',
          },
          409
        );

      case 'INSUFFICIENT_BALANCE':
        return jsonNoStore(
          {
            error:
              'Saldo disponível em CREATOR_BALANCE (AOA) insuficiente para activar este plano. Utilize pagamento via Multicaixa/PayPal.',
            code: 'INSUFFICIENT_BALANCE',
            amountMinor: toSafeNonNegativeInt(row.amount_minor),
            availableBeforeMinor: toSafeNonNegativeInt(row.available_before_minor),
            currency: row.currency || 'AOA',
          },
          422
        );

      case 'CREATOR_ACCOUNT_NOT_FOUND':
        return jsonNoStore(
          {
            error:
              'Conta financeira CREATOR_BALANCE em AOA não encontrada. Nenhum débito ou crédito foi efectuado.',
            code: 'CREATOR_ACCOUNT_NOT_FOUND',
          },
          422
        );

      case 'INVALID_REQUEST':
        return jsonNoStore(
          {
            error: 'Pedido de activação inválido.',
            code: 'INVALID_REQUEST',
          },
          400
        );

      default:
        return jsonNoStore(
          { error: 'Erro interno ao processar activação do plano.' },
          500
        );
    }
  } catch {
    return jsonNoStore(
      { error: 'Erro interno ao activar plano HOT-M.' },
      500
    );
  }
}
