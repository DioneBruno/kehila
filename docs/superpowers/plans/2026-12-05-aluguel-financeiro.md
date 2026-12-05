# Gerar financeiro do aluguel — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O aluguel gera uma cobrança no financeiro (boleto Asaas com desconto/multa/juros do aluguel) e fica pago sozinho quando o financeiro recebe o pagamento.

**Architecture:** Módulo imóveis ganha `financeiroAluguel/` (gerar, cancelar, baixa vinda do financeiro). O financeiro reaproveita `GerarBoletoPagamentoUsecase`/`RemoverPagamentoUsecase` e chama `BaixaPorFinanceiro` nos pontos em que marca ou desfaz um pagamento. As rotas e o menu do financeiro passam a aceitar o módulo imóveis.

**Tech Stack:** NestJS + TypeORM (SQL cru via `manager.query`), Postgres, Jest + sinon (stub do `axios` do `ConnectionHub.http`), Vue 3 + Quasar.

**Spec:** `docs/superpowers/specs/2026-12-05-aluguel-financeiro-design.md`

## Global Constraints

- `financeiro_cobrancas.origem_tipo = 'imovelAluguel'`, `origem_uuid = imovel_alugueis.uuid`.
- Só boleto (`forma_pagamento = 'boleto'`), 1 pagamento por cobrança, `pagamentos_quantidade = 1`.
- Pagador = inquilino do contrato (`imovel_pessoas`: nome, documento, email, telefone).
- Gerar/cancelar financeiro: qualquer usuário interno de imóveis (rotas em `imoveis/alugueis`). Contas Bancárias, Cobranças e Pagamentos: só admin.
- Mensagens em português, no padrão `MSG_*` exportado da entidade.
- Backend tests: banco `kehila` em `kehila-database` (porta 5437); copie `backend/.env` do checkout principal para a worktree. Nunca containers `flow-*`.
- Rodar a migration nova com `npm run migration:run-dev` antes dos testes.
- Prettier/eslint limpos nos arquivos tocados (não reformatar arquivos que já estavam fora do padrão).

## Review Focus

1. Boleto pago no Asaas depois de alguém dar baixa direta no aluguel: o cancelamento é recusado → a baixa não acontece e a mensagem manda verificar no financeiro (teste na Task 4).
2. Verificar o mesmo pagamento duas vezes (botão + verificação por período): a segunda não dá erro nem baixa em dobro (teste na Task 3).
3. Rescisão/encerramento/aditivo de contrato com aluguel futuro que tem boleto ativo: recusa com a lista de competências, nada é excluído (teste na Task 4).
4. Gerar financeiro com o Asaas fora/recusando (CPF inválido, sem conta ativa): nenhuma cobrança/pagamento fica gravado e a mensagem do gateway aparece (teste na Task 2).
5. Valor pago diferente do aluguel (pagamento manual parcial ou com encargos): `valor_pago` é o valor recebido e os componentes fecham a conta (`valor + multa + juros - desconto = valor_pago`) (teste na Task 3).

---

### Task 1: Boleto leva as regras do aluguel

**Files:**
- Modify: `backend/src/@modules/financeiro/gerarBoletoPagamento/pagamento.entity.ts`
- Modify: `backend/src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamentoRepository.ts` (`buscarPagamento`)
- Modify: `backend/src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamentoGateway.asaas.ts` (`gerarBoleto`)
- Test: `backend/src/@modules/financeiro/gerarBoletoPagamento/__test__/boletoAluguel.test.ts`

**Interfaces:**
- Produces: `type EncargosBoleto = { descontoTipo: "percentual" | "valor"; desconto: number | null; multaPct: number; jurosMesPct: number; descricao: string }`; `PagamentoProps.encargos?: EncargosBoleto | null`; `PagamentoEntity.encargos(): EncargosBoleto | null`.

