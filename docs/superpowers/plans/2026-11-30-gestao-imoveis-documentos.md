# Documentos do imóvel e da pessoa (arquivo e validade) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guardar qualquer documento de um imóvel ou de uma pessoa, com versões e validade opcional, e mostrar o que venceu ou vai vencer.

**Architecture:** Tabelas `imovel_documentos` (dono = imóvel ou pessoa) e `imovel_documento_versoes`; regras puras em `documentos/documento.entity.ts`; use cases com transação e `FOR UPDATE`; leituras no `ImoveisQuery`; rotas em `http/imoveis/documentos.controller.ts`. Upload reaproveita `validarArquivoAnexo`/`ANEXO_TAMANHO_MAXIMO` de `contas/anexos/anexosConta.ts` e o `ArquivoGrandeInterceptor` de `contas.controller.ts`. Frontend segue a receita do módulo.

**Tech Stack:** NestJS 11, SQL cru (`manager.query`), PostgreSQL 17, Jest (integração com banco); Quasar 2 + Vue 3 + TypeScript.

**Spec:** `docs/superpowers/specs/2026-11-30-gestao-imoveis-documentos-design.md`

## Global Constraints

- `company_uuid` sempre de `req.companyUuid`; todo SQL filtra por `company_uuid` e `deleted_at IS NULL`; UUID de rota/query/corpo passa por `garantirUuid(valor, mensagem404)`.
- Resposta `{ success, data, meta }`; paginação `pagina` (padrão 1) / `porPagina` (padrão 20, máx. 100).
- Erros com `ApiError(mensagem, status)`; mensagens exatamente as da tabela abaixo.
- Datas `YYYY-MM-DD` validadas com `validarData` (`contratos/contrato.entity.ts`); `hoje` = `ApiDate.now("YYYY-MM-DD")` no controller, passado como parâmetro.
- Arquivo: PDF/PNG/JPG até 10 MB conferido pelos bytes (`validarArquivoAnexo`); caminho `empresas/<company>/imoveis/documentos/<documento>/<versao>.<ext>`; envia ao bucket e depois grava; URL assinada de 300 s.
- "Vence em breve" = validade entre `hoje` e `hoje + 29`; vencido = `validade < hoje`.
- Exclusão de documento: soft delete, só admin (`exigirAdmin(req)`).
- Migrations em `backend/src/@infra/database/migrations/imoveis/`, timestamps `1792000001000` e `1792000001100`.
- Testes de backend contra o banco `kehila` em `localhost:5437`; **nunca** containers `flow-*`; cada suíte com `companyUuid` e prefixo de uuid próprios, limpeza no `afterAll`, storage falso em memória.
- Frontend: `vue-tsc` (Node `/home/dione/.nvm/versions/node/v22.22.3/bin`) sem erros (baseline 0); `npm run lint` limpo.
- Nunca usar `git stash`. Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

### Mensagens (verbatim, em `documento.entity.ts` salvo indicação)

| Constante | Texto | Status |
|---|---|---|
| `MSG_DOCUMENTO_NAO_ENCONTRADO` | Documento não encontrado | 404 |
| `MSG_VERSAO_NAO_ENCONTRADA` | Versão não encontrada | 404 |
| `MSG_INFORME_DONO` | Informe o imóvel ou a pessoa do documento | 400 |
| `MSG_DONO_UNICO` | O documento é de um imóvel ou de uma pessoa, não dos dois | 400 |
| `MSG_INFORME_NOME_DOCUMENTO` | Informe o nome do documento | 400 |
| `MSG_NOME_DOCUMENTO_LONGO` | O nome do documento deve ter até 120 caracteres | 400 |
| `MSG_VALIDADE_INVALIDA` | Validade inválida | 400 |
| `MSG_UNICA_VERSAO` | Não é possível remover a única versão: exclua o documento | 409 |
| `MSG_SITUACAO_DOCUMENTO_INVALIDA` | Situação inválida | 400 |
| `MSG_PESSOA_COM_DOCUMENTOS` | Não é possível excluir: há documentos desta pessoa | 409 |
| `MSG_IMOVEL_COM_DOCUMENTOS` | Não é possível excluir imóvel com documentos | 409 |
| `MSG_IMOVEL_NAO_ENCONTRADO` (já existe em `contrato.entity.ts`) | Imóvel não encontrado | 404 |
| `MSG_PESSOA_NAO_ENCONTRADA` (nova; o texto já é usado solto em `pessoas/`) | Pessoa não encontrada | 404 |
| `MSG_ENVIE_ARQUIVO`, `MSG_ARQUIVO_GRANDE`, `MSG_FORMATO_ANEXO` (já existem em `conta.entity.ts`) | — | 400 |

