import { SupabaseClient } from '@supabase/supabase-js';
import { LedgerService } from '@/modules/ledger/ledger-service';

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
  private ledgerService: LedgerService;

  constructor(client: SupabaseClient) {
    this.client = client;
    this.ledgerService = new LedgerService(client);
  }

  /**
   * Asserts product ownership.
   */
  private async assertProductOwnership(productId: string, creatorId: string): Promise<{ id: string; title: string }> {
    const { data: product, error } = await this.client
      .from('products')
      .select('id, title, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (error || !product) {
      throw new Error('Produto não encontrado');
    }

    if (product.creator_id !== creatorId) {
      throw new Error('ACESSO_NEGADO: Você não tem permissão para patrocinar este produto');
    }

    return { id: product.id, title: product.title };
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
   * Activates a sponsorship plan for a product using creator ledger balance.
   */
  async createSponsorship(params: {
    creatorId: string;
    productId: string;
    planType: string;
  }): Promise<ActiveSponsorshipInfo> {
    const { creatorId, productId, planType } = params;

    const plan = SPONSORSHIP_PLANS[planType];
    if (!plan) {
      const validIds = Object.keys(SPONSORSHIP_PLANS).join(', ');
      throw new Error(`Plano inválido: ${planType}. Escolha entre ${validIds}.`);
    }

    // 1. Verify product ownership
    const product = await this.assertProductOwnership(productId, creatorId);

    // 1b. Enforce Permanent scarcity cap (MAX_PERMANENT_SLOTS)
    if (plan.isPermanent) {
      const existingOwn = await this.getActiveSponsorship(productId);
      if (!existingOwn?.isPermanent) {
        const availability = await this.getSlotAvailability();
        if (availability.permanentRemaining <= 0) {
          throw new Error(
            `VAGAS_ESGOTADAS: Todas as ${MAX_PERMANENT_SLOTS} vagas do Destaque Permanente na 1.ª página estão ocupadas no momento. Escolha um plano de Semanas, Dias ou Horas.`
          );
        }
      }
    }

    // 2. Verify creator available balance
    const balance = await this.ledgerService.getUserBalanceSummary(creatorId, 'AOA');
    if (balance.availableAmountMinor < plan.priceMinor) {
      const neededMajor = (Number(plan.priceMinor) / 100).toLocaleString('pt-AO');
      const availableMajor = (Number(balance.availableAmountMinor) / 100).toLocaleString('pt-AO');
      throw new Error(
        `SALDO_INSUFICIENTE: Saldo disponível de ${availableMajor} Kz é insuficiente para ativar o plano ${plan.name} (${neededMajor} Kz).`
      );
    }

    // 3. Find or create Creator Balance Account
    const { data: creatorAcc } = await this.client
      .from('ledger_accounts')
      .select('id')
      .eq('owner_id', creatorId)
      .eq('account_type', 'CREATOR_BALANCE')
      .eq('currency', 'AOA')
      .maybeSingle();

    // Find Master Platform Revenue Account (owner_id IS NULL)
    let { data: platformAcc } = await this.client
      .from('ledger_accounts')
      .select('id')
      .is('owner_id', null)
      .eq('account_type', 'PLATFORM_REVENUE')
      .eq('currency', 'AOA')
      .maybeSingle();

    if (!platformAcc) {
      const { data: newPlatformAcc } = await this.client
        .from('ledger_accounts')
        .insert({
          owner_id: null,
          account_type: 'PLATFORM_REVENUE',
          currency: 'AOA',
        })
        .select('id')
        .single();
      platformAcc = newPlatformAcc;
    }

    // 4. Calculate expiration (supports Hours, Days, Weeks, and Permanent)
    const existing = await this.getActiveSponsorship(productId);
    const startDate =
      existing && !existing.isPermanent && !plan.isPermanent
        ? new Date(existing.expiresAt)
        : new Date();
    const expiresDate = SponsorshipService.computeExpirationDate(plan, startDate);

    // 5. Insert sponsorship record
    const { data: sponsorship, error: sponsorErr } = await this.client
      .from('product_sponsorships')
      .insert({
        product_id: productId,
        creator_id: creatorId,
        plan_type: planType,
        amount_minor: plan.priceMinor.toString(),
        currency: 'AOA',
        status: 'ACTIVE',
        starts_at: startDate.toISOString(),
        expires_at: expiresDate.toISOString(),
        payment_source: 'LEDGER_BALANCE',
      })
      .select()
      .single();

    if (sponsorErr || !sponsorship) {
      throw new Error(`Falha ao registrar patrocínio: ${sponsorErr?.message}`);
    }

    // 6. Record Double-Entry Ledger Transaction (INV-005) if accounts exist
    if (creatorAcc && platformAcc) {
      const { data: tx } = await this.client
        .from('ledger_transactions')
        .insert({
          reference_id: sponsorship.id,
          transaction_type: 'SPONSORSHIP_FEE',
          description: `HOT-M Ads: Impulsionamento ${plan.name} para ${product.title}`,
          currency: 'AOA',
        })
        .select('id')
        .single();

      if (tx) {
        await this.client.from('ledger_entries').insert([
          {
            transaction_id: tx.id,
            account_id: creatorAcc.id,
            direction: 'DEBIT',
            amount_minor: plan.priceMinor.toString(),
          },
          {
            transaction_id: tx.id,
            account_id: platformAcc.id,
            direction: 'CREDIT',
            amount_minor: plan.priceMinor.toString(),
          },
        ]);
      }
    }

    const diffMs = Math.max(0, expiresDate.getTime() - Date.now());
    const remainingHours = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60)));
    const remainingDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    const isPermanent = Boolean(plan.isPermanent);
    const remainingLabel = isPermanent
      ? '👑 Permanente (Vitalício)'
      : remainingHours < 48
      ? `${remainingHours} hora${remainingHours === 1 ? '' : 's'} restante${remainingHours === 1 ? '' : 's'}`
      : `${remainingDays} dia${remainingDays === 1 ? '' : 's'} restante${remainingDays === 1 ? '' : 's'}`;

    return {
      id: sponsorship.id,
      productId: sponsorship.product_id,
      planType: sponsorship.plan_type,
      planName: plan.name,
      status: sponsorship.status,
      startsAt: sponsorship.starts_at,
      expiresAt: sponsorship.expires_at,
      remainingDays,
      remainingHours,
      remainingLabel,
      isPermanent,
      isActive: true,
    };
  }
}
