# Gerar financeiro do aluguel — design

## Intenção

Cobrar o aluguel pelo financeiro que já existe (cobranças, pagamentos, boleto Asaas) em vez de só registrar a baixa à mão.
No aluguel, "Gerar financeiro" cria uma cobrança ligada a ele (`financeiro_cobrancas.origem_tipo = 'imovelAluguel'`,
`origem_uuid = imovel_alugueis.uuid`) e emite o boleto. Quando o pagamento é recebido no financeiro, o aluguel fica pago
sozinho. O módulo imóveis passa a ver o cadastro de contas bancárias (onde fica a chave do Asaas).

## Objetivos

- Botão **Gerar financeiro** no aluguel em aberto: cria cobrança + 1 pagamento e já emite o boleto com o vencimento e o valor do aluguel.
- Boleto leva as regras do aluguel: desconto de pontualidade (percentual ou valor fixo) até o vencimento, multa e juros ao mês depois.
- Pagamento recebido no financeiro (verificação no gateway, verificação por período, pagamento manual) dá a baixa no aluguel; desfazer o pagamento manual desfaz a baixa.
- Aluguel mostra a situação do financeiro (boleto emitido, link do boleto, pago pelo financeiro).
- Contas bancárias, Cobranças e Pagamentos aparecem no menu do módulo imóveis.

## Fora do escopo

- Geração em lote (vários aluguéis de uma vez). Fica para depois.
- Pix ou cartão para aluguel; só boleto.
- Mudar o fluxo de cobrança dos eventos (`GerarCobrancaUsecase` continua como está).
- Webhook do Asaas (hoje não existe; a baixa automática acontece quando o financeiro verifica o pagamento).

## Anti-objetivos

- Aluguel pago duas vezes, ou boleto ativo para um aluguel que já foi pago/excluído/alterado sem o boleto acompanhar.
- Aluguel marcado como pago sem `valor_pago`/`pago_em` (quebraria totais, painel e "atrasados").
- Quebrar a cobrança dos eventos.

## Restrições do que já existe

- O financeiro só tem uma conta bancária ativa por empresa (`financeiro_contas_bancarias.status = 'ativo'`), de onde vem a chave do Asaas. Sem ela, não dá para gerar.
- O Asaas exige CPF/CNPJ válido do pagador; o pagador é o inquilino do contrato (`imovel_pessoas`: nome, documento, email, telefone).
- As rotas do financeiro hoje exigem `AdminMiddleware` + `ModuloIgrejaMiddleware`; o menu do financeiro é só do módulo igreja.
- O financeiro não avisa a origem quando um pagamento muda; os eventos só leem a cobrança por consulta.
- A baixa do aluguel (`PagamentoAluguelUsecase.registrar/desfazer`) grava `pago_em`, `valor_pago`, multa, juros, desconto, forma e local de pagamento.

## Abordagens consideradas

**Como o aluguel fica sabendo do pagamento**

- **A. Aviso direto (escolhida).** Nos pontos em que o financeiro marca um pagamento como pago ou desfaz, ele chama a baixa do aluguel quando a origem é `imovelAluguel`. O aluguel fica com a baixa de verdade; relatórios continuam certos.
- B. Só leitura, como nos eventos. Não mexe no financeiro, mas o aluguel nunca recebe baixa; totais, painel e atrasados ficariam errados.

**Como gerar cobrança e boleto**

- **A. Cobrança própria do aluguel (escolhida).** Grava cobrança + 1 pagamento com valor/vencimento do aluguel e emite o boleto pelo fluxo de "Gerar boleto" que já existe, passando desconto, multa e juros ao Asaas.
- B. Reusar `GerarCobrancaUsecase`: vencimento fixo em "amanhã" e exige `auth_users` como pagador; adaptar mexeria no fluxo dos eventos.

## Como funciona

### Gerar financeiro (backend, módulo imóveis)

Novo caso de uso em `@modules/imoveis/alugueis/gerarFinanceiroAluguel/`:

1. Trava o aluguel. Exige: não pago, não excluído, sem cobrança ativa (`origem_tipo = 'imovelAluguel'`, `origem_uuid = aluguel`, `deleted_at IS NULL`, com algum pagamento não removido), vencimento hoje ou depois (o gerar boleto atual recusa vencimento passado).
2. Pagador = inquilino do contrato.
3. Insere `financeiro_cobrancas` (status `pendente`, `valor` = valor do aluguel, `user_uuid` = usuário logado, `pagamentos_quantidade = 1`) e 1 `financeiro_pagamentos` (`forma_pagamento = 'boleto'`, vencimento e valor do aluguel).
4. Emite o boleto com `GerarBoletoPagamentoUsecase`. Se o gateway falhar, desfaz a cobrança e o pagamento (nada fica pela metade) e devolve a mensagem do gateway.

