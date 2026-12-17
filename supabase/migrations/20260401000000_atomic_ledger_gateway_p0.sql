-- ==============================================================================
-- HOT-M — ATOMIC LEDGER GATEWAY (BLOCO 1 / P0)
--
-- Objectivo:
--   1. Criar schema privado `ledger_internal` (invisivel ao PostgREST).
--   2. Pre-semear contas master de plataforma em AOA (sem INSERT em runtime).
--   3. Activar triggers estruturais de imutabilidade (NO UPDATE/DELETE) e
--      coerencia de moeda (BEFORE INSERT) no Ledger.
--   4. Criar calculo canonico de saldo `ledger_internal.compute_creator_balance_breakdown`
--      com saldo liquido com sinal, isolamento de credito legado positivo (L_pos),
--      deducao de passivo legado negativo (L_neg — D1 Opcao A) e retencao de 7 dias
--      por (order_id, account_id, currency).
--   5. Criar catalogo server-side `public.sponsorship_plan_catalog`, colunas de
--      idempotencia em `public.product_sponsorships` e RPC atomica
--      `public.create_sponsorship_atomic(...)`.
--   6. Alinhar `public.activate_ai_plan_atomic(...)` ao mesmo protocolo de lock
--      e calculo canonico de saldo (eliminando double-spend Billing x Patrocinio).
--
-- REGRAS:
--   - 100% aditiva e idempotente (aplicavel 2x consecutivas sem erro).
--   - Nao altera migrations M1, M2-D ou Fase 1A existentes.
--   - Preserva assinatura, 7 outcomes e precos de `activate_ai_plan_atomic`.
-- ==============================================================================

BEGIN;

-- 1. Schema privado para funcoes internas do Gateway (nao exposto no PostgREST)
CREATE SCHEMA IF NOT EXISTS ledger_internal;
REVOKE ALL ON SCHEMA ledger_internal FROM PUBLIC, anon, authenticated, service_role;

-- Prevenir object shadowing em public por roles nao confiaveis
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated, service_role;

-- 2. Indice de suporte em ledger_entries(transaction_id)
CREATE INDEX IF NOT EXISTS idx_ledger_entries_transaction_id
  ON public.ledger_entries (transaction_id);

-- 3. Pre-semeadura idempotente de contas master de plataforma em AOA (zero INSERT em runtime)
INSERT INTO public.ledger_accounts (owner_id, account_type, currency)
SELECT NULL::UUID, v.account_type, v.currency
FROM (
  VALUES
    ('PLATFORM_REVENUE',  'AOA'),
    ('PAYMENT_CLEARING',  'AOA'),
    ('WITHDRAWAL_ESCROW', 'AOA'),
    ('CASH_SETTLEMENT',   'AOA')
) AS v(account_type, currency)
WHERE NOT EXISTS (
  SELECT 1
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL
     AND a.account_type = v.account_type
     AND a.currency = v.currency
);

-- 4. Triggers estruturais P0: Imutabilidade + Coerencia de moeda
CREATE OR REPLACE FUNCTION ledger_internal.assert_ledger_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ledger_internal, public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'LEDGER_IMMUTABLE: operacao % proibida em %.%', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_ledger_tx_immutable ON public.ledger_transactions;
CREATE TRIGGER trg_ledger_tx_immutable
  BEFORE UPDATE OR DELETE ON public.ledger_transactions
  FOR EACH ROW
  EXECUTE FUNCTION ledger_internal.assert_ledger_immutable();

DROP TRIGGER IF EXISTS trg_ledger_entry_immutable ON public.ledger_entries;
CREATE TRIGGER trg_ledger_entry_immutable
  BEFORE UPDATE OR DELETE ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION ledger_internal.assert_ledger_immutable();

CREATE OR REPLACE FUNCTION ledger_internal.validate_ledger_entry_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ledger_internal, public, pg_temp
AS $$
DECLARE
  v_tx_currency VARCHAR(3);
  v_acc_currency VARCHAR(3);
