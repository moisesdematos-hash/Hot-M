import { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  AspectRatio,
  AspectRatioEnum,
  GeneratedEbook,
  VisualStyle,
  VisualStyleEnum,
  WhiteboardScene,
} from './whiteboard-service';

export const StudioModeEnum = z.enum([
  'WHITEBOARD',
  'AVATAR',
  'HYBRID',
  'EBOOK',
  'TEMPLATES',
  'MULTI_STUDIO',
]);
export type StudioMode = z.infer<typeof StudioModeEnum>;

export const ProductionStatusEnum = z.enum([
  'IDEATION',
  'IN_PROGRESS',
  'READY_FOR_COMMERCE',
  'PROMOTED',
  'ARCHIVED',
]);
export type ProductionStatus = z.infer<typeof ProductionStatusEnum>;

export const ProjectCurrencyEnum = z.enum(['AOA', 'USD', 'EUR', 'BRL']);
export type ProjectCurrency = z.infer<typeof ProjectCurrencyEnum>;

export const createProjectSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  title: z.string().min(2, 'Nome do projeto obrigatório').max(180),
  mode: StudioModeEnum.default('WHITEBOARD'),
  visualStyle: VisualStyleEnum.default('COLORFUL_PREMIUM'),
  aspectRatio: AspectRatioEnum.default('16:9'),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).default('pt-AO'),
  topic: z.string().min(2).max(240),
  summary: z.string().max(2000).optional().nullable(),
  niche: z.string().max(64).optional().nullable(),
  coverImageUrl: z.string().url().optional().or(z.literal('')).nullable(),
  suggestedPriceMinor: z.number().int().min(0).optional().nullable(),
  currency: ProjectCurrencyEnum.default('AOA'),
  productionStatus: ProductionStatusEnum.default('IDEATION'),
  activeStudios: z.array(StudioModeEnum).optional(),
  targetAudience: z.string().max(240).optional().nullable(),
  scenes: z.array(z.record(z.string(), z.unknown())).default([]),
  ebookContent: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const updateProjectSchema = z.object({
  title: z.string().min(2).max(180).optional(),
  mode: StudioModeEnum.optional(),
  visualStyle: VisualStyleEnum.optional(),
  aspectRatio: AspectRatioEnum.optional(),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional(),
  topic: z.string().min(2).max(240).optional(),
  summary: z.string().max(2000).optional().nullable(),
  niche: z.string().max(64).optional().nullable(),
  coverImageUrl: z.string().url().optional().or(z.literal('')).nullable(),
  suggestedPriceMinor: z.number().int().min(0).optional().nullable(),
  currency: ProjectCurrencyEnum.optional(),
  productionStatus: ProductionStatusEnum.optional(),
  activeStudios: z.array(StudioModeEnum).optional(),
  targetAudience: z.string().max(240).optional().nullable(),
  scenes: z.array(z.record(z.string(), z.unknown())).optional(),
  ebookContent: z.record(z.string(), z.unknown()).optional().nullable(),
  lastVideoUrl: z.string().url().optional().or(z.literal('')).nullable(),
});

export const promoteProjectSchema = z.object({
  idempotencyKey: z.string().min(4).max(120).optional(),
  productType: z
    .enum(['COURSE', 'DIGITAL_DOWNLOAD', 'SAAS', 'WEBSITE', 'AI_AGENT', 'SUBSCRIPTION'])
    .optional(),
  priceAmountMinor: z.number().int().min(0).optional().nullable(),
  currency: ProjectCurrencyEnum.optional(),
  offerName: z.string().min(2).max(120).optional(),
  enableAffiliate: z.boolean().default(false),
  affiliateCommissionPercentage: z.number().int().min(1).max(75).optional(),
});

export interface PromoteProjectResult {
  productId: string;
  projectId: string;
  created: boolean;
  offerId: string | null;
  priceId: string | null;
  priceAmountMinor: number | null;
  currency: ProjectCurrency;
  status: 'DRAFT';
  commercialReadiness: 'PENDENTE' | 'EM_PREPARACAO';
  missingFields: string[];
}

