# HOT-M — Etapa 8.2 · Momento 3 · Lote M · Subfase M2-C
## Relatório de Correcções das Ressalvas da Auditoria do `AiCreditsService` (`M2-AUD-01` a `M2-AUD-04`)

**Data:** 2026-12-16  
**Projecto:** HOT-M  
**Branch / HEAD:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0`  
**Base de dados isolada:** `supabase_db_HOT-M-TESTES` (`PostgreSQL 17.11` via PostgREST `http://127.0.0.1:54321`)  
**Estado:** IMPLEMENTAÇÃO M2-C CONCLUÍDA — AGUARDA AUDITORIA INDEPENDENTE E HOMOLOGAÇÃO FORMAL

---

## 1. Estado Inicial da Working Tree (Pré-M2-C)
- **Branch:** `master`
- **HEAD:** `e0e955b78f6403ada16314aa2afa8cde331773d0`
- **Working tree:** `TOTAL = 78` (`STAGED = 0`, `MOD = 35`, `UNTRACKED = 43`)

---

## 2. Ficheiros Alterados e Criados (Escopo Exacto M2-C)

| # | Acção | Ficheiro | Motivo |
|---|---|---|---|
| 1 | Modificado | `src/modules/ai-studio/ai-credits-service.ts` | Correcção completa das 4 ressalvas (`M2-AUD-01`, `M2-AUD-02`, `M2-AUD-03`, `M2-AUD-04`) + classe tipada `AiCreditServiceError`. |
| 2 | Modificado | `src/tests/unit/ai-credits-service.test.ts` | Cobertura exaustiva positiva e negativa para `getWallet()`, `grantCredits()`, idempotência e todos os 7 estados de `ALREADY_EXISTS`. |
| 3 | Modificado | `src/tests/integration/ai-credits-service-atomic.test.ts` | Extensão da validação real contra `PostgreSQL 17.11` (`HOT-M-TESTES`) para `ALREADY_EXISTS` em `DEBITED` (`BLOCKED_DEBITED`), `SUCCEEDED` (`RETURN_CACHED_RESULT` com `allowed: false`) e `getWallet()` real. |
| 4 | Criado | `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_M_SUBFASE_M2C_CORRECOES.md` | Documentação técnica das correcções M2-C. |

**Ficheiros proibidos confirmados intocados:** `ebook/review/route.ts`, `whiteboard-service.ts`, `AiCoreGateway`, `AiPolicyEngine`, `ai-usage-tracker.ts`, `groq-client.ts`, migration M1 (`SHA-256` inalterado), RPCs, Ledger monetário, planos/preços e todas as restantes rotas.

---

## 3. Correcção de Cada Ressalva

### M2-AUD-01 — `grantCredits()`
- Exige **`TrustedAuthIdentity`** validada (`isTrustedAuthIdentity(params.actorIdentity)`) emitida no servidor (rejeita ausência ou objectos planos com `UNAUTHORIZED_GRANT`).
- Exige **`grantType` explícito** na allowlist `ADMIN_BONUS | BILLING_SUBSCRIPTION | BILLING_TOPUP | ORDER_FULFILLMENT` (não depende apenas de texto livre `reason`).
- Autorização RBAC e fronteira de beneficiário por tipo:
  - `ADMIN_BONUS`: apenas `ADMIN` / `SUPER_ADMIN`.
  - `ORDER_FULFILLMENT`: apenas `authSource === 'SERVER_VERIFIED'` com `ADMIN` / `SUPER_ADMIN` / `FINANCE`.
  - `BILLING_SUBSCRIPTION` / `BILLING_TOPUP`: apenas o próprio `actorIdentity.userId === userId` (ou `ADMIN`/`SUPER_ADMIN`), impedindo manipulação de beneficiário pelo cliente.
