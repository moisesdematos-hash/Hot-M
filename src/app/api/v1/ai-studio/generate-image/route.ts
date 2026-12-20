import crypto, { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';
import { generateRealisticImageWithFailover } from '@/core/ai/image-client';

export const maxDuration = 60;

const ALLOWED_ROLES = new Set(['CREATOR', 'ADMIN', 'SUPER_ADMIN']);

const generateImageSchema = z.object({
  subject: z.string().trim().min(2).max(260),
  context: z.string().trim().max(1000).optional(),
  purpose: z
    .enum(['EBOOK_COVER', 'EBOOK_CHAPTER', 'PRODUCT_COVER', 'AD_CREATIVE', 'MOCKUP_3D', 'SALES_BANNER'])
    .optional()
    .default('PRODUCT_COVER'),
  style: z
    .enum(['PHOTOREALISTIC', 'EDITORIAL', 'MODERN_3D', 'ILLUSTRATION'])
    .optional()
    .default('PHOTOREALISTIC'),
  culture: z.enum(['ANGOLA_AFRICA', 'CPLP', 'GLOBAL']).optional().default('ANGOLA_AFRICA'),
  aspectRatio: z.enum(['16:9', '3:4', '1:1', '4:5']).optional(),
  brandDnaDirective: z.string().trim().max(600).optional(),
});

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
        { error: 'Apenas produtores e administradores podem gerar imagens com IA.' },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
    }

    const parsed = generateImageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Informe um tema ou título válido (mínimo 2 caracteres) para gerar a imagem.' },
        { status: 400 }
      );
    }

    const db = getAdminOrFallbackClient(supabase);
    const idempotencyKey = `img_${randomUUID()}`;
    const requestHash = AiCreditsService.computeRequestHash({
      op: 'IMAGE_GENERATION_V1',
      userId,
      subject: parsed.data.subject,
      purpose: parsed.data.purpose,
      style: parsed.data.style,
      nonce: idempotencyKey,
    });

    const creditCheck = await AiCreditsService.consumeCredits({
      supabase: db,
      userId,
      roles: session.roles,
      operation: 'IMAGE_GENERATION',
      idempotencyKey,
      requestHash,
      metadata: {
        description: `Imagem IA (${parsed.data.purpose}): ${parsed.data.subject.slice(0, 60)}`,
        purpose: parsed.data.purpose,
        style: parsed.data.style,
      },
    });

    if (creditCheck.outcome === 'INSUFFICIENT_CREDITS') {
      return NextResponse.json(
        {
          error: `Créditos IA insuficientes (${creditCheck.remainingCredits} disponíveis; são necessários 2 créditos para gerar uma imagem realista).`,
          code: 'INSUFFICIENT_CREDITS',
          balanceCredits: creditCheck.remainingCredits,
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

    const generated = await generateRealisticImageWithFailover(parsed.data);

    if (!generated) {
      if (isBillable && operationId) {
        await AiCreditsService.transitionOperationState({
          supabase: db,
          operationId,
          userId,
          nextStatus: 'FAILED',
          errorCode: 'IMAGE_PROVIDER_UNAVAILABLE',
        });
        await AiCreditsService.compensateCredits({
          supabase: db,
          userId,
          operation: 'IMAGE_GENERATION',
          idempotencyKey,
          reason: 'IMAGE_PROVIDER_UNAVAILABLE',
        });
      }
      return NextResponse.json(
        {
          error:
            'Os provedores de imagem IA (OpenRouter/Gemini) não responderam neste momento. Nenhum crédito foi descontado — tente novamente em segundos.',
        },
        { status: 503 }
      );
    }

    // Persist generated image to Supabase public `product_covers` bucket so PDFs & Hotplace load via fast CDN URL
    let publicUrl = `data:${generated.mimeType};base64,${generated.buffer.toString('base64')}`;
    let storedInCdn = false;

    try {
      const objectPath = `${userId}/ai_img_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${generated.extension}`;
      const { error: uploadError } = await db.storage
        .from('product_covers')
        .upload(objectPath, generated.buffer, {
          contentType: generated.mimeType,
          upsert: false,
        });

      if (!uploadError) {
        const { data: pub } = db.storage.from('product_covers').getPublicUrl(objectPath);
        if (pub?.publicUrl) {
          publicUrl = pub.publicUrl;
          storedInCdn = true;
        }
      }
    } catch {
      // Fallback gracefully to data URL
    }

    if (isBillable && operationId) {
      await AiCreditsService.transitionOperationState({
        supabase: db,
        operationId,
        userId,
        nextStatus: 'SUCCEEDED',
        resultPayload: {
          imageUrl: storedInCdn ? publicUrl : '[inline-data-url]',
          providerUsed: generated.providerUsed,
          modelUsed: generated.modelUsed,
        },
      });
    }

    return NextResponse.json(
      {
        imageUrl: publicUrl,
        storedInCdn,
        providerUsed: generated.providerUsed,
        modelUsed: generated.modelUsed,
        refinedPrompt: generated.refinedPrompt,
        creditsRemaining: creditCheck.remainingCredits,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error('[api/v1/ai-studio/generate-image] unexpected error:', err);
    return NextResponse.json(
      { error: 'Erro inesperado ao gerar imagem realista com IA.' },
      { status: 500 }
    );
  }
}
