# HOT-M — Etapa 8.2 · Momento 3 · Lote K
## Relatório de Correcção Controlada e Validação Final — Whiteboard Studio V2 (`POST /api/v1/ai-studio/whiteboard/v2/generate`) → AI Core Gateway

**Data:** 2026-12-16  
**Projecto:** HOT-M  
**Etapa:** 8.2 — AI Core Gateway  
**Momento:** 3 — Migração Progressiva de Consumidores LLM  
**Lote:** K — Whiteboard Studio V2 (`POST /api/v1/ai-studio/whiteboard/v2/generate`)  
**Operação de política:** `WHITEBOARD_GENERATION`  
**Branch / HEAD:** `master` @ `e0e955b78f6403ada16314aa2afa8cde331773d0`

---

## 1. Estado Inicial (Inspecção READ-ONLY — Fase A)

- **Branch:** `master`
- **HEAD:** `e0e955b78f6403ada16314aa2afa8cde331773d0`
- **Working tree inicial:** `TOTAL = 72` (`STAGED = 0`, `MOD = 33`, `UNTRACKED = 39`)
- **Serviço real de extracção documental:** A rota não utiliza um `DocumentExtractorService` autónomo; importa `extractDocxToMarkdown` e `extractPdfToText` de `src/modules/ebook-studio/document-importer.ts`.
  - `extractDocxToMarkdown`: usa `JSZip.loadAsync(buffer)` e analisa `word/document.xml`.
  - `extractPdfToText`: analisa blocos `stream ... endstream` (com `zlib.inflateSync` e fallback uncompressed) e extrai operadores `Tj`/`TJ` (lança erro se `< 12` caracteres).
  - Limite de upload existente na arquitectura (`src/app/api/v1/ai-studio/ebook/import/route.ts`): `MAX_UPLOAD_BYTES = 15 * 1024 * 1024` (15 MB).
  - Limite de texto existente no contrato JSON da rota (`jsonPayloadSchema.sourceText`): `40.000` caracteres.

---

## 2. Problemas Encontrados na Fase A

1. **Validação incompleta no fluxo `multipart/form-data` (`route.ts`):**
   - Ausência de verificação de ficheiro vazio (`size === 0`) e de limite máximo de tamanho (`15 MB`).
   - Confiança exclusiva na extensão do ficheiro sem verificação de assinatura binária (`%PDF-`, `PK\x03\x04` para DOCX, rejeição de binários/NUL em `.txt`/`.md`).
   - Ausência de limite sobre o texto extraído (`> 40.000` caracteres ou texto extraído vazio).
   - Falhas de extracção em ficheiros corrompidos propagavam para o `catch` externo como HTTP `500` (`INTERNAL_ERROR`) em vez de HTTP `400`.
   - Campos `title`, `styleId`, `targetDurationMinutes`, `studioProjectId`, `sourceText`, `aspectRatio` e `voiceLocale` não aplicavam validação equivalente ao contrato JSON (por ex., `styleId` inválido era silenciosamente ignorado; `targetDurationMinutes` não numérico produzia `NaN` ou aceitava valores fora de `0.5..15`).
2. **Acoplamento do fallback com a composição interna (`scene-composer.ts`):**
   - O bloco `try { ... } catch { // fallback }` envolvia simultaneamente `JSON.parse(completion.content)` e a composição de cenas (`composeSceneElements` e `syncProjectTimeline`). Qualquer erro interno de composição seria silenciosamente convertido em fallback `COMPOSER_ENGINE`.
   - A resposta JSON do LLM era aceite via type assertion (`as { scenes?: ... }`) sem validação estrutural em runtime (Zod).
3. **Cobertura de testes insuficiente (`whiteboard-v2-gateway-migration.test.ts`):**
   - Faltavam testes dedicados para formatos MD, PDF e DOCX válidos, ficheiros vazios/inexistentes/incompatíveis/corrompidos/acima do limite, campos FormData inválidos, JSON vazio/estruturalmente inválido, `POLICY_VIOLATION`, erro interno de composição sem fallback silencioso e matriz completa de papéis (`CREATOR`, `ADMIN`, `SUPER_ADMIN`, `BUYER`, `AFFILIATE`).

---

## 3. Correcções Efectuadas

### 3.1 Fase B — Validação Multipart e Ficheiros (`src/app/api/v1/ai-studio/whiteboard/v2/generate/route.ts`)
- Aplicados limites alinhados com a arquitectura existente: `MAX_UPLOAD_BYTES = 15 * 1024 * 1024` (15 MB) e `MAX_SOURCE_TEXT_CHARS = 40_000`.
- Adicionada verificação de assinatura e conteúdo (`validateUploadedFileSignature`):
  - `.pdf`: exige cabeçalho `%PDF-`.
  - `.docx`: exige assinatura ZIP (`PK\x03\x04` / `PK\x05\x06` / `PK\x07\x08`).
  - `.txt` / `.md`: rejeita NUL bytes (`0x00`) e assinaturas binárias (`%PDF-`, `PK\x03\x04`, `\x89PNG`).
