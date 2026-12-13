import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  extractDocxToMarkdown,
  extractPdfToText,
} from '@/modules/ebook-studio/document-importer';
import {
  VoiceLocaleEnum,
  WhiteboardCreationModeEnum,
  WhiteboardStyleIdEnum,
} from '@/modules/whiteboard-studio/types';
import { generateWhiteboardV2Project } from '@/modules/whiteboard-studio/scene-composer';

export const maxDuration = 60;

const jsonPayloadSchema = z.object({
  creationMode: WhiteboardCreationModeEnum.default('IDEA'),
  title: z.string().min(2).max(200),
  topic: z.string().min(2).max(240).optional(),
  sourceText: z.string().max(40000).optional(),
  styleId: WhiteboardStyleIdEnum.optional(),
  aspectRatio: z.enum(['16:9', '9:16', '1:1']).optional().default('16:9'),
  voiceLocale: VoiceLocaleEnum.optional().default('pt-PT'),
  targetDurationMinutes: z.number().min(0.5).max(15).optional().default(2),
  presenterName: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Ficheiro PDF, DOCX ou TXT obrigatório.' }, { status: 400 });
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const buffer = Buffer.from(await file.arrayBuffer());

      let extractedText = '';
      if (ext === 'docx') {
        extractedText = await extractDocxToMarkdown(buffer);
      } else if (ext === 'pdf') {
        extractedText = extractPdfToText(buffer);
      } else if (ext === 'txt' || ext === 'md') {
        extractedText = buffer.toString('utf-8');
      } else {
        return NextResponse.json(
          { error: `Formato .${ext.toUpperCase()} não suportado. Use PDF, DOCX ou TXT.` },
          { status: 400 }
        );
      }

      const rawTitle =
        String(formData.get('title') || '').trim() ||
        file.name.replace(/\.(pdf|docx|txt|md)$/i, '').replace(/[_-]+/g, ' ');
      const rawStyle = formData.get('styleId');
      const parsedStyle = rawStyle ? WhiteboardStyleIdEnum.safeParse(String(rawStyle)) : null;

      const result = await generateWhiteboardV2Project({
        creationMode: 'DOCUMENT',
        title: rawTitle,
        topic: rawTitle,
        sourceText: extractedText,
        styleId: parsedStyle?.success ? parsedStyle.data : undefined,
        targetDurationMinutes: Number(formData.get('targetDurationMinutes') || 3),
      });

      return NextResponse.json({
        success: true,
        ...result,
        extractedChars: extractedText.length,
      });
    }

    const body = await request.json();
    const parsed = jsonPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar projeto Whiteboard 2.0', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const result = await generateWhiteboardV2Project({
      ...parsed.data,
      topic: parsed.data.topic || parsed.data.title,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar Whiteboard 2.0.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
