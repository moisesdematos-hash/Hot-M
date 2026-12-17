-- ==============================================================================
-- HOT-M V2 — FASE 2: BIBLIOTECA PARTILHADA ENTRE STUDIOS & SEGURANÇA STORAGE RLS
-- 1. Cria public.studio_shared_assets com versionamento, soft delete e RLS
--    (proprietário, coprodutor ativo SELECT, publicados, admin RBAC).
-- 2. Corrige a vulnerabilidade de acesso cruzado em storage.objects para
--    o bucket privado digital_assets (preservando downloads de compradores
--    com entitlements ativos e acesso de coprodutores autorizados).
-- 3. NÃO modifica o ledger financeiro, checkout nem pagamentos.
-- ==============================================================================

BEGIN;

-- 1. Pré-validações estruturais obrigatórias
DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.user_profiles não existe.';
  END IF;
  IF to_regclass('public.whiteboard_projects') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.whiteboard_projects não existe.';
  END IF;
  IF to_regclass('public.products') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.products não existe.';
  END IF;
  IF to_regclass('public.entitlements') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.entitlements não existe.';
  END IF;
  IF to_regclass('public.product_partners') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.product_partners não existe.';
  END IF;
  IF to_regclass('public.user_roles') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_PRECHECK_FAILED: public.user_roles não existe.';
  END IF;
END $$;

