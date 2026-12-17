# HOT-M | ETAPA 8.2 — MOMENTO 3, LOTE C
## AUDITORIA READ-ONLY: AI STUDIO eBOOK IDEATE → AI CORE GATEWAY

**Data:** 2026-12-16  
**Modo:** `READ-ONLY` (zero alterações ao código-fonte, testes, migrações, Gateway ou configurações; único artefacto criado é este relatório).  
**Rota Auditada:** `src/app/api/v1/ai-studio/ebook/ideate/route.ts`  
**Recomendação Final:** **`APTA COM CONDIÇÕES`**

---

## 1. Resumo Executivo
A rota `src/app/api/v1/ai-studio/ebook/ideate/route.ts` (174 linhas) é uma excelente segunda candidata para migração controlada ao `AiCoreGateway.execute()`: executa **1 única chamada LLM direta**, não debita créditos comerciais, não escreve no Ledger nem em tabelas de negócio, já possui validação Zod, já usa `runWithAiUsageContext` (Etapa 8.1) e já tem a operação `EBOOK_IDEATION` registada no `AiPolicyEngine`.

Contudo, a auditoria identificou **2 condições concretas** que exigem decisão explícita antes da implementação (justificando a classificação **`APTA COM CONDIÇÕES`**):
1. **Diferença de RBAC (`EBOOK_IDEATION`):** a rota atual aceita qualquer utilizador autenticado, enquanto `ai-policy-engine.ts:51` restringe `EBOOK_IDEATION` a `CREATOR`, `ADMIN` e `SUPER_ADMIN` (bloqueando `BUYER` com `403`).
2. **Separação entre erros de segurança e fallback heurístico:** o bloco `catch {}` atual (L162–164) encaminha qualquer exceção para `buildHeuristicIdeation`. Na migração, erros de autenticação/autorização/política (`401`/`403`/`400`) não podem cair silenciosamente na heurística; apenas indisponibilidade/timeout do fornecedor ou JSON inválido da IA devem acionar `HEURISTIC`.

---

## 2. Estado Real da Working Tree (Fase A)
- **Raiz do projeto:** `C:\Users\HP\Desktop\HOT-M`
- **Branch atual:** `master`
- **Alterações locais (`git status --short`):** `58` ficheiros no total (`28` modificados, `30` não rastreados — correspondentes às Fases 1–8.2 Momento 3 Lote B).
- **Baseline confirmado em disco:**
  - `src/app/api/v1/lms/lessons/[id]/tutor/route.ts` (migrado no Lote B) — **Presente**.
  - `src/modules/ai-core/` (9 ficheiros do Momento 2) — **Presentes**.
  - `src/tests/integration/lms-tutor-gateway-migration.test.ts` — **Presente**.
- **Preservação:** todas as alterações preexistentes da working tree foram integralmente preservadas.

---

## 3. Arquitetura Atual da Rota
- **Ficheiro:** `src/app/api/v1/ai-studio/ebook/ideate/route.ts` (`174` linhas, `export const maxDuration = 60`).
- **Consumidor Frontend:** `src/components/ebook-studio/EbookStudioWorkspace.tsx:285-319` (`handleIdeateConcept()`).
- **Dependências diretas:** `zod`, `createServerSupabaseClient`, `getAdminOrFallbackClient`, `AuthService`, `callGroqChatWithFailover`, `runWithAiUsageContext`, `recommendEditorialTheme` (`src/modules/ebook-studio/visual-composer.ts`).

## 4. Fluxo de Autenticação e Identidade
- **Atual (L80–85):** usa apenas `AuthService(supabase).getCurrentSession()` (retorna `401` se ausente). **Não** invoca `supabase.auth.getUser()` nem valida correspondência cruzada `session.id === authData.user.id`.
- **Alinhamento necessário na migração:** replicar o padrão homologado do LMS Tutor (`supabase.auth.getUser()` + `session.id === authenticatedUserId` + `createTrustedAuthIdentity({ userId, roles: session.roles, authSource: 'SUPABASE_AUTH' })`).

## 5. Fluxo de Execução IA
- **Chamada:** 1 única chamada direta a `callGroqChatWithFailover` (L111–143) com `jsonMode: true`, `temperature: 0.65`, `maxTokens: 1600`.
- **Failover/Fallback:** failover multi-cloud herdado de `groq-client.ts` (Groq → Gemini → OpenRouter → OpenAI); se falhar ou se `JSON.parse(completion.content)` falhar/estiver incompleto, devolve `buildHeuristicIdeation(...)` (`generatedBy: 'HEURISTIC'`, HTTP `200`).
- **Sem chamadas paralelas nem serviços intermédios.**

