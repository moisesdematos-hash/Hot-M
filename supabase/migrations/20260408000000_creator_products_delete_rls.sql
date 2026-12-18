-- ============================================================================
-- HOT-M: Permitir que o produtor apague os seus próprios produtos (em criação / rascunho)
-- e limpe tabelas filhas não-financeiras associadas ao produto.
-- Idempotente: seguro para executar várias vezes no Supabase SQL Editor.
-- ============================================================================

DROP POLICY IF EXISTS "Creators can delete own products" ON public.products;
CREATE POLICY "Creators can delete own products"
  ON public.products
  FOR DELETE
  USING (creator_id = auth.uid());

DROP POLICY IF EXISTS "Creators can delete own sales pages" ON public.sales_pages;
CREATE POLICY "Creators can delete own sales pages"
  ON public.sales_pages
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = sales_pages.product_id
        AND p.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Creators can delete own coupons" ON public.coupons;
CREATE POLICY "Creators can delete own coupons"
  ON public.coupons
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = coupons.product_id
        AND p.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Creators can delete own affiliate programs" ON public.affiliate_programs;
CREATE POLICY "Creators can delete own affiliate programs"
  ON public.affiliate_programs
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = affiliate_programs.product_id
        AND p.creator_id = auth.uid()
    )
  );

-- Tabelas opcionais (só cria policy se a tabela existir)
DO $$
BEGIN
  IF to_regclass('public.ai_studio_projects') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Creators can delete own ai studio projects" ON public.ai_studio_projects';
    EXECUTE 'CREATE POLICY "Creators can delete own ai studio projects" ON public.ai_studio_projects FOR DELETE USING (creator_id = auth.uid())';
  END IF;
END $$;
