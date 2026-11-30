# Gestão de Imóveis — Documentos (arquivo e controle de validade) — design

Data: 2026-11-30 · Tamanho: projeto (menor que contas e aluguéis)

Continua o módulo [imóveis](../../backend/modulos/imoveis.md). Cobre o item 9 da lista original:
"organização e atualização da documentação cadastral, fiscal e patrimonial dos imóveis".

## Intenção

Hoje o escritório guarda os documentos dos imóveis e dos clientes **em pastas**, e o problema
que dói é **certidão que vence sem ninguém perceber**. O escritório quer guardar no sistema
**qualquer documento** de um **imóvel** ou de uma **pessoa** (proprietário, inquilino, fiador),
abrir pela tela, enviar a versão nova quando renovar, e ver no painel o que venceu ou vai vencer.

## Objetivos, não-objetivos, anti-objetivos

- **Objetivo:** cadastrar documentos ligados a um imóvel ou a uma pessoa, com nome livre,
  arquivo e validade opcional; abrir o arquivo pela tela.
- **Objetivo:** "atualizar" = enviar uma nova versão; a anterior fica no histórico; a validade
  que vale é a da versão mais recente.
- **Objetivo:** lista de documentos com situação (vencido / vence em 30 dias / em dia / sem
  validade), filtrável por imóvel, pessoa e proprietário; card no painel.
- **Não-objetivo:** e-mail, SMS ou qualquer aviso fora do sistema (mesma decisão das contas).
- **Não-objetivo:** lista fixa de tipos de documento, cálculo automático de validade, emissão de
  certidões, OCR, documentos ligados ao contrato (o contrato assinado vai no imóvel ou na pessoa).
- **Anti-objetivo:** certidão vencida aparecer como em dia; documento de um escritório visível
  para outro; perder a versão anterior ao enviar uma nova.

## Decisões do usuário

- Os documentos ficam hoje em pastas; o problema é certidão que vence sem perceber.
- **Qualquer documento**, do **imóvel** ou da **pessoa** (sem lista fixa de tipos).
- Abordagem **1**: tabela única de documentos com dono imóvel **ou** pessoa.
- (Herdado das contas) avisos só dentro do sistema.

## Abordagens consideradas

| | Abordagem | Troca | |
|---|---|---|---|
| **1** | Tabela única `imovel_documentos` (dono = imóvel ou pessoa) + versões | Uma tela, uma lista de vencimentos, um card; reaproveita o envio de arquivos das contas. Precisa de CHECK "imóvel ou pessoa" | **Escolhida** |
| 2 | Duas tabelas (documentos do imóvel / da pessoa) | Cada uma mais simples; código de envio/validade/histórico duplicado e lista de vencimentos com UNION | — |
| 3 | Generalizar os anexos das contas para tudo | Um só lugar para arquivos; mexe em código pronto e testado; anexos de conta não têm validade nem versões | — |

## Design

### 1. Modelo de dados (migrations em `migrations/imoveis/`, a partir de `1792000001000`)

**`imovel_documentos`** (`1792000001000-create-imovel_documentos`)

```
created_at, updated_at, deleted_at,
uuid PK,
company_uuid  -> auth_companies(uuid) ON DELETE CASCADE, NOT NULL
imovel_uuid   -> imovel_imoveis(uuid) NULL
pessoa_uuid   -> imovel_pessoas(uuid) NULL
nome          varchar(120) NOT NULL       -- livre: "Certidão negativa municipal"
observacoes   text NULL
CHECK ((imovel_uuid IS NULL) <> (pessoa_uuid IS NULL))   -- exatamente um dono
```

Índices parciais (`deleted_at IS NULL`): `imovel_uuid`, `pessoa_uuid`, `(company_uuid, nome)`.

**`imovel_documento_versoes`** (`1792000001100-create-imovel_documento_versoes`)

```
created_at, deleted_at,
uuid PK,
company_uuid   -> auth_companies(uuid) ON DELETE CASCADE, NOT NULL
documento_uuid -> imovel_documentos(uuid) NOT NULL
validade       date NULL                 -- da versão; NULL = não vence
nome_arquivo   varchar(255) NOT NULL      -- nome original, só para exibir
caminho        varchar NOT NULL           -- chave no bucket
content_type   varchar NOT NULL
tamanho        integer NOT NULL
enviado_por_uuid -> auth_users NULL
```

Índice parcial: `(documento_uuid, created_at DESC)`.

**Versão atual** = a versão não excluída mais recente (`created_at DESC, uuid DESC`). Não há
coluna "atual" *(decisão minha: evita manter um flag em sincronia)*.

