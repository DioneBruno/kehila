# Serviços em três níveis (Categoria → Grupo → Serviço) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pedido e perfil do prestador passam a apontar para **serviço** (nível 3 de Categoria → Grupo → Serviço), os avisos casam por serviço, o painel cadastra a árvore e a vitrine do app ganha busca + página da categoria.

**Architecture:** Duas tabelas novas (`servico_grupos`, `servico_servicos`) abaixo de `servico_categorias`; `servico_prestador_servicos` substitui `servico_prestador_categorias`; `servico_pedidos` ganha `servico_uuid` e mantém `categoria_uuid` preenchida a partir do serviço. Um módulo novo `@modules/servicos/arvore` concentra leitura da árvore (painel e pública) e o CRUD de grupo/serviço; pedidos, prestadores e avisos só trocam a chave de categoria para serviço.

**Tech Stack:** NestJS + SQL cru via `ConnectionHub` (TypeORM migrations), Jest (integração no Postgres), Vue 3 + Quasar (painel `frontend/` e PWA `app-servicos/`).

**Spec:** `docs/superpowers/specs/2026-12-18-servicos-niveis-design.md` (ler junto).

## Global Constraints

- Branch de trabalho: `claude/kehila-servicos-public-space-983730` (igual a `umtrampo` + o spec). Nada de push sem o dono pedir.
- **Banco dos testes:** só o banco `kehila` no container `kehila-database` (porta 5437; Redis `kehila-redis` 6378). Credenciais no `backend/.env` do checkout principal (`/home/dione/Projetos/kehila/backend/.env`, `DB_DEFAULT_HOST` = localhost a partir do host). **Nunca** containers `flow-*`, `start-*`, `one-*`. Migrations num banco do zero estão quebradas (não tentar).
- **A migration nova muda o banco compartilhado** e o `kehila-backend` em execução usa o código do checkout principal: depois de rodá-la, o backend em execução fica quebrado nas rotas de serviços até a `umtrampo` receber este código. **Antes de rodar a migration (Task 1, passo 4), pedir ok ao dono.**
- Node 22 para o app: `export PATH=/home/dione/.nvm/versions/node/v22.22.3/bin:$PATH`.
- Limites: até **300** serviços por prestador (conta só visíveis); cidades até 50; nome de grupo/serviço 1..80 caracteres.
- Mensagens (copiar exatamente): "Serviço inválido", "Escolha ao menos um serviço", "Escolha no máximo 300 serviços", "Grupo não encontrado", "Serviço não encontrado", "Já existe um grupo com este nome", "Já existe um serviço com este nome", "Categoria com grupos: exclua ou desative os grupos antes", "Grupo com serviços: exclua ou desative os serviços antes", "Serviço em uso: desative em vez de excluir", "Nome do grupo deve ter entre 1 e 80 caracteres", "Nome do serviço deve ter entre 1 e 80 caracteres".
- Texto dos avisos: "novo pedido de {serviço} em {bairro}" (troca a categoria pelo serviço nos templates atuais).
- **Visível** = serviço, grupo e categoria com ativo/ativa = true e `deleted_at IS NULL`.
- Grupo e serviço não mudam de pai (PATCH não aceita `categoriaUuid`/`grupoUuid`).
- Cada task termina com `npx tsc --noEmit --incremental false` (backend) ou `npx vue-tsc --noEmit` (app/painel) limpo, mais os testes citados.

## Review Focus

1. Prestador com marcação num serviço que foi desativado salva o perfil sem erro e, ao reativar, volta a tê-lo (Task 4: teste `preserva marcação oculta`).
2. Serviço novo num grupo em que o prestador tem só parte dos serviços **não** o liga; grupo sem serviços visíveis não liga ninguém (Task 2: testes de auto-ligação).
3. Categoria ativa com grupo inativo: os serviços desse grupo somem da árvore pública e não aceitam pedido (Task 2 e Task 3).
4. Link antigo `pedidos/novo?categoria=` ou `?servico=` com uuid oculto/inválido: novo pedido abre no passo 1 sem erro (Task 7).
5. Busca da vitrine com acento/maiúscula ("GELADEIRA", "eletrodomesticos") acha o serviço e, pelo nome do grupo/categoria, lista os serviços dele (Task 6: teste da função de busca).

---

### Task 1: Migration, fixture de teste e suítes existentes no novo esquema

