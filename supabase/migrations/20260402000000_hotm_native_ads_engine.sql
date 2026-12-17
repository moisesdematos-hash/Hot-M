-- ==============================================================================
-- HOT-M NATIVE ADS & B2B SPONSORED BANNERS ENGINE (Angola / CPLP)
-- Additive migration: zero impact on Ledger, Billing, or existing tables.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.hotm_ad_banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sponsor_name VARCHAR(120) NOT NULL,
    title VARCHAR(140) NOT NULL,
    subtitle VARCHAR(260),
    badge_text VARCHAR(60) NOT NULL DEFAULT 'PATROCINADO',
    cta_label VARCHAR(50) NOT NULL DEFAULT 'Saber Mais',
    target_url TEXT NOT NULL,
    image_url TEXT,
    bg_theme VARCHAR(24) NOT NULL DEFAULT 'ORANGE'
        CHECK (bg_theme IN ('ORANGE', 'EMERALD', 'INDIGO', 'AMBER', 'SLATE')),
    placement VARCHAR(32) NOT NULL DEFAULT 'HOTPLACE_HERO'
        CHECK (placement IN ('HOTPLACE_HERO', 'LIBRARY_BANNER', 'DASHBOARD_PARTNER')),
    price_aoa_minor BIGINT NOT NULL DEFAULT 0 CHECK (price_aoa_minor >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'AOA',
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'PAUSED', 'EXPIRED')),
    priority INTEGER NOT NULL DEFAULT 10,
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    impressions_count BIGINT NOT NULL DEFAULT 0 CHECK (impressions_count >= 0),
    clicks_count BIGINT NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
    created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hotm_ad_banners_active_placement
    ON public.hotm_ad_banners (placement, status, priority DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_hotm_ad_banners_schedule
    ON public.hotm_ad_banners (starts_at, expires_at);

ALTER TABLE public.hotm_ad_banners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active ad banners" ON public.hotm_ad_banners;
CREATE POLICY "Public can view active ad banners"
    ON public.hotm_ad_banners FOR SELECT
    USING (
        status = 'ACTIVE'
        AND starts_at <= NOW()
        AND (expires_at IS NULL OR expires_at > NOW())
    );

DROP POLICY IF EXISTS "Admins can manage all ad banners" ON public.hotm_ad_banners;
CREATE POLICY "Admins can manage all ad banners"
    ON public.hotm_ad_banners FOR ALL
    USING (public.current_user_is_admin_or_super())
    WITH CHECK (public.current_user_is_admin_or_super());

-- Contagem atómica de impressões e cliques (apenas service_role)
CREATE OR REPLACE FUNCTION public.track_hotm_ad_event(
    p_ad_id UUID,
    p_event_type TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_event_type = 'IMPRESSION' THEN
        UPDATE public.hotm_ad_banners
           SET impressions_count = impressions_count + 1,
               updated_at = NOW()
         WHERE id = p_ad_id
           AND status = 'ACTIVE'
           AND starts_at <= NOW()
           AND (expires_at IS NULL OR expires_at > NOW());
        RETURN FOUND;
    ELSIF p_event_type = 'CLICK' THEN
        UPDATE public.hotm_ad_banners
           SET clicks_count = clicks_count + 1,
               updated_at = NOW()
         WHERE id = p_ad_id
           AND status = 'ACTIVE'
           AND starts_at <= NOW()
           AND (expires_at IS NULL OR expires_at > NOW());
        RETURN FOUND;
    END IF;
    RETURN FALSE;
END;
$$;

REVOKE ALL ON FUNCTION public.track_hotm_ad_event(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_hotm_ad_event(UUID, TEXT) TO service_role;
