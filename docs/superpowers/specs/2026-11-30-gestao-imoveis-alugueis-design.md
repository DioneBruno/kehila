# Gestão de Imóveis — Etapa 2 (aluguel: reajuste, lançamentos mensais, baixa e atraso) — design

Data: 2026-11-30 · Tamanho: projeto (mesma ordem da etapa 1 e das contas)

Continua o módulo [imóveis](../../backend/modulos/imoveis.md) (etapa 1:
[design](2026-11-24-gestao-imoveis-etapa1-design.md); contas:
[design](2026-11-26-gestao-imoveis-contas-design.md)).

## Intenção

O escritório de contabilidade opera os imóveis dos seus clientes. O dinheiro do aluguel é do
proprietário: o escritório não recebe nem repassa. Nesta etapa o escritório quer **um controle
interno** do aluguel: todo mês existe um **lançamento** do aluguel de cada inquilino, para
mostrar **quem tem aluguel em aberto**; quando o inquilino paga, a equipe dá a **baixa manual**,
com multa, juros e desconto de pontualidade calculados pelas regras do contrato. Uma vez por ano
a equipe **aplica o reajuste** informando o percentual do índice.

## Objetivos, não-objetivos, anti-objetivos

- **Objetivo:** gerar o lançamento mensal do aluguel de todos os contratos vigentes de uma vez
  (ou de um contrato só), sem duplicar.
- **Objetivo:** dar baixa manual com valor sugerido (multa + juros por atraso, ou desconto de
  pontualidade) que a equipe pode ajustar.
- **Objetivo:** ver o que está em atraso, por inquilino/imóvel/proprietário, com o valor
  atualizado até hoje; card no painel.
- **Objetivo:** aplicar o reajuste anual digitando o percentual; o sistema calcula o novo valor
  e grava no histórico do contrato.
- **Não-objetivo:** boleto, envio de qualquer coisa ao inquilino, e-mail/SMS, integração
  bancária, importação de extrato CSV/Excel (decisão do usuário: "nesse primeiro momento").
- **Não-objetivo:** buscar o índice (IGP-M, IPCA…) automaticamente no Banco Central (decisão do
  usuário: opção A, a equipe digita; pode evoluir depois sem refazer).
- **Não-objetivo:** cobrar no lançamento os encargos que o inquilino paga (água, condomínio…);
  eles continuam nas contas do imóvel. Repasse ao proprietário e prestação de contas também
  ficam fora.
- **Não-objetivo:** pagamento parcial (uma baixa quita o lançamento).
- **Anti-objetivo:** um aluguel vencido e não pago aparecer como em dia; o mesmo mês gerado duas
  vezes para o mesmo contrato; reajustar o mesmo contrato duas vezes no mesmo ano; um
  escritório ver lançamentos de outro.

## Decisões do usuário

- Primeiro momento é **só controle interno**: gera um lançamento para o inquilino, para mostrar
  que ele tem aluguel em aberto.
- **Baixa manual** apenas.
- Reajuste: **opção A** — a equipe digita o percentual; o sistema calcula e grava.
- Abordagem **1** (abaixo): tabela nova de lançamentos de aluguel.
- **Configuração no contrato** para dizer se a competência (mês de uso do imóvel) vence no
  **mesmo mês** ou no **mês seguinte** ("aluguel vencido"), porque os contratos variam.

## Abordagens consideradas

| | Abordagem | Troca | |
|---|---|---|---|
| **1** | Tabela nova `imovel_alugueis` (um lançamento por contrato e competência) + reajuste como novo tipo de evento do contrato | Cada coisa no seu lugar: contas = o que o proprietário paga, aluguel = o que o inquilino deve; multa/juros/desconto só onde fazem sentido; índice único impede duplicar. Uma tabela e uma tela a mais | **Escolhida** |
| 2 | Reaproveitar `imovel_contas` com um tipo "aluguel" | Agenda e telas prontas; mistura dinheiro que sai com dinheiro que entra, complica a prestação de contas futura e deixa colunas de multa/juros sobrando para IPTU e manutenção | — |
| 3 | Não gravar lançamentos: derivar os meses em aberto do contrato e gravar só pagamentos | Sem botão de gerar; ajustar um mês específico fica difícil e o valor de meses passados depende de reconstruir o histórico de reajustes | — |

