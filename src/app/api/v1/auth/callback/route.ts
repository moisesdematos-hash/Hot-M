import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/core/config/env';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';

function sanitizeNextPath(raw: string | null): string {
  if (!raw) return '/dashboard';
  if (raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('://')) {
    return raw;
  }
  return '/dashboard';
}

function resolveCanonicalOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost && !forwardedHost.includes('localhost')) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = resolveCanonicalOrigin(request);
  const code = url.searchParams.get('code');
  const next = sanitizeNextPath(url.searchParams.get('next'));
  const oauthError = url.searchParams.get('error');
  const oauthErrorDesc = url.searchParams.get('error_description');

  if (oauthError) {
    const loginErrUrl = new URL('/auth/login', origin);
    loginErrUrl.searchParams.set('error', oauthError);
    if (oauthErrorDesc) {
      loginErrUrl.searchParams.set('error_description', oauthErrorDesc);
    }
    return NextResponse.redirect(loginErrUrl);
  }

  if (!code) {
    const loginErrUrl = new URL('/auth/login', origin);
    loginErrUrl.searchParams.set('error', 'missing_oauth_code');
    return NextResponse.redirect(loginErrUrl);
  }

  const env = getServerEnv();
  const redirectResponse = NextResponse.redirect(`${origin}${next}`);

  const supabase = createServerClient(env.SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value, options }) => {
          redirectResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data?.user) {
    const loginErrUrl = new URL('/auth/login', origin);
    loginErrUrl.searchParams.set('error', 'auth_callback_failed');
    if (error?.message) {
      loginErrUrl.searchParams.set('error_description', error.message);
    }
    return NextResponse.redirect(loginErrUrl);
  }

  // Ensure new Google OAuth / email users immediately have a canonical user_profiles + user_roles entry
  try {
    const admin = createAdminSupabaseClient();
    const user = data.user;
    const fullName =
      String(
        user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'Produtor HOT-M'
      ).slice(0, 120);

    await admin.from('user_profiles').upsert(
      {
        id: user.id,
        email: user.email || '',
        full_name: fullName,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );

    const { data: existingRoles } = await admin
      .from('user_roles')
      .select('role_id')
      .eq('user_id', user.id)
      .limit(1);

    if (!existingRoles || existingRoles.length === 0) {
      await admin.from('user_roles').insert({
        user_id: user.id,
        role_id: 'CREATOR',
      });
    }
  } catch {
    // Non-blocking: never prevent authenticated user from entering dashboard
  }

  return redirectResponse;
}
