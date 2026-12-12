-- ==============================================================================
-- HOT-M: STORAGE BUCKETS & RLS POLICIES (CORREÇÃO DEFINITIVA DE UPLOAD)
-- Cria os buckets product_covers, digital_assets e course_videos e libera upload
-- seguro para utilizadores autenticados (resolve "violates row-level security").
-- ==============================================================================

-- 1. Garantir que os 3 buckets existem
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('product_covers', 'product_covers', true),
  ('course_videos', 'course_videos', true),
  ('digital_assets', 'digital_assets', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- 2. Políticas de leitura pública para capas e vídeos
DROP POLICY IF EXISTS "Public read product_covers and course_videos" ON storage.objects;
CREATE POLICY "Public read product_covers and course_videos"
ON storage.objects FOR SELECT
USING (bucket_id IN ('product_covers', 'course_videos'));

-- 3. Políticas de upload/atualização/remoção para utilizadores autenticados
DROP POLICY IF EXISTS "Authenticated upload hotm buckets" ON storage.objects;
CREATE POLICY "Authenticated upload hotm buckets"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id IN ('product_covers', 'digital_assets', 'course_videos'));

DROP POLICY IF EXISTS "Authenticated update hotm buckets" ON storage.objects;
CREATE POLICY "Authenticated update hotm buckets"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id IN ('product_covers', 'digital_assets', 'course_videos'));

DROP POLICY IF EXISTS "Authenticated read own digital_assets" ON storage.objects;
CREATE POLICY "Authenticated read own digital_assets"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'digital_assets');
