# HOT-M | ETAPA 8.2 — MOMENTO 3, LOTE D
## AUDITORIA READ-ONLY: eBOOK (`ebook/route.ts`) → AI CORE GATEWAY

**Data:** 2026-12-16  
**Modo:** `READ-ONLY` (zero alterações ao código-fonte, testes, serviços, Gateway ou configurações; único artefacto criado é este relatório).  
**Rota Auditada:** `src/app/api/v1/ai-studio/ebook/route.ts`  
**Recomendação Final:** **`APTA COM CONDIÇÕES`**

---

## 1. Resumo Executivo
A auditoria integral a `src/app/api/v1/ai-studio/ebook/route.ts` (82 linhas) e a `WhiteboardService.generateEbookFromContent` (`src/modules/ai-studio/whiteboard-service.ts`, L420–679) confirmou um facto crucial: **a rota executa exatamente 1 única chamada LLM por pedido** (e não múltiplas chamadas em loop — a escrita capítulo-a-capítulo ocorre noutras rotas como `ebook/chapter/route.ts` e `auto-prepare-product/route.ts`).

A rota tem **zero impacto financeiro** (sem débito de créditos, sem Ledger) e já possui operação compatível no `AiPolicyEngine` (`EBOOK_GENERATION`). Contudo, a classificação é **`APTA COM CONDIÇÕES`** devido a 3 condições concretas que exigem aprovação explícita antes de implementar:
1. **Alteração cirúrgica no serviço partilhado (`whiteboard-service.ts`):** como `callGroqChatWithFailover` vive dentro de `WhiteboardService.generateEbookFromContent` (L482), será necessário adicionar um parâmetro opcional de injeção de executor (`executeLlm?`) preservando 100% de retrocompatibilidade para os outros chamadores (`auto-prepare-product`, `autonomous-gateway-service`, `whiteboard-service.test.ts`).
2. **Atualização de 1 asserção estática em `phase6-homologation.test.ts:391`:** o teste ainda exige literalmente `runWithAiUsageContext` em `ebook/route.ts` (precisará aceitar `runWithAiUsageContext || AiCoreGateway.execute`, igual à Opção A do Lote B).
3. **Confirmação de RBAC `EBOOK_GENERATION`:** manter `CREATOR`/`ADMIN`/`SUPER_ADMIN` em `ai-policy-engine.ts` intocado (`BUYER` → `403`, sem fallback `EBOOK_TEMPLATE_ENGINE`).

---

## 2. Estado da Working Tree (Fase A)
- **Raiz do projeto:** `C:\Users\HP\Desktop\HOT-M`
- **Branch atual:** `master`
- **Estado (`git status --short`):** `59` ficheiros (`28` modificados, `31` não rastreados — incluindo Lotes B e C).
- **Migrações homologadas confirmadas em disco:** `lms/lessons/[id]/tutor/route.ts`, `ai-studio/ebook/ideate/route.ts` e núcleo `src/modules/ai-core/` intactos. Todas as alterações locais preexistentes foram preservadas.

## 3. Arquitetura Atual da Rota
- **Ficheiro:** `src/app/api/v1/ai-studio/ebook/route.ts` (`82` linhas, `export const maxDuration = 60`).
- **Fluxo:** `POST` → `AuthService.getCurrentSession()` → `ebookRequestSchema.safeParse(body)` → `runWithAiUsageContext(...)` → `WhiteboardService.generateEbookFromContent(...)` → `{ success: true, ebook }`.
- **Consumidor Frontend:** `src/components/ebook-studio/EbookStudioWorkspace.tsx:406` (`handleGenerateOutlineWithAi()`, enviando `outlineOnly: true`).

## 4. Fluxo de Autenticação
- **Atual (L35–38):** usa apenas `AuthService.getCurrentSession()` (sem `supabase.auth.getUser()` nem verificação cruzada `session.id === authData.user.id`).
- **Erro externo (L78–80):** expõe `err.message` bruto em HTTP `400` (risco de vazamento de mensagens internas a corrigir com `normalizeAiError().toPublicError()`).
- **Na futura migração:** adotar `supabase.auth.getUser()` + `session.id === authenticatedUserId` + `createTrustedAuthIdentity(..., authSource: 'SUPABASE_AUTH')`.

## 5. Fluxo de Execução IA, 6. Análise do WhiteboardService & 7. Número e Sequência de Chamadas
- **Chamada única identificada:** `WhiteboardService.generateEbookFromContent` (L420–679) executa **exatamente 1 chamada** a `callGroqChatWithFailover` em **L482–527**:
  - Parâmetros: `temperature: 0.55`, `maxTokens: 4000`, `jsonMode: true`, `preferLongFormCloud: true`, `apiKey: input.groqApiKey`.
  - Não invoca `generateEbookChapter` nem qualquer outra chamada IA (sequencial ou paralela).
