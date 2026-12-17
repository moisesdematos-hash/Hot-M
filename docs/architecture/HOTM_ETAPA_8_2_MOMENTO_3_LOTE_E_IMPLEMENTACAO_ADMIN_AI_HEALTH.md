# HOT-M | ETAPA 8.2 — MOMENTO 3, LOTE E
## IMPLEMENTAÇÃO DA QUARTA MIGRAÇÃO CONTROLADA: ADMIN AI HEALTH → AI CORE GATEWAY

## 1. Objetivo
Migrar exclusivamente o handler `POST` da rota `src/app/api/v1/admin/ai-health/route.ts` de chamada direta a `callGroqChatWithFailover` para `AiCoreGateway.execute()` com a operação `ADMIN_DIAGNOSTIC`, preservando integralmente o `GET`, o contrato frontend (`AiHealthAdminPanel.tsx`), a segurança, a observabilidade da Etapa 8.1 e a integridade financeira.

## 2. Arquitetura Antes e Depois
- **Antes:** `requireAdminSession()` consultava apenas `AuthService.getCurrentSession()`; `POST` invocava `callGroqChatWithFailover` diretamente sem `runWithAiUsageContext`, sem `TrustedAuthIdentity` e sem `AiCoreGateway`; erros devolviam `err.message` bruto em HTTP `500`.
- **Depois:** `requireAdminSession()` valida em paralelo `supabase.auth.getUser()` e `AuthService.getCurrentSession()` exigindo `session.id === authenticatedUserId` e papel `ADMIN`/`SUPER_ADMIN`; `POST` constrói `TrustedAuthIdentity` selada (`authSource: 'SUPABASE_AUTH'`) e invoca `AiCoreGateway.execute({ module: 'admin', operation: 'ADMIN_DIAGNOSTIC', temperature: 0, maxTokens: 12, timeoutMs: 12_000, messages: [{ role: 'user', content: 'Responda apenas com a palavra: OPERACIONAL' }], productId: null, projectId: null, metadata: { route: 'admin/ai-health' } }, { identity, supabaseClient: db, creditsConsumed: 0 })`.

## 3. Ficheiros Alterados e Criados (Estritamente os 3 Autorizados)
1. **Modificado:** `src/app/api/v1/admin/ai-health/route.ts` — endurecimento de `requireAdminSession()` e migração do `POST` para `AiCoreGateway.execute()`, mantendo `GET` intacto.
2. **Criado:** `src/tests/integration/admin-ai-health-gateway-migration.test.ts` — suite dedicada cobrindo Gateway, segurança/RBAC, fallback, normalização de erros, observabilidade 8.1, `GET` e integridade financeira.
3. **Criado:** `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_E_IMPLEMENTACAO_ADMIN_AI_HEALTH.md` (este documento).

Nenhum ficheiro fora do âmbito (`src/modules/ai-core/`, `ai-usage-tracker.ts`, `groq-client.ts`, serviços partilhados, tabelas/serviços financeiros ou rotas anteriores) foi modificado.

## 4. Identidade, RBAC e Política Utilizada
- **Identidade:** `supabase.auth.getUser()` + `AuthService.getCurrentSession()` (`session.id === authenticatedUserId`) → `createTrustedAuthIdentity({ userId, roles, authSource: 'SUPABASE_AUTH' })`.
- **Política existente (`src/modules/ai-core/policies/ai-policy-engine.ts`):** `ADMIN_DIAGNOSTIC` (`allowedRoles: ['ADMIN', 'SUPER_ADMIN']`, `maxTokensLimit: 512`, `maxTimeoutMs: 15_000`). A chamada usa `maxTokens: 12` e `timeoutMs: 12_000` (zero clamping).
- **Rejeições:** `401` sem sessão ou com identidade divergente; `403` (`AUTHORIZATION_ERROR`) para `BUYER`, `CREATOR`, `AFFILIATE` ou qualquer papel não administrativo — sem chamada ao fornecedor e sem fallback.

## 5. Contratos HTTP e Estratégia de Fallback
- **`GET /api/v1/admin/ai-health`:** `{ success: true, health, platformAiUsage: { activeAiWallets, totalCreditsConsumed } }` (preservado integralmente).
- **`POST` sucesso:** HTTP `200` com `{ success: true, pingOk: true, latencyMs, modelUsed, providerUsed, reply, health }`.
- **`POST` fallback diagnóstico (permitido APENAS em `PROVIDER_UNAVAILABLE` e `PROVIDER_TIMEOUT`):** HTTP `200` com `{ success: true, pingOk: false, latencyMs, modelUsed: null, providerUsed: 'FALLBACK_LOCAL', reply: 'Sem resposta das nuvens (Modo Template ativo)', health }`.
- **`POST` erro de segurança/inesperado (NUNCA aciona fallback):** normalizado por `normalizeAiError().toPublicError()` → `{ error: publicErr.message, code: publicErr.code }` (HTTP `401`/`403`/`400`/`500`), sem segredos nem stack traces.
- **Compatibilidade Frontend:** preservada 100% com `src/components/admin/AiHealthAdminPanel.tsx` (não modificado).