- [ ] **Step 1: Write the failing test** `boletoAluguel.test.ts` (padrão de `regerarBoletoPagamento.usecase.test.ts`: fake timers em 2026-07-05, stub de `http.get` para customers e de `http.post`). Seed: conta bancária ativa, um `imovel_alugueis` (valor 1500, vencimento 2026-07-10, multa 2, juros 1, desconto `valor` 100, competência 2026-07-01), cobrança `origem_tipo='imovelAluguel'` apontando para ele e um pagamento pendente sem boleto.
  - `test("boleto de aluguel envia desconto fixo, multa e juros")`: após `GerarBoletoPagamentoUsecase.execute`, o corpo do `post` em `/v3/payments` tem `discount: { value: 100, dueDateLimitDays: 0, type: "FIXED" }`, `fine: { value: 2, type: "PERCENTAGE" }`, `interest: { value: 1 }`, `dueDate: "2026-07-10"`, e `description` contém `"Aluguel 07/2026"`.
  - `test("desconto percentual vai como PERCENTAGE e sem desconto não envia discount")`: tipo `percentual` 5 → `discount.type === "PERCENTAGE"`, `value === 5`; desconto nulo → corpo sem a chave `discount`.
  - `test("pagamento de evento não recebe encargos")`: cobrança com `origem_tipo='eventoPedido'` → corpo sem `discount`, `fine`, `interest`.
- [ ] **Step 2: Run** `npx jest src/@modules/financeiro/gerarBoletoPagamento/__test__/boletoAluguel.test.ts` — Expected: FAIL (corpo sem `discount`).
- [ ] **Step 3: Implement.** `buscarPagamento` passa a ler `cobrancas.origem_tipo, cobrancas.origem_uuid`; se `imovelAluguel`, busca no `imovel_alugueis` (mesma empresa) `multa_atraso_pct, juros_mes_pct, desconto_pontualidade_tipo, desconto_pontualidade_pct, desconto_pontualidade_valor, competencia` e preenche `encargos` (`desconto` = pct ou valor conforme o tipo; `descricao` = `Aluguel MM/AAAA`). O gateway espalha no corpo só o que existir (`discount` só se `desconto` > 0; `fine`/`interest` só se > 0) e usa `descricao` no lugar de "Breve descrição para a cobrança" quando houver encargos.
- [ ] **Step 4: Run** o teste novo e `npx jest src/@modules/financeiro/gerarBoletoPagamento` — Expected: PASS (testes antigos inalterados).
- [ ] **Step 5: Commit** `feat(financeiro): boleto de aluguel leva desconto, multa e juros`.

### Task 2: Gerar e cancelar o financeiro do aluguel

**Files:**
- Create: `backend/src/@infra/database/migrations/imoveis/1792000001800-imovel_alugueis-financeiro_pagamento.migration.ts`
- Create: `backend/src/@modules/imoveis/alugueis/financeiroAluguel/financeiroAluguelRepository.ts`
- Create: `backend/src/@modules/imoveis/alugueis/financeiroAluguel/financeiroAluguel.usecase.ts`
- Modify: `backend/src/@modules/imoveis/alugueis/aluguel.entity.ts` (mensagens)
- Modify: `backend/src/http/imoveis/alugueis.controller.ts`, `backend/src/http/imoveis/imoveis.module.ts`
- Test: `backend/src/@modules/imoveis/alugueis/__test__/financeiroAluguel.test.ts`

**Interfaces:**
- Produces:
  - Migration: `ALTER TABLE imovel_alugueis ADD COLUMN IF NOT EXISTS financeiro_pagamento_uuid uuid NULL` (baixa que veio do financeiro); `down` remove.
  - `const ORIGEM_ALUGUEL = "imovelAluguel"` (exportado de `financeiroAluguelRepository.ts`).
  - `FinanceiroAluguelRepository.financeiroAtivo(manager: EntityManager, companyUuid: string, aluguelUuid: string): Promise<{ cobrancaUuid: string; pagamentoUuid: string; status: string; bancoRef: string | null } | null>` — cobrança não excluída da origem com pagamento não removido e não pago (`STATUS_PAGOS` de `removerPagamento.usecase.ts`).
  - `FinanceiroAluguelUsecase.gerar(input: { companyUuid: string; userUuid: string; uuid: string; hoje: string }): Promise<{ cobrancaUuid: string; pagamentoUuid: string; linkBoleto: string | null }>`
  - `FinanceiroAluguelUsecase.cancelar(input: { companyUuid: string; uuid: string }): Promise<void>`
  - Mensagens: `MSG_ALUGUEL_COM_FINANCEIRO = "Este aluguel já tem financeiro gerado"`, `MSG_ALUGUEL_SEM_FINANCEIRO = "Este aluguel não tem financeiro gerado"`, `MSG_ALUGUEL_VENCIDO_FINANCEIRO = "Aluguel vencido: altere o vencimento antes de gerar o financeiro"`, `MSG_CANCELE_FINANCEIRO = "Cancele o financeiro do aluguel antes"`.
  - Rotas: `POST imoveis/alugueis/:uuid/financeiro` (201, `data` = retorno de `gerar`) e `DELETE imoveis/alugueis/:uuid/financeiro` (200).

