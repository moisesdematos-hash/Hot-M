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

export const StudioModeEnum = z.enum(['WHITEBOARD', 'AVATAR', 'HYBRID', 'EBOOK']);
export type StudioMode = z.infer<typeof StudioModeEnum>;

export const createProjectSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  title: z.string().min(2, 'Nome do projeto obrigatório').max(180),
  mode: StudioModeEnum.default('WHITEBOARD'),
  visualStyle: VisualStyleEnum.default('COLORFUL_PREMIUM'),
  aspectRatio: AspectRatioEnum.default('16:9'),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).default('pt-AO'),
  topic: z.string().min(2).max(240),
  targetAudience: z.string().max(240).optional().nullable(),
  scenes: z.array(z.record(z.string(), z.unknown())).default([]),
  ebookContent: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const updateProjectSchema = z.object({
  title: z.string().min(2).max(180).optional(),
  visualStyle: VisualStyleEnum.optional(),
  aspectRatio: AspectRatioEnum.optional(),
  language: z.enum(['pt-AO', 'pt-PT', 'en', 'fr', 'es']).optional(),
  scenes: z.array(z.record(z.string(), z.unknown())).optional(),
  ebookContent: z.record(z.string(), z.unknown()).optional().nullable(),
  lastVideoUrl: z.string().url().optional().or(z.literal('')).nullable(),
});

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
  targetAudience: string | null;
  scenes: WhiteboardScene[];
  ebookContent: GeneratedEbook | null;
  lastVideoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export class WhiteboardProjectService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private mapRow(row: Record<string, unknown>): WhiteboardProjectRecord {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      productId: (row.product_id as string | null) ?? null,
      title: String(row.title),
      mode: (row.mode as StudioMode) || 'WHITEBOARD',
      visualStyle: (row.visual_style as VisualStyle) || 'COLORFUL_PREMIUM',
      aspectRatio: (row.aspect_ratio as AspectRatio) || '16:9',
      language: String(row.language || 'pt-AO'),
      topic: String(row.topic || ''),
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
      .limit(30);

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
    const { data, error } = await this.client
      .from('whiteboard_projects')
      .insert({
        user_id: userId,
        product_id: input.productId ?? null,
        title: input.title.trim(),
        mode: input.mode,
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

    if (error || !data) {
      throw new Error(`Falha ao criar projeto: ${error?.message || 'Erro desconhecido'}`);
    }

    return this.mapRow(data as Record<string, unknown>);
  }

  async updateProject(
    userId: string,
    projectId: string,
    patch: z.infer<typeof updateProjectSchema>
  ): Promise<WhiteboardProjectRecord> {
    await this.getProject(userId, projectId);

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.title !== undefined) payload.title = patch.title.trim();
    if (patch.visualStyle !== undefined) payload.visual_style = patch.visualStyle;
    if (patch.aspectRatio !== undefined) payload.aspect_ratio = patch.aspectRatio;
    if (patch.language !== undefined) payload.language = patch.language;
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

  async duplicateProject(userId: string, projectId: string): Promise<WhiteboardProjectRecord> {
    const original = await this.getProject(userId, projectId);
    return this.createProject(userId, {
      productId: original.productId,
      title: `${original.title} (Cópia)`,
      mode: original.mode,
      visualStyle: original.visualStyle,
      aspectRatio: original.aspectRatio,
      language: original.language as 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es',
      topic: original.topic,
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
