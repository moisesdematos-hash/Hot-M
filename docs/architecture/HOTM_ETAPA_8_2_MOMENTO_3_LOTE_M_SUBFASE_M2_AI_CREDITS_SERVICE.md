# HOT-M — Etapa 8.2 · Momento 3 · Lote M · Subfase M2
## Relatório Técnico — Integração do `AiCreditsService` com as RPCs Atómicas da Subfase M1

**Data:** 2026-12-16  
**Projecto:** HOT-M  
**Branch / HEAD:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0`  
**Base de dados de referência:** `supabase_db_HOT-M-TESTES` (`PostgreSQL 17.11`, ambiente local isolado via PostgREST `http://127.0.0.1:54321`)  
**Estado:** IMPLEMENTAÇÃO CONCLUÍDA — AGUARDA AUDITORIA INDEPENDENTE E HOMOLOGAÇÃO HUMANA

---

## 1. Estado Inicial (Pré-M2)
- **Branch:** `master`
- **HEAD:** `e0e955b78f6403ada16314aa2afa8cde331773d0`
- **Working tree inicial:** `TOTAL = 76` (`STAGED = 0`, `MOD = 34`, `UNTRACKED = 42`)

---

## 2. Inventário dos Ficheiros Analisados
- `src/modules/ai-studio/ai-credits-service.ts` (serviço alvo)
- `supabase/migrations/20260329000000_lote_m1_atomic_ai_credits.sql` (fonte da verdade das 3 RPCs — não modificada)
- `src/modules/ai-core/context/request-context.ts` (`TrustedAuthIdentity` e `isTrustedAuthIdentity` — reutilizados em leitura, não modificados)
- Todos os consumidores de `AiCreditsService` em `src/app/api/` e `src/modules/` (verificada 100% retrocompatibilidade das assinaturas públicas)
- `src/tests/unit/ai-credits-service.test.ts` e `src/tests/integration/ebook-review-gateway-migration.test.ts`

---

## 3. Ficheiros Alterados e Criados (Escopo Exacto da Subfase M2)

| # | Acção | Ficheiro | Motivo |
|---|---|---|---|
| 1 | Modificado | `src/modules/ai-studio/ai-credits-service.ts` | Substituição do débito não atómico por `consume_ai_credits_atomic`; adição de `compensateCredits()`, `transitionOperationState()`, `computeRequestHash()`, `classifyExecutionFailure()`; eliminação do `catch` fail-open; bloqueio de `grantCredits()` para estornos/compensações; suporte tipado a reconciliação privilegiada com `TrustedAuthIdentity` + RBAC (`ADMIN`/`SUPER_ADMIN`/`FINANCE`). |
| 2 | Modificado | `src/tests/unit/ai-credits-service.test.ts` | Cobertura completa dos cenários M2 (consumo atómico, idempotência, conflito de hash, saldo insuficiente, fail-closed em erro/excepção/malformado, compensação `FAILED`, duplicada, rejeição em `PROCESSING`/`SUCCEEDED`/`UNKNOWN`, reconciliação privilegiada com anti-spoofing, bloqueio de `grantCredits`). |
| 3 | Modificado | `src/tests/integration/ebook-review-gateway-migration.test.ts` | Actualização estritamente do mock `buildMockDb().rpc` para simular `consume_ai_credits_atomic` (zero alterações em `ebook/review/route.ts`). |
| 4 | Criado | `src/tests/integration/ai-credits-service-atomic.test.ts` | Teste de integração end-to-end contra **PostgreSQL 17.11 real (`HOT-M-TESTES`)** via `@supabase/supabase-js` + PostgREST (`127.0.0.1:54321`) quando `HOTM_TEST_SUPABASE_URL` local está definido, com guarda de contrato determinístico em modo offline (`npm run test:all`). |
| 5 | Criado | `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_M_SUBFASE_M2_AI_CREDITS_SERVICE.md` | Relatório técnico da Subfase M2. |

**Ficheiros proibidos confirmados intocados:** `ebook/review/route.ts`, `whiteboard-service.ts`, `AiCoreGateway`, `AiPolicyEngine`, `ai-usage-tracker.ts`, `groq-client.ts`, migration M1 (`SHA-256` inalterado), Ledger monetário e planos/preços.