**Files:**
- Create: `backend/src/@infra/database/migrations/servicos/1793000002100-servico-arvore.migration.ts`
- Create: `backend/src/@modules/servicos/__test__/arvore.fixture.ts`
- Modify: `backend/src/@modules/servicos/__test__/schema.db.test.ts` e todo teste que insere em `servico_pedidos` ou `servico_prestador_categorias` (lista: `grep -rln "INSERT INTO servico_pedidos\|servico_prestador_categorias" backend/src --include=*.test.ts`)

**Interfaces:**
- Produces: tabelas `servico_grupos(uuid, company_uuid, categoria_uuid, nome, ordem smallint default 0, ativo bool default true, created_at, updated_at, deleted_at)`, `servico_servicos(… grupo_uuid …)`, `servico_prestador_servicos(uuid, company_uuid, prestador_uuid, servico_uuid, timestamps, deleted_at)`; `servico_pedidos.servico_uuid uuid NOT NULL REFERENCES servico_servicos`.
- Produces: `criarArvore(company: string, opts?: { servicos?: number }): Promise<{ categoriaUuid: string; grupoUuid: string; servicosUuids: string[] }>` em `arvore.fixture.ts` (insere categoria, um grupo e N serviços — padrão 1 — via `dataSource.query`).

- [ ] **Step 1:** Em `schema.db.test.ts`, adicionar testes: `servico_pedidos` sem `servico_uuid` falha (NOT NULL); índice único de nome de grupo por categoria (`lower(nome)` entre não excluídos) recusa duplicata; idem serviço por grupo; `servico_prestador_categorias` não existe (`to_regclass` null). Trocar `servico_prestador_categorias` por `servico_prestador_servicos` na lista de limpeza.
- [ ] **Step 2:** Rodar `cd backend && npx jest src/@modules/servicos/__test__/schema.db.test.ts` → FAIL (tabelas não existem).
- [ ] **Step 3:** Escrever a migration `MigrationServicoArvore1793000002100`. `up`: primeiro `SELECT EXISTS(SELECT 1 FROM servico_pedidos) OR EXISTS(SELECT 1 FROM servico_prestador_categorias WHERE deleted_at IS NULL)` → se true, `throw new Error("servico-arvore: há pedidos ou prestadores ligados a categorias; mapeie para serviços antes de migrar")`. Depois cria as três tabelas (padrão de `1793000000700`: `company_uuid` com FK `auth_companies ON DELETE CASCADE`), índices únicos `(categoria_uuid, lower(nome)) WHERE deleted_at IS NULL` e `(grupo_uuid, lower(nome)) WHERE deleted_at IS NULL`, `UQ (prestador_uuid, servico_uuid) WHERE deleted_at IS NULL`, `IDX servico_prestador_servicos(servico_uuid)`, adiciona `servico_pedidos.servico_uuid` NOT NULL + índice, e `DROP TABLE servico_prestador_categorias`. `down`: o inverso (recria `servico_prestador_categorias` como em `1793000000700`).
- [ ] **Step 4:** **Pedir ok ao dono** (ver Global Constraints) e rodar `cd backend && npm run migration:run-dev` com as variáveis do `.env` do checkout principal. Esperado: migration aplicada sem erro.
- [ ] **Step 5:** Criar `arvore.fixture.ts` e atualizar cada teste listado: pedidos inseridos passam a receber `servico_uuid` (e `categoria_uuid` da mesma árvore) via `criarArvore`; ligações de prestador passam para `servico_prestador_servicos`; listas de limpeza incluem `servico_prestador_servicos`, `servico_servicos`, `servico_grupos` (antes de `servico_categorias`). Onde o teste chama usecases com `categoriaUuid`/`categoriasUuids`, deixar para as Tasks 3/4 (essas suítes podem falhar até lá; anotar quais).
- [ ] **Step 6:** Rodar `npx jest src/@modules/servicos/__test__/schema.db.test.ts` → PASS; `npx tsc --noEmit --incremental false` limpo.
- [ ] **Step 7:** Commit `feat(servicos): tabelas de grupo, serviço e serviços do prestador`.

### Task 2: Módulo `arvore` — leitura da árvore e CRUD de grupo/serviço (com auto-ligação)

**Files:**
- Create: `backend/src/@modules/servicos/arvore/arvore.repository.ts`, `arvore.usecases.ts`, `__test__/arvore.test.ts`
- Modify: `backend/src/@modules/servicos/categorias/categorias.repository.ts` (`deletar` recusa categoria com grupo não excluído: 409 "Categoria com grupos: exclua ou desative os grupos antes"; a checagem de uso em pedido continua)
- Modify: `backend/src/@modules/servicos/config/configServicos.ts` (`categoriasPublicas` passa a devolver a árvore pública)

