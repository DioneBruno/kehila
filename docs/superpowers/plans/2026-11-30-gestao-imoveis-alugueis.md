# Aluguéis do imóvel (reajuste, lançamentos mensais, baixa e atraso) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Controle interno do aluguel: lançamento mensal por contrato, baixa manual com multa/juros/desconto, visão de atraso, reajuste anual com percentual digitado e a opção do contrato "vencimento da competência".

**Architecture:** Tabela `imovel_alugueis` + coluna `percentual`/tipo `reajuste` em `imovel_contrato_eventos` + coluna `vencimento_competencia` em `imovel_contratos`. Regras puras em `alugueis/aluguel.entity.ts`, repositórios com transação e `FOR UPDATE`, leituras no `ImoveisQuery`, rotas em `http/imoveis/alugueis.controller.ts` (e duas rotas novas no `contratos.controller.ts`). Frontend segue a receita do módulo (http → boot → service → páginas), igual às contas.

**Tech Stack:** NestJS 11, SQL cru via `dataSource.query`/`manager.query` (TypeORM só migrations), PostgreSQL 17, Jest (integração com banco); Quasar 2 + Vue 3 + TypeScript.

**Spec:** `docs/superpowers/specs/2026-11-30-gestao-imoveis-alugueis-design.md`

## Global Constraints

- `company_uuid` sempre de `req.companyUuid`, nunca do corpo; todo SQL filtra por `company_uuid` e `deleted_at IS NULL`.
- UUID de rota, query ou corpo passa por `garantirUuid(valor, mensagem404)` (`@modules/imoveis/shared/garantirUuid.ts`) antes do SQL.
- Resposta `{ success, data, meta }`; paginação `pagina` (padrão 1) / `porPagina` (padrão 20, máx. 100).
- Erros com `ApiError(mensagem, status)`; mensagens exatamente as da tabela "Mensagens".
- Datas trafegam como `YYYY-MM-DD`; meses (`competencia`, `mesVencimento`) como `YYYY-MM` (aceitar também `YYYY-MM-DD`, normalizado para o dia 1). `hoje` vem de `ApiDate.now("YYYY-MM-DD")` no controller e é passado como parâmetro — nunca lido dentro de use case ou query.
- Dinheiro `decimal(12,2)`, arredondado com `Math.round(x * 100) / 100`; devolvido como `number` (`::float8`).
- `manager.query` de `UPDATE … RETURNING` devolve `[linhas, quantidade]`.
- Lock: contrato `FOR UPDATE` antes de mexer nos lançamentos dele (reajuste, geração por contrato).
- Exclusão: soft delete, só admin (`exigirAdmin(req)` no controller).
- Migrations novas em `backend/src/@infra/database/migrations/imoveis/`, timestamps `1792000000700`, `1792000000800`, `1792000000900`.
- Testes de backend: integração contra o banco `kehila` em `localhost:5437` (container `kehila-database`). **Nunca** containers `flow-*`. O worktree precisa de `backend/.env` (git-ignored) copiado do checkout principal; rode `npm run migration:run` antes. Cada suíte usa `companyUuid` próprio e limpa no `afterAll`.
- Frontend: `vue-tsc` exige Node ≥ 22.22 (`/home/dione/.nvm/versions/node/v22.22.3/bin`); há erros antigos em outras páginas — o critério é **nenhum erro novo** em arquivos tocados. `npm run lint` sem erro novo.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

### Mensagens (verbatim)

| Constante (em `aluguel.entity.ts`, salvo indicação) | Texto | Status |
|---|---|---|
| `MSG_ALUGUEL_NAO_ENCONTRADO` | Lançamento não encontrado | 404 |
| `MSG_COMPETENCIA_INVALIDA` (reusar de `conta.entity.ts`) | Competência inválida | 400 |
| `MSG_MES_VENCIMENTO_INVALIDO` | Mês de vencimento inválido | 400 |
| `MSG_VENCIMENTO_MUITO_A_FRENTE` | Só é possível gerar aluguéis que vencem até o mês seguinte | 400 |
| `MSG_COMPETENCIA_FORA_CONTRATO` | Competência fora do período do contrato | 400 |
| `MSG_VENCIMENTO_INVALIDO` (reusar) | Vencimento inválido | 400 |
| `MSG_VALOR_INVALIDO` (reusar) | Valor inválido | 400 |
| `MSG_PAGO_EM_INVALIDO` / `MSG_PAGO_EM_FUTURO` (reusar) | Data de pagamento inválida / A data de pagamento não pode ser futura | 400 |
| `MSG_COMPONENTE_INVALIDO` | Multa, juros e desconto devem ser valores maiores ou iguais a zero | 400 |
| `MSG_VALOR_PAGO_NEGATIVO` | O desconto não pode ser maior que o valor a pagar | 400 |
| `MSG_ALUGUEL_JA_PAGO` | Lançamento já está pago | 409 |
| `MSG_ALUGUEL_NAO_PAGO` | Lançamento não está pago | 409 |
| `MSG_ALUGUEL_PAGO_SEM_ALTERAR` | Lançamento pago: desfaça a baixa antes | 409 |
| `MSG_PERCENTUAL_INVALIDO` | O percentual deve estar entre -20 e 100 | 400 |
| `MSG_DATA_REAJUSTE_INVALIDA` | Data do reajuste inválida | 400 |
| `MSG_REAJUSTE_FUTURO` | A data do reajuste não pode passar do mês atual | 400 |
| `MSG_REAJUSTE_ANTES_DE_UM_ANO` + `(mes)` | `Reajuste só é permitido a partir de ${MM/AAAA}` (função `msgReajusteAntesDeUmAno(mes: string)`) | 409 |
| `MSG_VALOR_REAJUSTADO_INVALIDO` | O valor reajustado deve ser maior que zero | 400 |
| `MSG_EVENTO_REAJUSTE_ROTA` (em `registrarEventoContrato.usecase.ts`) | Use a ação de reajuste para reajustar o contrato | 400 |
| `MSG_VENCIMENTO_COMPETENCIA_INVALIDO` (em `contrato.entity.ts`) | Vencimento da competência inválido | 400 |
| `MSG_CONTRATO_NAO_VIGENTE` (já existe) | Contrato não está vigente | 409 (o spec diz 400; mantém o 409 que renovação/aditivo já usam) |

