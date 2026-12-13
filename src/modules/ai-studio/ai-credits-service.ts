import type { SupabaseClient } from '@supabase/supabase-js';

export type AiPlanTier = 'STARTER' | 'PRO' | 'AGENCY';

export type AiCreditOperation =
  | 'WHITEBOARD'
  | 'COURSE'
  | 'EBOOK_CHAPTER'
  | 'REVIEW_OR_EXPAND'
  | 'MARKETING_360'
  | 'AUTO_PREPARE'
  | 'AVATAR_RENDER';

export const AI_OPERATION_COSTS: Record<AiCreditOperation, number> = {
  WHITEBOARD: 3,
  COURSE: 10,
  EBOOK_CHAPTER: 5,
  REVIEW_OR_EXPAND: 2,
  MARKETING_360: 5,
  AUTO_PREPARE: 15,
  AVATAR_RENDER: 25,
};

export const AI_PLANS = [
  {
    id: 'STARTER',
    tier: 'STARTER' as AiPlanTier,
    kind: 'SUBSCRIPTION' as const,
    name: 'Starter (Grátis)',
    priceAoa: 0,
    priceLabel: '0 Kz / mês',
    monthlyCredits: 30,
    productId: null,
    highlights: [
      '30 créditos grátis no Estúdio IA',
      'Whiteboard Studio 2.0 (720p/1080p)',
      'Estúdio Editorial (eBooks até 3 capítulos)',
    ],
  },
  {
    id: 'PRO',
    tier: 'PRO' as AiPlanTier,
    kind: 'SUBSCRIPTION' as const,
    name: 'HOT-M PRO',
    priceAoa: 9900,
    priceLabel: '9.900 Kz / mês',
    monthlyCredits: 300,
    productId: 'e0000001-0000-0000-0000-000000000001',
    highlights: [
      '300 créditos/mês no Estúdio IA',
      'Whiteboard 2.0 em 4K + Voz Neural HD no MP4',
      'Estúdio Editorial + YouTube → eBook + 8 Agentes IA',
    ],
  },
  {
    id: 'STUDIO',
    tier: 'AGENCY' as AiPlanTier,
    kind: 'SUBSCRIPTION' as const,
    name: 'HOT-M Studio & Agência',
    priceAoa: 24900,
    priceLabel: '24.900 Kz / mês',
    monthlyCredits: 1200,
    productId: 'e0000001-0000-0000-0000-000000000001',
    highlights: [
      '1.200 créditos/mês + prioridade na fila IA',
      'API Gateway (/dashboard/developer) + White-Label',
      'Suporte prioritário para equipas, escolas e agências',
    ],
  },
  {
    id: 'TOPUP_50',
    tier: 'STARTER' as AiPlanTier,
    kind: 'TOPUP' as const,
    name: 'Recarga Rápida (+50 Créditos)',
    priceAoa: 2500,
    priceLabel: '2.500 Kz (único)',
    monthlyCredits: 50,
    productId: 'e0000001-0000-0000-0000-000000000002',
    highlights: ['+50 créditos imediatos', 'Sem mensalidade', 'Ativação por Saldo ou Multicaixa'],
  },
  {
    id: 'TOPUP_200',
    tier: 'PRO' as AiPlanTier,
    kind: 'TOPUP' as const,
    name: 'Pacote Escala (+200 Créditos)',
    priceAoa: 8000,
    priceLabel: '8.000 Kz (único)',
    monthlyCredits: 200,
    productId: 'e0000001-0000-0000-0000-000000000002',
    highlights: ['+200 créditos imediatos (20% desc.)', 'Sem validade', 'Ativação por Saldo ou Multicaixa'],
  },
];

export interface AiCreditWalletSummary {
  userId: string;
  planTier: AiPlanTier;
  balanceCredits: number;
  monthlyAllowance: number;
  totalConsumed: number;
  isUnlimited: boolean;
}

export class AiCreditsService {
  static isUnlimitedRole(roles: string[] = []): boolean {
    return roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
  }

  static getOperationCost(operation: AiCreditOperation): number {
    return AI_OPERATION_COSTS[operation] ?? 1;
  }

