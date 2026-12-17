import { createHash, randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';

export type SponsorshipDurationUnit = 'HOURS' | 'DAYS' | 'WEEKS' | 'PERMANENT';

export type SponsorshipPlanId =
  | '6_HOURS'
  | '24_HOURS'
  | '3_DAYS'
  | '7_DAYS'
  | '2_WEEKS'
  | '15_DAYS'
  | '30_DAYS'
  | 'PERMANENT';

export interface SponsorshipPlan {
  id: SponsorshipPlanId;
  name: string;
  durationUnit: SponsorshipDurationUnit;
  durationHours: number;
  durationLabel: string;
  days: number;
  isPermanent?: boolean;
  priority: number;
  priceMinor: bigint;
  priceFormatted: string;
  isPopular?: boolean;
  discountBadge?: string;
  description: string;
}

export const PERMANENT_EXPIRES_ISO = '2099-12-31T23:59:59.000Z';
export const MAX_PERMANENT_SLOTS = 5;
export const MAX_FIRST_PAGE_SPONSORED_SLOTS = 6;
export const MAX_PERMANENT_VISIBLE_PER_VIEW = 2;

export interface SlotAvailabilityInfo {
  activeTotal: number;
  activePermanent: number;
  maxPermanentSlots: number;
  permanentRemaining: number;
  maxFirstPageVisible: number;
  isHighDemand: boolean;
  rotationActive: boolean;
}

export interface SponsoredTierEntry {
  productId: string;
  planType: string;
  isPermanent: boolean;
  priority: number;
}

/**
 * Fair Rotation Engine for Hotplace Page 1:
 * Caps visible sponsored slots to `maxSlots` (default 6) so Page 1 always mixes
 * sponsored and organic products, reserving up to 2 slots for PERMANENT plans
 * and fairly rotating remaining slots every minute when demand exceeds capacity.
 */
export function selectFairFirstPageSponsoredIds(
  tiers: Map<string, { planType: string; isPermanent: boolean; priority: number }>,
  maxSlots = MAX_FIRST_PAGE_SPONSORED_SLOTS,
  rotationSeed = Math.floor(Date.now() / 60_000)
): Set<string> {
  const entries: SponsoredTierEntry[] = Array.from(tiers.entries()).map(([productId, info]) => ({
    productId,
    ...info,
  }));

  if (entries.length <= maxSlots) {
    return new Set(entries.map((e) => e.productId));
  }

  const permanent = entries
    .filter((e) => e.isPermanent)
    .sort((a, b) => a.productId.localeCompare(b.productId));
  const timed = entries
    .filter((e) => !e.isPermanent)
    .sort((a, b) => b.priority - a.priority || a.productId.localeCompare(b.productId));

  const selected = new Set<string>();

  // 1. Fairly rotate up to MAX_PERMANENT_VISIBLE_PER_VIEW permanent slots
  if (permanent.length > 0) {
    const permLimit = Math.min(MAX_PERMANENT_VISIBLE_PER_VIEW, permanent.length, maxSlots);
    const offset = Math.abs(rotationSeed) % permanent.length;
    for (let i = 0; i < permLimit; i++) {
      selected.add(permanent[(offset + i) % permanent.length]!.productId);
    }
  }

  // 2. Fill remaining slots by rotating timed (Hours / Days / Weeks) sponsorships fairly
  const remainingSlots = maxSlots - selected.size;
  if (timed.length > 0 && remainingSlots > 0) {
    const offset = Math.abs(rotationSeed) % timed.length;
    const take = Math.min(remainingSlots, timed.length);
    for (let i = 0; i < take; i++) {
      selected.add(timed[(offset + i) % timed.length]!.productId);
    }
  }

  // 3. If still under maxSlots (e.g. only permanent products exist), add more permanent
  if (selected.size < maxSlots) {
    for (const p of permanent) {
      if (selected.size >= maxSlots) break;
      selected.add(p.productId);
    }
  }

  return selected;
}

export const SPONSORSHIP_PLANS: Record<string, SponsorshipPlan> = {
  '6_HOURS': {
    id: '6_HOURS',
    name: 'Flash 6 Horas',
    durationUnit: 'HOURS',
    durationHours: 6,
    durationLabel: '6 horas',
    days: 1,
    priority: 10,
    priceMinor: 75000n,
    priceFormatted: '750 Kz',
    description: 'Apareça na 1.ª página do Hotplace durante 6 horas — ideal para lançamentos relâmpago e lives.',
  },
  '24_HOURS': {
    id: '24_HOURS',
    name: 'Turbo 24 Horas',
    durationUnit: 'HOURS',
    durationHours: 24,
    durationLabel: '24 horas',
    days: 1,
    priority: 20,
    priceMinor: 150000n,
    priceFormatted: '1.500 Kz',
    description: '24 horas completas em destaque na 1.ª página do Hotplace com selo patrocinado.',
  },
  '3_DAYS': {
    id: '3_DAYS',
    name: 'Impulso 3 Dias',
    durationUnit: 'DAYS',
    durationHours: 72,
    durationLabel: '3 dias',
    days: 3,
    priority: 30,
    priceMinor: 250000n,
    priceFormatted: '2.500 Kz',
    description: 'Destaque na 1.ª página do Hotplace durante 3 dias para testar campanhas e ofertas.',
  },
  '7_DAYS': {
    id: '7_DAYS',
    name: '1 Semana de Tração',
    durationUnit: 'WEEKS',
    durationHours: 168,
    durationLabel: '1 semana (7 dias)',
    days: 7,
    priority: 40,
    priceMinor: 500000n,
    priceFormatted: '5.000 Kz',
    isPopular: true,
    description: 'Mais escolhido por criadores. 1 semana inteira no topo da 1.ª página com selo dourado.',
  },
  '2_WEEKS': {
    id: '2_WEEKS',
    name: '2 Semanas Pro',
    durationUnit: 'WEEKS',
    durationHours: 336,
    durationLabel: '2 semanas (14 dias)',
    days: 14,
    priority: 50,
    priceMinor: 850000n,
    priceFormatted: '8.500 Kz',
    discountBadge: '15% DESCONTO',
    description: 'Duas semanas consecutivas na 1.ª página do Hotplace com prioridade reforçada.',
  },
  '15_DAYS': {
    id: '15_DAYS',
    name: 'Escala 15 Dias',
    durationUnit: 'DAYS',
    durationHours: 360,
    durationLabel: '15 dias',
    days: 15,
    priority: 55,
    priceMinor: 900000n,
    priceFormatted: '9.000 Kz',
    discountBadge: '10% DESCONTO',
    description: 'Visibilidade contínua na 1.ª página durante 15 dias com economia em relação ao plano semanal.',
  },
  '30_DAYS': {
    id: '30_DAYS',
    name: '4 Semanas / Mês Dominante',
    durationUnit: 'WEEKS',
    durationHours: 720,
    durationLabel: '30 dias (4 semanas)',
    days: 30,
    priority: 70,
    priceMinor: 1500000n,
    priceFormatted: '15.000 Kz',
    discountBadge: '25% DESCONTO',
    description: 'Máxima autoridade: seu produto fixado na 1.ª página do Hotplace pelo mês inteiro.',
  },
  PERMANENT: {
    id: 'PERMANENT',
    name: 'Destaque Permanente (Vitalício)',
    durationUnit: 'PERMANENT',
    durationHours: 876000,
    durationLabel: 'Permanente (Vitalício)',
    days: 36500,
    isPermanent: true,
    priority: 100,
    priceMinor: 9500000n,
    priceFormatted: '95.000 Kz',
    discountBadge: '👑 VITALÍCIO',
    description: 'Pagamento único: o seu produto fica fixado permanentemente na 1.ª página do Hotplace com prioridade máxima.',
  },
};

export interface ActiveSponsorshipInfo {
  id: string;
  productId: string;
  planType: string;
  planName: string;
  status: string;
  startsAt: string;
  expiresAt: string;
  remainingDays: number;
  remainingHours: number;
  remainingLabel: string;
  isPermanent: boolean;
  isActive: boolean;
}

export class SponsorshipService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  /**
   * Checks if a product has an active sponsorship.
   */
  async getActiveSponsorship(productId: string): Promise<ActiveSponsorshipInfo | null> {
    const now = new Date().toISOString();

    const { data, error } = await this.client
      .from('product_sponsorships')
      .select('*')
      .eq('product_id', productId)
      .eq('status', 'ACTIVE')
      .gt('expires_at', now)
      .order('expires_at', { ascending: false })
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const expiresDate = new Date(data.expires_at);
    const diffMs = Math.max(0, expiresDate.getTime() - Date.now());
    const remainingHours = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60)));
    const remainingDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    const plan = SPONSORSHIP_PLANS[data.plan_type];
    const isPermanent = Boolean(plan?.isPermanent || data.plan_type === 'PERMANENT' || expiresDate.getUTCFullYear() >= 2090);
    const remainingLabel = isPermanent
      ? '👑 Permanente (Vitalício)'
      : remainingHours < 48
      ? `${remainingHours} hora${remainingHours === 1 ? '' : 's'} restante${remainingHours === 1 ? '' : 's'}`
      : `${remainingDays} dia${remainingDays === 1 ? '' : 's'} restante${remainingDays === 1 ? '' : 's'}`;

    return {
      id: data.id,
      productId: data.product_id,
      planType: data.plan_type,
      planName: plan?.name || data.plan_type,
      status: data.status,
      startsAt: data.starts_at,
      expiresAt: data.expires_at,
      remainingDays,
      remainingHours,
      remainingLabel,
      isPermanent,
      isActive: true,
    };
  }

  /**
   * Returns a set of product IDs with active sponsorships.
   */
  async listActiveSponsoredProductIds(): Promise<Set<string>> {
    const tiers = await this.listActiveSponsoredProductTiers();
    return new Set(tiers.keys());
  }

  /**
   * Returns active sponsorships with tier priority so PERMANENT and longer boosts
   * appear first on Page 1 of the Hotplace marketplace.
   */
  async listActiveSponsoredProductTiers(): Promise<
    Map<string, { planType: string; isPermanent: boolean; priority: number }>
  > {
    const now = new Date().toISOString();

    const { data } = await this.client
      .from('product_sponsorships')
      .select('product_id, plan_type, expires_at')
      .eq('status', 'ACTIVE')
      .gt('expires_at', now);

    const map = new Map<string, { planType: string; isPermanent: boolean; priority: number }>();
    for (const row of data || []) {
      const plan = SPONSORSHIP_PLANS[row.plan_type];
      const isPermanent = Boolean(
        plan?.isPermanent || row.plan_type === 'PERMANENT' || new Date(row.expires_at).getUTCFullYear() >= 2090
      );
      const priority = plan?.priority ?? (isPermanent ? 100 : 30);
      const existing = map.get(row.product_id);
      if (!existing || priority > existing.priority) {
        map.set(row.product_id, {
          planType: row.plan_type,
          isPermanent,
          priority,
        });
      }
    }
    return map;
  }

  /**
   * Returns live Page-1 slot occupancy and scarcity status for Hotplace Ads.
   */
  async getSlotAvailability(): Promise<SlotAvailabilityInfo> {
    const tiers = await this.listActiveSponsoredProductTiers();
    let activePermanent = 0;
    for (const t of tiers.values()) {
      if (t.isPermanent) activePermanent += 1;
    }
    const activeTotal = tiers.size;
    return {
      activeTotal,
      activePermanent,
      maxPermanentSlots: MAX_PERMANENT_SLOTS,
      permanentRemaining: Math.max(0, MAX_PERMANENT_SLOTS - activePermanent),
      maxFirstPageVisible: MAX_FIRST_PAGE_SPONSORED_SLOTS,
      isHighDemand: activeTotal >= MAX_FIRST_PAGE_SPONSORED_SLOTS,
      rotationActive: activeTotal > MAX_FIRST_PAGE_SPONSORED_SLOTS,
    };
  }

  /**
   * Pure helper to compute exact expiration timestamp for Hours, Days, Weeks, or Permanent plans.
   */
  static computeExpirationDate(plan: SponsorshipPlan, startDate: Date = new Date()): Date {
    if (plan.isPermanent) {
      return new Date(PERMANENT_EXPIRES_ISO);
    }
    return new Date(startDate.getTime() + plan.durationHours * 60 * 60 * 1000);
  }

  /**
   * Activates a sponsorship plan for a product atomically via public.create_sponsorship_atomic().
   * Eliminates double-spend against Billing AI (shared CREATOR_BALANCE lock in PostgreSQL).
   */
  async createSponsorship(params: {
    creatorId: string;
    productId: string;
    planType: string;
    idempotencyKey?: string;
  }): Promise<ActiveSponsorshipInfo> {
    const { creatorId, productId } = params;
    const normalizedPlanType = params.planType.trim().toUpperCase();

    const plan = SPONSORSHIP_PLANS[normalizedPlanType];
    if (!plan) {
      const validIds = Object.keys(SPONSORSHIP_PLANS).join(', ');
      throw new Error(`Plano inválido: ${params.planType}. Escolha entre ${validIds}.`);
    }

    const idempotencyKey =
      typeof params.idempotencyKey === 'string' && params.idempotencyKey.trim().length >= 8
        ? params.idempotencyKey.trim()
        : `spon_${randomUUID()}`;

    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          op: 'CREATE_SPONSORSHIP_V1',
          creatorId,
          productId,
          planType: normalizedPlanType,
        })
      )
      .digest('hex');

    // Retry limitado (max 3 tentativas) apenas para 40P01 / 40001 reutilizando a mesma chave
    const MAX_ATTEMPTS = 3;
    let rpcData: unknown = null;
    let rpcError: { code?: string; message?: string } | null = null;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const res = await this.client.rpc('create_sponsorship_atomic', {
        p_creator_id: creatorId,
        p_product_id: productId,
        p_plan_type: normalizedPlanType,
        p_idempotency_key: idempotencyKey,
        p_request_hash: requestHash,
      });
      rpcData = res.data;
      rpcError = res.error;

      if (!rpcError) break;
      const isTransientLockError = rpcError.code === '40P01' || rpcError.code === '40001';
      if (!isTransientLockError || attempt === MAX_ATTEMPTS) break;

      const baseDelayMs = attempt === 1 ? 50 : 150;
      const jitterMs = Math.floor((Math.random() * 0.4 - 0.2) * baseDelayMs);
      await new Promise((resolve) => setTimeout(resolve, Math.max(10, baseDelayMs + jitterMs)));
    }

    if (rpcError) {
      if (rpcError.code === '40P01' || rpcError.code === '40001') {
        throw new Error('TRANSIENT_CONCURRENCY_CONFLICT: Conflito temporário de concorrência. Tente novamente com a mesma chave.');
      }
      throw new Error(`Falha ao registrar patrocínio: ${rpcError.message || 'Erro interno'}`);
    }

    const row = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as
      | {
          outcome?: string;
          sponsorship_id?: string | null;
          plan_type?: string | null;
          plan_name?: string | null;
          amount_minor?: number | string | null;
          available_before_minor?: number | string | null;
          starts_at?: string | null;
          expires_at?: string | null;
          is_permanent?: boolean | null;
        }
      | null
      | undefined;

    if (!row || typeof row.outcome !== 'string') {
      throw new Error('Falha ao registrar patrocínio: resposta inválida da RPC.');
    }

    switch (row.outcome) {
      case 'CREATED':
      case 'ALREADY_CREATED': {
        if (!row.sponsorship_id || !row.starts_at || !row.expires_at) {
          throw new Error('Falha ao registrar patrocínio: dados de confirmação incompletos.');
        }
        const expiresDate = new Date(row.expires_at);
        const diffMs = Math.max(0, expiresDate.getTime() - Date.now());
        const remainingHours = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60)));
        const remainingDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        const isPermanent = Boolean(row.is_permanent || plan.isPermanent);
        const remainingLabel = isPermanent
          ? '👑 Permanente (Vitalício)'
          : remainingHours < 48
            ? `${remainingHours} hora${remainingHours === 1 ? '' : 's'} restante${remainingHours === 1 ? '' : 's'}`
            : `${remainingDays} dia${remainingDays === 1 ? '' : 's'} restante${remainingDays === 1 ? '' : 's'}`;

        return {
          id: row.sponsorship_id,
          productId,
          planType: row.plan_type || normalizedPlanType,
          planName: row.plan_name || plan.name,
          status: 'ACTIVE',
          startsAt: row.starts_at,
          expiresAt: row.expires_at,
          remainingDays,
          remainingHours,
          remainingLabel,
          isPermanent,
          isActive: true,
        };
      }

      case 'PRODUCT_NOT_FOUND':
        throw new Error('Produto não encontrado');

      case 'FORBIDDEN_NOT_OWNER':
        throw new Error('ACESSO_NEGADO: Você não tem permissão para patrocinar este produto');

      case 'PERMANENT_SLOTS_EXHAUSTED':
        throw new Error(
          `VAGAS_ESGOTADAS: Todas as ${MAX_PERMANENT_SLOTS} vagas do Destaque Permanente na 1.ª página estão ocupadas no momento. Escolha um plano de Semanas, Dias ou Horas.`
        );

      case 'CREATOR_ACCOUNT_NOT_FOUND':
        throw new Error(
          'SALDO_INSUFICIENTE: Conta financeira CREATOR_BALANCE em AOA não encontrada.'
        );

      case 'INSUFFICIENT_BALANCE': {
        const neededMajor = (Number(plan.priceMinor) / 100).toLocaleString('pt-AO');
        const availNum = Number(row.available_before_minor ?? 0);
        const availableMajor = (Number.isFinite(availNum) ? availNum / 100 : 0).toLocaleString('pt-AO');
        throw new Error(
          `SALDO_INSUFICIENTE: Saldo disponível de ${availableMajor} Kz é insuficiente para ativar o plano ${plan.name} (${neededMajor} Kz).`
        );
      }

      case 'IDEMPOTENCY_CONFLICT':
        throw new Error('IDEMPOTENCY_CONFLICT: Chave de idempotência já utilizada para um pedido diferente.');

      default:
        throw new Error(`Plano inválido: ${params.planType}.`);
    }
  }
}
