-- ============================================================================
-- HOT-M: RPC atómica SECURITY DEFINER para apagar produtos sem vendas/alunos
-- Resolve falhas de RLS em cascata (child tables) e permite criador ou ADMIN apagar.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.delete_product_safely(p_product_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_product RECORD;
  v_is_admin BOOLEAN := FALSE;
  v_has_sales BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('deleted', false, 'error', 'Não autenticado.');
  END IF;

  SELECT id, title, creator_id, status
    INTO v_product
    FROM public.products
   WHERE id = p_product_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('deleted', false, 'error', 'Produto não encontrado.');
  END IF;

  -- Verifica se é ADMIN ou SUPER_ADMIN
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
       WHERE ur.user_id = v_uid
         AND r.name IN ('ADMIN', 'SUPER_ADMIN')
    ) INTO v_is_admin;
  END IF;

  IF v_product.creator_id IS DISTINCT FROM v_uid AND NOT v_is_admin THEN
    RETURN jsonb_build_object('deleted', false, 'error', 'Acesso negado: não tem permissão para apagar este produto.');
  END IF;

  -- Bloqueia apenas se já houver compradores/entitlements reais
  IF to_regclass('public.entitlements') IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.entitlements WHERE product_id = p_product_id) INTO v_has_sales;
  END IF;

  IF NOT v_has_sales AND to_regclass('public.order_items') IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.order_items WHERE product_id = p_product_id) INTO v_has_sales;
  END IF;

  IF v_has_sales THEN
    RETURN jsonb_build_object(
      'deleted', false,
      'code', 'HAS_SALES',
      'error', 'Este produto já possui vendas ou alunos ativos e não pode ser apagado definitivamente. Use "Remover da Loja".'
    );
  END IF;

  -- Apaga o produto (ON DELETE CASCADE / SET NULL executa com privilégios do owner)
  DELETE FROM public.products WHERE id = p_product_id;

  RETURN jsonb_build_object(
    'deleted', true,
    'deletedId', p_product_id,
    'title', v_product.title
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_product_safely(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_product_safely(UUID) TO authenticated;
