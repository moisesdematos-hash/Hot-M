-- ==============================================================================
-- HOT-M FOUNDER SUPER_ADMIN PROTECTION
-- Garante que Moisés Figueiredo permanece sempre como SUPER_ADMIN
-- e bloqueia qualquer tentativa de remoção ou rebaixamento deste papel.
-- ==============================================================================

-- 1. Garantir papel SUPER_ADMIN para Moisés Figueiredo em user_roles
INSERT INTO public.user_roles (user_id, role_id, granted_at)
SELECT up.id, 'SUPER_ADMIN', NOW()
FROM public.user_profiles up
WHERE LOWER(COALESCE(up.email, '')) = 'moisesdefigueiredo575@gmail.com'
   OR LOWER(COALESCE(up.full_name, '')) LIKE '%moisés figueiredo%'
   OR LOWER(COALESCE(up.full_name, '')) LIKE '%moises figueiredo%'
ON CONFLICT (user_id, role_id) DO NOTHING;

-- 2. Função de protecção contra remoção ou rebaixamento do papel SUPER_ADMIN do fundador
CREATE OR REPLACE FUNCTION public.protect_founder_super_admin_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_founder BOOLEAN := FALSE;
BEGIN
  IF OLD.role_id = 'SUPER_ADMIN' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_profiles up
      WHERE up.id = OLD.user_id
        AND (
          LOWER(COALESCE(up.email, '')) = 'moisesdefigueiredo575@gmail.com'
          OR LOWER(COALESCE(up.full_name, '')) LIKE '%moisés figueiredo%'
          OR LOWER(COALESCE(up.full_name, '')) LIKE '%moises figueiredo%'
        )
    )
    INTO v_is_founder;

    IF v_is_founder THEN
      IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW.role_id IS DISTINCT FROM 'SUPER_ADMIN') THEN
        RAISE EXCEPTION 'FORBIDDEN: A conta fundadora (Moisés Figueiredo) é protegida e deve permanecer como SUPER_ADMIN.';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_founder_super_admin ON public.user_roles;
CREATE TRIGGER trg_protect_founder_super_admin
BEFORE DELETE OR UPDATE ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.protect_founder_super_admin_role();
