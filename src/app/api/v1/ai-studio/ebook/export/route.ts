import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { EditorialDocumentV2Schema } from '@/modules/ebook-studio/types';
import { exportEditorialToPdf } from '@/modules/ebook-studio/pdf-exporter';
import {
  exportEditorialToDocx,
  exportEditorialToEpub,
} from '@/modules/ebook-studio/epub-docx-exporter';

export const maxDuration = 60;

const exportRequestSchema = z.object({
  format: z.enum(['pdf', 'epub', 'docx']).default('pdf'),
  document: EditorialDocumentV2Schema,
});

function toSafeFilename(title: string, ext: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${base || 'ebook_hotm'}.${ext}`;
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = exportRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Documento editorial inválido para exportação', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { format, document } = parsed.data;
    const filename = toSafeFilename(document.title, format);

    if (format === 'pdf') {
      const result = await exportEditorialToPdf(document, { embedRemoteImages: true });
      return new NextResponse(Buffer.from(result.bytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-HOTM-Page-Count': String(result.pageCount),
        },
      });
    }

    if (format === 'epub') {
      const bytes = await exportEditorialToEpub(document);
      return new NextResponse(Buffer.from(bytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/epub+zip',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    const bytes = await exportEditorialToDocx(document);
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao exportar eBook.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
