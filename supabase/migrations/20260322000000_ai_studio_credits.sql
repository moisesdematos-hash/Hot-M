-- ==============================================================================
-- HOT-M: MOTOR 8 — PLANOS & CRÉDITOS DO AI STUDIO (FREEMIUM + PRO + RECARGAS)
-- 1. Cria carteiras de créditos IA (ai_credit_wallets) e histórico (ai_credit_transactions).
-- 2. Garante idempotência (nunca cobra créditos em duplicado).
-- 3. Insere 2 produtos oficiais de Upgrade Pro (14.900 Kz) e Recarga 100 Créditos (5.900 Kz).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.ai_credit_wallets (
    user_id UUID PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    plan_tier TEXT NOT NULL DEFAULT 'STARTER' CHECK (plan_tier IN ('STARTER', 'PRO', 'AGENCY')),
    balance_credits INTEGER NOT NULL DEFAULT 30 CHECK (balance_credits >= 0),
    monthly_allowance INTEGER NOT NULL DEFAULT 30,
    total_consumed INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_credit_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    delta_credits INTEGER NOT NULL,
    operation TEXT NOT NULL,
    idempotency_key TEXT UNIQUE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_credit_tx_user ON public.ai_credit_transactions(user_id, created_at DESC);

ALTER TABLE public.ai_credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credit_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own ai credit wallet" ON public.ai_credit_wallets;
CREATE POLICY "Users read own ai credit wallet"
    ON public.ai_credit_wallets FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own ai credit transactions" ON public.ai_credit_transactions;
CREATE POLICY "Users read own ai credit transactions"
    ON public.ai_credit_transactions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Seed dos 2 Produtos Oficiais de Upgrade / Recarga AI Studio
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
        RETURN;
    END IF;

    -- 1. Plano Produtor Pro AI Studio (300 créditos/mês — 14.900 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000001', v_creator_id,
        '[PLANO PRO] HOT-M AI Studio Pro (300 Créditos/mês)',
        'plano-hotm-ai-studio-pro',
        'Desbloqueie 300 créditos mensais no HOT-M AI Studio: E-books até 15 capítulos com fotos realistas e gráficos SVG, Whiteboard Studio ilimitado, Kit 360° e Preparar em 1 Clique.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000001' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000001', 'Assinatura Mensal Pro (300 Créditos)', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 1490000, TRUE), (v_offer_id, 'USD', 1600, TRUE);
    END IF;

    -- 2. Pacote Recarga Avulsa 100 Créditos AI Studio (5.900 Kz)
    INSERT INTO public.products (id, creator_id, title, slug, description, product_type, status, cover_image_url)
    VALUES (
        'e0000001-0000-0000-0000-000000000002', v_creator_id,
        '[RECARGA IA] Pacote 100 Créditos HOT-M AI Studio',
        'recarga-100-creditos-ai-studio',
        'Recarga avulsa sem mensalidade: adicione +100 créditos imediatos à sua carteira do HOT-M AI Studio para gerar cursos, e-books ilustrados, kits 360° e vídeos Whiteboard.',
        'DIGITAL_DOWNLOAD', 'PUBLISHED',
        'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80'
    ) ON CONFLICT (id) DO UPDATE SET status = 'PUBLISHED', creator_id = v_creator_id;

    SELECT id INTO v_offer_id FROM public.offers WHERE product_id = 'e0000001-0000-0000-0000-000000000002' LIMIT 1;
    IF v_offer_id IS NULL THEN
        INSERT INTO public.offers (product_id, name, is_default, is_active) VALUES ('e0000001-0000-0000-0000-000000000002', 'Pacote 100 Créditos Avulsos', TRUE, TRUE) RETURNING id INTO v_offer_id;
        INSERT INTO public.prices (offer_id, currency, amount_minor, is_active) VALUES (v_offer_id, 'AOA', 590000, TRUE), (v_offer_id, 'USD', 700, TRUE);
    END IF;
END $$;
