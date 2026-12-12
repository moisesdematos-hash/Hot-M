import crypto from 'crypto';
import { getServerEnv } from '@/core/config/env';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { checkRateLimit, getClientIp } from '@/core/security/rate-limiter';
import { UserRole } from '@/core/security/rbac';

export type AgentApiScope =
  | 'marketplace:read'
  | 'products:write'
  | 'ai_studio:write'
  | 'affiliates:write'
  | 'analytics:read';

export const ALL_AGENT_SCOPES: AgentApiScope[] = [
  'marketplace:read',
  'products:write',
  'ai_studio:write',
  'affiliates:write',
  'analytics:read',
];

export interface StoredAgentApiKeyMeta {
  id: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: AgentApiScope[];
  createdAt: string;
}

export interface AuthenticatedAgentPrincipal {
  userId: string;
  email: string;
  fullName: string;
  roles: UserRole[];
  keyId: string;
  keyName: string;
  scopes: AgentApiScope[];
}

const TOKEN_PREFIX = 'hotm_sk_live_';

export function hashApiKey(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

function computeHmacBase64Url(payloadB64: string, secret: string): string {
  return crypto
    .createHmac('sha256', `hotm-agent-key-v1:${secret}`)
    .update(payloadB64, 'utf8')
    .digest('base64url');
}

export function generateSignedAgentApiKey(params: {
  userId: string;
  keyId: string;
  secret: string;
}): {
  rawToken: string;
  keyHash: string;
  prefix: string;
} {
  const nonce = crypto.randomBytes(12).toString('base64url');
  const payload = JSON.stringify({
    u: params.userId,
    k: params.keyId,
    n: nonce,
  });
  const payloadB64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sigB64 = computeHmacBase64Url(payloadB64, params.secret);
  const rawToken = `${TOKEN_PREFIX}${payloadB64}.${sigB64}`;
  const keyHash = hashApiKey(rawToken);
  const tail = rawToken.slice(-6);
  const prefix = `${TOKEN_PREFIX}...${tail}`;

  return {
    rawToken,
    keyHash,
    prefix,
  };
}

export function verifySignedAgentApiKeyFormat(params: {
  rawToken: string;
  secret: string;
}): { userId: string; keyId: string; keyHash: string } | null {
  const token = (params.rawToken || '').trim();
  if (!token.startsWith(TOKEN_PREFIX)) return null;

  const body = token.slice(TOKEN_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= body.length - 1) return null;

  const payloadB64 = body.slice(0, dotIdx);
  const providedSig = body.slice(dotIdx + 1);
  const expectedSig = computeHmacBase64Url(payloadB64, params.secret);

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      u?: string;
      k?: string;
    };
    if (!decoded.u || !decoded.k) return null;
    return {
      userId: decoded.u,
      keyId: decoded.k,
      keyHash: hashApiKey(token),
    };
  } catch {
    return null;
  }
}

export function extractRawApiKeyFromRequest(request: Request): string | null {
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const candidate = authHeader.slice(7).trim();
    if (candidate.startsWith(TOKEN_PREFIX)) return candidate;
  }

  const xKey = (request.headers.get('x-hotm-api-key') || '').trim();
  if (xKey.startsWith(TOKEN_PREFIX)) return xKey;

  return null;
}

export async function authenticateAgentApiKeyRequest(
  request: Request
): Promise<
  | { ok: true; principal: AuthenticatedAgentPrincipal }
  | { ok: false; status: number; error: string }
> {
  void getClientIp;
  const rl = checkRateLimit(request, { bucket: 'agent_api', limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    return {
      ok: false,
      status: 429,
      error: 'RATE_LIMITED: Limite de 60 chamadas por minuto excedido para este agente.',
    };
  }

  const rawToken = extractRawApiKeyFromRequest(request);
  if (!rawToken) {
    return {
      ok: false,
      status: 401,
      error:
        'API_KEY_MISSING: Envie a sua chave no cabeçalho "Authorization: Bearer hotm_sk_live_..." ou "X-Hotm-Api-Key".',
    };
  }

  const env = getServerEnv();
  const parsed = verifySignedAgentApiKeyFormat({
    rawToken,
    secret: env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!parsed) {
    return {
      ok: false,
      status: 401,
      error: 'API_KEY_INVALID: Assinatura criptográfica inválida ou chave malformada.',
    };
  }

  const admin = createAdminSupabaseClient();
  const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(parsed.userId);
  if (userErr || !userRes?.user) {
    return {
      ok: false,
      status: 401,
      error: 'API_KEY_USER_NOT_FOUND: Conta associada à chave não encontrada.',
    };
  }

  const meta = (userRes.user.user_metadata || {}) as Record<string, unknown>;
  const keys = Array.isArray(meta.hotm_agent_api_keys)
    ? (meta.hotm_agent_api_keys as StoredAgentApiKeyMeta[])
    : [];

  const matchedKey = keys.find((k) => k && k.id === parsed.keyId);
  if (!matchedKey) {
    return {
      ok: false,
      status: 401,
      error: 'API_KEY_REVOKED: Esta chave de API foi revogada pelo titular da conta.',
    };
  }

  const hashA = Buffer.from(matchedKey.keyHash || '', 'utf8');
  const hashB = Buffer.from(parsed.keyHash, 'utf8');
  if (hashA.length !== hashB.length || !crypto.timingSafeEqual(hashA, hashB)) {
    return {
      ok: false,
      status: 401,
      error: 'API_KEY_HASH_MISMATCH: Falha na validação de integridade da chave.',
    };
  }

  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    admin.from('user_profiles').select('full_name, email').eq('id', parsed.userId).maybeSingle(),
    admin.from('user_roles').select('role_id').eq('user_id', parsed.userId),
  ]);

  const roles: UserRole[] =
    roleRows && roleRows.length > 0
      ? roleRows.map((r: { role_id: string }) => r.role_id as UserRole)
      : ['BUYER', 'CREATOR'];

  if (!roles.includes('CREATOR') && !roles.includes('ADMIN') && !roles.includes('SUPER_ADMIN')) {
    roles.push('CREATOR');
  }

  return {
    ok: true,
    principal: {
      userId: parsed.userId,
      email: profile?.email || userRes.user.email || '',
      fullName:
        profile?.full_name ||
        (typeof meta.full_name === 'string' ? meta.full_name : '') ||
        userRes.user.email ||
        'Produtor HOT-M',
      roles,
      keyId: matchedKey.id,
      keyName: matchedKey.name,
      scopes: Array.isArray(matchedKey.scopes) ? matchedKey.scopes : ALL_AGENT_SCOPES,
    },
  };
}

export function hasAgentScope(
  principal: AuthenticatedAgentPrincipal,
  required: AgentApiScope
): boolean {
  return principal.scopes.includes(required);
}