- [ ] **Step 1: Write the failing tests** em `financeiroAluguel.test.ts` (seed de contrato/inquilino como em `alugueis.test.ts`; stub de `http.get`/`http.post` como na Task 1; conta bancária ativa da empresa de teste; limpe `financeiro_*` da empresa no `beforeEach`):
  - `gera cobrança imovelAluguel com 1 pagamento e boleto`: cobrança com `origem_tipo='imovelAluguel'`, `origem_uuid` = aluguel, `valor` = valor do aluguel, `pagador_documento` = documento do inquilino, `pagamentos_quantidade = 1`; pagamento `forma_pagamento='boleto'`, `vencimento` = vencimento do aluguel, `link_boleto` = `bankSlipUrl` do stub; retorno traz `linkBoleto`.
  - `segunda geração -> 409 MSG_ALUGUEL_COM_FINANCEIRO`; `aluguel pago -> 409`; `vencimento antes de hoje -> 400 MSG_ALUGUEL_VENCIDO_FINANCEIRO`; `outra empresa -> 404`.
  - `gateway recusa -> nada gravado`: `post` rejeita com `{ response: { data: { errors: [{ description: "CPF inválido" }] } } }` → erro com "CPF inválido" na mensagem e zero linhas em `financeiro_cobrancas`/`financeiro_pagamentos` da origem.
  - `sem conta bancária ativa -> 400 "Conta bancária não encontrada" e nada gravado`.
  - `cancelar remove pagamento e cobrança e cancela o boleto`: `http.delete` (ou o método que `cancelarBoleto` usa) chamado com o `banco_ref`; pagamento e cobrança com `deleted_at` preenchido; depois disso `gerar` funciona de novo.
  - `cancelar sem financeiro -> 404 MSG_ALUGUEL_SEM_FINANCEIRO`.
- [ ] **Step 2: Run** `npx jest src/@modules/imoveis/alugueis/__test__/financeiroAluguel.test.ts` — Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement** migration, repositório e caso de uso. `gerar`: transação com `FOR UPDATE` no aluguel → valida (não pago, sem financeiro ativo nem pagamento pago da origem, `vencimento >= hoje`) → lê inquilino do contrato → insere cobrança e pagamento (uuid novo, `status 'pendente'`, `user_uuid` = `userUuid`) → commit; depois `new GerarBoletoPagamentoUsecase(new GerarBoletoPagamentoRepository(hub)).execute({ companyUuid, pagamentoUuid })`; se lançar, `DELETE` das duas linhas criadas e relança. `cancelar`: acha o financeiro ativo → `RemoverPagamentoUsecase.execute` → `UPDATE financeiro_cobrancas SET deleted_at = now()`. Controller: duas rotas; `userUuid` vem de `req.userUuid` (mesmo campo usado nos outros controllers). Registrar o provider no `imoveis.module.ts` com `makeProvider`.
- [ ] **Step 4: Run** `npm run migration:run-dev` e o teste — Expected: PASS.
- [ ] **Step 5: Commit** `feat(imoveis): gerar e cancelar financeiro do aluguel`.

### Task 3: Baixa automática pelo financeiro

**Files:**
- Modify: `backend/src/@modules/imoveis/alugueis/aluguel.entity.ts`
- Create: `backend/src/@modules/imoveis/alugueis/financeiroAluguel/baixaPorFinanceiro.ts`
- Modify: `backend/src/@modules/imoveis/alugueis/pagamentoAluguel/pagamentoAluguelRepository.ts` (`registrar` aceita `financeiroPagamentoUuid`; novo `desfazerDoFinanceiro`)
- Modify: `backend/src/@modules/financeiro/verificarPagamento/verificarPagamento.usecase.ts`, `informarPagamentoManual/informarPagamentoManual.usecase.ts`, `desfazerPagamentoManual/desfazerPagamentoManual.usecase.ts` (e seus repositórios para expor o `connectionHub`)
- Test: `backend/src/@modules/imoveis/alugueis/__test__/aluguel.entity.test.ts`, `backend/src/@modules/imoveis/alugueis/__test__/baixaPorFinanceiro.test.ts`