  static async getWallet(
    supabase: SupabaseClient,
    userId: string,
    roles: string[] = []
  ): Promise<AiCreditWalletSummary> {
    const isUnlimited = AiCreditsService.isUnlimitedRole(roles);

    try {
      const { data: existing, error } = await supabase
        .from('ai_credit_wallets')
        .select('user_id, plan_tier, balance_credits, monthly_allowance, total_consumed')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        // Table not migrated yet — return graceful Starter/Unlimited default
        return {
          userId,
          planTier: isUnlimited ? 'AGENCY' : 'STARTER',
          balanceCredits: isUnlimited ? 999999 : 30,
          monthlyAllowance: isUnlimited ? 999999 : 30,
          totalConsumed: 0,
          isUnlimited,
        };
      }

      if (!existing) {
        const defaultBalance = isUnlimited ? 999999 : 30;
        await supabase
          .from('ai_credit_wallets')
          .upsert(
            {
              user_id: userId,
              plan_tier: isUnlimited ? 'AGENCY' : 'STARTER',
              balance_credits: defaultBalance,
              monthly_allowance: defaultBalance,
              total_consumed: 0,
            },
            { onConflict: 'user_id' }
          );

        return {
          userId,
          planTier: isUnlimited ? 'AGENCY' : 'STARTER',
          balanceCredits: defaultBalance,
          monthlyAllowance: defaultBalance,
          totalConsumed: 0,
          isUnlimited,
        };
      }

      return {
        userId,
        planTier: (existing.plan_tier as AiPlanTier) || 'STARTER',
        balanceCredits: isUnlimited ? 999999 : Number(existing.balance_credits ?? 0),
        monthlyAllowance: isUnlimited ? 999999 : Number(existing.monthly_allowance ?? 30),
        totalConsumed: Number(existing.total_consumed ?? 0),
        isUnlimited,
      };
    } catch {
      return {
        userId,
        planTier: isUnlimited ? 'AGENCY' : 'STARTER',
        balanceCredits: isUnlimited ? 999999 : 30,
        monthlyAllowance: isUnlimited ? 999999 : 30,
        totalConsumed: 0,
        isUnlimited,
      };
    }
  }

  static async consumeCredits(params: {
    supabase: SupabaseClient;
    userId: string;
    roles?: string[];
    operation: AiCreditOperation;
    idempotencyKey?: string;
    metadata?: Record<string, unknown>;
  }): Promise<{
    allowed: boolean;
    cost: number;
    remainingCredits: number;
    isUnlimited: boolean;
    error?: string;
  }> {
    const cost = AiCreditsService.getOperationCost(params.operation);
    const isUnlimited = AiCreditsService.isUnlimitedRole(params.roles);

    if (isUnlimited) {
      return { allowed: true, cost: 0, remainingCredits: 999999, isUnlimited: true };
    }

    try {
      // Idempotency guard: never double-charge the same operation
      if (params.idempotencyKey) {
        const { data: existingTx } = await params.supabase
          .from('ai_credit_transactions')
          .select('id')
          .eq('idempotency_key', params.idempotencyKey)
          .maybeSingle();

        if (existingTx) {
          const wallet = await AiCreditsService.getWallet(params.supabase, params.userId, params.roles);
          return {
            allowed: true,
            cost: 0,
            remainingCredits: wallet.balanceCredits,
            isUnlimited: false,
          };
        }
      }

      const wallet = await AiCreditsService.getWallet(params.supabase, params.userId, params.roles);

      if (wallet.balanceCredits < cost) {
        return {
          allowed: false,
          cost,
          remainingCredits: wallet.balanceCredits,
          isUnlimited: false,
          error: `Saldo insuficiente de créditos IA (${wallet.balanceCredits} disponíveis, esta operação requer ${cost} créditos). Faça upgrade para o Plano Pro ou recarregue créditos!`,
        };
      }

      const nextBalance = wallet.balanceCredits - cost;
      const nextConsumed = wallet.totalConsumed + cost;

      await params.supabase
        .from('ai_credit_wallets')
        .upsert(
          {
            user_id: params.userId,
            plan_tier: wallet.planTier,
            balance_credits: nextBalance,
            monthly_allowance: wallet.monthlyAllowance,
            total_consumed: nextConsumed,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );

      await params.supabase.from('ai_credit_transactions').insert({
        user_id: params.userId,
        delta_credits: -cost,
        operation: params.operation,
        idempotency_key: params.idempotencyKey || null,
        metadata: params.metadata || {},
      });

      return {
        allowed: true,
        cost,
        remainingCredits: nextBalance,
        isUnlimited: false,
      };
    } catch {
      // Fail-open if migration not yet applied so existing creators aren't broken
      return { allowed: true, cost, remainingCredits: 30, isUnlimited: false };
    }
  }

  static async grantCredits(params: {
    supabase: SupabaseClient;
    userId: string;
    amount: number;
    reason: string;
    planTier?: AiPlanTier;
  }): Promise<AiCreditWalletSummary> {
    const wallet = await AiCreditsService.getWallet(params.supabase, params.userId, []);
    const nextBalance = wallet.balanceCredits + Math.max(0, Math.floor(params.amount));
    const nextPlan = params.planTier || wallet.planTier;
    const nextAllowance =
      nextPlan === 'AGENCY' ? 1200 : nextPlan === 'PRO' ? 300 : wallet.monthlyAllowance;

    await params.supabase.from('ai_credit_wallets').upsert(
      {
        user_id: params.userId,
        plan_tier: nextPlan,
        balance_credits: nextBalance,
        monthly_allowance: nextAllowance,
        total_consumed: wallet.totalConsumed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    await params.supabase.from('ai_credit_transactions').insert({
      user_id: params.userId,
      delta_credits: Math.max(0, Math.floor(params.amount)),
      operation: params.reason || 'ADMIN_GRANT',
      metadata: { planTier: nextPlan },
    });

    return {
      userId: params.userId,
      planTier: nextPlan,
      balanceCredits: nextBalance,
      monthlyAllowance: nextAllowance,
      totalConsumed: wallet.totalConsumed,
      isUnlimited: false,
    };
  }
}