**Situação** (derivada da versão atual, com `hoje` de `ApiDate`, como contas e aluguéis):
`sem_validade` se `validade IS NULL`; `vencido` se `validade < hoje`; `vence_em_breve` se
`validade` entre `hoje` e `hoje + 29`; senão `em_dia`. *(Decisão minha: janela de 30 dias, igual
à faixa "8–30 dias" da agenda de contas.)*

### 2. Regras

- `company_uuid` sempre do `req`; todo SQL filtra por ele e por `deleted_at IS NULL`; UUIDs de
  rota/corpo/query passam por `garantirUuid` (inválido → 404).
- **Dono:** exatamente um de `imovelUuid` / `pessoaUuid` (os dois ou nenhum → 400). O imóvel ou a
  pessoa precisa existir na empresa (404). Trava o dono com `FOR UPDATE` ao incluir (como as
  contas), para não correr com a exclusão.
- **Nome:** obrigatório, até 120 caracteres, espaços nas pontas removidos.
- **Validade:** data válida ou vazia; qualquer data (passada inclusive — documento já vencido
  pode ser cadastrado e aparece como vencido).
- **Arquivo:** obrigatório ao incluir e em cada nova versão; mesmas regras dos anexos das contas
  (PDF, PNG ou JPG, até 10 MB, formato conferido pelos bytes). Reaproveitar
  `validarArquivoAnexo` e `ANEXO_TAMANHO_MAXIMO`. Caminho
  `empresas/<company>/imoveis/documentos/<documento>/<versao>.<ext>`. Ordem: envia ao bucket e
  depois grava o registro (como nas contas; arquivo órfão aceito).
- **Incluir documento:** grava documento + primeira versão na mesma transação.
- **Nova versão:** grava uma versão com o arquivo e a validade informada (vazia = não vence;
  *decisão minha: não herda a validade da anterior, porque a certidão nova tem validade nova*).
- **Editar (PATCH):** `nome` e `observacoes` do documento; `validade` corrige a **versão atual**
  (erro de digitação). Dono não muda.
- **Remover versão:** soft delete; só se o documento tiver mais de uma versão (a única → 409,
  "exclua o documento"). Qualquer usuário interno. Removida a atual, a anterior volta a valer.
- **Excluir documento:** soft delete do documento e das versões; só admin (`exigirAdmin`),
  igual às contas.
- **Bloqueios novos:** excluir pessoa ou imóvel com documentos (não excluídos) → 409 com mensagem
  própria, como já acontece com contas *(decisão minha: consistente com as contas; o admin exclui
  os documentos antes)*. A checagem roda depois do lock que a exclusão já faz.
- **Download:** URL assinada de 5 minutos gerada sob demanda (como as contas).

### 3. API (`http/imoveis/documentos.controller.ts`, `@modules/imoveis/documentos/`)

Mesmos middlewares das rotas `/imoveis/*`. Padrão `success/data/meta`, paginação
`pagina`/`porPagina` (máx. 100). Upload com `FileInterceptor("arquivo")` e o mesmo tratamento de
arquivo grande das contas (vira 400).

| Rota | Uso |
|---|---|
| `GET /imoveis/documentos` | lista com filtros `imovelUuid`, `pessoaUuid`, `proprietarioUuid` (documentos da própria pessoa **e** dos imóveis dela), `situacao`, `busca` (nome do documento, identificação do imóvel, nome da pessoa); ordem: vencidos primeiro, depois por validade (nulos por último), depois nome; cada item traz dono (tipo, uuid, nome/identificação), situação, validade, versão atual (uuid, nome do arquivo, enviado em) e quantidade de versões; `meta` traz `total`, `vencidos`, `vencendo` do filtro |
| `GET /imoveis/documentos/nomes` | nomes já usados na empresa (distintos, mais usados primeiro, até 50), para sugerir no campo |
| `POST /imoveis/documentos` | multipart: `arquivo`, `nome`, `imovelUuid` **ou** `pessoaUuid`, `validade?`, `observacoes?` → `{ uuid }` |
| `GET /imoveis/documentos/:uuid` | detalhe com todas as versões (mais recente primeiro) |
| `PATCH /imoveis/documentos/:uuid` | `nome`, `observacoes`, `validade` (da versão atual) |
| `DELETE /imoveis/documentos/:uuid` | exclusão (admin) |
| `POST /imoveis/documentos/:uuid/versoes` | multipart: `arquivo`, `validade?` → `{ uuid }` |
| `GET /imoveis/documentos/:uuid/versoes/:versaoUuid/url` | URL assinada |
| `DELETE /imoveis/documentos/:uuid/versoes/:versaoUuid` | remove versão (não a única) |