**Interfaces:**
- Consumes: `ORIGEM_ALUGUEL` (Task 2).
- Produces:
  - `componentesPorValorPago(r: RegrasBaixa, pagoEm: string, valorPago: number): CalculoBaixa` em `aluguel.entity.ts`.
  - `class BaixaPorFinanceiro { constructor(hub: ConnectionHub); pago(companyUuid: string, pagamentoUuid: string): Promise<void>; desfeito(companyUuid: string, pagamentoUuid: string): Promise<void> }`.
  - `BaixaGravar.financeiroPagamentoUuid?: string | null` gravado em `imovel_alugueis.financeiro_pagamento_uuid`.

- [ ] **Step 1: Write the failing unit tests** (`describe("componentesPorValorPago")`, regras: valor 1500, vencimento 2026-11-05, multa 2, juros 1, desconto 5%):
  - pago em dia com 1425 → `{ diasAtraso: 0, descontoValor: 75, multaValor: 0, jurosValor: 0, valorPago: 1425 }`.
  - pago 25 dias depois com 1542.5 → `{ multaValor: 30, jurosValor: 12.5, descontoValor: 0 }`.
  - pago atrasado com 1510 → `{ multaValor: 10, jurosValor: 0 }` (multa até a sugerida, resto juros).
  - pago atrasado com 1600 → `{ multaValor: 30, jurosValor: 70 }`.
  - pago com 1000 → `{ descontoValor: 500 }`; sempre `valor + multa + juros - desconto === valorPago`.
- [ ] **Step 2: Write the failing integration tests** em `baixaPorFinanceiro.test.ts` (aluguel com cobrança `imovelAluguel` e pagamento com boleto, inseridos direto; conta bancária ativa com `nome = 'Asaas Teste'`; stub do gateway de verificação):
  - `verificar pagamento recebido dá baixa no aluguel`: stub responde pago em 2026-11-05 com 1425 → aluguel com `pago_em = 2026-11-05`, `valor_pago = 1425`, `desconto_valor = 75`, `forma_pagamento = 'boleto'`, `local_pagamento = 'Asaas Teste'`, `financeiro_pagamento_uuid` = pagamento.
  - `verificar de novo não muda nada nem lança` (Review Focus 2).
  - `pagamento manual no financeiro dá baixa com forma null e local = descrição`: `InformarPagamentoManualUsecase` com `valorPago 1510`, `pagoEm` 2026-11-10, `pagoDescricao "Depósito na conta"` → `forma_pagamento IS NULL`, `local_pagamento = 'Depósito na conta'`, `multa_valor = 10` (Review Focus 5). Descrição com 150 caracteres → `local_pagamento` com 100.
  - `desfazer pagamento manual desfaz a baixa do aluguel` → `pago_em`, componentes e `financeiro_pagamento_uuid` nulos.
  - `pagamento de outra origem não mexe em aluguel` (cobrança `eventoPedido`).
  - `aluguel já pago à mão: verificar não lança e não sobrescreve`.
- [ ] **Step 3: Run** os dois arquivos — Expected: FAIL.
- [ ] **Step 4: Implement.** `componentesPorValorPago` com a regra da spec (diferença ≤ 0 → desconto; > 0 → multa até `calcularBaixa(...).multaValor`, resto juros; arredondar a 2 casas). `BaixaPorFinanceiro.pago`: lê pagamento + cobrança; se não for `imovelAluguel`, sai; chama `PagamentoAluguelRepository.registrar` com `calcular` montado por `componentesPorValorPago`, forma `'boleto'` se `forma_pagamento` do pagamento ≠ `'manual'` senão `null`, local = nome da conta ativa ou `pago_descricao` (corte em 100), observação `"Pago pelo financeiro"`, `financeiroPagamentoUuid`; engole só `MSG_ALUGUEL_JA_PAGO` (409). `desfeito`: `desfazerDoFinanceiro(companyUuid, pagamentoUuid)` limpa a baixa só se `financeiro_pagamento_uuid` = pagamento. Chamar `pago` no fim de `VerificarPagamentoUsecase.execute` (depois de `atualizarPagamento`, antes do e-mail) e de `InformarPagamentoManualUsecase.execute`; `desfeito` no fim de `DesfazerPagamentoManualUsecase.execute`. A verificação por período passa por `VerificarPagamentoUsecase`, então não muda.
- [ ] **Step 5: Run** os testes novos e `npx jest src/@modules/financeiro src/@modules/imoveis` — Expected: PASS.
- [ ] **Step 6: Commit** `feat: aluguel fica pago quando o financeiro recebe o pagamento`.

### Task 4: Proteções do aluguel com financeiro ativo

