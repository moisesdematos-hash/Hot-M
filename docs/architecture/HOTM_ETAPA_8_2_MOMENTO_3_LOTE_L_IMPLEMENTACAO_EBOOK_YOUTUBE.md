# HOT-M — Etapa 8.2 · Momento 3 · Lote L
## Implementação da Migração: eBook YouTube (`POST /api/v1/ai-studio/ebook/youtube`) → AI Core Gateway

**Data:** 2026-12-16  
**Projecto:** HOT-M  
**Etapa:** 8.2 — AI Core Gateway  
**Momento:** 3 — Migração Progressiva de Consumidores LLM  
**Lote:** L — eBook YouTube (`POST /api/v1/ai-studio/ebook/youtube`)  
**Operação de política:** `EBOOK_IDEATION`  
**Branch / HEAD:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0`

---

## 1. Resumo Executivo

Foi concluída em ambiente local a décima primeira migração controlada de consumidores LLM para `AiCoreGateway.execute()`, abrangendo o modo `analyze_original` da rota `POST /api/v1/ai-studio/ebook/youtube` com a política pré-existente `EBOOK_IDEATION`.

As acções sem LLM (`fetch_conversion_source` e `convert_content`), o contrato HTTP/JSON, o teste unitário legado (`ebook-studio-youtube.test.ts`), a observabilidade 8.1 e a integridade financeira foram integralmente preservados.

---

## 2. Escopo Exacto (4 Ficheiros Autorizados)

| # | Acção | Ficheiro | Finalidade |
|---|---|---|---|
| 1 | Modificado | `src/modules/ebook-studio/youtube-service.ts` | Adição de 2.º argumento opcional `options?: { executeLlm?: ... }` em `generateOriginalInspirationFromYouTube`; validação estrutural Zod (`aiYouTubeBlueprintResponseSchema`) via `parseAndValidateYouTubeBlueprint`; isolamento estrito do fallback heurístico fora da chamada Gateway e da construção do blueprint; preservação integral do caminho legado `callGroqChatWithFailover`. |
| 2 | Modificado | `src/app/api/v1/ai-studio/ebook/youtube/route.ts` | Migração de `analyze_original` para `AiCoreGateway.execute()` (`module: 'ebook-studio'`, `operation: 'EBOOK_IDEATION'`, `creditsConsumed: 0`); autenticação cruzada (`supabase.auth.getUser()` + `AuthService.getCurrentSession()` com `session.id === authenticatedUserId`); `createTrustedAuthIdentity('SUPABASE_AUTH')`; HTTP `400` dedicado para JSON malformado; UUIDs opcionais (`"" → null`) para `productId`, `projectId` e `studioProjectId`; fallback restrito a `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT` e JSON inválido/vazio/estruturalmente inválido; sanitização de erros com `normalizeAiError().toPublicError()`; remoção de `runWithAiUsageContext` directo na rota; preservação integral de `fetch_conversion_source` e `convert_content`. |
| 3 | Criado | `src/tests/integration/ebook-youtube-gateway-migration.test.ts` | Suite dedicada de integração cobrindo `analyze_original` (normal + `regenerateTitlesOnly`), `convert_content` sem LLM, auth cruzada, anti-spoofing, RBAC completo (`CREATOR`/`ADMIN`/`SUPER_ADMIN` vs `BUYER`/`AFFILIATE`), fallback restrito vs propagação `401`/`403`/`400`/`500` + erro interno em `nextEditorialId`, observabilidade 8.1 (mock), anti-escrita financeira e retrocompatibilidade. |
| 4 | Criado | `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_L_IMPLEMENTACAO_EBOOK_YOUTUBE.md` | Documentação técnica e evidências do Lote L. |

---

## 3. Política, Segurança e Isolamento de Fallback

- **Política aplicada:** `EBOOK_IDEATION` (`CREATOR`, `ADMIN`, `SUPER_ADMIN`, `maxTokensLimit: 4_096`, `maxTimeoutMs: 45_000`) — parâmetros `maxTokens: 2200` e `temperature: 0.7 | 0.85` sem clamping.
- **Fallback heurístico permitido apenas em:** `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT`, resposta vazia, JSON inválido ou JSON estruturalmente inválido (falha Zod).
- **Erros que NUNCA accionam fallback:** `AUTHENTICATION_ERROR` (`401`), `AUTHORIZATION_ERROR` (`403`), `POLICY_VIOLATION` (`400`), `VALIDATION_ERROR` (`400`) e erros internos inesperados (`500` sanitizado sem fuga de segredos ou stack traces).

---

## 4. Evidências de Testes e Build

| Verificação | Resultado | Detalhe | Código de saída |
|---|---|---|---|
| Testes direccionados (4 ficheiros, incl. legado `ebook-studio-youtube.test.ts`) | **PASS** | `4/4` ficheiros, `25/25` testes (`4.94s`) | `0` |
| Suite completa (`npm run test:all`) | **PASS** | `104/104` ficheiros, `449/449` testes (`33.54s`) | `0` |
| Build de produção (`npm run build`) | **PASS** | `Compiled successfully in 21.7s`, lint/typecheck OK, `122/122` páginas (`1m40s`) | `0` |

**Ressalva factual:** Nos testes automatizados, a persistência de `ai_usage_cost_events` foi validada contra cliente Supabase mockado em memória (`buildMockDb()`) e o oEmbed do YouTube/LLM foram mockados localmente. A persistência real numa instância Supabase viva e chamadas pagas reais a fornecedores LLM **não foram executadas** neste lote.

---

## 5. Integridade Financeira e Estado Git

- **Integridade financeira:** `creditsConsumed: 0`, zero escritas em tabelas financeiras, `AI_PLANS` e `AI_OPERATION_COSTS` preservados.
- **Delta Git (vs baseline pré-Lote L `TOTAL=72`, `STAGED=0`, `MOD=33`, `UNTRACKED=39`):**
  - `+1 MOD`: `src/modules/ebook-studio/youtube-service.ts` (`src/app/api/v1/ai-studio/ebook/youtube/route.ts` já constava em `MOD`)
  - `+1 UNTRACKED`: `src/tests/integration/ebook-youtube-gateway-migration.test.ts` (`docs/architecture/` já era pasta untracked)
  - Resultado esperado: `TOTAL = 74` (`STAGED = 0`, `MOD = 34`, `UNTRACKED = 40`).
- **Acções proibidas:** Sem `commit`, sem `push`, sem `deploy`, sem migrações SQL e sem início do Lote M.

---

## 6. Estado Final

**LOTE L — IMPLEMENTAÇÃO CONCLUÍDA / AGUARDA AUDITORIA INDEPENDENTE E HOMOLOGAÇÃO.**
