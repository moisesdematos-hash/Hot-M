# HOT-M | ETAPA 8.2 — MOMENTO 3, LOTE G
## IMPLEMENTAÇÃO DA SEXTA MIGRAÇÃO CONTROLADA: MARKETING 360 → AI CORE GATEWAY

## 1. Objectivo da Migração
Migrar exclusivamente a rota `POST /api/v1/ai-studio/marketing-360` para `AiCoreGateway.execute()` com operação `MARKETING_360`, preservando o comportamento funcional, o contrato frontend (`EbookStudioWorkspace.tsx`), o clamping automático de política (`4500 → 4096`), a segurança, a observabilidade da Etapa 8.1 e a integridade financeira.

## 2. Estado Inicial do Repositório
- **Raiz:** `C:\Users\HP\Desktop\HOT-M`
- **Branch / HEAD:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0`
- **Working tree inicial:** `TOTAL = 64` (`STAGED = 0`, `MOD = 30`, `UNTRACKED = 34`).

## 3. Ficheiros Autorizados (4)
1. **Modificado:** `src/modules/ai-studio/whiteboard-service.ts`
2. **Modificado:** `src/app/api/v1/ai-studio/marketing-360/route.ts`
3. **Criado:** `src/tests/integration/marketing-360-gateway-migration.test.ts`
4. **Criado:** `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_G_IMPLEMENTACAO_MARKETING_360.md`

## 4. Alterações Realizadas em Cada Ficheiro
- **`whiteboard-service.ts` (`generateMarketing360Kit`):** adicionado parâmetro opcional `executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>`; extraído `llmOptions: GroqChatOptions` preservando `temperature: 0.65`, `maxTokens: 4500`, `jsonMode: true` e prompts; mantido `callGroqChatWithFailover(llmOptions)` como default retrocompatível.
- **`marketing-360/route.ts` (`POST`):** removida chamada direta a `runWithAiUsageContext`; adicionada validação cruzada `supabase.auth.getUser()` + `AuthService.getCurrentSession()` (`session.id === authenticatedUserId`), tratamento dedicado de JSON HTTP malformado (`400`), normalização UUID opcional (`"" → null`) para `productId`/`projectId`, `createTrustedAuthIdentity('SUPABASE_AUTH')`, execução exclusiva via `AiCoreGateway.execute()` (`MARKETING_360`, `creditsConsumed: 0`), fallback restrito e normalização segura de erros.

## 5. Arquitetura Antes e Depois
- **Antes:** `POST` → `getCurrentSession()` → `request.json()` → `marketing360Schema` (expondo `details` Zod) → `runWithAiUsageContext` → `WhiteboardService.generateMarketing360Kit` → `callGroqChatWithFailover` → `catch` devolvendo `err.message` bruto em `400`.
- **Depois:** `POST` → `Promise.all([auth.getUser(), getCurrentSession()])` (`401` se ausente/mismatch) → `request.json()` em `try/catch` dedicado (`400` seguro) → `marketing360Schema` (UUIDs opcionais com `"" → null`, sem `details`) → `createTrustedAuthIdentity('SUPABASE_AUTH')` → `WhiteboardService.generateMarketing360Kit({ ...kitInput, executeLlm })` → `AiCoreGateway.execute('MARKETING_360')` → `{ success: true, kit }` ou erro normalizado `401`/`403`/`400`/`500`.

## 6. Fluxo de Autenticação e Identidade Confiável
- Validação cruzada obrigatória `supabase.auth.getUser()` + `session.id === authenticatedUserId`.
- Identidade selada via `createTrustedAuthIdentity({ userId: authenticatedUserId, roles: session.roles, authSource: 'SUPABASE_AUTH' })`.
- Imunidade a spoofing de `userId`/`roles` no payload HTTP (verificada em teste dedicado).

## 7. RBAC e Política `MARKETING_360`
- Política existente em `src/modules/ai-core/policies/ai-policy-engine.ts:61` preservada intocada: `allowedRoles: ['CREATOR', 'ADMIN', 'SUPER_ADMIN']`, `maxTokensLimit: 4_096`, `maxTimeoutMs: 45_000`.
- `BUYER` e `AFFILIATE` recebem HTTP `403` (`AUTHORIZATION_ERROR`), com `0` chamadas ao fornecedor, `0` fallback e `0` eventos.

## 8. Parâmetros da Chamada LLM
- `module: 'marketing-360'`, `operation: 'MARKETING_360'`, `temperature: 0.65`, `maxTokens: 4500`, `jsonMode: true`, `creditsConsumed: 0`, `productId`/`projectId` normalizados, `1` única execução LLM por pedido.

## 9. Evidência do Clamping (`4500 → 4096`)
- No Teste 1 (`Grupo A & F`), `globalThis.fetch` intercetou o payload JSON enviado ao fornecedor e comprovou `capturedProviderPayload.max_tokens === 4096`, confirmando que o `AiPolicyEngine` aplicou o limite de `4_096` tokens sem alterar a política nem o serviço.

## 10. Comportamento do Fallback (`MARKETING_TEMPLATE_ENGINE`)
- Permitido apenas em `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT`, JSON inválido ou JSON incompleto.
- Proibido em `400`, `401`, `403`, `AUTHENTICATION_ERROR`, `AUTHORIZATION_ERROR` e erros inesperados (`500`).

## 11. Tratamento de Erros
- Todos os erros não recuperáveis são normalizados por `normalizeAiError().toPublicError()` sem expor chaves API (`gsk_...`), tokens, stack traces ou detalhes internos Zod.

## 12. Compatibilidade Frontend
- Contrato `{ success: true, kit }` e `{ error }` preservado 1:1 com `src/components/ebook-studio/EbookStudioWorkspace.tsx` (não modificado).

## 13. Observabilidade e Integração com Tracker (Etapa 8.1)
- Gerida exclusivamente pelo `AiCoreGateway` → `runWithinObservedAiContext` (sem `AsyncLocalStorage` duplicado).
- Sucesso: `1` evento `ACTUAL` em `ai_usage_cost_events` com `user_id`, `product_id`, `project_id` e `credits_consumed: 0`.
- Rejeições (`400`/`401`/`403`) e falhas sem consumo (`PROVIDER_UNAVAILABLE`/`PROVIDER_TIMEOUT`): `0` eventos.
- **Limitação:** verificado via mocks em memória; persistência real em BD Supabase **não verificada** nesta etapa.

## 14. Integridade Financeira
- `0` chamadas a `AiCreditsService` ou `LedgerService`; `creditsConsumed: 0`.
- Teste anti-escrita (`insert`/`update`/`upsert`/`delete`/`rpc`) comprovou `0` operações financeiras e preservação de `AI_PLANS` e `AI_OPERATION_COSTS`.

## 15. Testes Executados e Resultados
- **Direcionados + Regressões B–F (`9` ficheiros):** `marketing-360-gateway-migration.test.ts` (`6/6`), `whiteboard-service.test.ts` (`6/6`), `ai-core-gateway.test.ts` (`10/10`), `phase8-1-instrumentation-and-config.test.ts` (`9/9`), `lms-tutor-gateway-migration.test.ts` (`6/6`), `ebook-ideate-gateway-migration.test.ts` (`6/6`), `ebook-route-gateway-migration.test.ts` (`6/6`), `admin-ai-health-gateway-migration.test.ts` (`5/5`), `whiteboard-route-gateway-migration.test.ts` (`12/12`) → **`9/9` ficheiros, `66/66` testes aprovados**, `12.54s`, exit code `0`.

## 16. Resultado da Suite Completa (`npm run test:all`)
- **`99/99` ficheiros, `423/423` testes aprovados** (`0` falhas), `59.80s`, exit code `0`.

## 17. Resultado do Build (`npm run build`)
- **Código de saída `0`**, compilado em `20.9s`, lint e verificação de tipos aprovados, **`122/122` páginas geradas**.

## 18. Estado Final da Working Tree
- `TOTAL = 65` (`STAGED = 0`, `MOD = 30`, `UNTRACKED = 35`) — delta estrito de `+1` ficheiro de teste não rastreado (`marketing-360-gateway-migration.test.ts`) + relatório em `docs/architecture/`; `whiteboard-service.ts` e `marketing-360/route.ts` já constavam em `MOD`. Zero commit, push ou deploy.

## 19. Ressalvas e Limitações
- Persistência em `ai_usage_cost_events` validada via mocks em memória (sem validação em BD Supabase real / produção).
- O clamping `4500 → 4096` reduz o teto efetivo em `404` tokens conforme política `MARKETING_360` (comportamento intencional e comprovado por teste).

## 20. Recomendação Final de Homologação
**`APTO PARA HOMOLOGAÇÃO COM RESSALVAS`** *(a homologação formal pertence exclusivamente ao proprietário; Lote H não iniciado).*