**Interfaces:**
- Produces (tipos em `arvore.repository.ts`):
  - `ServicoNo = { uuid: string; nome: string; ordem: number; ativo: boolean }`
  - `GrupoNo = { uuid: string; nome: string; ordem: number; ativo: boolean; servicos: ServicoNo[] }`
  - `CategoriaNo = CategoriaComImagem & { grupos: GrupoNo[] }` (painel)
  - `CategoriaPublicaNo = { uuid; nome; icone: string | null; imagemUrl: string | null; grupos: { uuid; nome; servicos: { uuid; nome }[] }[] }`
- Produces (`ArvoreRepository`): `arvore(companyUuid, somenteVisiveis: boolean)`, `incluirGrupo(companyUuid, categoriaUuid, dados)`, `alterarGrupo(companyUuid, uuid, dados)`, `deletarGrupo(companyUuid, uuid)`, `incluirServico(companyUuid, grupoUuid, dados): Promise<{ uuid: string; ligados: number }>`, `alterarServico`, `deletarServico`, `servicoVisivel(companyUuid, uuid): Promise<{ nome: string; categoriaUuid: string } | null>`, `contarVisiveis(companyUuid, uuids: string[]): Promise<number>`. `dados = { nome: string; ordem: number; ativo: boolean }`.
- Produces (usecases): `ArvorePainelUsecase.execute(companyUuid): Promise<CategoriaNo[]>`, `ArvorePublicaUsecase.execute(companyUuid): Promise<CategoriaPublicaNo[]>`, `IncluirGrupoUsecase`, `AlterarGrupoUsecase`, `DeletarGrupoUsecase`, `IncluirServicoUsecase`, `AlterarServicoUsecase`, `DeletarServicoUsecase` (entrada `{ companyUuid, uuid?, categoriaUuid?/grupoUuid?, nome?, ordem?, ativo? }`, mesma validação/forma das de categoria).

- [ ] **Step 1: testes** em `arvore.test.ts` (empresas A e B como em `categorias.test.ts`):
  - `arvore pública só com visíveis`: categoria ativa com grupo ativo (serviço ativo + serviço inativo) e grupo inativo (serviço ativo) → um grupo, um serviço; categoria sem serviço visível não aparece; ordenação `ordem, nome` em cada nível.
  - `arvore do painel traz inativos`.
  - `grupo: nome duplicado na mesma categoria → 409 "Já existe um grupo com este nome"`; mesmo nome em outra categoria → ok; categoria de outra empresa → 404.
  - `serviço: nome 81 caracteres → 400 "Nome do serviço deve ter entre 1 e 80 caracteres"`.
  - `excluir grupo com serviço → 409`, `excluir serviço com pedido → 409 "Serviço em uso: desative em vez de excluir"`, idem com prestador ligado; `excluir categoria com grupo → 409`.
  - Auto-ligação: prestador P1 com os 2 serviços visíveis do grupo, P2 com só 1, P3 com nenhum; incluir serviço novo → só P1 ligado (`ligados === 1`). Grupo sem serviços visíveis → `ligados === 0`. Serviço oculto de P1 no grupo não conta (P1 com os 2 visíveis + 0 do oculto continua ligado). P1 com 300 visíveis → não ligado.
- [ ] **Step 2:** `npx jest src/@modules/servicos/arvore` → FAIL.
- [ ] **Step 3:** Implementar repository e usecases. `arvore()` em 3 consultas (categorias com imagem, grupos, serviços da empresa) montadas em memória. Auto-ligação dentro da mesma transação do INSERT do serviço: prestadores com `count(serviços visíveis do grupo marcados) = count(serviços visíveis do grupo, excluindo o novo) > 0` e total de visíveis < 300. Exclusões em transação com `FOR UPDATE`, como `CategoriasRepository.deletar`.
- [ ] **Step 4:** Trocar `ConfigServicos.categoriasPublicas` para usar `ArvorePublicaUsecase` (ou o repository) e devolver `CategoriaPublicaNo[]`; ajustar `categorias.test.ts`/`publico.controller.test.ts` para a nova forma.
- [ ] **Step 5:** `npx jest src/@modules/servicos/arvore src/@modules/servicos/categorias src/http/servicos/__test__/publico.controller.test.ts` → PASS; tsc limpo.
- [ ] **Step 6:** Commit `feat(servicos): árvore de categorias, grupos e serviços`.

