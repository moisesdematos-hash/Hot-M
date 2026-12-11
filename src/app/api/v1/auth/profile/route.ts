import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Nome muito curto').max(120).optional(),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  avatarUrl: z.string().url('URL de avatar inválida').optional().or(z.literal('')),
  newPassword: z.string().min(8, 'Nova senha deve ter no mínimo 8 caracteres').max(128).optional().or(z.literal('')),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const { data: profile } = await supabase
      .from('user_profiles')
      .select('id, email, full_name, phone, avatar_url, created_at')
      .eq('id', session.id)
      .maybeSingle();

    return NextResponse.json({
      success: true,
      profile: {
        id: session.id,
        email: profile?.email || session.email,
        fullName: profile?.full_name || session.fullName || '',
        phone: profile?.phone || '',
        avatarUrl: profile?.avatar_url || '',
        roles: session.roles,
        createdAt: profile?.created_at || null,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar perfil';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados de perfil inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { fullName, phone, avatarUrl, newPassword } = parsed.data;

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (fullName !== undefined) updatePayload.full_name = fullName;
    if (phone !== undefined) updatePayload.phone = phone || null;
    if (avatarUrl !== undefined) updatePayload.avatar_url = avatarUrl || null;

    const { error: profErr } = await supabase
      .from('user_profiles')
      .update(updatePayload)
      .eq('id', session.id);

    if (profErr) {
      return NextResponse.json({ error: `Erro ao atualizar perfil: ${profErr.message}` }, { status: 400 });
    }

    if (newPassword && newPassword.trim().length >= 8) {
      const { error: passErr } = await supabase.auth.updateUser({
        password: newPassword.trim(),
      });
      if (passErr) {
        return NextResponse.json({ error: `Perfil salvo, mas erro ao alterar senha: ${passErr.message}` }, { status: 400 });
      }
    }

    return NextResponse.json({
      success: true,
      message: newPassword
        ? 'Perfil e senha atualizados com sucesso!'
        : 'Perfil atualizado com sucesso!',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar perfil';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
