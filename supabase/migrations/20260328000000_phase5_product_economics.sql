-- ==============================================================================
-- HOT-M V2 — FASE 5: PRODUCT ECONOMICS (CUSTOS REAIS DE IA, TARIFÁRIOS & MARGEM)
-- Dependências:
--   - 20260301000000_canonical_schema.sql (user_profiles, products, user_roles)
--   - 20260306000000_exchange_rates.sql (exchange_rates)
--   - 20260316000000_whiteboard_studio_projects.sql (whiteboard_projects)
--   - 20260322000000_ai_studio_credits.sql (ai_credit_transactions)
--   - 20260325000000_phase1_project_hub.sql (opcional: evolução whiteboard_projects)
-- NÃO altera o ledger financeiro, saldos, checkout, pagamentos nem preços de créditos.
-- NÃO atribui artificialmente product_id a operações históricas antigas.
-- ==============================================================================

BEGIN;

-- 1. Pré-validações estruturais obrigatórias
DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.user_profiles não existe.';
  END IF;
  IF to_regclass('public.products') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.products não existe.';
  END IF;
  IF to_regclass('public.whiteboard_projects') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.whiteboard_projects não existe.';
  END IF;
  IF to_regclass('public.ai_credit_transactions') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.ai_credit_transactions não existe.';
  END IF;
  IF to_regclass('public.exchange_rates') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.exchange_rates não existe.';
  END IF;
END $$;

-- 2. Rastreabilidade aditiva em public.ai_credit_transactions (registos antigos ficam NULL)
ALTER TABLE public.ai_credit_transactions
  ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.whiteboard_projects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ai_credit_tx_user_product
  ON public.ai_credit_transactions(user_id, product_id, created_at DESC)
  WHERE product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_credit_tx_user_project
  ON public.ai_credit_transactions(user_id, project_id, created_at DESC)
  WHERE project_id IS NOT NULL;

-- 3. Tarifários versionados históricos de fornecedores de IA
CREATE TABLE IF NOT EXISTS public.ai_provider_rate_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(32) NOT NULL,
  model_id VARCHAR(120) NOT NULL,
  operation_type VARCHAR(40) NOT NULL,
  tariff_version VARCHAR(32) NOT NULL,
  unit_type VARCHAR(24) NOT NULL DEFAULT 'TOKENS_1M'
    CHECK (unit_type IN ('TOKENS_1M', 'MINUTE', 'IMAGE', 'REQUEST')),
  input_rate_micros BIGINT CHECK (input_rate_micros IS NULL OR input_rate_micros >= 0),
  output_rate_micros BIGINT CHECK (output_rate_micros IS NULL OR output_rate_micros >= 0),
  unit_rate_micros BIGINT CHECK (unit_rate_micros IS NULL OR unit_rate_micros >= 0),
  provider_currency VARCHAR(3) NOT NULL DEFAULT 'USD'
    CHECK (provider_currency IN ('USD', 'EUR', 'AOA', 'BRL')),
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_to TIMESTAMPTZ,
  source_reference TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, model_id, operation_type, tariff_version)
);

CREATE INDEX IF NOT EXISTS idx_ai_rate_cards_lookup
  ON public.ai_provider_rate_cards(provider, model_id, operation_type, effective_from DESC);

ALTER TABLE public.ai_provider_rate_cards ENABLE ROW LEVEL SECURITY;

-- Tarifários privados de fornecedores visíveis apenas a ADMIN / SUPER_ADMIN / FINANCE
DROP POLICY IF EXISTS "ai_rate_cards_admin_read" ON public.ai_provider_rate_cards;
CREATE POLICY "ai_rate_cards_admin_read"
  ON public.ai_provider_rate_cards
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN', 'FINANCE')
    )
  );

-- 4. Eventos analíticos de utilização e custo de IA (separados do ledger financeiro)
CREATE TABLE IF NOT EXISTS public.ai_usage_cost_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.whiteboard_projects(id) ON DELETE SET NULL,
  credit_transaction_id UUID REFERENCES public.ai_credit_transactions(id) ON DELETE SET NULL,
  rate_card_id UUID REFERENCES public.ai_provider_rate_cards(id) ON DELETE SET NULL,
  provider VARCHAR(32) NOT NULL,
  model_id VARCHAR(120) NOT NULL,
  operation_type VARCHAR(40) NOT NULL,
  input_tokens INTEGER CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens INTEGER CHECK (output_tokens IS NULL OR output_tokens >= 0),
  duration_seconds NUMERIC(10, 2) CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  images_count INTEGER CHECK (images_count IS NULL OR images_count >= 0),
  credits_consumed INTEGER NOT NULL DEFAULT 0 CHECK (credits_consumed >= 0),
  cost_status VARCHAR(16) NOT NULL
    CHECK (cost_status IN ('ACTUAL', 'ESTIMATED', 'UNAVAILABLE')),
  tariff_version VARCHAR(32),
  provider_currency VARCHAR(3)
    CHECK (provider_currency IS NULL OR provider_currency IN ('USD', 'EUR', 'AOA', 'BRL')),
  provider_cost_micros BIGINT CHECK (provider_cost_micros IS NULL OR provider_cost_micros >= 0),
  exchange_rate NUMERIC(14, 6) CHECK (exchange_rate IS NULL OR exchange_rate > 0),
  exchange_rate_date TIMESTAMPTZ,
  reference_currency VARCHAR(3) NOT NULL DEFAULT 'AOA'
    CHECK (reference_currency IN ('AOA', 'USD', 'EUR', 'BRL')),
  cost_reference_minor BIGINT CHECK (cost_reference_minor IS NULL OR cost_reference_minor >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_cost_events_user_product
  ON public.ai_usage_cost_events(user_id, product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_cost_events_project
  ON public.ai_usage_cost_events(user_id, project_id, created_at DESC)
  WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_cost_events_provider_model
  ON public.ai_usage_cost_events(provider, model_id, created_at DESC);

ALTER TABLE public.ai_usage_cost_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_cost_events_select_own_or_admin" ON public.ai_usage_cost_events;
CREATE POLICY "ai_cost_events_select_own_or_admin"
  ON public.ai_usage_cost_events
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN', 'FINANCE')
    )
  );

COMMIT;

-- ==============================================================================
-- ESTRATÉGIA DE ROLLBACK (executar manualmente apenas se necessário):
--   BEGIN;
--   DROP TABLE IF EXISTS public.ai_usage_cost_events;
--   DROP TABLE IF EXISTS public.ai_provider_rate_cards;
--   ALTER TABLE public.ai_credit_transactions
--     DROP COLUMN IF EXISTS product_id,
--     DROP COLUMN IF EXISTS project_id;
--   COMMIT;
-- ==============================================================================