-- 2. Tabela Central: public.studio_shared_assets
CREATE TABLE IF NOT EXISTS public.studio_shared_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.whiteboard_projects(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  source_studio VARCHAR(24) NOT NULL
    CHECK (source_studio IN ('EBOOK', 'WHITEBOARD', 'HYBRID', 'AVATAR', 'TEMPLATES')),
  asset_kind VARCHAR(32) NOT NULL
    CHECK (asset_kind IN (
      'SCRIPT', 'CHAPTER', 'SUMMARY',
      'EBOOK_PDF', 'EBOOK_EPUB', 'EBOOK_DOCX',
      'VIDEO_MP4', 'COVER_IMAGE', 'IMAGE', 'AUDIO_TTS',
      'TEMPLATE_PACK', 'AGENT_PACK'
    )),
  title TEXT NOT NULL,
  description TEXT,
  content_text TEXT,
  storage_bucket VARCHAR(64)
    CHECK (storage_bucket IS NULL OR storage_bucket IN ('digital_assets', 'product_covers', 'course_videos')),
  storage_path TEXT,
  public_url TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  parent_asset_id UUID REFERENCES public.studio_shared_assets(id) ON DELETE SET NULL,
  visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE'
    CHECK (visibility IN ('PRIVATE', 'COLLABORATORS', 'PUBLISHED')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_studio_assets_owner
  ON public.studio_shared_assets(owner_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_studio_assets_project
  ON public.studio_shared_assets(project_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_studio_assets_product
  ON public.studio_shared_assets(product_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_studio_assets_storage_path
  ON public.studio_shared_assets(storage_bucket, storage_path)
  WHERE storage_path IS NOT NULL AND deleted_at IS NULL;

-- 3. Funções auxiliares SECURITY DEFINER (somente leitura, search_path fixo)
-- Evitam bloqueio por RLS cruzado em product_partners ou products (ex: comprador de produto pausado)
CREATE OR REPLACE FUNCTION public.hotm_is_product_partner(p_product_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.product_partners pp
    WHERE pp.product_id = p_product_id
      AND pp.partner_id = p_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.hotm_buyer_has_asset_access(p_user_id UUID, p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.entitlements e
    JOIN public.products p ON p.id = e.product_id
    WHERE e.buyer_id = p_user_id
      AND e.is_active = TRUE
      AND p.asset_file_url = p_object_name
  );
$$;

-- 4. Políticas RLS de public.studio_shared_assets
ALTER TABLE public.studio_shared_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "studio_assets_select_policy" ON public.studio_shared_assets;
CREATE POLICY "studio_assets_select_policy"
  ON public.studio_shared_assets
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      -- Proprietário
      owner_id = auth.uid()
      -- Ativos explicitamente publicados
      OR visibility = 'PUBLISHED'
      -- Coprodutor ativo (apenas SELECT em COLLABORATORS/PUBLISHED)
      OR (
        visibility = 'COLLABORATORS'
        AND product_id IS NOT NULL
        AND public.hotm_is_product_partner(studio_shared_assets.product_id, auth.uid())
      )
      -- Admin / Super Admin (auditoria RBAC)
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
          AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN')
      )
    )
  );

DROP POLICY IF EXISTS "studio_assets_insert_own" ON public.studio_shared_assets;
CREATE POLICY "studio_assets_insert_own"
  ON public.studio_shared_assets
  FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND (
      product_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = studio_shared_assets.product_id
          AND p.creator_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "studio_assets_update_own" ON public.studio_shared_assets;
CREATE POLICY "studio_assets_update_own"
  ON public.studio_shared_assets
  FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "studio_assets_delete_owner_or_admin" ON public.studio_shared_assets;
CREATE POLICY "studio_assets_delete_owner_or_admin"
  ON public.studio_shared_assets
  FOR DELETE
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- 4. Correção da Vulnerabilidade RLS no Supabase Storage (digital_assets)
-- Remove as políticas permissivas criadas em 20260321000000_storage_buckets_rls.sql
-- e garante idempotência total ao re-executar esta migração
DROP POLICY IF EXISTS "Authenticated read own digital_assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload hotm buckets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update hotm buckets" ON storage.objects;
DROP POLICY IF EXISTS "hotm_storage_insert_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "hotm_storage_update_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "hotm_storage_delete_owner_or_admin" ON storage.objects;
DROP POLICY IF EXISTS "hotm_digital_assets_select_authorized" ON storage.objects;

-- 4.1 Upload (INSERT): apenas dentro da pasta do próprio utilizador (<auth.uid()>/...)
CREATE POLICY "hotm_storage_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('product_covers', 'digital_assets', 'course_videos')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 4.2 Atualização (UPDATE): apenas proprietário do objeto/pasta
CREATE POLICY "hotm_storage_update_own_folder"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('product_covers', 'digital_assets', 'course_videos')
    AND (
      owner = auth.uid()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id IN ('product_covers', 'digital_assets', 'course_videos')
    AND (
      owner = auth.uid()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 4.3 Eliminação (DELETE): apenas proprietário ou Admin/Super Admin
CREATE POLICY "hotm_storage_delete_owner_or_admin"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('product_covers', 'digital_assets', 'course_videos')
    AND (
      owner = auth.uid()
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
          AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN')
      )
    )
  );

-- 4.4 Leitura (SELECT) do bucket privado digital_assets:
-- Proprietário OU Comprador com entitlement ativo OU Coprodutor ativo (COLLABORATORS/PUBLISHED) OU Admin RBAC
CREATE POLICY "hotm_digital_assets_select_authorized"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'digital_assets'
    AND (
      -- Proprietário
      owner = auth.uid()
      OR (storage.foldername(name))[1] = auth.uid()::text
      -- Comprador legítimo com entitlement ativo para este entregável
      OR public.hotm_buyer_has_asset_access(auth.uid(), storage.objects.name)
      -- Coprodutor ativo autorizado via Biblioteca Partilhada
      OR EXISTS (
        SELECT 1
        FROM public.studio_shared_assets ssa
        WHERE ssa.storage_bucket = 'digital_assets'
          AND ssa.storage_path = storage.objects.name
          AND ssa.deleted_at IS NULL
          AND ssa.visibility IN ('COLLABORATORS', 'PUBLISHED')
          AND ssa.product_id IS NOT NULL
          AND public.hotm_is_product_partner(ssa.product_id, auth.uid())
      )
      -- Admin / Super Admin (RBAC)
      OR EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
          AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN')
      )
    )
  );

COMMIT;

-- ==============================================================================
-- ESTRATÉGIA DE ROLLBACK (executar manualmente apenas se necessário):
--   BEGIN;
--   DROP POLICY IF EXISTS "hotm_digital_assets_select_authorized" ON storage.objects;
--   DROP POLICY IF EXISTS "hotm_storage_delete_owner_or_admin" ON storage.objects;
--   DROP POLICY IF EXISTS "hotm_storage_update_own_folder" ON storage.objects;
--   DROP POLICY IF EXISTS "hotm_storage_insert_own_folder" ON storage.objects;
--   DROP TABLE IF EXISTS public.studio_shared_assets;
--   COMMIT;
-- ==============================================================================