`GET /imoveis/painel` ganha `documentosVencidos` e `documentosVencendo` (contagens da empresa).

### 4. Telas (frontend, `pages/imoveis/`)

Menu IMÓVEIS ganha **Documentos** (depois de Contas).

```
Documentos                    [Proprietário ▾] [Imóvel ▾] [Pessoa ▾] [Situação ▾] [Busca]
┌───────────────────────────────────────────────────────────────────────────────┐
│ Vencidos (2) │ Vencem em 30 dias (3) │ Total (41)                              │
├───────────────────────────────────────────────────────────────────────────────┤
│ Documento                    De                      Validade    Situação      │
│ Certidão negativa municipal  João P. (pessoa)        10/11/2026  Vencido   ⚠   │ [Abrir] [Nova versão]
│ AVCB                         Ap 302 – Ed. Sol        15/12/2026  Vence em 15d  │ [Abrir] [Nova versão]
│ Matrícula                    Ap 302 – Ed. Sol        —           Sem validade  │ [Abrir] [Nova versão]
└───────────────────────────────────────────────────────────────────────────────┘
                                                                  [Novo documento]
```

- **Documentos:** cards (vencidos, vencendo, total) que filtram a lista; filtros da API lidos
  também da query string (o painel linka com eles).
- **Novo documento (diálogo):** de quem (imóvel ou pessoa, com busca), nome (com sugestões de
  `/nomes`, aceita texto novo), validade (opcional), observações, arquivo.
- **Detalhe/histórico (diálogo ou página):** dados, editar nome/observações/validade, versões
  (data de envio, validade, quem enviou, abrir, remover se houver mais de uma), excluir (admin).
- **Nova versão (diálogo):** arquivo + validade.
- **Imóvel (editar) e pessoa (editar):** seção "Documentos" (componente `DocumentosDoVinculo`)
  com os documentos do dono, situação, abrir, nova versão e "Novo documento" já com o dono.
- **Painel:** card "Documentos vencidos (N) · vencem em 30 dias (M)" → tela Documentos filtrada.

### 5. Testes

- Backend, integração por use case (padrão do projeto, `companyUuid` e prefixo de uuid próprios,
  limpeza no `afterAll`, storage falso): dono exatamente um (os dois / nenhum → 400); dono de
  outra empresa → 404; incluir grava documento + versão; nova versão vira a atual e a validade
  vale a nova; situação nas fronteiras (`hoje − 1` vencido, `hoje` e `hoje + 29` vence em breve,
  `hoje + 30` em dia, nula sem validade); remover a única versão → 409; remover a atual devolve a
  anterior; editar validade mexe só na versão atual; excluir documento (admin) some da lista;
  arquivo inválido / grande → 400 e não grava; bloqueio de excluir pessoa/imóvel com documentos;
  filtro por proprietário traz os da pessoa e os dos imóveis dela; painel conta vencidos e
  vencendo; isolamento entre empresas.
- Teste HTTP do controller (tenant/uuid do `req`, admin no DELETE, filtro de situação inválido).
- Testes usam o banco `kehila` em `kehila-database:5437`; nunca containers `flow-*`.
- Frontend: verificação manual no navegador.

### 6. Documentação

Atualizar `docs/backend/modulos/imoveis.md`, `docs/frontend/modulos/imoveis.md`,
`docs/frontend/arquitetura.md` (rota), `docs/pendencias.md` (arquivo órfão no bucket ao remover;
sem aviso por e-mail; sem documentos de contrato) e o status do item 9 no README.

## Decisões minhas (pode corrigir)

- Duas tabelas (documento + versões); versão atual = a mais recente, sem flag.
- Janela "vence em breve" de 30 dias.
- Nova versão não herda a validade da anterior.
- Validade editável só na versão atual (correção).
- Remover versão: qualquer interno, nunca a única; excluir documento: só admin.
- Pessoa/imóvel com documentos não pode ser excluído (como contas).
- Mesmos formatos, limite e armazenamento dos anexos das contas.
- Nome livre com sugestões dos nomes já usados na empresa.

## Deixado para o builder

- Estrutura de pastas e nomes dos use cases em `@modules/imoveis/documentos/` (seguir `contas/`).
- Se o detalhe do documento é diálogo ou página.
- Se o upload reaproveita `validarArquivoAnexo` importando de `contas/anexos` ou movendo para
  `imoveis/shared` (sem mudar o comportamento das contas).
