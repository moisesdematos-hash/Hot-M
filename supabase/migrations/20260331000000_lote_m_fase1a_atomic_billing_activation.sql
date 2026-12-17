-- ==============================================================================
-- HOT-M — FASE 1A: ACTIVACAO ATOMICA DE PLANOS AI (LEDGER + CREDITOS AI)
--
-- Objectivo:
--   1. Criar catalogo comercial server-side `public.ai_billing_plan_catalog`.
--   2. Criar tabela persistente de activacoes `public.ai_billing_activations`
--      com idempotencia ponta-a-ponta `UNIQUE (user_id, idempotency_key)`.
--   3. Criar RPC atomica `public.activate_ai_plan_atomic(...)` que executa
--      validacao comercial server-side, lock transaccional em CREATOR_BALANCE
--      (AOA) + ai_credit_wallets, regra de holding de 7 dias para SALE,
--      lancamento contabilistico de dupla entrada (DEBIT/CREDIT), concessao
--      de creditos AI e registo da activacao numa unica transaccao PostgreSQL.
--
-- Dependencias verificadas:
--   - 20260301000000_canonical_schema.sql (user_profiles, ledger_accounts,
--     ledger_transactions, ledger_entries)
--   - 20260322000000_ai_studio_credits.sql (ai_credit_wallets, ai_credit_transactions)
--   - 20260329000000_lote_m1_atomic_ai_credits.sql (imutabilidade de ai_credit_transactions)
--   - 20260330000000_lote_m2d_atomic_ai_credit_grants.sql (intocada)
--
-- REGRAS:
--   - 100% aditiva e idempotente (aplicavel multiplas vezes sem erro).
--   - Conta financiadora exclusiva: CREATOR_BALANCE em AOA (sem fallback).
--   - Politica AGENCY -> PRO: rejeitada com PLAN_DOWNGRADE_NOT_ALLOWED.
--   - Privilegios minimos: execucao da RPC restrita exclusivamente a service_role.
-- ==============================================================================

BEGIN;

-- 1. Pre-validacoes estruturais obrigatorias
DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.user_profiles nao existe.';
  END IF;
  IF to_regclass('public.ledger_accounts') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ledger_accounts nao existe.';
  END IF;
  IF to_regclass('public.ledger_transactions') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ledger_transactions nao existe.';
  END IF;
  IF to_regclass('public.ledger_entries') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ledger_entries nao existe.';
  END IF;
  IF to_regclass('public.ai_credit_wallets') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ai_credit_wallets nao existe.';
  END IF;
  IF to_regclass('public.ai_credit_transactions') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ai_credit_transactions nao existe.';
  END IF;
END $$;

