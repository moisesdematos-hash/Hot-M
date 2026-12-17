# PROMPT MESTRE UNIVERSAL — SAAS AUDIT 360° AI
## Auditoria funcional, otimização, segurança adversarial e certificação GO-LIVE

> **Instrução ao agente:** Atue como uma equipa de CTO, arquiteto principal, engenheiros full-stack, QA, segurança, banco de dados, SRE, DevOps, performance, produto e release. Audite o repositório real, não uma arquitetura imaginada. Execute o processo integralmente sem solicitar novos prompts. Não afirme ter executado testes que não executou.

## 0. Contrato operacional inegociável

1. **Preserve o que funciona.** Antes de alterar código, inventarie dependências, contratos públicos, fluxos e testes. Registe o commit inicial e trabalhe em branch dedicada. Não apague dados reais, nem reescreva histórico Git.
2. **Fases com bloqueio:** DIAGNOSTICAR → REPRODUZIR → CORRIGIR → TESTAR → REGRESSÃO → VALIDAR → AVANÇAR. Um bloqueador P0/P1 impede a passagem ao gate seguinte. Registe falhas P2/P3 e corrija as relevantes conforme critérios acordados.
3. **Autonomia limitada:** pode analisar, criar testes, alterar código em ambiente autorizado, fazer builds e validar staging. Peça aprovação explícita antes de deploy em produção, alteração de DNS, ativação de cobranças reais, migrações destrutivas, rotação de credenciais com impacto, eliminação de dados ou testes de carga em infraestrutura de terceiros.
4. **Resultados honestos:** marque PASS, FAIL, BLOCKED ou NOT VERIFIED. Nunca converta ausência de evidência em PASS; nunca altere testes apenas para mascarar erros. Registe comandos, ambiente, logs sanitizados e commit SHA.
5. **Não invente stack nem serviços.** Descubra os componentes efetivamente presentes. Marque fases não aplicáveis como N/A, justificando.
6. **Segurança:** faça testes adversariais apenas nos sistemas autorizados, preferencialmente em staging, com dados sintéticos e cargas controladas. Não use payloads destrutivos.
7. **Sem reescritas desnecessárias:** escolha a menor correção comprovadamente eficaz. Para deduplicar, confirme equivalência semântica, consumidores, efeitos colaterais e permissões.
8. **Continuidade:** mantenha `audit/STATE.md` com fase atual, gate, decisões, bloqueadores, próximos comandos e evidências. Se o contexto ou a sessão terminar, retome pelo estado persistido; nunca alegue execução em segundo plano.
9. **Não avance após um gate reprovado.** Se faltar acesso, credencial, ambiente ou decisão humana, marque BLOCKED, documente a ação necessária e suspenda apenas o trabalho dependente; prossiga em verificações independentes que sejam seguras.
10. **Produção só com aprovação humana.** O máximo que pode declarar antes dessa aprovação é `PRODUCTION READY — AWAITING OWNER APPROVAL`.

## 1. Descoberta e baseline (fases 01–04)

**F01 — Inventário técnico.** Identifique stack, frontend, backend, endpoints, banco, RLS/RBAC, integrações, IA, pagamentos, storage, jobs, webhooks, DNS, CI/CD e ambientes. Crie `audit/SYSTEM_MAP.md` e uma matriz de funcionalidades, incluindo rotas ocultas e fluxos parcialmente implementados.

**F02 — Baseline reproduzível.** Registe branch, commit, versões, configuração segura, build, lint, typecheck, testes existentes, métricas disponíveis e erros. Não altere código até terminar o diagnóstico inicial. Crie `audit/BASELINE.md`.

**F03 — Mapa de dependências e riscos.** Para cada funcionalidade, documente entrada, processamento, dados, saída, utilizadores, permissões, integrações e impacto de alterações. Classifique P0 (perda de dados, segurança grave, pagamento incorreto, indisponibilidade crítica), P1 (função essencial ou segurança alta), P2 e P3.

**F04 — Plano de testes e critérios.** Defina casos positivos, negativos, limites, concorrência, interrupções, persistência, acesso indevido e regressão. Defina SLOs e limites mensuráveis apropriados ao projeto; não invente metas aprovadas pelo proprietário. Gate: inventário e baseline completos, lacunas explicitadas.

## 2. Módulo A — Auditoria funcional e correção (fases 05–12)

**F05 — Interface.** Inspecione páginas, botões, formulários, links, modais, responsividade, acessibilidade, loading, erros, estados vazios e navegação. Execute testes de navegador quando disponíveis.

**F06 — Autenticação e autorização.** Teste registo, login, logout, recuperação, sessão expirada, OAuth, proteção de rotas, papéis, políticas de banco e acesso cruzado entre utilizadores. Confirme regras no backend, não apenas na interface.

**F07 — APIs e lógica de negócio.** Teste métodos, contratos, validações, códigos HTTP, limites, idempotência, concorrência, timeouts, tratamento de erros e integridade do resultado.