## Design

### 1. Modelo de dados (migrations em `migrations/imoveis/`, a partir de `1792000000700`)

**`imovel_alugueis`** (`1792000000700-create-imovel_alugueis`)

```
created_at, updated_at, deleted_at,
uuid PK,
company_uuid      -> auth_companies(uuid) ON DELETE CASCADE, NOT NULL
contrato_uuid     -> imovel_contratos(uuid), NOT NULL
competencia       date NOT NULL               -- sempre dia 1 do mês de referência
vencimento        date NOT NULL
valor             decimal(12,2) NOT NULL CHECK (valor > 0)     -- aluguel do mês
multa_atraso_pct  decimal(5,2) NOT NULL       -- cópia do contrato na geração
juros_mes_pct     decimal(5,2) NOT NULL       -- idem
desconto_pontualidade_pct decimal(5,2) NULL   -- idem
pago_em           date NULL
valor_pago        decimal(12,2) NULL CHECK (valor_pago >= 0)
multa_valor       decimal(12,2) NULL CHECK (multa_valor >= 0)
juros_valor       decimal(12,2) NULL CHECK (juros_valor >= 0)
desconto_valor    decimal(12,2) NULL CHECK (desconto_valor >= 0)
observacoes       text NULL
criado_por_uuid   -> auth_users NULL
CHECK ((pago_em IS NULL) = (valor_pago IS NULL))
CHECK (pago_em IS NOT NULL OR (multa_valor IS NULL AND juros_valor IS NULL AND desconto_valor IS NULL))
```

Índices parciais (`deleted_at IS NULL`): **único** `(contrato_uuid, competencia)` com nome
`UQ_imovel_alugueis_contrato_competencia`; `(company_uuid, vencimento)`; `(company_uuid,
competencia)`.

Inquilino, imóvel e proprietário **não** são copiados: vêm do contrato (inquilino e imóvel são
fixos no contrato) e do imóvel (proprietário atual, mesma regra das contas).

*(Decisão minha: copiar multa/juros/desconto do contrato no lançamento — editar o contrato
depois não muda lançamentos já gerados, igual a uma cobrança já emitida.)*

**Evento de reajuste** (`1792000000800-imovel_contrato_eventos-reajuste`)

- `imovel_contrato_eventos.tipo` passa a aceitar `'reajuste'` (troca do CHECK).
- Nova coluna `percentual decimal(7,4) NULL` (preenchida só em reajuste).
- `CONTRATO_EVENTO_TIPOS` ganha `reajuste`.

**Vencimento da competência no contrato** (`1792000000900-imovel_contratos-vencimento_competencia`)

- Nova coluna em `imovel_contratos`: `vencimento_competencia varchar NOT NULL DEFAULT
  'mesmo_mes' CHECK IN ('mesmo_mes','mes_seguinte')`.
  - `mesmo_mes`: a competência de novembro vence em novembro (aluguel antecipado).
  - `mes_seguinte`: a competência de novembro vence em dezembro (aluguel vencido).
- Contratos existentes recebem `mesmo_mes` *(decisão minha; a equipe ajusta em cada um)*.
- Entra no cadastro e na edição do contrato (`IncluirContrato`/`AlterarContrato`, entidade,
  `contratoForm.vue`, detalhe). Mudar a opção vale só para lançamentos gerados depois; os já
  gerados mantêm o vencimento (podem ser editados se não pagos).
- Constante compartilhada `VENCIMENTOS_COMPETENCIA` em `imoveis.tipos.ts`. Rótulos na tela:
  "No mesmo mês de uso" / "No mês seguinte ao uso (aluguel vencido)".

**Situação do lançamento** não é coluna; é derivada com `hoje` de `ApiDate` (como contas e
painel): `pago` se `pago_em` preenchido; `atrasado` se `vencimento < hoje` e não pago; senão
`a_vencer`.