- Erros de extracção (`extractDocxToMarkdown` / `extractPdfToText`) capturados localmente e devolvidos como HTTP `400` sem stack trace; erros internos inesperados permanecem HTTP `500`.
- Validação equivalente ao JSON para `title` (`2..200` chars), `productId`, `projectId`, `studioProjectId` (UUIDs opcionais com `"" → null`, inválidos → `400`), `styleId` (`WhiteboardStyleIdEnum`, inválido → `400`), `targetDurationMinutes` (`finite`, `0.5..15`, inválido/NaN → `400`), `sourceText` (`<= 40.000`), `aspectRatio` e `voiceLocale`.
- Preservados os contratos HTTP/JSON de entrada e saída (`{ success: true, project, generatedBy, extractedChars? }`).

### 3.2 Fase C — Isolamento do Fallback (`src/modules/whiteboard-studio/scene-composer.ts`)
- Introduzida validação estrutural Zod (`aiStoryboardResponseSchema`) e função isolada `parseAndValidateAiStoryboard(content)`.
- Apenas resposta vazia, `JSON.parse` inválido ou falha de validação estrutural Zod retornam `null` e accionam o fallback `COMPOSER_ENGINE` (além de `PROVIDER_UNAVAILABLE` e `PROVIDER_TIMEOUT` tratados no executor da rota).
- `composeSceneElements(...)` e `syncProjectTimeline(...)` executam completamente **fora** de qualquer `try/catch`, garantindo que erros internos de programação/composição se propagam sem fallback silencioso.
- Preservado integralmente o caminho legado (`callGroqChatWithFailover` sem `options.executeLlm`) e os 4 testes unitários legados.

---

## 4. Ficheiros Alterados (Escopo Exacto — 4 Ficheiros Autorizados)

| # | Ficheiro | Tipo de alteração |
|---|---|---|
| 1 | `src/modules/whiteboard-studio/scene-composer.ts` | Validação estrutural Zod da resposta LLM e isolamento estrito do fallback fora da composição de cenas. |
| 2 | `src/app/api/v1/ai-studio/whiteboard/v2/generate/route.ts` | Validação completa de campos FormData, assinaturas de ficheiros, limites (15 MB / 40.000 chars) e tratamento HTTP 400 de falhas de extracção. |
| 3 | `src/tests/integration/whiteboard-v2-gateway-migration.test.ts` | Suite reforçada com 8 casos abrangentes (secções 7.1, 7.2, 7.3 e 7.4). |
| 4 | `docs/architecture/HOTM_ETAPA_8_2_MOMENTO_3_LOTE_K_IMPLEMENTACAO_WHITEBOARD_V2.md` | Actualização do relatório técnico final do Lote K. |

Nenhum ficheiro fora destes 4 foi criado ou modificado. `AiCoreGateway`, `AiPolicyEngine`, `ai-usage-tracker.ts`, `groq-client.ts`, créditos, Ledger, pagamentos e migrações SQL permaneceram intactos.

---

## 5. Testes Adicionados (`whiteboard-v2-gateway-migration.test.ts` — 8 testes)

- **7.1 Multipart (3 testes):** TXT, MD, PDF e DOCX válidos via Gateway + associação de `productId`/`studioProjectId` + normalização de UUIDs vazios; rejeição `400` para ficheiro inexistente, vazio, extensão não suportada, conteúdo incompatível (`.pdf`, `.docx`, `.txt`), PDF/DOCX corrompidos, ficheiro `> 15 MB` e texto `> 40.000` chars; rejeição `400` para UUIDs inválidos, duração (`0.2`, `18`, `'muito-tempo'`), título (`'A'`, `201` chars) e estilo inválido.
- **7.2 Fallback e erros (2 testes):** Fallback determinístico `COMPOSER_ENGINE` em `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT`, JSON inválido, JSON vazio e JSON estruturalmente inválido; propagação sem fallback em `401` (`AUTHENTICATION_ERROR`), `403` (`AUTHORIZATION_ERROR`), `400` (`POLICY_VIOLATION`), `500` (`INTERNAL_ERROR` sanitizado) e erro interno em `syncProjectTimeline` (`500` sem fallback).
- **7.3 Segurança (2 testes):** Não autenticado (`401`), sessão divergente (`401`), JSON malformado (`400`), `BUYER` e `AFFILIATE` rejeitados (`403`) com tentativas de spoofing de `userId`/`role`/`roles` sem chamadas LLM; autorização de `CREATOR`, `ADMIN` e `SUPER_ADMIN` ignorando spoofing de `userId`.
- **7.4 Observabilidade, integridade financeira e retrocompatibilidade (1 teste):** 1 chamada Gateway, 1 evento `ai_usage_cost_events` (`ACTUAL`, `credits_consumed: 0`, `WHITEBOARD_GENERATION`, `user_id`, `product_id`, `project_id`), anti-escrita financeira e retrocompatibilidade de `generateWhiteboardV2Project` sem `options`.

---

## 6. Resultados dos Testes Direccionados (Fase E)

