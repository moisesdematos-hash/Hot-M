import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';

const ALLOWED_BUCKETS = ['product_covers', 'digital_assets', 'course_videos'] as const;

const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_COVER_VIDEO_BYTES = 20 * 1024 * 1024;
const MAX_ASSET_BYTES = 50 * 1024 * 1024;

const signedUploadSchema = z.object({
  bucket: z.enum(ALLOWED_BUCKETS),
  fileName: z.string().trim().min(1).max(240),
  contentType: z.string().trim().max(160).optional().default('application/octet-stream'),
  size: z.number().int().positive(),
});

function sanitizeFilename(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .toLowerCase();
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
    }

    const parsed = signedUploadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Parâmetros de upload inválidos.' }, { status: 400 });
    }

    const { bucket, fileName, contentType, size } = parsed.data;
    const isCoverVideo = bucket === 'product_covers' && contentType.startsWith('video/');
    const maxSize =
      bucket === 'product_covers'
        ? isCoverVideo
          ? MAX_COVER_VIDEO_BYTES
          : MAX_COVER_IMAGE_BYTES
        : MAX_ASSET_BYTES;

    if (size > maxSize) {
      const maxMb = Math.round(maxSize / (1024 * 1024));
      return NextResponse.json(
        { error: `Arquivo excede o limite máximo permitido de ${maxMb} MB.` },
        { status: 400 }
      );
    }

    if (
      bucket === 'product_covers' &&
      !contentType.startsWith('image/') &&
      !contentType.startsWith('video/')
    ) {
      return NextResponse.json(
        { error: 'A capa do produto deve ser uma imagem (JPG, PNG, WebP) ou vídeo curto (MP4, WebM).' },
        { status: 400 }
      );
    }

    const cleanName = sanitizeFilename(fileName || 'arquivo');
    const uniquePrefix = `${session.id}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const objectPath = `${uniquePrefix}_${cleanName}`;

    const storageClient = getAdminOrFallbackClient(supabase);
    const { data, error } = await storageClient.storage
      .from(bucket)
      .createSignedUploadUrl(objectPath);

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { error: error?.message || 'Não foi possível gerar URL de upload direto.' },
        { status: 500 }
      );
    }

    let publicUrl: string | null = null;
    if (bucket === 'product_covers') {
      const { data: pub } = storageClient.storage.from(bucket).getPublicUrl(objectPath);
      publicUrl = pub?.publicUrl ?? null;
    }

    return NextResponse.json({
      signedUrl: data.signedUrl,
      token: data.token,
      path: objectPath,
      publicUrl,
      fileName: cleanName,
      bucket,
    });
  } catch (err) {
    console.error('[api/v1/storage/signed-upload] error:', err);
    return NextResponse.json(
      { error: 'Erro interno ao preparar upload direto.' },
      { status: 500 }
    );
  }
}