- Bloqueio estrutural de compensação: rejeita tanto termos de compensação/estorno em `reason` quanto chaves de compensação/débito em `metadata` (`debitTransactionId`, `originalDebitKey`, `operationId`, `compensation`, `refund`, etc.) com `COMPENSATION_BYPASS_BLOCKED`.
- Anti-duplicação via `idempotencyKey` (`grant:<grantType>:<userId>:<key>` → `DUPLICATE_GRANT`) e tratamento fail-closed de erros de `insert`/`upsert` (`GRANT_PERSISTENCE_ERROR`).

### M2-AUD-02 — `getWallet()`
- Eliminados todos os retornos de saldos fictícios (`30` ou `999999`) em falhas de leitura/criação/excepção.
- Lança `AiCreditServiceError` explícito em: erro `SELECT` (`WALLET_READ_ERROR`), timeout/excepção (`WALLET_READ_ERROR`), erro `UPSERT` na criação (`WALLET_CREATE_ERROR`) e resposta inválida/corrompida (`WALLET_INVALID_RESPONSE`).
- Distingue explicitamente: carteira existente com saldo `0` (devolve `0`), carteira inexistente com criação confirmada (`!createError` → devolve padrão criado), e privilégio ilimitado apenas após leitura confirmada sem erro.

### M2-AUD-03 — Idempotência em `consumeCredits()`
- Adicionado campo explícito `idempotencyGuaranteed: boolean`.
- Quando `idempotencyKey` é fornecida: `idempotencyGuaranteed: true`, hash SHA-256 canónico vinculado a `(userId, operation, productId, projectId, metadata)`.
- Quando `idempotencyKey` é omitida por um consumidor legado: usa prefixo `ephemeral:<uuid>` e devolve `idempotencyGuaranteed: false`, sem alegar protecção garantida contra retries independentes.

### M2-AUD-04 — Tratamento Estrito de `ALREADY_EXISTS`
- `ALREADY_EXISTS` devolve **`allowed: false` em TODOS os 7 estados**, nunca autorizando nova execução paga:
  - `SUCCEEDED` → `executionAction: 'RETURN_CACHED_RESULT'`, `canReturnCachedResult: true`, devolve `resultPayload` anterior.
  - `PROCESSING` → `executionAction: 'IN_PROGRESS_WAIT'`.
  - `DEBITED` → `executionAction: 'BLOCKED_DEBITED'`.
  - `UNKNOWN` → `executionAction: 'REQUIRE_RECONCILIATION'`.
  - `RECONCILIATION_REQUIRED` → `executionAction: 'REQUIRE_RECONCILIATION'`.
  - `FAILED` → `executionAction: 'BLOCKED_FAILED'`.
  - `COMPENSATED` → `executionAction: 'REJECTED_COMPENSATED'`.

---

## 4. Compatibilidade dos Consumidores e Dependências Documentadas
- Todos os consumidores actuais compilam em `npm run build` sem alterações nesta subfase.
- **Dependências documentadas para fases futuras (fora do âmbito M2-C):**
  1. **Subfase M3 (`ebook/review/route.ts`):** fornecer `X-Idempotency-Key` estável por operação lógica e tratar `executionAction` (`RETURN_CACHED_RESULT`, `IN_PROGRESS_WAIT`, `REQUIRE_RECONCILIATION`, etc.).
  2. **Consumidores existentes de `grantCredits()` (`credits/grant/route.ts`, `billing/activate/route.ts`, `webhook-engine.ts`):** deverão ser actualizados numa tarefa dedicada para passar `actorIdentity: TrustedAuthIdentity` e `grantType` explícito; até lá, `grantCredits()` falha de forma segura (`UNAUTHORIZED_GRANT`) em runtime.

---

## 5 & 6. Resultados de Testes (Mocks vs PostgreSQL 17.11 Real)

