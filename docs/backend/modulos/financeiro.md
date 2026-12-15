# Módulo Financeiro (backend)

> Contas bancárias (credenciais do gateway **Asaas**), cobranças e suas parcelas
> (pagamentos), boleto, cartão de crédito tokenizado, baixa manual, verificação automática de
> pagamento e aviso de vencimento por e-mail.

- Código: `backend/src/@modules/financeiro/`
- HTTP: `backend/src/http/financeiro/` — `ContasBancariasController` (`/contas-bancarias`),
  `CobrancasController` (`/cobrancas`), `PagamentosController` (`/pagamentos`),
  `CartaoCreditoController` (`/cartao-credito`), `BoletosController` (`/boletos`) e `PagamentoService` (cron)
- Migrations: `backend/src/@infra/database/migrations/financeiro/`
- Frontend: [frontend › financeiro](../../frontend/modulos/financeiro.md)

## Acesso

- `/cartao-credito`: só `JwtAuthMiddleware` (o próprio usuário, ex.: comprador no portal de eventos).
- `GET /boletos/:pagamentoUuid/:chave`: **pública** (o pagador abre o boleto do Sicoob pelo link); a chave é aleatória e muda a cada boleto.
- Demais rotas: `JwtAuthMiddleware` + `AdminMiddleware`.

## Modelo de dados

```
financeiro_contas_bancarias  (nome, banco_numero, agência/conta/dígito, chave_api, status, ambiente HOMOLOG|PROD)
financeiro_cobrancas         (user_uuid, origem_tipo, origem_uuid, pagador_*, valor, banco_ref = installment Asaas, pagamentos_quantidade, status)
  1 ── n financeiro_pagamentos  (cobanca_uuid ← sic, forma_pagamento, vencimento, valor, valor_com_desc_gateway,
                                 valor_pago, pago_em, status, banco_ref = payment id Asaas, link_boleto, pix,
                                 pago_manual_*)
  1 ── n financeiro_pagamento_notificacoes (tipo 'email', data_envio)
financeiro_cartao_credito    (user_uuid, conta_bancaria_uuid, numero (últimos dígitos), bandeira, token, status, atual)
```

- Coluna com typo: **`cobanca_uuid`** (não `cobranca_uuid`). Use exatamente assim.
- **Origem** (`origem_tipo` + `origem_uuid`) liga a cobrança a quem a gerou — hoje o único
  produtor é o portal de eventos (pedido).
- Status de pagamento convivem em dois vocabulários: interno (`pendente`, `pago`) e Asaas
  (`PENDING`, `CONFIRMED`, `RECEIVED`…). Ao filtrar, considere ambos.

## Gateway Asaas

Todas as chamadas seguem o mesmo padrão (duplicado em cada `*Gateway.asaas.ts`):

1. `buscarToken`: pega **a primeira** conta `status = 'ativo'` da empresa → `chave_api` e
   `ambiente` (`PROD` → `api.asaas.com`, senão `api-sandbox.asaas.com`).
2. `buscarCliente`: `GET /v3/customers?cpfCnpj=` ou cria (`POST /v3/customers`).
3. Chamada da operação com header `access_token`.

HTTP via `connectionHub.http` (instância axios). Erros do Asaas são logados em
`error.response.data`.

As consultas de conta do Asaas ignoram contas do banco `756`, para a credencial do Sicoob nunca ser enviada a ele.

## Gateway Sicoob (756)

Gera, remove e verifica boletos (API Cobrança Bancária V3). Se a empresa tem conta
ativa com `banco_numero = 756`, o boleto sai por ela; senão, pelo Asaas.

Cadastro da conta: `conta` + `digito` são a conta corrente e `chave_api` é um JSON:

```json
{ "clientId": "...", "numeroCliente": 123, "accessToken": "..." }
```

Esse é o formato de `HOMOLOG` (token fixo do sandbox). Em `PROD`, troque `accessToken` por `certificado` e
`chavePrivada` (A1 em PEM, com as quebras de linha como `\n`); o token é obtido a cada operação, com mTLS.
Com **Gerar Pix no boleto** marcado na conta (`financeiro_contas_bancarias.gerar_pix`, aparece só para o banco 756) o boleto sai **híbrido** (QR Code Pix no PDF e o copia e cola em `financeiro_pagamentos.pix`). Exige
liberação da cooperativa; se o Sicoob recusar o QR Code, o boleto sai sem Pix e o motivo vai para o log. Pago por Pix,
o boleto fica `Liquidado` e é verificado como qualquer outro.
O IP de saída do servidor precisa estar cadastrado no aplicativo, no Portal Developers.

