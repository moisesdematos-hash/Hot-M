-- ==============================================================================
-- HOT-M — ATOMIC LEDGER GATEWAY (BLOCO 2 / P1 — CONVERGENCIA TOTAL + ANTI-BYPASS)
--
-- Objectivo:
--   1. Pre-semear contas master nas 4 moedas (AOA, USD, EUR, BRL).
--   2. Adicionar `created_xid8 XID8` em `public.ledger_transactions`,
--      selagem `LEDGER_TX_SEALED` e `CONSTRAINT TRIGGER DEFERRABLE` de equilibrio.
--   3. Criar colunas aditivas em `public.withdrawals` e `public.refunds`, e
--      indice unico parcial `uq_ledger_tx_single_sale_per_order` com precheck.
--   4. Criar as 5 RPCs atomicas:
--      - `public.request_withdrawal_atomic`
--      - `public.reject_withdrawal_atomic` (estorno integral 100% — D2 aprovada)
--      - `public.finalize_paid_withdrawal_atomic`
--      - `public.record_sale_distribution_atomic`
--      - `public.approve_refund_atomic` (espelho historico 1:1 da SALE — D4 aprovada)
--   5. Criar `public.reconcile_legacy_ledger_accounts_atomic()` para zerar
--      SELLER_RECEIVABLE -> CREATOR_BALANCE e CLEARING_PAYMENT -> PAYMENT_CLEARING.
--   6. Activar modo estrito anti-bypass:
--      `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ledger_transactions, ledger_entries FROM service_role`.
-- ==============================================================================

BEGIN;

-- 1. Pre-semeadura de contas master nas 4 moedas suportadas (zero INSERT em runtime)
INSERT INTO public.ledger_accounts (owner_id, account_type, currency)
SELECT NULL::UUID, v.account_type, v.currency
FROM (
  VALUES
    ('PLATFORM_REVENUE',  'AOA'),
    ('PAYMENT_CLEARING',  'AOA'),
    ('WITHDRAWAL_ESCROW', 'AOA'),
    ('CASH_SETTLEMENT',   'AOA'),
    ('PLATFORM_REVENUE',  'USD'),
    ('PAYMENT_CLEARING',  'USD'),
    ('WITHDRAWAL_ESCROW', 'USD'),
    ('CASH_SETTLEMENT',   'USD'),
    ('PLATFORM_REVENUE',  'EUR'),
    ('PAYMENT_CLEARING',  'EUR'),
    ('WITHDRAWAL_ESCROW', 'EUR'),
    ('CASH_SETTLEMENT',   'EUR'),
    ('PLATFORM_REVENUE',  'BRL'),
    ('PAYMENT_CLEARING',  'BRL'),
    ('WITHDRAWAL_ESCROW', 'BRL'),
    ('CASH_SETTLEMENT',   'BRL')
) AS v(account_type, currency)
WHERE NOT EXISTS (
  SELECT 1
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL
     AND a.account_type = v.account_type
     AND a.currency = v.currency
);

-- 2. Identidade transaccional xid8 (B1) + selagem LEDGER_TX_SEALED + equilibrio no COMMIT
ALTER TABLE public.ledger_transactions
  ADD COLUMN IF NOT EXISTS created_xid8 XID8 NOT NULL DEFAULT '0'::xid8;

CREATE OR REPLACE FUNCTION ledger_internal.stamp_ledger_tx_xid8()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ledger_internal, public, pg_temp
AS $$
BEGIN
  NEW.created_xid8 := pg_catalog.pg_current_xact_id();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ledger_tx_stamp_xid8 ON public.ledger_transactions;
CREATE TRIGGER trg_ledger_tx_stamp_xid8
  BEFORE INSERT ON public.ledger_transactions
  FOR EACH ROW
  EXECUTE FUNCTION ledger_internal.stamp_ledger_tx_xid8();

CREATE OR REPLACE FUNCTION ledger_internal.validate_ledger_entry_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ledger_internal, public, pg_temp
AS $$
DECLARE
  v_tx_currency VARCHAR(3);
  v_tx_xid8 XID8;
  v_acc_currency VARCHAR(3);
BEGIN
  SELECT t.currency, t.created_xid8
    INTO v_tx_currency, v_tx_xid8
    FROM public.ledger_transactions t
   WHERE t.id = NEW.transaction_id;

  SELECT a.currency
    INTO v_acc_currency
    FROM public.ledger_accounts a
   WHERE a.id = NEW.account_id;

  IF v_tx_currency IS NULL OR v_acc_currency IS NULL OR v_tx_currency <> v_acc_currency THEN
    RAISE EXCEPTION 'LEDGER_CURRENCY_MISMATCH: moeda da conta (%) diverge da transaccao (%).',
      COALESCE(v_acc_currency, 'NULL'), COALESCE(v_tx_currency, 'NULL')
      USING ERRCODE = '23514';
  END IF;

  IF v_tx_xid8 IS DISTINCT FROM pg_catalog.pg_current_xact_id() THEN
    RAISE EXCEPTION 'LEDGER_TX_SEALED: proibida insercao tardia de entrada na transaccao %.',
      NEW.transaction_id
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION ledger_internal.assert_ledger_tx_balanced()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ledger_internal, public, pg_temp
AS $$
DECLARE
  v_count INTEGER;
  v_debits BIGINT;
  v_credits BIGINT;
