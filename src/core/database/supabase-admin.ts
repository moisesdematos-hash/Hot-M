import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/core/config/env';

export function createAdminSupabaseClient() {
  const env = getServerEnv();

  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function isLikelyServiceRoleKey(key: string | undefined, anonKey: string | undefined): boolean {
  if (!key || !key.trim()) return false;
  const trimmed = key.trim();
  if (anonKey && trimmed === anonKey.trim()) return false;
  if (trimmed.startsWith('sb_publishable_')) return false;
  if (trimmed.startsWith('sb_secret_')) return true;

  // Verifica o payload JWT padrão do Supabase (service_role vs anon)
  const parts = trimmed.split('.');
  if (parts.length === 3 && parts[1]) {
    try {
      const json = Buffer.from(parts[1], 'base64url').toString('utf8');
      const payload = JSON.parse(json) as { role?: string };
      if (payload.role === 'anon') return false;
      if (payload.role === 'service_role') return true;
    } catch {
      // Se não for JWT padrão, deixa tentar
    }
  }
  return true;
}

/**
 * Returns a service-role Supabase client for privileged server operations
 * after RBAC verification, falling back to the caller client when
 * service-role env vars are absent or misconfigured as an anon key.
 */
export function getAdminOrFallbackClient(fallback: SupabaseClient): SupabaseClient {
  try {
    const env = getServerEnv();
    if (!isLikelyServiceRoleKey(env.SUPABASE_SERVICE_ROLE_KEY, env.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
      return fallback;
    }
    return createAdminSupabaseClient();
  } catch {
    return fallback;
  }
}
