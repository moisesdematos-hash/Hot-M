import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { checkRateLimit, rateLimitExceededResponse } from '@/core/security/rate-limiter';

const fastCheckoutAuthSchema = z.object({
  mode: z.enum(['SIGNUP', 'LOGIN']),
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email('E-mail inválido'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres').max(128),
});

export async function POST(request: Request) {
  try {
    const rl = checkRateLimit(request, { bucket: 'fast_checkout_auth', limit: 10, windowMs: 60_000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await request.json();
    const parsed = fastCheckoutAuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Verifique seu nome, e-mail e senha (mín. 6 caracteres).' },
        { status: 400 }
      );
    }

    const { mode, fullName, email, password } = parsed.data;
    const cleanEmail = email.trim().toLowerCase();
    const supabase = await createServerSupabaseClient();

    if (mode === 'SIGNUP') {
      const admin = createAdminSupabaseClient();
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: (fullName || cleanEmail.split('@')[0] || 'Cliente HOT-M').trim(),
        },
      });

      if (createErr) {
        const msg = createErr.message.toLowerCase();
        if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
          // Try signing in directly if password matches existing account!
          const { data: loginTry, error: loginTryErr } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
          if (!loginTryErr && loginTry.user) {
            return NextResponse.json({
              success: true,
              user: { id: loginTry.user.id, email: loginTry.user.email },
            });
          }
          return NextResponse.json(
            {
              error:
                'Este e-mail já possui conta na HOT-M. Clique em "Já tenho conta" e digite a sua senha.',
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { error: `Não foi possível criar conta rápida: ${createErr.message}` },
          { status: 400 }
        );
      }

      if (created.user) {
        await admin
          .from('user_profiles')
          .upsert(
            {
              id: created.user.id,
              email: cleanEmail,
              full_name: (fullName || cleanEmail.split('@')[0] || 'Cliente HOT-M').trim(),
            },
            { onConflict: 'id' }
          );
      }
    }

    const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (signInErr || !signInData.user) {
      return NextResponse.json(
        { error: 'E-mail ou senha incorretos. Verifique os seus dados.' },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      user: {
        id: signInData.user.id,
        email: signInData.user.email,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao autenticar comprador no checkout';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
