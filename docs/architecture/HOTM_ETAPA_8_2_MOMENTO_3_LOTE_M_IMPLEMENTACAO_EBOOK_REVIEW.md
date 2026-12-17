# HOT-M — Etapa 8.2 · Momento 3 · Lote M
## Implementação da Migração: eBook Review (`POST /api/v1/ai-studio/ebook/review`) → AI Core Gateway

**Data:** 2026-12-16  
**Projecto:** HOT-M  
**Etapa:** 8.2 — AI Core Gateway  
**Momento:** 3 — Migração Progressiva de Consumidores LLM  
**Lote:** M — eBook Review (`POST /api/v1/ai-studio/ebook/review`)  
**Operação de política:** `EBOOK_REVIEW`  
**Branch / HEAD:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0`

---

## 1. Resumo Executivo

Foi concluída em ambiente local a décima segunda migração controlada de consumidores LLM para `AiCoreGateway.execute()`, sendo a **primeira rota migrada com consumo real de créditos comerciais** (`AiCreditsService.consumeCredits({ operation: 'REVIEW_OR_EXPAND' })` — 2 créditos para `CREATOR`, 0 para `ADMIN`/`SUPER_ADMIN`).

A ordem de execução foi blindada para garantir que **nenhum crédito seja debitado** antes da validação de autenticação cruzada (`401`), contrato JSON/Zod (`400`), RBAC (`403`) e ownership de `productId`/`projectId` (`403`).

---

## 2. Escopo Exacto (4 Ficheiros Autorizados)

| # | Acção | Ficheiro | Finalidade |
|---|---|---|---|
| 1 | Modificado | `src/modules/ai-studio/whiteboard-service.ts` | Adição de `executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>` em `reviewAndPolishChapter`, propagando erros de segurança/internos no caminho Gateway e preservando integralmente o caminho legado `callGroqChatWithFailover`. |
| 2 | Modificado | `src/app/api/v1/ai-studio/ebook/review/route.ts` | Migração para `AiCoreGateway.execute()` (`module: 'ebook-studio'`, `operation: 'EBOOK_REVIEW'`, `creditsConsumed: creditCheck.cost ?? 0`); autenticação cruzada (`supabase.auth.getUser()` + `AuthService.getCurrentSession()` com `session.id === authenticatedUserId`); `createTrustedAuthIdentity('SUPABASE_AUTH')`; HTTP `400` dedicado para JSON malformado; UUIDs opcionais (`"" → null`) para `productId`, `projectId`, `studioProjectId`; **RBAC pré-créditos** (`CREATOR`/`ADMIN`/`SUPER_ADMIN`); **ownership pré-créditos** de `productId` (`products.creator_id`) e `projectId` (`whiteboard_projects.user_id`) para não-administradores; `getAdminOrFallbackClient(supabase)`; fallback restrito a `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT` e resposta curta `<= 200` chars; `normalizeAiError().toPublicError()`; remoção de `runWithAiUsageContext` directo na rota. |
| 3 | Criado | `src/tests/integration/ebook-review-gateway-migration.test.ts` | Suite de integração cobrindo `CREATOR` (2 créditos) e `ADMIN` (0 créditos), `402` saldo insuficiente sem LLM, auth cruzada (`401`), anti-spoofing, RBAC pré-créditos (`403` sem débito), ownership pré-créditos (`403` sem débito), fallback restrito vs propagação `401`/`403`/`400`/`500`, observabilidade 8.1 (mock), zero escritas no Ledger e retrocompatibilidade. |
| 4 | Criado | `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_M_IMPLEMENTACAO_EBOOK_REVIEW.md` | Documentação técnica e evidências do Lote M. |

---

## 3. Política, Segurança e Integridade Financeira

- **Política aplicada:** `EBOOK_REVIEW` (`CREATOR`, `ADMIN`, `SUPER_ADMIN`, `maxTokensLimit: 8_192`, `maxTimeoutMs: 55_000`) — `maxTokens: 5000`, `temperature: 0.45`, `preferLongFormCloud: true` sem clamping.
- **Ordem de execução blindada:** `Auth cruzada (401)` → `JSON/Zod (400)` → `RBAC (403)` → `Ownership productId/projectId (403)` → `AiCreditsService.consumeCredits (402)` → `AiCoreGateway.execute (EBOOK_REVIEW)`.
- **Integridade financeira:** `AiCreditsService`, `AI_PLANS`, `AI_OPERATION_COSTS.REVIEW_OR_EXPAND` (`2`), Ledger, pagamentos e checkout permaneceram intocados; zero escritas em tabelas de Ledger/encomendas/pagamentos.

---

## 4. Evidências de Testes, Build e Git

| Verificação | Resultado | Detalhe | Código de saída |
|---|---|---|---|
| Testes direccionados (4 ficheiros, incl. legado `whiteboard-service.test.ts`) | **PASS** | `4/4` ficheiros, `29/29` testes (`3.96s`) | `0` |
| Suite completa (`npm run test:all`) | **PASS** | `105/105` ficheiros, `456/456` testes (`37.43s`) | `0` |
| Build de produção (`npm run build`) | **PASS** | `Compiled successfully in 20.2s`, lint/typecheck OK, `122/122` páginas (`1m43s`) | `0` |

**Ressalva factual:** Nos testes automatizados, `ai_credit_wallets`, `ai_credit_transactions`, `products`, `whiteboard_projects`, `ai_usage_cost_events` e chamadas LLM foram validados com mocks em memória (`buildMockDb()`). A persistência real numa instância Supabase viva e chamadas pagas reais a fornecedores LLM **não foram executadas** neste lote. O comportamento pré-existente de não-estorno de créditos em caso de fallback `EDITORIAL_TEMPLATE_ENGINE` permanece documentado sem alteração fora de âmbito.

---

## 5. Estado Final

**LOTE M — IMPLEMENTAÇÃO CONCLUÍDA / AGUARDA AUDITORIA INDEPENDENTE E HOMOLOGAÇÃO.**  
Nenhuma actividade do Lote N foi iniciada. Sem `commit`, sem `push`, sem `deploy` e sem migrações SQL.