| Verificação | Comando | Resultado | Código de saída |
|---|---|---|---|
| **Unitários & Mocks M2-C** | `npx vitest run src/tests/unit/ai-credits-service.test.ts src/tests/integration/ebook-review-gateway-migration.test.ts` | **PASS** (`2/2` ficheiros, `10/10` testes, `5.12s`) | `0` |
| **Integração Real `PostgreSQL 17.11` (`HOT-M-TESTES` via `127.0.0.1:54321`)** | `HOTM_TEST_SUPABASE_URL=http://127.0.0.1:54321 ... npx vitest run src/tests/integration/ai-credits-service-atomic.test.ts` | **PASS** (`1/1` ficheiro, `344ms` — inclui `DEBITED→BLOCKED_DEBITED`, `SUCCEEDED→RETURN_CACHED_RESULT` com `allowed: false`, `getWallet()` real e `ledger_entries` intocado) | `0` |
| **Suite Completa** | `npm run test:all` | **PASS** (`106/106` ficheiros, `459/459` testes, `36.08s`) | `0` |
| **Build de Produção** | `npm run build` | **PASS** (`Compiled successfully in 21.0s`, lint/typecheck OK, `122/122` páginas, `1m46s`) | `0` |

---

## 7. Testes de Segurança e Casos Negativos
Validados em `ai-credits-service.test.ts`:
- `getWallet()`: erro SELECT (mesmo `ADMIN`), timeout/excepção, falha UPSERT, resposta corrompida (`NaN`/tier inválido) — nenhum devolve saldo fictício.
- `grantCredits()`: identidade ausente, objecto plano forjado, `CREATOR` em `ADMIN_BONUS`, manipulação de beneficiário em `BILLING_TOPUP`, bypass de compensação com `reason` neutro + `metadata.debitTransactionId`, duplicação (`DUPLICATE_GRANT`), erro de persistência (`GRANT_PERSISTENCE_ERROR`), zero acesso ao Ledger.
- `ALREADY_EXISTS`: todos os 7 estados validados com `allowed: false`.

---

## 8. Estado Final da Working Tree
- **Antes:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0` · `TOTAL = 78` (`STAGED = 0`, `MOD = 35`, `UNTRACKED = 43`)
- **Depois:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0` · `TOTAL = 78` (`STAGED = 0`, `MOD = 35`, `UNTRACKED = 43`) — **delta 0** (alterações contidas nos ficheiros já presentes de M2 + novo doc dentro da pasta untracked `docs/architecture/`).

---

## 9. Riscos Residuais
1. Os 3 consumidores existentes de `grantCredits()` (`credits/grant`, `billing/activate`, `webhook-engine`) passarão a receber `UNAUTHORIZED_GRANT` em runtime até serem actualizados para fornecer `TrustedAuthIdentity` + `grantType` (fora do âmbito M2-C).
2. `ebook/review/route.ts` ainda não integra `X-Idempotency-Key` nem o ciclo `transitionOperationState`/`compensateCredits` (âmbito exclusivo da Subfase M3).

---

## 10. Matriz de Critérios M2-C

| Critério | Estado |
|---|---|
| `M2-AUD-01` — `grantCredits()` blindado (identidade confiável + `grantType` + anti-bypass + anti-duplicação) | **PASS** |
| `M2-AUD-02` — `getWallet()` fail-closed sem saldos fictícios | **PASS** |
| `M2-AUD-03` — Idempotência explícita (`idempotencyGuaranteed`, prefixo `ephemeral:` quando ausente) | **PASS** |
| `M2-AUD-04` — Todos os 7 estados de `ALREADY_EXISTS` bloqueiam nova execução paga (`allowed: false`) | **PASS** |
| Integração real contra `PostgreSQL 17.11` (`HOT-M-TESTES`) | **PASS** |
| `npm run test:all` (`459/459`) e `npm run build` (`122/122`) | **PASS** |
| Preservação de migration M1, RPCs, Ledger, `ebook/review/route.ts` e working tree | **PASS** |

---

**GATE FINAL — SUBFASE M2-C CONCLUÍDA / AGUARDA AUDITORIA INDEPENDENTE E HOMOLOGAÇÃO FORMAL.**  
M3 não iniciada. Sem commit, push ou deploy.