BEGIN
  SELECT
    COUNT(*)::INTEGER,
    COALESCE(SUM(CASE WHEN e.direction = 'DEBIT'  THEN e.amount_minor ELSE 0 END), 0)::BIGINT,
    COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE 0 END), 0)::BIGINT
  INTO v_count, v_debits, v_credits
  FROM public.ledger_entries e
  WHERE e.transaction_id = NEW.id;

  IF v_count < 2 OR v_debits <= 0 OR v_debits <> v_credits THEN
    RAISE EXCEPTION 'LEDGER_UNBALANCED_TRANSACTION: tx % invalida (entries=%, debits=%, credits=%).',
      NEW.id, v_count, v_debits, v_credits
      USING ERRCODE = '23514';
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_ledger_tx_balanced ON public.ledger_transactions;
CREATE CONSTRAINT TRIGGER trg_ledger_tx_balanced
  AFTER INSERT ON public.ledger_transactions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION ledger_internal.assert_ledger_tx_balanced();

-- 3. Colunas aditivas em withdrawals e refunds
ALTER TABLE public.withdrawals
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS request_hash TEXT,
  ADD COLUMN IF NOT EXISTS gross_amount_minor BIGINT,
  ADD COLUMN IF NOT EXISTS fee_minor BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS speed VARCHAR(20) DEFAULT 'STANDARD',
  ADD COLUMN IF NOT EXISTS hold_ledger_transaction_id UUID REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_withdrawals_user_key
  ON public.withdrawals (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.refunds
  ADD COLUMN IF NOT EXISTS ledger_transaction_id UUID REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS original_sale_ledger_transaction_id UUID REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT;

-- 4. Precheck seguro + indice unico parcial SALE por encomenda (B5 Opcao A)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM public.ledger_transactions
     WHERE transaction_type = 'SALE'
     GROUP BY reference_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_SALE_DETECTED: existem multiplas transaccoes SALE para a mesma encomenda; reconcilie antes de aplicar.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ledger_tx_single_sale_per_order
  ON public.ledger_transactions (reference_id)
  WHERE transaction_type = 'SALE';

-- 5. RPC: public.request_withdrawal_atomic(...)
CREATE OR REPLACE FUNCTION public.request_withdrawal_atomic(
  p_user_id UUID,
  p_withdrawal_method_id UUID,
  p_amount_minor BIGINT,
  p_currency VARCHAR(3),
  p_speed TEXT DEFAULT 'STANDARD',
  p_idempotency_key TEXT DEFAULT NULL,
  p_request_hash TEXT DEFAULT NULL
)
RETURNS TABLE (
  outcome TEXT,
  withdrawal_id UUID,
  ledger_transaction_id UUID,
  gross_amount_minor BIGINT,
  fee_minor BIGINT,
  net_payout_minor BIGINT,
  currency VARCHAR(3),
  status TEXT,
  available_before_minor BIGINT,
  available_after_minor BIGINT,
  bank_name TEXT,
  account_number TEXT,
  holder_name TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ledger_internal, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_currency VARCHAR(3) := upper(btrim(COALESCE(p_currency, 'AOA')));
  v_speed TEXT := CASE WHEN upper(btrim(COALESCE(p_speed, 'STANDARD'))) = 'EXPRESS' THEN 'EXPRESS' ELSE 'STANDARD' END;
  v_key TEXT := btrim(COALESCE(p_idempotency_key, ''));
  v_hash TEXT := btrim(COALESCE(p_request_hash, ''));
  v_min_minor BIGINT;
  v_method RECORD;
  v_existing public.withdrawals%ROWTYPE;
  v_bal RECORD;
  v_fee_minor BIGINT;
  v_net_minor BIGINT;
  v_escrow_acc_id UUID;
  v_platform_acc_id UUID;
  v_withdrawal_id UUID;
  v_ledger_tx_id UUID;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF p_user_id IS NULL OR p_withdrawal_method_id IS NULL OR p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
    RETURN QUERY SELECT
      'INVALID_REQUEST'::TEXT, NULL::UUID, NULL::UUID, NULL::BIGINT, NULL::BIGINT, NULL::BIGINT,
      v_currency, NULL::TEXT, NULL::BIGINT, NULL::BIGINT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_min_minor := CASE v_currency
    WHEN 'AOA' THEN 500000
    WHEN 'USD' THEN 1000
    WHEN 'EUR' THEN 1000
    WHEN 'BRL' THEN 5000
    ELSE 500000
  END;

  IF p_amount_minor < v_min_minor THEN
    RETURN QUERY SELECT
      'MINIMUM_NOT_MET'::TEXT, NULL::UUID, NULL::UUID, p_amount_minor, 0::BIGINT, p_amount_minor,
      v_currency, NULL::TEXT, NULL::BIGINT, NULL::BIGINT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  SELECT wm.id, wm.user_id, wm.bank_name, wm.account_number, wm.holder_name
    INTO v_method
    FROM public.withdrawal_methods wm
   WHERE wm.id = p_withdrawal_method_id;

  IF NOT FOUND OR v_method.user_id <> p_user_id THEN
    RETURN QUERY SELECT
      'METHOD_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, p_amount_minor, 0::BIGINT, p_amount_minor,
      v_currency, NULL::TEXT, NULL::BIGINT, NULL::BIGINT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  -- NIVEL 5: Lock deterministico nas contas do utilizador (ORDER BY id ASC)
  PERFORM a.id
    FROM public.ledger_accounts a
   WHERE a.owner_id = p_user_id
     AND a.currency = v_currency
     AND a.account_type IN ('CREATOR_BALANCE', 'SELLER_RECEIVABLE')
   ORDER BY a.id ASC
   FOR UPDATE;

  -- Idempotencia sob lock
  IF v_key <> '' THEN
    SELECT * INTO v_existing
      FROM public.withdrawals w
     WHERE w.user_id = p_user_id
       AND w.idempotency_key = v_key
     LIMIT 1;

    IF FOUND THEN
      IF v_existing.request_hash = v_hash OR v_hash = '' THEN
        RETURN QUERY SELECT
          'ALREADY_REQUESTED'::TEXT, v_existing.id, v_existing.hold_ledger_transaction_id,
          COALESCE(v_existing.gross_amount_minor, v_existing.amount_minor),
          COALESCE(v_existing.fee_minor, 0::BIGINT),
          v_existing.amount_minor, v_existing.currency, v_existing.status::TEXT,
          NULL::BIGINT, NULL::BIGINT,
          v_method.bank_name, v_method.account_number, v_method.holder_name,
          v_existing.created_at, v_existing.updated_at;
        RETURN;
      ELSE
        RETURN QUERY SELECT
          'IDEMPOTENCY_CONFLICT'::TEXT, v_existing.id, v_existing.hold_ledger_transaction_id,
          NULL::BIGINT, NULL::BIGINT, NULL::BIGINT, v_currency, v_existing.status::TEXT,
          NULL::BIGINT, NULL::BIGINT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ;
        RETURN;
      END IF;
    END IF;
  END IF;

  -- Calcular saldo disponivel canonico sob lock
  SELECT * INTO v_bal
    FROM ledger_internal.compute_creator_balance_breakdown(p_user_id, v_currency, v_now);

  IF v_bal.creator_account_id IS NULL THEN
    RETURN QUERY SELECT
      'CREATOR_ACCOUNT_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, p_amount_minor, 0::BIGINT, p_amount_minor,
      v_currency, NULL::TEXT, 0::BIGINT, 0::BIGINT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_bal.available_minor < p_amount_minor THEN
    RETURN QUERY SELECT
      'INSUFFICIENT_BALANCE'::TEXT, NULL::UUID, NULL::UUID, p_amount_minor, 0::BIGINT, p_amount_minor,
      v_currency, NULL::TEXT, v_bal.available_minor, v_bal.available_minor,
      NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_speed = 'EXPRESS' THEN
    v_fee_minor := (p_amount_minor * 3) / 100;
  ELSE
    v_fee_minor := 0;
  END IF;
  v_net_minor := p_amount_minor - v_fee_minor;

  SELECT a.id INTO v_escrow_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'WITHDRAWAL_ESCROW' AND a.currency = v_currency
   LIMIT 1;

  SELECT a.id INTO v_platform_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'PLATFORM_REVENUE' AND a.currency = v_currency
   LIMIT 1;

  IF v_escrow_acc_id IS NULL OR (v_fee_minor > 0 AND v_platform_acc_id IS NULL) THEN
    RAISE EXCEPTION 'PLATFORM_ACCOUNT_NOT_INITIALIZED: contas master ausentes para %.', v_currency;
  END IF;

  v_withdrawal_id := gen_random_uuid();

  INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
  VALUES (
    v_withdrawal_id,
    'WITHDRAWAL_HOLD',
    CASE
      WHEN v_speed = 'EXPRESS' THEN 'Saque Expresso 24h #' || v_withdrawal_id::TEXT || ' (taxa antecipação 3%)'
      ELSE 'Retenção para solicitação de saque #' || v_withdrawal_id::TEXT
    END,
    v_currency
  )
  RETURNING id INTO v_ledger_tx_id;

  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
  VALUES
    (v_ledger_tx_id, v_bal.creator_account_id, 'DEBIT',  p_amount_minor),
    (v_ledger_tx_id, v_escrow_acc_id,          'CREDIT', v_net_minor);

  IF v_fee_minor > 0 THEN
    INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
    VALUES (v_ledger_tx_id, v_platform_acc_id, 'CREDIT', v_fee_minor);
  END IF;

  INSERT INTO public.withdrawals (
    id, user_id, withdrawal_method_id, amount_minor, gross_amount_minor, fee_minor, speed,
    currency, status, payout_reference, idempotency_key, request_hash, hold_ledger_transaction_id,
    created_at, updated_at
  )
  VALUES (
    v_withdrawal_id, p_user_id, p_withdrawal_method_id, v_net_minor, p_amount_minor, v_fee_minor, v_speed,
    v_currency, 'REQUESTED', CASE WHEN v_speed = 'EXPRESS' THEN 'EXPRESS_24H_3PCT' ELSE NULL END,
    NULLIF(v_key, ''), NULLIF(v_hash, ''), v_ledger_tx_id,
    v_now, v_now
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity, entity_id, request_id, reason)
  VALUES (
    p_user_id, 'CREATOR',
    CASE WHEN v_speed = 'EXPRESS' THEN 'EXPRESS_WITHDRAWAL_REQUESTED' ELSE 'WITHDRAWAL_REQUESTED' END,
    'withdrawals', v_withdrawal_id,
    'wth_' || extract(epoch from v_now)::BIGINT::TEXT,
    'Solicitação atómica de saque de ' || p_amount_minor::TEXT || ' ' || v_currency
  );

  RETURN QUERY SELECT
    'REQUESTED'::TEXT, v_withdrawal_id, v_ledger_tx_id,
    p_amount_minor, v_fee_minor, v_net_minor, v_currency, 'REQUESTED'::TEXT,
    v_bal.available_minor, (v_bal.available_minor - p_amount_minor)::BIGINT,
    v_method.bank_name, v_method.account_number, v_method.holder_name,
    v_now, v_now;
END;
$$;

-- 6. RPC: public.reject_withdrawal_atomic(...) — estorno integral 100% (D2 aprovada)
CREATE OR REPLACE FUNCTION public.reject_withdrawal_atomic(
  p_withdrawal_id UUID,
  p_reviewer_id UUID,
  p_reason TEXT
)
RETURNS TABLE (
  outcome TEXT,
  withdrawal_id UUID,
  ledger_transaction_id UUID,
  reversed_amount_minor BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ledger_internal, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_wth public.withdrawals%ROWTYPE;
  v_creator_acc_id UUID;
  v_escrow_acc_id UUID;
  v_platform_acc_id UUID;
  v_gross_minor BIGINT;
  v_fee_minor BIGINT;
  v_net_minor BIGINT;
  v_ledger_tx_id UUID;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  -- NIVEL 4: Lock withdrawals FOR UPDATE
  SELECT * INTO v_wth
    FROM public.withdrawals w
   WHERE w.id = p_withdrawal_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'WITHDRAWAL_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, 0::BIGINT;
    RETURN;
  END IF;

  IF v_wth.status = 'REJECTED' THEN
    RETURN QUERY SELECT 'ALREADY_REJECTED'::TEXT, v_wth.id, NULL::UUID, 0::BIGINT;
    RETURN;
  END IF;

  IF v_wth.status NOT IN ('REQUESTED', 'UNDER_REVIEW', 'APPROVED') THEN
    RETURN QUERY SELECT 'INVALID_TRANSITION'::TEXT, v_wth.id, NULL::UUID, 0::BIGINT;
    RETURN;
  END IF;

  -- NIVEL 5: Lock conta CREATOR_BALANCE do utilizador
  SELECT a.id INTO v_creator_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id = v_wth.user_id
     AND a.account_type = 'CREATOR_BALANCE'
     AND a.currency = v_wth.currency
   ORDER BY a.id ASC
   FOR UPDATE;

  IF v_creator_acc_id IS NULL THEN
    RAISE EXCEPTION 'CREATOR_ACCOUNT_NOT_FOUND: conta CREATOR_BALANCE ausente para estorno do saque %.', v_wth.id;
  END IF;

  SELECT a.id INTO v_escrow_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'WITHDRAWAL_ESCROW' AND a.currency = v_wth.currency
   LIMIT 1;

  SELECT a.id INTO v_platform_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'PLATFORM_REVENUE' AND a.currency = v_wth.currency
   LIMIT 1;

  v_net_minor := v_wth.amount_minor;
  v_fee_minor := COALESCE(v_wth.fee_minor, 0);
  v_gross_minor := COALESCE(v_wth.gross_amount_minor, v_net_minor + v_fee_minor);

  UPDATE public.withdrawals
     SET status = 'REJECTED',
         rejection_reason = p_reason,
         reviewed_by = p_reviewer_id,
         reviewed_at = v_now,
         updated_at = v_now
   WHERE id = v_wth.id;

  INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
  VALUES (
    v_wth.id,
    'WITHDRAWAL_REVERSAL',
    'Estorno integral (100%) de saque rejeitado #' || v_wth.id::TEXT || ': ' || COALESCE(p_reason, ''),
    v_wth.currency
  )
  RETURNING id INTO v_ledger_tx_id;

  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
  VALUES
    (v_ledger_tx_id, v_escrow_acc_id,  'DEBIT',  v_net_minor),
    (v_ledger_tx_id, v_creator_acc_id, 'CREDIT', v_gross_minor);

  IF v_fee_minor > 0 THEN
    INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
    VALUES (v_ledger_tx_id, v_platform_acc_id, 'DEBIT', v_fee_minor);
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity, entity_id, request_id, reason)
  VALUES (
    p_reviewer_id, 'FINANCE', 'WITHDRAWAL_REJECTED', 'withdrawals', v_wth.id,
    'rej_' || extract(epoch from v_now)::BIGINT::TEXT,
    COALESCE(p_reason, 'Rejeitado')
  );

  RETURN QUERY SELECT 'REJECTED'::TEXT, v_wth.id, v_ledger_tx_id, v_gross_minor;
END;
$$;

-- 7. RPC: public.finalize_paid_withdrawal_atomic(...)
CREATE OR REPLACE FUNCTION public.finalize_paid_withdrawal_atomic(
  p_withdrawal_id UUID,
  p_reviewer_id UUID,
  p_payout_reference TEXT
)
RETURNS TABLE (
  outcome TEXT,
  withdrawal_id UUID,
  ledger_transaction_id UUID,
  paid_amount_minor BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ledger_internal, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_wth public.withdrawals%ROWTYPE;
  v_escrow_acc_id UUID;
  v_cash_acc_id UUID;
  v_ledger_tx_id UUID;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  SELECT * INTO v_wth
    FROM public.withdrawals w
   WHERE w.id = p_withdrawal_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'WITHDRAWAL_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, 0::BIGINT;
    RETURN;
  END IF;

  IF v_wth.status = 'PAID' THEN
    RETURN QUERY SELECT 'ALREADY_PAID'::TEXT, v_wth.id, NULL::UUID, 0::BIGINT;
    RETURN;
  END IF;

  IF v_wth.status NOT IN ('APPROVED', 'PROCESSING') THEN
    RETURN QUERY SELECT 'INVALID_TRANSITION'::TEXT, v_wth.id, NULL::UUID, 0::BIGINT;
    RETURN;
  END IF;

  SELECT a.id INTO v_escrow_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'WITHDRAWAL_ESCROW' AND a.currency = v_wth.currency
   LIMIT 1;

  SELECT a.id INTO v_cash_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'CASH_SETTLEMENT' AND a.currency = v_wth.currency
   LIMIT 1;

  UPDATE public.withdrawals
     SET status = 'PAID',
         payout_reference = p_payout_reference,
         reviewed_by = p_reviewer_id,
         reviewed_at = v_now,
         updated_at = v_now
   WHERE id = v_wth.id;

  INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
  VALUES (
    v_wth.id,
    'WITHDRAWAL_RELEASE',
    'Liquidação bancária de saque #' || v_wth.id::TEXT || ' (Ref: ' || COALESCE(p_payout_reference, '') || ')',
    v_wth.currency
  )
  RETURNING id INTO v_ledger_tx_id;

  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
  VALUES
    (v_ledger_tx_id, v_escrow_acc_id, 'DEBIT',  v_wth.amount_minor),
    (v_ledger_tx_id, v_cash_acc_id,   'CREDIT', v_wth.amount_minor);

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity, entity_id, request_id, reason)
  VALUES (
    p_reviewer_id, 'FINANCE', 'WITHDRAWAL_PAID', 'withdrawals', v_wth.id,
    'paid_' || extract(epoch from v_now)::BIGINT::TEXT,
    'Transferência bancária liquidada com referência ' || COALESCE(p_payout_reference, '')
  );

  RETURN QUERY SELECT 'PAID'::TEXT, v_wth.id, v_ledger_tx_id, v_wth.amount_minor;
END;
$$;

-- 8. RPC: public.record_sale_distribution_atomic(...)
CREATE OR REPLACE FUNCTION public.record_sale_distribution_atomic(
  p_order_id UUID,
  p_attempt_id UUID DEFAULT NULL,
  p_provider TEXT DEFAULT NULL,
  p_provider_event_id TEXT DEFAULT NULL
)
RETURNS TABLE (
  outcome TEXT,
  order_id UUID,
  ledger_transaction_id UUID,
  total_amount_minor BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ledger_internal, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_order public.orders%ROWTYPE;
  v_existing_tx_id UUID;
  v_product_id UUID;
  v_creator_id UUID;
  v_aff_pct INTEGER := 20;
  v_total BIGINT;
  v_platform_fee BIGINT;
  v_affiliate_minor BIGINT := 0;
  v_creator_pool BIGINT;
  v_partner_total BIGINT := 0;
  v_primary_creator BIGINT;
  v_clearing_acc_id UUID;
  v_platform_acc_id UUID;
  v_creator_acc_id UUID;
  v_affiliate_acc_id UUID;
  v_partner_acc_id UUID;
  v_ledger_tx_id UUID;
  v_share RECORD;
  v_item RECORD;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  -- NIVEL 2: Lock orders FOR UPDATE
  SELECT * INTO v_order
    FROM public.orders o
   WHERE o.id = p_order_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'ORDER_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, 0::BIGINT;
    RETURN;
  END IF;

  SELECT t.id INTO v_existing_tx_id
    FROM public.ledger_transactions t
   WHERE t.reference_id = v_order.id
     AND t.transaction_type = 'SALE'
   LIMIT 1;

  IF v_order.status = 'PAID' OR v_existing_tx_id IS NOT NULL THEN
    RETURN QUERY SELECT 'ALREADY_SETTLED'::TEXT, v_order.id, v_existing_tx_id, v_order.total_amount_minor;
    RETURN;
  END IF;

  v_total := v_order.total_amount_minor;
  v_platform_fee := ROUND((v_total::NUMERIC * 0.10))::BIGINT;

  SELECT oi.product_id INTO v_product_id
    FROM public.order_items oi
   WHERE oi.order_id = v_order.id
   LIMIT 1;

  IF v_product_id IS NOT NULL THEN
    SELECT p.creator_id INTO v_creator_id
      FROM public.products p
     WHERE p.id = v_product_id;

    IF v_order.affiliate_id IS NOT NULL THEN
      SELECT LEAST(75, GREATEST(1, ap.commission_percentage))
        INTO v_aff_pct
        FROM public.affiliate_programs ap
       WHERE ap.product_id = v_product_id
         AND ap.is_active = TRUE
       LIMIT 1;
      v_aff_pct := COALESCE(v_aff_pct, 20);
    END IF;
  END IF;

  IF v_order.affiliate_id IS NOT NULL THEN
    v_affiliate_minor := ROUND((v_total::NUMERIC * (v_aff_pct::NUMERIC / 100.0)))::BIGINT;
  END IF;

  v_creator_pool := v_total - v_platform_fee - v_affiliate_minor;

  -- NIVEL 5: Inicializar contas de destino sob advisory lock ordenado (owner_id ASC, currency ASC)
  FOR v_share IN
    SELECT DISTINCT owner_uid, acc_type
      FROM (
        SELECT v_creator_id AS owner_uid, 'CREATOR_BALANCE'::VARCHAR(50) AS acc_type WHERE v_creator_id IS NOT NULL
        UNION
        SELECT v_order.affiliate_id AS owner_uid, 'AFFILIATE_BALANCE'::VARCHAR(50) AS acc_type WHERE v_order.affiliate_id IS NOT NULL AND v_affiliate_minor > 0
        UNION
        SELECT rs.partner_id AS owner_uid, 'CREATOR_BALANCE'::VARCHAR(50) AS acc_type
          FROM public.revenue_shares rs WHERE rs.product_id = v_product_id
      ) s
     ORDER BY owner_uid ASC, acc_type ASC
  LOOP
    PERFORM pg_advisory_xact_lock(1001, hashtext(v_share.owner_uid::TEXT || ':' || v_order.currency));
    INSERT INTO public.ledger_accounts (owner_id, account_type, currency)
    VALUES (v_share.owner_uid, v_share.acc_type, v_order.currency)
    ON CONFLICT (owner_id, account_type, currency) DO NOTHING;
  END LOOP;

  -- Lock ordenado em ledger_accounts
  PERFORM a.id
    FROM public.ledger_accounts a
   WHERE a.currency = v_order.currency
     AND a.owner_id IS NOT NULL
     AND (
       (a.owner_id = v_creator_id AND a.account_type = 'CREATOR_BALANCE')
       OR (a.owner_id = v_order.affiliate_id AND a.account_type = 'AFFILIATE_BALANCE')
       OR (a.account_type = 'CREATOR_BALANCE' AND a.owner_id IN (SELECT rs.partner_id FROM public.revenue_shares rs WHERE rs.product_id = v_product_id))
     )
   ORDER BY a.id ASC
   FOR UPDATE;

  SELECT a.id INTO v_clearing_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'PAYMENT_CLEARING' AND a.currency = v_order.currency
   LIMIT 1;

  SELECT a.id INTO v_platform_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'PLATFORM_REVENUE' AND a.currency = v_order.currency
   LIMIT 1;

  SELECT a.id INTO v_creator_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id = v_creator_id AND a.account_type = 'CREATOR_BALANCE' AND a.currency = v_order.currency
   LIMIT 1;

  UPDATE public.orders
     SET status = 'PAID', updated_at = v_now
   WHERE id = v_order.id;

  IF p_attempt_id IS NOT NULL THEN
    UPDATE public.payment_attempts
       SET status = 'PAID', updated_at = v_now
     WHERE id = p_attempt_id;
  END IF;

  INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
  VALUES (v_order.id, 'SALE', 'Distribuição contábil de venda do pedido ' || v_order.id::TEXT, v_order.currency)
  RETURNING id INTO v_ledger_tx_id;

  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
  VALUES (v_ledger_tx_id, v_clearing_acc_id, 'DEBIT', v_total);

  IF v_platform_fee > 0 THEN
    INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
    VALUES (v_ledger_tx_id, v_platform_acc_id, 'CREDIT', v_platform_fee);
  END IF;

  IF v_product_id IS NOT NULL THEN
    FOR v_share IN
      SELECT rs.partner_id, rs.percentage
        FROM public.revenue_shares rs
       WHERE rs.product_id = v_product_id
       ORDER BY rs.partner_id ASC
    LOOP
      DECLARE
        v_part BIGINT := (v_creator_pool * v_share.percentage) / 100;
      BEGIN
        IF v_part > 0 THEN
          v_partner_total := v_partner_total + v_part;
          SELECT a.id INTO v_partner_acc_id
            FROM public.ledger_accounts a
           WHERE a.owner_id = v_share.partner_id AND a.account_type = 'CREATOR_BALANCE' AND a.currency = v_order.currency
           LIMIT 1;
          INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
          VALUES (v_ledger_tx_id, v_partner_acc_id, 'CREDIT', v_part);
        END IF;
      END;
    END LOOP;
  END IF;

  v_primary_creator := GREATEST(0::BIGINT, v_creator_pool - v_partner_total);
  IF v_primary_creator > 0 AND v_creator_acc_id IS NOT NULL THEN
    INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
    VALUES (v_ledger_tx_id, v_creator_acc_id, 'CREDIT', v_primary_creator);
  END IF;

  IF v_order.affiliate_id IS NOT NULL AND v_affiliate_minor > 0 THEN
    SELECT a.id INTO v_affiliate_acc_id
      FROM public.ledger_accounts a
     WHERE a.owner_id = v_order.affiliate_id AND a.account_type = 'AFFILIATE_BALANCE' AND a.currency = v_order.currency
     LIMIT 1;
    INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
    VALUES (v_ledger_tx_id, v_affiliate_acc_id, 'CREDIT', v_affiliate_minor);
  END IF;

  -- Conceder entitlements na mesma transaccao
  FOR v_item IN SELECT oi.product_id FROM public.order_items oi WHERE oi.order_id = v_order.id LOOP
    INSERT INTO public.entitlements (buyer_id, product_id, order_id, is_active, granted_at)
    VALUES (v_order.buyer_id, v_item.product_id, v_order.id, TRUE, v_now)
    ON CONFLICT (buyer_id, product_id) DO UPDATE
      SET order_id = EXCLUDED.order_id, is_active = TRUE, granted_at = v_now;
  END LOOP;

  IF p_provider IS NOT NULL AND p_provider_event_id IS NOT NULL THEN
    UPDATE public.payment_provider_events
       SET status = 'PROCESSED', processed_at = v_now
     WHERE provider = p_provider AND provider_event_id = p_provider_event_id;
  END IF;

  INSERT INTO public.outbox_events (event_type, payload, status)
  VALUES (
    'order.paid',
    jsonb_build_object(
      'orderId', v_order.id,
      'buyerId', v_order.buyer_id,
      'totalAmount', v_total::TEXT,
      'currency', v_order.currency,
      'paidAt', v_now
    ),
    'PENDING'
  );

  RETURN QUERY SELECT 'SETTLED'::TEXT, v_order.id, v_ledger_tx_id, v_total;
END;
$$;

-- 9. RPC: public.approve_refund_atomic(...) — espelho historico 1:1 da SALE (D4 aprovada)
CREATE OR REPLACE FUNCTION public.approve_refund_atomic(
  p_refund_request_id UUID,
  p_reviewer_id UUID
)
RETURNS TABLE (
  outcome TEXT,
  refund_id UUID,
  order_id UUID,
  ledger_transaction_id UUID,
  reversed_amount_minor BIGINT,
  currency VARCHAR(3)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ledger_internal, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_req public.refund_requests%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_sale_tx_id UUID;
  v_clearing_acc_id UUID;
  v_refund_id UUID;
  v_ledger_tx_id UUID;
  v_sale_entry RECORD;
  v_total_reversed BIGINT := 0;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  -- Localizar order_id para respeitar hierarquia Nivel 2 (orders) -> Nivel 3 (refund_requests)
  SELECT rr.order_id INTO v_order.id
    FROM public.refund_requests rr
   WHERE rr.id = p_refund_request_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'REFUND_REQUEST_NOT_FOUND'::TEXT, NULL::UUID, NULL::UUID, NULL::UUID, 0::BIGINT, NULL::VARCHAR(3);
    RETURN;
  END IF;

  -- NIVEL 2: Lock orders FOR UPDATE
  SELECT * INTO v_order
    FROM public.orders o
   WHERE o.id = v_order.id
   FOR UPDATE;

  -- NIVEL 3: Lock refund_requests FOR UPDATE
  SELECT * INTO v_req
    FROM public.refund_requests rr
   WHERE rr.id = p_refund_request_id
   FOR UPDATE;

  IF v_req.status = 'APPROVED' THEN
    RETURN QUERY SELECT 'ALREADY_REFUNDED'::TEXT, NULL::UUID, v_order.id, NULL::UUID, 0::BIGINT, v_order.currency;
    RETURN;
  END IF;

  IF v_req.status <> 'REQUESTED' THEN
    RETURN QUERY SELECT 'INVALID_STATUS'::TEXT, NULL::UUID, v_order.id, NULL::UUID, 0::BIGINT, v_order.currency;
    RETURN;
  END IF;

  -- Fonte historica imutavel: transaccao SALE original da encomenda
  SELECT t.id INTO v_sale_tx_id
    FROM public.ledger_transactions t
   WHERE t.reference_id = v_order.id
     AND t.transaction_type = 'SALE'
   LIMIT 1;

  IF v_sale_tx_id IS NULL THEN
    RETURN QUERY SELECT 'ORIGINAL_SALE_LEDGER_NOT_FOUND'::TEXT, NULL::UUID, v_order.id, NULL::UUID, 0::BIGINT, v_order.currency;
    RETURN;
  END IF;

  -- NIVEL 5: Lock deterministico em todas as contas participantes da SALE original (ORDER BY id ASC)
  PERFORM a.id
    FROM public.ledger_accounts a
   WHERE a.id IN (
     SELECT e.account_id FROM public.ledger_entries e
      WHERE e.transaction_id = v_sale_tx_id AND e.direction = 'CREDIT'
   )
     AND a.owner_id IS NOT NULL
   ORDER BY a.id ASC
   FOR UPDATE;

  SELECT a.id INTO v_clearing_acc_id
    FROM public.ledger_accounts a
   WHERE a.owner_id IS NULL AND a.account_type = 'PAYMENT_CLEARING' AND a.currency = v_order.currency
   LIMIT 1;

  INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
  VALUES (v_order.id, 'REFUND', 'Estorno contábil integral (1:1 histórico) do pedido #' || v_order.id::TEXT, v_order.currency)
  RETURNING id INTO v_ledger_tx_id;

  -- Espelho exacto 1:1 das quotas historicas da SALE (zero recalculo, zero arredondamento)
  FOR v_sale_entry IN
    SELECT e.account_id, e.amount_minor
      FROM public.ledger_entries e
     WHERE e.transaction_id = v_sale_tx_id
       AND e.direction = 'CREDIT'
     ORDER BY e.account_id ASC
  LOOP
    INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
    VALUES (v_ledger_tx_id, v_sale_entry.account_id, 'DEBIT', v_sale_entry.amount_minor);
    v_total_reversed := v_total_reversed + v_sale_entry.amount_minor;
  END LOOP;

  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
  VALUES (v_ledger_tx_id, v_clearing_acc_id, 'CREDIT', v_total_reversed);

  v_refund_id := gen_random_uuid();

  INSERT INTO public.refunds (
    id, refund_request_id, order_id, amount_minor, currency, status,
    ledger_transaction_id, original_sale_ledger_transaction_id
  )
  VALUES (
    v_refund_id, v_req.id, v_order.id, v_total_reversed, v_order.currency, 'COMPLETED',
    v_ledger_tx_id, v_sale_tx_id
  );

  UPDATE public.refund_requests
     SET status = 'APPROVED', reviewed_by = p_reviewer_id, updated_at = v_now
   WHERE id = v_req.id;

  UPDATE public.orders
     SET status = 'REFUNDED', updated_at = v_now
   WHERE id = v_order.id;

  UPDATE public.entitlements
     SET is_active = FALSE,
         revoked_at = v_now,
         revoke_reason = 'Reembolso aprovado (Solicitação #' || v_req.id::TEXT || ')'
   WHERE order_id = v_order.id;

  INSERT INTO public.outbox_events (event_type, payload, status)
  VALUES (
    'order.refunded',
    jsonb_build_object(
      'orderId', v_order.id,
      'buyerId', v_order.buyer_id,
      'refundId', v_refund_id,
      'amountMinor', v_total_reversed::TEXT,
      'currency', v_order.currency
    ),
    'PENDING'
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity, entity_id, request_id, reason)
  VALUES (
    p_reviewer_id, 'FINANCE', 'REFUND_APPROVED', 'orders', v_order.id,
    'ref_appr_' || extract(epoch from v_now)::BIGINT::TEXT,
    v_req.reason
  );

  RETURN QUERY SELECT 'REFUNDED'::TEXT, v_refund_id, v_order.id, v_ledger_tx_id, v_total_reversed, v_order.currency;
END;
$$;

-- 10. RPC: public.reconcile_legacy_ledger_accounts_atomic() (P1-A)
CREATE OR REPLACE FUNCTION public.reconcile_legacy_ledger_accounts_atomic()
RETURNS TABLE (
  reclassified_accounts INTEGER,
  total_moved_minor BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ledger_internal, public, pg_temp
AS $$
DECLARE
  v_rec RECORD;
  v_target_acc_id UUID;
  v_tx_id UUID;
  v_count INTEGER := 0;
  v_moved BIGINT := 0;
BEGIN
  -- 1. Reclassificar SELLER_RECEIVABLE -> CREATOR_BALANCE
  FOR v_rec IN
    SELECT
      a.id AS legacy_acc_id,
      a.owner_id,
      a.currency,
      COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE -e.amount_minor END), 0)::BIGINT AS net_minor
    FROM public.ledger_accounts a
    LEFT JOIN public.ledger_entries e ON e.account_id = a.id
    WHERE a.account_type = 'SELLER_RECEIVABLE'
      AND a.owner_id IS NOT NULL
    GROUP BY a.id, a.owner_id, a.currency
    HAVING COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE -e.amount_minor END), 0) <> 0
    ORDER BY a.id ASC
  LOOP
    INSERT INTO public.ledger_accounts (owner_id, account_type, currency)
    VALUES (v_rec.owner_id, 'CREATOR_BALANCE', v_rec.currency)
    ON CONFLICT (owner_id, account_type, currency) DO NOTHING;

    SELECT id INTO v_target_acc_id
      FROM public.ledger_accounts
     WHERE owner_id = v_rec.owner_id AND account_type = 'CREATOR_BALANCE' AND currency = v_rec.currency
     LIMIT 1;

    INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
    VALUES (v_rec.legacy_acc_id, 'ACCOUNT_RECLASSIFICATION', 'Reclassificação legada SELLER_RECEIVABLE -> CREATOR_BALANCE', v_rec.currency)
    RETURNING id INTO v_tx_id;

    IF v_rec.net_minor > 0 THEN
      INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
      VALUES
        (v_tx_id, v_rec.legacy_acc_id, 'DEBIT',  v_rec.net_minor),
        (v_tx_id, v_target_acc_id,     'CREDIT', v_rec.net_minor);
    ELSE
      INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
      VALUES
        (v_tx_id, v_rec.legacy_acc_id, 'CREDIT', ABS(v_rec.net_minor)),
        (v_tx_id, v_target_acc_id,     'DEBIT',  ABS(v_rec.net_minor));
    END IF;

    v_count := v_count + 1;
    v_moved := v_moved + ABS(v_rec.net_minor);
  END LOOP;

  -- 2. Reclassificar CLEARING_PAYMENT -> PAYMENT_CLEARING
  FOR v_rec IN
    SELECT
      a.id AS legacy_acc_id,
      a.currency,
      COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE -e.amount_minor END), 0)::BIGINT AS net_minor
    FROM public.ledger_accounts a
    LEFT JOIN public.ledger_entries e ON e.account_id = a.id
    WHERE a.account_type = 'CLEARING_PAYMENT'
      AND a.owner_id IS NULL
    GROUP BY a.id, a.currency
    HAVING COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount_minor ELSE -e.amount_minor END), 0) <> 0
    ORDER BY a.id ASC
  LOOP
    SELECT id INTO v_target_acc_id
      FROM public.ledger_accounts
     WHERE owner_id IS NULL AND account_type = 'PAYMENT_CLEARING' AND currency = v_rec.currency
     LIMIT 1;

    INSERT INTO public.ledger_transactions (reference_id, transaction_type, description, currency)
    VALUES (v_rec.legacy_acc_id, 'ACCOUNT_RECLASSIFICATION', 'Reclassificação legada CLEARING_PAYMENT -> PAYMENT_CLEARING', v_rec.currency)
    RETURNING id INTO v_tx_id;

    IF v_rec.net_minor > 0 THEN
      INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
      VALUES
        (v_tx_id, v_rec.legacy_acc_id, 'DEBIT',  v_rec.net_minor),
        (v_tx_id, v_target_acc_id,     'CREDIT', v_rec.net_minor);
    ELSE
      INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_minor)
      VALUES
        (v_tx_id, v_rec.legacy_acc_id, 'CREDIT', ABS(v_rec.net_minor)),
        (v_tx_id, v_target_acc_id,     'DEBIT',  ABS(v_rec.net_minor));
    END IF;

    v_count := v_count + 1;
    v_moved := v_moved + ABS(v_rec.net_minor);
  END LOOP;

  RETURN QUERY SELECT v_count, v_moved;
END;
$$;

-- 11. Privilegios estritos em todas as RPCs P1 (EXECUTE exclusivo para service_role)
REVOKE ALL ON FUNCTION public.request_withdrawal_atomic(UUID, UUID, BIGINT, VARCHAR, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_withdrawal_atomic(UUID, UUID, BIGINT, VARCHAR, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.reject_withdrawal_atomic(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_withdrawal_atomic(UUID, UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.finalize_paid_withdrawal_atomic(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_paid_withdrawal_atomic(UUID, UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.record_sale_distribution_atomic(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_sale_distribution_atomic(UUID, UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.approve_refund_atomic(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_refund_atomic(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.reconcile_legacy_ledger_accounts_atomic() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_legacy_ledger_accounts_atomic() TO service_role;

-- 12. MODO ESTRITO ANTI-BYPASS: service_role nao pode mais inserir/alterar/apagar directamente no Ledger!
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.ledger_transactions, public.ledger_entries
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