## Review Focus

1. **Virada de ano no `mes_seguinte`**: competência 2026-12 vence em 2027-01; lote de `mesVencimento` 2027-01 cria a competência 2026-12 — teste na Task 1 e na Task 3.
2. **Atraso na fronteira**: pago no próprio vencimento recebe desconto e nenhuma multa; um dia depois recebe multa + 1/30 de juros e nenhum desconto; vencido ontem e não pago aparece como `atrasado`, nunca `a_vencer` — testes nas Tasks 1 e 6.
3. **Reajuste não toca lançamento pago nem mês anterior ao efeito**, e aplica o percentual sobre um valor editado à mão (proporcional) — teste na Task 5.
4. **Gerar duas vezes em paralelo** (dois cliques no botão) cria um só lançamento por contrato e competência — teste na Task 3.
5. **Valores como texto/vírgula/negativo** em `percentual`, `valor`, `multaValor` (`"4,5"`, `-1`, `""`, `true`) → 400; `percentual` `-20` e `100` aceitos, `-20.0001` e `100.0001` não — testes na Task 1.

---

### Task 1: Migrations, tipos e regras puras (`aluguel.entity.ts`)

**Files:**
- Create: `backend/src/@infra/database/migrations/imoveis/1792000000700-create-imovel_alugueis.migration.ts`
- Create: `backend/src/@infra/database/migrations/imoveis/1792000000800-imovel_contrato_eventos-reajuste.migration.ts`
- Create: `backend/src/@infra/database/migrations/imoveis/1792000000900-imovel_contratos-vencimento_competencia.migration.ts`
- Modify: `backend/src/@modules/imoveis/shared/imoveis.tipos.ts`
- Create: `backend/src/@modules/imoveis/alugueis/aluguel.entity.ts`
- Test: `backend/src/@modules/imoveis/alugueis/__test__/aluguel.entity.test.ts` (sem banco)

**Interfaces:**
- Produces (em `imoveis.tipos.ts`):
  - `ContratoEventoTipo` ganha `"reajuste"` (e `CONTRATO_EVENTO_TIPOS`).
  - `VencimentoCompetencia = "mesmo_mes" | "mes_seguinte"`, `VENCIMENTOS_COMPETENCIA`
  - `AluguelSituacao = "a_vencer" | "atrasado" | "pago"`, `ALUGUEL_SITUACOES`
- Produces (em `aluguel.entity.ts`): as constantes `MSG_*` novas da tabela e
  - `normalizarMes(valor: unknown, mensagem: string): string` — `YYYY-MM` ou `YYYY-MM-DD` → `YYYY-MM-01`; senão `ApiError(mensagem)`.
  - `somarMeses(mes: string, n: number): string` — `YYYY-MM-01` ± n meses.
  - `vencimentoDaCompetencia(competencia: string, diaVencimento: number, modo: VencimentoCompetencia): string` — dia no mês da competência (`mesmo_mes`) ou no seguinte (`mes_seguinte`); mês sem o dia → último dia.
  - `competenciaDoMesVencimento(mesVencimento: string, modo: VencimentoCompetencia): string`
  - `type RegrasBaixa = { valor: number; vencimento: string; multaAtrasoPct: number; jurosMesPct: number; descontoPontualidadePct: number | null }`
  - `type CalculoBaixa = { diasAtraso: number; multaValor: number; jurosValor: number; descontoValor: number; valorPago: number }`
  - `calcularBaixa(r: RegrasBaixa, pagoEm: string): CalculoBaixa` — fórmula da seção 2 do spec ("Cálculo sugerido"); `diasAtraso` = max(0, dias corridos); cada componente arredondado em 2 casas antes de somar.
  - `validarComponentesBaixa(input: { multaValor?: unknown; jurosValor?: unknown; descontoValor?: unknown }, sugerido: CalculoBaixa, valor: number): CalculoBaixa` — ausente/`null` usa o sugerido; presente valida (número ≥ 0, `< 1e10`, sem vírgula → `MSG_COMPONENTE_INVALIDO`); recalcula `valorPago`; `< 0` → `MSG_VALOR_PAGO_NEGATIVO`.
  - `situacaoAluguel(a: { pagoEm: string | null; vencimento: string }, hoje: string): AluguelSituacao`
  - `validarPercentual(valor: unknown): number` — −20 ≤ p ≤ 100, 4 casas.
  - `aplicarPercentual(valor: number, percentual: number): number` — `round(valor × (1 + p/100), 2)`.
  - `mesMinimoReajuste(ultimoReajuste: string | null, inicio: string): string` — mês (`YYYY-MM-01`) da data base + 12.

