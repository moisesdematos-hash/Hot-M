# HOT-M | ETAPA 8.2 · MOMENTO 3 · LOTE M · SUBFASE M2-D
## Correcção Definitiva de `AiCreditsService.grantCredits()`

**Estado:** IMPLEMENTADO E VALIDADO EM AMBIENTE LOCAL + POSTGRESQL 17.11 ISOLADO (`HOT-M-TESTES`)  
**Aguardando:** Auditoria independente e homologação humana formal  
**Branch / HEAD:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0`  
**Commit / Push / Deploy / Staging / Produção:** NÃO EXECUTADOS  
**Subfase M3 (`ebook/review/route.ts`):** NÃO INICIADA

---

## 1. Objectivo e Bloqueadores Eliminados

Esta subfase eliminou definitivamente os três bloqueadores identificados na auditoria independente da Subfase M2-C sobre `AiCreditsService.grantCredits()`:

| ID | Bloqueador | Solução Implementada |
|---|---|---|
| **M2-D-01** | Falta de atomicidade (`INSERT ai_credit_transactions` separado de `UPSERT ai_credit_wallets`) | Nova RPC PostgreSQL `public.grant_ai_credits_atomic(...)` (`SECURITY DEFINER`, `SET search_path = public, pg_temp`) com `SELECT ... FOR UPDATE` sobre `ai_credit_wallets`, executando inserção imutável + actualização de saldo numa única transacção atómica. |
| **M2-D-02** | Concessão comercial (`BILLING_SUBSCRIPTION`, `BILLING_TOPUP`, `ORDER_FULFILLMENT`) sem confirmação verificável | Exigência obrigatória de `TrustedAuthIdentity` com `authSource = 'SERVER_VERIFIED'` e papel privilegiado (`ADMIN`, `SUPER_ADMIN` ou `FINANCE`) + `billingProof` (`ORDER` ou `LEDGER_TX`) verificado directamente na base de dados (fail-closed). Identidade `SUPABASE_AUTH` do utilizador nunca é aceite como prova de pagamento. |
| **M2-D-03** | Idempotência opcional em `grantCredits()` | `idempotencyKey` obrigatório e estável para **todas** as concessões (rejeita `null`, vazio, espaços e prefixo `ephemeral:`), vinculado a `requestHash` determinístico em `grant_ai_credits_atomic`, distinguindo `GRANT_CREATED`, `ALREADY_GRANTED` (replay idêntico sem crédito duplicado) e `IDEMPOTENCY_CONFLICT` (payload divergente na mesma chave). |

---

## 2. Ficheiros Criados e Modificados

### Criados
1. `supabase/migrations/20260330000000_lote_m2d_atomic_ai_credit_grants.sql`
   - SHA-256: `2073442FF4F5A298F16084155960CFA01B41344F7BB78F910ABE91537A0947FA`
   - 100% aditiva e idempotente (aplicada duas vezes consecutivas em `supabase_db_HOT-M-TESTES` com saída `0`).
   - Privilégios verificados em PostgreSQL 17.11: `prosecdef = true`, `anon_exec = false`, `auth_exec = false`, `service_exec = true`.
2. `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_M_SUBFASE_M2D_GRANT_CREDITS.md` (este documento).

### Modificados
1. `src/modules/ai-studio/ai-credits-service.ts`
   - Refactorização de `grantCredits()` para executar exclusivamente `supabase.rpc('grant_ai_credits_atomic', ...)`.
   - Adição dos tipos `AiCreditGrantOutcome`, `AiCreditBillingProof`, `AiCreditGrantResult` e códigos de erro `MISSING_IDEMPOTENCY_KEY`, `IDEMPOTENCY_CONFLICT`, `MISSING_BILLING_PROOF`, `UNVERIFIED_BILLING_PROOF`.
   - Verificação real em base de dados de `orders` (`status = 'PAID'` e `buyer_id = userId`) e `ledger_transactions` + `ledger_entries` (`direction = 'DEBIT'`, `amount_minor > 0`).
2. `src/app/api/v1/ai-studio/credits/grant/route.ts`
   - Validação cruzada `supabase.auth.getUser()` + `session.id`, emissão de `TrustedAuthIdentity` (`SUPABASE_AUTH`), `grantType: 'ADMIN_BONUS'`, exigência de `X-Idempotency-Key` ou `body.idempotencyKey`, e mapeamento HTTP de `AiCreditServiceError` (`409` em `IDEMPOTENCY_CONFLICT`, `403` em acesso/bypass bloqueado).
3. `src/app/api/v1/billing/activate/route.ts`
   - Validação cruzada `supabase.auth.getUser()` + `session.id`.
   - Correcção do defeito crítico anterior: falha fail-closed (`422`/`500`) se `creatorAcc`/`platformAcc` estiver ausente ou se o débito no Ledger falhar — nunca concede créditos sem débito confirmado no Ledger.
   - Emissão de `TrustedAuthIdentity` (`SERVER_VERIFIED`, `['FINANCE']`), `billingProof: { kind: 'LEDGER_TX', referenceId: tx.id }` e `idempotencyKey: 'ledger_tx:' + tx.id`.
4. `src/modules/webhooks/webhook-engine.ts`
   - Emissão de `TrustedAuthIdentity` (`SERVER_VERIFIED`, `['FINANCE']`), `grantType: 'ORDER_FULFILLMENT'`, `billingProof: { kind: 'ORDER', referenceId: order.id }` e `idempotencyKey: 'order:' + order.id + ':' + item.product_id`.
5. `src/tests/unit/ai-credits-service.test.ts`
   - Cobertura completa M2-D (mock unitário).
6. `src/tests/integration/ai-credits-service-atomic.test.ts`
   - Cobertura completa M2-D contra PostgreSQL 17.11 real (`HOT-M-TESTES`), incluindo testes de concorrência real (`Promise.all` com mesma chave e com chaves distintas).

---

## 3. Preservação de Integridade

- `supabase/migrations/20260329000000_lote_m1_atomic_ai_credits.sql`: **intocada** (SHA-256 confirmado: `DC49B2112C3F07174CFD500FB93CA7442A3B719C60F02BB4DDE3653B68EF2F86`).
- Tabelas monetárias do Ledger (`ledger_accounts`, `ledger_transactions`, `ledger_entries`): **intocadas** (schema inalterado; contagem de `ledger_entries` verificada antes/depois em PostgreSQL 17.11 real).
- `AiCoreGateway`, `AiPolicyEngine`, `ai-usage-tracker.ts`, `groq-client.ts`, `whiteboard-service.ts`, `ebook/review/route.ts`: **intocados**.

---

## 4. Evidências de Validação (Separação Explícita: Unitário/Mock vs. PostgreSQL 17.11 Real)

### 4.1. Testes Unitários / Mock e Build de Produção
- `npx vitest run src/tests/unit/ai-credits-service.test.ts`: **PASS** (`1/1` ficheiros, `6/6` testes, `40ms`, saída `0`).
- `npm run test:all`: **PASS** (`106/106` ficheiros, `460/460` testes, saída `0`).
- `npm run build`: **PASS** (`122/122` páginas geradas, lint + type-check limpos, saída `0`).

### 4.2. Testes Reais em PostgreSQL 17.11 Isolado (`supabase_db_HOT-M-TESTES`)
- Aplicação dupla consecutiva de `20260330000000_lote_m2d_atomic_ai_credit_grants.sql` + `NOTIFY pgrst, 'reload schema'`: **PASS** (saída `0`).
- Auditoria directa de privilégios em `pg_proc`: `SECURITY DEFINER = t`, `anon = f`, `authenticated = f`, `service_role = t`.
- `src/tests/integration/ai-credits-service-atomic.test.ts` (com `HOTM_TEST_SUPABASE_URL=http://127.0.0.1:54321`): **PASS** (`1/1`, `1066ms`, saída `0`), validando:
  - `ADMIN_BONUS` atómico (`GRANT_CREATED`: `28 -> 48`),
  - Replay idêntico (`ALREADY_GRANTED`: saldo mantido em `48`, mesmo `grantTransactionId`),
  - Payload divergente na mesma chave (`IDEMPOTENCY_CONFLICT`),
  - Concorrência real (`Promise.all` com mesma chave -> `['ALREADY_GRANTED', 'GRANT_CREATED']`, saldo `+10` exacto: `48 -> 58`),
  - Concorrência real (`Promise.all` com chaves distintas `+15` e `+25` -> ambos `GRANT_CREATED`, saldo `+40` exacto: `58 -> 98`),
  - Prova `LEDGER_TX` inexistente -> `UNVERIFIED_BILLING_PROOF` (fail-closed),
  - `ledger_entries` 100% intocado (`ledgerAfter === ledgerBefore`).

### 4.3. Working Tree Git
- Baseline pré-M2-D: `TOTAL=78` (`STAGED=0`, `MOD=35`, `UNTRACKED=43`).
- Pós-M2-D: `TOTAL=82` (`STAGED=0`, `MOD=38`, `UNTRACKED=44`).
- Diferença exacta: `+3 MOD` (`credits/grant/route.ts`, `billing/activate/route.ts`, `webhook-engine.ts`) e `+1 UNTRACKED` (`20260330000000_lote_m2d_atomic_ai_credit_grants.sql`).

---

## 5. Próximo Passo (Gate Humano)

Esta subfase encerra a correcção de `grantCredits()` e aguarda auditoria independente e aprovação formal antes de iniciar a **Subfase M3** (integração da rota `src/app/api/v1/ai-studio/ebook/review/route.ts`).
