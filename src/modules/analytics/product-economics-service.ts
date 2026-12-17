import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserRole } from '@/core/security/rbac';

export type AiCostStatus = 'ACTUAL' | 'ESTIMATED' | 'UNAVAILABLE';
export type ReferenceCurrency = 'AOA' | 'USD' | 'EUR' | 'BRL';

export interface AiProviderRateCard {
  id: string;
  provider: string;
  modelId: string;
  operationType: string;
  tariffVersion: string;
  unitType: 'TOKENS_1M' | 'MINUTE' | 'IMAGE' | 'REQUEST';
  inputRateMicros: number | null;
  outputRateMicros: number | null;
  unitRateMicros: number | null;
  providerCurrency: ReferenceCurrency;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceReference: string | null;
}

export interface RecordAiUsageInput {
  userId: string;
  productId?: string | null;
  projectId?: string | null;
  creditTransactionId?: string | null;
  provider: string;
  modelId: string;
  operationType: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
  durationSeconds?: number | null;
  imagesCount?: number | null;
  creditsConsumed?: number;
  estimatedInputTokens?: number | null;
  estimatedOutputTokens?: number | null;
  occurredAt?: string;
  referenceCurrency?: ReferenceCurrency;
  metadata?: Record<string, unknown>;
}

export interface RecordedAiUsageEvent {
  id: string;
  userId: string;
  productId: string | null;
  projectId: string | null;
  provider: string;
  modelId: string;
  operationType: string;
  inputTokens: number | null;
  outputTokens: number | null;
  creditsConsumed: number;
  costStatus: AiCostStatus;
  tariffVersion: string | null;
  providerCurrency: ReferenceCurrency | null;
  providerCostMicros: number | null;
  exchangeRate: number | null;
  exchangeRateDate: string | null;
  referenceCurrency: ReferenceCurrency;
  costReferenceMinor: number | null;
  missingExchangeRate: boolean;
  createdAt: string;
}

export interface ProductEconomicsItem {
  productId: string;
  productTitle: string;
  creatorId: string;
  referenceCurrency: ReferenceCurrency;
  // Separação 1: Créditos HOT-M (não são custo monetário do fornecedor)
  creditsConsumed: number;
  aiOperationsCount: number;
  // Separação 2: Custos dos Fornecedores de IA (ACTUAL vs ESTIMATED vs UNAVAILABLE)
  aiActualCostMinor: number;
  aiEstimatedCostMinor: number;
  aiUnavailableOperations: number;
  aiUnconvertedOperations: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  providerBreakdown: Array<{
    provider: string;
    modelId: string;
    operations: number;
    actualCostMinor: number;
    estimatedCostMinor: number;
    unavailableOps: number;
  }>;
  // Separação 3: Receita & Custos Variáveis Identificados
  grossRevenueMinor: number;
  discountsMinor: number;
  refundsMinor: number;
  affiliateCommissionsMinor: number;
  platformFeesFromLedgerMinor: number;
  sponsorshipsMinor: number;
  // Separação 4: Margem de Contribuição (NUNCA lucro líquido contabilístico)
  contributionMarginMinor: number | null;
  contributionMarginPercent: number | null;
  marginStatus: 'COMPLETE' | 'INCOMPLETE';
  incompleteReasons: string[];
}

export interface ProductEconomicsReport {
  scope: 'CREATOR' | 'ADMIN';
  referenceCurrency: ReferenceCurrency;
  generatedAt: string;
  summary: {
    totalProducts: number;
    totalCreditsConsumed: number;
    totalAiOperations: number;
    totalAiActualCostMinor: number;
    totalAiEstimatedCostMinor: number;
    totalAiUnavailableOperations: number;
    productsWithIncompleteMargin: number;
    totalGrossRevenueMinor: number;
    totalContributionMarginMinor: number;
  };
  unassignedUsage: {
    creditsConsumed: number;
    projectOnlyOperations: number;
    unattributedOperations: number;
    actualCostMinor: number;
    estimatedCostMinor: number;
    unavailableOperations: number;
  };
  products: ProductEconomicsItem[];
  adminGlobal?: {
    byProvider: Array<{
      provider: string;
      operations: number;
      actualCostMinor: number;
      estimatedCostMinor: number;
      unavailableOps: number;
    }>;
    byModel: Array<{
      provider: string;
      modelId: string;
      operations: number;
      actualCostMinor: number;
      estimatedCostMinor: number;
    }>;
    activeTariffsCount: number;
  };
}