## 6. Compatibilidade com AI Core Gateway (`src/modules/ai-core/`)
- **Operação de política:** `EBOOK_IDEATION` **já existe** em `ai-policy-engine.ts:51` (`maxTokensLimit: 4096`, `maxTimeoutMs: 45000`, compatível com `maxTokens: 1600` da rota).
- **Contrato de pedido:** `jsonMode: true`, `temperature: 0.65`, `maxTokens: 1600`, `productId`, `projectId` e `metadata: { route: 'ebook/ideate', topic }` são 100% suportados por `aiGatewayRequestSchema` sem alterar o Gateway.
- **Condição de RBAC:** `EBOOK_IDEATION` em `ai-policy-engine.ts:51` exige `CREATOR_AND_ADMIN_ROLES` (`CREATOR`, `ADMIN`, `SUPER_ADMIN`). Um utilizador recém-registado apenas com papel `BUYER` que abra o AI Studio receberia `403 AUTHORIZATION_ERROR` (antes recebia `200`). Decisão requerida antes de migrar.

## 7. Observabilidade 8.1
- **Atual (L101–144):** envolve `callGroqChatWithFailover` em `runWithAiUsageContext` com `userId: session.id`, `productId: productId ?? null`, `projectId: projectId ?? null`, `operationType: 'CHAT_COMPLETION'`.
- **Na futura migração:** remover `runWithAiUsageContext` direto e delegar em `AiCoreGateway.execute(..., { identity, supabaseClient: db })`, garantindo 1 único evento em `ai_usage_cost_events`, zero duplicação e zero custos fictícios em `PROVIDER_UNAVAILABLE`/`PROVIDER_TIMEOUT`.

## 8. Integridade Financeira
- **Interação com tabelas/estruturas financeiras:** **NENHUMA**.
  - Não importa nem invoca `AiCreditsService`.
  - Não lê nem escreve em `ledger_*`, `ai_credit_wallets`, `ai_credit_transactions`, `orders`, `payments`, `offers`, `prices`, `withdrawals`, `refunds`, `AI_PLANS` ou `AI_OPERATION_COSTS`.
  - `recommendEditorialTheme` é função pura determinística sem efeitos secundários.

## 9. Contrato HTTP
- **Método:** `POST /api/v1/ai-studio/ebook/ideate`
- **Pedido (Zod `ideateSchema`):** `{ topic: string (3..260), targetAudience?: string (<=240), tone?: string (<=120), language?: 'pt-AO'|'pt-PT'|'en'|'fr'|'es' (default 'pt-AO'), chaptersCount?: int (3..15, default 6), productId?: uuid, projectId?: uuid }`.
- **Sucesso IA (`200`):** `{ success: true, ideation: EditorialIdeationResult (generatedBy: 'AI') }`.
- **Fallback Heurístico (`200`):** `{ success: true, ideation: EditorialIdeationResult (generatedBy: 'HEURISTIC') }`.
- **Erros atuais:** `401` (`Não autenticado`), `400` (`Dados inválidos para ideação editorial` + `details`), `400` no `catch` externo (L171–172 expõe `err.message` bruto — **risco de segurança a corrigir na migração** com `normalizeAiError().toPublicError()`).
- **Frontend (`EbookStudioWorkspace.tsx:303-313`):** espera `res.ok`, `data.ideation` (`titles`, `refinedObjective`, `refinedAudience`, `recommendedThemeId`, `suggestedChapters`) e `data.error` em erro.

## 10. Testes Existentes e Resultados
- **Testes dedicados a `ebook/ideate`:** **Inexistentes** atualmente.
- **Referência existente:** apenas verificação estática de observabilidade em `src/tests/integration/phase8-1-instrumentation-and-config.test.ts:252` (que já aceita `runWithAiUsageContext` ou `AiCoreGateway.execute` após o Lote B).
- **Execução de testes nesta auditoria:** não executados (auditoria puramente read-only; baseline mais recente reportado e homologado no Lote B: `94/94` suites, `388/388` testes, build código `0`).