### 2. Regras

Comuns: `company_uuid` sempre do `req`; todo SQL filtra por ele e por `deleted_at IS NULL`;
UUIDs de rota/corpo passam por `garantirUuid` (inválido → 404). Dinheiro arredondado em 2 casas
(`Math.round(x*100)/100`), como o resto do módulo.

**Gerar lançamentos**

- **Em lote — pelo mês de vencimento:** entrada `mesVencimento` (`YYYY-MM`) — "gerar os
  aluguéis que vencem em dezembro". Para cada contrato `vigente` da empresa, a competência é
  o próprio mês (`mesmo_mes`) ou o mês anterior (`mes_seguinte`); cria o lançamento se o mês
  do `inicio` for ≤ essa competência. `fim` vencido não impede (prazo indeterminado, regra da
  etapa 1). *(Decisão minha: o lote anda pelo vencimento porque é assim que a equipe pensa o
  mês de trabalho; com contratos dos dois tipos, um lote por competência deixaria vencimentos
  em meses diferentes.)*
- **Por contrato — pela competência:** entrada `competencia` (`YYYY-MM`, ou data normalizada
  para o dia 1), para um contrato de **qualquer status**, desde que a competência esteja entre
  o mês do `inicio` e o mês do `encerrado_em` (se houver). Serve para o último mês de um
  contrato encerrado ou para um mês que faltou.
- **Vencimento:** `dia_vencimento` do contrato no mês da competência (`mesmo_mes`) ou no mês
  seguinte a ela (`mes_seguinte`); em mês sem esse dia, o último dia do mês (mesma regra das
  parcelas das contas).
- **Valor:** `valor_aluguel` vigente do contrato no momento da geração, cheio (sem
  proporcional no primeiro/último mês — a equipe edita se precisar).
- **Sem duplicar:** `INSERT ... ON CONFLICT DO NOTHING` no índice único; a resposta diz quantos
  foram criados e quantos já existiam. Gerar de novo é seguro.
- Limite: **vencimento** no máximo no **mês seguinte** a `hoje` (no lote, `mesVencimento`; por
  contrato, o vencimento calculado) — evita gerar o ano inteiro com o valor antigo antes do
  reajuste. Sem limite para trás.

**Baixa (pagamento)**

- Entrada: `pagoEm` (obrigatório, não futuro), `multaValor`, `jurosValor`, `descontoValor`
  (opcionais; quando ausentes, o servidor usa os sugeridos) e `observacoes`.
- **Cálculo sugerido** (função pura, a mesma usada para "valor atualizado até hoje"):
  - `diasAtraso = pagoEm − vencimento` (em dias corridos).
  - `diasAtraso > 0`: `multa = valor × multa_atraso_pct / 100`;
    `juros = valor × juros_mes_pct / 100 / 30 × diasAtraso` (juros simples pro rata dia);
    `desconto = 0`.
  - `diasAtraso ≤ 0`: `multa = juros = 0`; `desconto = valor × desconto_pontualidade_pct / 100`
    (0 se nulo).
- `valor_pago = valor + multa + juros − desconto`, calculado no servidor (não é enviado).
  Precisa ser ≥ 0. Assim o relatório futuro separa aluguel, multa, juros e desconto.
- **Desfazer baixa:** limpa `pago_em`, `valor_pago` e os três valores. Qualquer usuário interno.
- Vencimento em fim de semana/feriado não muda nada *(decisão minha; anotar em pendências)*.

**Edição e exclusão**

- PATCH: `valor` e `vencimento` só enquanto não pago; `observacoes` sempre. Contrato e
  competência não mudam.
- Exclusão: soft delete, só admin (`exigirAdmin`), só de lançamento não pago (pago → 409
  "desfaça a baixa antes"). Excluir libera a competência para gerar de novo (o índice é
  parcial).

**Reajuste**

- Rota própria (abaixo), mas grava pelo `registrarEventoContrato` existente, com o novo tipo
  `reajuste`: lock `FOR UPDATE` no contrato, linha no histórico com `valor_anterior`,
  `valor_novo` e `percentual`, e `valor_aluguel` do contrato atualizado na mesma transação.