### Task 3: Pedido por serviço e avisos por serviço

**Files:**
- Modify: `backend/src/@modules/servicos/pedidos/criarPedido.usecase.ts`, `pedidos.repository.ts`, `elegiveis.ts`, `painelPedidos.repository.ts`, `painelPedidos.usecases.ts`
- Modify: `backend/src/@modules/servicos/avisos/avisos.repository.ts`, `templates.ts`, `enviarAvisos.usecase.ts`
- Test: `pedidos/__test__/pedidos.test.ts`, `pedidosPrestador.test.ts`, `contratacao.test.ts`, `avisos/__test__/avisos.test.ts`

**Interfaces:**
- Consumes: `ArvoreRepository.servicoVisivel` (Task 2).
- Produces: corpo `POST /pedidos` com `servicoUuid` (no lugar de `categoriaUuid`); `NovoPedido.servicoUuid` + `categoriaUuid` (derivada); `PedidoParaAvisos.servicoUuid` (no lugar de `categoriaUuid`); `DadosAviso.servico` (no lugar de `categoria`).
- Produces (respostas): onde hoje sai `categoriaNome`/`categoria` (string), passa a sair também `servicoUuid` + `servicoNome` (cliente) ou `servico` (string, prestador). Painel: `servico: { uuid, nome }` ao lado de `categoria`; filtro `?servico=<uuid>` além de `?categoria=`.

- [ ] **Step 1: testes:** criar pedido com serviço visível → `servico_uuid` e `categoria_uuid` gravados e `titulo` padrão = nome do serviço; serviço inativo, de grupo inativo, de categoria inativa, de outra empresa ou uuid inválido → 400 "Serviço inválido"; `categoriaUuid` no corpo sem `servicoUuid` → 400 "Serviço inválido". Avisos: prestador com o serviço + cidade recebe; com outro serviço do mesmo grupo não recebe; texto "novo pedido de Geladeira em Centro". Painel: filtro por `servico` e por `categoria`.
- [ ] **Step 2:** rodar as suítes listadas → FAIL.
- [ ] **Step 3:** Implementar (troca `nomeCategoriaAtiva` por `servicoVisivel`; JOIN em `servico_servicos s ON s.uuid = p.servico_uuid` onde precisa do nome; `gerarAvisos` usa `servico_prestador_servicos` e `$3 = servicoUuid`; `avisos.repository` lê `s.nome AS servico`).
- [ ] **Step 4:** suítes → PASS; tsc limpo.
- [ ] **Step 5:** Commit `feat(servicos): pedido e avisos por serviço`.

### Task 4: Perfil do prestador por serviço (com marcações ocultas preservadas)

**Files:**
- Modify: `backend/src/@modules/servicos/prestadores/prestadores.usecases.ts`, `prestadores.repository.ts`, `backend/src/@modules/servicos/pessoas/pessoas.repository.ts` (perfil devolvido ao app)
- Test: `prestadores/__test__/prestadores.test.ts`, `backend/src/http/servicos/__test__/prestadores.http.test.ts`

**Interfaces:**
- Consumes: `ArvoreRepository.contarVisiveis` (Task 2).
- Produces: `PUT /prestador` com `servicosUuids: string[]` (1..300); `PerfilPrestadorDados.servicosUuids`; perfil do app e detalhe do painel com `servicos: { uuid, nome }[]` só visíveis (no lugar de `categorias`); filtro do painel `?servico=` e `?categoria=` (prestador que tem algum serviço daquela categoria).

- [ ] **Step 1: testes:** salvar com 0 → 400 "Escolha ao menos um serviço"; 301 → 400 "Escolha no máximo 300 serviços"; algum oculto/inexistente enviado → 400 "Serviço inválido"; `preserva marcação oculta`: prestador com S1 e S2, desativa o grupo de S2, salva com `[S1]` → S2 continua em `servico_prestador_servicos`, perfil devolve só S1; reativa → perfil devolve S1 e S2; remove S1 enviando `[S3]` → S1 sai, S2 fica. Filtros do painel por serviço e categoria.
- [ ] **Step 2:** → FAIL.
- [ ] **Step 3:** Implementar. Em `salvarPerfil`, o soft delete só atinge marcações **visíveis** que saíram (JOIN na cadeia visível); insere as novas. `MAX_ITENS_PERFIL` continua 50 para cidades; novo `MAX_SERVICOS_PERFIL = 300`.
- [ ] **Step 4:** → PASS; tsc limpo.
- [ ] **Step 5:** Commit `feat(servicos): prestador escolhe serviços`.