## Review Focus

1. **Fronteira da validade**: validade ontem = vencido; hoje e hoje+29 = vence em breve; hoje+30 = em dia — teste na Task 1 (puro) e Task 3 (SQL igual ao TS).
2. **Remover a versão atual** faz a anterior voltar a valer (situação e validade mudam) — teste na Task 2/3.
3. **Upload falho não deixa documento sem versão**: arquivo inválido no incluir não grava documento nenhum — teste na Task 2.
4. **Filtro por proprietário** traz os documentos da pessoa e dos imóveis dela, e não os de outro proprietário — teste na Task 3.
5. **Corrida incluir documento × excluir imóvel** termina com uma das duas falhando limpo (409/404) — teste na Task 2.

---

### Task 1: Migrations, tipos e regras puras

**Files:**
- Create: `backend/src/@infra/database/migrations/imoveis/1792000001000-create-imovel_documentos.migration.ts`, `1792000001100-create-imovel_documento_versoes.migration.ts`
- Modify: `backend/src/@modules/imoveis/shared/imoveis.tipos.ts`
- Create: `backend/src/@modules/imoveis/documentos/documento.entity.ts`
- Test: `backend/src/@modules/imoveis/documentos/__test__/documento.entity.test.ts` (sem banco)

**Interfaces:**
- Produces (`imoveis.tipos.ts`): `DocumentoSituacao = "vencido" | "vence_em_breve" | "em_dia" | "sem_validade"`, `DOCUMENTO_SITUACOES`.
- Produces (`documento.entity.ts`): as `MSG_*` novas e
  - `type DadosDocumento = { imovelUuid: string | null; pessoaUuid: string | null; nome: string; validade: string | null; observacoes: string | null }`
  - `validarDadosDocumento(input: Record<string, unknown>): DadosDocumento` — dono exatamente um (nenhum → `MSG_INFORME_DONO`; os dois → `MSG_DONO_UNICO`; uuid malformado → 404 com a mensagem do imóvel/pessoa), nome (trim; vazio → `MSG_INFORME_NOME_DOCUMENTO`; > 120 → `MSG_NOME_DOCUMENTO_LONGO`), validade opcional (`MSG_VALIDADE_INVALIDA`), observações com `textoOpcional`.
  - `validarNome(valor: unknown): string`, `validarValidade(valor: unknown): string | null` (vazio/null/undefined → null).
  - `situacaoDocumento(validade: string | null, hoje: string): DocumentoSituacao`
  - `somarDias(data: string, dias: number): string`
- [ ] **Step 1: Testes**

```ts
describe("validarDadosDocumento", () => {
  it("aceita imóvel com nome e sem validade", ...);           // pessoaUuid null, validade null
  it("sem dono -> MSG_INFORME_DONO", ...);
  it("imóvel e pessoa -> MSG_DONO_UNICO", ...);
  it("nome '   ' -> MSG_INFORME_NOME_DOCUMENTO; 121 chars -> MSG_NOME_DOCUMENTO_LONGO; 120 ok", ...);
  it("validade '2026-02-30' -> MSG_VALIDADE_INVALIDA; '' -> null", ...);
  it("uuid de imóvel malformado -> 404", ...);
});
describe("situacaoDocumento (hoje 2026-11-30)", () => {
  it("null -> sem_validade", ...);
  it("2026-11-29 -> vencido", ...);
  it("2026-11-30 e 2026-12-29 -> vence_em_breve", ...);
  it("2026-12-30 -> em_dia", ...);
});
```

