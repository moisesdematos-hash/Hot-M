-- ==============================================================================
-- HOT-M V2 — FASE 1: PROJECT HUB & CONVERSÃO TRANSACIONAL EM PRODUTO
-- Evolução aditiva de public.whiteboard_projects (sem duplicar tabelas) +
-- RPC transacional e idempotente promote_studio_project_to_product().
-- ==============================================================================

BEGIN;

-- 1. Pré-validação estrutural obrigatória
DO $$
BEGIN
  IF to_regclass('public.whiteboard_projects') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.whiteboard_projects não existe.';
  END IF;
  IF to_regclass('public.products') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.products não existe.';
  END IF;
  IF to_regclass('public.offers') IS NULL OR to_regclass('public.prices') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.offers ou public.prices não existe.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'affiliate_programs'
      AND column_name = 'commission_percentage'
  ) THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: affiliate_programs.commission_percentage ausente.';
  END IF;
END $$;

-- 2. Evolução aditiva de public.whiteboard_projects
ALTER TABLE public.whiteboard_projects
  ADD COLUMN IF NOT EXISTS summary TEXT,
  ADD COLUMN IF NOT EXISTS niche VARCHAR(64),
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
  ADD COLUMN IF NOT EXISTS suggested_price_minor BIGINT
    CHECK (suggested_price_minor IS NULL OR suggested_price_minor >= 0),
  ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'AOA'
    CHECK (currency IN ('AOA', 'USD', 'EUR', 'BRL')),
  ADD COLUMN IF NOT EXISTS production_status VARCHAR(24) NOT NULL DEFAULT 'IDEATION'
    CHECK (production_status IN ('IDEATION', 'IN_PROGRESS', 'READY_FOR_COMMERCE', 'PROMOTED', 'ARCHIVED')),
  ADD COLUMN IF NOT EXISTS active_studios TEXT[] NOT NULL DEFAULT ARRAY['WHITEBOARD'],
  ADD COLUMN IF NOT EXISTS promotion_idempotency_key TEXT;

-- Expandir CHECK de mode para suportar TEMPLATES e MULTI_STUDIO
DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  SELECT conname INTO v_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.whiteboard_projects'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%mode%';

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.whiteboard_projects DROP CONSTRAINT %I', v_constraint);
  END IF;

  ALTER TABLE public.whiteboard_projects
    ADD CONSTRAINT whiteboard_projects_mode_check
    CHECK (mode IN ('WHITEBOARD', 'AVATAR', 'HYBRID', 'EBOOK', 'TEMPLATES', 'MULTI_STUDIO'));
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_whiteboard_projects_promo_key
  ON public.whiteboard_projects(promotion_idempotency_key)
  WHERE promotion_idempotency_key IS NOT NULL;