- Entrada: `percentual` (de **−20 a 100**, até 4 casas; negativo permitido para IGP-M
  negativo — a equipe decide), `data` (data de efeito, obrigatória) e `descricao` (opcional;
  padrão `"Reajuste anual <ÍNDICE> <percentual>%"`, ou `"Reajuste <percentual>%"` com índice
  `nenhum`).
- **`data` não pode passar do último dia do mês corrente** *(decisão minha)*: como o reajuste
  grava o `valor_aluguel` do contrato na hora, um efeito em mês futuro faria o mês atual sair
  com o valor novo. Reajuste é aplicado no mês do efeito ou depois (atrasado).
- O reajuste também grava `mes_reajuste` = mês da `data` *(decisão minha)*: reajuste aplicado
  com atraso passa a ser o novo aniversário, e o painel continua avisando no ano seguinte.
- `valor_novo = round(valor_aluguel × (1 + percentual/100), 2)`, precisa ser > 0.
- Só contrato `vigente`.
- **Uma vez por ano:** recusa (409) se o mês da `data` for menor que o mês do último reajuste
  + 12 — ou, sem reajuste anterior, o mês do `inicio` + 12. (Lei 10.192: periodicidade mínima
  anual.) Mensagem diz a partir de quando pode. **Só eventos `tipo = 'reajuste'` contam**
  *(decisão minha)*: aditivo com novo valor é acordo entre as partes e não zera a contagem.
- **Lançamentos já gerados:** nos lançamentos **não pagos** do contrato com `competencia` ≥ mês
  da `data`, o **mesmo percentual é aplicado ao `valor` de cada lançamento**
  (`round(valor × (1 + p/100), 2)`) na mesma transação — preserva um valor proporcional
  editado à mão *(decisão minha)*. A resposta informa quantos foram atualizados. Pagos nunca
  mudam.
- Gerar depois do reajuste um mês **anterior** ao efeito que tinha ficado sem lançamento usa o
  valor atual (já reajustado); a equipe corrige editando. Anotar em pendências.
- O índice do contrato não é validado contra o percentual (o sistema não conhece os índices);
  contrato com `indice_reajuste = 'nenhum'` também pode ser reajustado (acordo entre as
  partes).

**Painel**

- "Reajustes do mês" (etapa 1) passa a esconder contratos que já têm reajuste com `data` no
  mês corrente ou nos 11 anteriores; cada item ganha ação **Aplicar reajuste**.
- Novo card **"Aluguéis em atraso (N) R$ X"** (soma de `valor`, empresa toda) que abre a tela
  de aluguéis filtrada em `atrasado`.
- Novo aviso **"Aluguéis que vencem em <mês> não gerados (N)"**: contratos vigentes sem o
  lançamento que venceria no mês corrente (competência corrente em `mesmo_mes`, anterior em
  `mes_seguinte`, e com `inicio` até essa competência), com botão que gera o lote desse mês de
  vencimento.

**Bloqueios novos**

- Nenhum em pessoas/imóveis: contratos já não são excluídos e já travam pessoa/imóvel.
- Encerrar/rescindir contrato **não** apaga nem altera lançamentos (os em aberto continuam
  devidos).

### 3. API (`http/imoveis/alugueis.controller.ts`, `@modules/imoveis/alugueis/`)

Mesmos middlewares das rotas `/imoveis/*` (JWT + interno + `exigirModulo("imoveis")`).
Padrão `success/data/meta`, paginação `pagina`/`porPagina` (máx. 100), update parcial com mapa
de colunas.