-- 2. Catalogo comercial server-side oficial de planos/recargas AI
CREATE TABLE IF NOT EXISTS public.ai_billing_plan_catalog (
  plan_id TEXT PRIMARY KEY
    CHECK (plan_id IN ('PRO', 'STUDIO', 'TOPUP_50', 'TOPUP_200')),
  plan_kind TEXT NOT NULL
    CHECK (plan_kind IN ('SUBSCRIPTION', 'TOPUP')),
  display_name TEXT NOT NULL
    CHECK (btrim(display_name) <> ''),
  currency VARCHAR(3) NOT NULL DEFAULT 'AOA'
    CHECK (currency = 'AOA'),
  price_minor BIGINT NOT NULL
    CHECK (price_minor > 0),
  credits_amount INTEGER NOT NULL
    CHECK (credits_amount > 0),
  target_plan_tier TEXT
    CHECK (target_plan_tier IS NULL OR target_plan_tier IN ('STARTER', 'PRO', 'AGENCY')),
  target_monthly_allowance INTEGER
    CHECK (target_monthly_allowance IS NULL OR target_monthly_allowance > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_ai_billing_plan_catalog_tier_by_kind CHECK (
    (plan_kind = 'SUBSCRIPTION' AND target_plan_tier IS NOT NULL AND target_monthly_allowance IS NOT NULL)
    OR
    (plan_kind = 'TOPUP' AND target_plan_tier IS NULL AND target_monthly_allowance IS NULL)
  )
);

-- Seed idempotente com os valores comerciais oficialmente aprovados pelo proprietario
INSERT INTO public.ai_billing_plan_catalog (
  plan_id,
  plan_kind,
  display_name,
  currency,
  price_minor,
  credits_amount,
  target_plan_tier,
  target_monthly_allowance,
  is_active
)
VALUES
  ('PRO',       'SUBSCRIPTION', 'HOT-M PRO',                         'AOA',  990000,  300, 'PRO',    300,  TRUE),
  ('STUDIO',    'SUBSCRIPTION', 'HOT-M Studio & Agência',            'AOA', 2490000, 1200, 'AGENCY', 1200, TRUE),
  ('TOPUP_50',  'TOPUP',        'Recarga Rápida (+50 Créditos)',     'AOA',  250000,   50, NULL,     NULL, TRUE),
  ('TOPUP_200', 'TOPUP',        'Pacote Escala (+200 Créditos)',     'AOA',  800000,  200, NULL,     NULL, TRUE)
ON CONFLICT (plan_id) DO UPDATE
  SET plan_kind                = EXCLUDED.plan_kind,
      display_name             = EXCLUDED.display_name,
      currency                 = EXCLUDED.currency,
      price_minor              = EXCLUDED.price_minor,
      credits_amount           = EXCLUDED.credits_amount,
      target_plan_tier         = EXCLUDED.target_plan_tier,
      target_monthly_allowance = EXCLUDED.target_monthly_allowance,
      is_active                = EXCLUDED.is_active,
      updated_at               = NOW();

ALTER TABLE public.ai_billing_plan_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read ai billing plan catalog" ON public.ai_billing_plan_catalog;
CREATE POLICY "Authenticated users read ai billing plan catalog"
  ON public.ai_billing_plan_catalog FOR SELECT
  TO authenticated
  USING (is_active = TRUE);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.ai_billing_plan_catalog FROM PUBLIC, anon, authenticated;

-- 3. Tabela persistente de registo de activacoes de planos AI (idempotencia ponta-a-ponta)
CREATE TABLE IF NOT EXISTS public.ai_billing_activations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL CHECK (btrim(idempotency_key) <> ''),
  request_hash TEXT NOT NULL CHECK (btrim(request_hash) <> ''),
  plan_id TEXT NOT NULL REFERENCES public.ai_billing_plan_catalog(plan_id) ON DELETE RESTRICT,
  plan_kind TEXT NOT NULL CHECK (plan_kind IN ('SUBSCRIPTION', 'TOPUP')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency VARCHAR(3) NOT NULL CHECK (currency = 'AOA'),
  credits_granted INTEGER NOT NULL CHECK (credits_granted > 0),
  plan_tier_applied TEXT NOT NULL CHECK (plan_tier_applied IN ('STARTER', 'PRO', 'AGENCY')),
  ledger_transaction_id UUID NOT NULL REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  credit_transaction_id UUID NOT NULL REFERENCES public.ai_credit_transactions(id) ON DELETE RESTRICT,
  balance_credits_after INTEGER NOT NULL CHECK (balance_credits_after >= 0),
  monthly_allowance_after INTEGER NOT NULL CHECK (monthly_allowance_after > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_billing_activations_user_key UNIQUE (user_id, idempotency_key),
  CONSTRAINT uq_ai_billing_activations_ledger_tx UNIQUE (ledger_transaction_id),
  CONSTRAINT uq_ai_billing_activations_credit_tx UNIQUE (credit_transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_billing_activations_user_created
  ON public.ai_billing_activations (user_id, created_at DESC);

ALTER TABLE public.ai_billing_activations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own ai billing activations" ON public.ai_billing_activations;
CREATE POLICY "Users read own ai billing activations"
  ON public.ai_billing_activations FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.ai_billing_activations FROM PUBLIC, anon, authenticated;

-- 4. RPC Atomica de Activacao de Planos AI (Ledger CREATOR_BALANCE AOA + Carteira AI)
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
  v_creator_acc_id UUID;
  v_platform_acc_id UUID;
  v_balance INTEGER;
  v_plan_tier TEXT;
  v_monthly_allowance INTEGER;
  v_total_consumed INTEGER;
  v_existing public.ai_billing_activations%ROWTYPE;
  v_total_credits BIGINT;
  v_total_debits BIGINT;
  v_pending_credits BIGINT;
  v_net_balance BIGINT;
  v_available_before BIGINT;
  v_available_after BIGINT;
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

  -- 4.1 Validacao estrita de parametros de entrada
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

  -- 4.2 Resolver plano EXCLUSIVAMENTE a partir do catalogo comercial server-side
  SELECT *
    INTO v_plan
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

  -- 4.3 Bloquear inequivocamente a conta CREATOR_BALANCE em AOA (sem fallback SELLER_RECEIVABLE)
  SELECT a.id
    INTO v_creator_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id = p_user_id
     AND a.account_type = 'CREATOR_BALANCE'
     AND a.currency = 'AOA'
   FOR UPDATE;

  IF v_creator_acc_id IS NULL THEN
    RETURN QUERY SELECT
      'CREATOR_ACCOUNT_NOT_FOUND'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      v_plan.price_minor, v_plan.currency, 0::INTEGER,
      0::BIGINT, 0::BIGINT,
      NULL::INTEGER, NULL::TEXT, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  -- 4.4 Garantir e bloquear carteira AI (ordem deterministica: ledger_accounts -> ai_credit_wallets)
  INSERT INTO public.ai_credit_wallets (
    user_id,
    plan_tier,
    balance_credits,
    monthly_allowance,
    total_consumed
  )
  VALUES (p_user_id, 'STARTER', 30, 30, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT
    w.balance_credits,
    w.plan_tier,
    w.monthly_allowance,
    w.total_consumed
  INTO
    v_balance,
    v_plan_tier,
    v_monthly_allowance,
    v_total_consumed
  FROM public.ai_credit_wallets w
  WHERE w.user_id = p_user_id
  FOR UPDATE;

  -- 4.5 Verificacao de idempotencia ponta-a-ponta dentro dos locks exclusivos
  SELECT *
    INTO v_existing
    FROM public.ai_billing_activations act
   WHERE act.user_id = p_user_id
     AND act.idempotency_key = v_clean_key
   LIMIT 1;

  IF FOUND THEN
    IF v_existing.request_hash = v_clean_hash THEN
      RETURN QUERY SELECT
        'ALREADY_ACTIVATED'::TEXT,
        v_existing.id,
        v_existing.ledger_transaction_id,
        v_existing.credit_transaction_id,
        v_existing.amount_minor,
        v_existing.currency,
        v_existing.credits_granted,
        NULL::BIGINT,
        NULL::BIGINT,
        v_balance,
        v_plan_tier,
        v_monthly_allowance,
        v_total_consumed;
      RETURN;
    ELSE
      RETURN QUERY SELECT
        'IDEMPOTENCY_CONFLICT'::TEXT,
        v_existing.id,
        v_existing.ledger_transaction_id,
        v_existing.credit_transaction_id,
        v_existing.amount_minor,
        v_existing.currency,
        0::INTEGER,
        NULL::BIGINT,
        NULL::BIGINT,
        v_balance,
        v_plan_tier,
        v_monthly_allowance,
        v_total_consumed;
      RETURN;
    END IF;
  END IF;

  -- 4.6 Politica comercial aprovada: AGENCY -> PRO rejeitado sem debito nem alteracao
  IF v_plan.plan_kind = 'SUBSCRIPTION'
     AND v_plan_tier = 'AGENCY'
     AND v_plan.target_plan_tier = 'PRO' THEN
    RETURN QUERY SELECT
      'PLAN_DOWNGRADE_NOT_ALLOWED'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      v_plan.price_minor, v_plan.currency, 0::INTEGER,
      NULL::BIGINT, NULL::BIGINT,
      v_balance,
      v_plan_tier,
      v_monthly_allowance,
      v_total_consumed;
    RETURN;
  END IF;

  -- 4.7 Calcular saldo disponivel EXCLUSIVAMENTE em CREATOR_BALANCE (AOA) com holding de 7 dias para SALE
  SELECT
    COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN e.direction = 'DEBIT'  THEN e.amount_minor ELSE 0 END), 0),
    COALESCE(SUM(
      CASE
        WHEN e.direction = 'CREDIT'
         AND t.transaction_type = 'SALE'
         AND COALESCE(t.created_at, e.created_at) > NOW() - INTERVAL '7 days'
        THEN e.amount_minor
        ELSE 0
      END
    ), 0)
  INTO
    v_total_credits,
    v_total_debits,
    v_pending_credits
  FROM public.ledger_entries e
  JOIN public.ledger_transactions t ON t.id = e.transaction_id
  WHERE e.account_id = v_creator_acc_id;

  v_net_balance := GREATEST(0::BIGINT, v_total_credits - v_total_debits);
  v_available_before := GREATEST(0::BIGINT, v_net_balance - v_pending_credits);

  IF v_available_before < v_plan.price_minor THEN
    RETURN QUERY SELECT
      'INSUFFICIENT_BALANCE'::TEXT,
      NULL::UUID, NULL::UUID, NULL::UUID,
      v_plan.price_minor, v_plan.currency, 0::INTEGER,
      v_available_before,
      v_available_before,
      v_balance,
      v_plan_tier,
      v_monthly_allowance,
      v_total_consumed;
    RETURN;
  END IF;

  -- 4.8 Garantir conta PLATFORM_REVENUE em AOA (respeitando uq_platform_ledger_account_type_currency)
  INSERT INTO public.ledger_accounts (owner_id, account_type, currency)
  VALUES (NULL, 'PLATFORM_REVENUE', 'AOA')
  ON CONFLICT (account_type, currency) WHERE owner_id IS NULL DO NOTHING;

  SELECT a.id
    INTO v_platform_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL
     AND a.account_type = 'PLATFORM_REVENUE'
     AND a.currency = 'AOA'
   LIMIT 1;

  IF v_platform_acc_id IS NULL THEN
    RAISE EXCEPTION 'PLATFORM_REVENUE_ACCOUNT_UNAVAILABLE: conta PLATFORM_REVENUE (AOA) nao disponivel.';
  END IF;

  -- 4.9 Calcular novo estado da carteira AI (TOPUP preserva tier e monthly_allowance)
  v_next_balance := v_balance + v_plan.credits_amount;
  IF v_plan.plan_kind = 'TOPUP' THEN
    v_next_plan := v_plan_tier;
    v_next_allowance := v_monthly_allowance;
  ELSE
    v_next_plan := v_plan.target_plan_tier;
    v_next_allowance := v_plan.target_monthly_allowance;
  END IF;

  -- 4.10 Gerar UUID da activacao (usado como reference_id UUID valido em ledger_transactions)
  v_activation_id := gen_random_uuid();

  -- 4.11 Registar transaccao e lancamentos de dupla entrada equilibrada (DEBIT = CREDIT)
  INSERT INTO public.ledger_transactions (
    reference_id,
    transaction_type,
    description,
    currency
  )
  VALUES (
    v_activation_id,
    'PLATFORM_SUBSCRIPTION',
    'HOT-M Billing: ' || v_plan.display_name || ' (+' || v_plan.credits_amount || ' créditos IA)',
    v_plan.currency
  )
  RETURNING id INTO v_ledger_tx_id;

  INSERT INTO public.ledger_entries (
    transaction_id,
    account_id,
    direction,
    amount_minor
  )
  VALUES
    (v_ledger_tx_id, v_creator_acc_id,  'DEBIT',  v_plan.price_minor),
    (v_ledger_tx_id, v_platform_acc_id, 'CREDIT', v_plan.price_minor);

  -- 4.12 Registar movimento imutavel em ai_credit_transactions e actualizar carteira AI
  v_credit_grant_key := 'billing_activation:' || p_user_id::TEXT || ':' || v_clean_key;

  INSERT INTO public.ai_credit_transactions (
    user_id,
    delta_credits,
    operation,
    idempotency_key,
    metadata
  )
  VALUES (
    p_user_id,
    v_plan.credits_amount,
    CASE
      WHEN v_plan.plan_kind = 'SUBSCRIPTION' THEN 'GRANT_BILLING_SUBSCRIPTION'
      ELSE 'GRANT_BILLING_TOPUP'
    END,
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

  -- 4.13 Persistir registo definitivo de activacao (autoridade final UNIQUE (user_id, idempotency_key))
  INSERT INTO public.ai_billing_activations (
    id,
    user_id,
    idempotency_key,
    request_hash,
    plan_id,
    plan_kind,
    amount_minor,
    currency,
    credits_granted,
    plan_tier_applied,
    ledger_transaction_id,
    credit_transaction_id,
    balance_credits_after,
    monthly_allowance_after
  )
  VALUES (
    v_activation_id,
    p_user_id,
    v_clean_key,
    v_clean_hash,
    v_plan.plan_id,
    v_plan.plan_kind,
    v_plan.price_minor,
    v_plan.currency,
    v_plan.credits_amount,
    v_next_plan,
    v_ledger_tx_id,
    v_credit_tx_id,
    v_next_balance,
    v_next_allowance
  );

  v_available_after := v_available_before - v_plan.price_minor;

  RETURN QUERY SELECT
    'ACTIVATED'::TEXT,
    v_activation_id,
    v_ledger_tx_id,
    v_credit_tx_id,
    v_plan.price_minor,
    v_plan.currency,
    v_plan.credits_amount,
    v_available_before,
    v_available_after,
    v_next_balance,
    v_next_plan,
    v_next_allowance,
    v_total_consumed;
END;
$$;

-- 5. Privilegios minimos: execucao exclusiva de service_role
REVOKE ALL ON FUNCTION public.activate_ai_plan_atomic(
  UUID, TEXT, TEXT, TEXT, JSONB
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.activate_ai_plan_atomic(
  UUID, TEXT, TEXT, TEXT, JSONB
) TO service_role;

COMMIT;