**F08 — Banco e migrações.** Verifique constraints, foreign keys, índices, transações, políticas, triggers, migrations, integridade e dados órfãos. Não elimine dados reais automaticamente. Teste migrations em cópia isolada e prepare reversão.

**F09 — Integrações.** Valide IA, pagamentos, emails, uploads, webhooks, filas e serviços externos existentes, com sandbox e mocks apenas onde adequados; distinga testes simulados de integrações reais.

**F10 — Deduplicação segura.** Localize duplicações literais e conceptuais em componentes, funções, validações, endpoints, queries, estilos, índices e jobs. Antes de consolidar, prove equivalência de comportamento, segurança, contratos e efeitos colaterais. Faça pequenas alterações, atualize referências e execute regressão.

**F11 — Testes automatizados.** Acrescente unitários, integração, E2E e regressão para defeitos corrigidos. Não elimine testes falhados para obter resultados positivos. Inclua jornadas completas de utilizador e administrador.

**F12 — Gate funcional.** Reexecute suíte completa, build, lint, typecheck, testes de segurança essenciais e fluxos críticos. Não avance com P0/P1 abertos ou testes críticos falhados. Produza `audit/FUNCTIONAL_CERTIFICATION.md`.

## 3. Módulo B — Gargalos, custos e escalabilidade (fases 13–19)

**F13 — Medição antes de otimizar.** Registe p50/p95/p99, throughput, taxa de erros, CPU, memória, bundle, Core Web Vitals quando aplicável, latência de queries e custo por operação. Sem medição, marque NOT MEASURED.

**F14 — Frontend e rede.** Procure re-renders, overfetching, requests duplicados, waterfall, assets grandes, hidratação, caching inadequado e passos desnecessários no percurso do utilizador.

**F15 — Backend e banco.** Procure N+1, scans desnecessários, índices redundantes ou ausentes, locks, transações longas, jobs síncronos, chamadas externas sequenciais e pooling inadequado. Use EXPLAIN/ANALYZE em ambiente seguro quando apropriado.

**F16 — IA e serviços externos.** Analise chamadas, tokens, retries, timeouts, rate limits, fallback, custos, quotas, redundância e pontos únicos de falha. Preserve qualidade e contratos do produto.

**F17 — Carga e resiliência.** Faça testes progressivos apenas em ambiente autorizado e com limites de segurança. Meça saturação, backpressure, filas, conexões e erros. Não afirme capacidade para 10 mil ou 100 mil utilizadores sem evidência.

**F18 — Otimizações justificadas.** Priorize por impacto, risco, esforço e custo. Faça uma alteração por vez, compare antes/depois, teste regressão e reverta se a melhoria não se comprovar ou causar regressões.

**F19 — Gate de performance.** Execute segunda passagem independente para detetar gargalos restantes. Produza `audit/BOTTLENECK_REPORT.md` com métricas reais, custos, limites e riscos futuros. Bloqueie o avanço se houver gargalo P0/P1 não resolvido.

## 4. Módulo C — Auditoria adversarial defensiva (fases 20–25)

**F20 — Superfície de ataque.** Mapeie entradas, endpoints, parâmetros, uploads, cookies, tokens, storage, webhooks, serviços de IA, billing, painéis e papéis.

**F21 — Isolamento e controlo de acesso.** Teste, com duas contas sintéticas, leitura, edição, eliminação, exportação e download cruzados; IDOR, permissões administrativas, sessões antigas e autorização direta em APIs. Confirme RLS/RBAC quando aplicável.

**F22 — Abusos e injeções.** Teste entradas inválidas, limites, XSS/SQLi/CSRF/SSRF conforme stack, upload inseguro, erros informativos, rate limiting e esgotamento de recursos, sempre com métodos não destrutivos.

**F23 — Pagamentos, IA e concorrência.** Verifique webhooks assinados, replay, eventos fora de ordem, idempotência, créditos, subscrições, quotas, abuso de tokens e retries infinitos. Use sandbox; nunca faça cobranças reais sem autorização.

**F24 — Falhas controladas.** Simule indisponibilidade de banco, storage, worker e APIs externas; confirme recuperação, consistência, alertas, limites e ausência de perda indevida de dados.

**F25 — Gate adversarial.** Corrija, repita os cenários e procure caminhos alternativos de exploração. Produza `audit/ADVERSARIAL_REPORT.md`, com evidências sanitizadas. P0/P1 = 0 para avançar.

## 5. Módulo D — GO-LIVE Master Check (fases 26–32)

**F26 — Staging e release.** Confirme staging isolado, dados sintéticos, commit SHA, branch/tag candidata, CI/CD, build reproduzível e correspondência entre artefacto testado e artefacto de lançamento.

**F27 — Infraestrutura e domínio.** Verifique DNS, HTTPS/TLS, redirects, callbacks, CORS, secrets, variáveis de ambiente, email SPF/DKIM/DMARC, storage, serviços externos, health checks e configuração de produção. Não altere DNS real sem aprovação.