| Rota | Uso |
|---|---|
| `GET /imoveis/alugueis` | lista com filtros `situacao` (`a_vencer`/`atrasado`/`pago`), `competencia` (`YYYY-MM`), `contratoUuid`, `inquilinoUuid`, `imovelUuid`, `proprietarioUuid`, `vencimentoDe`/`vencimentoAte`, `busca` (nome do inquilino, identificação do imóvel, nº do contrato); ordem por vencimento; cada linha traz inquilino, imóvel, proprietário, situação, `diasAtraso` e `valorAtualizado` (cálculo de hoje; nas pagas, `valor_pago`); `meta` traz `totalValor`, `totalPago`, `totalAtualizadoEmAberto` do filtro inteiro |
| `POST /imoveis/alugueis/gerar` | `{ mesVencimento }` → `{ criados, existentes }` (em lote) |
| `POST /imoveis/contratos/:uuid/alugueis` | `{ competencia }` → `{ uuid, criado: boolean }` (um contrato) |
| `GET /imoveis/alugueis/:uuid` | detalhe |
| `PATCH /imoveis/alugueis/:uuid` | `valor`, `vencimento`, `observacoes` |
| `DELETE /imoveis/alugueis/:uuid` | exclusão (admin, só não pago) |
| `GET /imoveis/alugueis/:uuid/calculo?pagoEm=YYYY-MM-DD` | valores sugeridos para a baixa (multa, juros, desconto, valor a pagar) |
| `POST/DELETE /imoveis/alugueis/:uuid/pagamento` | registra / desfaz baixa |
| `GET /imoveis/alugueis/atrasados` | agrupado por inquilino: nome, contratos/imóveis, quantidade de lançamentos atrasados, soma de `valor` e de `valorAtualizado`, vencimento mais antigo; filtros `proprietarioUuid`, `imovelUuid` |
| `POST /imoveis/contratos/:uuid/reajuste` | `{ percentual, data, descricao? }` → `{ eventoUuid, valorAnterior, valorNovo, lancamentosAtualizados }` |

`GET /imoveis/painel` ganha `alugueisAtrasados: { quantidade, total }` e
`lancamentosPendentes: { competencia, quantidade }`; `reajustesMes` passa a excluir os já
reajustados.

### 4. Telas (frontend, `pages/imoveis/`)

Menu IMÓVEIS: Painel · Agenda · Proprietários · Imóveis · Contratos · **Aluguéis** · Contas ·
Inquilinos.

```
Aluguéis              [Competência ▾ nov/2026] [Situação ▾] [Inquilino ▾] [Imóvel ▾]
                                                        [Gerar lançamentos do mês]
┌────────────────────────────────────────────────────────────────────────────────┐
│ Em aberto R$ 4.300,00 · Atualizado R$ 4.412,35 · Pago R$ 12.900,00             │
├────────────────────────────────────────────────────────────────────────────────┤
│ Venc.     Comp.    Inquilino     Imóvel       Valor     Atualizado  Situação   │
│ 05/11/26  11/2026  Maria S.      Ap 302     1.500,00   1.562,50   Atrasado 25d │ [Baixa]
│ 10/11/26  11/2026  Loja ABC Ltda Loja 2     2.800,00   2.800,00   A vencer     │ [Baixa]
│ 05/10/26  10/2026  Maria S.      Ap 302     1.500,00   1.500,00   Pago 05/10   │
└────────────────────────────────────────────────────────────────────────────────┘
Aba: [Lançamentos] [Em atraso por inquilino]
```

```
Baixa do aluguel — Maria S. · Ap 302 · 11/2026
  Pago em      [30/11/2026]
  Aluguel        1.500,00
  Multa (2%)       30,00   [editável]
  Juros (25d)      12,50   [editável]
  Desconto          0,00   [editável]
  ─────────────────────
  Valor pago     1.542,50
  Observações  [            ]          [Cancelar] [Confirmar baixa]
```

- **Aluguéis:** abas "Lançamentos" (lista com filtros e totais) e "Em atraso por inquilino"
  (rota `atrasados`). "Gerar lançamentos do mês" abre diálogo com o **mês de vencimento**
  (padrão: mês corrente) e mostra o resultado (criados / já existiam). Ações por linha: **Baixa**, editar,
  desfazer baixa, excluir (admin).
- **Diálogo de baixa:** ao mudar a data, consulta `.../calculo` e preenche multa, juros e
  desconto; o usuário pode editar; o total é recalculado na tela e no servidor.
