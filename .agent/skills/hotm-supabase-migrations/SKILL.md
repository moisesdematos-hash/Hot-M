---
name: hotm-supabase-migrations
description: Canonical PostgreSQL schema conventions, RLS policies, and safe idempotent migration rules for HOT-M on Supabase. Use whenever writing SQL migrations or querying Supabase tables.
---

# HOT-M Supabase & Migrations Skill

## Verified Schema Conventions (Avoid Common Pitfalls)
- `public.order_items`: uses `unit_amount_minor` and `quantity` (NOT `price_minor`).
- `public.subscription_plans`: columns are `(product_id, creator_id, name, billing_interval, price_minor, currency, trial_days, is_active)` (NO `description` or `interval` column).
- `public.subscriptions`: uses `subscriber_id` and status `'CANCELLED'` (double L).
- `public.prices` / `orders` / `order_items`: `amount_minor >= 0` is allowed (0 = Free Lead Magnets).
- `public.product_bundles`: links `bundle_product_id` → `included_product_id` for automatic bundle fulfillment.
- `public.ai_credit_wallets` & `ai_credit_transactions`: tracks `plan_tier` (`STARTER` | `PRO` | `AGENCY`), `balance_credits`, and idempotency keys.
- **Storage Buckets:** `product_covers` (public), `course_videos` (public), `digital_assets` (private). Always include an authenticated `supabase.storage` retry fallback if `adminClient.storage` hits RLS.

## Migration Authoring Rules
1. Place new migrations in `supabase/migrations/YYYYMMDDHHMMSS_name.sql`.
2. Always make DDL idempotent (`CREATE TABLE IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `ON CONFLICT (...) DO NOTHING / DO UPDATE`).
3. Always paste the exact SQL directly in the chat response when the user needs to run it in the Supabase SQL Editor.