BEGIN
  SELECT t.currency INTO v_tx_currency
    FROM public.ledger_transactions t
   WHERE t.id = NEW.transaction_id;

  SELECT a.currency INTO v_acc_currency
    FROM public.ledger_accounts a
   WHERE a.id = NEW.account_id;

  IF v_tx_currency IS NULL OR v_acc_currency IS NULL OR v_tx_currency <> v_acc_currency THEN
    RAISE EXCEPTION 'LEDGER_CURRENCY_MISMATCH: moeda da conta (%) diverge da transaccao (%).',
      COALESCE(v_acc_currency, 'NULL'), COALESCE(v_tx_currency, 'NULL')
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ledger_entry_validate_insert ON public.ledger_entries;
CREATE TRIGGER trg_ledger_entry_validate_insert
  BEFORE INSERT ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION ledger_internal.validate_ledger_entry_insert();

-- 5. Calculo canonico de saldo disponivel (D1 Opcao A + retencao 7 dias por encomenda/conta/moeda)
CREATE OR REPLACE FUNCTION ledger_internal.compute_creator_balance_breakdown(
  p_user_id UUID,
  p_currency VARCHAR(3),
  p_now TIMESTAMPTZ DEFAULT NOW()
)
RETURNS TABLE (
  creator_account_id UUID,
  net_creator_minor BIGINT,
  net_legacy_minor BIGINT,
  legacy_positive_isolated_minor BIGINT,
  legacy_debt_deducted_minor BIGINT,
  net_effective_minor BIGINT,
  debt_minor BIGINT,
  held_credits_minor BIGINT,
  available_minor BIGINT
)
LANGUAGE plpgsql
SET search_path = ledger_internal, public, pg_temp
AS $$
DECLARE
  v_creator_acc_id UUID;
  v_legacy_acc_id UUID;
  v_net_creator BIGINT := 0;
  v_net_legacy BIGINT := 0;
  v_legacy_pos BIGINT := 0;
  v_legacy_neg BIGINT := 0;
  v_net_eff BIGINT := 0;
  v_debt BIGINT := 0;
  v_held BIGINT := 0;
  v_available BIGINT := 0;
BEGIN
  SELECT a.id INTO v_creator_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id = p_user_id
     AND a.account_type = 'CREATOR_BALANCE'
     AND a.currency = p_currency
   LIMIT 1;

  SELECT a.id INTO v_legacy_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id = p_user_id
     AND a.account_type = 'SELLER_RECEIVABLE'
     AND a.currency = p_currency
   LIMIT 1;

  IF v_creator_acc_id IS NOT NULL THEN
    SELECT COALESCE(
      SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE -e.amount_minor END),
      0
    )::BIGINT
      INTO v_net_creator
      FROM public.ledger_entries e
     WHERE e.account_id = v_creator_acc_id;

    -- Retencao de 7 dias por (order_id, account_id, currency), descontando estornos na mesma conta
    WITH recent_sales AS (
      SELECT
        t.reference_id AS order_id,
        SUM(e.amount_minor)::BIGINT AS sale_credit_minor
      FROM public.ledger_entries e
      JOIN public.ledger_transactions t ON t.id = e.transaction_id
      WHERE e.account_id = v_creator_acc_id
        AND e.direction = 'CREDIT'
        AND t.transaction_type = 'SALE'
        AND t.currency = p_currency
        AND (
          COALESCE(t.created_at, e.created_at) IS NULL
          OR COALESCE(t.created_at, e.created_at) > (p_now - INTERVAL '7 days')
        )
      GROUP BY t.reference_id
    ),
    order_refunds AS (
      SELECT
        t.reference_id AS order_id,
        SUM(e.amount_minor)::BIGINT AS refund_debit_minor
      FROM public.ledger_entries e
      JOIN public.ledger_transactions t ON t.id = e.transaction_id
      WHERE e.account_id = v_creator_acc_id
        AND e.direction = 'DEBIT'
        AND t.transaction_type = 'REFUND'
        AND t.currency = p_currency
      GROUP BY t.reference_id
    )
    SELECT COALESCE(
      SUM(GREATEST(0::BIGINT, rs.sale_credit_minor - COALESCE(orf.refund_debit_minor, 0::BIGINT))),
      0
    )::BIGINT
      INTO v_held
      FROM recent_sales rs
      LEFT JOIN order_refunds orf ON orf.order_id = rs.order_id;
  END IF;

  IF v_legacy_acc_id IS NOT NULL THEN
    SELECT COALESCE(
      SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE -e.amount_minor END),
      0
    )::BIGINT
      INTO v_net_legacy
      FROM public.ledger_entries e
     WHERE e.account_id = v_legacy_acc_id;
  END IF;

  -- B1 (D1 Opcao A): credito positivo legado fica isolado; passivo negativo legado e deduzido
  v_legacy_pos := GREATEST(0::BIGINT, v_net_legacy);
  v_legacy_neg := GREATEST(0::BIGINT, -v_net_legacy);
  v_net_eff := v_net_creator - v_legacy_neg;
  v_debt := GREATEST(0::BIGINT, -v_net_eff);
  v_available := GREATEST(0::BIGINT, v_net_eff - v_held);

  RETURN QUERY SELECT
    v_creator_acc_id,
    v_net_creator,
    v_net_legacy,
    v_legacy_pos,
    v_legacy_neg,
    v_net_eff,
    v_debt,
    v_held,
    v_available;
