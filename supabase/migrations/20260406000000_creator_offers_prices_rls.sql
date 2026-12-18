-- ============================================================================
-- HOT-M — Políticas RLS para Criadores em offers, prices e products (2026-04-06)
-- Garante que qualquer criador autenticado pode criar/editar ofertas e preços
-- dos seus próprios produtos e publicar no Hotplace mesmo sem depender apenas
-- de SUPABASE_SERVICE_ROLE_KEY. Idempotente.
-- ============================================================================

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators manage own product offers" ON public.offers;
CREATE POLICY "Creators manage own product offers"
  ON public.offers
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = offers.product_id
        AND p.creator_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = offers.product_id
        AND p.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Creators manage own offer prices" ON public.prices;
CREATE POLICY "Creators manage own offer prices"
  ON public.prices
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.offers o
      JOIN public.products p ON p.id = o.product_id
      WHERE o.id = prices.offer_id
        AND p.creator_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.offers o
      JOIN public.products p ON p.id = o.product_id
      WHERE o.id = prices.offer_id
        AND p.creator_id = auth.uid()
    )
  );
