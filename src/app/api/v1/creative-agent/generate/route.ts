import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AiCoreError,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';
import { isEditorialDocumentV2, legacyEbookToEditorialV2 } from '@/modules/ebook-studio/adapter';
import type { EbookVisualBook } from '@/modules/ai-studio/ebook-visuals';
import {
  CreativeFormatEnum,
  CreativeThemeIdEnum,
} from '@/modules/creative-agent/types';
import {
  generateCreativeDocumentViaGateway,
  transformEbookToCreativeDocument,
} from '@/modules/creative-agent/creative-intelligence-engine';

export const maxDuration = 60;

const ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);

const generateRequestSchema = z.object({
  mode: z.enum(['PROMPT', 'FROM_EBOOK']).default('PROMPT'),
  prompt: z.string().max(2500).optional(),
  format: CreativeFormatEnum.default('PRESENTATION'),
  themeId: CreativeThemeIdEnum.default('HOTM_EDITORIAL'),
  cardCount: z.number().int().min(4).max(12).optional().default(6),
  audience: z.string().max(300).optional(),
  language: z.string().max(40).optional().default('Português (Angola/CPLP)'),
  sourceProjectId: z.string().uuid().optional(),
});

/**
 * GET /api/v1/creative-agent/generate
 * Lists the user's saved E-books from the existing E-book Studio so the Creative Agent
 * can transform them into Presentations, Carousels, Landing Pages, or Executive Docs.
 */
export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { data: rows } = await supabase
      .from('whiteboard_projects')
      .select('id, product_id, title, mode, ebook_content, updated_at')
      .eq('user_id', session.id)
      .not('ebook_content', 'is', null)
      .order('updated_at', { ascending: false })
      .limit(25);

    const ebooks = (rows || [])
      .filter((r) => Boolean(r.ebook_content))
      .map((r) => ({
        projectId: String(r.id),
        productId: r.product_id ? String(r.product_id) : undefined,
        title: String(r.title || 'E-book sem título'),
        updatedAt: String(r.updated_at || ''),
      }));

    return NextResponse.json({ ebooks });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar e-books.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/v1/creative-agent/generate
 * Generates a CreativeDocument (Presentation, Executive Doc, Landing Page, Carousel, Infographic)
 * strictly through HOT-M's AI Core Gateway, or transforms an existing E-book without duplicating
 * the E-book generator.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const hasRole = session.roles.some((r) => ALLOWED_ROLES.has(r));
    if (!hasRole) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Apenas Produtores ou Administradores podem usar o HOT-M AI Agent.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = generateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos para o HOT-M AI Agent.' },
        { status: 400 }
      );
    }

    const input = parsed.data;

    // Mode 1: Transform an existing E-book (zero duplication of ebook generator)
    if (input.mode === 'FROM_EBOOK') {
      if (!input.sourceProjectId) {
        return NextResponse.json(
          { error: 'Selecione um e-book existente para transformar.' },
          { status: 400 }
        );
      }

      const { data: projectRow, error: projErr } = await supabase
        .from('whiteboard_projects')
        .select('id, user_id, product_id, title, ebook_content')
        .eq('id', input.sourceProjectId)
        .eq('user_id', session.id)
        .maybeSingle();

      if (projErr || !projectRow || !projectRow.ebook_content) {
        return NextResponse.json(
          { error: 'E-book não encontrado ou sem conteúdo editorial guardado.' },
          { status: 404 }
        );
      }

      const editorialDoc = isEditorialDocumentV2(projectRow.ebook_content)
        ? projectRow.ebook_content
        : legacyEbookToEditorialV2(projectRow.ebook_content as EbookVisualBook);

      const transformed = transformEbookToCreativeDocument(
        editorialDoc,
        input.format,
        input.themeId,
        projectRow.product_id ? String(projectRow.product_id) : undefined
      );

      return NextResponse.json({
        success: true,
        document: transformed,
        providerUsed: 'hotm-ebook-transformer',
        modelUsed: 'editorial-v2-bridge',
      });
    }

    // Mode 2: Generate from natural-language prompt strictly through AI Core Gateway
    if (!input.prompt || input.prompt.trim().length < 3) {
      return NextResponse.json(
        { error: 'Descreva o tema ou objetivo do projeto (mínimo 3 caracteres).' },
        { status: 400 }
      );
    }

    const identity = createTrustedAuthIdentity({
      userId: session.id,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const result = await generateCreativeDocumentViaGateway(
      {
        prompt: input.prompt.trim(),
        format: input.format,
        themeId: input.themeId,
        cardCount: input.cardCount,
        audience: input.audience,
        language: input.language,
      },
      {
        identity,
        supabaseClient: supabase,
        creditsConsumed: 0,
      }
    );

    return NextResponse.json({
      success: true,
      document: result.document,
      modelUsed: result.modelUsed,
      providerUsed: result.providerUsed,
      requestId: result.requestId,
    });
  } catch (err: unknown) {
    const normalized = err instanceof AiCoreError ? err : normalizeAiError(err);
    const status =
      normalized.code === 'VALIDATION_ERROR'
        ? 400
        : normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR' || normalized.code === 'POLICY_VIOLATION'
        ? 403
        : normalized.code === 'PROVIDER_TIMEOUT'
        ? 504
        : normalized.code === 'PROVIDER_UNAVAILABLE'
        ? 503
        : 500;
    return NextResponse.json(
      { error: normalized.publicMessage, code: normalized.code },
      { status }
    );
  }
}
