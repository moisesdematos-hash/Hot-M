import crypto, { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';
import {
  createBrandDnaDirective,
  generateRealisticImageWithFailover,
  type AiImageAspectRatio,
  type AiImagePurpose,
} from '@/core/ai/image-client';

export const maxDuration = 60;

const ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);

const brandDnaSchema = z.object({
  subject: z.string().trim().min(2).max(240),
  context: z.string().trim().max(1000).optional(),
  style: z
    .enum(['PHOTOREALISTIC', 'EDITORIAL', 'MODERN_3D', 'ILLUSTRATION'])
    .optional()
    .default('PHOTOREALISTIC'),
  culture: z.enum(['ANGOLA_AFRICA', 'CPLP', 'GLOBAL']).optional().default('ANGOLA_AFRICA'),
  productId: z.string().uuid().optional().nullable(),
  autoApplyToProduct: z.boolean().optional().default(true),
});

interface BrandDnaAssetResult {
  key: 'mockup3d' | 'salesBanner' | 'ebookCover' | 'adFeed' | 'adStories';
  label: string;
  usageHint: string;
  aspectRatio: AiImageAspectRatio;
  imageUrl: string;
  providerUsed: string;
  modelUsed: string;
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const [{ data: authData }, session] = await Promise.all([
      supabase.auth.getUser(),
      new AuthService(supabase).getCurrentSession(),
    ]);

    const userId = authData?.user?.id ?? null;
    if (!userId || !session || session.id !== userId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const hasRole = session.roles.some((r) => ALLOWED_ROLES.has(r));
    if (!hasRole) {
      return NextResponse.json(
        { error: 'Apenas produtores e administradores podem gerar o Kit Brand DNA 360°.' },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
    }

    const parsed = brandDnaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Informe um título válido (mínimo 2 caracteres) para gerar o Kit Brand DNA.' },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const idempotencyKey = `brand_${randomUUID()}`;
    const requestHash = AiCreditsService.computeRequestHash({
      op: 'BRAND_DNA_KIT_V1',
      userId,
      subject: parsed.data.subject,
      style: parsed.data.style,
      culture: parsed.data.culture,
      nonce: idempotencyKey,
    });

    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: db,
      userId,
      roles: session.roles,
      operation: 'BRAND_DNA_KIT',
      idempotencyKey,
      requestHash,
      productId: parsed.data.productId ?? null,
      metadata: {
        description: `Kit Brand DNA 360°: ${parsed.data.subject.slice(0, 60)}`,
        style: parsed.data.style,
        culture: parsed.data.culture,
      },
    });

    if (creditCheck.outcome === 'INSUFFICIENT_CREDITS') {
      return NextResponse.json(
        {
          error: `Créditos IA insuficientes (${creditCheck.remainingCredits} disponíveis; o Kit Brand DNA 360° completo com 5 peças requer 10 créditos).`,
          code: 'INSUFFICIENT_CREDITS',
          remainingCredits: creditCheck.remainingCredits,
        },
        { status: 402 }
      );
    }

    const isBillable = creditCheck.outcome === 'DEBIT_CREATED';
    const operationId = creditCheck.operationId;

    if (isBillable && operationId) {
      await AiCreditsService.transitionOperationState({
        supabase: db,
        operationId,
        userId,
        nextStatus: 'PROCESSING',
      });
    }

    // 1. Create ONE unified Brand DNA visual directive so all 5 pieces match like one agency shoot
    const brandDnaDirective = await createBrandDnaDirective({
      subject: parsed.data.subject,
      context: parsed.data.context,
      style: parsed.data.style,
      culture: parsed.data.culture,
    });

    const specs: Array<{
      key: BrandDnaAssetResult['key'];
      label: string;
      usageHint: string;
      purpose: AiImagePurpose;
      aspectRatio: AiImageAspectRatio;
    }> = [
      {
        key: 'mockup3d',
        label: 'Capa 3D Oficial do Produto',
        usageHint: 'Hotplace & Checkout',
        purpose: 'MOCKUP_3D',
        aspectRatio: '16:9',
      },
      {
        key: 'salesBanner',
        label: 'Banner Hero da Página de Vendas',
        usageHint: 'Topo da página /p/slug',
        purpose: 'SALES_BANNER',
        aspectRatio: '16:9',
      },
      {
        key: 'ebookCover',
        label: 'Capa Editorial Vertical',
        usageHint: 'E-book PDF & Área de Membros',
        purpose: 'EBOOK_COVER',
        aspectRatio: '3:4',
      },
      {
        key: 'adFeed',
        label: 'Criativo Feed (1:1)',
        usageHint: 'Instagram / Facebook Ads',
        purpose: 'AD_CREATIVE',
        aspectRatio: '1:1',
      },
      {
        key: 'adStories',
        label: 'Criativo WhatsApp & Stories (4:5)',
        usageHint: 'WhatsApp Status / Reels',
        purpose: 'AD_CREATIVE',
        aspectRatio: '4:5',
      },
    ];

