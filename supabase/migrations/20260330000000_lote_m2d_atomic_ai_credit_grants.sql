-- ==============================================================================
-- HOT-M — ETAPA 8.2 · MOMENTO 3 · LOTE M · SUBFASE M2-D
-- CONCESSÃO ATÓMICA E IDEMPOTENTE DE CRÉDITOS IA (grant_ai_credits_atomic)
--
-- Dependências verificadas:
--   - 20260301000000_canonical_schema.sql (user_profiles)
--   - 20260322000000_ai_studio_credits.sql (ai_credit_wallets, ai_credit_transactions)
--   - 20260329000000_lote_m1_atomic_ai_credits.sql (trigger de imutabilidade)
--
-- REGRAS:
--   - 100% aditiva e idempotente (aplicável múltiplas vezes sem erro).
--   - NÃO altera ledger_accounts, ledger_transactions nem ledger_entries.
--   - NÃO altera a migration M1 nem movimentos financeiros existentes.
--   - Privilégios mínimos: execução restrita exclusivamente a service_role.
-- ==============================================================================

BEGIN;

-- 1. Pré-validações estruturais obrigatórias
DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.user_profiles não existe.';
  END IF;
  IF to_regclass('public.ai_credit_wallets') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ai_credit_wallets não existe.';
  END IF;
  IF to_regclass('public.ai_credit_transactions') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ai_credit_transactions não existe.';
  END IF;
END $$;

