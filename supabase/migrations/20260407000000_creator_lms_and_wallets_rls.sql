-- ============================================================================
-- HOT-M — Políticas RLS para Criadores no LMS (courses, modules, lessons)
-- Permite ao criador publicar cursos do Avatar Studio / Estúdio IA
-- directamente na Área de Membros mesmo sem depender apenas de service_role.
-- Idempotente.
-- ============================================================================

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators manage own courses" ON public.courses;
CREATE POLICY "Creators manage own courses"
  ON public.courses
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = courses.product_id
        AND p.creator_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = courses.product_id
        AND p.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Creators manage own modules" ON public.modules;
CREATE POLICY "Creators manage own modules"
  ON public.modules
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.courses c
      JOIN public.products p ON p.id = c.product_id
      WHERE c.id = modules.course_id
        AND p.creator_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.courses c
      JOIN public.products p ON p.id = c.product_id
      WHERE c.id = modules.course_id
        AND p.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Creators manage own lessons" ON public.lessons;
CREATE POLICY "Creators manage own lessons"
  ON public.lessons
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.products p ON p.id = c.product_id
      WHERE m.id = lessons.module_id
        AND p.creator_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.modules m
      JOIN public.courses c ON c.id = m.course_id
      JOIN public.products p ON p.id = c.product_id
      WHERE m.id = lessons.module_id
        AND p.creator_id = auth.uid()
    )
  );
