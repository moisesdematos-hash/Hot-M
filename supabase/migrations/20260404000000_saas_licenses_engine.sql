-- ============================================================================
-- HOT-M — Motor Nativo de Licenças SaaS (2026-04-04)
-- Idempotente, seguro para reexecução em produção Supabase.
-- Gera e valida chaves HOTM-XXXX-XXXX-XXXX automaticamente na compra/reembolso.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.saas_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_key TEXT NOT NULL UNIQUE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  buyer_email TEXT,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  entitlement_id UUID REFERENCES public.entitlements(id) ON DELETE SET NULL,
  plan_name TEXT NOT NULL DEFAULT 'Licença Padrão',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'REVOKED', 'EXPIRED')),
  max_activations INTEGER NOT NULL DEFAULT 1 CHECK (max_activations >= 1 AND max_activations <= 1000),
  activation_count INTEGER NOT NULL DEFAULT 0 CHECK (activation_count >= 0),
  activated_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoke_reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Garante idempotência: no máximo 1 licença automática por (order_id, product_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_saas_licenses_order_product
  ON public.saas_licenses (order_id, product_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_saas_licenses_product_created
  ON public.saas_licenses (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_saas_licenses_buyer_status
  ON public.saas_licenses (buyer_id, status);

CREATE INDEX IF NOT EXISTS idx_saas_licenses_creator
  ON public.saas_licenses (creator_id, created_at DESC);

ALTER TABLE public.saas_licenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Buyers can view own saas licenses" ON public.saas_licenses;
CREATE POLICY "Buyers can view own saas licenses"
  ON public.saas_licenses
  FOR SELECT
  USING (buyer_id = auth.uid());

DROP POLICY IF EXISTS "Creators can view own product saas licenses" ON public.saas_licenses;
DROP POLICY IF EXISTS "Creators manage own product saas licenses" ON public.saas_licenses;
CREATE POLICY "Creators manage own product saas licenses"
  ON public.saas_licenses
  FOR ALL
  USING (creator_id = auth.uid())
  WITH CHECK (creator_id = auth.uid());
