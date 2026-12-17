import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

export const EXPECTED_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321';
export const EXPECTED_LOCAL_CONTAINER = 'supabase_db_HOT-M-TESTES';
export const LOCAL_TEST_ANON_KEY =
  process.env.HOTM_TEST_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

export interface VerifiedLocalPgEnv {
  url: string;
  serviceRoleKey: string;
  anonKey: string;
  postgresVersion: string;
  databaseName: string;
  supabase: SupabaseClient;
  anonClient: SupabaseClient;
}

/**
 * Proteccao estrita de ambiente para testes de integracao da Fase 1B-TEST.
 * - Falha explicitamente (NUNCA simula PASS) se as variaveis locais nao estiverem configuradas.
 * - Nao confia apenas no prefixo localhost/127.0.0.1: comprova identidade da base de dados
 *   (supabase_db_HOT-M-TESTES) e versao real PostgreSQL 17.11 via ligacao directa.
 * - Recusa qualquer URL de staging ou producao.
 */
export async function assertVerifiedLocalHotmTestEnv(): Promise<VerifiedLocalPgEnv> {
  const url = (process.env.HOTM_TEST_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.HOTM_TEST_SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!url || !serviceRoleKey) {
    throw new Error(
      'LOCAL_TEST_ENV_NOT_CONFIGURED: Defina HOTM_TEST_SUPABASE_URL=http://127.0.0.1:54321 e HOTM_TEST_SUPABASE_SERVICE_ROLE_KEY para executar os testes de integracao reais (zero falso PASS).'
    );
  }

  if (url !== EXPECTED_LOCAL_SUPABASE_URL) {
    throw new Error(
      `UNSAFE_TEST_URL_REJECTED: Apenas ${EXPECTED_LOCAL_SUPABASE_URL} e permitido; recebido "${url}".`
    );
  }

  if (/supabase\.co|vercel\.app|hot-m\.ao|prod/i.test(url)) {
    throw new Error(`REMOTE_ENV_BLOCKED: URL externa proibida: "${url}".`);
  }

  // Verificar identidade do contentor Docker local e versao exacta PostgreSQL 17.11
  let pgCheckOutput = '';
  try {
    pgCheckOutput = execFileSync(
      'docker',
      [
        'exec',
        '-i',
        EXPECTED_LOCAL_CONTAINER,
        'psql',
        '-U',
        'postgres',
        '-d',
        'postgres',
        '-t',
        '-A',
        '-c',
        'SELECT current_database() || \'|\' || version();',
      ],
      { encoding: 'utf8', timeout: 10000 }
    ).trim();
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `LOCAL_PG_IDENTITY_UNVERIFIED: Nao foi possivel comprovar ${EXPECTED_LOCAL_CONTAINER} (PostgreSQL 17.11): ${detail}`
    );
  }

  const [databaseName = '', postgresVersion = ''] = pgCheckOutput.split('|');
  if (databaseName !== 'postgres' || !postgresVersion.includes('PostgreSQL 17.11')) {
    throw new Error(
      `LOCAL_PG_VERSION_MISMATCH: Esperado postgres / PostgreSQL 17.11 em ${EXPECTED_LOCAL_CONTAINER}; obtido "${pgCheckOutput}".`
    );
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Provar conectividade PostgREST + presenca do catalogo comercial server-side da Fase 1A
  const { data: catalogRows, error: catalogErr } = await supabase
    .from('ai_billing_plan_catalog')
    .select('plan_id')
    .eq('is_active', true);

  if (catalogErr || !catalogRows || catalogRows.length < 4) {
    throw new Error(
      `LOCAL_CATALOG_UNVERIFIED: Falha ao confirmar ai_billing_plan_catalog em ${url}: ${catalogErr?.message || 'catalogo incompleto'}`
    );
  }

  const anonClient = createClient(url, LOCAL_TEST_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    url,
    serviceRoleKey,
    anonKey: LOCAL_TEST_ANON_KEY,
    postgresVersion,
    databaseName,
    supabase,
    anonClient,
  };
}

export async function createIsolatedTestUser(
  supabase: SupabaseClient,
  label: string
): Promise<{ userId: string; email: string; password: string }> {
  const suffix = randomUUID().slice(0, 8);
  const email = `f1b_${label}_${suffix}@hotm-test.local`;
  const password = `TestPass!${suffix}9`;

  const { data: created, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `F1B ${label} ${suffix}` },
  });

  if (error || !created.user?.id) {
    throw new Error(`createIsolatedTestUser(${label}) falhou: ${error?.message || 'sem user.id'}`);
  }

  const userId = created.user.id;
  const { error: profErr } = await supabase.from('user_profiles').upsert(
    { id: userId, email, full_name: `F1B ${label} ${suffix}` },
    { onConflict: 'id' }
  );
  if (profErr) {
    throw new Error(`user_profiles upsert falhou: ${profErr.message}`);
  }

  return { userId, email, password };
}