---

## 4. Integração de Cada RPC
1. **`consume_ai_credits_atomic` → `AiCreditsService.consumeCredits()`:** Envia `p_user_id`, `p_operation`, `p_cost`, `p_idempotency_key`, `p_request_hash`, `p_product_id`, `p_project_id`, `p_metadata`. Interpreta `DEBIT_CREATED`, `ALREADY_EXISTS`, `INSUFFICIENT_CREDITS`, `IDEMPOTENCY_CONFLICT`, `INVALID_REQUEST`; qualquer erro/excepção/resposta inválida devolve `allowed: false, outcome: 'PERSISTENCE_ERROR'` (fail-closed).
2. **`compensate_ai_credits_atomic` → `AiCreditsService.compensateCredits()`:** Envia `p_user_id`, `p_operation`, `p_idempotency_key`, `p_reason`, `p_metadata`, `p_reconciled`, `p_reconciled_by`, `p_reconciliation_note`. Quando `reconciled === true`, exige `isTrustedAuthIdentity(operatorIdentity)` + papel `ADMIN`/`SUPER_ADMIN`/`FINANCE` + nota `>= 5` chars; extrai `p_reconciled_by` exclusivamente de `operatorIdentity.userId` (nunca aceita UUID bruto do cliente).
3. **`transition_ai_credit_operation_state` → `AiCreditsService.transitionOperationState()`:** Envia `p_operation_id`, `p_user_id`, `p_next_status`, `p_result_payload`, `p_error_code`. Respeita rigorosamente a máquina de estados da migration M1 (`COMPENSATED` e `SUCCEEDED` terminais).

---

## 5. Contratos TypeScript e Retrocompatibilidade
- A assinatura de `AiCreditsService.consumeCredits()` manteve todos os campos anteriores opcionais/compatíveis (`allowed`, `cost`, `remainingCredits`, `isUnlimited`, `error`), adicionando campos aditivos tipados (`outcome`, `operationId`, `operationStatus`, `debitTransactionId`, `idempotencyKey`, `requestHash`, `resultPayload`).
- Todos os consumidores existentes (`auto-prepare-product`, `ebook/chapter`, `ebook/review`, `template-agent`, `autonomous-gateway-service`) compilam e operam sem alterações nesta subfase.

---

## 6. Estratégia de Idempotência
- `computeRequestHash()` gera SHA-256 canónico (chaves ordenadas deterministicamente).
- Se o chamador fornecer `idempotencyKey` (como fará M3 via `X-Idempotency-Key`), a chave é vinculada a `(user_id, operation, idempotency_key)` + `request_hash`.
- Reutilização com o mesmo hash retorna `ALREADY_EXISTS` (`cost: 0`, sem novo débito); reutilização com hash diferente retorna `IDEMPOTENCY_CONFLICT` (`allowed: false`).

---

## 7. Tratamento de `FAILED`, `UNKNOWN` e `RECONCILIATION_REQUIRED`
- `classifyExecutionFailure()` classifica conservadoramente:
  - `PROVIDER_TIMEOUT`, falhas de rede/socket pós-envio ou erros inesperados após despacho → `UNCERTAIN_UNKNOWN` (nunca `FAILED`, sem compensação automática).
  - Apenas falhas comprovadamente anteriores ao envio ou `PROVIDER_UNAVAILABLE` com ausência confirmada de output ou fallback não-editorial → `DEFINITIVE_FAILED`.
- `UNKNOWN` não pode ser compensado automaticamente; exige escalação `UNKNOWN → RECONCILIATION_REQUIRED` e reconciliação privilegiada com `TrustedAuthIdentity` de operador autorizado.

---

## 8 & 9. Resultados dos Testes (Mock vs PostgreSQL 17.11 Real)