- [ ] **Step 1: Escrever os testes de `aluguel.entity.test.ts`**

```ts
describe("vencimentoDaCompetencia", () => {
  it("mesmo_mes: 2026-11-01, dia 5 -> 2026-11-05", ...);
  it("mes_seguinte: 2026-11-01, dia 5 -> 2026-12-05", ...);
  it("mes_seguinte vira o ano: 2026-12-01, dia 10 -> 2027-01-10", ...);
  it("dia 31 em fevereiro: 2027-02-01 mesmo_mes -> 2027-02-28; 2028-02-01 -> 2028-02-29", ...);
  it("mes_seguinte com dia 31: 2027-01-01 -> 2027-02-28", ...);
});
describe("competenciaDoMesVencimento", () => {
  it("2027-01-01 mes_seguinte -> 2026-12-01; mesmo_mes -> 2027-01-01", ...);
});
describe("normalizarMes", () => {
  it("'2026-11' e '2026-11-20' -> '2026-11-01'", ...);
  it.each(["2026-13", "11/2026", "", null, 202611])("rejeita %p", ...);
});
describe("calcularBaixa", () => {
  const r = { valor: 1500, vencimento: "2026-11-05", multaAtrasoPct: 2, jurosMesPct: 1, descontoPontualidadePct: 5 };
  it("pago no vencimento: desconto 75, multa 0, juros 0, valorPago 1425", ...);
  it("pago antes: mesmo desconto", ...);
  it("1 dia de atraso: multa 30, juros 0.5, desconto 0, valorPago 1530.5", ...);
  it("25 dias: multa 30, juros 12.5, valorPago 1542.5", ...);
  it("sem desconto no contrato e em dia: desconto 0, valorPago 1500", ...);
});
describe("validarComponentesBaixa", () => {
  it("ausentes usam o sugerido", ...);
  it("multaValor 0 editado recalcula valorPago", ...);
  it.each(["30,00", -1, true, ""])("rejeita componente %p -> MSG_COMPONENTE_INVALIDO", ...);
  it("desconto 2000 em valor 1500 -> MSG_VALOR_PAGO_NEGATIVO", ...);
});
describe("situacaoAluguel", () => {
  it("pago quando pagoEm preenchido mesmo vencido", ...);
  it("atrasado quando vencimento < hoje; a_vencer quando vencimento == hoje", ...);
});
describe("reajuste", () => {
  it.each([-20, 100, 4.3215])("aceita percentual %p", ...);
  it.each([-20.0001, 100.0001, "4,5", "", true, null])("rejeita percentual %p -> MSG_PERCENTUAL_INVALIDO", ...);
  it("aplicarPercentual(1500, 4.32) -> 1564.8; (1500, -1.5) -> 1477.5", ...);
  it("mesMinimoReajuste(null, '2025-03-10') -> '2026-03-01'; ('2026-01-15', ...) -> '2027-01-01'", ...);
});
```

