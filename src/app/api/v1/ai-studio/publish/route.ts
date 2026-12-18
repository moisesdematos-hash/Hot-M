import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';
import { publishBlueprintSchema } from '@/modules/ai-studio/schemas';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = publishBlueprintSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Estrutura de curso inválida', details: parsed.error.format() },
        { status: 400 }
      );
    }

    // Strict IDOR check: verify ownership or Admin/SuperAdmin before writing
    const db = getAdminOrFallbackClient(supabase);
    const { data: product, error: prodErr } = await db
      .from('products')
      .select('id, creator_id')
      .eq('id', parsed.data.productId)
      .maybeSingle();

    if (prodErr || !product) {
      return NextResponse.json(
        { error: prodErr ? `Produto não encontrado (${prodErr.message})` : 'Produto não encontrado' },
        { status: 404 }
      );
    }

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Apenas o produtor dono ou administrador pode publicar este curso.' },
        { status: 403 }
      );
    }

    const aiStudio = new AiStudioService();
    const result = await aiStudio.publishBlueprintToLms(db, product.creator_id, parsed.data);

    return NextResponse.json(
      {
        success: true,
        ...result,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar curso na Área de Membros';
    const status = message.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