| Suite / Ambiente | Comando | Resultado | Código de saída |
|---|---|---|---|
| **Testes Unitários (Mocks)** | `npx vitest run src/tests/unit/ai-credits-service.test.ts src/tests/integration/ebook-review-gateway-migration.test.ts` | **PASS** (`2/2` ficheiros, `10/10` testes, `3.38s`) | `0` |
| **Teste de Integração Real (`PostgreSQL 17.11` — `HOT-M-TESTES` via PostgREST `127.0.0.1:54321`)** | `HOTM_TEST_SUPABASE_URL=http://127.0.0.1:54321 ... npx vitest run src/tests/integration/ai-credits-service-atomic.test.ts` | **PASS** (`1/1` ficheiro, `1/1` teste end-to-end real, `326ms`) | `0` |
| **Suite Completa do Repositório** | `npm run test:all` | **PASS** (`106/106` ficheiros, `459/459` testes, `35.38s`) | `0` |
| **Build de Produção** | `npm run build` | **PASS** (`Compiled successfully in 20.6s`, lint/typecheck OK, `122/122` páginas, `1m49s`) | `0` |

---

## 10. Verificação de Fail-Closed
- Comprovado em `ai-credits-service.test.ts` (teste 3): erro devolvido pela RPC, excepção lançada (`ECONNRESET`) e resposta malformada (`UNKNOWN_GARBAGE`) retornam sempre `{ allowed: false, cost: 0, outcome: 'PERSISTENCE_ERROR' }`. O antigo `catch` fail-open foi completamente removido.

---

## 11. Verificação do Ledger Monetário
- Zero referências a `ledger_accounts`, `ledger_transactions`, `ledger_entries` ou `LedgerService` em `ai-credits-service.ts`.
- Confirmado no teste real em `PostgreSQL 17.11` (`ledgerAfter === ledgerBefore`).

---

## 12. Estado Final da Working Tree
- **Antes:** `TOTAL = 76` (`STAGED = 0`, `MOD = 34`, `UNTRACKED = 42`)
- **Depois:** `TOTAL = 78` (`STAGED = 0`, `MOD = 35` [`+1` `ai-credits-service.ts`], `UNTRACKED = 43` [`+1` `ai-credits-service-atomic.test.ts`]; `ai-credits-service.test.ts`? ver verificação Git abaixo)
- Sem `commit`, sem `push`, sem `deploy`, sem migrações em produção e **Subfase M3 não iniciada**.

---

## 13. Limitações e Riscos Residuais
1. Os consumidores HTTP actuais (incluindo `ebook/review/route.ts`) ainda não enviam `X-Idempotency-Key` nem invocam `transitionOperationState()`/`compensateCredits()` — esse é o âmbito exclusivo da **Subfase M3**.
2. Em ambientes sem a migration M1 aplicada, `consumeCredits()` passa a falhar fechado (`PERSISTENCE_ERROR`, `allowed: false`) por segurança financeira — a migration M1 é pré-requisito obrigatório antes de deploy.

---

## 14. Matriz de Critérios de Aceitação

| Critério | Estado |
|---|---|
| Consumo atómico via `consume_ai_credits_atomic` | **PASS** |
| Idempotência (`ALREADY_EXISTS`) e conflito de hash (`IDEMPOTENCY_CONFLICT`) | **PASS** |
| Saldo insuficiente (`INSUFFICIENT_CREDITS`) | **PASS** |
| Fail-closed em erro/excepção/resposta inválida da RPC | **PASS** |
| Compensação atómica de `FAILED` e duplicada (`ALREADY_COMPENSATED`) | **PASS** |
| Rejeição de compensação em `PROCESSING`, `SUCCEEDED` e `UNKNOWN` | **PASS** |
| `UNKNOWN` pós-timeout sem compensação automática | **PASS** |
| Reconciliação privilegiada exigindo `TrustedAuthIdentity` + RBAC | **PASS** |
| Bloqueio de `grantCredits()` como compensação/estorno | **PASS** |
| Teste end-to-end contra PostgreSQL 17.11 real (`HOT-M-TESTES`) | **PASS** |
| Preservação de contratos públicos, `npm run test:all` (`459/459`) e `npm run build` (`122/122`) | **PASS** |
| Ledger monetário e ficheiros fora do âmbito intocados | **PASS** |

---

## 15. Recomendação Técnica
**APROVAR A SUBFASE M2** para auditoria independente e posterior autorização formal da **Subfase M3 (`ebook/review/route.ts`)**.

**GATE FINAL:** Subfase M2 concluída. M3 não iniciada.