## 6. Observabilidade (Etapa 8.1)
- Execução bem-sucedida: exatamente **1 evento** `ACTUAL` em `ai_usage_cost_events` com `user_id` do admin autenticado, `product_id: null`, `project_id: null` e `credits_consumed: 0`.
- `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT`, `401` e `403`: **0 eventos** de custo (zero consumo fictício, zero duplicação).

## 7. Testes Executados e Build
- **Direcionados + Regressões Gateway (`admin-ai-health`, `lms-tutor`, `ebook-ideate`, `ebook-route`, `ai-core-gateway`):** **5/5 ficheiros, 33/33 testes aprovados** (código `0`, `4.74s`).
- **Suite completa (`npm run test:all`):** **97/97 ficheiros, 405/405 testes aprovados** (baseline anterior: `96/96` / `400/400`; `+1` ficheiro, `+5` testes; código `0`, `33.18s`).
- **Build (`npm run build`):** **código 0**, compilação em `20.0s`, lint e tipos aprovados, **`122/122` páginas geradas**.

## 8. Integridade Financeira e Working Tree
- `0` escritas em `ledger_*`, `ai_credit_wallets`, `ai_credit_transactions`, `orders`, `payments`, `offers`, `prices`, `withdrawals` ou `refunds`; `AI_PLANS` e `AI_OPERATION_COSTS` preservados.
- Working tree pré-Lote E (`61` entradas: `29 M`, `32 ??`) → pós-Lote E (`63` entradas: `30 M`, `33 ??`), acrescentando estritamente `M src/app/api/v1/admin/ai-health/route.ts`, `?? src/tests/integration/admin-ai-health-gateway-migration.test.ts` e o presente documento em `docs/architecture/`. Zero commit, push ou deploy.

## 9. Limitações e Riscos Residuais
- A persistência na tabela `ai_usage_cost_events` foi validada em testes integrados isolados com cliente Supabase mockado (sem escrita em BD de produção/staging).
- `GET /api/v1/admin/ai-health` passou a beneficiar da verificação cruzada `supabase.auth.getUser()` em `requireAdminSession()` (testada explicitamente para `200`/`401`/`403`).

## 10. Matriz de Critérios (LE-01 a LE-12)

| ID | Critério | Estado | Evidência |
|---|---|---|---|
| LE-01 | `POST` migrado para `AiCoreGateway.execute()` (`ADMIN_DIAGNOSTIC`) | **PASS** | `admin/ai-health/route.ts` + Teste A (`gwSpy` chamado 1x) |
| LE-02 | Parâmetros (`maxTokens: 12`, `timeoutMs: 12000`, `temperature: 0`) sem clamping | **PASS** | Teste A (`12 ≤ 512`, `12000 ≤ 15000`) |
| LE-03 | Identidade selada (`getUser()` + `session.id` + `SUPABASE_AUTH`) | **PASS** | `requireAdminSession()` + Testes A e B |
| LE-04 | RBAC (`ADMIN`/`SUPER_ADMIN` `200`; `BUYER`/`CREATOR`/`AFFILIATE` `403` sem fallback) | **PASS** | Testes A e B (`gwSpy` e `fetchSpy` não chamados) |
| LE-05 | Fallback limitado exclusivamente a `PROVIDER_UNAVAILABLE` e `PROVIDER_TIMEOUT` | **PASS** | Teste C (`pingOk: false`, `FALLBACK_LOCAL`) |
| LE-06 | Normalização segura de erros (sem segredos/stacks e sem fallback) | **PASS** | Teste C & D (`500 INTERNAL_ERROR`, sem `gsk_secret`/stack) |
| LE-07 | Observabilidade 8.1 sem duplicação e sem eventos fictícios (`credits_consumed: 0`) | **PASS** | Testes A, B e C (`1` evento em sucesso, `0` em fallback/rejeições) |
| LE-08 | `GET /api/v1/admin/ai-health` preservado integralmente | **PASS** | Teste F (`200` `ADMIN`/`SUPER_ADMIN`, `401`, `403`, payload intacto) |
| LE-09 | Compatibilidade HTTP com `AiHealthAdminPanel.tsx` | **PASS** | Chaves `pingOk`, `latencyMs`, `modelUsed`, `providerUsed`, `reply`, `health` preservadas |
| LE-10 | Suite dedicada e regressão completa aprovadas | **PASS** | `5/5` (`33/33`) + `npm run test:all` `97/97` (`405/405`) |
| LE-11 | Build aprovado (`npm run build`) | **PASS** | Código `0`, `122/122` páginas |
| LE-12 | Integridade financeira, âmbito estrito (3 ficheiros) e working tree preservados | **PASS** | Teste G + `git status --short` (`61 → 63`, zero commit/push/deploy) |

## 11. Declaração de Homologação
A implementação local do Lote E está concluída e validada por testes automatizados e build, **mas a homologação formal depende exclusivamente da aprovação do proprietário**.

**`IMPLEMENTAÇÃO CONCLUÍDA — AGUARDA HOMOLOGAÇÃO HUMANA`**
