import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { importUploadedDocumentBuffer } from '@/modules/ebook-studio/document-importer';
import { EditorialThemeIdEnum } from '@/modules/ebook-studio/types';

export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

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
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Nenhum ficheiro enviado para importação.' }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'O ficheiro deve ter entre 1 byte e 15 MB.' },
        { status: 400 }
      );
    }

    const authorName = String(formData.get('authorName') || 'HOT-M Academy').slice(0, 120);
    const rawTheme = formData.get('themeId');
    const parsedTheme = rawTheme ? EditorialThemeIdEnum.safeParse(String(rawTheme)) : null;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await importUploadedDocumentBuffer({
      filename: file.name,
      buffer,
      authorName,
      themeId: parsedTheme?.success ? parsedTheme.data : undefined,
    });

    return NextResponse.json({
      success: true,
      document: result.document,
      detectedFormat: result.detectedFormat,
      extractedChars: result.extractedChars,
      sectionsCount: result.document.sections.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao importar documento.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