### Task 5: Rotas HTTP do painel e do módulo

**Files:**
- Modify: `backend/src/http/servicos/painelCadastros.controller.ts`, `servicos.module.ts`
- Test: `backend/src/http/servicos/__test__/painel.http.test.ts`, `backend/src/@modules/servicos/__test__/painel.test.ts`

**Interfaces:**
- Consumes: usecases da Task 2.
- Produces: `GET /servicos/painel/categorias` → `{ success, data: CategoriaNo[] }`; `POST /servicos/painel/grupos` `{ categoriaUuid, nome, ordem?, ativo? }` → 201 `{ success, data: { uuid } }`; `PATCH /servicos/painel/grupos/:uuid` `{ nome?, ordem?, ativo? }`; `DELETE /servicos/painel/grupos/:uuid` (só admin, como categoria); idem `/servicos/painel/servicos` com `grupoUuid`. `POST /servicos` devolve `{ uuid, ligados }`.

- [ ] **Step 1: testes HTTP** no padrão de `painel.http.test.ts`: criar grupo e serviço, listar árvore, PATCH ignora `categoriaUuid`, DELETE sem admin → 403.
- [ ] **Step 2:** → FAIL. **Step 3:** controllers + providers. **Step 4:** → PASS; `npx jest src/@modules/servicos src/http/servicos` inteiro → PASS; tsc limpo.
- [ ] **Step 5:** Commit `feat(servicos): rotas do painel para grupos e serviços`.

### Task 6: App — árvore, busca, vitrine e página da categoria

**Files:**
- Modify: `app-servicos/src/@modules/servicos/categoria.http.ts` (tipos `CategoriaPublica`, `GrupoPublico`, `ServicoPublico`; `listar(): Promise<CategoriaPublica[]>`)
- Create: `app-servicos/src/@modules/servicos/buscaServicos.ts`
- Create: `app-servicos/src/components/BuscaServicos.vue`, `app-servicos/src/pages/vitrineCategoria.vue`
- Modify: `app-servicos/src/pages/vitrine.vue`, `app-servicos/src/router/routes.ts`

**Interfaces:**
- Produces: `buscarServicos(arvore: CategoriaPublica[], termo: string): ResultadoBusca[]` com `ResultadoBusca = { servicoUuid: string; servicoNome: string; caminho: string /* "Categoria › Grupo" */ }` — normaliza acento/maiúscula; casa no nome do serviço, do grupo ou da categoria (casar grupo/categoria inclui todos os serviços dele); ordem: casamentos pelo nome do serviço primeiro, depois a ordem da árvore; termo com menos de 2 caracteres → `[]`.
- Produces: `<busca-servicos :arvore @escolher="(servicoUuid: string) => void" />` (campo grande + lista de resultados).
- Produces: rota pública `vitrine-categoria` em `/servicos/:categoriaUuid` (filha do `VitrineLayout`, `meta.publica`, `props: true`).
- Produces: destino de pedido `pedidos/novo?servico=<uuid>` (via `destino.definir` + push `entrar`, como hoje).

- [ ] **Step 1:** O app não tem runner de testes; validar `buscarServicos` com um script descartável `node --experimental-strip-types` no scratchpad, cobrindo: "GELADEIRA" acha "Geladeira e freezer"; "eletrodomesticos" lista todos do grupo "Eletrodomésticos"; "a" → `[]`; termo sem resultado → `[]`.
- [ ] **Step 2:** Implementar `buscaServicos.ts`, `BuscaServicos.vue`, a vitrine (busca em destaque no topo, grade de categorias que navega para `vitrine-categoria`, mantém "Quero trabalhar" e botão fixo) e `vitrineCategoria.vue` (voltar, nome/ícone, um bloco por grupo com serviços em `q-chip` clicáveis; categoria inexistente → mensagem "Categoria não encontrada" e link para a vitrine).
- [ ] **Step 3:** `npx vue-tsc --noEmit` e eslint dos arquivos → limpos.
- [ ] **Step 4:** Commit `feat(app-servicos): vitrine com busca e página da categoria`.

### Task 7: App — novo pedido, telas de pedido e perfil do prestador