Rota: `POST imoveis/alugueis/:uuid/financeiro`. E `DELETE imoveis/alugueis/:uuid/financeiro` para **cancelar o financeiro**: usa `RemoverPagamentoUsecase` (cancela o boleto no Asaas e remove o pagamento) e remove a cobrança.

### Regras do aluguel no boleto

`GerarBoletoPagamentoGatewayAsaas` passa a aceitar encargos opcionais no pagamento e enviá-los ao Asaas:
`discount` (`type` FIXED/PERCENTAGE conforme o tipo do desconto de pontualidade, `dueDateLimitDays: 0`), `fine` (percentual da multa) e `interest` (juros ao mês). O repositório de gerar boleto, ao ler o pagamento, lê também a cobrança; se a origem for `imovelAluguel`, carrega as regras do aluguel. Para as outras origens nada muda. Regerar o boleto pelo financeiro (novo vencimento) também leva as regras.

### Baixa automática (financeiro → aluguel)

Novo ponto único `@modules/imoveis/alugueis/baixaPorFinanceiro/` com duas operações, chamadas pelo financeiro depois de gravar o pagamento:

- `pago(companyUuid, pagamentoUuid)`: se a cobrança do pagamento é `imovelAluguel` e o aluguel não está pago, registra a baixa com `pago_em` e `valor_pago` do pagamento. Componentes: diferença negativa vira desconto; positiva vira multa até o valor sugerido por `calcularBaixa` e o resto vira juros. Forma `boleto` (ou `null` se foi pagamento manual no financeiro), local = nome da conta bancária ativa (ou o texto informado no pagamento manual, cortado a 100 caracteres), observação "Pago pelo financeiro".
- `desfeito(companyUuid, pagamentoUuid)`: se a baixa do aluguel veio do financeiro, desfaz.

Chamadas a partir de: `VerificarPagamentoUsecase`, `VerificarPagamentoPeriodo` (pelo mesmo caminho de `verificarPagamento`), `InformarPagamentoManualUsecase` e `DesfazerPagamentoManualUsecase`. Para saber que a baixa veio do financeiro, o aluguel guarda `financeiro_pagamento_uuid` (coluna nova, nula).

### Proteções no aluguel com financeiro ativo

- Editar valor ou vencimento e excluir o aluguel: recusado com "Cancele o financeiro do aluguel antes".
- "Recalcular a vencer" e reajuste pulam aluguéis com financeiro ativo e dizem quantos pularam.
- Baixa direta no aluguel (decidido): registra a baixa no aluguel e cancela o boleto no Asaas, removendo o pagamento e a
  cobrança do financeiro (mesmo caminho de "Cancelar financeiro"). Cancela o boleto **antes** de gravar a baixa; se o Asaas
  recusar o cancelamento, a baixa não acontece e a mensagem do gateway aparece. Se o boleto já tiver sido pago no Asaas
  (cancelamento recusado por estar pago), a mensagem pede para verificar o pagamento no financeiro.

### Consulta e tela do aluguel

- `listarAlugueis`/`buscarAluguel` devolvem `financeiro: { cobrancaUuid, pagamentoUuid, status, linkBoleto, vencimento } | null`.
- Lista de aluguéis e aluguéis do contrato: ações **Gerar financeiro** (aluguel em aberto, sem financeiro), **Ver boleto** (abre `link_boleto`), **Cancelar financeiro** (com confirmação). Um selo "Boleto emitido" na linha.
- Pago pelo financeiro: a linha mostra "Pago pelo financeiro"; desfazer a baixa pelo aluguel fica bloqueado (desfaz-se no financeiro).

### Financeiro no módulo imóveis

- Backend: `ContasBancariasController`, `CobrancasController` e `PagamentosController` passam a aceitar empresa com módulo igreja **ou** imóveis (middleware no padrão do `ModuloBiMiddleware`). Continuam só para admin.
- Frontend: seção "FINANCEIRO" para imóveis no menu com Contas Bancárias, Cobranças e Pagamentos (admin), usando as telas que já existem. A listagem de cobranças mostra a origem "Aluguel".

## Pendências (a decidir)

1. ~~Baixa direta no aluguel que tem financeiro~~ — decidido: dá a baixa e cancela o boleto (ver Proteções).
2. ~~Quem pode gerar financeiro~~ — decidido: qualquer usuário interno de imóveis pode gerar e cancelar o financeiro do
   aluguel (rotas em `imoveis/alugueis`, mesma proteção da baixa). As telas de Contas Bancárias, Cobranças e Pagamentos
   continuam só para admin.

## Decisões do builder

- Nomes de arquivos, mensagens e layout dos botões seguem o padrão do módulo imóveis.
- Testes: integração no padrão dos testes de aluguéis (banco `kehila`), com o gateway Asaas trocado por um falso.