- O **endereço do pagador é obrigatório**: vem de `imovel_pessoas`, `auth_pessoas` ou `auth_users` da empresa, pelo
  documento. Sem endereço completo, dá 400 e nada é baixado nem emitido.
- Gerar de novo limpa o `pix` da parcela (também no Asaas): o Pix do boleto anterior deixa de valer.
- `banco_ref` = nosso número. `link_boleto` aponta para `SYSTEM_URL_API/boletos/...`, que busca o PDF (2ª via) no Sicoob.
- O boleto aceita pagamento até 60 dias após o vencimento, sem protesto nem negativação automáticos.
- **Remover e verificar** seguem quem emitiu o boleto, pela `banco_ref`: só números = Sicoob, `pay_...` = Asaas.
- **Verificar pagamento**: a consulta do boleto só informa `Liquidado`. Valor e data vêm do arquivo de movimentações
  (solicitar → aguardar até ~30 s → baixar ZIP), casado pelo `seuNumero` (18 primeiros caracteres do uuid do pagamento).
  Sem esses dados, dá 400 e nada é gravado. O cron de 2h pede as liquidações de ontem e hoje.
- O ZIP do sandbox vem corrompido: lá, a leitura das movimentações sempre falha.
- **Ainda só no Asaas**: gerar cobrança (portal de eventos) e editar pagamento.
- Código comum em `financeiro/shared/sicoobClient.ts`.

## Casos de uso

| Use case | Disparo | Resumo |
|---|---|---|
| `contaBancaria/*` (criar, listar, detalhar, editar, deletar) | `/contas-bancarias` | CRUD com paginação/busca por nome. `chave_api` **não** é devolvida no detalhe/lista |
| `GerarCobrancaUsecase` | chamado por `portalEventos/pedidos/gerarCobranca` | Cria cobrança + pagamentos no Asaas e no banco |
| `ListarCobrancaUsecase` | `GET /cobrancas` | Paginado; agrega as parcelas de cada cobrança |
| `EditarPagadorUsecase` | `PUT /cobrancas/:uuid/pagador` | Altera nome, documento, e-mail e telefone do pagador no banco; não muda boletos emitidos nem o cliente no Asaas |
| `EditarValorCobrancaUsecase` | `PUT /cobrancas/:uuid/valor` | Altera só `financeiro_cobrancas.valor`; não muda parcelas nem boletos, então o total pode deixar de bater com a soma das parcelas. Editar uma parcela depois soma a diferença sobre esse total |
| `EditarPagamentoUsecase` | `PUT /pagamentos/:uuid` | Altera `valor` e `vencimento` (≥ hoje) de parcela em aberto e ajusta o total da cobrança. Boleto emitido é alterado antes no gateway (`EditarPagamentoGateway`; hoje só Asaas, escolhido em `EditarPagamentoRepository.buscarGateway`) |
| `RemoverPagamentoUsecase` | `DELETE /pagamentos/:uuid` | Soft delete de parcela não paga (bloqueia `pago`, `CONFIRMED`, `RECEIVED`, `RECEIVED_IN_CASH`) e desconta o valor dela do total da cobrança. Boleto emitido é consultado e cancelado antes no gateway (`RemoverPagamentoGateway`); se já foi pago lá ou o cancelamento falhar, nada muda |
| `DesfazerPagamentoManualUsecase` | `POST /pagamentos/:uuid/desfazerPagamentoManual` | Só parcela com `forma_pagamento = manual` e `status = pago`. Volta para `pendente` (ou `vencido`, se o vencimento passou), zera `valor_pago` e limpa `pago_em` e `pago_manual_*`. Como o pagamento manual sobrescreve a forma, ela volta a ser a das outras parcelas da cobrança, ou `boleto` se não houver outra. Não consulta o gateway |
| `ListaPagamentoUsecase` | `GET /pagamentos` | Paginado; busca pelo nome do pagador |
| `GerarBoletoPagamentoUsecase` | `POST /pagamentos/:uuid/gerarBoleto` | (Re)gera boleto de parcela em aberto com novo `vencimento` (≥ hoje). Se já houver boleto, consulta e cancela o atual antes (`DELETE /v3/payments/:id`); se ele já foi pago ou o cancelamento falhar, nada é gerado. Se a geração falhar após o cancelamento, a parcela fica sem boleto e pode ser gerada de novo. Gateway escolhido em `GerarBoletoPagamentoRepository.buscarGateway` |
| `AbrirBoletoUsecase` | `GET /boletos/:pagamentoUuid/:chave` | Devolve o PDF do boleto do Sicoob; link de boleto substituído dá 404 |
| `InformarPagamentoManualUsecase` | `POST /pagamentos/:uuid/informarPagamentoManual` | Baixa manual: exige descrição; `valorPago ≥ valor`; grava `forma_pagamento = 'manual'` e `pago_manual_*` |
| `VerificarPagamentoUsecase` | `POST /pagamentos/:uuid/verificarPagamento` | Consulta `GET /v3/lean/payments/:id`; se `RECEIVED`, marca `pago` e envia e-mail de confirmação |
| `VerificarPagamentoPeriodoUsecase` | cron (2h) | Lista no Asaas os `RECEIVED` de ontem→hoje (paginado de 100) e verifica cada um |
| `FinanceiroQuery.verificarPagamentoPeriodo` | `POST /pagamentos/verificarPagamentoPeriodo` | Verifica, um a um, todos os pagamentos com vencimento no intervalo |
| `NotificarVencimentoPagamentoUsecase` | cron (2h da manhã) e `POST /pagamentos/notificarVencimento` | E-mail de aviso; pula quem já foi notificado (salvo `forcarEnvio`) |
| `IncluirCartaoCreditoUsecase` | `POST /cartao-credito` | Tokeniza no Asaas (`/v3/creditCard/tokenizeCreditCard`) e salva token + bandeira |
| `FinanceiroQuery.removerCartaoCredito` | `DELETE /cartao-credito/:uuid` | Soft delete do cartão do próprio usuário |

