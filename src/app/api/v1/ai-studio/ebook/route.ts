import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import {
  WhiteboardService,
  WhiteboardScene,
} from '@/modules/ai-studio/whiteboard-service';

const ebookRequestSchema = z.object({
  title: z.string().min(2).max(200),
  topic: z.string().min(2).max(240),
  targetAudience: z.string().max(240).optional(),
  scenes: z.array(z.record(z.string(), z.unknown())).optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = ebookRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dados inválidos para gerar e-book' }, { status: 400 });
    }

    const ebook = await WhiteboardService.generateEbookFromContent({
      title: parsed.data.title,
      topic: parsed.data.topic,
      targetAudience: parsed.data.targetAudience,
      scenes: (parsed.data.scenes as unknown as WhiteboardScene[]) || [],
    });

    return NextResponse.json({ success: true, ebook });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar e-book';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
