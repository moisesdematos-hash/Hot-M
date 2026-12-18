import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserRole } from '@/core/security/rbac';

export type CommercialReadinessStatus = 'PRONTO' | 'PENDENTE' | 'BLOQUEADO';

export interface CommercialRequirementItem {
  code: string;
  label: string;
  detail: string;
  severity: 'OK' | 'PENDING' | 'BLOCKER';
}

export interface CommercialReadinessReport {
  productId: string;
  productTitle: string;
  currentProductStatus: string;
  status: CommercialReadinessStatus;
  canPublish: boolean;
  satisfiedRequirements: CommercialRequirementItem[];
  pendingRequirements: CommercialRequirementItem[];
  blockers: CommercialRequirementItem[];
  recommendations: string[];
  offerSummary: {
    offerId: string | null;
    priceId: string | null;
    amountMinor: number | null;
    currency: string | null;
  };
  affiliateSummary: {
    enabled: boolean;
    commissionPercentage: number | null;
    valid: boolean;
  };
  validatedAt: string;
}

const VALID_CURRENCIES = new Set(['AOA', 'USD', 'EUR', 'BRL']);

export class CommercialReadinessService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private isAdmin(roles: UserRole[] = []): boolean {
    return roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN' || r === 'COMPLIANCE');
  }

  async evaluate(
    productId: string,
    actor?: { userId: string; roles: UserRole[] }
  ): Promise<CommercialReadinessReport> {
    const validatedAt = new Date().toISOString();

    const { data: product, error: prodErr } = await this.client
      .from('products')
      .select(
        'id, creator_id, title, slug, description, product_type, status, cover_image_url, asset_file_url'
      )
      .eq('id', productId)
      .maybeSingle();

    if (prodErr || !product) {
      throw new Error('PRODUCT_NOT_FOUND: Produto não encontrado para validação comercial.');
    }

    if (actor && product.creator_id !== actor.userId && !this.isAdmin(actor.roles)) {
      throw new Error(
        'FORBIDDEN: Apenas o proprietário do produto ou um administrador pode validar a prontidão comercial.'
      );
    }

    const satisfied: CommercialRequirementItem[] = [];
    const pending: CommercialRequirementItem[] = [];
    const blockers: CommercialRequirementItem[] = [];
    const recommendations: string[] = [];

    // 1. Estado do Produto (Bloqueio se SUSPENDED ou ARCHIVED)
    const statusStr = String(product.status || 'DRAFT');
    if (statusStr === 'SUSPENDED' || statusStr === 'ARCHIVED') {
      blockers.push({
        code: 'PRODUCT_STATUS_BLOCKED',
        label: 'Estado do produto bloqueado',
        detail: `O produto encontra-se no estado ${statusStr} e não pode ser comercializado.`,
        severity: 'BLOCKER',
      });
      recommendations.push('Reative o produto para Rascunho/Revisão antes de solicitar publicação.');
    } else {
      satisfied.push({
        code: 'PRODUCT_STATUS_OK',
        label: 'Estado base elegível',
        detail: `Estado atual: ${statusStr}.`,
        severity: 'OK',
      });
    }

    // 2. Dados obrigatórios (Título + Descrição)
    const hasTitle = typeof product.title === 'string' && product.title.trim().length >= 3;
    const hasDesc = typeof product.description === 'string' && product.description.trim().length >= 10;
    if (hasTitle && hasDesc) {
      satisfied.push({
        code: 'BASIC_INFO_OK',
        label: 'Dados comerciais obrigatórios preenchidos',
        detail: 'Título e descrição comercial válidos.',
        severity: 'OK',
      });
    } else {
      pending.push({
        code: 'BASIC_INFO_MISSING',
        label: 'Título ou descrição incompletos',
        detail: 'Defina um título (>= 3 caracteres) e uma descrição comercial (>= 10 caracteres).',
        severity: 'PENDING',
      });
      recommendations.push('Complete o título e a descrição comercial do produto.');
    }

    // 3. Capa ou Vídeo Preview (recomendado — não bloqueia a publicação, pois o Hotplace usa capa padrão elegante)
    if (typeof product.cover_image_url === 'string' && product.cover_image_url.trim().length > 5) {
      satisfied.push({
        code: 'COVER_MEDIA_OK',
        label: 'Capa ou vídeo de apresentação definido',
        detail: 'Mídia visual configurada para o Hotplace.',
        severity: 'OK',
      });
    } else {
      recommendations.push('Recomendado: carregue uma capa ou vídeo preview de 8s para aumentar os cliques no Hotplace.');
    }

    // 4. Oferta Ativa & Preço Real (ZERO fallback artificial de 25.000 Kz)
    const { data: offers } = await this.client
      .from('offers')
      .select('id, is_default, is_active')
      .eq('product_id', productId);

    const activeOffer =
      (offers || []).find((o) => o.is_active && o.is_default) ||
      (offers || []).find((o) => o.is_active) ||
      null;

    let priceRow: { id: string; amount_minor: unknown; currency: string; is_active?: boolean } | null =
      null;

    if (activeOffer?.id) {
      satisfied.push({
        code: 'OFFER_ACTIVE_OK',
        label: 'Oferta comercial ativa',
        detail: `Oferta ${activeOffer.id} ativa.`,
        severity: 'OK',
      });

      const { data: prices } = await this.client
        .from('prices')
        .select('id, amount_minor, currency, is_active')
        .eq('offer_id', activeOffer.id);

      priceRow =
        (prices || []).find((p) => p.is_active !== false) ||
        (prices || [])[0] ||
        null;
    } else {
      pending.push({
        code: 'OFFER_MISSING',
        label: 'Nenhuma oferta comercial ativa',
        detail: 'Crie uma oferta ativa para permitir a comercialização deste produto.',
        severity: 'PENDING',
      });
      recommendations.push('Configure uma oferta principal ativa na página de edição do produto.');
    }

    const parsedAmount =
      priceRow && priceRow.amount_minor !== null && priceRow.amount_minor !== undefined
        ? Number(priceRow.amount_minor)
        : null;
    const priceCurrency = priceRow?.currency ? String(priceRow.currency).toUpperCase() : null;
    const isExplicitFreeLead =
      String(product.title || '').toLowerCase().includes('[grátis]') ||
      String(product.slug || '').toLowerCase().startsWith('gratis-');

    if (parsedAmount === null || Number.isNaN(parsedAmount)) {
      if (statusStr === 'PUBLISHED') {
        blockers.push({
          code: 'PUBLISHED_WITHOUT_PRICE',
          label: 'Produto publicado sem preço real',
          detail:
            'Inconsistência crítica: produto marcado como PUBLISHED sem preço configurado em prices.',
          severity: 'BLOCKER',
        });
      } else {
        pending.push({
          code: 'PRICE_MISSING',
          label: 'Preço comercial não definido',
          detail: 'Defina explicitamente o preço real em Kwanzas (ou USD/EUR/BRL).',
          severity: 'PENDING',
        });
      }
      recommendations.push('Defina um preço explícito e válido antes de publicar no Hotplace.');
    } else if (parsedAmount < 0) {
      blockers.push({
        code: 'PRICE_NEGATIVE',
        label: 'Preço negativo inválido',
        detail: `O preço registado (${parsedAmount}) é negativo e bloqueia a comercialização.`,
        severity: 'BLOCKER',
      });
      recommendations.push('Corrija o preço para um valor positivo válido.');
    } else if (parsedAmount === 0 && !isExplicitFreeLead) {
      pending.push({
        code: 'PRICE_ZERO_NON_FREE',
        label: 'Preço igual a 0 sem marcação de Isca Gratuita',
        detail:
          'Produtos pagos exigem preço positivo (> 0). Para isca gratuita, marque explicitamente como [Grátis].',
        severity: 'PENDING',
      });
      recommendations.push('Defina um preço positivo (> 0) ou configure o produto como Isca Gratuita.');
    } else if (!priceCurrency || !VALID_CURRENCIES.has(priceCurrency)) {
      blockers.push({
        code: 'CURRENCY_INVALID',
        label: 'Moeda comercial inválida',
        detail: `Moeda "${priceCurrency || 'N/A'}" não suportada. Utilize AOA, USD, EUR ou BRL.`,
        severity: 'BLOCKER',
      });
      recommendations.push('Defina a moeda comercial válida (AOA, USD, EUR ou BRL).');
    } else {
      satisfied.push({
        code: 'PRICE_VALID_OK',
        label: 'Preço real e moeda válidos',
        detail: `${(parsedAmount / 100).toLocaleString('pt-AO')} ${priceCurrency}.`,
        severity: 'OK',
      });
    }

    // 5. Entregável ou Modalidade de Acesso Válida
    const isFlexibleAccessType = ['SAAS', 'WEBSITE', 'SUBSCRIPTION', 'AI_AGENT'].includes(
      String(product.product_type || '')
    );
    let hasDeliverable =
      (typeof product.asset_file_url === 'string' && product.asset_file_url.trim().length > 0) ||
      isFlexibleAccessType;

    if (!hasDeliverable && product.product_type === 'COURSE') {
      const { data: courses } = await this.client
        .from('courses')
        .select('id')
        .eq('product_id', productId)
        .limit(1);
      const courseId = courses?.[0]?.id;
      if (courseId) {
        const { data: mods } = await this.client
          .from('course_modules')
          .select('id')
          .eq('course_id', courseId);
        const modIds = (mods || []).map((m) => m.id);
        if (modIds.length > 0) {
          const { data: lessons } = await this.client
            .from('course_lessons')
            .select('id')
            .in('module_id', modIds)
            .limit(1);
          hasDeliverable = Boolean(lessons && lessons.length > 0);
        }
      }
    }

    if (hasDeliverable) {
      satisfied.push({
        code: 'DELIVERABLE_OK',
        label: 'Entregável ou aulas LMS vinculados',
        detail: 'Modalidade de entrega imediata confirmada.',
        severity: 'OK',
      });
    } else {
      pending.push({
        code: 'DELIVERABLE_MISSING',
        label: 'Entregável ou aulas em falta',
        detail:
          product.product_type === 'COURSE'
            ? 'Adicione pelo menos 1 aula ao curso no LMS.'
            : 'Vincule o ficheiro digital ou URL de entrega do produto.',
        severity: 'PENDING',
      });
      recommendations.push(
        product.product_type === 'COURSE'
          ? 'Adicione módulos e aulas ao curso antes de publicar.'
          : 'Carregue o entregável final ou vincule um ativo da Biblioteca Partilhada.'
      );
    }

    // 6. Página de Vendas Publicada
    const { data: salesPage } = await this.client
      .from('sales_pages')
      .select('id, is_published')
      .eq('product_id', productId)
      .maybeSingle();

    if (salesPage?.is_published) {
      satisfied.push({
        code: 'SALES_PAGE_PUBLISHED_OK',
        label: 'Página de vendas publicada',
        detail: `Página /p/${product.slug} ativa.`,
        severity: 'OK',
      });
    } else {
      pending.push({
        code: 'SALES_PAGE_UNPUBLISHED',
        label: 'Página de vendas ainda não publicada',
        detail: 'Publique a página de vendas comercial do produto antes de ir para o Hotplace.',
        severity: 'PENDING',
      });
      recommendations.push('Revise e publique a página de vendas em Configurar Página de Vendas.');
    }

    // 7. Programa de Afiliados (Opcional — mas se ativo, deve usar commission_percentage válido 1..75)
    const { data: affProg } = await this.client
      .from('affiliate_programs')
      .select('id, commission_percentage, cookie_duration_days, is_active')
      .eq('product_id', productId)
      .maybeSingle();

    let affiliateEnabled = false;
    let affiliatePct: number | null = null;
    let affiliateValid = true;

    if (affProg && affProg.is_active) {
      affiliateEnabled = true;
      affiliatePct =
        affProg.commission_percentage !== null && affProg.commission_percentage !== undefined
          ? Number(affProg.commission_percentage)
          : null;

      if (
        affiliatePct === null ||
        Number.isNaN(affiliatePct) ||
        affiliatePct < 1 ||
        affiliatePct > 75 ||
        Number(affProg.cookie_duration_days || 0) <= 0
      ) {
        affiliateValid = false;
        blockers.push({
          code: 'AFFILIATE_COMMISSION_INVALID',
          label: 'Comissão de afiliados inválida',
          detail: `Programa de afiliados ativo com commission_percentage=${String(affiliatePct)} fora do intervalo permitido (1% a 75%).`,
          severity: 'BLOCKER',
        });
        recommendations.push('Ajuste a comissão de afiliados para um valor entre 1% e 75%.');
      } else {
        satisfied.push({
          code: 'AFFILIATE_PROGRAM_OK',
          label: 'Programa de afiliados válido',
          detail: `Comissão configurada: ${affiliatePct}% (${affProg.cookie_duration_days} dias).`,
          severity: 'OK',
        });
      }
    }

    const status: CommercialReadinessStatus =
      blockers.length > 0 ? 'BLOQUEADO' : pending.length > 0 ? 'PENDENTE' : 'PRONTO';

    return {
      productId: String(product.id),
      productTitle: String(product.title || ''),
      currentProductStatus: statusStr,
      status,
      canPublish: status === 'PRONTO',
      satisfiedRequirements: satisfied,
      pendingRequirements: pending,
      blockers,
      recommendations,
      offerSummary: {
        offerId: activeOffer?.id ? String(activeOffer.id) : null,
        priceId: priceRow?.id ? String(priceRow.id) : null,
        amountMinor: parsedAmount,
        currency: priceCurrency,
      },
      affiliateSummary: {
        enabled: affiliateEnabled,
        commissionPercentage: affiliatePct,
        valid: affiliateValid,
      },
      validatedAt,
    };
  }
}