**Files:**
- Modify: `backend/src/@modules/imoveis/alugueis/pagamentoAluguel/pagamentoAluguel.usecase.ts` (`registrar`, `desfazer`)
- Modify: `backend/src/@modules/imoveis/alugueis/alterarAluguel/alterarAluguelRepository.ts`, `deletarAluguel/deletarAluguelRepository.ts`
- Modify: `backend/src/@modules/imoveis/alugueis/gerarAlugueis/gerarAlugueisRepository.ts` (`aVencer`) e `gerarAlugueis.usecase.ts` (`recalcularAVencer`)
- Modify: `backend/src/@modules/imoveis/contratos/aplicarReajuste/aplicarReajusteRepository.ts`, `registrarEventoContrato/registrarEventoContratoRepository.ts`
- Test: `backend/src/@modules/imoveis/alugueis/__test__/financeiroAluguel.test.ts` (novo `describe("com financeiro ativo")`)

**Interfaces:**
- Consumes: `FinanceiroAluguelRepository.financeiroAtivo`, `FinanceiroAluguelUsecase.cancelar` (Task 2).
- Produces: `recalcularAVencer` passa a devolver `{ atualizados: number; aVencer: number; comFinanceiro: number }`; `MSG_BAIXA_PELO_FINANCEIRO = "Baixa feita pelo financeiro: desfaça o pagamento no financeiro"`, `MSG_BOLETO_JA_PAGO = "O boleto deste aluguel já foi pago: verifique o pagamento no financeiro"`, `msgAlugueisComFinanceiro(competencias: string[]) => "Cancele o financeiro dos aluguéis de MM/AAAA, ... antes"`.

- [ ] **Step 1: Write the failing tests:**
  - `baixa direta cancela o boleto e registra a baixa`: `PagamentoAluguelUsecase.registrar` com forma `dinheiro` → cancelamento chamado no gateway, pagamento/cobrança excluídos, aluguel pago com `financeiro_pagamento_uuid IS NULL`.
  - `baixa direta com boleto já pago no Asaas`: cancelamento rejeita (stub) → erro `MSG_BOLETO_JA_PAGO` quando o gateway disser que está pago, ou a mensagem do gateway nos outros casos; aluguel continua em aberto (Review Focus 1).
  - `desfazer pelo aluguel uma baixa do financeiro -> 409 MSG_BAIXA_PELO_FINANCEIRO`.
  - `alterar valor ou vencimento -> 409 MSG_CANCELE_FINANCEIRO`; alterar só `observacoes` funciona.
  - `excluir -> 409 MSG_CANCELE_FINANCEIRO`.
  - `recalcular a vencer pula o aluguel com financeiro`: retorna `comFinanceiro: 1` e o vencimento dele não muda.
  - `reajuste e aditivo não mudam o valor do aluguel com financeiro`.
  - `rescisão com aluguel futuro com financeiro -> 409 com a competência na mensagem; nada excluído` (Review Focus 3).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** `registrar`: antes de gravar, se houver financeiro ativo, `FinanceiroAluguelUsecase.cancelar`; se o cancelamento lançar e o status do pagamento no gateway for pago (resposta de erro do Asaas ou `STATUS_PAGOS`), lança `MSG_BOLETO_JA_PAGO`. `desfazer`: recusa se `financeiro_pagamento_uuid` preenchido. Alterar/excluir: dentro da transação existente, `financeiroAtivo` → 409. SQLs de recálculo/reajuste/aditivo ganham `AND NOT EXISTS (<financeiro ativo>)`; o recálculo conta os pulados. Encerramento/rescisão/novo fim: antes do `UPDATE ... deleted_at`, busca competências afetadas com financeiro ativo e lança `msgAlugueisComFinanceiro`. Ajustar o teste existente de `recalcularAVencer` em `alugueis.test.ts` para o novo campo `comFinanceiro: 0`.