- [ ] **Step 2: Rodar e ver falhar** — `cd backend && npx jest src/@modules/imoveis/documentos/__test__/documento.entity.test.ts`.
- [ ] **Step 3: Implementar tipos e entidade.**
- [ ] **Step 4: Migrations** exatamente como a seção 1 do spec (CHECK de dono único; índices parciais `IDX_imovel_documentos_imovel_uuid`, `IDX_imovel_documentos_pessoa_uuid`, `IDX_imovel_documentos_company_nome`, `IDX_imovel_documento_versoes_documento`); padrão de `1792000000500`; `down` com `DROP TABLE IF EXISTS` (versões antes).
- [ ] **Step 5: Verificar** — testes PASS; `npm run migration:run`; revert ×2 e run de novo; `npm run build`.
- [ ] **Step 6: Commit** — `Adiciona tabelas e regras dos documentos do imóvel`.

---

### Task 2: Incluir, nova versão, editar, remover versão, excluir; bloqueios

**Files:**
- Create: `backend/src/@modules/imoveis/documentos/documentos.repository.ts`, `documentos.usecases.ts` (um arquivo de use cases no estilo de `contas/anexos/anexosConta.ts`)
- Modify: `backend/src/@modules/imoveis/pessoas/deletarPessoa/deletarPessoaRepository.ts`, `backend/src/@modules/imoveis/imoveis/deletarImovel/deletarImovelRepository.ts`
- Test: `backend/src/@modules/imoveis/documentos/__test__/documentos.test.ts`, `pessoas/__test__/pessoas.test.ts`, `imoveis/__test__/imoveis.test.ts`

**Interfaces:**
- Consumes: Task 1; `validarArquivoAnexo` (`contas/anexos/anexosConta.ts`); `StorageInterface`.
- Produces:
  - `IncluirDocumentoUsecase(repo, storage).execute({ companyUuid; userUuid?: string | null; buffer: unknown; nomeArquivo?: string } & Record<string, unknown>): Promise<{ uuid: string }>` — valida dados e arquivo **antes** de enviar; numa transação trava o dono (`FOR UPDATE`, 404 se não existe na empresa), envia ao bucket, grava documento + versão.
  - `NovaVersaoDocumentoUsecase(repo, storage).execute({ companyUuid; userUuid?; documentoUuid; buffer; nomeArquivo?; validade? }): Promise<{ uuid: string }>` — trava o documento (404), envia, grava versão.
  - `AlterarDocumentoUsecase(repo).execute({ companyUuid; documentoUuid } & Record<string, unknown>): Promise<void>` — `nome`, `observacoes` no documento; `validade` (se a chave vier) na versão atual; ignora o resto.
  - `RemoverVersaoDocumentoUsecase(repo).execute({ companyUuid; documentoUuid; versaoUuid }): Promise<void>` — trava o documento; 404 se a versão não é dele; única versão → 409 `MSG_UNICA_VERSAO`.
  - `DeletarDocumentoUsecase(repo).execute({ companyUuid; documentoUuid }): Promise<void>` — soft delete do documento e versões.
  - `UrlVersaoDocumentoUsecase(repo, storage).execute({ companyUuid; documentoUuid; versaoUuid }): Promise<{ url: string; nomeArquivo: string }>`.
  - `DeletarPessoaRepository`/`DeletarImovelRepository`: após a checagem de contas, `EXISTS` em `imovel_documentos` não excluídos do dono → 409 `MSG_PESSOA_COM_DOCUMENTOS` / `MSG_IMOVEL_COM_DOCUMENTOS`.