- **Parsing e Fallback local:**
  - Se `groqRes?.content` produzir JSON válido com `title` e `chapters.length > 0`, normaliza capítulos/imagens/gráficos e devolve `generatedBy: 'GROQ_AI'` (L529–588).
  - Se a IA falhar, retornar `null` ou JSON inválido, executa o motor determinístico local `generatedBy: 'EBOOK_TEMPLATE_ENGINE'` (L594–678), sem chamadas de rede.
- **Outros chamadores de `WhiteboardService.generateEbookFromContent`:**
  1. `src/app/api/v1/ai-studio/auto-prepare-product/route.ts:167`
  2. `src/modules/agents/autonomous-gateway-service.ts:485`
  3. `src/tests/unit/whiteboard-service.test.ts:44,71`
- **Cancelamento:** `WhiteboardService` ainda não propaga `AbortSignal`, mas o `AiExecutionManager` suporta guarda de timeout e `AbortSignal` quando invocado via `AiCoreGateway.execute()`.

## 8. Compatibilidade com AI Core Gateway (`src/modules/ai-core/`)
- **Operação de política:** `EBOOK_GENERATION` **já está registada** em `src/modules/ai-core/policies/ai-policy-engine.ts:49` (`allowedRoles: CREATOR | ADMIN | SUPER_ADMIN`, `maxTokensLimit: 8192`, `maxTimeoutMs: 55000`) — totalmente compatível com `maxTokens: 4000` e `preferLongFormCloud: true` sem modificar o Gateway nem o Policy Engine!
- **Integração limpa sem quebrar outros chamadores:** injetar um callback opcional `executeLlm?` em `WhiteboardService.generateEbookFromContent`:
  - `ebook/route.ts` passa `executeLlm` que chama `AiCoreGateway.execute({ module: 'ebook-studio', operation: 'EBOOK_GENERATION', ... }, { identity, supabaseClient: db })`.
  - Se `AiCoreGateway.execute()` lançar `PROVIDER_UNAVAILABLE` ou `PROVIDER_TIMEOUT`, o callback devolve `null` para acionar `EBOOK_TEMPLATE_ENGINE`; se lançar `AUTHENTICATION_ERROR`, `AUTHORIZATION_ERROR`, `VALIDATION_ERROR`, `POLICY_VIOLATION` ou erro inesperado, **re-lança** para a rota devolver HTTP `401`/`403`/`400`/`500` normalizado (nunca mascarado em `EBOOK_TEMPLATE_ENGINE`).

## 9. Observabilidade 8.1
- **Atual:** `ebook/route.ts:50-75` envolve `generateEbookFromContent` em `runWithAiUsageContext` (`userId`, `productId`, `projectId`).
- **Na futura migração:** remover `runWithAiUsageContext` direto da rota e delegar ao `AiCoreGateway.execute()` (via `runWithinObservedAiContext`). Garante exatamente **1 evento** em sucesso (`ACTUAL`), **0 eventos** em indisponibilidade/timeout sem consumo confirmado (sem custos fictícios) e zero duplicação.

## 10. Integridade Financeira
- **Verificação:** nem `ebook/route.ts` nem `WhiteboardService.generateEbookFromContent` importam `AiCreditsService` ou tocam em `ledger_*`, `ai_credit_wallets`, `ai_credit_transactions`, `orders`, `payments`, `offers`, `prices`, `withdrawals`, `refunds`, `AI_PLANS` ou `AI_OPERATION_COSTS`. Zero impacto financeiro.

## 11. Contrato HTTP e Frontend
- **Método:** `POST /api/v1/ai-studio/ebook`
- **Pedido (Zod `ebookRequestSchema`):** `title` (2..200), `topic` (2..240), `targetAudience?`, `authorName?`, `marketPreset?`, `coverTheme?`, `producerKnowledge?` (<=12000), `chaptersCount?` (1..15, default 5), `minWordsPerChapter?` (1500..5000), `language?`, `tone?`, `outlineOnly?`, `scenes?`, `productId?` (uuid), `projectId?` (uuid).
- **Resposta sucesso (`200`):** `{ success: true, ebook: GeneratedEbook }` (`generatedBy: 'GROQ_AI' | 'EBOOK_TEMPLATE_ENGINE'`).
- **Erros:** `401` (não autenticado), `403` (`BUYER` bloqueado por `EBOOK_GENERATION`), `400` (Zod inválido sem expor `details` internos), `500` (erro inesperado normalizado).
- **Frontend (`EbookStudioWorkspace.tsx:406-441`):** consome `res.ok`, `data.ebook` e `data.error` — 100% preservado.