- [ ] **Step 4: Run** `npx jest src/@modules/imoveis` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(imoveis): protege aluguel com financeiro ativo`.

### Task 5: Financeiro na consulta e na tela do aluguel

**Files:**
- Modify: `backend/src/@modules/imoveis/imoveis.query.ts` (`AluguelItem`, `COLUNAS_ALUGUEL`)
- Modify: `frontend/src/@modules/imoveis/aluguel.http.ts`, `frontend/src/pages/imoveis/imoveis.service.ts`
- Modify: `frontend/src/pages/imoveis/aluguelListar.vue` (ações nas duas variantes, tabela e lista do celular), `frontend/src/pages/imoveis/contratoDetalhe.vue` (aluguéis do contrato)
- Test: `backend/src/@modules/imoveis/__test__/alugueis.query.test.ts`

**Interfaces:**
- Consumes: rotas da Task 2.
- Produces: `AluguelItem.financeiro: { cobrancaUuid: string; pagamentoUuid: string; status: string; linkBoleto: string | null; vencimento: string | null } | null` e `AluguelItem.pagoPeloFinanceiro: boolean`; front `AluguelHttp.gerarFinanceiro(uuid): Promise<{ data: { linkBoleto: string | null } }>`, `AluguelHttp.cancelarFinanceiro(uuid)`; `ImoveisService.gerarFinanceiroAluguel(uuid)`, `ImoveisService.cancelarFinanceiroAluguel(uuid)` (padrão dos outros métodos: notifica erro e devolve boolean/valor).

- [ ] **Step 1: Write the failing test** em `alugueis.query.test.ts`: aluguel com cobrança `imovelAluguel` e pagamento com `link_boleto` → `buscarAluguel` traz `financeiro.linkBoleto`; cobrança excluída → `financeiro: null`; aluguel com `financeiro_pagamento_uuid` → `pagoPeloFinanceiro: true`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** a consulta (subselect `LEFT JOIN LATERAL` do pagamento não removido mais recente da cobrança não excluída da origem) e a tela: ações **Gerar financeiro** (aluguel não pago e `financeiro` nulo; confirma antes; ao concluir abre o `linkBoleto` em nova aba), **Ver boleto** (`financeiro.linkBoleto`), **Cancelar financeiro** (confirma); selo "Boleto emitido" quando `financeiro` existe e "Pago pelo financeiro" quando `pagoPeloFinanceiro`; esconder "Desfazer baixa" quando `pagoPeloFinanceiro`; esconder Editar valor/vencimento e Excluir quando `financeiro` existe.
- [ ] **Step 4: Run** o teste, `npx eslint -c ./eslint.config.js` nos arquivos do front e confira a tela no navegador (gerar com conta sandbox, ver boleto, cancelar).
- [ ] **Step 5: Commit** `feat(imoveis): gerar financeiro na tela do aluguel`.

### Task 6: Financeiro no módulo imóveis

**Files:**
- Modify: `backend/src/http/middleware/modulo.middleware.ts`, `backend/src/http/financeiro/financeiro.module.ts`
- Modify: `frontend/src/layouts/menu.ts`
- Modify: `frontend/src/pages/financeiro/cobranca/cobrancaListar.vue` (coluna Origem) e o tipo da cobrança no front
- Test: `backend/src/http/middleware/__test__/modulo.middleware.test.ts` (novo caso no padrão dos existentes); o frontend não tem testes: conferir o menu no navegador

**Interfaces:**
- Produces: `ModuloFinanceiroMiddleware` com `modulos = ["igreja", "imoveis"]`.

- [ ] **Step 1: Write the failing test:** empresa só com `imoveis` passa no `ModuloFinanceiroMiddleware`; empresa só com `admin` recebe o bloqueio.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** Middleware novo; `financeiro.module.ts` troca `ModuloIgrejaMiddleware` por `ModuloFinanceiroMiddleware` só em `ContasBancariasController, CobrancasController, PagamentosController` (cartão continua igreja). Menu: os três itens do financeiro passam de `modulo: "igreja"` para `algumModulo: ["igreja", "imoveis"]`. Cobranças: coluna "Origem" com `{ imovelAluguel: "Aluguel", eventoPedido: "Evento", eventoIngresso: "Ingresso" }` (outro valor: o próprio texto; nulo: "—").
- [ ] **Step 4: Run** o teste e confira no navegador com uma empresa de imóveis (admin vê a seção FINANCEIRO; usuário não admin não vê).
- [ ] **Step 5: Commit** `feat(financeiro): contas bancárias, cobranças e pagamentos no módulo imóveis`.

### Task 7: Verificação final

- [ ] `npx tsc --noEmit --incremental false -p .` no backend e `npx jest src/@modules/imoveis src/@modules/financeiro src/http --runInBand` — tudo passa.
- [ ] Fluxo completo no navegador com conta Asaas sandbox: gerar financeiro → boleto abre → "Verificar pagamento" no financeiro depois de pagar no sandbox → aluguel pago; baixa direta em outro aluguel cancela o boleto.