export interface WhiteboardProjectRecord {
  id: string;
  userId: string;
  productId: string | null;
  title: string;
  mode: StudioMode;
  visualStyle: VisualStyle;
  aspectRatio: AspectRatio;
  language: string;
  topic: string;
  summary: string | null;
  niche: string | null;
  coverImageUrl: string | null;
  suggestedPriceMinor: number | null;
  currency: ProjectCurrency;
  productionStatus: ProductionStatus;
  activeStudios: StudioMode[];
  targetAudience: string | null;
  scenes: WhiteboardScene[];
  ebookContent: GeneratedEbook | null;
  lastVideoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

function buildSafeSlug(title: string, projectId: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const prefix = base.length >= 3 ? base.slice(0, 64) : 'produto-studio';
  const suffix = projectId.replace(/-/g, '').slice(0, 6);
  return `${prefix}-${suffix}`;
}

export class WhiteboardProjectService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private mapRow(row: Record<string, unknown>): WhiteboardProjectRecord {
    const mode = (row.mode as StudioMode) || 'WHITEBOARD';
    const rawStudios = Array.isArray(row.active_studios)
      ? (row.active_studios as StudioMode[])
      : [mode];

    return {
      id: String(row.id),
      userId: String(row.user_id),
      productId: (row.product_id as string | null) ?? null,
      title: String(row.title),
      mode,
      visualStyle: (row.visual_style as VisualStyle) || 'COLORFUL_PREMIUM',
      aspectRatio: (row.aspect_ratio as AspectRatio) || '16:9',
      language: String(row.language || 'pt-AO'),
      topic: String(row.topic || ''),
      summary: (row.summary as string | null) ?? null,
      niche: (row.niche as string | null) ?? null,
      coverImageUrl: (row.cover_image_url as string | null) ?? null,
      suggestedPriceMinor:
        row.suggested_price_minor !== null && row.suggested_price_minor !== undefined
          ? Number(row.suggested_price_minor)
          : null,
      currency: ((row.currency as ProjectCurrency) || 'AOA'),
      productionStatus: ((row.production_status as ProductionStatus) ||
        (row.product_id ? 'PROMOTED' : 'IDEATION')),
      activeStudios: rawStudios.length > 0 ? rawStudios : [mode],
      targetAudience: (row.target_audience as string | null) ?? null,
      scenes: Array.isArray(row.scenes) ? (row.scenes as WhiteboardScene[]) : [],
      ebookContent: (row.ebook_content as GeneratedEbook | null) ?? null,
      lastVideoUrl: (row.last_video_url as string | null) ?? null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async listProjects(userId: string, productId?: string | null): Promise<WhiteboardProjectRecord[]> {
    let query = this.client
      .from('whiteboard_projects')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(50);

    if (productId) {
      query = query.eq('product_id', productId);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Falha ao listar projetos do estúdio: ${error.message}`);
    }

    return (data || []).map((row) => this.mapRow(row as Record<string, unknown>));
  }

  async getProject(userId: string, projectId: string): Promise<WhiteboardProjectRecord> {
    const { data, error } = await this.client
      .from('whiteboard_projects')
      .select('*')
      .eq('id', projectId)
      .maybeSingle();

    if (error || !data) {
      throw new Error('PROJECT_NOT_FOUND: Projeto não encontrado.');
    }
    if (data.user_id !== userId) {
      throw new Error('FORBIDDEN: Você não tem permissão para aceder a este projeto.');
    }

    return this.mapRow(data as Record<string, unknown>);
  }

  async createProject(
    userId: string,
    input: z.infer<typeof createProjectSchema>
  ): Promise<WhiteboardProjectRecord> {
    const activeStudios =
      input.activeStudios && input.activeStudios.length > 0
        ? Array.from(new Set(input.activeStudios))
        : [input.mode];

    const extendedPayload: Record<string, unknown> = {
      user_id: userId,
      product_id: input.productId ?? null,
      title: input.title.trim(),
      mode: input.mode,
      visual_style: input.visualStyle,
      aspect_ratio: input.aspectRatio,
      language: input.language,
      topic: input.topic.trim(),
      summary: input.summary?.trim() || null,
      niche: input.niche?.trim() || null,
      cover_image_url: input.coverImageUrl || null,
      suggested_price_minor: input.suggestedPriceMinor ?? null,
      currency: input.currency,
      production_status: input.productId ? 'PROMOTED' : input.productionStatus,
      active_studios: activeStudios,
      target_audience: input.targetAudience?.trim() || null,
      scenes: input.scenes,
      ebook_content: input.ebookContent ?? null,
    };

    const { data, error } = await this.client
      .from('whiteboard_projects')
      .insert(extendedPayload)
      .select('*')
      .single();

    if (error) {
      // Compatibilidade se a migração 20260325 ainda não foi aplicada no Supabase remoto
      if (/column .* does not exist/i.test(error.message)) {
        const legacyMode =
          input.mode === 'TEMPLATES' || input.mode === 'MULTI_STUDIO' ? 'WHITEBOARD' : input.mode;
        const { data: legacyData, error: legacyErr } = await this.client
          .from('whiteboard_projects')
          .insert({
            user_id: userId,
            product_id: input.productId ?? null,
            title: input.title.trim(),
            mode: legacyMode,
            visual_style: input.visualStyle,
            aspect_ratio: input.aspectRatio,
            language: input.language,
            topic: input.topic.trim(),
            target_audience: input.targetAudience?.trim() || null,
            scenes: input.scenes,
            ebook_content: input.ebookContent ?? null,
          })
          .select('*')
          .single();

        if (legacyErr || !legacyData) {
          throw new Error(`Falha ao criar projeto: ${legacyErr?.message || 'Erro desconhecido'}`);
        }
        return this.mapRow(legacyData as Record<string, unknown>);
      }
      throw new Error(`Falha ao criar projeto: ${error.message}`);
    }

    if (!data) {
      throw new Error('Falha ao criar projeto: resposta vazia.');
    }

    return this.mapRow(data as Record<string, unknown>);
  }

  async updateProject(
    userId: string,
    projectId: string,
    patch: z.infer<typeof updateProjectSchema>
  ): Promise<WhiteboardProjectRecord> {
    const existing = await this.getProject(userId, projectId);

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.title !== undefined) payload.title = patch.title.trim();
    if (patch.mode !== undefined) {
      payload.mode = patch.mode;
      const mergedStudios = Array.from(new Set([...existing.activeStudios, patch.mode]));
      payload.active_studios = mergedStudios;
    }
    if (patch.visualStyle !== undefined) payload.visual_style = patch.visualStyle;
    if (patch.aspectRatio !== undefined) payload.aspect_ratio = patch.aspectRatio;
    if (patch.language !== undefined) payload.language = patch.language;
    if (patch.topic !== undefined) payload.topic = patch.topic.trim();
    if (patch.summary !== undefined) payload.summary = patch.summary?.trim() || null;
    if (patch.niche !== undefined) payload.niche = patch.niche?.trim() || null;
    if (patch.coverImageUrl !== undefined) payload.cover_image_url = patch.coverImageUrl || null;
    if (patch.suggestedPriceMinor !== undefined) {
      payload.suggested_price_minor = patch.suggestedPriceMinor;
    }
    if (patch.currency !== undefined) payload.currency = patch.currency;
    if (patch.productionStatus !== undefined) payload.production_status = patch.productionStatus;
    if (patch.activeStudios !== undefined) {
      payload.active_studios = Array.from(new Set(patch.activeStudios));
    }
    if (patch.targetAudience !== undefined) {
      payload.target_audience = patch.targetAudience?.trim() || null;
    }
    if (patch.scenes !== undefined) payload.scenes = patch.scenes;
    if (patch.ebookContent !== undefined) payload.ebook_content = patch.ebookContent;
    if (patch.lastVideoUrl !== undefined) payload.last_video_url = patch.lastVideoUrl || null;

    const { data, error } = await this.client
      .from('whiteboard_projects')
      .update(payload)
      .eq('id', projectId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao salvar projeto: ${error?.message || 'Erro desconhecido'}`);
    }

    return this.mapRow(data as Record<string, unknown>);
  }

