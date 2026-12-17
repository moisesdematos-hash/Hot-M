# HOT-M | FASE 8.1 — INSTRUMENTAÇÃO TOTAL DE IA & ALINHAMENTO DE CONFIGURAÇÃO

**Data:** 2026-12-16  
**Estado:** HOMOLOGADA (ambiente local de desenvolvimento; sem commit, sem migrações em produção e sem deploy).

---

## 1. Estado Inicial
- **Branch:** `master` (último commit `e0e955b`).
- **Baseline pré-8.1:** `91/91` suites, `363/363` testes, `npm run build` código `0` (`122/122` páginas).
- **Cobertura inicial:** apenas 5 das 17 rotas LLM elegíveis estavam envolvidas em `runWithAiUsageContext`; `src/core/config/env.ts` mantinha o default obsoleto `llama-3.3-70b-versatile`; `ai-usage-tracker.ts` podia repetir `creditsConsumed` em contextos multi-chamada.

## 2. Inventário Completo de Rotas LLM (Antes vs. Depois)
Todas as **17 rotas LLM elegíveis** da plataforma estão agora **100% instrumentadas** com `runWithAiUsageContext`:

| # | Rota | Antes | Depois (Fase 8.1) | Associação de Contexto |
|---|---|---|---|---|
| 1 | `src/app/api/v1/ai-studio/ebook/route.ts` | Instrumentada | Instrumentada | `userId`, `productId?`, `projectId?` |
| 2 | `src/app/api/v1/ai-studio/ebook/chapter/route.ts` | Instrumentada | Instrumentada | `userId`, `productId?`, `projectId?`, `creditsConsumed` (1x) |
| 3 | `src/app/api/v1/ai-studio/whiteboard/route.ts` | Instrumentada | Instrumentada | `userId`, `productId?`, `projectId?` |
| 4 | `src/app/api/v1/ai-studio/whiteboard/v2/generate/route.ts` | Instrumentada | Instrumentada | `userId`, `productId?`, `projectId?` |
| 5 | `src/app/api/v1/agents/run/route.ts` | Instrumentada | Instrumentada | `userId`, `productId?`, `projectId?` |
| 6 | `src/app/api/v1/assistant/chat/route.ts` | Não | **Instrumentada** | `userId` validado via `supabase.auth.getUser()` (nunca inventado para anónimos) |
| 7 | `src/app/api/v1/lms/lessons/[id]/tutor/route.ts` | Não | **Instrumentada** | `userId` + `productId` real resolvido da aula (null se ausente) |
| 8 | `src/app/api/v1/ai-studio/ebook/ideate/route.ts` | Não | **Instrumentada** | `userId`, `productId?`, `projectId?` |
| 9 | `src/app/api/v1/ai-studio/ebook/review/route.ts` | Não | **Instrumentada** | `userId`, `productId?`, `projectId?`, `creditsConsumed` (1x) |
| 10 | `src/app/api/v1/ai-studio/ebook/youtube/route.ts` | Não | **Instrumentada** | `userId`, `productId?`, `projectId?` |
| 11 | `src/app/api/v1/ai-studio/template-agent/route.ts` | Não | **Instrumentada** | `userId`, `productId?`, `projectId?`, `creditsConsumed` (1x) |
| 12 | `src/app/api/v1/ai-studio/generate-course/route.ts` | Não | **Instrumentada** | `userId`, `productId?`, `projectId?` |
| 13 | `src/app/api/v1/ai-studio/expand-lesson/route.ts` | Não | **Instrumentada** | `userId`, `productId?`, `projectId?` |
| 14 | `src/app/api/v1/ai-studio/marketing-360/route.ts` | Não | **Instrumentada** | `userId`, `productId?`, `projectId?` |
| 15 | `src/app/api/v1/ai-studio/auto-prepare-product/route.ts` | Não | **Instrumentada** | `userId`, `productId` real, `creditsConsumed` (1x apenas em multi-chamada) |
| 16 | `src/app/api/v1/products/[id]/sales-page/route.ts` (`POST`) | Não | **Instrumentada** | `userId`, `productId` real da rota |
| 17 | `src/app/api/v1/lms/courses/[productId]/auto-populate/route.ts` | Não | **Instrumentada** | `userId`, `productId` real da rota |

