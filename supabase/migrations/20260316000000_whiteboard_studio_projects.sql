-- ==============================================================================
-- HOT-M PHASE 25: WHITEBOARD STUDIO PRO PROJECTS
-- Persistent projects, scenes, visual styles, cartoon characters & e-books
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.whiteboard_projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    mode VARCHAR(30) NOT NULL DEFAULT 'WHITEBOARD'
        CHECK (mode IN ('WHITEBOARD', 'AVATAR', 'HYBRID', 'EBOOK')),
    visual_style VARCHAR(40) NOT NULL DEFAULT 'COLORFUL_PREMIUM'
        CHECK (visual_style IN ('CLASSIC_WHITEBOARD', 'COLORFUL_PREMIUM', 'CARTOON_ANIMATION', 'HYBRID_WHITEBOARD')),
    aspect_ratio VARCHAR(10) NOT NULL DEFAULT '16:9'
        CHECK (aspect_ratio IN ('16:9', '9:16', '1:1')),
    language VARCHAR(10) NOT NULL DEFAULT 'pt-AO',
    topic TEXT NOT NULL,
    target_audience TEXT,
    scenes JSONB NOT NULL DEFAULT '[]'::jsonb,
    ebook_content JSONB,
    last_video_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whiteboard_projects_user ON public.whiteboard_projects(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_whiteboard_projects_product ON public.whiteboard_projects(product_id);

ALTER TABLE public.whiteboard_projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own whiteboard projects" ON public.whiteboard_projects;
CREATE POLICY "Users manage own whiteboard projects"
    ON public.whiteboard_projects FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