-- 2. RPC Atómica de Concessão de Créditos IA (SELECT ... FOR UPDATE + idempotência por requestHash)
CREATE OR REPLACE FUNCTION public.grant_ai_credits_atomic(
  p_user_id UUID,
  p_amount INTEGER,
  p_grant_type TEXT,
  p_reason TEXT,
  p_idempotency_key TEXT,
  p_request_hash TEXT,
  p_granted_by TEXT,
  p_source_reference TEXT DEFAULT NULL,
  p_plan_tier TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  outcome TEXT,
  grant_transaction_id UUID,
  balance_credits INTEGER,
  plan_tier TEXT,
  monthly_allowance INTEGER,
  total_consumed INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_reason TEXT;
  v_clean_key TEXT;
  v_clean_hash TEXT;
  v_clean_granted_by TEXT;
  v_clean_source_ref TEXT;
  v_grant_key TEXT;
  v_balance INTEGER;
  v_plan_tier TEXT;
  v_monthly_allowance INTEGER;
  v_total_consumed INTEGER;
  v_next_balance INTEGER;
  v_next_plan TEXT;
  v_next_allowance INTEGER;
  v_existing_tx_id UUID;
  v_existing_hash TEXT;
  v_tx_id UUID;
BEGIN
  v_clean_reason := btrim(COALESCE(p_reason, ''));
  v_clean_key := btrim(COALESCE(p_idempotency_key, ''));
  v_clean_hash := btrim(COALESCE(p_request_hash, ''));
  v_clean_granted_by := btrim(COALESCE(p_granted_by, ''));
  v_clean_source_ref := btrim(COALESCE(p_source_reference, ''));

  -- 2.1 Validação estrita de entrada
  IF p_user_id IS NULL
     OR p_amount IS NULL OR p_amount <= 0
     OR p_grant_type IS NULL
     OR p_grant_type NOT IN ('ADMIN_BONUS', 'BILLING_SUBSCRIPTION', 'BILLING_TOPUP', 'ORDER_FULFILLMENT')
     OR v_clean_reason = ''
     OR v_clean_key = ''
     OR v_clean_hash = ''
     OR v_clean_granted_by = ''
     OR (p_plan_tier IS NOT NULL AND p_plan_tier NOT IN ('STARTER', 'PRO', 'AGENCY')) THEN
    RETURN QUERY SELECT 'INVALID_REQUEST'::TEXT, NULL::UUID, NULL::INTEGER, NULL::TEXT, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  -- 2.2 Concessões comerciais exigem referência documental de origem obrigatória
  IF p_grant_type IN ('BILLING_SUBSCRIPTION', 'BILLING_TOPUP', 'ORDER_FULFILLMENT')
     AND v_clean_source_ref = '' THEN
    RETURN QUERY SELECT 'MISSING_BILLING_PROOF'::TEXT, NULL::UUID, NULL::INTEGER, NULL::TEXT, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  -- 2.3 Defesa em profundidade: bloquear uso de concessão como compensação/estorno
  IF v_clean_reason ~* '(COMPENSAT|REFUND|ESTORNO|REEMBOLSO|REVERSAL|ROLLBACK)' THEN
    RETURN QUERY SELECT 'COMPENSATION_BYPASS_BLOCKED'::TEXT, NULL::UUID, NULL::INTEGER, NULL::TEXT, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  -- 2.4 Garantir carteira e adquirir lock exclusivo na linha do utilizador (serializa concorrência)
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

  -- 2.5 Verificar idempotência dentro do lock exclusivo
  v_grant_key := 'grant:' || p_grant_type || ':' || p_user_id::TEXT || ':' || v_clean_key;

  SELECT
    t.id,
    t.metadata->>'requestHash'
  INTO
    v_existing_tx_id,
    v_existing_hash
  FROM public.ai_credit_transactions t
  WHERE t.idempotency_key = v_grant_key
  LIMIT 1;

  IF FOUND THEN
    IF v_existing_hash = v_clean_hash THEN
      RETURN QUERY SELECT
        'ALREADY_GRANTED'::TEXT,
        v_existing_tx_id,
        v_balance,
        v_plan_tier,
        v_monthly_allowance,
        v_total_consumed;
      RETURN;
    ELSE
      RETURN QUERY SELECT
        'IDEMPOTENCY_CONFLICT'::TEXT,
        v_existing_tx_id,
        v_balance,
        v_plan_tier,
        v_monthly_allowance,
        v_total_consumed;
      RETURN;
    END IF;
  END IF;

  -- 2.6 Calcular novo saldo e plano
  v_next_balance := v_balance + p_amount;
  v_next_plan := COALESCE(p_plan_tier, v_plan_tier);
  v_next_allowance := CASE
    WHEN v_next_plan = 'AGENCY' THEN 1200
    WHEN v_next_plan = 'PRO' THEN 300
    ELSE v_monthly_allowance
  END;

  -- 2.7 Inserir movimento imutável e actualizar carteira na mesma transacção atómica
  INSERT INTO public.ai_credit_transactions (
    user_id,
    delta_credits,
    operation,
    idempotency_key,
    metadata
  )
  VALUES (
    p_user_id,
    p_amount,
    'GRANT_' || p_grant_type,
    v_grant_key,
    COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object(
      'grantType', p_grant_type,
      'reason', v_clean_reason,
      'planTier', v_next_plan,
      'grantedBy', v_clean_granted_by,
      'sourceReference', NULLIF(v_clean_source_ref, ''),
      'requestHash', v_clean_hash,
      'idempotencyKey', v_clean_key
    )
  )
  RETURNING id INTO v_tx_id;

  UPDATE public.ai_credit_wallets
     SET plan_tier = v_next_plan,
         balance_credits = v_next_balance,
         monthly_allowance = v_next_allowance,
         updated_at = NOW()
   WHERE user_id = p_user_id;

  RETURN QUERY SELECT
    'GRANT_CREATED'::TEXT,
    v_tx_id,
    v_next_balance,
    v_next_plan,
    v_next_allowance,
    v_total_consumed;
END;
$$;

-- 3. Privilégios mínimos: apenas service_role pode executar a RPC
REVOKE ALL ON FUNCTION public.grant_ai_credits_atomic(
  UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.grant_ai_credits_atomic(
  UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) TO service_role;

COMMIT;
