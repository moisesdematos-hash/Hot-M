---
name: hotm-architecture-and-deploy
description: Core architecture, Windows build/deploy workflow, Groq AI failover, and verification checklist for the HOT-M platform. Use whenever modifying, testing, or deploying HOT-M.
---

# HOT-M Architecture & Deploy Skill

## Stack & Repository
- **Framework:** Next.js 15 App Router + TypeScript + Tailwind CSS + Vitest
- **Database & Auth:** Supabase (`createServerSupabaseClient` for user sessions, `createAdminSupabaseClient` for service-role operations)
- **Production URL:** `https://hot-m.vercel.app` (auto-deploys from `origin master`)
- **AI Client:** Always use `callGroqChatWithFailover` from `src/core/ai/groq-client.ts` (never hardcode a single Groq model).

## 8 Revenue Engines (All Active)
1. Checkout & 4 Gateways (Multicaixa Express, ProxyPay Referência, PayPay, PayPal)
2. Order Bump & 1-Click Upsell (`/products/[id]/bumps`, `/products/[id]/upsells`)
3. SaaS & Recurring Subscriptions (`/products/[id]/subscriptions`, `/subscriptions/me`)
4. Sponsored Ads (`/products/[id]/sponsor`)
5. Public CORS Marketplace API (`/api/v1/marketplace`) + Embeddable Storefront (`/embed/hotplace`)
6. Affiliates & Co-production (`/affiliates/*`, `/products/[id]/coproduction`)
7. Cart Recovery (`/marketing/recovery`)
8. AI Studio Plans & Credits (`ai_credit_wallets`, `AiCreditsService` — Admins/SuperAdmins are unlimited)

## Mandatory Verification Before Push
1. Run `npm run test:all` (Vitest — all 63+ suites must pass).
2. Run `npm run build` (on Windows, run with `BypassSandbox: true`; must compile 0 TS/ESLint errors).
3. Stage only intended files, commit with conventional commit message, and `git push origin master`.
4. Never cache `/_next/` or `/api/` in `public/sw.js`.
