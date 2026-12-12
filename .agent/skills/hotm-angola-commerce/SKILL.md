---
name: hotm-angola-commerce
description: Angola & CPLP digital commerce rules for HOT-M including Kwanza (AOA) minor units, IBAN AO06 validation, 4 payment gateways, bundles, free lead magnets, and e-book visuals.
---

# HOT-M Angola & CPLP Commerce Skill

## Currency & Banking Rules
- Store all monetary amounts in **minor units** (e.g., `14.900 Kz` = `1490000` AOA minor; `$16.00` = `1600` USD minor).
- Angolan bank withdrawals validate `IBAN` starting with `AO06` (25 characters) via `src/modules/finance/iban-ao.ts`.
- All financial balances derive from the immutable double-entry ledger (`ledger_accounts` + `ledger_entries`).

## Payment Gateways & Automatic Fulfillment
- **4 Gateways:** Multicaixa Express, ProxyPay Referência, PayPay África, PayPal (USD/EUR).
- Webhook fulfillment (`src/modules/webhooks/webhook-engine.ts`) automatically:
  1. Grants entitlement for purchased products.
  2. Expands `product_bundles` to unlock all included products in `/library`.
  3. Credits AI Studio wallets when `e0000001-0000-0000-0000-000000000001` (Pro 300 cr) or `e0000001-0000-0000-0000-000000000002` (100 cr) is paid.

## E-books & Editorial Standards
- E-books support 1–15 chapters (`≥ 1,500` words/chapter), compact realistic topic-matched photography (`src/modules/ai-studio/ebook-visuals.ts`), and selective vector SVG charts (`bar`, `line`, `donut`).
- Never invent fake sales data, fake progress percentages, or simulated external API responses.
