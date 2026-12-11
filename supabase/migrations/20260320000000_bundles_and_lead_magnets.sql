-- ==============================================================================
-- HOT-M: COMBOS (BUNDLES) + ISCAS DIGITAIS GRATUITAS (LEAD MAGNETS 0 KZ)
-- 1. Permite preços de 0 Kz (Lead Magnets gratuitos) em prices, orders e order_items.
-- 2. Cria tabela public.product_bundles para associar múltiplos produtos num combo.
-- 3. Insere 2 Combos Flagship (10 Países + Empreendedor Pro) e 2 Iscas Gratuitas.
-- ==============================================================================

-- 1. Permitir produtos gratuitos (0 Kz) nas constraints
ALTER TABLE public.prices DROP CONSTRAINT IF EXISTS prices_amount_minor_check;
ALTER TABLE public.prices ADD CONSTRAINT prices_amount_minor_check CHECK (amount_minor >= 0);

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_total_amount_minor_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_total_amount_minor_check CHECK (total_amount_minor >= 0);

ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_unit_amount_minor_check;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_unit_amount_minor_check CHECK (unit_amount_minor >= 0);

-- 2. Tabela de Combos / Pacotes (Bundles)
CREATE TABLE IF NOT EXISTS public.product_bundles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bundle_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    included_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(bundle_product_id, included_product_id)
);

CREATE INDEX IF NOT EXISTS idx_product_bundles_parent ON public.product_bundles(bundle_product_id);
ALTER TABLE public.product_bundles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read product bundles" ON public.product_bundles;
CREATE POLICY "Public read product bundles"
    ON public.product_bundles FOR SELECT
    USING (true);

-- 3. Seed: 2 Combos Flagship + 2 Iscas Digitais Gratuitas (0 Kz)
DO $$
DECLARE
    v_creator_id UUID;
    v_offer_id UUID;
BEGIN
    SELECT id INTO v_creator_id FROM public.user_profiles WHERE email = 'moisesdematos@gmail.com' LIMIT 1;
    IF v_creator_id IS NULL THEN
        SELECT id INTO v_creator_id FROM public.user_profiles ORDER BY created_at ASC LIMIT 1;
    END IF;
    IF v_creator_id IS NULL THEN
        RAISE EXCEPTION 'Nenhum utilizador encontrado em public.user_profiles.';
    END IF;

    -- ==========================================================================
    -- COMBO 1: Coleção Completa Gastronomia Mundial — 10 Países (49.000 Kz — 60% OFF)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'd0000001-0000-0000-0000-000000000001', v_creator_id,
        '[COMBO 10 EM 1] Coleção Completa Gastronomia Mundial (10 Países)',
        'combo-gastronomia-mundial-10-paises',
        'Leve TODOS os 10 E-books de Receitas Internacionais (Angola, Portugal, Rússia, China, Brasil, Cabo Verde, USA, África do Sul, Moçambique e Inglaterra) com mais de 60% de desconto! Mais de 320 receitas testadas.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'd0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('d0000001-0000-0000-0000-000000000001', 'Pacote 10 E-books (60% OFF)', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 4900000, TRUE), (v_offer_id, 'USD', 5500, TRUE);
    END IF;

    INSERT INTO public.product_bundles (bundle_product_id, included_product_id)
    SELECT 'd0000001-0000-0000-0000-000000000001', p.id
    FROM public.products p
    WHERE p.slug LIKE 'ebook-receitas-%'
    ON CONFLICT (bundle_product_id, included_product_id) DO NOTHING;

    -- ==========================================================================
    -- COMBO 2: Pacote Empreendedor Digital Angola Pro (79.000 Kz — 55% OFF)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'd0000001-0000-0000-0000-000000000002', v_creator_id,
        '[COMBO PRO] Pacote Empreendedor Digital Angola (IA + Tráfego + WhatsApp + SaaS)',
        'combo-empreendedor-digital-angola-pro',
        'Acesso combinado ao Mestrado em Tráfego Pago, IA para Negócios, 50 Scripts WhatsApp, 100 Prompts de IA e licença inicial dos SaaS KwanzaFlow + ZapVenda AI com 55% de economia.',
        'COURSE', 'PUBLISHED',
        'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'd0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('d0000001-0000-0000-0000-000000000002', 'Pacote Empreendedor Pro (55% OFF)', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 7900000, TRUE), (v_offer_id, 'USD', 8900, TRUE);
    END IF;

    INSERT INTO public.product_bundles (bundle_product_id, included_product_id)
    SELECT 'd0000001-0000-0000-0000-000000000002', p.id
    FROM public.products p
    WHERE p.id IN (
        'a0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000006',
        'c0000001-0000-0000-0000-000000000001',
        'c0000001-0000-0000-0000-000000000002'
    )
    ON CONFLICT (bundle_product_id, included_product_id) DO NOTHING;

    -- ==========================================================================
    -- ISCA GRATUITA 1: Mini-Guia Anti-Fraude Multicaixa Express (0 Kz — GRÁTIS)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'd0000002-0000-0000-0000-000000000001', v_creator_id,
        '[GRÁTIS] Mini-Guia Anti-Fraude & Proteção no Multicaixa Express',
        'gratis-mini-guia-antifraude-multicaixa',
        'Baixe gratuitamente o guia essencial com 10 regras de ouro para blindar a sua conta Multicaixa Express, WhatsApp e cartões contra burlas digitais em Angola.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'd0000002-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('d0000002-0000-0000-0000-000000000001', 'Acesso Gratuito (0 Kz)', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 0, TRUE), (v_offer_id, 'USD', 0, TRUE);
    END IF;

    -- ==========================================================================
    -- ISCA GRATUITA 2: 5 Receitas Rápidas & Tradicionais de Angola (0 Kz — GRÁTIS)
    -- ==========================================================================
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'd0000002-0000-0000-0000-000000000002', v_creator_id,
        '[GRÁTIS] 5 Receitas Rápidas & Tradicionais de Angola (Amostra Oficial)',
        'gratis-5-receitas-tradicionais-angola',
        'Descarregue grátis 5 receitas passo a passo selecionadas da nossa Coleção Gastronomia Mundial — ideal para experimentar hoje na sua cozinha!',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'd0000002-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('d0000002-0000-0000-0000-000000000002', 'Acesso Gratuito (0 Kz)', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 0, TRUE), (v_offer_id, 'USD', 0, TRUE);
    END IF;
END $$;