export async function signInIsolatedUserClient(
  url: string,
  anonKey: string,
  email: string,
  password: string
): Promise<SupabaseClient> {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session?.access_token) {
    throw new Error(`signInIsolatedUserClient falhou: ${error?.message || 'sem sessao'}`);
  }
  return client;
}

export async function ensureLedgerAccount(
  supabase: SupabaseClient,
  ownerId: string,
  accountType: 'CREATOR_BALANCE' | 'SELLER_RECEIVABLE'
): Promise<string> {
  const { data: existing, error: selErr } = await supabase
    .from('ledger_accounts')
    .select('id')
    .eq('owner_id', ownerId)
    .eq('account_type', accountType)
    .eq('currency', 'AOA')
    .maybeSingle();
  if (selErr) throw new Error(`ensureLedgerAccount select falhou: ${selErr.message}`);
  if (existing?.id) return String(existing.id);

  const { data: created, error: insErr } = await supabase
    .from('ledger_accounts')
    .insert({ owner_id: ownerId, account_type: accountType, currency: 'AOA' })
    .select('id')
    .single();
  if (insErr || !created?.id) {
    throw new Error(`ensureLedgerAccount insert falhou: ${insErr?.message || 'sem id'}`);
  }
  return String(created.id);
}

export async function seedLedgerCredit(
  _supabase: SupabaseClient,
  accountId: string,
  amountMinor: number,
  transactionType: string,
  createdAtIso: string
): Promise<string> {
  // Após Bloco 2 (P1), service_role não tem INSERT directo no Ledger e toda a tx exige DEBIT = CREDIT na mesma transacção.
  // O helper de teste executa uma transacção equilibrada (DEBIT PAYMENT_CLEARING, CREDIT accountId) em HOT-M-TESTES via psql.
  const refId = randomUUID();
  const safeTxType = transactionType.replace(/'/g, "''");
  const safeDesc = `Seed ${safeTxType} ${amountMinor}`;
  const sql = `
    BEGIN;
    WITH plat AS (
      SELECT id FROM public.ledger_accounts
       WHERE owner_id IS NULL AND account_type = 'PAYMENT_CLEARING' AND currency = 'AOA' LIMIT 1
    ),
    ins_tx AS (
      INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency, created_at)
      VALUES ('${refId}'::uuid, '${safeTxType}', '${safeDesc}', 'AOA', '${createdAtIso}'::timestamptz)
      RETURNING id
    ),
    ins_entries AS (
      INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor, created_at)
      SELECT ins_tx.id, plat.id, 'DEBIT', ${amountMinor}, '${createdAtIso}'::timestamptz FROM ins_tx, plat
      UNION ALL
      SELECT ins_tx.id, '${accountId}'::uuid, 'CREDIT', ${amountMinor}, '${createdAtIso}'::timestamptz FROM ins_tx
    )
    SELECT id FROM ins_tx;
    COMMIT;
  `;
  const out = execFileSync(
    'docker',
    ['exec', '-i', EXPECTED_LOCAL_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A', '-v', 'ON_ERROR_STOP=1'],
    { input: sql, encoding: 'utf8', timeout: 10000 }
  );
  const txId = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => /^[0-9a-f-]{36}$/i.test(l));
  if (!txId) {
    throw new Error(`seedLedgerCredit falhou ao obter txId: ${out}`);
  }
  return txId;
}

export interface ActivateRpcRow {
  outcome: string;
  activation_id: string | null;
  ledger_transaction_id: string | null;
  credit_transaction_id: string | null;
  amount_minor: number | null;
  currency: string | null;
  credits_granted: number | null;
  available_before_minor: number | null;
  available_after_minor: number | null;
  balance_credits: number | null;
  plan_tier: string | null;
  monthly_allowance: number | null;
  total_consumed: number | null;
}

export function unwrapActivateRpcRow(data: unknown): ActivateRpcRow {
  if (Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object') {
    return data[0] as ActivateRpcRow;
  }
  if (!Array.isArray(data) && data && typeof data === 'object') {
    return data as ActivateRpcRow;
  }
  throw new Error(`Resposta RPC inesperada: ${JSON.stringify(data)}`);
}