  /**
   * Converte um projeto do Project Hub num produto comercial de forma idempotente.
   * Nunca inventa preço fallback (ex: 25.000 Kz). Se o preço não for definido,
   * o produto fica em DRAFT com commercialReadiness = 'PENDENTE'.
   */
  async promoteToProduct(
    userId: string,
    projectId: string,
    rawInput: z.infer<typeof promoteProjectSchema>,
    adminClient?: SupabaseClient
  ): Promise<PromoteProjectResult> {
    const db = adminClient || this.client;
    const project = await this.getProject(userId, projectId);

    if (rawInput.enableAffiliate) {
      const pct = rawInput.affiliateCommissionPercentage;
      if (pct === undefined || pct < 1 || pct > 75) {
        throw new Error('INVALID_COMMISSION: Informe uma comissão de afiliados entre 1% e 75%.');
      }
    }

    const effectivePrice =
      rawInput.priceAmountMinor !== undefined
        ? rawInput.priceAmountMinor
        : project.suggestedPriceMinor;
    const effectiveCurrency: ProjectCurrency = rawInput.currency || project.currency || 'AOA';
    const idempotencyKey = rawInput.idempotencyKey?.trim() || `promote:${projectId}`;

    // 1. Tentar RPC transacional PostgreSQL quando disponível
    if (typeof db.rpc === 'function') {
      const { data: rpcData, error: rpcErr } = await db.rpc('promote_studio_project_to_product', {
        p_user_id: userId,
        p_project_id: projectId,
        p_product_type: rawInput.productType ?? null,
        p_price_amount_minor: effectivePrice,
        p_currency: effectiveCurrency,
        p_offer_name: rawInput.offerName || 'Oferta Principal',
        p_enable_affiliate: rawInput.enableAffiliate,
        p_affiliate_commission_percentage: rawInput.enableAffiliate
          ? rawInput.affiliateCommissionPercentage ?? null
          : null,
        p_idempotency_key: idempotencyKey,
      });

      if (!rpcErr && rpcData && typeof rpcData === 'object') {
        const res = rpcData as Record<string, unknown>;
        const missingFields: string[] = [];
        if (res.priceAmountMinor === null || res.priceAmountMinor === undefined) {
          missingFields.push('PRICE');
        }
        if (!project.coverImageUrl && !project.lastVideoUrl) {
          missingFields.push('COVER_OR_PREVIEW');
        }
        return {
          productId: String(res.productId),
          projectId: String(res.projectId || projectId),
          created: Boolean(res.created),
          offerId: (res.offerId as string | null) ?? null,
          priceId: (res.priceId as string | null) ?? null,
          priceAmountMinor:
            res.priceAmountMinor !== null && res.priceAmountMinor !== undefined
              ? Number(res.priceAmountMinor)
              : null,
          currency: (res.currency as ProjectCurrency) || effectiveCurrency,
          status: 'DRAFT',
          commercialReadiness:
            res.priceAmountMinor === null || res.priceAmountMinor === undefined
              ? 'PENDENTE'
              : 'EM_PREPARACAO',
          missingFields,
        };
      }

      // Se falhou por erro de regra de negócio da RPC, propagar imediatamente (sem silenciar)
      if (rpcErr && !/could not find the function|does not exist|schema cache/i.test(rpcErr.message)) {
        throw new Error(rpcErr.message);
      }
    }

    // 2. Caminho idempotente em aplicação (quando a RPC ainda não existe ou em testes unitários)
    const effectiveType =
      rawInput.productType ||
      (project.mode === 'WHITEBOARD' || project.mode === 'HYBRID' || project.mode === 'AVATAR'
        ? 'COURSE'
        : 'DIGITAL_DOWNLOAD');

    const description =
      project.summary?.trim() || project.topic?.trim() || project.title;

    let productId = project.productId;
    let created = false;

    if (productId) {
      const { error: updErr } = await db
        .from('products')
        .update({
          title: project.title,
          description,
          cover_image_url: project.coverImageUrl || project.lastVideoUrl || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', productId)
        .eq('creator_id', userId);

      if (updErr) {
        throw new Error(`Falha ao atualizar produto associado: ${updErr.message}`);
      }
    } else {
      const { data: createdProd, error: createErr } = await db
        .from('products')
        .insert({
          creator_id: userId,
          title: project.title,
          slug: buildSafeSlug(project.title, project.id),
          description,
          product_type: effectiveType,
          status: 'DRAFT',
          cover_image_url: project.coverImageUrl || project.lastVideoUrl || null,
        })
        .select('id')
        .single();

      if (createErr || !createdProd?.id) {
        throw new Error(`Falha ao criar produto a partir do projeto: ${createErr?.message || 'Erro'}`);
      }
      productId = String(createdProd.id);
      created = true;
    }

    let offerId: string | null = null;
    let priceId: string | null = null;

    // Oferta + Preço reais APENAS se preço foi explicitamente definido (ZERO fallback 25.000 Kz)
    if (effectivePrice !== null && effectivePrice !== undefined) {
      const { data: existingOffer } = await db
        .from('offers')
        .select('id')
        .eq('product_id', productId)
        .eq('is_default', true)
        .limit(1)
        .maybeSingle();

      if (existingOffer?.id) {
        offerId = String(existingOffer.id);
      } else {
        const { data: newOffer, error: offerErr } = await db
          .from('offers')
          .insert({
            product_id: productId,
            name: rawInput.offerName?.trim() || 'Oferta Principal',
            is_default: true,
            is_active: true,
          })
          .select('id')
          .single();

        if (offerErr || !newOffer?.id) {
          throw new Error(`Falha ao criar oferta do produto: ${offerErr?.message || 'Erro'}`);
        }
        offerId = String(newOffer.id);
      }

      const { data: existingPrice } = await db
        .from('prices')
        .select('id')
        .eq('offer_id', offerId)
        .eq('currency', effectiveCurrency)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

      if (existingPrice?.id) {
        priceId = String(existingPrice.id);
        const { error: priceUpdErr } = await db
          .from('prices')
          .update({ amount_minor: effectivePrice })
          .eq('id', priceId);
        if (priceUpdErr) {
          throw new Error(`Falha ao atualizar preço real: ${priceUpdErr.message}`);
        }
      } else {
        const { data: newPrice, error: priceErr } = await db
          .from('prices')
          .insert({
            offer_id: offerId,
            currency: effectiveCurrency,
            amount_minor: effectivePrice,
            is_active: true,
          })
          .select('id')
          .single();

        if (priceErr || !newPrice?.id) {
          throw new Error(`Falha ao gravar preço real: ${priceErr?.message || 'Erro'}`);
        }
        priceId = String(newPrice.id);
      }
    }

    if (rawInput.enableAffiliate) {
      const { data: existingAff } = await db
        .from('affiliate_programs')
        .select('id')
        .eq('product_id', productId)
        .maybeSingle();

      if (existingAff?.id) {
        const { error: affUpdErr } = await db
          .from('affiliate_programs')
          .update({
            commission_percentage: rawInput.affiliateCommissionPercentage,
            is_active: true,
          })
          .eq('id', existingAff.id);
        if (affUpdErr) {
          throw new Error(`Falha ao atualizar programa de afiliados: ${affUpdErr.message}`);
        }
      } else {
        const { error: affInsErr } = await db.from('affiliate_programs').insert({
          product_id: productId,
          commission_percentage: rawInput.affiliateCommissionPercentage,
          cookie_duration_days: 30,
          is_active: true,
        });
        if (affInsErr) {
          throw new Error(`Falha ao ativar programa de afiliados: ${affInsErr.message}`);
        }
      }
    }

    const { error: linkErr } = await db
      .from('whiteboard_projects')
      .update({
        product_id: productId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', projectId)
      .eq('user_id', userId);

    if (linkErr) {
      throw new Error(`Falha ao vincular projeto ao produto: ${linkErr.message}`);
    }

    const missingFields: string[] = [];
    if (effectivePrice === null || effectivePrice === undefined) {
      missingFields.push('PRICE');
    }
    if (!project.coverImageUrl && !project.lastVideoUrl) {
      missingFields.push('COVER_OR_PREVIEW');
    }

    return {
      productId,
      projectId,
      created,
      offerId,
      priceId,
      priceAmountMinor: effectivePrice ?? null,
      currency: effectiveCurrency,
      status: 'DRAFT',
      commercialReadiness:
        effectivePrice === null || effectivePrice === undefined ? 'PENDENTE' : 'EM_PREPARACAO',
      missingFields,
    };
  }

  async duplicateProject(userId: string, projectId: string): Promise<WhiteboardProjectRecord> {
    const original = await this.getProject(userId, projectId);
    return this.createProject(userId, {
      productId: null, // Cópia nasce como novo projeto independente
      title: `${original.title} (Cópia)`,
      mode: original.mode,
      visualStyle: original.visualStyle,
      aspectRatio: original.aspectRatio,
      language: original.language as 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es',
      topic: original.topic,
      summary: original.summary,
      niche: original.niche,
      coverImageUrl: original.coverImageUrl,
      suggestedPriceMinor: original.suggestedPriceMinor,
      currency: original.currency,
      productionStatus: 'IDEATION',
      activeStudios: original.activeStudios,
      targetAudience: original.targetAudience,
      scenes: original.scenes as unknown as Record<string, unknown>[],
      ebookContent: original.ebookContent as unknown as Record<string, unknown> | null,
    });
  }

  async deleteProject(userId: string, projectId: string): Promise<void> {
    await this.getProject(userId, projectId);
    const { error } = await this.client
      .from('whiteboard_projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`Falha ao eliminar projeto: ${error.message}`);
    }
  }
}
