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

/**
 * Returns a service-role Supabase client for privileged server operations
 * after RBAC verification, falling back to the caller client in unit tests
 * where service-role env vars are absent.
 */
export function getAdminOrFallbackClient(fallback: SupabaseClient): SupabaseClient {
  try {
    return createAdminSupabaseClient();
  } catch {
    return fallback;
  }
}