- [ ] **Step 2: Rodar e ver falhar** — `cd backend && npx jest src/@modules/imoveis/alugueis/__test__/aluguel.entity.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar tipos e `aluguel.entity.ts`.** Reaproveitar `validarData` (`contratos/contrato.entity.ts`) e as mensagens reusadas de `contas/conta.entity.ts`.
- [ ] **Step 4: Escrever as três migrations** (padrão de `1792000000500-create-imovel_contas.migration.ts`):
  - 700: `imovel_alugueis` com as colunas, CHECKs e índices da seção 1 do spec; índice único parcial `UQ_imovel_alugueis_contrato_competencia`; demais `IDX_imovel_alugueis_<coluna(s)>`. `down`: `DROP TABLE IF EXISTS`.
  - 800: troca o CHECK de `tipo` em `imovel_contrato_eventos` para incluir `'reajuste'` (descobrir o nome atual do constraint no `1792000000400` ou por `pg_constraint`) e `ADD COLUMN percentual decimal(7,4) NULL`. `down`: apaga eventos `reajuste`? **Não** — `down` falha com mensagem clara se houver eventos `reajuste`; senão reverte.
  - 900: `ADD COLUMN vencimento_competencia varchar NOT NULL DEFAULT 'mesmo_mes'` com `CHECK IN ('mesmo_mes','mes_seguinte')`. `down`: `DROP COLUMN`.
- [ ] **Step 5: Verificar** — testes PASS; `npm run migration:run` aplica as três; `npm run migration:revert` ×3 e `migration:run` de novo sem erro; `npm run build` compila.
- [ ] **Step 6: Commit** — `Adiciona tabelas e regras dos aluguéis do imóvel`.

---

### Task 2: Opção "vencimento da competência" no contrato (backend)

**Files:**
- Modify: `backend/src/@modules/imoveis/contratos/contrato.entity.ts`, `incluirContrato/*`, `alterarContrato/*`, `backend/src/@modules/imoveis/imoveis.query.ts` (`buscarContrato`/`listarContratos` devolvem `vencimentoCompetencia`)
- Test: `backend/src/@modules/imoveis/contratos/__test__/contratos.test.ts`

**Interfaces:**
- Consumes: `VencimentoCompetencia`, `VENCIMENTOS_COMPETENCIA` (Task 1).
- Produces:
  - `validarVencimentoCompetencia(valor: unknown): VencimentoCompetencia` em `contrato.entity.ts` (`MSG_VENCIMENTO_COMPETENCIA_INVALIDO`); `ContratoProps.vencimentoCompetencia`; `CriarContratoProps.vencimentoCompetencia?` (padrão `mesmo_mes`).
  - `AlterarContrato` aceita `vencimentoCompetencia` (coluna `vencimento_competencia`).
  - Itens de contrato do `ImoveisQuery` ganham `vencimentoCompetencia: VencimentoCompetencia`.
- [ ] **Step 1: Testes**
  - `inclui contrato sem vencimentoCompetencia -> mesmo_mes`
  - `inclui com mes_seguinte e buscarContrato devolve mes_seguinte`
  - `valor inválido 'antecipado' -> 400 MSG_VENCIMENTO_COMPETENCIA_INVALIDO`
  - `alterar para mes_seguinte grava a coluna`
- [ ] **Step 2: Rodar e ver falhar** — `npx jest src/@modules/imoveis/contratos`.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** — `Contrato guarda se a competência vence no mesmo mês ou no seguinte`.

---

### Task 3: Gerar lançamentos (em lote e por contrato)

**Files:**
- Create: `backend/src/@modules/imoveis/alugueis/gerarAlugueis/gerarAlugueis.usecase.ts`, `gerarAlugueisRepository.ts`
- Test: `backend/src/@modules/imoveis/alugueis/__test__/alugueis.test.ts`

**Interfaces:**
- Consumes: `normalizarMes`, `somarMeses`, `vencimentoDaCompetencia`, `competenciaDoMesVencimento` (Task 1); coluna `vencimento_competencia` (Task 2).
- Produces:
  - `GerarAlugueisUsecase.emLote(input: { companyUuid: string; userUuid?: string | null; hoje: string; mesVencimento: unknown }): Promise<{ criados: number; existentes: number }>` — `mesVencimento` normalizado (`MSG_MES_VENCIMENTO_INVALIDO`), > mês seguinte a `hoje` → `MSG_VENCIMENTO_MUITO_A_FRENTE`. Para cada contrato `vigente`: competência = `competenciaDoMesVencimento(mes, modo)`; entra se `date_trunc('month', inicio) <= competência`; vencimento por `vencimentoDaCompetencia`; valor = `valor_aluguel`; copia multa/juros/desconto. `existentes` = contratos elegíveis que já tinham o lançamento.
  - `GerarAlugueisUsecase.porContrato(input: { companyUuid; userUuid?; hoje; contratoUuid: unknown; competencia: unknown }): Promise<{ uuid: string; criado: boolean }>` — trava o contrato (`FOR UPDATE`, 404 `MSG_CONTRATO_NAO_ENCONTRADO`), qualquer status; competência entre o mês do `inicio` e o mês do `encerrado_em` (se houver), senão `MSG_COMPETENCIA_FORA_CONTRATO`; vencimento calculado > último dia do mês seguinte a `hoje` → `MSG_VENCIMENTO_MUITO_A_FRENTE`. Se já existe, devolve o existente com `criado: false`.
  - Inserção sempre `INSERT … ON CONFLICT (contrato_uuid, competencia) WHERE deleted_at IS NULL DO NOTHING`.
- [ ] **Step 1: Testes de integração** (helpers `pessoa/imovel/contrato` como em `contas/__test__/contas.test.ts`; `HOJE = "2026-11-30"`):
  - `lote de 2026-11 cria um lançamento por contrato vigente com valor, vencimento e % copiados`
  - `lote ignora contrato encerrado e de outra empresa; inclui vigente com fim vencido`
  - `lote misto: mesmo_mes gera competência 2026-11, mes_seguinte gera 2026-10 (vencimento em 2026-11)`
  - `lote de 2027-01 cria a competência 2026-12 do contrato mes_seguinte`
  - `contrato mes_seguinte com início em 2026-11-10 não entra no lote de 2026-11`
  - `gerar de novo devolve criados 0 e existentes N`
  - `dois lotes em paralelo (Promise.all) deixam um só lançamento por contrato`
  - `lote de 2027-01 com hoje 2026-11-30 -> 400 MSG_VENCIMENTO_MUITO_A_FRENTE`
  - `por contrato encerrado em 2026-09-15: competência 2026-09 ok, 2026-10 -> 400 MSG_COMPETENCIA_FORA_CONTRATO`
  - `por contrato antes do início -> 400 MSG_COMPETENCIA_FORA_CONTRATO`
  - `excluído (deleted_at) libera a competência para gerar de novo`
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** (o lote pode ser um único `INSERT … SELECT` com o cálculo de vencimento em SQL **ou** buscar os contratos e inserir em transação — o teste de `vencimentoDaCompetencia` é a referência; se calcular em SQL, cobrir o dia 31 no teste de integração).
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** — `Gera os lançamentos mensais de aluguel`.

---

### Task 4: Baixa, desfazer, alterar e excluir lançamento

**Files:**
- Create: `backend/src/@modules/imoveis/alugueis/pagamentoAluguel/pagamentoAluguel.usecase.ts`, `pagamentoAluguelRepository.ts`
- Create: `backend/src/@modules/imoveis/alugueis/alterarAluguel/alterarAluguel.usecase.ts`, `alterarAluguelRepository.ts`
- Create: `backend/src/@modules/imoveis/alugueis/deletarAluguel/deletarAluguel.usecase.ts`, `deletarAluguelRepository.ts`
- Test: `backend/src/@modules/imoveis/alugueis/__test__/alugueis.test.ts`

**Interfaces:**
- Consumes: `calcularBaixa`, `validarComponentesBaixa`, `validarData` (Task 1).
- Produces:
  - `PagamentoAluguelUsecase.calcular(input: { companyUuid; uuid; pagoEm: unknown; hoje }): Promise<CalculoBaixa & { valor: number }>` — sem gravar (usado pela rota `/calculo`).
  - `PagamentoAluguelUsecase.registrar(input: { companyUuid; uuid; hoje; pagoEm; multaValor?; jurosValor?; descontoValor?; observacoes? }): Promise<CalculoBaixa>` — trava o lançamento, 409 `MSG_ALUGUEL_JA_PAGO`; `pagoEm` obrigatório e ≤ `hoje`; grava `pago_em`, `valor_pago`, os três valores e `observacoes` (se enviado).
  - `PagamentoAluguelUsecase.desfazer(input: { companyUuid; uuid }): Promise<void>` — 409 `MSG_ALUGUEL_NAO_PAGO`; limpa os cinco campos.
  - `AlterarAluguelUsecase.execute(input: { companyUuid; uuid } & Record<string, unknown>): Promise<void>` — `valor`/`vencimento` só se não pago (senão 409 `MSG_ALUGUEL_PAGO_SEM_ALTERAR`); `observacoes` sempre; ignora o resto.
  - `DeletarAluguelUsecase.execute(input: { companyUuid; uuid }): Promise<void>` — pago → 409 `MSG_ALUGUEL_PAGO_SEM_ALTERAR`.
- [ ] **Step 1: Testes**
  - `baixa sem componentes grava os sugeridos (25 dias: 30 + 12.5, valor_pago 1542.5)`
  - `baixa com multaValor 0 grava valor_pago 1512.5`
  - `baixa com pagoEm amanhã -> 400 MSG_PAGO_EM_FUTURO`
  - `baixa em lançamento pago -> 409; desfazer em aberto -> 409`
  - `desfazer limpa pago_em, valor_pago e componentes` (SQL direto)
  - `calcular não grava nada`
  - `alterar valor de lançamento pago -> 409; observacoes de pago -> ok`
  - `excluir pago -> 409; excluir aberto some da lista`
  - `lançamento de outra empresa -> 404 em todas as operações`
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** — `Baixa, edição e exclusão dos lançamentos de aluguel`.

---

### Task 5: Reajuste do contrato

**Files:**
- Create: `backend/src/@modules/imoveis/contratos/aplicarReajuste/aplicarReajuste.usecase.ts`, `aplicarReajusteRepository.ts`
- Modify: `backend/src/@modules/imoveis/contratos/registrarEventoContrato/registrarEventoContrato.usecase.ts` (recusa `tipo = 'reajuste'` com `MSG_EVENTO_REAJUSTE_ROTA`)
- Test: `backend/src/@modules/imoveis/contratos/__test__/reajuste.test.ts`

**Interfaces:**
- Consumes: `validarPercentual`, `aplicarPercentual`, `mesMinimoReajuste`, `msgReajusteAntesDeUmAno` (Task 1).
- Produces:
  - `AplicarReajusteUsecase.execute(input: { companyUuid; userUuid?: string | null; hoje: string; contratoUuid: unknown; percentual: unknown; data: unknown; descricao?: unknown }): Promise<{ eventoUuid: string; valorAnterior: number; valorNovo: number; lancamentosAtualizados: number }>`
  - Numa transação (`aplicarReajusteRepository.aplicar`): trava o contrato (404 / 409 `MSG_CONTRATO_NAO_VIGENTE`); `data` válida (`MSG_DATA_REAJUSTE_INVALIDA`) e ≤ último dia do mês de `hoje` (`MSG_REAJUSTE_FUTURO`); último evento `tipo = 'reajuste'` não excluído do contrato → `mesMinimoReajuste(ultimo?.data ?? null, inicio)`; mês da `data` menor → 409 `msgReajusteAntesDeUmAno`; `valorNovo = aplicarPercentual(valor_aluguel, p)` ≤ 0 → `MSG_VALOR_REAJUSTADO_INVALIDO`; insere evento (`tipo 'reajuste'`, `valor_anterior`, `valor_novo`, `percentual`, `descricao` padrão `Reajuste anual ${indice} ${p}%` ou `Reajuste ${p}%` com índice `nenhum`, percentual formatado com vírgula); `UPDATE imovel_contratos SET valor_aluguel, mes_reajuste = mês da data`; `UPDATE imovel_alugueis SET valor = ROUND(valor * (1 + p/100), 2) WHERE contrato_uuid AND pago_em IS NULL AND competencia >= date_trunc('month', data) AND deleted_at IS NULL` → `lancamentosAtualizados`.
- [ ] **Step 1: Testes** (`HOJE = "2026-11-30"`; contrato `inicio 2025-11-10`, valor 1500, IGPM):
  - `reajuste 4.32% em 2026-11-10: contrato 1564.8, mes_reajuste 11, evento com percentual e descrição 'Reajuste anual IGPM 4,32%'`
  - `aplica o percentual só aos abertos a partir do mês de efeito` (cenário: lançamentos 2026-10 aberto 1500, 2026-11 pago 1500, 2026-12 aberto editado para 750 → só 2026-12 muda, para 782.4; `lancamentosAtualizados = 1`)
  - `percentual negativo -1.5 -> 1477.5`
  - `data 2026-12-01 -> 400 MSG_REAJUSTE_FUTURO`
  - `segundo reajuste em 2027-10 -> 409 'Reajuste só é permitido a partir de 11/2027'`
  - `aditivo com valor novo não conta para a trava` (aditivo em 2026-05, reajuste em 2026-11 ok)
  - `contrato encerrado -> 409 MSG_CONTRATO_NAO_VIGENTE`
  - `contrato de outra empresa -> 404`
  - `POST de evento genérico com tipo reajuste -> 400 MSG_EVENTO_REAJUSTE_ROTA` (via `RegistrarEventoContratoUsecase`)
- [ ] **Step 2: Rodar e ver falhar** — `npx jest src/@modules/imoveis/contratos/__test__/reajuste.test.ts`.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar `npx jest src/@modules/imoveis` e ver passar.**
- [ ] **Step 5: Commit** — `Aplica o reajuste anual do contrato`.

---

### Task 6: Leituras — lista, detalhe, atrasados, eventos e painel

**Files:**
- Modify: `backend/src/@modules/imoveis/imoveis.query.ts`
- Test: `backend/src/@modules/imoveis/__test__/alugueis.query.test.ts`, `__test__/painel.query.test.ts`

**Interfaces:**
- Consumes: `situacaoAluguel`/`calcularBaixa` (Task 1) — o `valorAtualizado` é calculado em TypeScript sobre as linhas da página com `calcularBaixa(regras, hoje).valorPago` (pagas: `valor_pago`); os totais do `meta` usam a mesma fórmula em SQL ou somam em TS sobre todas as linhas em aberto do filtro (o builder escolhe; o teste fixa o número).
- Produces (em `ImoveisQuery`):
  - `AluguelItem = { uuid; contratoUuid; contratoNumero; inquilinoUuid; inquilinoNome; imovelUuid; imovelIdentificacao; proprietarioUuid; proprietarioNome; competencia; vencimento; valor: number; multaAtrasoPct: number; jurosMesPct: number; descontoPontualidadePct: number | null; pagoEm; valorPago: number | null; multaValor: number | null; jurosValor: number | null; descontoValor: number | null; observacoes; situacao: AluguelSituacao; diasAtraso: number; valorAtualizado: number }`
  - `ListarAlugueisFiltro = { situacao?; competencia?; contratoUuid?; inquilinoUuid?; imovelUuid?; proprietarioUuid?; vencimentoDe?; vencimentoAte?; busca?; pagina; porPagina }`
  - `listarAlugueis(companyUuid, filtro, hoje): Promise<{ data: AluguelItem[]; total: number; totalValor: number; totalPago: number; totalAtualizadoEmAberto: number }>` — ordem `vencimento, imovelIdentificacao, uuid`; `busca` `ILIKE` em nome do inquilino, identificação do imóvel, número do contrato (escapar `%_\` como em `listarContas`).
  - `buscarAluguel(companyUuid, uuid, hoje): Promise<AluguelItem | null>`
  - `AtrasadoPorInquilino = { inquilinoUuid; inquilinoNome; imoveis: string[]; quantidade: number; somaValor: number; somaAtualizado: number; vencimentoMaisAntigo: string }`
  - `alugueisAtrasados(companyUuid, hoje, filtro: { proprietarioUuid?; imovelUuid? }): Promise<AtrasadoPorInquilino[]>` — ordem `vencimentoMaisAntigo`.
  - `listarEventosContrato` devolve também `percentual: number | null`.
  - `PainelImoveis` ganha `alugueisAtrasados: { quantidade: number; total: number }` e `lancamentosPendentes: { mesVencimento: string; quantidade: number }` (contratos vigentes sem o lançamento que vence no mês de `hoje`, regra da seção 2 "Painel"); `reajustesMes` exclui contrato com evento `reajuste` de `data` ≥ início do mês de `hoje` − 11 meses.
- [ ] **Step 1: Testes** (`HOJE = "2026-11-30"`):
  - `situação: vencimento 2026-11-29 aberto = atrasado; 2026-11-30 = a_vencer; pago = pago`
  - `valorAtualizado de atrasado de 25 dias = 1542.5; de pago = valor_pago; de a_vencer com desconto = valor − desconto`
  - `filtros situacao, competencia, inquilino, imóvel, proprietário, período e busca; meta com os quatro totais`
  - `outra empresa e excluídos não aparecem`
  - `atrasados agrupa dois lançamentos do mesmo inquilino com somas e vencimento mais antigo`
  - `painel: alugueisAtrasados conta só não pagos vencidos; lancamentosPendentes conta contrato mesmo_mes sem 2026-11 e mes_seguinte sem 2026-10, ignorando quem já tem`
  - `painel: reajustesMes esconde contrato reajustado em 2026-11 e mostra o não reajustado`
  - `eventos do contrato trazem percentual no reajuste e null nos outros`
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** — `Lista aluguéis, atrasados e contadores no painel`.

---

### Task 7: Rotas HTTP

**Files:**
- Create: `backend/src/http/imoveis/alugueis.controller.ts`
- Modify: `backend/src/http/imoveis/contratos.controller.ts` (`POST :uuid/alugueis`, `POST :uuid/reajuste`), `backend/src/http/imoveis/imoveis.module.ts` (providers e `forRoutes`), `backend/src/http/middleware/__test__/modulo.middleware.test.ts` (pilha inclui `AlugueisController`)
- Test: `backend/src/http/imoveis/__test__/alugueis.controller.test.ts` (padrão de `contas.controller.test.ts`, mocks dos use cases)

**Interfaces:**
- Consumes: use cases das Tasks 3–5, `ImoveisQuery` (Task 6).
- Produces: rotas da tabela da seção 3 do spec com `@Controller("imoveis/alugueis")`. **Declarar `@Get("atrasados")` e `@Post("gerar")` antes de `@Get(":uuid")`.** `DELETE /:uuid` chama `exigirAdmin(req)`. Filtro `situacao` fora de `ALUGUEL_SITUACOES` → 400. `userUuid` do `req` (como em `POST :uuid/eventos`). Status 201 em `gerar`, `POST :uuid/alugueis` (quando `criado`; 200 quando já existia), `pagamento` e `reajuste`; 200 no resto. `hoje` = `ApiDate.now("YYYY-MM-DD")`.
- [ ] **Step 1: Testes do controller**
  - `gerar ignora companyUuid e hoje do corpo` (use case recebe `req.companyUuid` e `hoje` do servidor)
  - `pagamento usa uuid da rota, não do corpo`
  - `listar com situacao=xyz -> 400`
  - `DELETE sem admin -> 403`
  - `reajuste repassa userUuid do req`
- [ ] **Step 2: Atualizar o teste da pilha de middlewares; rodar e ver falhar.**
- [ ] **Step 3: Implementar controller, rotas no `contratos.controller.ts` e registro no módulo.**
- [ ] **Step 4: Verificar** — `npx jest src/http src/@modules/imoveis` PASS; `npm run build` OK.
- [ ] **Step 5: Commit** — `Rotas dos aluguéis e do reajuste`.

---

### Task 8: Frontend — cliente HTTP, boot, service e opção no contrato

**Files:**
- Create: `frontend/src/@modules/imoveis/aluguel.http.ts`
- Modify: `frontend/src/boot/imoveis.boot.ts` (`app.provide("aluguelHttp", …)`), `frontend/src/@modules/imoveis/contrato.http.ts` (`vencimentoCompetencia`, `gerarAluguel(uuid, competencia)`, `reajustar(uuid, { percentual, data, descricao? })`, evento com `percentual`), `frontend/src/@modules/imoveis/painel.http.ts` (`alugueisAtrasados`, `lancamentosPendentes`), `frontend/src/pages/imoveis/imoveis.service.ts`, `frontend/src/pages/imoveis/contratoForm.vue` e `contratoDetalhe.vue` (campo/exibição da opção)

**Interfaces:**
- Produces:
  - Tipos `Aluguel`, `ListarAlugueisFiltro`, `CalculoBaixa`, `BaixaInput`, `AtrasadoPorInquilino` espelhando a Task 6/4.
  - `AluguelHttp`: `listar(filtro)`, `buscar(uuid)`, `gerar(mesVencimento)`, `alterar(uuid, input)`, `deletar(uuid)`, `calcular(uuid, pagoEm)`, `registrarPagamento(uuid, input)`, `desfazerPagamento(uuid)`, `atrasados(filtro)`.
  - Em `imoveis.service.ts`: `ALUGUEL_SITUACOES` (`a_vencer` "A vencer" `primary`, `atrasado` "Atrasado" `negative`, `pago` "Pago" `positive`), `VENCIMENTOS_COMPETENCIA` ("No mesmo mês de uso", "No mês seguinte ao uso (aluguel vencido)"), `EVENTO_TIPOS` ganha `{ value: "reajuste", label: "Reajuste", color: "teal" }`, `labelCompetencia("2026-11-01") -> "11/2026"`; métodos do service no padrão existente (loading, notify, `null`/`false` em erro).
  - `contratoForm.vue`: select "Vencimento da competência" (padrão `mesmo_mes`); `contratoDetalhe.vue` mostra o rótulo.
- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar** — `npx vue-tsc --noEmit` sem erro novo nos arquivos tocados; `npm run lint`.
- [ ] **Step 3: Commit** — `Cliente HTTP dos aluguéis e opção de vencimento no contrato`.

---

### Task 9: Frontend — tela Aluguéis e diálogo de baixa

**Files:**
- Create: `frontend/src/pages/imoveis/aluguelListar.vue` (abas Lançamentos / Em atraso por inquilino), `aluguelBaixaDialog.vue`, `aluguelGerarDialog.vue`, `aluguelEditarDialog.vue`
- Modify: `frontend/src/router/routes.ts` (`imoveis/alugueis` → `imoveis.alugueis`), `frontend/src/layouts/menu.ts` ("Aluguéis", ícone `payments`, `modulo: "imoveis"`, entre Contratos e Contas)

**Interfaces:**
- Consumes: `ImoveisService` (Task 8).
- Produces: `aluguelBaixaDialog.vue` (prop `aluguel: Aluguel`, evento `pago`) e `aluguelGerarDialog.vue` (prop opcional `mesVencimento`, evento `gerado` com `{ criados, existentes }`) — reusados pela Task 10.
- Comportamento (spec seção 4, mockups): lista lê filtros iniciais da query string (`situacao`, `contratoUuid`, `inquilinoUuid`) e mostra chip removível para cada filtro vindo da URL; totais do `meta`; coluna Situação com dias de atraso; ações Baixa / Editar (só não pago) / Desfazer baixa (pago) / Excluir (admin, não pago). Baixa: data padrão hoje; ao mudar a data chama `calcular` (ignorar resposta fora de ordem: guardar a data da última chamada e descartar respostas de datas antigas); multa/juros/desconto editáveis; total recalculado na tela. Gerar: seletor de mês de vencimento (padrão mês atual), mostra "N criados, M já existiam".
- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar** — `vue-tsc` sem erro novo; `npm run lint`.
- [ ] **Step 3: Commit** — `Tela de aluguéis com baixa e geração`.

---

### Task 10: Frontend — contrato (seção Aluguéis e Reajustar) e painel

**Files:**
- Create: `frontend/src/pages/imoveis/contratoReajusteDialog.vue`
- Modify: `frontend/src/pages/imoveis/contratoDetalhe.vue` (seção "Aluguéis": últimos 12 lançamentos, "Gerar mês" com seletor de competência, "Ver todos" → `imoveis.alugueis?contratoUuid=`; botão **Reajustar** ao lado de Renovar/Aditivo; histórico mostra percentual), `frontend/src/pages/imoveis/painel.vue` (card "Aluguéis em atraso (N) R$ X" → `imoveis.alugueis?situacao=atrasado`; aviso "Aluguéis que vencem em MM/AAAA não gerados (N)" com botão que abre `aluguelGerarDialog` com o mês; ação "Aplicar reajuste" em cada reajuste do mês abrindo `contratoReajusteDialog`)

**Interfaces:**
- Consumes: `aluguelBaixaDialog.vue`, `aluguelGerarDialog.vue` (Task 9), `ImoveisService.reajustar`/`gerarAluguel` (Task 8).
- `contratoReajusteDialog.vue`: props `contrato` (com `valorAluguel`, `indiceReajuste`), evento `reajustado`; campos percentual (aceita vírgula na digitação e envia número), data de efeito (padrão hoje), descrição opcional; prévia `valor novo = aplicarPercentual` local; após sucesso, notifica "Reajuste aplicado. N lançamento(s) atualizado(s)".
- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar** — `vue-tsc` sem erro novo; `npm run lint`; no navegador (backend + frontend locais, empresa só com módulo imóveis): contrato `mes_seguinte` e outro `mesmo_mes`; gerar pelo painel; dar baixa com atraso e conferir multa/juros; desfazer; reajustar e ver o lançamento aberto atualizado; card de atraso no painel.
- [ ] **Step 3: Commit** — `Aluguéis e reajuste no contrato e no painel`.

---

### Task 11: Documentação

**Files:**
- Modify: `docs/backend/modulos/imoveis.md` (tabela `imovel_alugueis`, coluna `vencimento_competencia`, evento `reajuste`, regras de geração/baixa/reajuste, rotas, mensagens 409), `docs/frontend/modulos/imoveis.md` (tela Aluguéis, diálogos, seção do contrato, painel), `docs/frontend/arquitetura.md` (rota `imoveis.alugueis`), `docs/pendencias.md` (seção "Imóveis — aluguéis": sem pagamento parcial; sem proporcional no primeiro/último mês; fim de semana/feriado não altera vencimento; gerar mês anterior ao reajuste usa o valor novo; sem importação de extrato nem boleto), `README.md` (itens 3 e 5 feitos, 4 parcial)
- [ ] **Step 1: Escrever.**
- [ ] **Step 2: Conferir links relativos** (`grep -o "](.*)"` nos arquivos tocados e abrir cada caminho).
- [ ] **Step 3: Commit** — `Documenta os aluguéis do imóvel`.
