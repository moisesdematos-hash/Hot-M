-- ==============================================================================
-- HOT-M — ETAPA 8.2 · MOMENTO 3 · LOTE M · SUBFASE M1
-- ATOMICIDADE, IDEMPOTÊNCIA E COMPENSAÇÃO DE CRÉDITOS IA (ESTRATÉGIA A)
--
-- Dependências verificadas:
--   - 20260301000000_canonical_schema.sql (user_profiles, products)
--   - 20260316000000_whiteboard_studio_projects.sql (whiteboard_projects)
--   - 20260322000000_ai_studio_credits.sql (ai_credit_wallets, ai_credit_transactions)
--   - 20260328000000_phase5_product_economics.sql (product_id/project_id em ai_credit_transactions)
--
-- REGRAS:
--   - 100% aditiva; NÃO altera ledger_accounts, ledger_transactions nem ledger_entries.
--   - NÃO modifica movimentos financeiros antigos (trigger de imutabilidade incluído).
--   - Privilégios mínimos: execução das RPCs restrita exclusivamente a service_role.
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

-- 2. Imutabilidade de public.ai_credit_transactions (nunca alterar ou apagar movimentos antigos)
CREATE OR REPLACE FUNCTION public.prevent_ai_credit_tx_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_CREDIT_TRANSACTION: movimentos em ai_credit_transactions são imutáveis (operação % bloqueada).', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_ai_credit_tx_mutation ON public.ai_credit_transactions;
CREATE TRIGGER trg_prevent_ai_credit_tx_mutation
  BEFORE UPDATE OR DELETE ON public.ai_credit_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_ai_credit_tx_mutation();

-- 3. Tabela persistente de controlo idempotente de operações de créditos IA
CREATE TABLE IF NOT EXISTS public.ai_credit_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  operation TEXT NOT NULL CHECK (char_length(trim(operation)) > 0),
  idempotency_key TEXT NOT NULL CHECK (char_length(trim(idempotency_key)) > 0),
  request_hash TEXT NOT NULL CHECK (char_length(trim(request_hash)) > 0),
  status TEXT NOT NULL DEFAULT 'RECEIVED'
    CHECK (status IN (
      'RECEIVED',
      'DEBITED',
      'PROCESSING',
      'SUCCEEDED',
      'COMPENSATED',
      'FAILED',
      'UNKNOWN',
      'RECONCILIATION_REQUIRED'
    )),
  credits_cost INTEGER NOT NULL CHECK (credits_cost >= 0),
  debit_transaction_id UUID REFERENCES public.ai_credit_transactions(id) ON DELETE RESTRICT,
  compensation_transaction_id UUID REFERENCES public.ai_credit_transactions(id) ON DELETE RESTRICT,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.whiteboard_projects(id) ON DELETE SET NULL,
  result_payload JSONB,
  error_code TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT uq_ai_credit_operations_user_op_key UNIQUE (user_id, operation, idempotency_key),
  CONSTRAINT uq_ai_credit_operations_debit_tx UNIQUE (debit_transaction_id),
  CONSTRAINT uq_ai_credit_operations_comp_tx UNIQUE (compensation_transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_credit_ops_user_created
  ON public.ai_credit_operations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_credit_ops_reconciliation
  ON public.ai_credit_operations (status, updated_at DESC)
  WHERE status IN ('PROCESSING', 'UNKNOWN', 'RECONCILIATION_REQUIRED');

ALTER TABLE public.ai_credit_operations ENABLE ROW LEVEL SECURITY;

-- Garantir ON DELETE RESTRICT em ambientes onde a tabela já existia com CASCADE
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'ai_credit_operations_user_id_fkey'
       AND conrelid = 'public.ai_credit_operations'::regclass
       AND confdeltype <> 'r'
  ) THEN
    ALTER TABLE public.ai_credit_operations
      DROP CONSTRAINT ai_credit_operations_user_id_fkey;
    ALTER TABLE public.ai_credit_operations
      ADD CONSTRAINT ai_credit_operations_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.user_profiles(id) ON DELETE RESTRICT;
  END IF;