- [ ] **Step 1: Testes de integração** (storage falso que guarda `upload` em memória e devolve `url-fake:<path>`; PDF mínimo `Buffer.from("%PDF-1.4 ...")`):
  - `inclui documento de imóvel: grava documento, uma versão e envia ao caminho empresas/<c>/imoveis/documentos/<doc>/<versao>.pdf`
  - `inclui documento de pessoa com validade`
  - `dono de outra empresa -> 404 e nada enviado ao storage`
  - `arquivo de texto -> MSG_FORMATO_ANEXO e nenhum documento gravado`
  - `nova versão grava segunda versão com a validade nova (não herda)`
  - `alterar validade muda só a versão atual`
  - `remover a única versão -> 409; remover a atual com duas -> sobra a anterior`
  - `versão de outro documento -> 404`
  - `excluir documento marca documento e versões como excluídos`
  - `excluir pessoa com documento -> 409 MSG_PESSOA_COM_DOCUMENTOS` (em `pessoas.test.ts`)
  - `excluir imóvel com documento -> 409 MSG_IMOVEL_COM_DOCUMENTOS` (em `imoveis.test.ts`)
  - `corrida: incluir documento e excluir imóvel em paralelo -> exatamente um sucesso` (`Promise.allSettled`)
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar `npx jest src/@modules/imoveis` e ver passar.**
- [ ] **Step 5: Commit** — `Inclui, versiona e exclui documentos; bloqueia exclusão com documentos`.

---

### Task 3: Leituras — lista, detalhe, nomes e painel

**Files:**
- Modify: `backend/src/@modules/imoveis/imoveis.query.ts`
- Test: `backend/src/@modules/imoveis/__test__/documentos.query.test.ts`, `__test__/painel.query.test.ts`