export class ProductEconomicsService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private isAdminOrFinance(roles: UserRole[] = []): boolean {
    return roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN' || r === 'FINANCE');
  }

  /**
   * Seleciona o tarifário histórico vigente na data exata da operação.
   * Nunca recalcula custos históricos com tarifários futuros/atuais.
   */
  async resolveHistoricalRateCard(
    provider: string,
    modelId: string,
    operationType: string,
    occurredAtIso: string
  ): Promise<AiProviderRateCard | null> {
    const { data, error } = await this.client
      .from('ai_provider_rate_cards')
      .select('*')
      .eq('provider', provider.toUpperCase())
      .eq('model_id', modelId)
      .eq('operation_type', operationType.toUpperCase())
      .order('effective_from', { ascending: false });

    if (error || !data || data.length === 0) return null;

    const occurredMs = new Date(occurredAtIso).getTime();
    const match = data.find((row) => {
      const fromMs = new Date(String(row.effective_from)).getTime();
      const toMs = row.effective_to ? new Date(String(row.effective_to)).getTime() : Infinity;
      return fromMs <= occurredMs && occurredMs < toMs;
    });

    if (!match) return null;

    return {
      id: String(match.id),
      provider: String(match.provider),
      modelId: String(match.model_id),
      operationType: String(match.operation_type),
      tariffVersion: String(match.tariff_version),
      unitType: (match.unit_type as AiProviderRateCard['unitType']) || 'TOKENS_1M',
      inputRateMicros:
        match.input_rate_micros !== null && match.input_rate_micros !== undefined
          ? Number(match.input_rate_micros)
          : null,
      outputRateMicros:
        match.output_rate_micros !== null && match.output_rate_micros !== undefined
          ? Number(match.output_rate_micros)
          : null,
      unitRateMicros:
        match.unit_rate_micros !== null && match.unit_rate_micros !== undefined
          ? Number(match.unit_rate_micros)
          : null,
      providerCurrency: (match.provider_currency as ReferenceCurrency) || 'USD',
      effectiveFrom: String(match.effective_from),
      effectiveTo: match.effective_to ? String(match.effective_to) : null,
      sourceReference: match.source_reference ? String(match.source_reference) : null,
    };
  }

  /**
   * Consulta a taxa cambial histórica em `exchange_rates` sem alterar taxas globais.
   */
  async resolveHistoricalExchangeRate(
    fromCurrency: ReferenceCurrency,
    toCurrency: ReferenceCurrency,
    occurredAtIso: string
  ): Promise<{ rate: number; date: string } | null> {
    if (fromCurrency === toCurrency) {
      return { rate: 1, date: occurredAtIso };
    }

    const { data, error } = await this.client
      .from('exchange_rates')
      .select('rate, created_at, updated_at')
      .eq('base_currency', fromCurrency)
      .eq('target_currency', toCurrency)
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) return null;

    const occurredMs = new Date(occurredAtIso).getTime();
    const historical =
      data.find((r) => {
        const ts = new Date(String(r.created_at || r.updated_at)).getTime();
        return Number.isFinite(ts) && ts <= occurredMs;
      }) || null;

    if (!historical || !Number.isFinite(Number(historical.rate)) || Number(historical.rate) <= 0) {
      return null;
    }

    return {
      rate: Number(historical.rate),
      date: String(historical.created_at || historical.updated_at || occurredAtIso),
    };
  }

  /**
   * Regista um evento analítico de utilização e custo de IA em `ai_usage_cost_events`.
   * Distingue rigorosamente ACTUAL, ESTIMATED e UNAVAILABLE. Nunca escreve no ledger.
   */
  async recordAiUsageCostEvent(input: RecordAiUsageInput): Promise<RecordedAiUsageEvent> {
    const occurredAt = input.occurredAt || new Date().toISOString();
    const referenceCurrency: ReferenceCurrency = input.referenceCurrency || 'AOA';
    const provider = input.provider.toUpperCase();
    const operationType = input.operationType.toUpperCase();

    const rateCard = await this.resolveHistoricalRateCard(
      provider,
      input.modelId,
      operationType,
      occurredAt
    );

    let costStatus: AiCostStatus = 'UNAVAILABLE';
    let providerCostMicros: number | null = null;
    const providerCurrency: ReferenceCurrency | null = rateCard?.providerCurrency || null;

    if (rateCard) {
      if (rateCard.unitType === 'TOKENS_1M') {
        const hasRealTokens =
          typeof input.inputTokens === 'number' && typeof input.outputTokens === 'number';
        const hasEstTokens =
          typeof input.estimatedInputTokens === 'number' &&
          typeof input.estimatedOutputTokens === 'number';

        if (
          hasRealTokens &&
          rateCard.inputRateMicros !== null &&
          rateCard.outputRateMicros !== null
        ) {
          providerCostMicros = Math.round(
            (input.inputTokens! * rateCard.inputRateMicros +
              input.outputTokens! * rateCard.outputRateMicros) /
              1_000_000
          );
          costStatus = 'ACTUAL';
        } else if (
          hasEstTokens &&
          rateCard.inputRateMicros !== null &&
          rateCard.outputRateMicros !== null
        ) {
          providerCostMicros = Math.round(
            (input.estimatedInputTokens! * rateCard.inputRateMicros +
              input.estimatedOutputTokens! * rateCard.outputRateMicros) /
              1_000_000
          );
          costStatus = 'ESTIMATED';
        }
      } else if (
        rateCard.unitType === 'MINUTE' &&
        typeof input.durationSeconds === 'number' &&
        rateCard.unitRateMicros !== null
      ) {
        providerCostMicros = Math.round((input.durationSeconds / 60) * rateCard.unitRateMicros);
        costStatus = 'ACTUAL';
      } else if (
        rateCard.unitType === 'IMAGE' &&
        typeof input.imagesCount === 'number' &&
        rateCard.unitRateMicros !== null
      ) {
        providerCostMicros = Math.round(input.imagesCount * rateCard.unitRateMicros);
        costStatus = 'ACTUAL';
      } else if (rateCard.unitType === 'REQUEST' && rateCard.unitRateMicros !== null) {
        providerCostMicros = rateCard.unitRateMicros;
        costStatus = 'ACTUAL';
      }
    }

    let exchangeRate: number | null = null;
    let exchangeRateDate: string | null = null;
    let costReferenceMinor: number | null = null;
    let missingExchangeRate = false;

    if (providerCostMicros !== null && providerCurrency) {
      const fx = await this.resolveHistoricalExchangeRate(
        providerCurrency,
        referenceCurrency,
        occurredAt
      );
      if (fx) {
        exchangeRate = fx.rate;
        exchangeRateDate = fx.date;
        // providerCostMicros (10^-6 major) -> minor units (10^-2 major) = / 10_000
        costReferenceMinor = Math.round((providerCostMicros * fx.rate) / 10_000);
      } else {
        missingExchangeRate = true;
        // Sem taxa cambial histórica: assinala ausência de conversão e marca custo indisponível na moeda de referência
        costStatus = 'UNAVAILABLE';
      }
    }

    const rowPayload = {
      user_id: input.userId,
      product_id: input.productId ?? null,
      project_id: input.projectId ?? null,
      credit_transaction_id: input.creditTransactionId ?? null,
      rate_card_id: rateCard?.id ?? null,
      provider,
      model_id: input.modelId,
      operation_type: operationType,
      input_tokens: input.inputTokens ?? null,
      output_tokens: input.outputTokens ?? null,
      duration_seconds: input.durationSeconds ?? null,
      images_count: input.imagesCount ?? null,
      credits_consumed: Math.max(0, input.creditsConsumed ?? 0),
      cost_status: costStatus,
      tariff_version: rateCard?.tariffVersion ?? null,
      provider_currency: providerCurrency,
      provider_cost_micros: providerCostMicros,
      exchange_rate: exchangeRate,
      exchange_rate_date: exchangeRateDate,
      reference_currency: referenceCurrency,
      cost_reference_minor: costReferenceMinor,
      metadata: {
        ...(input.metadata || {}),
        missingExchangeRate,
      },
      created_at: occurredAt,
    };

    const { data, error } = await this.client
      .from('ai_usage_cost_events')
      .insert(rowPayload)
      .select('id, created_at')
      .single();

    if (error || !data?.id) {
      throw new Error(`Falha ao registar evento de custo IA: ${error?.message || 'Erro'}`);
    }

    return {
      id: String(data.id),
      userId: input.userId,
      productId: input.productId ?? null,
      projectId: input.projectId ?? null,
      provider,
      modelId: input.modelId,
      operationType,
      inputTokens: input.inputTokens ?? null,
      outputTokens: input.outputTokens ?? null,
      creditsConsumed: Math.max(0, input.creditsConsumed ?? 0),
      costStatus,
      tariffVersion: rateCard?.tariffVersion ?? null,
      providerCurrency,
      providerCostMicros,
      exchangeRate,
      exchangeRateDate,
      referenceCurrency,
      costReferenceMinor,
      missingExchangeRate,
      createdAt: String(data.created_at || occurredAt),
    };
  }

  /**
   * Consulta analítica read-only de Product Economics (por produtor, produto ou global Admin).
   * NUNCA escreve no ledger financeiro.
   */
  async getEconomicsReport(
    actor: { userId: string; roles: UserRole[] },
    options: {
      scope?: 'CREATOR' | 'ADMIN';
      productId?: string | null;
      referenceCurrency?: ReferenceCurrency;
    } = {}
  ): Promise<ProductEconomicsReport> {
    const scope = options.scope || 'CREATOR';
    const referenceCurrency: ReferenceCurrency = options.referenceCurrency || 'AOA';

    if (scope === 'ADMIN' && !this.isAdminOrFinance(actor.roles)) {
      throw new Error(
        'RBAC_FORBIDDEN: Visão global administrativa de Product Economics requer role ADMIN, SUPER_ADMIN ou FINANCE.'
      );
    }

    // 1. Produtos no escopo autorizado (produtor vê apenas os seus)
    let prodQuery = this.client.from('products').select('id, title, creator_id');
    if (scope === 'CREATOR') {
      prodQuery = prodQuery.eq('creator_id', actor.userId);
    }
    if (options.productId) {
      prodQuery = prodQuery.eq('id', options.productId);
    }

    const { data: prodRows, error: prodErr } = await prodQuery;
    if (prodErr) throw new Error(`Falha ao carregar produtos para Product Economics: ${prodErr.message}`);

    const productsList = (prodRows || []) as Array<{ id: string; title: string; creator_id: string }>;
    if (options.productId && productsList.length === 0) {
      throw new Error('FORBIDDEN_OR_NOT_FOUND: Produto não encontrado ou não pertence a este produtor.');
    }

    const productIds = productsList.map((p) => p.id);

    // 2. Consultas paralelas 100% READ-ONLY às fontes operacionais e financeiras
    let costQuery = this.client.from('ai_usage_cost_events').select('*');
    let creditTxQuery = this.client.from('ai_credit_transactions').select('*');
    if (scope === 'CREATOR') {
      costQuery = costQuery.eq('user_id', actor.userId);
      creditTxQuery = creditTxQuery.eq('user_id', actor.userId);
    }

    const [
      costEventsRes,
      creditTxRes,
      orderItemsRes,
      refundsRes,
      affCommRes,
      sponsorRes,
      platformAccountsRes,
    ] = await Promise.all([
      costQuery,
      creditTxQuery,
      productIds.length > 0
        ? this.client.from('order_items').select('order_id, product_id, unit_amount_minor, quantity').in('product_id', productIds)
        : Promise.resolve({ data: [] }),
      productIds.length > 0
        ? this.client.from('refunds').select('order_id, amount_minor, status')
        : Promise.resolve({ data: [] }),
      productIds.length > 0
        ? this.client.from('affiliate_commissions').select('order_id, amount_minor, status')
        : Promise.resolve({ data: [] }),
      productIds.length > 0
        ? this.client.from('product_sponsorships').select('product_id, amount_paid_minor').in('product_id', productIds)
        : Promise.resolve({ data: [] }),
      this.client.from('ledger_accounts').select('id').eq('account_type', 'PLATFORM_REVENUE'),
    ]);

    const orderItems = (orderItemsRes.data || []) as Array<{
      order_id: string;
      product_id: string;
      unit_amount_minor: number | string;
      quantity?: number;
    }>;
    const orderIds = Array.from(new Set(orderItems.map((i) => i.order_id)));

    const [ordersRes, ledgerTxRes] = await Promise.all([
      orderIds.length > 0
        ? this.client.from('orders').select('id, status, discount_amount_minor, currency').in('id', orderIds)
        : Promise.resolve({ data: [] }),
      orderIds.length > 0
        ? this.client.from('ledger_transactions').select('id, reference_id').in('reference_id', orderIds)
        : Promise.resolve({ data: [] }),
    ]);

    const ordersById = new Map<string, { id: string; status: string; discount_amount_minor?: number | string }>();
    for (const o of (ordersRes.data || []) as Array<{ id: string; status: string; discount_amount_minor?: number | string }>) {
      ordersById.set(o.id, o);
    }

    // Ler taxas reais da plataforma no ledger (READ-ONLY) sem presumir 10% fixo
    const platformAccountIds = new Set(
      ((platformAccountsRes.data || []) as Array<{ id: string }>).map((a) => a.id)
    );
    const ledgerTxByOrderId = new Map<string, string[]>();
    const allLedgerTxIds: string[] = [];
    for (const ltx of (ledgerTxRes.data || []) as Array<{ id: string; reference_id: string }>) {
      allLedgerTxIds.push(ltx.id);
      const list = ledgerTxByOrderId.get(ltx.reference_id) || [];
      list.push(ltx.id);
      ledgerTxByOrderId.set(ltx.reference_id, list);
    }

    const platformFeeByOrderId = new Map<string, number>();
    if (allLedgerTxIds.length > 0 && platformAccountIds.size > 0) {
      const { data: entries } = await this.client
        .from('ledger_entries')
        .select('transaction_id, account_id, direction, amount_minor')
        .in('transaction_id', allLedgerTxIds);

      const txToOrder = new Map<string, string>();
      for (const [oid, txIds] of ledgerTxByOrderId.entries()) {
        for (const tid of txIds) txToOrder.set(tid, oid);
      }

      for (const entry of (entries || []) as Array<{
        transaction_id: string;
        account_id: string;
        direction: string;
        amount_minor: number | string;
      }>) {
        if (entry.direction === 'CREDIT' && platformAccountIds.has(entry.account_id)) {
          const oid = txToOrder.get(entry.transaction_id);
          if (oid) {
            platformFeeByOrderId.set(
              oid,
              (platformFeeByOrderId.get(oid) || 0) + Number(entry.amount_minor || 0)
            );
          }
        }
      }
    }

    const refundsByOrderId = new Map<string, number>();
    for (const rf of (refundsRes.data || []) as Array<{ order_id: string; amount_minor: number | string; status: string }>) {
      if (rf.status === 'APPROVED') {
        refundsByOrderId.set(rf.order_id, (refundsByOrderId.get(rf.order_id) || 0) + Number(rf.amount_minor || 0));
      }
    }

    const affByOrderId = new Map<string, number>();
    for (const ac of (affCommRes.data || []) as Array<{ order_id: string; amount_minor: number | string; status: string }>) {
      if (ac.status === 'AVAILABLE' || ac.status === 'PAID') {
        affByOrderId.set(ac.order_id, (affByOrderId.get(ac.order_id) || 0) + Number(ac.amount_minor || 0));
      }
    }

    const sponsorsByProduct = new Map<string, number>();
    for (const sp of (sponsorRes.data || []) as Array<{ product_id: string; amount_paid_minor: number | string }>) {
      sponsorsByProduct.set(
        sp.product_id,
        (sponsorsByProduct.get(sp.product_id) || 0) + Number(sp.amount_paid_minor || 0)
      );
    }

    // Créditos consumidos (separa explicitamente por product_id vs não atribuídos; não inventa atribuições antigas)
    const creditsByProduct = new Map<string, number>();
    let unassignedCredits = 0;
    for (const tx of (creditTxRes.data || []) as Array<{
      product_id?: string | null;
      delta_credits: number;
    }>) {
      const delta = Number(tx.delta_credits || 0);
      if (delta >= 0) continue; // apenas consumos
      const consumed = Math.abs(delta);
      if (tx.product_id) {
        creditsByProduct.set(tx.product_id, (creditsByProduct.get(tx.product_id) || 0) + consumed);
      } else {
        unassignedCredits += consumed;
      }
    }

    // Eventos de custo IA
    const costEvents = (costEventsRes.data || []) as Array<Record<string, unknown>>;
    const eventsByProduct = new Map<string, Array<Record<string, unknown>>>();
    const unassignedUsage = {
      creditsConsumed: unassignedCredits,
      projectOnlyOperations: 0,
      unattributedOperations: 0,
      actualCostMinor: 0,
      estimatedCostMinor: 0,
      unavailableOperations: 0,
    };

    const adminProviderMap = new Map<
      string,
      { provider: string; operations: number; actualCostMinor: number; estimatedCostMinor: number; unavailableOps: number }
    >();
    const adminModelMap = new Map<
      string,
      { provider: string; modelId: string; operations: number; actualCostMinor: number; estimatedCostMinor: number }
    >();

    for (const ev of costEvents) {
      const pid = (ev.product_id as string | null) ?? null;
      const projId = (ev.project_id as string | null) ?? null;
      const cStatus = String(ev.cost_status || 'UNAVAILABLE') as AiCostStatus;
      const costMinor = ev.cost_reference_minor !== null && ev.cost_reference_minor !== undefined
        ? Number(ev.cost_reference_minor)
        : 0;
      const provider = String(ev.provider || 'UNKNOWN');
      const modelId = String(ev.model_id || 'unknown');

      const pAgg = adminProviderMap.get(provider) || {
        provider,
        operations: 0,
        actualCostMinor: 0,
        estimatedCostMinor: 0,
        unavailableOps: 0,
      };
      pAgg.operations += 1;
      if (cStatus === 'ACTUAL') pAgg.actualCostMinor += costMinor;
      else if (cStatus === 'ESTIMATED') pAgg.estimatedCostMinor += costMinor;
      else pAgg.unavailableOps += 1;
      adminProviderMap.set(provider, pAgg);

      const mKey = `${provider}::${modelId}`;
      const mAgg = adminModelMap.get(mKey) || {
        provider,
        modelId,
        operations: 0,
        actualCostMinor: 0,
        estimatedCostMinor: 0,
      };
      mAgg.operations += 1;
      if (cStatus === 'ACTUAL') mAgg.actualCostMinor += costMinor;
      else if (cStatus === 'ESTIMATED') mAgg.estimatedCostMinor += costMinor;
      adminModelMap.set(mKey, mAgg);

      if (pid) {
        const list = eventsByProduct.get(pid) || [];
        list.push(ev);
        eventsByProduct.set(pid, list);
      } else {
        if (projId) unassignedUsage.projectOnlyOperations += 1;
        else unassignedUsage.unattributedOperations += 1;

        if (cStatus === 'ACTUAL') unassignedUsage.actualCostMinor += costMinor;
        else if (cStatus === 'ESTIMATED') unassignedUsage.estimatedCostMinor += costMinor;
        else unassignedUsage.unavailableOperations += 1;
      }
    }

    // 3. Montar economia por produto
    const items: ProductEconomicsItem[] = productsList.map((prod) => {
      const prodItems = orderItems.filter((i) => i.product_id === prod.id);
      const seenOrders = new Set<string>();
      let grossRevenueMinor = 0;
      let discountsMinor = 0;
      let refundsMinor = 0;
      let affiliateCommissionsMinor = 0;
      let platformFeesFromLedgerMinor = 0;

      for (const item of prodItems) {
        const ord = ordersById.get(item.order_id);
        if (!ord || (ord.status !== 'PAID' && ord.status !== 'REFUNDED')) continue;
        grossRevenueMinor += Number(item.unit_amount_minor || 0) * Number(item.quantity || 1);

        if (!seenOrders.has(ord.id)) {
          seenOrders.add(ord.id);
          discountsMinor += Number(ord.discount_amount_minor || 0);
          refundsMinor += refundsByOrderId.get(ord.id) || 0;
          affiliateCommissionsMinor += affByOrderId.get(ord.id) || 0;
          platformFeesFromLedgerMinor += platformFeeByOrderId.get(ord.id) || 0;
        }
      }

      const sponsorshipsMinor = sponsorsByProduct.get(prod.id) || 0;
      const pEvents = eventsByProduct.get(prod.id) || [];

      let aiActualCostMinor = 0;
      let aiEstimatedCostMinor = 0;
      let aiUnavailableOperations = 0;
      let aiUnconvertedOperations = 0;
      let totalInputTokens = 0;
      let totalOutputTokens = 0;
      let eventCreditsSum = 0;
      const breakdownMap = new Map<
        string,
        { provider: string; modelId: string; operations: number; actualCostMinor: number; estimatedCostMinor: number; unavailableOps: number }
      >();

      for (const ev of pEvents) {
        const cStatus = String(ev.cost_status || 'UNAVAILABLE') as AiCostStatus;
        const costMinor =
          ev.cost_reference_minor !== null && ev.cost_reference_minor !== undefined
            ? Number(ev.cost_reference_minor)
            : 0;
        const meta = (ev.metadata as Record<string, unknown>) || {};
        if (meta.missingExchangeRate) aiUnconvertedOperations += 1;

        totalInputTokens += Number(ev.input_tokens || 0);
        totalOutputTokens += Number(ev.output_tokens || 0);
        eventCreditsSum += Number(ev.credits_consumed || 0);

        if (cStatus === 'ACTUAL') aiActualCostMinor += costMinor;
        else if (cStatus === 'ESTIMATED') aiEstimatedCostMinor += costMinor;
        else aiUnavailableOperations += 1;

        const provider = String(ev.provider || 'UNKNOWN');
        const modelId = String(ev.model_id || 'unknown');
        const key = `${provider}::${modelId}`;
        const cur = breakdownMap.get(key) || {
          provider,
          modelId,
          operations: 0,
          actualCostMinor: 0,
          estimatedCostMinor: 0,
          unavailableOps: 0,
        };
        cur.operations += 1;
        if (cStatus === 'ACTUAL') cur.actualCostMinor += costMinor;
        else if (cStatus === 'ESTIMATED') cur.estimatedCostMinor += costMinor;
        else cur.unavailableOps += 1;
        breakdownMap.set(key, cur);
      }

      const creditsConsumed = Math.max(creditsByProduct.get(prod.id) || 0, eventCreditsSum);
      const incompleteReasons: string[] = [];
      if (aiUnavailableOperations > 0) {
        incompleteReasons.push(
          `${aiUnavailableOperations} operação(ões) de IA com custo indisponível (UNAVAILABLE).`
        );
      }
      if (aiUnconvertedOperations > 0) {
        incompleteReasons.push(
          `${aiUnconvertedOperations} operação(ões) sem taxa cambial histórica para ${referenceCurrency}.`
        );
      }

      const totalKnownAiCostMinor = aiActualCostMinor + aiEstimatedCostMinor;
      const totalKnownVariableCosts =
        discountsMinor +
        refundsMinor +
        affiliateCommissionsMinor +
        platformFeesFromLedgerMinor +
        sponsorshipsMinor +
        totalKnownAiCostMinor;

      const marginStatus: 'COMPLETE' | 'INCOMPLETE' =
        incompleteReasons.length > 0 ? 'INCOMPLETE' : 'COMPLETE';

      const contributionMarginMinor =
        marginStatus === 'COMPLETE' ? grossRevenueMinor - totalKnownVariableCosts : null;
      const contributionMarginPercent =
        contributionMarginMinor !== null && grossRevenueMinor > 0
          ? Number(((contributionMarginMinor / grossRevenueMinor) * 100).toFixed(2))
          : null;

      return {
        productId: prod.id,
        productTitle: prod.title,
        creatorId: prod.creator_id,
        referenceCurrency,
        creditsConsumed,
        aiOperationsCount: pEvents.length,
        aiActualCostMinor,
        aiEstimatedCostMinor,
        aiUnavailableOperations,
        aiUnconvertedOperations,
        totalInputTokens,
        totalOutputTokens,
        providerBreakdown: Array.from(breakdownMap.values()),
        grossRevenueMinor,
        discountsMinor,
        refundsMinor,
        affiliateCommissionsMinor,
        platformFeesFromLedgerMinor,
        sponsorshipsMinor,
        contributionMarginMinor,
        contributionMarginPercent,
        marginStatus,
        incompleteReasons,
      };
    });

    // Auditoria obrigatória para acesso administrativo global
    let adminGlobal: ProductEconomicsReport['adminGlobal'];
    if (scope === 'ADMIN') {
      const { data: tariffs } = await this.client
        .from('ai_provider_rate_cards')
        .select('id')
        .eq('is_active', true);

      adminGlobal = {
        byProvider: Array.from(adminProviderMap.values()),
        byModel: Array.from(adminModelMap.values()),
        activeTariffsCount: (tariffs || []).length,
      };

      await this.client.from('audit_logs').insert({
        actor_id: actor.userId,
        actor_role: actor.roles[0] || 'ADMIN',
        action: 'analytics:product_economics_admin_view',
        entity: 'product_economics',
        entity_id: options.productId || 'global',
        after_state: {
          productsCount: items.length,
          referenceCurrency,
          unassignedOps:
            unassignedUsage.projectOnlyOperations + unassignedUsage.unattributedOperations,
        },
        request_id: `econ_${Date.now()}`,
      });
    }

    const summary = {
      totalProducts: items.length,
      totalCreditsConsumed:
        items.reduce((s, i) => s + i.creditsConsumed, 0) + unassignedUsage.creditsConsumed,
      totalAiOperations:
        items.reduce((s, i) => s + i.aiOperationsCount, 0) +
        unassignedUsage.projectOnlyOperations +
        unassignedUsage.unattributedOperations,
      totalAiActualCostMinor:
        items.reduce((s, i) => s + i.aiActualCostMinor, 0) + unassignedUsage.actualCostMinor,
      totalAiEstimatedCostMinor:
        items.reduce((s, i) => s + i.aiEstimatedCostMinor, 0) + unassignedUsage.estimatedCostMinor,
      totalAiUnavailableOperations:
        items.reduce((s, i) => s + i.aiUnavailableOperations, 0) +
        unassignedUsage.unavailableOperations,
      productsWithIncompleteMargin: items.filter((i) => i.marginStatus === 'INCOMPLETE').length,
      totalGrossRevenueMinor: items.reduce((s, i) => s + i.grossRevenueMinor, 0),
      totalContributionMarginMinor: items.reduce(
        (s, i) => s + (i.contributionMarginMinor ?? 0),
        0
      ),
    };

    return {
      scope,
      referenceCurrency,
      generatedAt: new Date().toISOString(),
      summary,
      unassignedUsage,
      products: items,
      adminGlobal,
    };
  }
}