### Gerar cobrança (detalhe)

- **Boleto**: `POST /v3/payments` parcelado (`installmentCount`, `totalValue`) com
  vencimento **sempre amanhã** (o `vencimento` do input é ignorado). Depois busca as parcelas
  (`/v3/installments/:id/payments`) e grava uma linha em `financeiro_pagamentos` por parcela.
- **Cartão**: cobra **só a primeira parcela** agora, com acréscimo de
  `valorParcela × 1,0299 + 0,49` (repasse da taxa). Precisa voltar `CONFIRMED`, senão 400. As
  demais parcelas são gravadas como `pendente` com vencimento mensal (`addMonth`) e a última
  absorve o arredondamento. O cartão usado vira `atual = true`.
- Nada disso é transacional: se o `INSERT` falhar depois da cobrança no Asaas, a cobrança
  fica órfã no gateway.

### Cron (`http/financeiro/pagamento.service.ts`)

| Expressão | Ação |
|---|---|
| `EVERY_2_HOURS` | `verificarPagamentosCompanies()` — só roda se `VERIFICAR_PAGAMENTOS_COMPANIES=true` |
| `EVERY_DAY_AT_2AM` | aviso de vencimento para pagamentos que vencem em **5 dias** |
| 10s, 1min, 10min, 30min, 1h | métodos vazios (ganchos) |

O cron roda em **todas** as instâncias do backend; com mais de uma réplica, e-mails podem ser
enviados em dobro.

## Variáveis de ambiente

`VERIFICAR_PAGAMENTOS_COMPANIES`. As credenciais do Asaas ficam no banco
(`financeiro_contas_bancarias.chave_api`), por empresa.

## Atenção

- `chave_api` é gravada em texto puro.
- O número completo e o CVV do cartão passam pelo backend antes da tokenização (escopo PCI);
  só o retorno do Asaas é persistido.
- `IncluirCartaoCreditoRepository.buscarContaBancaria` não filtra `deleted_at` nem `status`.
- `VerificarPagamentoPeriodoRepository.verificarPagamento` busca `banco_ref` sem filtrar
  empresa (o use case seguinte filtra, então o efeito é só "não encontrado").
- `GerarBoletoPagamentoUsecase` responde 450 quando o pagamento não existe (código HTTP fora do padrão).
- Duas migrations com o mesmo timestamp `1781222400001`.
- A migration de `financeiro_pagamentos` quebra em banco novo ("multiple primary keys") —
  ver [arquitetura › banco](../arquitetura.md#banco-de-dados-e-migrations).
