-- ============================================================================
-- HOT-M: Permitir que o produtor apague os seus próprios produtos (em criação / rascunho)
-- e limpe tabelas filhas não-financeiras existentes.
-- 100% Idempotente e seguro contra tabelas opcionais.
-- ============================================================================

DROP POLICY IF EXISTS "Creators can delete own products" ON public.products;
CREATE POLICY "Creators can delete own products"
  ON public.products
  FOR DELETE
  USING (creator_id = auth.uid());

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'sales_pages',
    'coupons',
    'affiliate_programs',
    'product_pixels',
    'product_webhooks',
    'offers',
    'courses'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Creators can delete own %s" ON public.%I', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "Creators can delete own %s" ON public.%I FOR DELETE USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = %I.product_id AND p.creator_id = auth.uid()))',
        tbl, tbl, tbl
      );
    END IF;
  END LOOP;

  IF to_regclass('public.ai_studio_projects') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Creators can delete own ai_studio_projects" ON public.ai_studio_projects';
    EXECUTE 'CREATE POLICY "Creators can delete own ai_studio_projects" ON public.ai_studio_projects FOR DELETE USING (creator_id = auth.uid())';
  END IF;
END $$;
