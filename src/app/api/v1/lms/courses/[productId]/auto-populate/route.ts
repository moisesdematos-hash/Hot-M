import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { AiStudioService } from '@/modules/ai-studio/ai-studio-service';

const autoPopulateSchema = z.object({
  modulesCount: z.number().int().min(2).max(8).optional().default(4),
  lessonsPerModule: z.number().int().min(2).max(6).optional().default(3),
  replaceExisting: z.boolean().optional().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ productId: string }> }
) {
  try {
    const { productId } = await context.params;
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const parsed = autoPopulateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Parâmetros inválidos' }, { status: 400 });
    }

    const { data: product } = await supabase
      .from('products')
      .select('id, title, description, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (!product) {
      return NextResponse.json({ error: 'Produto/curso não encontrado' }, { status: 404 });
    }

    const isAdmin = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    if (product.creator_id !== session.id && !isAdmin) {
      return NextResponse.json({ error: 'Sem permissão para editar este curso' }, { status: 403 });
    }

    // Generate complete, deep curriculum via Groq AI (with automatic failover)
    const aiStudio = new AiStudioService();
    const blueprint = await aiStudio.generateCourseBlueprint({
      topic: product.title,
      targetAudience: product.description?.slice(0, 180) || 'Alunos e empreendedores em Angola e CPLP',
      modulesCount: parsed.data.modulesCount,
      lessonsPerModule: parsed.data.lessonsPerModule,
      tone: 'DIDATICO',
      avatarPresetId: 'angola-exec-male',
    });

    const admin = createAdminSupabaseClient();

    // Ensure course record exists
    let { data: course } = await admin
      .from('courses')
      .select('id')
      .eq('product_id', productId)
      .maybeSingle();

    if (!course) {
      const { data: createdCourse, error: cErr } = await admin
        .from('courses')
        .insert({
          product_id: productId,
          title: blueprint.courseTitle || product.title,
          description: blueprint.courseDescription || product.description || '',
        })
        .select('id')
        .single();

      if (cErr || !createdCourse) {
        return NextResponse.json(
          { error: `Falha ao inicializar curso no LMS: ${cErr?.message || 'erro desconhecido'}` },
          { status: 400 }
        );
      }
      course = createdCourse;
    }

    if (parsed.data.replaceExisting) {
      await admin.from('modules').delete().eq('course_id', course.id);
    }

    const { data: existingMods } = await admin
      .from('modules')
      .select('id')
      .eq('course_id', course.id);
    const baseOrder = existingMods?.length || 0;

    let modulesCreated = 0;
    let lessonsCreated = 0;

    for (let mIdx = 0; mIdx < blueprint.modules.length; mIdx++) {
      const mod = blueprint.modules[mIdx]!;
      const { data: modRow, error: mErr } = await admin
        .from('modules')
        .insert({
          course_id: course.id,
          title: mod.title,
          order_index: baseOrder + mIdx,
        })
        .select('id')
        .single();

      if (mErr || !modRow) continue;
      modulesCreated += 1;

      for (let lIdx = 0; lIdx < mod.lessons.length; lIdx++) {
        const les = mod.lessons[lIdx]!;
        const formattedBody = [
          les.avatarScript,
          les.keyTakeaways?.length
            ? `\n🎯 Pontos-Chave desta Aula:\n${les.keyTakeaways.map((k) => `• ${k}`).join('\n')}`
            : '',
          `\n✍️ Exercício Prático:\nAplique imediatamente o conceito principal de "${les.title}" no seu projeto e registe a sua conclusão no Bloco de Notas desta aula.`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const { error: lErr } = await admin.from('lessons').insert({
          module_id: modRow.id,
          title: les.title,
          content_type: 'TEXT',
          content_url: null,
          body_text: formattedBody,
          order_index: lIdx,
        });

        if (!lErr) lessonsCreated += 1;
      }
    }

    return NextResponse.json({
      success: true,
      modulesCreated,
      lessonsCreated,
      generatedBy: blueprint.generatedBy,
      message: `🚀 Grade criada com sucesso! ${modulesCreated} módulos e ${lessonsCreated} aulas profundas adicionadas ao curso.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar grade completa do curso';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