    const settled = await Promise.allSettled(
      specs.map(async (spec): Promise<BrandDnaAssetResult | null> => {
        const generated = await generateRealisticImageWithFailover({
          subject: parsed.data.subject,
          context: parsed.data.context,
          purpose: spec.purpose,
          style: parsed.data.style,
          culture: parsed.data.culture,
          aspectRatio: spec.aspectRatio,
          brandDnaDirective,
        });
        if (!generated) return null;

        let publicUrl = `data:${generated.mimeType};base64,${generated.buffer.toString('base64')}`;
        try {
          const objectPath = `${userId}/brand_${spec.key}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${generated.extension}`;
          const { error: uploadError } = await db.storage
            .from('product_covers')
            .upload(objectPath, generated.buffer, {
              contentType: generated.mimeType,
              upsert: false,
            });
          if (!uploadError) {
            const { data: pub } = db.storage.from('product_covers').getPublicUrl(objectPath);
            if (pub?.publicUrl) publicUrl = pub.publicUrl;
          }
        } catch {
          // Graceful data-URL fallback
        }

        return {
          key: spec.key,
          label: spec.label,
          usageHint: spec.usageHint,
          aspectRatio: spec.aspectRatio,
          imageUrl: publicUrl,
          providerUsed: generated.providerUsed,
          modelUsed: generated.modelUsed,
        };
      })
    );

    const assets: BrandDnaAssetResult[] = [];
    for (const item of settled) {
      if (item.status === 'fulfilled' && item.value) {
        assets.push(item.value);
      }
    }

    if (assets.length === 0) {
      if (isBillable && operationId) {
        await AiCreditsService.transitionOperationState({
          supabase: db,
          operationId,
          userId,
          nextStatus: 'FAILED',
          errorCode: 'BRAND_DNA_ALL_FAILED',
        });
        await AiCreditsService.compensateCredits({
          supabase: db,
          userId,
          operation: 'BRAND_DNA_KIT',
          idempotencyKey,
          reason: 'BRAND_DNA_ALL_FAILED',
        });
      }
      return NextResponse.json(
        {
          error:
            'Os provedores de imagem IA não responderam neste momento. Nenhum crédito foi descontado — tente novamente.',
        },
        { status: 503 }
      );
    }

    // Auto-apply 3D Product Cover to product when requested & owned by caller
    let appliedToProduct = false;
    const primaryCover =
      assets.find((a) => a.key === 'mockup3d') ||
      assets.find((a) => a.key === 'salesBanner') ||
      assets[0];

    if (parsed.data.productId && parsed.data.autoApplyToProduct && primaryCover) {
      const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
      const query = db
        .from('products')
        .update({ cover_image_url: primaryCover.imageUrl })
        .eq('id', parsed.data.productId);
      const { error: updateErr } = isAdmin ? await query : await query.eq('creator_id', userId);
      if (!updateErr) appliedToProduct = true;
    }

    if (isBillable && operationId) {
      await AiCreditsService.transitionOperationState({
        supabase: db,
        operationId,
        userId,
        nextStatus: 'SUCCEEDED',
        resultPayload: {
          assetsGenerated: assets.length,
          appliedToProduct,
        },
      });
    }

    return NextResponse.json(
      {
        brandDnaDirective,
        assets,
        appliedToProduct,
        primaryCoverUrl: primaryCover?.imageUrl || null,
        creditsRemaining: creditCheck.remainingCredits,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error('[api/v1/ai-studio/brand-dna] unexpected error:', err);
    return NextResponse.json(
      { error: 'Erro inesperado ao gerar o Kit Identidade Visual 360°.' },
      { status: 500 }
    );
  }
}