-- 3. RPC Transacional & Idempotente: promote_studio_project_to_product
CREATE OR REPLACE FUNCTION public.promote_studio_project_to_product(
  p_user_id UUID,
  p_project_id UUID,
  p_product_type TEXT DEFAULT NULL,
  p_price_amount_minor BIGINT DEFAULT NULL,
  p_currency TEXT DEFAULT NULL,
  p_offer_name TEXT DEFAULT 'Oferta Principal',
  p_enable_affiliate BOOLEAN DEFAULT FALSE,
  p_affiliate_commission_percentage INT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project public.whiteboard_projects%ROWTYPE;
  v_product_id UUID;
  v_offer_id UUID;
  v_price_id UUID;
  v_effective_type TEXT;
  v_effective_currency TEXT;
  v_effective_price BIGINT;
  v_slug TEXT;
  v_created BOOLEAN := FALSE;
  v_promo_key TEXT;
  v_description TEXT;
BEGIN
  -- Lock de linha exclusivo para evitar duplicação em chamadas concorrentes
  SELECT * INTO v_project
  FROM public.whiteboard_projects
  WHERE id = p_project_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROJECT_NOT_FOUND_OR_FORBIDDEN: Projeto não encontrado ou sem permissão.';
  END IF;

  v_promo_key := COALESCE(NULLIF(TRIM(p_idempotency_key), ''), 'promote:' || p_project_id::text);
  v_effective_currency := COALESCE(NULLIF(UPPER(TRIM(p_currency)), ''), v_project.currency, 'AOA');
  v_effective_price := COALESCE(p_price_amount_minor, v_project.suggested_price_minor);
  v_description := COALESCE(
    NULLIF(TRIM(v_project.summary), ''),
    NULLIF(TRIM(v_project.topic), ''),
    v_project.title
  );

  IF p_product_type IS NOT NULL AND p_product_type IN ('COURSE', 'DIGITAL_DOWNLOAD', 'SAAS', 'WEBSITE', 'AI_AGENT', 'SUBSCRIPTION') THEN
    v_effective_type := p_product_type;
  ELSIF v_project.mode IN ('WHITEBOARD', 'HYBRID', 'AVATAR') THEN
    v_effective_type := 'COURSE';
  ELSIF v_project.mode = 'TEMPLATES' THEN
    v_effective_type := 'DIGITAL_DOWNLOAD';
  ELSE
    v_effective_type := 'DIGITAL_DOWNLOAD';
  END IF;

  -- Garantir role CREATOR sem sobrescrever roles existentes
  INSERT INTO public.user_roles (user_id, role_id)
  SELECT p_user_id, 'CREATOR'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = p_user_id AND role_id IN ('CREATOR', 'ADMIN', 'SUPER_ADMIN')
  );

  -- Criar ou atualizar produto (Idempotente)
  IF v_project.product_id IS NOT NULL THEN
    v_product_id := v_project.product_id;
    UPDATE public.products
    SET
      title = v_project.title,
      description = v_description,
      cover_image_url = COALESCE(v_project.cover_image_url, cover_image_url),
      updated_at = NOW()
    WHERE id = v_product_id AND creator_id = p_user_id;
  ELSE
    v_slug := regexp_replace(lower(v_project.title), '[^a-z0-9]+', '-', 'g');
    v_slug := trim(both '-' from v_slug);
    IF length(v_slug) < 3 THEN
      v_slug := 'produto-studio';
    END IF;
    v_slug := left(v_slug, 64) || '-' || substr(replace(p_project_id::text, '-', ''), 1, 6);

    INSERT INTO public.products (
      creator_id,
      title,
      slug,
      description,
      product_type,
      status,
      cover_image_url
    )
    VALUES (
      p_user_id,
      v_project.title,
      v_slug,
      v_description,
      v_effective_type,
      'DRAFT',
      v_project.cover_image_url
    )
    RETURNING id INTO v_product_id;

    v_created := TRUE;
  END IF;

  -- Oferta e Preço reais APENAS quando preço foi explicitamente definido (ZERO fallback 25.000 Kz)
  IF v_effective_price IS NOT NULL THEN
    IF v_effective_price < 0 THEN
      RAISE EXCEPTION 'INVALID_PRICE: Preço não pode ser negativo.';
    END IF;

    SELECT id INTO v_offer_id
    FROM public.offers
    WHERE product_id = v_product_id AND is_default = TRUE
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_offer_id IS NULL THEN
      INSERT INTO public.offers (product_id, name, is_default, is_active)
      VALUES (v_product_id, COALESCE(NULLIF(TRIM(p_offer_name), ''), 'Oferta Principal'), TRUE, TRUE)
      RETURNING id INTO v_offer_id;
    END IF;

    SELECT id INTO v_price_id
    FROM public.prices
    WHERE offer_id = v_offer_id AND currency = v_effective_currency AND is_active = TRUE
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_price_id IS NULL THEN
      INSERT INTO public.prices (offer_id, currency, amount_minor, is_active)
      VALUES (v_offer_id, v_effective_currency, v_effective_price, TRUE)
      RETURNING id INTO v_price_id;
    ELSE
      UPDATE public.prices
      SET amount_minor = v_effective_price
      WHERE id = v_price_id;
    END IF;
  END IF;

  -- Afiliados opcionais (coluna canónica commission_percentage)
  IF p_enable_affiliate IS TRUE THEN
    IF p_affiliate_commission_percentage IS NULL OR p_affiliate_commission_percentage < 1 OR p_affiliate_commission_percentage > 75 THEN
      RAISE EXCEPTION 'INVALID_COMMISSION: Comissão de afiliados deve estar entre 1%% e 75%%.';
    END IF;

    INSERT INTO public.affiliate_programs (product_id, commission_percentage, cookie_duration_days, is_active)
    VALUES (v_product_id, p_affiliate_commission_percentage, 30, TRUE)
    ON CONFLICT (product_id) DO UPDATE
      SET commission_percentage = EXCLUDED.commission_percentage,
          is_active = TRUE;
  END IF;

  -- Atualizar vínculo e estado do projeto
  UPDATE public.whiteboard_projects
  SET
    product_id = v_product_id,
    suggested_price_minor = v_effective_price,
    currency = v_effective_currency,
    production_status = 'PROMOTED',
    promotion_idempotency_key = v_promo_key,
    updated_at = NOW()
  WHERE id = p_project_id;

  RETURN jsonb_build_object(
    'productId', v_product_id,
    'projectId', p_project_id,
    'created', v_created,
    'offerId', v_offer_id,
    'priceId', v_price_id,
    'priceAmountMinor', v_effective_price,
    'currency', v_effective_currency,
    'status', 'DRAFT',
    'commercialReadiness', CASE WHEN v_effective_price IS NULL THEN 'PENDENTE' ELSE 'EM_PREPARACAO' END
  );
END $$;

COMMIT;

-- ==============================================================================
-- ESTRATÉGIA DE ROLLBACK (executar manualmente apenas se necessário):
--   BEGIN;
--   DROP FUNCTION IF EXISTS public.promote_studio_project_to_product(
--     UUID, UUID, TEXT, BIGINT, TEXT, TEXT, BOOLEAN, INT, TEXT
--   );
--   DROP INDEX IF EXISTS public.idx_whiteboard_projects_promo_key;
--   ALTER TABLE public.whiteboard_projects
--     DROP COLUMN IF EXISTS summary,
--     DROP COLUMN IF EXISTS niche,
--     DROP COLUMN IF EXISTS cover_image_url,
--     DROP COLUMN IF EXISTS suggested_price_minor,
--     DROP COLUMN IF EXISTS currency,
--     DROP COLUMN IF EXISTS production_status,
--     DROP COLUMN IF EXISTS active_studios,
--     DROP COLUMN IF EXISTS promotion_idempotency_key;
--   COMMIT;
-- ==============================================================================