*(Fora do âmbito da Etapa 8.1 e preservados intocados: `admin/ai-health` ping diagnóstico, `whiteboard/tts` MsEdgeTTS e `render-avatar` HeyGen/D-ID.)*

## 3. Ficheiros Alterados e Justificação
- `src/modules/analytics/ai-usage-tracker.ts`: adicionada flag `creditsAttributed` por contexto para garantir contabilização única de `creditsConsumed` em operações multi-chamada (evitando duplicação de créditos) mantendo cada chamada LLM individualizada.
- `src/core/config/env.ts`: atualizado `GROQ_MODEL` default para `'openai/gpt-oss-120b'` e adicionadas variáveis server-side opcionais `GEMINI_MODEL` (`'gemini-3.5-flash-lite'`), `OPENROUTER_MODEL` (`'meta-llama/llama-3.3-70b-instruct'`) e `OPENAI_MODEL` (`'gpt-5-mini'`), mantendo total retrocompatibilidade e zero exposição ao cliente.
- 12 rotas LLM listadas nos itens #6 a #17 da tabela acima.
- `src/tests/integration/phase8-1-instrumentation-and-config.test.ts`: nova suite de 9 testes (unitários, integração e integridade financeira).

## 4. Testes Executados e Resultados Concretos
- **Nova suite `phase8-1-instrumentation-and-config.test.ts`:** **9/9 testes aprovados** (isolamento concorrente de 2 utilizadores, não-duplicação de `creditsConsumed` em multi-chamada, 0 eventos em falha/timeout, `UNAVAILABLE` sem tokens fictícios em `usage` ausente/parcial, cobertura 17/17 rotas, `supabase.auth.getUser()` em `assistant/chat`, alinhamento de `env.ts`, testes financeiros independentes).
- **`npm run test:all`:** **92/92 ficheiros aprovados**, **372/372 testes aprovados** (evolução sobre baseline `91/91` / `363/363`, 0 falhas).
- **`npm run build`:** **código 0**, `122/122` páginas compiladas sem erros de TypeScript, ESLint ou Webpack.

## 5. Evidências de Integridade Financeira
- **0 escritas** em `ledger_accounts`, `ledger_transactions`, `ledger_entries`, `ai_credit_wallets`, `ai_credit_transactions`, `orders`, `payments`, `offers`, `prices`, `withdrawals` ou `refunds` provenientes da camada de instrumentação (escreve exclusivamente em `ai_usage_cost_events`).
- Pacotes e preços comerciais (`AI_PLANS`, `AI_OPERATION_COSTS`) verificados inalterados em teste dedicado.
- Nenhuma migração SQL criada nem alterada.

## 6. Pendências Identificadas e Riscos Residuais
- **Pendências fora de âmbito (preservadas para etapas seguintes):** `AiProviderAdapter` + Provider/Model/Capability Registry (Etapa 8.2/8.3), `HybridRouter` + Circuit Breaker (Etapa 8.4), reserva/confirmação/libertação de créditos em falha (Etapa 8.5), `MediaAdapters` para TTS/HeyGen/D-ID (Etapa 8.6), Admin AI Control Center (Etapa 8.7).
- **Risco residual menor:** utilizadores anónimos no modo `HELP` do Assistente não têm `userId` autenticado e, por desenho (Condição 1), não geram eventos em `ai_usage_cost_events` até ser definido um mecanismo agregado anónimo (caso desejado no futuro).

## 7. Decisão Final de Homologação
**`HOMOLOGADA`** — 100% das 17 rotas LLM elegíveis identificadas e rastreadas, `env.ts` alinhado aos modelos activos validados na Fase 7.1, integridade financeira comprovada, **92/92 suites (372/372 testes)** e **build (122/122 páginas)** aprovados sem regressões.
