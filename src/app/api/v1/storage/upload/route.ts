import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';

const ALLOWED_BUCKETS = ['product_covers', 'digital_assets', 'course_videos'] as const;
type AllowedBucket = (typeof ALLOWED_BUCKETS)[number];

const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_COVER_VIDEO_BYTES = 20 * 1024 * 1024; // 20 MB (short Hotplace preview reel)
const MAX_ASSET_BYTES = 50 * 1024 * 1024; // 50 MB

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

    const formData = await request.formData();
    const file = formData.get('file');
    const rawBucket = String(formData.get('bucket') || 'digital_assets') as AllowedBucket;

    if (!ALLOWED_BUCKETS.includes(rawBucket)) {
      return NextResponse.json(
        { error: 'Bucket inválido. Use product_covers ou digital_assets.' },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 });
    }

    const isCoverVideo = rawBucket === 'product_covers' && file.type.startsWith('video/');
    const maxSize =
      rawBucket === 'product_covers'
        ? isCoverVideo
          ? MAX_COVER_VIDEO_BYTES
          : MAX_COVER_IMAGE_BYTES
        : MAX_ASSET_BYTES;
    if (file.size > maxSize) {
      const maxMb = Math.round(maxSize / (1024 * 1024));
      return NextResponse.json(
        { error: `Arquivo excede o limite máximo permitido de ${maxMb} MB.` },
        { status: 400 }
      );
    }

    if (
      rawBucket === 'product_covers' &&
      !file.type.startsWith('image/') &&
      !file.type.startsWith('video/')
    ) {
      return NextResponse.json(
        { error: 'A capa do produto deve ser uma imagem (JPG, PNG, WebP) ou vídeo curto (MP4, WebM).' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const cleanName = sanitizeFilename(file.name || 'arquivo');
    const uniquePrefix = `${session.id}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const objectPath = `${uniquePrefix}_${cleanName}`;

    const adminClient = createAdminSupabaseClient();

    // Ensure bucket exists on first upload (works when SUPABASE_SERVICE_ROLE_KEY is configured)
    const isPublicBucket = rawBucket === 'product_covers' || rawBucket === 'course_videos';
    await adminClient.storage
      .createBucket(rawBucket, { public: isPublicBucket })
      .catch(() => {});

    let storageClient = adminClient;
    let { error: uploadError } = await adminClient.storage
      .from(rawBucket)
      .upload(objectPath, buffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: true,
      });

    // If adminClient hit RLS (e.g. SUPABASE_SERVICE_ROLE_KEY misconfigured as anon key),
    // retry with the authenticated user's Supabase session client.
    if (uploadError && /row-level security|permission|unauthorized|forbidden/i.test(uploadError.message)) {
      const retry = await supabase.storage
        .from(rawBucket)
        .upload(objectPath, buffer, {
          contentType: file.type || 'application/octet-stream',
          upsert: true,
        });
      uploadError = retry.error;
      if (!retry.error) {
        storageClient = supabase;
      }
    }

    if (uploadError) {
      return NextResponse.json(
        { error: `Falha ao enviar arquivo para o Storage: ${uploadError.message}` },
        { status: 400 }
      );
    }

    let publicUrl: string | null = null;
    if (isPublicBucket) {
      const { data: urlData } = storageClient.storage.from(rawBucket).getPublicUrl(objectPath);
      publicUrl = urlData.publicUrl;
    }

    return NextResponse.json(
      {
        success: true,
        bucket: rawBucket,
        path: objectPath,
        publicUrl,
        fileName: file.name,
        sizeBytes: file.size,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao processar upload';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