**Files:**
- Modify: `app-servicos/src/pages/cliente/novoPedido.vue`, `app-servicos/src/@modules/servicos/pedido.http.ts`, `prestador.http.ts`, `app-servicos/src/@modules/http/servicos.http.ts`
- Modify: `app-servicos/src/pages/cliente/meusPedidos.vue`, `pedido.vue`, `app-servicos/src/pages/prestador/pedidoDisponivel.vue`, `pedidosParaMim.vue`, `trabalhos.vue`
- Modify: `app-servicos/src/pages/prestador/queroTrabalhar.vue`
- Create: `app-servicos/src/components/SeletorServicos.vue`

**Interfaces:**
- Consumes: `categoriaHttp.listar`, `BuscaServicos.vue` (Task 6); API das Tasks 3/4.
- Produces: `<seletor-servicos :arvore v-model="servicosUuids: string[]" />` — categoria em `q-expansion-item` com checkbox tri-estado (marca/desmarca todos abaixo), grupo com checkbox tri-estado, serviços com checkbox; contador "N serviços escolhidos".

- [ ] **Step 1:** Novo pedido, passo 1: `BuscaServicos` + grade de categorias → lista de grupos/serviços da categoria escolhida (sem sair da página); escolher serviço → passo 2. `?servico=<uuid>` visível → passo 2; uuid oculto/inválido ou `?categoria=` antigo → fica no passo 1 sem erro. Envio com `servicoUuid`.
- [ ] **Step 2:** Telas de pedido mostram o nome do serviço onde hoje mostram a categoria.
- [ ] **Step 3:** `queroTrabalhar.vue` usa `SeletorServicos` e envia `servicosUuids`; erro local "Escolha ao menos um serviço".
- [ ] **Step 4:** `npx vue-tsc --noEmit` + eslint → limpos. Commit `feat(app-servicos): pedido e perfil do prestador por serviço`.

### Task 8: Painel — árvore de categorias, grupos e serviços

**Files:**
- Modify: `frontend/src/@modules/servicos/categoria.http.ts` (tipos da árvore; `incluirGrupo/alterarGrupo/excluirGrupo/incluirServico/alterarServico/excluirServico`), `frontend/src/pages/servicos/servicos.service.ts`, `frontend/src/pages/servicos/categoriaListar.vue`
- Modify: `frontend/src/@modules/servicos/pedido.http.ts`, `prestador.http.ts`, `pedidoListar.vue`, `pedidoDetalhe.vue`, `prestadorListar.vue`, `prestadorDetalhe.vue`

**Interfaces:**
- Consumes: rotas da Task 5 e respostas das Tasks 3/4.

- [ ] **Step 1:** `categoriaListar.vue` vira árvore (`q-tree` ou expansões no padrão da tela atual): categoria com o diálogo atual (nome, ícone, imagem, ordem, ativa); botões "Novo grupo" na categoria e "Novo serviço" no grupo; diálogo simples (nome, ordem, ativo) para grupo e serviço; excluir com confirmação; inativos com marca visual. Ao criar serviço, se `ligados > 0`, notificar "Serviço criado e incluído para N prestadores".
- [ ] **Step 2:** Filtros de pedidos/prestadores: seletor de categoria a partir da árvore e seletor de serviço; detalhes mostram serviço(s).
- [ ] **Step 3:** `cd frontend && npx vue-tsc --noEmit` (ou o type-check do projeto) + eslint dos arquivos → limpos. Commit `feat(painel-servicos): cadastro de grupos e serviços`.

### Task 9: Documentação e verificação ponta a ponta

**Files:**
- Modify: `docs/backend/modulos/servicos.md` (tabelas, migration `1793000002100`, rotas, regras de visível/auto-ligação/marcação oculta, limite 300), `docs/frontend/modulos/servicos.md` (vitrine, página da categoria, novo pedido, perfil, painel)

- [ ] **Step 1:** Atualizar as duas docs.
- [ ] **Step 2:** `cd backend && npx jest src/@modules/servicos src/http/servicos` → PASS (todas); tsc limpo.
- [ ] **Step 3:** Subir o backend **desta worktree** numa porta livre (não mexer no `kehila-backend`) e o app em 9101 com domínio temporário (como na vitrine anterior; remover a linha de domínio no fim). No painel, cadastrar Assistência técnica › Eletrodomésticos › Geladeira/Fogão. No app: busca "geladeira", página da categoria, toque no serviço → entrar com o aviso, destino `pedidos/novo?servico=…`. Conferir console sem erros.
- [ ] **Step 4:** Commit `docs(servicos): três níveis`.