END $$;

DROP POLICY IF EXISTS "Users read own ai credit operations" ON public.ai_credit_operations;
CREATE POLICY "Users read own ai credit operations"
  ON public.ai_credit_operations FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 4. RPC 1: Débito atómico e idempotente (SELECT ... FOR UPDATE)
CREATE OR REPLACE FUNCTION public.consume_ai_credits_atomic(
  p_user_id UUID,
  p_operation TEXT,
  p_cost INTEGER,
  p_idempotency_key TEXT,
  p_request_hash TEXT,
  p_product_id UUID DEFAULT NULL,
  p_project_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  outcome TEXT,
  operation_id UUID,
  operation_status TEXT,
  debit_transaction_id UUID,
  balance_credits INTEGER,
  total_consumed INTEGER,
  result_payload JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_balance INTEGER;
  v_total_consumed INTEGER;
  v_existing public.ai_credit_operations%ROWTYPE;
  v_debit_key TEXT;
  v_tx_id UUID;
  v_op_id UUID;
BEGIN
  -- Validação estrita de entrada (nunca aceitar custo <= 0 ou campos vazios)
  IF p_user_id IS NULL
     OR p_operation IS NULL OR char_length(trim(p_operation)) = 0
     OR p_cost IS NULL OR p_cost <= 0
     OR p_idempotency_key IS NULL OR char_length(trim(p_idempotency_key)) = 0
     OR p_request_hash IS NULL OR char_length(trim(p_request_hash)) = 0
  THEN
    RETURN QUERY SELECT 'INVALID_REQUEST'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID, NULL::INTEGER, NULL::INTEGER, NULL::JSONB;
    RETURN;
  END IF;

  -- Garantir existência da carteira e bloquear linha do utilizador (serialização sem deadlock)
  INSERT INTO public.ai_credit_wallets (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT w.balance_credits, w.total_consumed
    INTO v_balance, v_total_consumed
    FROM public.ai_credit_wallets w
   WHERE w.user_id = p_user_id
     FOR UPDATE;

  -- Verificar idempotência para (user_id, operation, idempotency_key)
  SELECT *
    INTO v_existing
    FROM public.ai_credit_operations o
   WHERE o.user_id = p_user_id
     AND o.operation = trim(p_operation)
     AND o.idempotency_key = trim(p_idempotency_key)
     FOR UPDATE;

  IF FOUND THEN
    IF v_existing.request_hash <> trim(p_request_hash) THEN
      RETURN QUERY SELECT
        'IDEMPOTENCY_CONFLICT'::TEXT,
        v_existing.id,
        v_existing.status,
        v_existing.debit_transaction_id,
        v_balance,
        v_total_consumed,
        NULL::JSONB;
      RETURN;
    END IF;

    RETURN QUERY SELECT
      'ALREADY_EXISTS'::TEXT,
      v_existing.id,
      v_existing.status,
      v_existing.debit_transaction_id,
      v_balance,
      v_total_consumed,
      v_existing.result_payload;
    RETURN;
  END IF;

  -- Validar saldo suficiente
  IF v_balance < p_cost THEN
    RETURN QUERY SELECT
      'INSUFFICIENT_CREDITS'::TEXT,
      NULL::UUID,
      NULL::TEXT,
      NULL::UUID,
      v_balance,
      v_total_consumed,
      NULL::JSONB;
    RETURN;
  END IF;

  -- Débito atómico: movimento imutável + actualização de carteira + registo da operação
  v_debit_key := 'debit:' || p_user_id::TEXT || ':' || trim(p_operation) || ':' || trim(p_idempotency_key);

  INSERT INTO public.ai_credit_transactions (
    user_id,
    delta_credits,
    operation,
    idempotency_key,
    product_id,
    project_id,
    metadata
  )
  VALUES (
    p_user_id,
    -p_cost,
    trim(p_operation),
    v_debit_key,
    p_product_id,
    p_project_id,
    COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object(
      'idempotencyKey', trim(p_idempotency_key),
      'requestHash', trim(p_request_hash)
    )
  )
  RETURNING id INTO v_tx_id;

  UPDATE public.ai_credit_wallets
     SET balance_credits = public.ai_credit_wallets.balance_credits - p_cost,
         total_consumed = public.ai_credit_wallets.total_consumed + p_cost,
         updated_at = NOW()
   WHERE user_id = p_user_id
  RETURNING public.ai_credit_wallets.balance_credits, public.ai_credit_wallets.total_consumed
       INTO v_balance, v_total_consumed;

  INSERT INTO public.ai_credit_operations (
    user_id,
    operation,
    idempotency_key,
    request_hash,
    status,
    credits_cost,
    debit_transaction_id,
    product_id,
    project_id,
    metadata
  )
  VALUES (
    p_user_id,
    trim(p_operation),
    trim(p_idempotency_key),
    trim(p_request_hash),
    'DEBITED',
    p_cost,
    v_tx_id,
    p_product_id,
    p_project_id,
    COALESCE(p_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_op_id;

  RETURN QUERY SELECT
    'DEBIT_CREATED'::TEXT,
    v_op_id,
    'DEBITED'::TEXT,
    v_tx_id,
    v_balance,
    v_total_consumed,
    NULL::JSONB;
END;
$$;

-- 5. RPC 2: Compensação atómica e idempotente com allowlist estrita de estados
DROP FUNCTION IF EXISTS public.compensate_ai_credits_atomic(UUID, TEXT, TEXT, TEXT, JSONB);

CREATE OR REPLACE FUNCTION public.compensate_ai_credits_atomic(
  p_user_id UUID,
  p_operation TEXT,
  p_idempotency_key TEXT,
  p_reason TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_reconciled BOOLEAN DEFAULT FALSE,
  p_reconciled_by UUID DEFAULT NULL,
  p_reconciliation_note TEXT DEFAULT NULL
)
RETURNS TABLE (
  outcome TEXT,
  operation_id UUID,
  operation_status TEXT,
  compensation_transaction_id UUID,
  balance_credits INTEGER,
  total_consumed INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_balance INTEGER;
  v_total_consumed INTEGER;
  v_op public.ai_credit_operations%ROWTYPE;
  v_debit_delta INTEGER;
  v_refund_amount INTEGER;
  v_comp_key TEXT;
  v_comp_tx_id UUID;
BEGIN
  IF p_user_id IS NULL
     OR p_operation IS NULL OR char_length(trim(p_operation)) = 0
     OR p_idempotency_key IS NULL OR char_length(trim(p_idempotency_key)) = 0
     OR p_reason IS NULL OR char_length(trim(p_reason)) = 0
  THEN
    RETURN QUERY SELECT 'INVALID_REQUEST'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  -- Bloquear carteira PRIMEIRO (mesma ordem de lock de consume_ai_credits_atomic -> sem deadlocks)
  SELECT w.balance_credits, w.total_consumed
    INTO v_balance, v_total_consumed
    FROM public.ai_credit_wallets w
   WHERE w.user_id = p_user_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'DEBIT_NOT_FOUND'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID, NULL::INTEGER, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT *
    INTO v_op
    FROM public.ai_credit_operations o
   WHERE o.user_id = p_user_id
     AND o.operation = trim(p_operation)
     AND o.idempotency_key = trim(p_idempotency_key)
     FOR UPDATE;

  IF NOT FOUND OR v_op.debit_transaction_id IS NULL THEN
    RETURN QUERY SELECT 'DEBIT_NOT_FOUND'::TEXT, NULL::UUID, NULL::TEXT, NULL::UUID, v_balance, v_total_consumed;
    RETURN;
  END IF;

  -- Idempotência: nunca compensar duas vezes
  IF v_op.status = 'COMPENSATED' OR v_op.compensation_transaction_id IS NOT NULL THEN
    RETURN QUERY SELECT
      'ALREADY_COMPENSATED'::TEXT,
      v_op.id,
      v_op.status,
      v_op.compensation_transaction_id,
      v_balance,
      v_total_consumed;
    RETURN;
  END IF;

  -- Allowlist estrita de elegibilidade:
  -- 1) FAILED: elegível para compensação automática ou reconciliada
  -- 2) RECONCILIATION_REQUIRED: elegível APENAS com p_reconciled=TRUE + operador + nota auditável
  -- 3) RECEIVED, DEBITED, PROCESSING, SUCCEEDED, UNKNOWN: NUNCA elegíveis (NOT_ELIGIBLE)
  IF v_op.status = 'FAILED' THEN
    NULL;
  ELSIF v_op.status = 'RECONCILIATION_REQUIRED' THEN
    IF NOT COALESCE(p_reconciled, FALSE)
       OR p_reconciled_by IS NULL
       OR p_reconciliation_note IS NULL
       OR char_length(trim(p_reconciliation_note)) < 5
    THEN
      RETURN QUERY SELECT
        'RECONCILIATION_REQUIRED'::TEXT,
        v_op.id,
        v_op.status,
        NULL::UUID,
        v_balance,
        v_total_consumed;
      RETURN;
    END IF;
  ELSE
    RETURN QUERY SELECT
      'NOT_ELIGIBLE'::TEXT,
      v_op.id,
      v_op.status,
      NULL::UUID,
      v_balance,
      v_total_consumed;
    RETURN;
  END IF;

  -- Validar débito original imutável (valor da compensação = ABS(delta_credits) original)
  SELECT t.delta_credits
    INTO v_debit_delta
    FROM public.ai_credit_transactions t
   WHERE t.id = v_op.debit_transaction_id
     AND t.user_id = p_user_id
     AND t.delta_credits < 0;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'DEBIT_NOT_FOUND'::TEXT, v_op.id, v_op.status, NULL::UUID, v_balance, v_total_consumed;
    RETURN;
  END IF;

  v_refund_amount := ABS(v_debit_delta);
  IF v_refund_amount <= 0 OR v_refund_amount <> v_op.credits_cost THEN
    RAISE EXCEPTION 'COMPENSATION_INTEGRITY_ERROR: divergência entre débito original (%) e custo registado (%).', v_refund_amount, v_op.credits_cost;
  END IF;

  v_comp_key := 'compensate:' || p_user_id::TEXT || ':' || trim(p_operation) || ':' || trim(p_idempotency_key);

  INSERT INTO public.ai_credit_transactions (
    user_id,
    delta_credits,
    operation,
    idempotency_key,
    product_id,
    project_id,
    metadata
  )
  VALUES (
    p_user_id,
    v_refund_amount,
    'COMPENSATION_' || trim(p_operation),
    v_comp_key,
    v_op.product_id,
    v_op.project_id,
    COALESCE(p_metadata, '{}'::jsonb) || jsonb_build_object(
      'originalDebitTransactionId', v_op.debit_transaction_id,
      'originalIdempotencyKey', trim(p_idempotency_key),
      'reason', trim(p_reason),
      'reconciled', COALESCE(p_reconciled, FALSE),
      'reconciledBy', p_reconciled_by,
      'reconciliationNote', CASE WHEN p_reconciliation_note IS NOT NULL THEN trim(p_reconciliation_note) ELSE NULL END
    )
  )
  RETURNING id INTO v_comp_tx_id;

  UPDATE public.ai_credit_wallets
     SET balance_credits = public.ai_credit_wallets.balance_credits + v_refund_amount,
         total_consumed = GREATEST(0, public.ai_credit_wallets.total_consumed - v_refund_amount),
         updated_at = NOW()
   WHERE user_id = p_user_id
  RETURNING public.ai_credit_wallets.balance_credits, public.ai_credit_wallets.total_consumed
       INTO v_balance, v_total_consumed;

  UPDATE public.ai_credit_operations
     SET status = 'COMPENSATED',
         compensation_transaction_id = v_comp_tx_id,
         error_code = trim(p_reason),
         updated_at = NOW(),
         completed_at = NOW()
   WHERE id = v_op.id;

  RETURN QUERY SELECT
    'COMPENSATED'::TEXT,
    v_op.id,
    'COMPENSATED'::TEXT,
    v_comp_tx_id,
    v_balance,
    v_total_consumed;
END;
$$;

-- 6. RPC 3: Transições controladas de estado da operação (máquina de estados)
CREATE OR REPLACE FUNCTION public.transition_ai_credit_operation_state(
  p_operation_id UUID,
  p_user_id UUID,
  p_next_status TEXT,
  p_result_payload JSONB DEFAULT NULL,
  p_error_code TEXT DEFAULT NULL
)
RETURNS TABLE (
  outcome TEXT,
  operation_id UUID,
  previous_status TEXT,
  current_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_op public.ai_credit_operations%ROWTYPE;
  v_allowed BOOLEAN := FALSE;
BEGIN
  IF p_operation_id IS NULL OR p_user_id IS NULL OR p_next_status IS NULL THEN
    RETURN QUERY SELECT 'INVALID_REQUEST'::TEXT, p_operation_id, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  SELECT *
    INTO v_op
    FROM public.ai_credit_operations o
   WHERE o.id = p_operation_id
     AND o.user_id = p_user_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'NOT_FOUND'::TEXT, p_operation_id, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  -- Validar transições permitidas pela Especificação v1.0 (Secção 5 + Correcção M1)
  IF (v_op.status = 'RECEIVED'                AND p_next_status = 'DEBITED')
     OR (v_op.status = 'DEBITED'              AND p_next_status IN ('PROCESSING', 'FAILED'))
     OR (v_op.status = 'PROCESSING'           AND p_next_status IN ('SUCCEEDED', 'FAILED', 'UNKNOWN'))
     OR (v_op.status = 'UNKNOWN'              AND p_next_status IN ('SUCCEEDED', 'RECONCILIATION_REQUIRED'))
     OR (v_op.status = 'RECONCILIATION_REQUIRED' AND p_next_status = 'SUCCEEDED')
  THEN
    v_allowed := TRUE;
  END IF;

  IF NOT v_allowed THEN
    RETURN QUERY SELECT 'INVALID_TRANSITION'::TEXT, v_op.id, v_op.status, v_op.status;
    RETURN;
  END IF;

  UPDATE public.ai_credit_operations
     SET status = p_next_status,
         result_payload = COALESCE(p_result_payload, result_payload),
         error_code = COALESCE(p_error_code, error_code),
         updated_at = NOW(),
         completed_at = CASE WHEN p_next_status IN ('SUCCEEDED', 'FAILED') THEN NOW() ELSE completed_at END
   WHERE id = v_op.id;

  RETURN QUERY SELECT 'TRANSITIONED'::TEXT, v_op.id, v_op.status, p_next_status;
END;
$$;

-- 7. Privilégios mínimos: apenas service_role (e postgres owner) pode executar as RPCs
REVOKE ALL ON FUNCTION public.consume_ai_credits_atomic(UUID, TEXT, INTEGER, TEXT, TEXT, UUID, UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_credits_atomic(UUID, TEXT, INTEGER, TEXT, TEXT, UUID, UUID, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.compensate_ai_credits_atomic(UUID, TEXT, TEXT, TEXT, JSONB, BOOLEAN, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compensate_ai_credits_atomic(UUID, TEXT, TEXT, TEXT, JSONB, BOOLEAN, UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.transition_ai_credit_operation_state(UUID, UUID, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_ai_credit_operation_state(UUID, UUID, TEXT, JSONB, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.prevent_ai_credit_tx_mutation() FROM PUBLIC, anon, authenticated;

COMMIT;