**Interfaces:**
- Consumes: Task 1 (`situacaoDocumento` como referência; a situação na SQL deve dar o mesmo resultado).
- Produces (em `ImoveisQuery`):
  - `DocumentoItem = { uuid; nome; observacoes; donoTipo: "imovel" | "pessoa"; imovelUuid; imovelIdentificacao; pessoaUuid; pessoaNome; proprietarioUuid; proprietarioNome; validade: string | null; situacao: DocumentoSituacao; versaoAtualUuid; nomeArquivo; enviadoEm: string; versoes: number; createdAt }` — `proprietario*` = dono do imóvel quando o dono é imóvel; a própria pessoa quando o dono é pessoa.
  - `ListarDocumentosFiltro = { imovelUuid?; pessoaUuid?; proprietarioUuid?; situacao?; busca?; pagina; porPagina }`
  - `listarDocumentos(companyUuid, filtro, hoje): Promise<{ data: DocumentoItem[]; total: number; vencidos: number; vencendo: number }>` — versão atual via `LATERAL (… ORDER BY created_at DESC, uuid DESC LIMIT 1)`; ordem: `vencido`, depois validade ASC NULLS LAST, depois nome; `proprietarioUuid` = `d.pessoa_uuid = $x OR i.proprietario_uuid = $x`; `busca` `ILIKE` (escapar `%_\`) em nome, identificação do imóvel e nome da pessoa; `vencidos`/`vencendo` contam o filtro inteiro.
  - `buscarDocumento(companyUuid, uuid, hoje): Promise<(DocumentoItem & { historico: { uuid; validade; nomeArquivo; contentType; tamanho: number; enviadoEm; enviadoPorNome: string | null }[] }) | null>`
  - `nomesDocumentos(companyUuid): Promise<string[]>` — distintos, mais usados primeiro, até 50.
  - `PainelImoveis` ganha `documentosVencidos: number` e `documentosVencendo: number`.
- [ ] **Step 1: Testes** (`HOJE = "2026-11-30"`):
  - `situação na lista nas fronteiras 2026-11-29 / 30 / 12-29 / 12-30 / null`
  - `situação usa a versão mais recente (versão antiga vencida, nova em dia -> em_dia)`
  - `filtro proprietário traz o documento da pessoa e o do imóvel dela, não o de outro proprietário`
  - `filtros imóvel, pessoa, situação e busca; meta vencidos/vencendo do filtro inteiro`
  - `documentos excluídos e de outra empresa não aparecem`
  - `buscarDocumento traz histórico mais recente primeiro, sem versões excluídas`
  - `nomesDocumentos devolve distintos por frequência`
  - `painel conta documentos vencidos e vencendo` (em `painel.query.test.ts`; atualizar o teste que compara o objeto inteiro)
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** — `Lista documentos, nomes usados e contadores no painel`.

---

### Task 4: Rotas HTTP

**Files:**
- Create: `backend/src/http/imoveis/documentos.controller.ts`
- Modify: `backend/src/http/imoveis/imoveis.module.ts`, `backend/src/http/middleware/__test__/modulo.middleware.test.ts`
- Test: `backend/src/http/imoveis/__test__/documentos.controller.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3; `ArquivoGrandeInterceptor` e o `FileInterceptor("arquivo", { limits: { fileSize: ANEXO_TAMANHO_MAXIMO + 1 }, defParamCharset: "utf8" })` como em `contas.controller.ts`; storage como os providers de contas.
- Produces: as rotas da seção 3 do spec com `@Controller("imoveis/documentos")`; `@Get("nomes")` antes de `@Get(":uuid")`; `situacao` fora de `DOCUMENTO_SITUACOES` → 400 `MSG_SITUACAO_DOCUMENTO_INVALIDA`; uuids de filtro com `garantirUuid`; 201 em `POST /` e `POST /:uuid/versoes`; 200 no resto; `DELETE /:uuid` com `exigirAdmin`; `userUuid` do `req`; `nomeArquivo` = `arquivo.originalname`.
- [ ] **Step 1: Testes do controller** — tenant e `userUuid` do `req` (corpo com `companyUuid` ignorado); `situacao=xyz` → 400; `DELETE` sem admin → 403; `nomes` responde lista; upload repassa `buffer` e `originalname`.
- [ ] **Step 2: Atualizar o teste da pilha de middlewares com `DocumentosController`; rodar e ver falhar.**
- [ ] **Step 3: Implementar controller e módulo.**
- [ ] **Step 4: Verificar** — `npx jest src/http src/@modules/imoveis` PASS; `npm run build` OK.
- [ ] **Step 5: Commit** — `Rotas dos documentos`.

---

### Task 5: Frontend — cliente HTTP, boot e service

**Files:**
- Create: `frontend/src/@modules/imoveis/documento.http.ts`
- Modify: `frontend/src/boot/imoveis.boot.ts` (`documentoHttp`), `frontend/src/@modules/imoveis/painel.http.ts` (`documentosVencidos`, `documentosVencendo`; ajustar o tipo `Chave` de `painel.vue` se o type-check exigir), `frontend/src/pages/imoveis/imoveis.service.ts`

**Interfaces:**
- Produces:
  - Tipos `Documento`, `DocumentoDetalhe`, `DocumentoVersao`, `ListarDocumentosFiltro`, `DocumentoInput` espelhando a Task 3 e as entradas da Task 2 (conferir com `documentos.controller.ts`).
  - `DocumentoHttp`: `listar(filtro)`, `buscar(uuid)`, `nomes()`, `incluir(input, arquivo: File)` (FormData), `alterar(uuid, input)`, `deletar(uuid)`, `novaVersao(uuid, arquivo: File, validade?)` (FormData), `urlVersao(uuid, versaoUuid)`, `removerVersao(uuid, versaoUuid)`.
  - Em `imoveis.service.ts`: `DOCUMENTO_SITUACOES` (`vencido` "Vencido" `negative`; `vence_em_breve` "Vence em breve" `warning`; `em_dia` "Em dia" `positive`; `sem_validade` "Sem validade" `grey`), `labelSituacaoDocumento`, `corSituacaoDocumento`; métodos do service no padrão existente (loading, notify, `null`/`false` em erro; confirmação em excluir documento e remover versão).
- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar** — `vue-tsc` 0 erros; `npm run lint`.
- [ ] **Step 3: Commit** — `Cliente HTTP e service dos documentos`.

---

### Task 6: Frontend — telas

**Files:**
- Create: `frontend/src/pages/imoveis/documentoListar.vue`, `documentoIncluirDialog.vue`, `documentoDetalheDialog.vue` (dados, editar, histórico, remover versão, excluir), `documentoVersaoDialog.vue`, `frontend/src/components/DocumentosDoVinculo.vue`
- Modify: `frontend/src/router/routes.ts` (`imoveis/documentos` → `imoveis.documentos`), `frontend/src/layouts/menu.ts` ("Documentos", ícone `folder_open`, `modulo: "imoveis"`, depois de Contas), `frontend/src/pages/imoveis/imovelEditar.vue` e `pessoaEditar.vue` (seção "Documentos" com `DocumentosDoVinculo`), `frontend/src/pages/imoveis/painel.vue` (card "Documentos vencidos (N) · vencem em 30 dias (M)" → `imoveis.documentos?situacao=vencido`)

**Interfaces:**
- Consumes: Task 5.
- Produces: `documentoIncluirDialog.vue` com props opcionais `imovelUuid`/`pessoaUuid` (dono fixo quando vier) e evento `incluido`; `documentoVersaoDialog.vue` (prop `documento`, evento `enviado`); `documentoDetalheDialog.vue` (prop `uuid`, eventos `alterado`/`excluido`); `DocumentosDoVinculo.vue` (props `imovelUuid?`/`pessoaUuid?`).
- Comportamento (spec seção 4): lista com cards vencidos/vencendo/total que aplicam o filtro de situação; filtros proprietário/imóvel/pessoa/situação/busca lidos da query string com chip removível; colunas documento, de (imóvel ou pessoa), validade, situação (com "vence em Nd" quando `vence_em_breve`); ações Abrir (URL assinada em nova aba), Nova versão, Detalhe. Incluir: escolher imóvel **ou** pessoa (toggle + select com busca), nome com sugestões de `nomes()` aceitando texto novo (`q-select` com `use-input`, `new-value-mode="add-unique"`), validade (`q-input type="date"`, opcional), observações, arquivo (`q-file`, `accept=".pdf,.png,.jpg,.jpeg"`, `max-file-size` 10 MB). Excluir documento só para admin (mesmo critério de `contaEditar.vue`).
- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Verificar** — `vue-tsc` 0 erros; `npm run lint`.
- [ ] **Step 3: Commit** — `Telas de documentos do imóvel e da pessoa`.

---

### Task 7: Documentação

**Files:**
- Modify: `docs/backend/modulos/imoveis.md` (tabelas, regras, rotas, mensagens, migrations 1000/1100), `docs/frontend/modulos/imoveis.md` (tela, diálogos, seções, painel), `docs/frontend/arquitetura.md` (rota), `docs/pendencias.md` (seção "Imóveis — documentos": arquivo órfão no bucket ao remover versão/excluir; sem aviso por e-mail; sem documentos de contrato; verificação no navegador pendente), `README.md` (item 9 do status do módulo Imóveis como feito)
- [ ] **Step 1: Escrever** (descrever o que foi construído, conferindo no código).
- [ ] **Step 2: Conferir links relativos.**
- [ ] **Step 3: Commit** — `Documenta os documentos do imóvel`.