## 12. Testes Existentes & 13. Testes Futuros Necessários
- **Existentes:** `src/tests/unit/whiteboard-service.test.ts` (testa `generateEbookFromContent` diretamente); checks estáticos em `phase6-homologation.test.ts:391` e `phase8-1-instrumentation-and-config.test.ts:250`. Não existe teste dedicado à rota `ebook/route.ts`.
- **Futuros necessários (`src/tests/integration/ebook-route-gateway-migration.test.ts`):** sucesso via Gateway (`EBOOK_GENERATION`, `maxTokens: 4000`, `jsonMode: true`, `preferLongFormCloud: true`), 401 sem auth / identidade divergente, 403 `BUYER` (sem fallback), 200 `CREATOR`/`ADMIN`, 400 Zod sem expor `details`, fallback `EBOOK_TEMPLATE_ENGINE` em `PROVIDER_UNAVAILABLE` / `PROVIDER_TIMEOUT` / JSON inválido, erro inesperado normalizado (500 sem fallback e sem segredos), observabilidade 8.1 (1 evento em sucesso, 0 em falha sem consumo), integridade financeira e regressão de `whiteboard-service.test.ts`.

## 14. Ficheiros Potencialmente Afetados (Âmbito Mínimo)
- **Modificar (3 ficheiros):**
  1. `src/app/api/v1/ai-studio/ebook/route.ts`
  2. `src/modules/ai-studio/whiteboard-service.ts` *(apenas parâmetro opcional `executeLlm?` em `generateEbookFromContent`, mantendo fallback default para `callGroqChatWithFailover`)*
  3. `src/tests/integration/phase6-homologation.test.ts` *(1 linha: aceitar `runWithAiUsageContext || AiCoreGateway.execute` na verificação estática)*
- **Criar (1 ficheiro):** `src/tests/integration/ebook-route-gateway-migration.test.ts`
- **Intocados:** `AiCoreGateway`, `ai-policy-engine.ts`, `ai-usage-tracker.ts`, `groq-client.ts`, `ai-credits-service.ts`, Ledger, `EbookStudioWorkspace.tsx`, `auto-prepare-product/route.ts`, `autonomous-gateway-service.ts`.

## 15. Riscos Técnicos
- **Risco 1 (Regressão nos outros chamadores de `generateEbookFromContent`):** mitigado tornando `executeLlm?` estritamente opcional com default idêntico ao atual (`callGroqChatWithFailover`).
- **Risco 2 (RBAC `BUYER` → `403`):** idêntico ao Lote C (`EBOOK_GENERATION` exige `CREATOR`/`ADMIN`/`SUPER_ADMIN`).
- **Risco 3 (Teste estático `phase6-homologation.test.ts:391`):** quebraria se não fosse autorizado atualizar essa linha para aceitar `AiCoreGateway.execute`.

## 16. Matriz de Aceitação (LD-AC1 a LD-AC10)

| ID | Critério | Estado | Evidência |
|---|---|---|---|
| LD-AC1 | Estado local identificado e preservado | **CUMPRIDO** | `master`, `59` ficheiros (`28 M`, `31 ??`), zero alterações no working tree |
| LD-AC2 | Autenticação e RBAC analisados | **CUMPRIDO** | `ebook/route.ts:35-38` + `ai-policy-engine.ts:49` (`EBOOK_GENERATION`) |
| LD-AC3 | Execução IA completamente mapeada | **CUMPRIDO** | Confirmada 1 única chamada LLM (`whiteboard-service.ts:482-527`) |
| LD-AC4 | `WhiteboardService` analisado | **CUMPRIDO** | L420–679 lidas integralmente + todos os 3 chamadores mapeados |
| LD-AC5 | Compatibilidade com Gateway verificada | **CUMPRIDO** | `EBOOK_GENERATION` compatível sem alterar Gateway/Policy Engine |
| LD-AC6 | Observabilidade analisada | **CUMPRIDO** | `ebook/route.ts:50-75` + transição para `runWithinObservedAiContext` |
| LD-AC7 | Integridade financeira verificada | **CUMPRIDO** | Zero uso de `AiCreditsService`, Ledger, pagamentos ou preços |
| LD-AC8 | Contrato HTTP e frontend analisados | **CUMPRIDO** | `ebookRequestSchema` + `EbookStudioWorkspace.tsx:406-441` |
| LD-AC9 | Plano de testes e impacto delimitados | **CUMPRIDO** | 3 ficheiros modificados + 1 teste criado + 0 alterações no Gateway |
| LD-AC10 | Nenhuma alteração não autorizada realizada | **CUMPRIDO** | Zero edições em código/testes; apenas este relatório documental criado |

## 17. Recomendação Final
**`APTA COM CONDIÇÕES`** — A rota `src/app/api/v1/ai-studio/ebook/route.ts` está pronta para ser a terceira migração controlada para `AiCoreGateway.execute()`, condicionada à sua aprovação expressa dos 3 pontos:
1. Autorizar a adição do parâmetro opcional `executeLlm?` em `WhiteboardService.generateEbookFromContent` (`src/modules/ai-studio/whiteboard-service.ts`) preservando 100% dos outros chamadores.
2. Autorizar a atualização da asserção estática em `src/tests/integration/phase6-homologation.test.ts:391` para aceitar `runWithAiUsageContext || AiCoreGateway.execute`.
3. Confirmar a manutenção estrita do RBAC `EBOOK_GENERATION` (`CREATOR`/`ADMIN`/`SUPER_ADMIN`; `BUYER` → `403`, sem fallback).