Comando:
```powershell
npx vitest run src/tests/integration/whiteboard-v2-gateway-migration.test.ts src/tests/unit/whiteboard-studio-phase3.test.ts src/tests/unit/whiteboard-studio-phase5.test.ts src/tests/unit/whiteboard-studio-phase6.test.ts src/tests/unit/whiteboard-studio-phase7-audit.test.ts src/tests/integration/phase6-homologation.test.ts src/tests/integration/phase8-1-instrumentation-and-config.test.ts
```
- **Resultado:** `7/7` ficheiros PASS, `39/39` testes PASS (`4.86s`, código de saída `0`).
- Todos os 4 testes unitários legados (`whiteboard-studio-phase3`, `phase5`, `phase6`, `phase7-audit`) passaram sem alterações.
- Nota: o ficheiro da Fase 6 no repositório denomina-se `src/tests/integration/phase6-homologation.test.ts` (9 testes PASS).

---

## 7. Resultado da Suite Completa (`npm run test:all`)

- **Resultado:** `103/103` ficheiros PASS, `445/445` testes PASS (`33.58s`, código de saída `0`).

---

## 8. Resultado do Build de Produção (`npm run build`)

- **Resultado:** PASS (`Compiled successfully in 19.8s`, lint e verificação de tipos OK, `122/122` páginas estáticas geradas, duração total `1m43s`, código de saída `0`).

---

## 9. Verificação de Segurança

- Autenticação cruzada `supabase.auth.getUser()` + `AuthService.getCurrentSession()` com exigência `session.id === authenticatedUserId`.
- Identidade selada `createTrustedAuthIdentity({ userId, roles, authSource: 'SUPABASE_AUTH' })`.
- Anti-spoofing confirmado: `userId`, `role` e `roles` no corpo do pedido são ignorados.
- RBAC da política `WHITEBOARD_GENERATION`: `CREATOR`, `ADMIN` e `SUPER_ADMIN` autorizados; `BUYER` e `AFFILIATE` rejeitados com `403` antes de qualquer chamada LLM.
- Erros normalizados via `normalizeAiError().toPublicError()`, sem exposição de chaves (`gsk_*`) nem stack traces.

---

## 10. Verificação de Observabilidade

- **Verificado com mocks (`buildMockDb`):** 1 execução `AiCoreGateway.execute()` por pedido, 1 evento `ai_usage_cost_events` com `cost_status: 'ACTUAL'`, `credits_consumed: 0`, `user_id`, `product_id` e `project_id` correctos; 0 eventos em pedidos rejeitados ou indisponíveis.
- **Não verificado contra serviço real:** A persistência efectiva numa instância Supabase/PostgreSQL real e chamadas pagas a fornecedores LLM reais **não foram executadas** nesta validação local.

---

## 11. Verificação de Integridade Financeira

- Zero operações `update`, `delete`, `upsert` ou `rpc` no cliente DB mockado; zero escritas em tabelas de Ledger, carteiras, créditos, encomendas, pagamentos, ofertas, preços, levantamentos ou reembolsos.
- `creditsConsumed: 0` na execução Gateway.
- `AI_PLANS` e `AI_OPERATION_COSTS` preservados inalterados.

---

## 12. Comparação Git Antes / Depois (Fase F)

| Métrica | Antes desta intervenção | Depois desta intervenção | Delta |
|---|---|---|---|
| Branch | `master` | `master` | `0` |
| HEAD | `e0e955b78f6403ada16314aa2afa8cde331773d0` | `e0e955b78f6403ada16314aa2afa8cde331773d0` | `0` |
| Staged | `0` | `0` | `0` |
| Modified | `33` | `33` | `0` (edições apenas em `scene-composer.ts` e `whiteboard/v2/generate/route.ts`, já listados) |
| Untracked | `39` | `39` | `0` (edições apenas no teste e relatório do Lote K, já listados) |
| Total | `72` | `72` | `0` |

- Sem `commit`, sem `push`, sem `deploy`, sem migrações SQL, sem operações destrutivas.

---

## 13. Ressalvas Não Resolvidas

1. **Persistência real no Supabase:** A gravação efectiva em `ai_usage_cost_events` e políticas RLS em PostgreSQL vivo não foi validada neste lote (testada apenas com mock em memória `buildMockDb()`).
2. **Chamada real a fornecedores LLM externos:** Não foram efectuadas chamadas pagas reais a Groq/Gemini/OpenRouter/OpenAI (proibição de chamadas pagas).
3. **PDFs compostos apenas por imagem (OCR):** `extractPdfToText` suporta apenas PDFs com camada de texto selecionável (rejeita corretamente com HTTP `400` quando não há texto extraível).

---

## 14. Resultado Técnico Final

**Classificação técnica:** **APROVADO COM RESSALVAS**  
(Todos os critérios técnicos, funcionais, de segurança, validação multipart, isolamento de fallback, testes direccionados `39/39`, suite completa `445/445`, build `122/122` e integridade Git foram cumpridos e comprovados em ambiente local; subsistem apenas as ressalvas documentadas na Secção 13 relativas à ausência de testes contra instância Supabase real e chamadas LLM externas reais.)

**Lote L não iniciado. Aguarda decisão humana explícita de homologação.**
