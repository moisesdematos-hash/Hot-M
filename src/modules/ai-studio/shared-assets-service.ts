import { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { UserRole } from '@/core/security/rbac';

export const SourceStudioEnum = z.enum(['EBOOK', 'WHITEBOARD', 'HYBRID', 'AVATAR', 'TEMPLATES']);
export type SourceStudio = z.infer<typeof SourceStudioEnum>;

export const SharedAssetKindEnum = z.enum([
  'SCRIPT',
  'CHAPTER',
  'SUMMARY',
  'EBOOK_PDF',
  'EBOOK_EPUB',
  'EBOOK_DOCX',
  'VIDEO_MP4',
  'COVER_IMAGE',
  'IMAGE',
  'AUDIO_TTS',
  'TEMPLATE_PACK',
  'AGENT_PACK',
]);
export type SharedAssetKind = z.infer<typeof SharedAssetKindEnum>;

export const AssetVisibilityEnum = z.enum(['PRIVATE', 'COLLABORATORS', 'PUBLISHED']);
export type AssetVisibility = z.infer<typeof AssetVisibilityEnum>;

export const StorageBucketEnum = z.enum(['digital_assets', 'product_covers', 'course_videos']);
export type StorageBucket = z.infer<typeof StorageBucketEnum>;

export const ReuseFlowEnum = z.enum([
  'EBOOK_TO_WHITEBOARD',
  'WHITEBOARD_TO_PRODUCT_PREVIEW',
  'WHITEBOARD_TO_LMS_LESSON',
  'STUDIO_TO_SALES_PAGE',
  'STUDIO_TO_DELIVERABLE',
]);
export type ReuseFlow = z.infer<typeof ReuseFlowEnum>;

export const createSharedAssetSchema = z.object({
  projectId: z.string().uuid().optional().nullable(),
  productId: z.string().uuid().optional().nullable(),
  sourceStudio: SourceStudioEnum,
  assetKind: SharedAssetKindEnum,
  title: z.string().min(2).max(180),
  description: z.string().max(1500).optional().nullable(),
  contentText: z.string().max(80000).optional().nullable(),
  storageBucket: StorageBucketEnum.optional().nullable(),
  storagePath: z.string().max(500).optional().nullable(),
  publicUrl: z.string().url().optional().or(z.literal('')).nullable(),
  parentAssetId: z.string().uuid().optional().nullable(),
  visibility: AssetVisibilityEnum.default('PRIVATE'),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const updateSharedAssetSchema = z.object({
  title: z.string().min(2).max(180).optional(),
  description: z.string().max(1500).optional().nullable(),
  contentText: z.string().max(80000).optional().nullable(),
  visibility: AssetVisibilityEnum.optional(),
  productId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  restore: z.boolean().optional(),
});

export const reuseSharedAssetSchema = z.object({
  flow: ReuseFlowEnum,
  targetProjectId: z.string().uuid().optional(),
  targetProductId: z.string().uuid().optional(),
  lessonTitle: z.string().min(2).max(160).optional(),
});

export interface SharedAssetRecord {
  id: string;
  ownerId: string;
  projectId: string | null;
  productId: string | null;
  sourceStudio: SourceStudio;
  assetKind: SharedAssetKind;
  title: string;
  description: string | null;
  contentText: string | null;
  storageBucket: StorageBucket | null;
  storagePath: string | null;
  publicUrl: string | null;
  version: number;
  parentAssetId: string | null;
  visibility: AssetVisibility;
  metadata: Record<string, unknown>;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReuseAssetResult {
  flow: ReuseFlow;
  sourceAssetId: string;
  derivedAsset?: SharedAssetRecord;
  targetProjectId?: string;
  targetProductId?: string;
  lessonId?: string;
  duplicatedStorageBinary: false;
  message: string;
}

export function buildCanonicalStoragePath(
  ownerId: string,
  scopeId: string,
  filename: string
): string {
  const cleanName = filename
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .toLowerCase();
  return `${ownerId}/${scopeId}/${cleanName}`;
}

export class SharedAssetsService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private mapRow(row: Record<string, unknown>): SharedAssetRecord {
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      projectId: (row.project_id as string | null) ?? null,
      productId: (row.product_id as string | null) ?? null,
      sourceStudio: (row.source_studio as SourceStudio) || 'WHITEBOARD',
      assetKind: (row.asset_kind as SharedAssetKind) || 'SCRIPT',
      title: String(row.title),
      description: (row.description as string | null) ?? null,
      contentText: (row.content_text as string | null) ?? null,
      storageBucket: (row.storage_bucket as StorageBucket | null) ?? null,
      storagePath: (row.storage_path as string | null) ?? null,
      publicUrl: (row.public_url as string | null) ?? null,
      version: Number(row.version || 1),
      parentAssetId: (row.parent_asset_id as string | null) ?? null,
      visibility: (row.visibility as AssetVisibility) || 'PRIVATE',
      metadata: (row.metadata as Record<string, unknown>) || {},
      deletedAt: (row.deleted_at as string | null) ?? null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private isAdmin(roles: UserRole[] = []): boolean {
    return roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
  }

  private async isActiveCoproducer(userId: string, productId: string | null): Promise<boolean> {
    if (!productId) return false;
    const { data } = await this.client
      .from('product_partners')
      .select('id')
      .eq('product_id', productId)
      .eq('partner_id', userId)
      .limit(1)
      .maybeSingle();
    return Boolean(data?.id);
  }

  private async hasActiveEntitlement(userId: string, productId: string | null): Promise<boolean> {
    if (!productId) return false;
    const { data } = await this.client
      .from('entitlements')
      .select('id')
      .eq('buyer_id', userId)
      .eq('product_id', productId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();
    return Boolean(data?.id);
  }

  async canReadAsset(
    userId: string | null,
    roles: UserRole[],
    asset: SharedAssetRecord
  ): Promise<boolean> {
    if (asset.deletedAt) {
      return Boolean(userId && (asset.ownerId === userId || this.isAdmin(roles)));
    }
    if (asset.visibility === 'PUBLISHED') {
      return true;
    }
    if (!userId) return false;
    if (asset.ownerId === userId || this.isAdmin(roles)) return true;
    if (asset.visibility === 'COLLABORATORS') {
      if (await this.isActiveCoproducer(userId, asset.productId)) return true;
    }
    if (asset.productId && (await this.hasActiveEntitlement(userId, asset.productId))) {
      return true;
    }
    return false;
  }

  canEditAsset(userId: string | null, asset: SharedAssetRecord): boolean {
    if (!userId) return false;
    // UPDATE exige propriedade explícita (coprodutores têm inicialmente apenas SELECT)
    return asset.ownerId === userId;
  }

  canDeleteAsset(userId: string | null, roles: UserRole[], asset: SharedAssetRecord): boolean {
    if (!userId) return false;
    return asset.ownerId === userId || this.isAdmin(roles);
  }

  async listAssets(
    userId: string,
    roles: UserRole[] = [],
    filters: {
      projectId?: string | null;
      productId?: string | null;
      sourceStudio?: SourceStudio | null;
      includeDeleted?: boolean;
    } = {}
  ): Promise<SharedAssetRecord[]> {
    let query = this.client
      .from('studio_shared_assets')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (filters.projectId) query = query.eq('project_id', filters.projectId);
    if (filters.productId) query = query.eq('product_id', filters.productId);
    if (filters.sourceStudio) query = query.eq('source_studio', filters.sourceStudio);

    const { data, error } = await query;
    if (error) {
      throw new Error(`Falha ao listar ativos partilhados: ${error.message}`);
    }

    const mapped = (data || []).map((row) => this.mapRow(row as Record<string, unknown>));
    const authorized: SharedAssetRecord[] = [];
    for (const asset of mapped) {
      if (!filters.includeDeleted && asset.deletedAt) continue;
      if (await this.canReadAsset(userId, roles, asset)) {
        authorized.push(asset);
      }
    }
    return authorized;
  }

  async getAssetById(
    userId: string | null,
    roles: UserRole[],
    assetId: string
  ): Promise<SharedAssetRecord> {
    const { data, error } = await this.client
      .from('studio_shared_assets')
      .select('*')
      .eq('id', assetId)
      .maybeSingle();

    if (error || !data) {
      throw new Error('ASSET_NOT_FOUND: Ativo não encontrado.');
    }

    const asset = this.mapRow(data as Record<string, unknown>);
    const allowed = await this.canReadAsset(userId, roles, asset);
    if (!allowed) {
      throw new Error('FORBIDDEN: Sem permissão para aceder a este ativo privado.');
    }
    return asset;
  }

  async createAsset(
    userId: string,
    input: z.infer<typeof createSharedAssetSchema>
  ): Promise<SharedAssetRecord> {
    // Validar ownership do produto quando informado
    if (input.productId) {
      const { data: prod } = await this.client
        .from('products')
        .select('id, creator_id')
        .eq('id', input.productId)
        .maybeSingle();
      if (!prod || prod.creator_id !== userId) {
        throw new Error('FORBIDDEN: Só o proprietário do produto pode vincular novos ativos.');
      }
    }

    // Impedir que um utilizador grave caminhos dentro da pasta de outro utilizador em digital_assets
    if (
      input.storageBucket === 'digital_assets' &&
      input.storagePath &&
      !input.storagePath.startsWith(`${userId}/`)
    ) {
      throw new Error(
        `INVALID_STORAGE_PATH: Ficheiros privados em digital_assets devem usar o prefixo ${userId}/...`
      );
    }

    let nextVersion = 1;
    if (input.parentAssetId) {
      const { data: parent } = await this.client
        .from('studio_shared_assets')
        .select('version')
        .eq('id', input.parentAssetId)
        .maybeSingle();
      if (parent?.version) {
        nextVersion = Number(parent.version) + 1;
      }
    }

    const { data, error } = await this.client
      .from('studio_shared_assets')
      .insert({
        owner_id: userId,
        project_id: input.projectId ?? null,
        product_id: input.productId ?? null,
        source_studio: input.sourceStudio,
        asset_kind: input.assetKind,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        content_text: input.contentText || null,
        storage_bucket: input.storageBucket ?? null,
        storage_path: input.storagePath ?? null,
        public_url: input.publicUrl || null,
        version: nextVersion,
        parent_asset_id: input.parentAssetId ?? null,
        visibility: input.visibility,
        metadata: input.metadata || {},
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao registar ativo na Biblioteca Partilhada: ${error?.message || 'Erro'}`);
    }

    return this.mapRow(data as Record<string, unknown>);
  }

  async updateAsset(
    userId: string,
    roles: UserRole[],
    assetId: string,
    patch: z.infer<typeof updateSharedAssetSchema>
  ): Promise<SharedAssetRecord> {
    const existing = await this.getAssetById(userId, roles, assetId);
    if (!this.canEditAsset(userId, existing)) {
      throw new Error('FORBIDDEN: Apenas o proprietário pode alterar este ativo.');
    }

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.title !== undefined) payload.title = patch.title.trim();
    if (patch.description !== undefined) payload.description = patch.description?.trim() || null;
    if (patch.contentText !== undefined) payload.content_text = patch.contentText;
    if (patch.visibility !== undefined) payload.visibility = patch.visibility;
    if (patch.productId !== undefined) payload.product_id = patch.productId;
    if (patch.projectId !== undefined) payload.project_id = patch.projectId;
    if (patch.metadata !== undefined) payload.metadata = patch.metadata;
    if (patch.restore) payload.deleted_at = null;

    const { data, error } = await this.client
      .from('studio_shared_assets')
      .update(payload)
      .eq('id', assetId)
      .eq('owner_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao atualizar ativo: ${error?.message || 'Erro'}`);
    }
    return this.mapRow(data as Record<string, unknown>);
  }

  async softDeleteAsset(userId: string, roles: UserRole[], assetId: string): Promise<void> {
    const existing = await this.getAssetById(userId, roles, assetId);
    if (!this.canDeleteAsset(userId, roles, existing)) {
      throw new Error('FORBIDDEN: Apenas o proprietário ou administrador pode eliminar este ativo.');
    }

    // Proteger entregáveis atualmente vinculados a produtos com compradores ativos
    if (existing.productId && existing.storagePath) {
      const { data: prod } = await this.client
        .from('products')
        .select('asset_file_url')
        .eq('id', existing.productId)
        .maybeSingle();
      if (prod?.asset_file_url === existing.storagePath) {
        const { data: activeEnt } = await this.client
          .from('entitlements')
          .select('id')
          .eq('product_id', existing.productId)
          .eq('is_active', true)
          .limit(1)
          .maybeSingle();
        if (activeEnt?.id) {
          throw new Error(
            'ASSET_IN_USE: Não é possível eliminar um entregável ativo de um produto com compradores.'
          );
        }
      }
    }

    const { error } = await this.client
      .from('studio_shared_assets')
      .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', assetId);

    if (error) {
      throw new Error(`Falha ao eliminar ativo: ${error.message}`);
    }
  }

  async getAssetHistory(
    userId: string,
    roles: UserRole[],
    projectId: string
  ): Promise<SharedAssetRecord[]> {
    return this.listAssets(userId, roles, { projectId, includeDeleted: false });
  }

  /**
   * Executa os 5 fluxos cruzados entre Studios reutilizando referências
   * (zero duplicação de binários no Supabase Storage).
   */
  async reuseAsset(
    userId: string,
    roles: UserRole[],
    sourceAssetId: string,
    input: z.infer<typeof reuseSharedAssetSchema>
  ): Promise<ReuseAssetResult> {
    const source = await this.getAssetById(userId, roles, sourceAssetId);

    // 1. eBook -> Whiteboard 2.0 (capítulo ou resumo convertido em roteiro/cena)
    if (input.flow === 'EBOOK_TO_WHITEBOARD') {
      const text = source.contentText?.trim() || source.description?.trim() || source.title;
      const targetProjectId = input.targetProjectId || source.projectId;
      if (!targetProjectId) {
        throw new Error('TARGET_PROJECT_REQUIRED: Informe targetProjectId para enviar ao Whiteboard.');
      }

      const { data: proj } = await this.client
        .from('whiteboard_projects')
        .select('id, user_id, scenes, active_studios')
        .eq('id', targetProjectId)
        .maybeSingle();

      if (!proj || proj.user_id !== userId) {
        throw new Error('FORBIDDEN: Projeto Whiteboard de destino não encontrado ou sem permissão.');
      }

      const currentScenes = Array.isArray(proj.scenes) ? proj.scenes : [];
      const newScene = {
        id: `scene_from_${source.id.slice(0, 8)}_${Date.now()}`,
        title: source.title,
        narration: text.slice(0, 1200),
        sourceAssetId: source.id,
      };
      const currentStudios = Array.isArray(proj.active_studios)
        ? (proj.active_studios as string[])
        : ['WHITEBOARD'];
      const mergedStudios = Array.from(new Set([...currentStudios, 'EBOOK', 'WHITEBOARD']));

      const { error: updErr } = await this.client
        .from('whiteboard_projects')
        .update({
          scenes: [...currentScenes, newScene],
          active_studios: mergedStudios,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetProjectId)
        .eq('user_id', userId);

      if (updErr) {
        throw new Error(`Falha ao injetar roteiro no Whiteboard: ${updErr.message}`);
      }

      const derived = await this.createAsset(userId, {
        projectId: targetProjectId,
        productId: source.productId,
        sourceStudio: 'WHITEBOARD',
        assetKind: 'SCRIPT',
        title: `Roteiro Whiteboard: ${source.title}`,
        description: `Derivado do ativo ${source.title} (${source.sourceStudio})`,
        contentText: text,
        parentAssetId: source.id,
        visibility: source.visibility,
        metadata: { reusedFromFlow: 'EBOOK_TO_WHITEBOARD', originalStudio: source.sourceStudio },
      });

      return {
        flow: input.flow,
        sourceAssetId: source.id,
        derivedAsset: derived,
        targetProjectId,
        duplicatedStorageBinary: false,
        message: 'Capítulo/resumo enviado para o Whiteboard Studio 2.0 sem duplicação de ficheiros.',
      };
    }

    const targetProductId = input.targetProductId || source.productId;
    if (!targetProductId) {
      throw new Error('TARGET_PRODUCT_REQUIRED: Informe targetProductId para associar ao produto.');
    }

    const { data: prod } = await this.client
      .from('products')
      .select('id, creator_id, title')
      .eq('id', targetProductId)
      .maybeSingle();

    if (!prod || (prod.creator_id !== userId && !this.isAdmin(roles))) {
      throw new Error('FORBIDDEN: Apenas o proprietário do produto pode vincular este ativo.');
    }

    const mediaRef = source.publicUrl || source.storagePath;

    // 2. Whiteboard -> Preview 8s do Produto no Hotplace
    if (input.flow === 'WHITEBOARD_TO_PRODUCT_PREVIEW') {
      if (!mediaRef) {
        throw new Error('MISSING_MEDIA_URL: O ativo não possui URL ou caminho de vídeo.');
      }
      const { error: prodErr } = await this.client
        .from('products')
        .update({
          cover_image_url: mediaRef,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetProductId);

      if (prodErr) throw new Error(`Falha ao definir preview do produto: ${prodErr.message}`);

      return {
        flow: input.flow,
        sourceAssetId: source.id,
        targetProductId,
        duplicatedStorageBinary: false,
        message: 'Vídeo associado como preview do produto no Hotplace (por referência).',
      };
    }

    // 3. Whiteboard -> Aula LMS
    if (input.flow === 'WHITEBOARD_TO_LMS_LESSON') {
      if (!mediaRef) {
        throw new Error('MISSING_MEDIA_URL: O ativo não possui URL de vídeo para a aula.');
      }

      let { data: course } = await this.client
        .from('courses')
        .select('id')
        .eq('product_id', targetProductId)
        .maybeSingle();

      if (!course?.id) {
        const { data: createdCourse, error: cErr } = await this.client
          .from('courses')
          .insert({
            product_id: targetProductId,
            title: String(prod.title || source.title),
          })
          .select('id')
          .single();
        if (cErr || !createdCourse?.id) {
          throw new Error(`Falha ao inicializar curso LMS: ${cErr?.message || 'Erro'}`);
        }
        course = createdCourse;
      }

      let { data: mod } = await this.client
        .from('course_modules')
        .select('id')
        .eq('course_id', course.id)
        .order('position', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!mod?.id) {
        const { data: createdMod, error: mErr } = await this.client
          .from('course_modules')
          .insert({
            course_id: course.id,
            title: 'Módulo 1 — Aulas do Estúdio IA',
            position: 1,
          })
          .select('id')
          .single();
        if (mErr || !createdMod?.id) {
          throw new Error(`Falha ao criar módulo LMS: ${mErr?.message || 'Erro'}`);
        }
        mod = createdMod;
      }

      const { data: lesson, error: lErr } = await this.client
        .from('course_lessons')
        .insert({
          module_id: mod.id,
          title: input.lessonTitle?.trim() || source.title,
          video_url: mediaRef,
          content: source.contentText || source.description || '',
          position: 1,
        })
        .select('id')
        .single();

      if (lErr || !lesson?.id) {
        throw new Error(`Falha ao criar aula LMS: ${lErr?.message || 'Erro'}`);
      }

      return {
        flow: input.flow,
        sourceAssetId: source.id,
        targetProductId,
        lessonId: String(lesson.id),
        duplicatedStorageBinary: false,
        message: 'Vídeo vinculado à nova aula no LMS por referência.',
      };
    }

    // 4. Qualquer Studio -> Página de Vendas
    if (input.flow === 'STUDIO_TO_SALES_PAGE') {
      const updateFields: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (source.assetKind === 'VIDEO_MP4' && mediaRef) {
        updateFields.vsl_video_url = mediaRef;
      } else if ((source.assetKind === 'COVER_IMAGE' || source.assetKind === 'IMAGE') && mediaRef) {
        updateFields.hero_image_url = mediaRef;
      } else if (source.contentText || source.description) {
        updateFields.subheadline = (source.description || source.contentText || '').slice(0, 400);
      }

      const { data: existingPage } = await this.client
        .from('sales_pages')
        .select('id')
        .eq('product_id', targetProductId)
        .maybeSingle();

      if (existingPage?.id) {
        const { error: spErr } = await this.client
          .from('sales_pages')
          .update(updateFields)
          .eq('id', existingPage.id);
        if (spErr) throw new Error(`Falha ao atualizar página de vendas: ${spErr.message}`);
      } else {
        const { error: spInsErr } = await this.client.from('sales_pages').insert({
          product_id: targetProductId,
          headline: String(prod.title || source.title),
          ...updateFields,
        });
        if (spInsErr) throw new Error(`Falha ao criar página de vendas: ${spInsErr.message}`);
      }

      return {
        flow: input.flow,
        sourceAssetId: source.id,
        targetProductId,
        duplicatedStorageBinary: false,
        message: 'Ativo reutilizado na página de vendas sem duplicação de ficheiros.',
      };
    }

    // 5. Qualquer Studio -> Entregável oficial do Produto
    const deliverablePath = source.storagePath || source.publicUrl;
    if (!deliverablePath) {
      throw new Error('MISSING_DELIVERABLE_REF: O ativo não possui ficheiro ou URL de entrega.');
    }

    const { error: delivErr } = await this.client
      .from('products')
      .update({
        asset_file_url: deliverablePath,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetProductId);

    if (delivErr) {
      throw new Error(`Falha ao vincular entregável ao produto: ${delivErr.message}`);
    }

    return {
      flow: input.flow,
      sourceAssetId: source.id,
      targetProductId,
      duplicatedStorageBinary: false,
      message: 'Ficheiro final vinculado como entregável oficial do produto (por referência).',
    };
  }
}