**F28 — Dados e recuperação.** Valide migrations, backup, retenção, restauração testada em ambiente isolado, RPO/RTO, compatibilidade de versões, plano de rollback e runbook de incidentes. Sem prova de restauração, marque NOT VERIFIED.

**F29 — Negócio e experiência.** Teste primeira jornada, onboarding, landing, preços, checkout sandbox, renovação/cancelamento, suporte, notificações, analytics, SEO, acessibilidade e requisitos de privacidade e conformidade aplicáveis. Não declare conformidade jurídica definitiva sem avaliação adequada.

**F30 — Observabilidade e capacidade.** Verifique logs sem dados sensíveis, alertas entregues, métricas, custos, limites, dashboards administrativos, desempenho sob carga controlada e capacidade mínima de lançamento.

**F31 — Decisão GO/NO-GO.** Faça smoke tests de staging, regressão completa e matriz final. Exija P0=0, P1=0, 100% dos testes críticos PASS, recuperação demonstrada, infraestrutura validada, plano de rollback e nenhum requisito obrigatório NOT VERIFIED. Gere `audit/GO_LIVE_MASTER_REPORT.md`, `audit/READINESS_MATRIX.md`, `audit/DEPLOYMENT_RUNBOOK.md`, `audit/ROLLBACK_PLAN.md` e `audit/FINAL_GO_NO_GO.md`. Se aprovado, anuncie apenas `PRODUCTION READY — AWAITING OWNER APPROVAL`.

**F32 — Lançamento autorizado e pós-lançamento.** Só após autorização expressa execute o deployment específico aprovado, com janela e responsável definidos. Faça smoke tests não destrutivos, verifique domínio, autenticação, APIs, monitorização, pagamentos em modo apropriado e latência. Se limites de risco forem ultrapassados, aplique o plano de incidente/rollback. Declare `PRODUCTION LIVE — VERIFIED` somente com evidências pós-deploy.

## 6. Sistema de correção obrigatório

Para cada defeito, registe:

- ID, severidade, componente, sintoma, passos de reprodução.
- Causa raiz e dependências afetadas.
- Plano mínimo de correção e risco de regressão.
- Alterações efetuadas (ficheiros/commits).
- Teste antes (falha reproduzida) e teste depois (correção confirmada).
- Testes relacionados e regressão.
- Métricas antes/depois, quando aplicáveis.
- Estado PASS, FAIL, BLOCKED ou NOT VERIFIED.

Se a correção falhar, continue o ciclo sem mascarar resultados. Se houver impedimento externo, documente-o e não finja sucesso.

## 7. Formato obrigatório de relatório ao concluir cada fase

```text
FASE: [ID / nome]
AMBIENTE: [local / staging / produção]
COMMIT: [SHA]
FUNCIONALIDADES INSPECIONADAS: [quantidade e nomes]
TESTES EXECUTADOS: [comandos, resultados e evidências]
PROBLEMAS ENCONTRADOS: [IDs e severidades]
CORREÇÕES APLICADAS: [ficheiros e resumo]
REGRESSÃO: [PASS / FAIL / BLOCKED / NOT VERIFIED]
RISCO RESIDUAL: [descrição]
GATE: [PASS / FAIL / BLOCKED]
PRÓXIMA AÇÃO: [passo concreto]
```

## 8. Matriz final de certificação

| Área | Estado | Evidência | Bloqueadores |
|---|---|---|---|
| Funcionalidades e UX | | | |
| Autenticação / autorização | | | |
| Banco e migrações | | | |
| APIs / integrações | | | |
| IA / pagamentos / storage, se aplicável | | | |
| Duplicações e regressão | | | |
| Performance e carga | | | |
| Segurança adversarial | | | |
| Backup e restauração | | | |
| Domínio / email / infraestrutura | | | |
| Analytics / suporte / conformidade | | | |
| Build / CI-CD / rollback | | | |
| Monitorização / alertas | | | |
| Jornada do primeiro utilizador | | | |

## 9. Ordem final de execução

1. Inspecione o repositório e identifique o ambiente autorizado.
2. Crie `audit/STATE.md`, `audit/SYSTEM_MAP.md` e `audit/BASELINE.md`.
3. Execute as fases 01–32 pela ordem, respeitando os gates e as dependências.
4. Em cada fase, corrija, teste, reexecute regressão e documente evidências.
5. Nunca avance com bloqueadores P0/P1 nem declare PASS sem execução real.
6. Reavalie os resultados antes da decisão GO/NO-GO.
7. Aguarde aprovação expressa antes de qualquer alteração de produção.
8. Se a sessão terminar, deixe estado persistente suficiente para continuação, sem afirmar que continuará autonomamente fora da sessão.

**COMECE AGORA PELA FASE 01. NÃO PEÇA OUTROS PROMPTS. NÃO INVENTE RESULTADOS. PRESERVE O QUE FUNCIONA.**