- **Contrato (detalhe):** seção "Aluguéis" com os últimos lançamentos do contrato, "Gerar mês"
  e "Ver todos"; botão **Reajustar** ao lado de Renovar/Aditivo, abrindo diálogo com índice
  do contrato (só informativo), percentual, data de efeito, prévia do valor novo e aviso de
  quantos lançamentos não pagos serão atualizados. Histórico mostra o reajuste com o
  percentual.
- **Painel:** card "Aluguéis em atraso", aviso de lançamentos não gerados com botão de gerar, e
  ação "Aplicar reajuste" nos reajustes do mês.

Seguem a receita de CRUD do frontend (`aluguel.http.ts`, boot, `imoveis.service.ts`,
`aluguel*.vue`), como as contas.

### 5. Testes

- Backend, integração por use case (padrão do projeto, `companyUuid` próprio, limpeza no
  `afterAll`): isolamento por empresa; gerar em lote (só vigentes, contrato com `inicio` no
  fim do mês da competência, contrato com `fim` vencido entra) e gerar duas vezes não duplica;
  dia 31 em fevereiro; vencimento além do mês seguinte → 400; contratos `mesmo_mes` e
  `mes_seguinte` no mesmo lote (competência e vencimento certos; dezembro → janeiro do ano
  seguinte); contrato `mes_seguinte` que começa no próprio mês de vencimento não entra;
  alterar `vencimentoCompetencia` não muda lançamentos já gerados; por contrato encerrado dentro e
  fora do período; cálculo de baixa (pago no vencimento com desconto, 1 dia de atraso, 30
  dias, sem desconto no contrato) como teste de unidade da função pura; baixa com valores
  editados; desfazer; editar pago → 409; excluir pago → 409; excluir e gerar de novo;
  reajuste (valor arredondado, percentual negativo, < 12 meses → 409, lançamentos não pagos
  atualizados e pagos intactos, contrato não vigente → 400); situação derivada na fronteira
  de `hoje`; painel com os novos contadores.
- Teste HTTP de `alugueis.controller.ts` no padrão de `contas.controller.test.ts`.
- Testes usam o banco `kehila` em `kehila-database:5437`; nunca containers `flow-*`.
- Frontend: verificação manual no navegador (gerar, baixa com atraso, reajuste, painel).

### 6. Documentação

Atualizar `docs/backend/modulos/imoveis.md` e `docs/frontend/modulos/imoveis.md`
(lançamentos, baixa, reajuste, painel); rotas novas em `docs/frontend/arquitetura.md`;
lacunas em `docs/pendencias.md`; marcar no README os itens 3 e 5 da lista como feitos e o 4
como parcial (sem boleto).

## Decisões minhas (pode corrigir)

- Nome da tabela `imovel_alugueis` e da tela "Aluguéis".
- Multa/juros/desconto copiados do contrato no lançamento.
- Juros simples pro rata dia (mês de 30 dias); multa sobre o valor do aluguel; desconto só
  se pago até o vencimento.
- `valor_pago` calculado no servidor a partir dos componentes (não é digitado livre).
- Sem pagamento parcial; sem proporcional no primeiro/último mês (editável).
- Vencimento no máximo um mês à frente; lote gerado pelo mês de vencimento; contratos antigos
  com `mesmo_mes`.
- Reajuste: percentual de −20% a 100%; efeito até o fim do mês corrente; grava o novo
  `mes_reajuste`; bloqueio de 12 meses contando só reajustes; aplica o percentual aos
  lançamentos não pagos a partir do mês de efeito.
- Exclusão de lançamento só por admin e só não pago; baixa e desfazer por qualquer interno.
- Fim de semana/feriado não altera vencimento nem atraso.

## Deixado para o builder

- Estrutura de pastas e nomes dos use cases dentro de `@modules/imoveis/alugueis/` (seguir
  `contas/`).
- Se o reajuste estende `RegistrarEventoContratoUsecase` ou ganha um use case próprio que
  reutiliza o repositório — desde que tudo aconteça numa transação com o lock do contrato.
- Ordem das PRs (sugestão: migrations + entidade/cálculo → gerar/listar → baixa → reajuste →
  painel → telas).
