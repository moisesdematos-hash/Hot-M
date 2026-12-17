-- ==============================================================================
-- HOT-M V2 — FASE 3: ASSISTENTE HOT-M (CONFIRMAÇÃO HUMANA & IDEMPOTÊNCIA)
-- Cria public.assistant_action_confirmations para controlar execuções no
-- MODO EXECUTAR com pré-visualização, confirmação explícita, expiração e
-- proteção contra repetição (replay).
-- NÃO altera ledger financeiro, checkout, pagamentos ou user_roles.
-- ==============================================================================

BEGIN;

-- 1. Pré-validações estruturais obrigatórias
DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.user_profiles não existe.';
  END IF;
  IF to_regclass('public.agent_mission_history') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.agent_mission_history não existe.';
  END IF;
  IF to_regclass('public.audit_logs') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.audit_logs não existe.';
  END IF;
END $$;

-- 2. Tabela de confirmações humanas e idempotência de ações do Assistente
CREATE TABLE IF NOT EXISTS public.assistant_action_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  agent_id VARCHAR(64) NOT NULL,
  action_type VARCHAR(64) NOT NULL
    CHECK (action_type IN ('CREATE_COUPON', 'APPLY_SALES_PAGE_COPY', 'ENABLE_AFFILIATE_PROGRAM')),
  idempotency_key TEXT NOT NULL UNIQUE,
  proposed_payload JSONB NOT NULL,
  preview_summary TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'CONFIRMED', 'EXECUTED', 'EXPIRED', 'REJECTED', 'FAILED')),
  execution_result JSONB,
  error_message TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  confirmed_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assistant_confirm_user
  ON public.assistant_action_confirmations(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assistant_confirm_status_expires
  ON public.assistant_action_confirmations(status, expires_at)
  WHERE status = 'PENDING';

-- 3. Políticas RLS estritas
ALTER TABLE public.assistant_action_confirmations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "assistant_confirm_select_own_or_admin" ON public.assistant_action_confirmations;
CREATE POLICY "assistant_confirm_select_own_or_admin"
  ON public.assistant_action_confirmations
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

DROP POLICY IF EXISTS "assistant_confirm_insert_own" ON public.assistant_action_confirmations;
CREATE POLICY "assistant_confirm_insert_own"
  ON public.assistant_action_confirmations
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "assistant_confirm_update_own" ON public.assistant_action_confirmations;
CREATE POLICY "assistant_confirm_update_own"
  ON public.assistant_action_confirmations
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

COMMIT;

-- ==============================================================================
-- ESTRATÉGIA DE ROLLBACK (executar manualmente apenas se necessário):
--   BEGIN;
--   DROP TABLE IF EXISTS public.assistant_action_confirmations;
--   COMMIT;
-- ==============================================================================