## 11. Ficheiros Previstos para Futura Migração (Âmbito Mínimo)
- **Modificar (1 ficheiro):** `src/app/api/v1/ai-studio/ebook/ideate/route.ts` *(zero alterações necessárias em `phase8-1-instrumentation-and-config.test.ts`, que já suporta `AiCoreGateway.execute`!)*.
- **Criar (1 ficheiro):** `src/tests/integration/ebook-ideate-gateway-migration.test.ts` (cobrindo os 12 cenários obrigatórios da Fase E).
- **Condicional (apenas se aprovado na Condição 1):** `src/modules/ai-core/policies/ai-policy-engine.ts` caso decida permitir `BUYER` em `EBOOK_IDEATION`; caso contrário, **0 alterações** ao Gateway.
- **Intocados obrigatoriamente:** `ai-usage-tracker.ts`, `groq-client.ts`, `ai-credits-service.ts`, `LedgerService`, `EbookStudioWorkspace.tsx`, migrações SQL e todas as outras 16 rotas.

## 12. Riscos e Dependências
- **Risco 1 (RBAC `BUYER` → `403`):** quebra silenciosa para utilizadores novos sem role `CREATOR` caso `EBOOK_IDEATION` mantenha `CREATOR_AND_ADMIN_ROLES` e o UI permita abrir o Estúdio Editorial antes de criar o 1.º produto.
- **Risco 2 (`JSON.parse` de saída da IA):** se a IA devolver JSON malformado (mesmo com `jsonMode: true`), o `JSON.parse` deve continuar a cair em `buildHeuristicIdeation` (observando que nesse caso houve consumo real da chamada LLM já registado pelo observer 8.1 — sem duplicação).
- **Risco 3 (Exposição de `err.message` em L171):** a eliminar usando `normalizeAiError().toPublicError()`.

## 13. Matriz de Critérios de Aceitação da Auditoria (LC-AC1 a LC-AC9)

| ID | Critério | Estado | Evidência |
|---|---|---|---|
| LC-AC1 | Estado local identificado e preservado | **CUMPRIDO** | `master`, `58` ficheiros (`28 M`, `30 ??`), zero alterações ao working tree |
| LC-AC2 | Autenticação e identidade analisadas | **CUMPRIDO** | `ideate/route.ts:80-85` inspecionado; gap `auth.getUser()` identificado |
| LC-AC3 | Validação e contrato HTTP analisados | **CUMPRIDO** | `ideateSchema` (L15–23) + consumidor `EbookStudioWorkspace.tsx:285-319` |
| LC-AC4 | Compatibilidade com AI Core Gateway verificada | **CUMPRIDO** | `EBOOK_IDEATION` verificado em `ai-policy-engine.ts:51` + condição RBAC documentada |
| LC-AC5 | Observabilidade 8.1 analisada | **CUMPRIDO** | `runWithAiUsageContext` (L101–144) analisado; compatível sem duplicação |
| LC-AC6 | Integridade financeira verificada | **CUMPRIDO** | Zero uso de `AiCreditsService`, `ledger_*`, `orders`, `payments` ou preços |
| LC-AC7 | Testes e cobertura analisados | **CUMPRIDO** | Confirmada ausência de testes dedicados e existência de check estático em `phase8-1` |
| LC-AC8 | Âmbito futuro delimitado | **CUMPRIDO** | 1 rota modificada + 1 teste criado (+ decisão condicional sobre RBAC) |
| LC-AC9 | Nenhuma alteração realizada | **CUMPRIDO** | Zero alterações em código/testes; apenas este relatório documental criado |

## 14. Recomendação Final
**`APTA COM CONDIÇÕES`** — A rota `src/app/api/v1/ai-studio/ebook/ideate/route.ts` está tecnicamente pronta para ser a segunda migração controlada para o `AiCoreGateway.execute()`, condicionada à sua decisão expressa sobre:
1. **Política RBAC de `EBOOK_IDEATION`:** manter estritamente `CREATOR`/`ADMIN`/`SUPER_ADMIN` (`ai-policy-engine.ts` intocado, retornando `403` a `BUYER`) **ou** autorizar explicitamente `BUYER` em `EBOOK_IDEATION` para não bloquear criadores em onboarding no AI Studio.
2. **Separação estrita de erros vs. fallback heurístico:** garantir que apenas `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT` ou JSON inválido acionam `buildHeuristicIdeation`, enquanto erros `401`/`403`/`400` retornam erro HTTP sanitizado.
