# Módulo Imóveis (backend)

> Gestão de imóveis para escritórios/imobiliárias (etapa 1): cadastro de pessoas
> (proprietários, inquilinos e fiadores), imóveis, contratos de locação com histórico de eventos
> (renovação, aditivo, encerramento, rescisão) e um painel de vencimentos e reajustes. Nesta
> etapa 1 não há cobrança de aluguel nem repasse; os aluguéis vieram na etapa 2 (ver a seção [Aluguéis](#aluguéis)). Design completo em
> `docs/superpowers/specs/2026-11-24-gestao-imoveis-etapa1-design.md`.
>
> **Contas do imóvel** (encargos, despesas e guias, com agenda de vencimentos e anexos): design em
> `docs/superpowers/specs/2026-11-26-gestao-imoveis-contas-design.md`; ver a seção [Contas do imóvel](#contas-do-imóvel).
>
> **Aluguéis** (lançamento mensal por contrato, baixa manual com multa/juros/desconto, atraso e reajuste
> anual): design em `docs/superpowers/specs/2026-11-30-gestao-imoveis-alugueis-design.md`; ver a seção
> [Aluguéis](#aluguéis). É controle interno: não há boleto, cobrança ao inquilino nem repasse.

- Código: `backend/src/@modules/imoveis/`
- HTTP: `backend/src/http/imoveis/` (`PessoasController`, `ImoveisController`, `ContratosController`, `PainelController`, `ContasController`, `AlugueisController`)
- Módulos por empresa: `backend/src/@modules/empresa/modulos/` e `backend/src/http/middleware/modulo.middleware.ts`
- Migrations: `backend/src/@infra/database/migrations/imoveis/` e `.../auth/1792000000000-create-auth_company_modulos`
- Frontend correspondente: [frontend › imóveis](../../frontend/modulos/imoveis.md)

## Módulos por empresa (habilitar o módulo)

Cada empresa tem uma lista de módulos em `auth_company_modulos` (`igreja`, `imoveis`, `admin`). A migration
cria a tabela e dá `igreja` a todas as empresas existentes, então nada muda para as igrejas atuais.
Empresa nova **sem linhas** não acessa nenhum dos dois pacotes.

Habilitar o módulo para um escritório: pela tela **Admin** (aba Módulos da empresa, ver
[módulo admin](admin.md)), que já limpa o cache Redis. Alternativa por SQL:

```sql
INSERT INTO auth_company_modulos (uuid, company_uuid, modulo) VALUES (gen_random_uuid(), '<company_uuid>', 'imoveis');
-- escritório puro: remover o pacote de igreja
UPDATE auth_company_modulos SET deleted_at = now() WHERE company_uuid = '<company_uuid>' AND modulo = 'igreja';
```

(Índice único parcial `(company_uuid, modulo) WHERE deleted_at IS NULL`: para reativar um módulo
removido, insira de novo; não "limpe" o `deleted_at`.)

> ⚠️ **Efeito não é imediato.**
> 1. **Cache do backend:** `ModuloIgrejaMiddleware`/`ModuloImoveisMiddleware` guardam os módulos da
>    empresa no Redis sob a chave `modulos:<companyUuid>` por **300 s** (valor: string separada por
>    vírgula, ex.: `igreja,imoveis`). Depois de mexer em `auth_company_modulos` por SQL, espere até
>    5 min ou apague a chave (`DEL modulos:<companyUuid>`).
> 2. **Token:** o menu do frontend lê `company.modulos` do JWT (gerado no login por
>    `GenerateTokenAuthenticationUserRepository`). O usuário precisa **logar de novo**.
>
> A tela Admin limpa o cache do backend na hora; o relogin do usuário continua necessário.

Bloqueio: `403 "Módulo não habilitado para esta empresa"`. Sem cache (Redis fora do ar) o
middleware consulta o banco a cada requisição; falha de cache nunca derruba a rota.

## Deploy

`ModuloImoveisMiddleware`/`ModuloIgrejaMiddleware` consultam `auth_company_modulos` em toda
requisição de igreja ou imóveis, e as migrations **não** rodam sozinhas (`backend/start.sh`).
Se o código subir antes da migration `1792000000000-create-auth_company_modulos`, todas as rotas
de igreja respondem 500. Passo obrigatório do release: rodar `npm run migration:run` antes (ou
junto) do deploy e confirmar o `TZ` em produção (as regras de vencimento usam datas locais).

Contas do imóvel: o release também traz as migrations `1792000000500-create-imovel_contas` e
`1792000000600-create-imovel_conta_anexos`; sem elas as rotas `/imoveis/contas*`, o painel
(`contasVencidas`) e a exclusão de pessoa/imóvel (checagem de contas) falham com 500. Os **anexos**
precisam do storage S3 já usado pela imagem de login da empresa (mesmas variáveis de ambiente); sem
ele o envio e a URL assinada falham, o resto das contas funciona.

Aluguéis: o release traz as migrations `1792000000700-create-imovel_alugueis`,
`1792000000800-imovel_contrato_eventos-reajuste` e `1792000000900-imovel_contratos-vencimento_competencia`.
Sem a `...900`, os `SELECT` de contrato (que leem `vencimento_competencia`) falham com 500; sem a
`...700`, as rotas `/imoveis/alugueis*` e o painel (`alugueisAtrasados`, `lancamentosPendentes`) falham;
sem a `...800`, o reajuste é recusado pelo CHECK do tipo de evento. Rode `npm run migration:run` antes do deploy.

## Acesso

`JwtAuthMiddleware` + `InternoMiddleware` + `ModuloImoveisMiddleware` em todos os controllers do
módulo (`ImoveisModule.configure`). Qualquer usuário **interno** da empresa com o módulo habilitado
acessa tudo (não exige `admin`). Rotas sob `/imoveis/...`.

## Tabelas

Todas com `uuid`, `company_uuid` (FK `auth_companies`, `ON DELETE CASCADE`), `created_at`,
`updated_at` e soft delete (`deleted_at`). Toda consulta filtra `company_uuid` e `deleted_at IS NULL`.

| Tabela | Observações |
|---|---|
| `auth_company_modulos` | `company_uuid`, `modulo` (`igreja`/`imoveis`); único por (empresa, módulo) ativo |
| `imovel_pessoas` | `tipo` `PF`/`PJ`, `documento` (só dígitos, até 14; CPF ou CNPJ), `nome`, `nome_fantasia`, `rg_ie`, contato, endereço (`endereco_*`, `endereco_uf` 2 letras), flags `eh_proprietario`/`eh_inquilino`/`eh_fiador`. Único `(company_uuid, documento)` entre ativas |
| `imovel_imoveis` | `proprietario_uuid` (FK pessoa), `identificacao`, `tipo`, `finalidade`, endereço, `inscricao_iptu`, `matricula`, `cartorio`, `area_m2 decimal(12,2)`, `situacao` (`livre`/`alugado`/`reforma`/`inativo`, padrão `livre`) |
| `imovel_contratos` | `imovel_uuid`, `inquilino_uuid`, `fiador_uuid` opc., `numero`, `inicio`/`fim` `date` (CHECK `fim > inicio`), `valor_aluguel`, `dia_vencimento` 1–31, `indice_reajuste` (`IGPM/IPCA/INPC/IGPDI/nenhum`), `mes_reajuste` 1–12, `multa_atraso_pct` (2,00), `juros_mes_pct` (1,00), `desconto_pontualidade_pct`, `multa_rescisoria_meses`, `garantia_tipo` (`fiador/caucao/seguro_fianca/titulo_capitalizacao/nenhuma`), `garantia_valor`, `vencimento_competencia` (`mesmo_mes`/`mes_seguinte`, padrão `mesmo_mes`), `status` (`vigente/encerrado/rescindido`), `encerrado_em` |
| `imovel_contas` | ver [Contas do imóvel](#contas-do-imóvel) |
| `imovel_conta_anexos` | idem |
| `imovel_alugueis` | ver [Aluguéis](#aluguéis) |
| `imovel_documentos` / `imovel_documento_versoes` | ver [Documentos do imóvel](#documentos-do-imóvel) |
| `imovel_contrato_eventos` | `contrato_uuid` (cascade), `tipo` (`renovacao/aditivo/encerramento/rescisao/reajuste`), `data`, `descricao`, `valor_anterior/novo`, `fim_anterior/novo`, `percentual decimal(7,4)` (só no reajuste), `criado_por_uuid` (FK `auth_users`, `SET NULL`) |

Índice único parcial **`UQ_imovel_contratos_imovel_vigente`**: no máximo **um contrato vigente por
imóvel**. É a rede de segurança do lock (a violação vira `409 "Imóvel não está livre para locação"`).

## Regras de domínio

**Pessoa** (`pessoas/pessoa.entity.ts`)
- `tipo` (PF/PJ) define a validação do documento (CPF ou CNPJ) e **não pode ser alterado**;
  documento duplicado na empresa → `409 "Já existe uma pessoa com este documento"`.
- Os papéis são flags independentes (a mesma pessoa pode ser proprietária e inquilina). Criar
  contrato liga `eh_inquilino`/`eh_fiador` automaticamente; as flags nunca são desligadas sozinhas.
- Excluir pessoa que é `proprietario_uuid` de alguma conta não excluída →
  `409 "Não é possível excluir: há contas lançadas para esta pessoa"`.

**Imóvel** (`imoveis/imovel.entity.ts`, `imoveis/situacaoImovel.ts`)
- `identificacao` obrigatória; proprietário precisa existir na empresa.
- A situação `alugado` **só é definida pelo contrato** (criar → `alugado`; encerrar/rescindir → `livre`).
  Via `PATCH` o usuário só alterna entre `livre`, `reforma`, `inativo`, e **não** muda a situação de
  imóvel com contrato vigente (409).
- Excluir (soft) imóvel com contrato vigente → 409.
- Excluir imóvel com **qualquer conta** não excluída (paga ou não) → `409 "Não é possível excluir imóvel com contas lançadas"`.

**Contrato** (`contratos/contrato.entity.ts`)
- Só cria contrato para imóvel `livre`; inquilino ≠ proprietário do imóvel.
- `fim > inicio`; datas `AAAA-MM-DD` reais.
- `garantia_tipo = fiador` exige `fiadorUuid` (≠ inquilino). Com outra garantia o `fiadorUuid`
  enviado é **ignorado em silêncio** (fica `null`).
- Com índice ≠ `nenhum` e sem `mesReajuste`, o mês de reajuste padrão é o mês do `inicio`.
- `PATCH` edita só: `numero`, `inicio`, `diaVencimento`, `indiceReajuste`, `mesReajuste`, percentuais,
  `garantia*`, `fiadorUuid`, `observacoes`. Enviar `fim`/`valorAluguel` → 400 ("Use renovação ou
  aditivo…"); `status`/`imovelUuid`/`inquilinoUuid` → 400. Só contrato `vigente` pode ser alterado.
- `vencimentoCompetencia` (`mesmo_mes`: a competência de novembro vence em novembro; `mes_seguinte`:
  vence em dezembro, aluguel vencido) entra no cadastro e no `PATCH`; contratos antigos ficaram com
  `mesmo_mes`. Mudar a opção vale só para lançamentos gerados depois.
- **Valor e data de fim só mudam por evento** (histórico auditável): renovação, aditivo ou
  [reajuste](#reajuste).

**Eventos** (`registrarEventoContrato`) — só em contrato `vigente`; `descricao` obrigatória:

| Tipo | Efeito |
|---|---|
| `renovacao` | exige `fimNovo` > fim atual; opcional `valorNovo`; atualiza o contrato |
| `aditivo` | exige `valorNovo` e/ou `fimNovo` (`fimNovo` > início); atualiza o contrato |
| `encerramento` | contrato → `encerrado`, `encerrado_em = data`, imóvel → `livre` |
| `rescisao` | idem, contrato → `rescindido` |
| `reajuste` | não passa por este endpoint: rota própria `POST .../reajuste`, ver [Reajuste](#reajuste) |

O evento guarda `valor_anterior`/`fim_anterior` quando houve mudança, e `criado_por_uuid` (usuário do token).

> **Contrato vencido continua `vigente`.** Passada a data de `fim` o status **não muda sozinho**
> (Lei do Inquilinato: prazo indeterminado). Ele aparece no painel em **"Vencidos"** até alguém
> renovar ou encerrar. Não há job que mude status.

## Endpoints

Resposta: `{ success: true, data, meta? }`. Listas: `pagina` (1-based, padrão 1) e `porPagina`
(padrão 20, máx. 100); `meta.total`. `:uuid` malformado → 404 com a mensagem da entidade.

| Método e rota | Use case / query | Notas |
|---|---|---|
| `GET /imoveis/pessoas` | `listarPessoas` | filtros `papel` (`proprietario`/`inquilino`/`fiador`), `busca` (nome, nome fantasia, documento) |
| `GET /imoveis/pessoas/:uuid` | `buscarPessoa` | |
| `POST /imoveis/pessoas` | `IncluirPessoaUsecase` | 201 `{ uuid }` |
| `PATCH /imoveis/pessoas/:uuid` | `AlterarPessoaUsecase` | update parcial |
| `DELETE /imoveis/pessoas/:uuid` | `DeletarPessoaUsecase` | 409 se proprietária de imóvel ativo ou inquilina/fiadora de contrato vigente |
| `GET /imoveis/imoveis` | `listarImoveis` | filtros `proprietarioUuid`, `situacao`, `busca` |
| `GET /imoveis/imoveis/:uuid` | `buscarImovel` | detalhe com proprietário e contrato vigente |
| `POST` / `PATCH` / `DELETE /imoveis/imoveis[/:uuid]` | `Incluir/Alterar/DeletarImovelUsecase` | |
| `GET /imoveis/contratos` | `listarContratos` | filtros `proprietarioUuid`, `imovelUuid`, `inquilinoUuid`, `status`, `busca` |
| `GET /imoveis/contratos/:uuid` | `buscarContrato` | |
| `POST /imoveis/contratos` | `IncluirContratoUsecase` | corpo: `imovelUuid`, `inquilinoUuid`, `inicio`, `fim`, `valorAluguel`, `diaVencimento`, `indiceReajuste`, `garantiaTipo` + opcionais |
| `PATCH /imoveis/contratos/:uuid` | `AlterarContratoUsecase` | ver regras acima |
| `GET /imoveis/contratos/:uuid/eventos` | `listarEventosContrato` | histórico |
| `POST /imoveis/contratos/:uuid/eventos` | `RegistrarEventoContratoUsecase` | `{ tipo, data, descricao, valorNovo?, fimNovo? }` |
| `GET /imoveis/painel` | `ImoveisQuery.painel` | ver abaixo |
| `/imoveis/contas/...` | `ContasController` | 12 rotas, ver [Contas do imóvel](#contas-do-imóvel) |
| `POST /imoveis/contratos/:uuid/alugueis` | `GerarAlugueisUsecase.porContrato` | gera o lançamento de uma competência; ver [Aluguéis](#aluguéis) |
| `POST /imoveis/contratos/:uuid/reajuste` | `AplicarReajusteUsecase` | ver [Reajuste](#reajuste) |
| `/imoveis/alugueis/...` | `AlugueisController` | 9 rotas, ver [Aluguéis](#aluguéis) |
| `/imoveis/documentos/...` | `DocumentosController` | 9 rotas, ver [Documentos do imóvel](#documentos-do-imóvel) |

Controllers montam o input **campo a campo** (nunca `...body`); `company_uuid` vem do token. Exceção: o `ContasController` e o `AlugueisController` (só no `PATCH`/baixa) espalham o corpo primeiro (`...body`) e colocam `companyUuid`, `uuid` e `hoje` por último, para que o cliente nunca os sobrescreva.

## Painel (`GET /imoveis/painel`)

Só contratos `vigente`, em seis grupos:

| Chave | Critério (com `hoje`) |
|---|---|
| `vencidos` | `fim < hoje` |
| `vence0a30` / `vence31a60` / `vence61a90` | `fim` em `hoje..+30`, `+31..+60`, `+61..+90` dias |
| `reajustesMes` | índice ≠ `nenhum`, `mes_reajuste` = mês de `hoje` e `inicio` anterior ao mês atual |
| `imoveisLivres` | imóveis com `situacao = 'livre'` |

Além dos seis grupos, o painel devolve `contasVencidas`: **contagem** (número) das contas não pagas
com `vencimento < hoje` da empresa toda, para o card que leva à agenda.

Campos dos aluguéis:

- `alugueisAtrasados: { quantidade, total }` — lançamentos não pagos com `vencimento < hoje` da empresa
  toda; `total` é a soma de `valor` (sem multa e juros).
- `lancamentosPendentes: { mesVencimento, quantidade }` — `mesVencimento` é o mês corrente (dia 1,
  `YYYY-MM-01`); `quantidade` é o número de contratos vigentes que deveriam ter lançamento vencendo
  nesse mês (competência = mês corrente em `mesmo_mes`, anterior em `mes_seguinte`, com `inicio` até
  essa competência) e ainda não têm.
- `reajustesMes` agora **esconde** contratos que já têm evento `reajuste` com `data` no mês corrente
  ou nos 11 meses anteriores (o mesmo prazo mínimo de 12 meses do reajuste).

Documentos: `documentosVencidos` e `documentosVencendo` são **contagens** (números) dos documentos da
empresa toda cuja versão atual está `vencido` / `vence_em_breve` (ver [Documentos do imóvel](#documentos-do-imóvel)).

Ordenação: `fim`, identificação do imóvel, uuid.

> ⚠️ **Fuso horário.** `hoje` vem de `ApiDate.now("YYYY-MM-DD")`, que segue `process.env.TZ`. Em
> **produção `TZ` precisa estar definido** (o compose de dev usa `TZ=America/Cuiaba`); sem isso a
> data vira à meia-noite UTC e o painel adianta o dia no fim da tarde.

## Contas do imóvel

Contas a pagar ligadas ao proprietário e, opcionalmente, a um imóvel e a um contrato: encargos (IPTU,
condomínio…), despesas (manutenção…) e guias de impostos que o contador gera fora (aqui só controle,
sem cálculo nem emissão). Uso principal: a **agenda** de vencimentos. Código em
`@modules/imoveis/contas/` (`conta.entity.ts` com validações e mensagens, um diretório por use case,
`anexos/anexosConta.ts`, `vinculosConta.ts` com as travas); leitura em `ImoveisQuery`
(`listarContas`, `buscarConta`, `agendaContas`); HTTP em `http/imoveis/contas.controller.ts`.
Listas fixas (tipos, categorias, esferas, responsáveis, situações) em `shared/imoveis.tipos.ts`.

### Tabelas

Migrations `1792000000500-create-imovel_contas` e `1792000000600-create-imovel_conta_anexos`
(`migrations/imoveis/`). Também com `uuid`, `company_uuid`, `created_at` e `deleted_at`.

| Tabela | Observações |
|---|---|
| `imovel_contas` | `tipo` (`encargo/despesa/guia`), `categoria`, `esfera` (`municipal/estadual/federal`, só guia), `descricao`, `proprietario_uuid` (NOT NULL), `imovel_uuid` e `contrato_uuid` opc., `responsavel` (`proprietario`/`inquilino`, padrão `proprietario`), `competencia` (dia 1 do mês), `vencimento`, `valor` decimal(12,2) > 0, `pago_em`/`valor_pago` (`valor_pago` ≥ 0; 0 = dispensada/isenta), `fornecedor`, `documento_numero`, `grupo_uuid`/`parcela_numero`/`parcela_total`, `observacoes`. CHECKs: `pago_em` e `valor_pago` nascem juntos; contrato exige imóvel; `responsavel = inquilino` exige contrato. Índices parciais por `(company_uuid, vencimento)`, proprietário, imóvel, contrato e grupo |
| `imovel_conta_anexos` | `conta_uuid`, `tipo` (`documento`/`comprovante`), `nome_arquivo` (só exibição), `caminho` (chave no bucket), `content_type`, `tamanho` |

**Situação** não é coluna: derivada na consulta com `hoje` (`ApiDate`) — `paga` se há `pago_em`;
`vencida` se `vencimento < hoje` e não paga; senão `a_pagar`. Conta vencida e não paga nunca aparece
como "a pagar".

**Categorias** (validadas no código; `outros` existe em todos os tipos e exige `descricao`):

| Tipo | Categorias |
|---|---|
| encargo | `iptu`, `taxa_lixo`, `taxa_municipal`, `condominio`, `agua`, `energia`, `gas`, `seguro`, `outros` |
| despesa | `manutencao`, `conservacao`, `reforma`, `limpeza`, `servico`, `outros` |
| guia | `carne_leao`, `darf`, `das`, `gps`, `iss`, `itbi`, `itcmd`, `outros` |

### Regras

- **Proprietário.** Com `imovelUuid`, o dono vem **sempre do imóvel** (o `proprietarioUuid` enviado é
  ignorado). Sem imóvel, `proprietarioUuid` é obrigatório e precisa ser pessoa da empresa com
  `eh_proprietario`. No `PATCH`, o dono é **re-derivado só quando o `imovelUuid` muda** (para outro
  imóvel); alterar outros campos mantém o dono já gravado. Se o imóvel passa a `null`, é preciso
  informar `proprietarioUuid`. Trocar o dono do imóvel depois **não** reescreve contas já lançadas.
- **Contrato.** Se informado, tem de ser do mesmo imóvel (qualquer status, inclusive encerrado) e
  exige `imovelUuid`. `responsavel = inquilino` exige contrato.
- **Esfera e descrição.** `esfera` obrigatória em guia e rejeitada nos demais tipos; categoria tem de
  pertencer ao tipo; `descricao` obrigatória quando `categoria = outros`.
- **Competência.** Qualquer data é normalizada para o dia 1 do mês.
- **Pagamento.** `POST .../pagamento` com `pagoEm` (obrigatório, não futuro) e `valorPago` (padrão =
  `valor`; pode diferir; 0 vale). `DELETE .../pagamento` limpa os dois. Pagar conta já paga →
  `409 "Conta já está paga"`; desfazer conta não paga → `409 "Conta não está paga"`. Conta que já chega
  paga é lançada com `pagoEm`/`valorPago` no cadastro.
- **Gerar parcelas** (`POST /imoveis/contas/parcelas`): mesmos campos do cadastro + `quantidade`
  (2–60, senão `400 "A quantidade de parcelas deve ser entre 2 e 60"`), `primeiroVencimento` e
  `valorParcela`. Cria N contas numa transação, com o mesmo `grupo_uuid`, `parcela_numero` 1..N e
  `parcela_total` N. Vencimento mensal no dia do primeiro; em mês sem esse dia usa o último dia, sem
  arrastar o dia para as seguintes (31/jan → 28 ou 29/fev → 31/mar). A competência, se informada,
  avança um mês por parcela. Não aceita `pagoEm`. Depois cada parcela é editável sozinha.
- **Edição.** `PATCH` aceita os campos do cadastro, inclusive em conta paga (correção). Não mudam por
  aqui: `grupo_uuid`, `parcela_*`, `pago_em`/`valor_pago`. As validações valem para o estado final.
- **Exclusão.** Soft delete, só admin (`exigirAdmin`), uma conta por vez; **não há exclusão em lote de
  parcelas**.
- **Conta de contrato antigo** usa o dono **atual** do imóvel no lançamento (o contrato não guarda
  proprietário). Em imóvel vendido, o usuário tira o imóvel e escolhe o proprietário à mão.
- **Travas.** Incluir/alterar travam (`FOR UPDATE`) contrato → imóvel → pessoa, os registros a que a
  conta aponta (a mesma ordem da seção de concorrência abaixo); excluir pessoa/imóvel checa as contas
  depois de travar o próprio registro. Assim incluir conta × excluir termina com um dos dois falhando
  de forma limpa (409/404).

### Anexos

PDF, PNG ou JPG, até **10 MB**, formato conferido pelos bytes (`%PDF`, PNG, JPEG), não pela extensão.
Chave no bucket: `empresas/<company>/imoveis/contas/<conta>/<anexo>.<ext>`.

- Upload `multipart` em `POST /imoveis/contas/:uuid/anexos` (campos `arquivo` e `tipo`). O multer corta
  em 10 MB + 1 byte e o Nest responderia 413 em inglês; o `ArquivoGrandeInterceptor` do controller
  converte em `400 "O arquivo deve ter no máximo 10 MB"`. Sem arquivo → `400 "Envie um arquivo"`; formato
  inválido → `400 "Formato inválido. Use PDF, PNG ou JPG"`; `tipo` fora de `documento`/`comprovante` →
  `400 "Tipo de anexo inválido"`.
- Download por **URL assinada de 5 min** gerada sob demanda (`GET .../anexos/:anexoUuid/url`).
- Remover anexo é soft delete do registro: o `StorageInterface` não tem delete, então o **arquivo
  permanece no bucket**. Mesmo efeito se o registro falhar depois do upload (arquivo órfão).
- Qualquer usuário interno envia e remove anexos.

### Rotas

Mesmos middlewares das demais (`/imoveis/...`). `agenda` e `parcelas` são declaradas antes de `:uuid`.

| Método e rota | Notas |
|---|---|
| `GET /imoveis/contas` | filtros `tipo`, `categoria`, `proprietarioUuid`, `imovelUuid`, `contratoUuid`, `situacao` (`a_pagar/vencida/paga`), `responsavel`, `vencimentoDe`/`vencimentoAte`, `busca` (descrição, fornecedor, nº do documento); ordem por vencimento; `meta`: `total`, `totalValor` (soma de `valor` do filtro inteiro) e `totalPago` (soma de `valor_pago` das pagas) |
| `GET /imoveis/contas/agenda` | só contas **não pagas**, em `vencidas` (`< hoje`), `proximos7` (`hoje..hoje+6`) e `proximos30` (`hoje+7..hoje+29`); cada grupo `{ total, soma, contas }` com as **50 primeiras** por vencimento (total e soma cobrem o grupo inteiro); filtros `proprietarioUuid`, `imovelUuid`, `tipo` |
| `POST /imoveis/contas` | 201, inclui uma conta |
| `POST /imoveis/contas/parcelas` | 201, gera N parcelas e devolve `{ uuids, grupoUuid }` |
| `GET /imoveis/contas/:uuid` | detalhe com anexos, dados de imóvel/contrato/proprietário e as demais parcelas do grupo |
| `PATCH /imoveis/contas/:uuid` | update parcial |
| `DELETE /imoveis/contas/:uuid` | só admin |
| `POST` / `DELETE /imoveis/contas/:uuid/pagamento` | registra / desfaz pagamento |
| `POST /imoveis/contas/:uuid/anexos` | 201, upload (ver acima) |
| `GET /imoveis/contas/:uuid/anexos/:anexoUuid/url` | URL assinada |
| `DELETE /imoveis/contas/:uuid/anexos/:anexoUuid` | remove o anexo |

Filtros com valor inválido (`tipo`, `situacao`, datas, `categoria` fora do tipo) → 400 com mensagem
própria; query repetida (`?tipo=a&tipo=b`) também é 400; UUID malformado → 404 da entidade.

## Aluguéis

Controle interno do aluguel: todo mês existe um **lançamento** por contrato, para mostrar quem tem
aluguel em aberto; a equipe dá a **baixa manual** (multa, juros e desconto de pontualidade vêm das
regras do contrato e podem ser ajustados) e, uma vez por ano, **aplica o reajuste** digitando o
percentual do índice. O dinheiro é do proprietário: o sistema não recebe, não repassa, não emite
boleto nem avisa o inquilino. Código em `@modules/imoveis/alugueis/` (`aluguel.entity.ts` com
validações, mensagens e funções puras; um diretório por use case: `gerarAlugueis/`,
`pagamentoAluguel/`, `alterarAluguel/`, `deletarAluguel/`) e `contratos/aplicarReajuste/`; leitura em
`ImoveisQuery` (`listarAlugueis`, `buscarAluguel`, `alugueisAtrasados`, `painel`); HTTP em
`http/imoveis/alugueis.controller.ts` e nas duas rotas novas de `contratos.controller.ts`. Listas fixas
(`ALUGUEL_SITUACOES`, `VENCIMENTOS_COMPETENCIA`) em `shared/imoveis.tipos.ts`.

### Tabelas e migrations

| Migration (`migrations/imoveis/`) | O que faz |
|---|---|
| `1792000000700-create-imovel_alugueis` | cria `imovel_alugueis` |
| `1792000000800-imovel_contrato_eventos-reajuste` | CHECK do `tipo` aceita `reajuste`; coluna `percentual decimal(7,4)`. O `down` recusa se houver evento de reajuste |
| `1792000000900-imovel_contratos-vencimento_competencia` | coluna `vencimento_competencia` (`mesmo_mes`/`mes_seguinte`, NOT NULL, padrão `mesmo_mes`) |

`imovel_alugueis` (também com `uuid`, `company_uuid`, `created_at`/`updated_at` e `deleted_at`):
`contrato_uuid` (NOT NULL), `competencia` (dia 1 do mês de uso), `vencimento`, `valor` decimal(12,2) > 0,
`multa_atraso_pct`, `juros_mes_pct`, `desconto_pontualidade_pct` (**cópia** das regras do contrato na
geração: editar o contrato depois não muda lançamentos já gerados), `pago_em`, `valor_pago` (≥ 0),
`multa_valor`, `juros_valor`, `desconto_valor` (≥ 0), `observacoes`, `criado_por_uuid`. CHECKs: `pago_em`
e `valor_pago` nascem juntos; multa/juros/desconto só existem com `pago_em`. Índice único parcial
**`UQ_imovel_alugueis_contrato_competencia`** `(contrato_uuid, competencia)` entre não excluídos (excluir
libera a competência para gerar de novo) e índices por `(company_uuid, vencimento)` e
`(company_uuid, competencia)`. Inquilino, imóvel e proprietário não são copiados: vêm do contrato e do
imóvel (dono **atual**, como nas contas).

**Situação** não é coluna: derivada com `hoje` (`ApiDate`) — `pago` se há `pago_em`; `atrasado` se
`vencimento < hoje` e não pago; senão `a_vencer`. Vencimento em fim de semana ou feriado não muda nada.

### Gerar lançamentos

- **Em lote, pelo mês de vencimento** (`POST /imoveis/alugueis/gerar`, `{ mesVencimento: "YYYY-MM" }`):
  "gerar os aluguéis que vencem em dezembro". Para cada contrato `vigente` da empresa a competência é
  o próprio mês (`mesmo_mes`) ou o mês anterior (`mes_seguinte`); o contrato só entra se o mês do `inicio`
  for ≤ essa competência. `fim` vencido não impede (prazo indeterminado). Roda numa transação e devolve
  `{ criados, existentes }` (201); gerar de novo é seguro (`ON CONFLICT DO NOTHING` no índice único).
- **Por contrato, pela competência** (`POST /imoveis/contratos/:uuid/alugueis`, `{ competencia }`, `YYYY-MM`
  ou data): contrato de **qualquer status**, desde que a competência esteja entre o mês do `inicio` e o
  mês do `encerrado_em` (se houver), senão `400 "Competência fora do período do contrato"`. Devolve
  `{ uuid, criado }`: **201** se criou, **200** se já existia.
- **Vencimento:** `dia_vencimento` no mês da competência (`mesmo_mes`) ou no seguinte (`mes_seguinte`); em
  mês sem o dia, o último dia do mês.
- **Valor:** `valor_aluguel` vigente do contrato na hora, cheio (sem proporcional no primeiro/último mês;
  a equipe edita).
- **Limite:** o vencimento no máximo no mês seguinte a `hoje` (no lote, `mesVencimento`; por contrato, o
  vencimento calculado), senão `400 "Só é possível gerar aluguéis que vencem até o mês seguinte"`. Sem
  limite para trás. Mês mal formado → `400 "Mês de vencimento inválido"` / `"Competência inválida"`.

### Baixa (pagamento)

`POST /imoveis/alugueis/:uuid/pagamento` com `pagoEm` (obrigatório, não futuro), `multaValor`,
`jurosValor`, `descontoValor` (opcionais; ausente/`null` = o sugerido) e `observacoes`. Cálculo sugerido
(função pura `calcularBaixa`, a mesma do "valor atualizado" das listas e do `GET .../calculo`):

- `diasAtraso = pagoEm − vencimento` (dias corridos, mínimo 0);
- com atraso: `multa = valor × multa_atraso_pct / 100`; `juros = valor × juros_mes_pct / 100 / 30 × diasAtraso`
  (juros simples pro rata dia, mês de 30 dias); `desconto = 0`;
- sem atraso: `multa = juros = 0`; `desconto = valor × desconto_pontualidade_pct / 100` (0 se nulo).

`valor_pago = valor + multa + juros − desconto`, **sempre calculado no servidor** (não é enviado), com
arredondamento de 2 casas; se ficar negativo → `400 "O desconto não pode ser maior que o valor a pagar"`.
Componente inválido → `400 "Multa, juros e desconto devem ser valores maiores ou iguais a zero"`.
Sem pagamento parcial: uma baixa quita o lançamento. Lançamento já pago → `409 "Lançamento já está pago"`.
`observacoes` só muda se vier no corpo.

`DELETE .../pagamento` limpa `pago_em`, `valor_pago` e os três valores; lançamento não pago → `409
"Lançamento não está pago"`. Qualquer usuário interno dá e desfaz a baixa. O `GET .../calculo?pagoEm=`
devolve `{ diasAtraso, multaValor, jurosValor, descontoValor, valorPago, valor }` sem gravar.

### Edição e exclusão

- `PATCH`: `valor` e `vencimento` só enquanto não pago (pago → `409 "Lançamento pago: desfaça a baixa
  antes"`); `observacoes` sempre. Contrato e competência não mudam; outras chaves do corpo são ignoradas.
- `DELETE`: soft delete, **só admin** (`exigirAdmin`), só de lançamento não pago (mesmo 409 acima).
- Encerrar/rescindir o contrato **não** mexe nos lançamentos (os em aberto continuam devidos).

### Reajuste

`POST /imoveis/contratos/:uuid/reajuste` com `{ percentual, data, descricao? }` →
`201 { eventoUuid, valorAnterior, valorNovo, lancamentosAtualizados }`. `AplicarReajusteUsecase` /
`AplicarReajusteRepository`, numa transação com `FOR UPDATE` no contrato:

- `percentual` de **−20 a 100**, até 4 casas (number ou texto com ponto), senão `400 "O percentual deve
  estar entre -20 e 100"`. Contrato `nenhum` também pode ser reajustado (acordo entre as partes).
- `data` (efeito) obrigatória e **não pode passar do mês corrente** (`400 "A data do reajuste não pode
  passar do mês atual"`): o reajuste grava o valor do contrato na hora.
- `valor_novo = round(valor_aluguel × (1 + p/100), 2)`, precisa ser > 0.
- **Uma vez por ano:** `409` se o mês da `data` for anterior ao mês do último evento `reajuste` + 12 (ou,
  sem reajuste, ao mês do `inicio` + 12); a mensagem diz "Reajuste só é permitido a partir de MM/AAAA".
  Só eventos `reajuste` contam (aditivo com novo valor não zera a contagem).
- **Contrato não vigente → `409`** (`"Contrato não está vigente"`).
  *(O design previa 400; foi implementado 409, igual aos eventos de contrato.)*
- Grava o evento (`valor_anterior`, `valor_novo`, `percentual`, `criado_por_uuid`), atualiza `valor_aluguel`
  **e `mes_reajuste` = mês da `data`** (reajuste atrasado vira o novo aniversário) e aplica o **mesmo
  percentual ao `valor` de cada lançamento não pago** com `competencia` ≥ mês da `data`
  (`ROUND(valor × (1 + p/100), 2)` em `numeric`: preserva valor proporcional editado à mão). Pagos nunca mudam.
- **Arredondamento exato:** o `valor_aluguel` novo do contrato (`aplicarPercentual`) usa aritmética inteira
  (centavos × percentual com 4 casas) e arredonda meio centavo para longe do zero, igual ao `ROUND` do
  Postgres nos lançamentos; assim contrato e lançamentos coincidem (ex.: 1007,00 a 3,5% → 1042,25). O
  diálogo do frontend usa a mesma conta na prévia.
- `descricao` padrão: `Reajuste anual <ÍNDICE> <p>%` (vírgula decimal) ou `Reajuste <p>%` com índice `nenhum`.
- Gerar depois um mês **anterior** ao efeito que tinha ficado sem lançamento usa o valor já reajustado.

### Rotas

Mesmos middlewares das demais (`/imoveis/...`). `atrasados` e `gerar` são declaradas antes de `:uuid`.

| Método e rota | Notas |
|---|---|
| `GET /imoveis/alugueis` | filtros `situacao` (`a_vencer/atrasado/pago`), `competencia` (`YYYY-MM`), `contratoUuid`, `inquilinoUuid`, `imovelUuid`, `proprietarioUuid`, `vencimentoDe`/`vencimentoAte`, `busca` (inquilino, imóvel, nº do contrato); ordem por vencimento (ou `ordem=recentes`: competência decrescente; outro valor → 400 "Ordem inválida"); cada linha traz inquilino, imóvel, proprietário, `situacao`, `diasAtraso` e `valorAtualizado` (nas pagas, o `valor_pago`); `meta`: `total`, `totalValor`, `totalPago`, `totalAtualizadoEmAberto` do filtro inteiro |
| `GET /imoveis/alugueis/atrasados` | só atrasados, **agrupados por inquilino**: `inquilinoUuid/Nome`, `imoveis`, `quantidade`, `somaValor`, `somaAtualizado`, `vencimentoMaisAntigo`; filtros `proprietarioUuid`, `imovelUuid`; ordem pelo vencimento mais antigo |
| `POST /imoveis/alugueis/gerar` | 201 `{ criados, existentes }` |
| `GET /imoveis/alugueis/:uuid` | detalhe (mesma forma da linha da lista) |
| `PATCH /imoveis/alugueis/:uuid` | `valor`, `vencimento`, `observacoes` |
| `DELETE /imoveis/alugueis/:uuid` | só admin, só não pago |
| `GET /imoveis/alugueis/:uuid/calculo?pagoEm=` | valores sugeridos para a baixa |
| `POST` / `DELETE /imoveis/alugueis/:uuid/pagamento` | registra (201, devolve o cálculo gravado) / desfaz |
| `POST /imoveis/contratos/:uuid/alugueis` | gerar uma competência (ver acima) |
| `POST /imoveis/contratos/:uuid/reajuste` | reajuste (ver acima) |

Filtros inválidos → 400 com mensagem própria (`"Situação inválida"`, datas de vencimento, competência);
query repetida (`?situacao=a&situacao=b`) também é 400; UUID malformado → 404 da entidade
(`"Lançamento não encontrado"`, etc.).

## Documentos do imóvel

Arquivo dos documentos de um **imóvel**, de uma **pessoa** (proprietário, inquilino, fiador) ou de um
**contrato** (contrato assinado, aditivo, vistoria), com nome
livre, arquivo e validade opcional, para que a certidão que vence não passe despercebida. "Atualizar" é
enviar uma **nova versão**: a anterior fica no histórico e a validade que vale é a da versão mais
recente. O sistema só guarda e mostra: não avisa por e-mail/SMS, não emite certidão e não calcula
validade. Código em `@modules/imoveis/documentos/` (`documento.entity.ts` com validações, mensagens e a
regra da situação; `documentos.repository.ts` com as transações; `documentos.usecases.ts`, um use case
por ação); leitura em `ImoveisQuery` (`listarDocumentos`, `buscarDocumento`, `nomesDocumentos`, `painel`);
HTTP em `http/imoveis/documentos.controller.ts`. Lista fixa `DOCUMENTO_SITUACOES` em
`shared/imoveis.tipos.ts`.

### Tabelas e migrations

| Migration (`@infra/database/migrations/imoveis/`) | O que faz |
|---|---|
| `1792000001000-create-imovel_documentos` | cria `imovel_documentos`: `imovel_uuid` ou `pessoa_uuid` (FKs), `nome` varchar(120), `observacoes`. CHECK `CK_imovel_documentos_dono`: exatamente um dos dois donos. Índices parciais (`deleted_at IS NULL`) por imóvel, pessoa e `(company_uuid, nome)` |
| `1792000001100-create-imovel_documento_versoes` | cria `imovel_documento_versoes`: `documento_uuid`, `validade` (date, nula = não vence), `nome_arquivo` (só exibição), `caminho` (chave no bucket), `content_type`, `tamanho`, `enviado_por_uuid` (`auth_users`, nulo permitido). Índice parcial `(documento_uuid, created_at DESC)` |
| `1792000001200-imovel_documentos-contrato` | acrescenta `contrato_uuid` (FK, índice parcial) e troca a CHECK `CK_imovel_documentos_dono`: exatamente um dos **três** donos. O `down` falha se houver documentos de contrato |

Não há coluna "versão atual": é a versão não excluída mais recente (`created_at DESC, uuid DESC`).

### Regras

- **Dono:** exatamente um de `imovelUuid` / `pessoaUuid` / `contratoUuid` (nenhum: 400 "Informe o imóvel,
  a pessoa ou o contrato do documento"; mais de um: 400 "O documento é de um só: imóvel, pessoa ou
  contrato"). Dono inexistente na empresa: 404. O contrato pode estar em qualquer status (inclusive
  encerrado). Ao incluir, o dono é travado com `FOR UPDATE` (mesma ordem das contas),
  o que serializa com a exclusão dele. O dono não muda depois.
- **Nome:** obrigatório, até 120 caracteres, espaços nas pontas removidos. **Validade:** data válida
  ou vazia; pode ser passada (o documento já nasce "vencido").
- **Arquivo:** obrigatório ao incluir e em cada versão; mesmas regras dos anexos das contas
  (`validarArquivoAnexo`: PDF, PNG ou JPG, até 10 MB, formato conferido pelos bytes; arquivo grande vira
  400 pelo `ArquivoGrandeInterceptor`). Caminho
  `empresas/<company>/imoveis/documentos/<documento>/<versao>.<ext>`. Ordem: envia ao bucket e depois
  grava o registro, dentro da transação (arquivo órfão no bucket é aceito).
- **Incluir** grava documento e primeira versão na mesma transação. **Nova versão** trava o documento e
  grava a versão com a validade informada; vazia = não vence (**não herda** a validade da anterior).
- **Editar (PATCH):** `nome` e `observacoes` do documento; `validade` corrige a **versão atual** (só
  quando a chave vem no corpo).
- **Remover versão:** soft delete; a única versão → 409 "Não é possível remover a única versão: exclua o
  documento". Removida a atual, a anterior volta a valer. Qualquer usuário interno.
- **Excluir documento:** soft delete do documento e de todas as versões; só admin (`exigirAdmin`).
- **Bloqueios:** excluir pessoa ou imóvel com documentos (não excluídos) → 409 ("Não é possível excluir:
  há documentos desta pessoa" / "Não é possível excluir imóvel com documentos"). A checagem fica em
  `DeletarPessoaRepository` e `DeletarImovelRepository`, depois do lock que a exclusão já faz.
  Documento de contrato não bloqueia a exclusão do imóvel: o contrato não é excluído e continua com eles.
- **Download:** URL assinada de 5 minutos, gerada na hora; devolve `{ url, nomeArquivo }`.

### Situação

Derivada da validade da versão atual com o `hoje` de `ApiDate` (mesma fonte das contas e aluguéis; em
produção `TZ` precisa estar definido): sem validade → `sem_validade`; `validade < hoje` → `vencido`;
`validade` até `hoje + 29` → `vence_em_breve` (janela de 30 dias, hoje incluído); senão `em_dia`. A regra
existe em duas cópias que precisam andar juntas: `situacaoDocumento` (TypeScript) e `situacaoDocumentoSql`
(`imoveis.query.ts`).

### Rotas

`DocumentosController`, mesmos middlewares de `/imoveis/*`; resposta `success/data/meta`.

| Método e rota | Notas |
|---|---|
| `GET /imoveis/documentos` | filtros `imovelUuid`, `pessoaUuid`, `contratoUuid`, `proprietarioUuid`, `situacao`, `busca` (nome do documento, identificação do imóvel, nome da pessoa, número do contrato, nome do inquilino), `pagina`/`porPagina` (máx. 100). `proprietarioUuid` traz os documentos da própria pessoa, os dos imóveis dela **e** os dos contratos desses imóveis; `imovelUuid` traz só os do imóvel, sem os dos contratos. Ordem: vencidos primeiro, depois validade (nulas por último), nome e uuid. Cada item traz dono (`donoTipo`, imóvel/pessoa/contrato; no de contrato vêm `contratoNumero`, `inquilinoNome` e o `imovelIdentificacao` do contrato, com `imovelUuid` nulo), proprietário, validade, situação, versão atual (`versaoAtualUuid`, `nomeArquivo`, `enviadoEm`) e `versoes`. `meta`: `total`, `vencidos`, `vencendo` — **respeitam todos os filtros**, inclusive `situacao` |
| `GET /imoveis/documentos/nomes` | nomes já usados na empresa (distintos, mais usados primeiro, até 50) |
| `POST /imoveis/documentos` | 201 `{ uuid }`; multipart: `arquivo`, `nome`, `imovelUuid` **ou** `pessoaUuid` **ou** `contratoUuid`, `validade?`, `observacoes?` |
| `GET /imoveis/documentos/:uuid` | detalhe com o histórico de versões (mais recente primeiro, com quem enviou) |
| `PATCH /imoveis/documentos/:uuid` | `nome`, `observacoes`, `validade` (da versão atual) |
| `DELETE /imoveis/documentos/:uuid` | só admin |
| `POST /imoveis/documentos/:uuid/versoes` | 201 `{ uuid }`; multipart: `arquivo`, `validade?` |
| `GET /imoveis/documentos/:uuid/versoes/:versaoUuid/url` | URL assinada |
| `DELETE /imoveis/documentos/:uuid/versoes/:versaoUuid` | remove a versão (não a única) |

`nomes` vem antes de `:uuid` no controller. Filtros inválidos → 400 com mensagem própria
(`"Situação inválida"`); query repetida (`?situacao=a&situacao=b`) também é 400; UUID malformado → 404 da
entidade (`"Documento não encontrado"`, `"Versão não encontrada"`, `"Imóvel não encontrado"`,
`"Pessoa não encontrada"`).

## Concorrência e travas (mantenha a ordem)

Criação de contrato, eventos, exclusão de imóvel/pessoa e mudança de situação do imóvel rodam em
transação com `SELECT … FOR UPDATE`. **Ordem de travas: contrato → imóvel → pessoa**, e quando há
mais de uma pessoa (inquilino + fiador) elas são travadas **em ordem de uuid** (`ORDER BY uuid`),
senão dois contratos com papéis trocados dão deadlock (40P01). Ao criar novo caso de uso que mexa
nessas tabelas, respeite essa ordem.

- `IncluirContrato`: trava imóvel → exige `livre` → trava pessoas → liga flags → insere → imóvel `alugado`.
- `RegistrarEventoContrato`: trava o contrato → decide sobre o estado travado → grava evento →
  (se encerra) contrato e imóvel.
- `DeletarImovel`/`AlterarImovel` travam o imóvel; `DeletarPessoa` trava a pessoa e checa vínculos
  (inclusive contas e documentos ativos). Incluir documento trava o dono (imóvel, pessoa ou contrato); nova versão,
  editar, remover versão e excluir travam o documento.
  Incluir/alterar imóvel e contrato tocam a pessoa (flags) antes de gravar o vínculo, o que os
  serializa com a exclusão.

## Testes

Integração contra Postgres real (ver [arquitetura › testes](../arquitetura.md#testes)):
`imoveis/__test__/imoveis.test.ts`, `pessoas/__test__/pessoas.test.ts`,
`contratos/__test__/contratos.test.ts`, `__test__/painel.query.test.ts`,
`contas/__test__/contas.test.ts`, `contas/__test__/anexos.test.ts` (storage falso),
`contas/__test__/conta.entity.test.ts` (unitário), `alugueis/__test__/alugueis.test.ts` (integração: gerar, baixa, edição, exclusão, reajuste, painel), `alugueis/__test__/aluguel.entity.test.ts` (unitário: cálculo da baixa, datas, percentual),
`http/middleware/__test__/modulo.middleware.test.ts` (unitário, sem banco) e
`http/imoveis/__test__/contas.controller.test.ts` (upload grande vira 400 e paginação) e
`http/imoveis/__test__/alugueis.controller.test.ts` e `http/imoveis/__test__/documentos.controller.test.ts` (os únicos testes HTTP); documentos: `documentos/__test__/documentos.test.ts` (integração por use case, storage falso: dono, versões, situação nas fronteiras, bloqueios), `documentos/__test__/documento.entity.test.ts` (unitário), `__test__/documentos.query.test.ts` (lista, filtros, meta, nomes) e a contagem em `__test__/painel.query.test.ts`. Cada arquivo de integração usa um `companyUuid` fixo e apaga por ele no `afterAll`.
Os demais controllers não têm testes HTTP.

```bash
cd backend
npx jest src/@modules/imoveis src/http/middleware src/@modules/auth/generateTokenAuthenticationUser
npx tsc --noEmit --incremental false
```

## Pendências conhecidas

Ver seções "Imóveis (etapa 1)", "Imóveis — contas", "Imóveis — aluguéis" e "Imóveis — documentos" em [pendências](../../pendencias.md).