END;
$$;

-- 6. Catalogo server-side oficial de planos de patrocinio (Hotplace Ads)
CREATE TABLE IF NOT EXISTS public.sponsorship_plan_catalog (
  plan_type TEXT PRIMARY KEY
    CHECK (plan_type IN ('6_HOURS', '24_HOURS', '3_DAYS', '7_DAYS', '2_WEEKS', '15_DAYS', '30_DAYS', 'PERMANENT')),
  display_name TEXT NOT NULL CHECK (btrim(display_name) <> ''),
  duration_unit TEXT NOT NULL CHECK (duration_unit IN ('HOURS', 'DAYS', 'WEEKS', 'PERMANENT')),
  duration_hours INTEGER NOT NULL CHECK (duration_hours > 0),
  is_permanent BOOLEAN NOT NULL DEFAULT FALSE,
  priority INTEGER NOT NULL CHECK (priority > 0),
  price_minor BIGINT NOT NULL CHECK (price_minor > 0),
  currency VARCHAR(3) NOT NULL DEFAULT 'AOA' CHECK (currency = 'AOA'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.sponsorship_plan_catalog (
  plan_type, display_name, duration_unit, duration_hours, is_permanent, priority, price_minor, currency, is_active
)
VALUES
  ('6_HOURS',   'Flash 6 Horas',                   'HOURS',     6,      FALSE, 10,   75000,   'AOA', TRUE),
  ('24_HOURS',  'Turbo 24 Horas',                  'HOURS',     24,     FALSE, 20,   150000,  'AOA', TRUE),
  ('3_DAYS',    'Impulso 3 Dias',                  'DAYS',      72,     FALSE, 30,   250000,  'AOA', TRUE),
  ('7_DAYS',    '1 Semana de Tração',              'WEEKS',     168,    FALSE, 40,   500000,  'AOA', TRUE),
  ('2_WEEKS',   '2 Semanas Pro',                   'WEEKS',     336,    FALSE, 50,   850000,  'AOA', TRUE),
  ('15_DAYS',   'Escala 15 Dias',                  'DAYS',      360,    FALSE, 55,   900000,  'AOA', TRUE),
  ('30_DAYS',   '4 Semanas / Mês Dominante',       'WEEKS',     720,    FALSE, 70,   1500000, 'AOA', TRUE),
  ('PERMANENT', 'Destaque Permanente (Vitalício)', 'PERMANENT', 876000, TRUE,  100,  9500000, 'AOA', TRUE)
ON CONFLICT (plan_type) DO UPDATE
  SET display_name   = EXCLUDED.display_name,
      duration_unit  = EXCLUDED.duration_unit,
      duration_hours = EXCLUDED.duration_hours,
      is_permanent   = EXCLUDED.is_permanent,
      priority       = EXCLUDED.priority,
      price_minor    = EXCLUDED.price_minor,
      currency       = EXCLUDED.currency,
      is_active      = EXCLUDED.is_active,
      updated_at     = NOW();

ALTER TABLE public.sponsorship_plan_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read sponsorship plan catalog" ON public.sponsorship_plan_catalog;
CREATE POLICY "Authenticated users read sponsorship plan catalog"
  ON public.sponsorship_plan_catalog FOR SELECT
  TO authenticated
  USING (is_active = TRUE);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.sponsorship_plan_catalog FROM PUBLIC, anon, authenticated;

-- 7. Colunas aditivas de idempotencia e rastreabilidade em public.product_sponsorships
ALTER TABLE public.product_sponsorships
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS request_hash TEXT,
  ADD COLUMN IF NOT EXISTS ledger_transaction_id UUID REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_sponsorships_creator_key
  ON public.product_sponsorships (creator_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 8. RPC Atomica de Patrocinio: public.create_sponsorship_atomic(...)
CREATE OR REPLACE FUNCTION public.create_sponsorship_atomic(
  p_creator_id UUID,
  p_product_id UUID,
  p_plan_type TEXT,
  p_idempotency_key TEXT,
  p_request_hash TEXT
)
RETURNS TABLE (
  outcome TEXT,
  sponsorship_id UUID,
  ledger_transaction_id UUID,
  plan_type TEXT,
  plan_name TEXT,
  amount_minor BIGINT,
  currency VARCHAR(3),
  available_before_minor BIGINT,
  available_after_minor BIGINT,
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_permanent BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ledger_internal, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_clean_plan TEXT;
  v_clean_key TEXT;
  v_clean_hash TEXT;
  v_plan public.sponsorship_plan_catalog%ROWTYPE;
  v_product_title TEXT;
  v_product_owner UUID;
  v_existing public.product_sponsorships%ROWTYPE;
  v_bal RECORD;
  v_platform_acc_id UUID;
  v_active_perm_count INTEGER;
  v_own_active public.product_sponsorships%ROWTYPE;
  v_starts_at TIMESTAMPTZ;
  v_expires_at TIMESTAMPTZ;
  v_sponsorship_id UUID;
  v_ledger_tx_id UUID;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  v_clean_plan := upper(btrim(COALESCE(p_plan_type, '')));
  v_clean_key := btrim(COALESCE(p_idempotency_key, ''));
  v_clean_hash := btrim(COALESCE(p_request_hash, ''));

  IF p_creator_id IS NULL
     OR p_product_id IS NULL
     OR v_clean_plan = ''
     OR v_clean_key = ''
     OR lower(v_clean_key) LIKE 'ephemeral:%'
     OR v_clean_hash = '' THEN
    RETURN QUERY SELECT
      'INVALID_REQUEST'::TEXT, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT,
      NULL::BIGINT, NULL::VARCHAR(3), NULL::BIGINT, NULL::BIGINT,
      NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, FALSE;
    RETURN;
  END IF;

  -- Resolver plano exclusivamente do catalogo server-side
  SELECT * INTO v_plan
    FROM public.sponsorship_plan_catalog c
   WHERE c.plan_type = v_clean_plan
     AND c.is_active = TRUE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT
      'INVALID_REQUEST'::TEXT, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT,
      NULL::BIGINT, NULL::VARCHAR(3), NULL::BIGINT, NULL::BIGINT,
      NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, FALSE;
    RETURN;
  END IF;

  -- Verificar produto e ownership
  SELECT p.title, p.creator_id
    INTO v_product_title, v_product_owner
    FROM public.products p
   WHERE p.id = p_product_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT
      'PRODUCT_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, v_plan.plan_type, v_plan.display_name,
      v_plan.price_minor, v_plan.currency, NULL::BIGINT, NULL::BIGINT,
      NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, v_plan.is_permanent;
    RETURN;
  END IF;

  IF v_product_owner <> p_creator_id THEN
    RETURN QUERY SELECT
      'FORBIDDEN_NOT_OWNER'::TEXT, NULL::UUID, NULL::UUID, v_plan.plan_type, v_plan.display_name,
      v_plan.price_minor, v_plan.currency, NULL::BIGINT, NULL::BIGINT,
      NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, v_plan.is_permanent;
    RETURN;
  END IF;

  -- NIVEL 1: Advisory lock global para tecto de 5 vagas PERMANENT
  IF v_plan.is_permanent THEN
    PERFORM pg_advisory_xact_lock(1000, hashtext('sponsorship_permanent_cap'));
  END IF;

  -- NIVEL 5: Lock deterministico nas contas do criador (CREATOR_BALANCE + SELLER_RECEIVABLE) ORDER BY id ASC
  PERFORM a.id
    FROM public.ledger_accounts a
   WHERE a.owner_id = p_creator_id
     AND a.currency = v_plan.currency
     AND a.account_type IN ('CREATOR_BALANCE', 'SELLER_RECEIVABLE')
   ORDER BY a.id ASC
   FOR UPDATE;

  -- Idempotencia sob lock exclusivo
  SELECT * INTO v_existing
    FROM public.product_sponsorships ps
   WHERE ps.creator_id = p_creator_id
     AND ps.idempotency_key = v_clean_key
   LIMIT 1;

  IF FOUND THEN
    IF v_existing.request_hash = v_clean_hash THEN
      RETURN QUERY SELECT
        'ALREADY_CREATED'::TEXT,
        v_existing.id,
        v_existing.ledger_transaction_id,
        v_existing.plan_type::TEXT,
        v_plan.display_name,
        v_existing.amount_minor,
        v_existing.currency,
        NULL::BIGINT,
        NULL::BIGINT,
        v_existing.starts_at,
        v_existing.expires_at,
        (v_existing.plan_type = 'PERMANENT');
      RETURN;
    ELSE
      RETURN QUERY SELECT
        'IDEMPOTENCY_CONFLICT'::TEXT,
        v_existing.id,
        v_existing.ledger_transaction_id,
        v_existing.plan_type::TEXT,
        v_plan.display_name,
        v_existing.amount_minor,
        v_existing.currency,
        NULL::BIGINT,
        NULL::BIGINT,
        v_existing.starts_at,
        v_existing.expires_at,
        (v_existing.plan_type = 'PERMANENT');
      RETURN;
    END IF;
  END IF;

  -- Calcular saldo canonico sob lock (D1 Opcao A)
  SELECT * INTO v_bal
    FROM ledger_internal.compute_creator_balance_breakdown(p_creator_id, v_plan.currency, v_now);

  IF v_bal.creator_account_id IS NULL THEN
    RETURN QUERY SELECT
      'CREATOR_ACCOUNT_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, v_plan.plan_type, v_plan.display_name,
      v_plan.price_minor, v_plan.currency, 0::BIGINT, 0::BIGINT,
      NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, v_plan.is_permanent;
    RETURN;
  END IF;

  -- Verificar patrocinio activo do proprio produto + tecto de 5 vagas PERMANENT sob lock
  SELECT * INTO v_own_active
    FROM public.product_sponsorships ps
   WHERE ps.product_id = p_product_id
     AND ps.status = 'ACTIVE'
     AND ps.expires_at > v_now
   ORDER BY ps.expires_at DESC
   LIMIT 1;

  IF v_plan.is_permanent AND (v_own_active.id IS NULL OR v_own_active.plan_type <> 'PERMANENT') THEN
    SELECT COUNT(DISTINCT ps.product_id)::INTEGER
      INTO v_active_perm_count
      FROM public.product_sponsorships ps
     WHERE ps.status = 'ACTIVE'
       AND ps.expires_at > v_now
       AND (ps.plan_type = 'PERMANENT' OR EXTRACT(YEAR FROM ps.expires_at AT TIME ZONE 'UTC') >= 2090);

    IF v_active_perm_count >= 5 THEN
      RETURN QUERY SELECT
        'PERMANENT_SLOTS_EXHAUSTED'::TEXT, NULL::UUID, NULL::UUID, v_plan.plan_type, v_plan.display_name,
        v_plan.price_minor, v_plan.currency, v_bal.available_minor, v_bal.available_minor,
        NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, TRUE;
      RETURN;
    END IF;
  END IF;

  -- Validar saldo disponivel
  IF v_bal.available_minor < v_plan.price_minor THEN
    RETURN QUERY SELECT
      'INSUFFICIENT_BALANCE'::TEXT, NULL::UUID, NULL::UUID, v_plan.plan_type, v_plan.display_name,
      v_plan.price_minor, v_plan.currency, v_bal.available_minor, v_bal.available_minor,
      NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, v_plan.is_permanent;
    RETURN;
  END IF;

  -- Conta PLATFORM_REVENUE pre-semeada (apenas SELECT, sem INSERT em runtime)
  SELECT a.id INTO v_platform_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL
     AND a.account_type = 'PLATFORM_REVENUE'
     AND a.currency = v_plan.currency
   LIMIT 1;

  IF v_platform_acc_id IS NULL THEN
    RAISE EXCEPTION 'PLATFORM_ACCOUNT_NOT_INITIALIZED: PLATFORM_REVENUE (%) ausente.', v_plan.currency;
  END IF;

  -- Calcular periodo de vigencia
  IF v_plan.is_permanent THEN
    v_starts_at := v_now;
    v_expires_at := '2099-12-31T23:59:59.000Z'::TIMESTAMPTZ;
  ELSE
    IF v_own_active.id IS NOT NULL AND v_own_active.plan_type <> 'PERMANENT' THEN
      v_starts_at := v_own_active.expires_at;
    ELSE
      v_starts_at := v_now;
    END IF;
    v_expires_at := v_starts_at + make_interval(hours => v_plan.duration_hours);
  END IF;

  v_sponsorship_id := gen_random_uuid();

  -- Lancamento contabilistico equilibrado (DEBIT = CREDIT) na mesma transaccao
  INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
  VALUES (
    v_sponsorship_id,
    'SPONSORSHIP_FEE',
    'HOT-M Ads: Impulsionamento ' || v_plan.display_name || ' para ' || v_product_title,
    v_plan.currency
  )
  RETURNING id INTO v_ledger_tx_id;

  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
  VALUES
    (v_ledger_tx_id, v_bal.creator_account_id, 'DEBIT',  v_plan.price_minor),
    (v_ledger_tx_id, v_platform_acc_id,        'CREDIT', v_plan.price_minor);

  INSERT INTO public.product_sponsorships (
    id, product_id, creator_id, plan_type, amount_minor, currency,
    status, starts_at, expires_at, payment_source,
    idempotency_key, request_hash, ledger_transaction_id
  )
  VALUES (
    v_sponsorship_id, p_product_id, p_creator_id, v_plan.plan_type, v_plan.price_minor, v_plan.currency,
    'ACTIVE', v_starts_at, v_expires_at, 'LEDGER_BALANCE',
    v_clean_key, v_clean_hash, v_ledger_tx_id
  );

  RETURN QUERY SELECT
    'CREATED'::TEXT,
    v_sponsorship_id,
    v_ledger_tx_id,
    v_plan.plan_type,
    v_plan.display_name,
    v_plan.price_minor,
    v_plan.currency,
    v_bal.available_minor,
    (v_bal.available_minor - v_plan.price_minor)::BIGINT,
    v_starts_at,
    v_expires_at,
    v_plan.is_permanent;
END;
$$;

REVOKE ALL ON FUNCTION public.create_sponsorship_atomic(UUID, UUID, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_sponsorship_atomic(UUID, UUID, TEXT, TEXT, TEXT)
  TO service_role;

-- 9. Alinhar public.activate_ai_plan_atomic(...) ao mesmo protocolo de lock e calculo canonico
CREATE OR REPLACE FUNCTION public.activate_ai_plan_atomic(
  p_user_id UUID,
  p_plan_id TEXT,
  p_idempotency_key TEXT,
  p_request_hash TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  outcome TEXT,
  activation_id UUID,
  ledger_transaction_id UUID,
  credit_transaction_id UUID,
  amount_minor BIGINT,
  currency VARCHAR(3),
  credits_granted INTEGER,
  available_before_minor BIGINT,
  available_after_minor BIGINT,
  balance_credits INTEGER,
  plan_tier TEXT,
  monthly_allowance INTEGER,
  total_consumed INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_clean_plan_id TEXT;
  v_clean_key TEXT;
  v_clean_hash TEXT;
  v_plan public.ai_billing_plan_catalog%ROWTYPE;
  v_bal RECORD;
  v_platform_acc_id UUID;
  v_balance INTEGER;
  v_plan_tier TEXT;
  v_monthly_allowance INTEGER;
  v_total_consumed INTEGER;
  v_existing public.ai_billing_activations%ROWTYPE;
  v_next_balance INTEGER;
  v_next_plan TEXT;
  v_next_allowance INTEGER;
  v_activation_id UUID;
  v_ledger_tx_id UUID;
  v_credit_tx_id UUID;
  v_credit_grant_key TEXT;
BEGIN
  v_clean_plan_id := upper(btrim(COALESCE(p_plan_id, '')));
  v_clean_key := btrim(COALESCE(p_idempotency_key, ''));
  v_clean_hash := btrim(COALESCE(p_request_hash, ''));

  IF p_user_id IS NULL
     OR v_clean_plan_id = ''
     OR v_clean_key = ''
     OR lower(v_clean_key) LIKE 'ephemeral:%'
     OR v_clean_hash = '' THEN
    RETURN QUERY SELECT
      'INVALID_REQUEST'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      NULL::BIGINT, NULL::VARCHAR(3), NULL::INTEGER,
      NULL::BIGINT, NULL::BIGINT,
      NULL::INTEGER, NULL::TEXT, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT * INTO v_plan
    FROM public.ai_billing_plan_catalog c
   WHERE c.plan_id = v_clean_plan_id
     AND c.is_active = TRUE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT
      'INVALID_REQUEST'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      NULL::BIGINT, NULL::VARCHAR(3), NULL::INTEGER,
      NULL::BIGINT, NULL::BIGINT,
      NULL::INTEGER, NULL::TEXT, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  -- NIVEL 5: Lock deterministico partilhado com create_sponsorship_atomic (ORDER BY id ASC)
  PERFORM a.id
    FROM public.ledger_accounts a
   WHERE a.owner_id = p_user_id
     AND a.currency = 'AOA'
     AND a.account_type IN ('CREATOR_BALANCE', 'SELLER_RECEIVABLE')
   ORDER BY a.id ASC
   FOR UPDATE;

  SELECT * INTO v_bal
    FROM ledger_internal.compute_creator_balance_breakdown(p_user_id, 'AOA', NOW());

  IF v_bal.creator_account_id IS NULL THEN
    RETURN QUERY SELECT
      'CREATOR_ACCOUNT_NOT_FOUND'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      v_plan.price_minor, v_plan.currency, 0::INTEGER,
      0::BIGINT, 0::BIGINT,
      NULL::INTEGER, NULL::TEXT, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  -- NIVEL 7: Garantir e bloquear carteira AI (ja serializado pelo Nivel 5)
  INSERT INTO public.ai_credit_wallets (
    user_id, plan_tier, balance_credits, monthly_allowance, total_consumed
  )
  VALUES (p_user_id, 'STARTER', 30, 30, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT w.balance_credits, w.plan_tier, w.monthly_allowance, w.total_consumed
    INTO v_balance, v_plan_tier, v_monthly_allowance, v_total_consumed
    FROM public.ai_credit_wallets w
   WHERE w.user_id = p_user_id
   FOR UPDATE;

  -- Idempotencia sob locks exclusivos
  SELECT * INTO v_existing
    FROM public.ai_billing_activations act
   WHERE act.user_id = p_user_id
     AND act.idempotency_key = v_clean_key
   LIMIT 1;

  IF FOUND THEN
    IF v_existing.request_hash = v_clean_hash THEN
      RETURN QUERY SELECT
        'ALREADY_ACTIVATED'::TEXT,
        v_existing.id, v_existing.ledger_transaction_id, v_existing.credit_transaction_id,
        v_existing.amount_minor, v_existing.currency, v_existing.credits_granted,
        NULL::BIGINT, NULL::BIGINT,
        v_balance, v_plan_tier, v_monthly_allowance, v_total_consumed;
      RETURN;
    ELSE
      RETURN QUERY SELECT
        'IDEMPOTENCY_CONFLICT'::TEXT,
        v_existing.id, v_existing.ledger_transaction_id, v_existing.credit_transaction_id,
        v_existing.amount_minor, v_existing.currency, 0::INTEGER,
        NULL::BIGINT, NULL::BIGINT,
        v_balance, v_plan_tier, v_monthly_allowance, v_total_consumed;
      RETURN;
    END IF;
  END IF;

  -- Politica AGENCY -> PRO bloqueada
  IF v_plan.plan_kind = 'SUBSCRIPTION'
     AND v_plan_tier = 'AGENCY'
     AND v_plan.target_plan_tier = 'PRO' THEN
    RETURN QUERY SELECT
      'PLAN_DOWNGRADE_NOT_ALLOWED'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      v_plan.price_minor, v_plan.currency, 0::INTEGER,
      NULL::BIGINT, NULL::BIGINT,
      v_balance, v_plan_tier, v_monthly_allowance, v_total_consumed;
    RETURN;
  END IF;

  -- Validar saldo disponivel canonico (ja calculado sob lock Nivel 5)
  IF v_bal.available_minor < v_plan.price_minor THEN
    RETURN QUERY SELECT
      'INSUFFICIENT_BALANCE'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      v_plan.price_minor, v_plan.currency, 0::INTEGER,
      v_bal.available_minor, v_bal.available_minor,
      v_balance, v_plan_tier, v_monthly_allowance, v_total_consumed;
    RETURN;
  END IF;

  -- Conta PLATFORM_REVENUE pre-semeada (apenas SELECT, sem INSERT em runtime)
  SELECT a.id INTO v_platform_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL
     AND a.account_type = 'PLATFORM_REVENUE'
     AND a.currency = 'AOA'
   LIMIT 1;

  IF v_platform_acc_id IS NULL THEN
    RAISE EXCEPTION 'PLATFORM_ACCOUNT_NOT_INITIALIZED: PLATFORM_REVENUE (AOA) ausente.';
  END IF;

  v_next_balance := v_balance + v_plan.credits_amount;
  IF v_plan.plan_kind = 'TOPUP' THEN
    v_next_plan := v_plan_tier;
    v_next_allowance := v_monthly_allowance;
  ELSE
    v_next_plan := v_plan.target_plan_tier;
    v_next_allowance := v_plan.target_monthly_allowance;
  END IF;

  v_activation_id := gen_random_uuid();

  INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
  VALUES (
    v_activation_id,
    'PLATFORM_SUBSCRIPTION',
    'HOT-M Billing: ' || v_plan.display_name || ' (+' || v_plan.credits_amount || ' créditos IA)',
    v_plan.currency
  )
  RETURNING id INTO v_ledger_tx_id;

  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
  VALUES
    (v_ledger_tx_id, v_bal.creator_account_id, 'DEBIT',  v_plan.price_minor),
    (v_ledger_tx_id, v_platform_acc_id,        'CREDIT', v_plan.price_minor);

  v_credit_grant_key := 'billing_activation:' || p_user_id::TEXT || ':' || v_clean_key;

  INSERT INTO public.ai_credit_transactions (user_id, delta_credits, operation, idempotency_key, metadata)
  VALUES (
    p_user_id,
    v_plan.credits_amount,
    CASE WHEN v_plan.plan_kind = 'SUBSCRIPTION' THEN 'GRANT_BILLING_SUBSCRIPTION' ELSE 'GRANT_BILLING_TOPUP' END,
    v_credit_grant_key,
    COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object(
      'activationId', v_activation_id,
      'ledgerTransactionId', v_ledger_tx_id,
      'planId', v_plan.plan_id,
      'planKind', v_plan.plan_kind,
      'amountMinor', v_plan.price_minor,
      'currency', v_plan.currency,
      'creditsGranted', v_plan.credits_amount,
      'planTier', v_next_plan,
      'grantedBy', 'system:billing-activate',
      'sourceReference', 'ledger_tx:' || v_ledger_tx_id::TEXT,
      'requestHash', v_clean_hash,
      'idempotencyKey', v_clean_key
    )
  )
  RETURNING id INTO v_credit_tx_id;

  UPDATE public.ai_credit_wallets
     SET plan_tier = v_next_plan,
         balance_credits = v_next_balance,
         monthly_allowance = v_next_allowance,
         updated_at = NOW()
   WHERE user_id = p_user_id;

  INSERT INTO public.ai_billing_activations (
    id, user_id, idempotency_key, request_hash, plan_id, plan_kind,
    amount_minor, currency, credits_granted, plan_tier_applied,
    ledger_transaction_id, credit_transaction_id,
    balance_credits_after, monthly_allowance_after
  )
  VALUES (
    v_activation_id, p_user_id, v_clean_key, v_clean_hash, v_plan.plan_id, v_plan.plan_kind,
    v_plan.price_minor, v_plan.currency, v_plan.credits_amount, v_next_plan,
    v_ledger_tx_id, v_credit_tx_id, v_next_balance, v_next_allowance
  );

  RETURN QUERY SELECT
    'ACTIVATED'::TEXT,
    v_activation_id, v_ledger_tx_id, v_credit_tx_id,
    v_plan.price_minor, v_plan.currency, v_plan.credits_amount,
    v_bal.available_minor, (v_bal.available_minor - v_plan.price_minor)::BIGINT,
    v_next_balance, v_next_plan, v_next_allowance, v_total_consumed;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_ai_plan_atomic(UUID, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_ai_plan_atomic(UUID, TEXT, TEXT, TEXT, JSONB)
  TO service_role;

COMMIT;
