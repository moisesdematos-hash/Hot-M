-- ============================================================================
-- HOT-M — Suite Completa de 12 Automações (2026-04-05)
-- Idempotente, seguro para reexecução em produção Supabase.
-- Referencia exclusivamente tabelas canónicas (public.user_profiles, public.products).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.automation_rules (
  creator_id UUID PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  cart_recovery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  cart_recovery_coupon_pct INTEGER NOT NULL DEFAULT 10 CHECK (cart_recovery_coupon_pct >= 0 AND cart_recovery_coupon_pct <= 80),
  post_sale_sequence_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  license_expiry_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ai_launch_kit_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  weekly_digest_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ai_support_triage_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  realtime_sale_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  telegram_bot_token TEXT,
  telegram_chat_id TEXT,
  whatsapp_alert_phone TEXT,
  flash_deals_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  affiliate_tiers_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  lms_auto_certificate_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  anti_abuse_radar_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ads_auto_manage_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.automation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  automation_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'WARNING', 'ERROR')),
  items_processed INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_automation_runs_creator_created
  ON public.automation_runs (creator_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.flash_deal_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Promoção Relâmpago',
  discount_percent INTEGER NOT NULL CHECK (discount_percent >= 1 AND discount_percent <= 90),
  coupon_code TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'ACTIVE', 'ENDED', 'CANCELED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flash_deals_creator_status
  ON public.flash_deal_schedules (creator_id, status, ends_at);

CREATE TABLE IF NOT EXISTS public.affiliate_tier_rules (
  creator_id UUID PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  bronze_min_sales INTEGER NOT NULL DEFAULT 0,
  bronze_pct INTEGER NOT NULL DEFAULT 30 CHECK (bronze_pct >= 5 AND bronze_pct <= 80),
  silver_min_sales INTEGER NOT NULL DEFAULT 10,
  silver_pct INTEGER NOT NULL DEFAULT 40 CHECK (silver_pct >= 5 AND silver_pct <= 80),
  gold_min_sales INTEGER NOT NULL DEFAULT 25,
  gold_pct INTEGER NOT NULL DEFAULT 50 CHECK (gold_pct >= 5 AND gold_pct <= 85),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flash_deal_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_tier_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators manage own automation rules" ON public.automation_rules;
CREATE POLICY "Creators manage own automation rules"
  ON public.automation_rules FOR ALL
  USING (creator_id = auth.uid())
  WITH CHECK (creator_id = auth.uid());

DROP POLICY IF EXISTS "Creators view own automation runs" ON public.automation_runs;
CREATE POLICY "Creators view own automation runs"
  ON public.automation_runs FOR SELECT
  USING (creator_id = auth.uid());

DROP POLICY IF EXISTS "Creators manage own flash deals" ON public.flash_deal_schedules;
CREATE POLICY "Creators manage own flash deals"
  ON public.flash_deal_schedules FOR ALL
  USING (creator_id = auth.uid())
  WITH CHECK (creator_id = auth.uid());

DROP POLICY IF EXISTS "Creators manage own affiliate tier rules" ON public.affiliate_tier_rules;
CREATE POLICY "Creators manage own affiliate tier rules"
  ON public.affiliate_tier_rules FOR ALL
  USING (creator_id = auth.uid())
  WITH CHECK (creator_id = auth.uid());
