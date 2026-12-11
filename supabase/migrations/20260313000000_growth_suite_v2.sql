-- ==============================================================================
-- HOT-M PHASE 23: GROWTH SUITE V2
-- Certificates, Verified Reviews, Lesson Comments, Subscriptions & Storage Buckets
-- ==============================================================================

-- 1. STORAGE BUCKETS (idempotent)
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('digital_assets', 'digital_assets', FALSE),
    ('product_covers', 'product_covers', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload to product_covers & digital_assets
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read product_covers'
    ) THEN
        CREATE POLICY "Public read product_covers"
            ON storage.objects FOR SELECT
            USING (bucket_id = 'product_covers');
    END IF;
END $$;

-- 2. CERTIFICATES (Auto-issued on 100% LMS completion)
CREATE TABLE IF NOT EXISTS public.certificates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    verification_code VARCHAR(32) NOT NULL UNIQUE,
    student_name TEXT NOT NULL,
    course_title TEXT NOT NULL,
    creator_name TEXT NOT NULL DEFAULT 'HOT-M Academy',
    workload_hours INT NOT NULL DEFAULT 10,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_certificates_code ON public.certificates(verification_code);
CREATE INDEX IF NOT EXISTS idx_certificates_user ON public.certificates(user_id);

ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public verify certificates by code" ON public.certificates;
CREATE POLICY "Public verify certificates by code"
    ON public.certificates FOR SELECT
    USING (TRUE);

DROP POLICY IF EXISTS "Authenticated users can issue own certificate" ON public.certificates;
CREATE POLICY "Authenticated users can issue own certificate"
    ON public.certificates FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- 3. VERIFIED PRODUCT REVIEWS
CREATE TABLE IF NOT EXISTS public.product_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL,
    is_verified_purchase BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON public.product_reviews(product_id);

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view product reviews" ON public.product_reviews;
CREATE POLICY "Public can view product reviews"
    ON public.product_reviews FOR SELECT
    USING (TRUE);

DROP POLICY IF EXISTS "Users can upsert own reviews" ON public.product_reviews;
CREATE POLICY "Users can upsert own reviews"
    ON public.product_reviews FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 4. LMS LESSON COMMENTS (Q&A Community)
CREATE TABLE IF NOT EXISTS public.lesson_comments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    is_creator_reply BOOLEAN NOT NULL DEFAULT FALSE,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lesson_comments_lesson ON public.lesson_comments(lesson_id, created_at);

ALTER TABLE public.lesson_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read lesson comments" ON public.lesson_comments;
CREATE POLICY "Authenticated users can read lesson comments"
    ON public.lesson_comments FOR SELECT
    USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Users can post own lesson comments" ON public.lesson_comments;
CREATE POLICY "Users can post own lesson comments"
    ON public.lesson_comments FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own lesson comments" ON public.lesson_comments;
CREATE POLICY "Users can delete own lesson comments"
    ON public.lesson_comments FOR DELETE
    USING (auth.uid() = user_id);

-- 5. SUBSCRIPTIONS & MEMBERSHIP CLUBS
CREATE TABLE IF NOT EXISTS public.subscription_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    creator_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    billing_interval VARCHAR(20) NOT NULL CHECK (billing_interval IN ('MONTHLY', 'QUARTERLY', 'ANNUAL')),
    price_minor BIGINT NOT NULL CHECK (price_minor > 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'AOA',
    trial_days INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    subscriber_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED')),
    current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    current_period_end TIMESTAMPTZ NOT NULL,
    cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_plans_product ON public.subscription_plans(product_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_subscriber ON public.subscriptions(subscriber_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_product ON public.subscriptions(product_id);

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active subscription plans" ON public.subscription_plans;
CREATE POLICY "Public can view active subscription plans"
    ON public.subscription_plans FOR SELECT
    USING (is_active = TRUE OR auth.uid() = creator_id);

DROP POLICY IF EXISTS "Creators manage own subscription plans" ON public.subscription_plans;
CREATE POLICY "Creators manage own subscription plans"
    ON public.subscription_plans FOR ALL
    USING (auth.uid() = creator_id)
    WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "Subscribers and creators view subscriptions" ON public.subscriptions;
CREATE POLICY "Subscribers and creators view subscriptions"
    ON public.subscriptions FOR SELECT
    USING (
        auth.uid() = subscriber_id OR
        EXISTS (SELECT 1 FROM public.products p WHERE p.id = subscriptions.product_id AND p.creator_id = auth.uid())
    );

DROP POLICY IF EXISTS "Users can manage own subscriptions" ON public.subscriptions;
CREATE POLICY "Users can manage own subscriptions"
    ON public.subscriptions FOR ALL
    USING (auth.uid() = subscriber_id)
    WITH CHECK (auth.uid() = subscriber_id);
