# HOT-M | ETAPA 8.2 — MOMENTO 2: AI CORE GATEWAY (NÚCLEO CENTRAL)

**Data:** 2026-12-16  
**Estado:** `APROVADO` (ambiente local de desenvolvimento; zero alterações em produção, sem commit, sem push e sem deploy; Momento 3 não iniciado).

---

## 1. Objetivo
Implementar a fundação centralizada do **AI Core Gateway** (`src/modules/ai-core/`), permitindo que módulos HOT-M solicitem operações de IA através de uma interface única tipada, independente de fornecedores, integrada com a observabilidade homologada da Etapa 8.1 e com `callGroqChatWithFailover`, preservando intactas todas as estruturas financeiras e comerciais.

## 2. Arquitetura Implementada
```text
src/modules/ai-core/
├── providers/provider-contract.ts      # Contratos tipados independentes de fornecedor
├── errors/ai-core-errors.ts            # 9 códigos padronizados + sanitização robusta de segredos
├── context/request-context.ts          # TrustedAuthIdentity selada (Symbol) + RequestContext
├── validation/request-validator.ts     # Validação Zod + bloqueio de chaves sensíveis em metadata
├── policies/ai-policy-engine.ts        # Allowlist de operações, RBAC e limites técnicos auditáveis
├── observability/ai-usage-observer.ts  # Ponte com AsyncLocalStorage único da Etapa 8.1
├── execution/ai-execution-manager.ts   # Delegação em callGroqChatWithFailover + AbortSignal/timeout
├── gateway/ai-core-gateway.ts          # Ponto único de entrada AiCoreGateway.execute()
└── index.ts                            # Barrel export público
```

## 3. Componentes & 4. Fluxo de Execução
1. **Receção & Validação (`validateAiGatewayRequest`):** valida `module`, `operation`, `messages`, limites numéricos e rejeita chaves sensíveis (`apiKey`, `secret`, `token`, `password`) em `metadata`.
2. **Identidade Confiável (`createTrustedAuthIdentity` / `createAiRequestContext`):** exige objeto selado por `Symbol('HOTM_TRUSTED_AUTH_IDENTITY')` emitido após autenticação validada (`SUPABASE_AUTH` ou `SERVER_VERIFIED`). Objetos planos `{ userId, roles }` forjados pelo cliente são rejeitados com `AUTHENTICATION_ERROR`.
3. **Políticas (`evaluateAiPolicy`):** valida operação contra allowlist explícita (`15` operações suportadas), aplica RBAC (`UserRole`) e impõe limites técnicos (`maxTokens`, `timeoutMs`) devolvendo `AiPolicyDecision` auditável.
4. **Observabilidade 8.1 (`runWithinObservedAiContext`):** reutiliza o único `AsyncLocalStorage` de `ai-usage-tracker.ts`; bloqueia reutilização de contexto incompatível (`CONTEXT_IDENTITY_MISMATCH` / `CONTEXT_SCOPE_MISMATCH`); nunca emite eventos duplicados.
5. **Execução (`executeViaExistingProvider`):** invoca `callGroqChatWithFailover` com suporte a `AbortSignal` (`CANCELLED`) e guarda de timeout (`PROVIDER_TIMEOUT`).
6. **Normalização de Erros (`normalizeAiError`):** devolve `AiCorePublicError` seguro ao cliente (sem mensagens brutas de fornecedores, stack traces ou segredos) preservando diagnóstico interno sanitizado.

## 5. Contratos e Interfaces
`AiProviderContract`, `AiProviderId`, `AiCapability`, `AiMessage`, `AiUsageMetrics`, `AiModelDescriptor`, `AiProviderRequest`, `AiProviderResponse`, `AiProviderErrorInfo` — 100% agnósticos de fornecedor e prontos para adaptadores futuros (Etapa 8.2 Momento 3+).

## 6. Integração com Groq/Failover & 7. Observabilidade 8.1
- `src/core/ai/groq-client.ts` e `src/modules/analytics/ai-usage-tracker.ts` permaneceram **100% inalterados**.
- `executeViaExistingProvider` delega em `callGroqChatWithFailover`, que dispara automaticamente o observer único registado na Etapa 8.1.
- Em rotas já instrumentadas com `runWithAiUsageContext`, `runWithinObservedAiContext` deteta o contexto ativo, valida identidade/escopo e reutiliza-o sem duplicar `creditsConsumed` nem eventos.

## 8. Segurança
- Identidade selada por `Symbol` privado (impede spoofing via JSON/body).
- RBAC explícito sem permissões implícitas.
- Sanitização regex de chaves (`gsk_`, `sk-`, `AIza`), `Bearer`, JWT (`eyJ...`), credenciais em URLs e stack traces.
- Isolamento estrito entre utilizadores concorrentes e rejeição de contexto cruzado.

## 9. Testes & 10. Resultados
- **Suite dedicada `src/tests/unit/ai-core-gateway.test.ts`:** **10/10 testes aprovados** (Gateway, Validação, Políticas, Cancelamento/Timeout, Identidade selada, Isolamento concorrente + bloqueio de contexto cruzado, Observabilidade 8.1 sem duplicação, Sanitização de erros, e Testes Financeiros Independentes).
- **`npm run test:all`:** **93/93 ficheiros aprovados**, **382/382 testes aprovados** (0 falhas).
- **`npm run build`:** concluído com **código 0** (`122/122` páginas, 0 erros de TypeScript/ESLint/Webpack).

## 11. Ficheiros Criados e Modificados
- **Criados (11 ficheiros):** os 9 ficheiros de `src/modules/ai-core/`, `src/tests/unit/ai-core-gateway.test.ts` e este documento.
- **Modificados (0 ficheiros):** nenhum ficheiro existente do repositório foi modificado.

## 12. Limitações & 13. Riscos Residuais
- **Limitações intencionais de âmbito:** não inclui adaptadores concretos de fornecedores, Hybrid Router, Circuit Breaker, reserva/libertação de créditos nem migração das 17 rotas existentes para o Gateway (reservado para momentos/etapas posteriores).
- **Risco residual menor:** `AbortSignal` interrompe a espera no Gateway (`CANCELLED`), mas o `fetch` interno de `groq-client.ts` só propaga `AbortSignal` completo quando o `AiExecutionManager` evoluir para adaptadores nativos.

## 14. Critérios de Aceitação (AC-01 a AC-20)
Todos os 20 critérios (`AC-01` a `AC-20`) foram verificados e demonstrados com evidência real de código, testes (`93/93`, `382/382`) e build (`122/122`, código `0`).

## 15. Estado Final
**`APROVADO`** — Pronto para aprovação humana antes de qualquer avanço para o Momento 3.
