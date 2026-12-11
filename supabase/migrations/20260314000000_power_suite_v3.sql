-- ==============================================================================
-- HOT-M PHASE 24: POWER SUITE V3
-- Dedicated Sales Pages (/p/[slug]) & Outbound Creator Webhooks
-- ==============================================================================

-- 1. DEDICATED PRODUCT SALES PAGES
CREATE TABLE IF NOT EXISTS public.product_sales_pages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
    creator_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    headline TEXT NOT NULL,
    subheadline TEXT,
    vsl_video_url TEXT,
    cta_text TEXT NOT NULL DEFAULT 'Garantir Meu Acesso Agora (Multicaixa)',
    accent_color VARCHAR(20) NOT NULL DEFAULT '#ea580c',
    guarantee_days INT NOT NULL DEFAULT 7,
    benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
    faq JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_sales_pages_product ON public.product_sales_pages(product_id);

ALTER TABLE public.product_sales_pages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view published sales pages" ON public.product_sales_pages;
CREATE POLICY "Public can view published sales pages"
    ON public.product_sales_pages FOR SELECT
    USING (is_published = TRUE OR auth.uid() = creator_id);

DROP POLICY IF EXISTS "Creators manage own sales pages" ON public.product_sales_pages;
CREATE POLICY "Creators manage own sales pages"
    ON public.product_sales_pages FOR ALL
    USING (auth.uid() = creator_id)
    WITH CHECK (auth.uid() = creator_id);

-- 2. OUTBOUND CREATOR WEBHOOKS (Zapier, Make, n8n, Telegram/WhatsApp Bots)
CREATE TABLE IF NOT EXISTS public.creator_webhooks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    creator_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    target_url TEXT NOT NULL,
    signing_secret TEXT NOT NULL,
    events TEXT[] NOT NULL DEFAULT ARRAY['order.paid', 'payment.pending', 'order.refunded'],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_status_code INT,
    last_triggered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creator_webhooks_product ON public.creator_webhooks(product_id);

ALTER TABLE public.creator_webhooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators manage own webhooks" ON public.creator_webhooks;
CREATE POLICY "Creators manage own webhooks"
    ON public.creator_webhooks FOR ALL
    USING (auth.uid() = creator_id)
    WITH CHECK (auth.uid() = creator_id);
