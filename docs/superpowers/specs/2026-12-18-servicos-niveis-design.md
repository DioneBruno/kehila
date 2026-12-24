# Serviços: Categoria → Grupo → Serviço, e vitrine com busca

Data: 2026-12-18 · Módulo: Serviços (UmTrampo) · Branch base: `untrampo`

## Intenção

Hoje o módulo tem um nível só (`servico_categorias`, ex.: "Diarista", "Pedreiro"). Inspirado no GetNinjas, o
dono quer organizar o que se pede em **três níveis — Categoria → Grupo → Serviço** (ex.: Assistência técnica →
Eletrodomésticos → Geladeira) por dois motivos:

1. o **cliente** acha o que precisa mais rápido na vitrine pública (sem login) e pede um serviço específico;
2. o **prestador** escolhe exatamente os serviços que faz, e os **avisos de pedido novo** chegam a quem faz
   aquele serviço (quem só conserta geladeira não recebe pedido de notebook).

Visual: próprio do UmTrampo (não copiar o GetNinjas).

## Objetivos

- Três níveis cadastrados pela equipe no painel.
- Pedido aponta para **um serviço**.
- Prestador marca **serviços**, com atalho "marcar todos" de uma categoria ou de um grupo.
- Elegibilidade dos avisos: prestador aprovado, com plano, que tem o **serviço** e a **cidade** do pedido.
- Vitrine pública (`/servicos`, já existe): **busca em destaque** + **grade de categorias**; tocar numa categoria
  abre a **página da categoria** com os grupos como seções e os serviços como chips; tocar num serviço segue
  o fluxo de login que já existe e cai no novo pedido com o serviço escolhido.

## Não objetivos

- "Mais pedidos"/serviços em destaque na vitrine.
- Imagem ou ícone em grupo e serviço (só a categoria tem, como hoje).
- Mover grupo para outra categoria ou serviço para outro grupo (só renomear, ordenar, ativar/desativar).
- Migrar dados reais: no banco de dev há 5 categorias e nenhum pedido ou prestador ligado a elas; assume-se
  que o UmTrampo ainda não está em produção (ver Riscos).
- Mais de um serviço por pedido.

## Anti-objetivos

- Pedido ou perfil de prestador apontando para categoria ou grupo (só serviço).
- Avisos voltando a casar por categoria (perde o motivo da mudança).
- Vitrine que precise de login para ver qualquer nível.

## Abordagens consideradas

1. **Três tabelas** (`servico_categorias`, `servico_grupos`, `servico_servicos`) — **escolhida**. O banco garante
   os níveis (FK), "categoria" continua significando categoria, consultas e avisos ficam legíveis. Custo: mais
   código e mais telas de cadastro.
2. Uma tabela em árvore (`pai_uuid` + `nivel`). Reaproveita o cadastro atual, mas a regra "só nível 3 serve para
   pedido" fica no código e `categoria_uuid` passaria a significar "serviço". Descartada pelo dono.

Navegação da vitrine: entre (A) grade → página da categoria, (B) barra de categorias com tudo numa tela e
(C) busca em destaque + uma lista por tela, o dono escolheu **A com a busca em destaque do C**.

## Modelo de dados

Migrations novas em `backend/src/@infra/database/migrations/servicos/` (seguindo a numeração `17930000021xx…`):

- `servico_grupos`: `uuid`, `company_uuid`, `categoria_uuid` (FK `servico_categorias`), `nome` (1..80),
  `ordem` (smallint, padrão 0), `ativo` (padrão true), `created_at`, `updated_at`, `deleted_at`.
  Nome único por categoria entre os não excluídos, sem diferenciar maiúsculas (mesmo padrão da categoria).
- `servico_servicos`: mesmas colunas com `grupo_uuid` (FK `servico_grupos`) no lugar de `categoria_uuid`.
  Nome único por grupo.
- `servico_prestador_servicos`: `uuid`, `company_uuid`, `prestador_uuid`, `servico_uuid`, timestamps,
  `deleted_at` — substitui `servico_prestador_categorias`, que é **removida** na migration.
- `servico_pedidos`: nova coluna `servico_uuid` (FK `servico_servicos`, NOT NULL). `categoria_uuid` **continua**
  e é gravada a partir do serviço na criação — como grupo/serviço não mudam de pai, ela não fica inconsistente,
  e o filtro por categoria do painel e as junções existentes seguem simples.
- A migration falha com mensagem clara se existir linha em `servico_pedidos` ou em
  `servico_prestador_categorias` (proteção contra rodar num banco com dados reais).

Ativo/visível: um serviço só aparece para o cliente e só aceita pedido novo se ele, o grupo e a categoria estão
ativos e não excluídos. Categoria/grupo sem nenhum serviço visível não aparece na vitrine nem no novo pedido.

Exclusão (soft delete, só admin, como hoje): categoria com grupo → 409; grupo com serviço → 409; serviço com
pedido ou prestador ligado → 409. Mensagens no padrão atual ("... em uso").

Limite do prestador: até **300 serviços** (era 50 categorias); cidades continuam até 50.

**Serviço novo num grupo (decidido pelo dono):** ao criar um serviço no painel, na mesma transação ele é ligado
a todo prestador que tinha **todos** os serviços visíveis daquele grupo antes da criação (grupo sem serviços
visíveis não liga ninguém). Quem marcou só parte do grupo não é ligado. Não há flag de "grupo inteiro" guardada:
a regra só olha as marcações no momento da criação. Ligações automáticas que levariam o prestador acima de 300
são puladas para aquele prestador.

**Marcação em serviço que deixou de ser visível (decisão de quem desenhou):** o perfil devolve e a tela mostra só
os serviços visíveis; as marcações em serviços ocultos (serviço, grupo ou categoria desativados) ficam
guardadas e voltam a valer quando ele volta a ser visível. Ao salvar, o app manda só os visíveis; o backend
troca só as marcações visíveis e preserva as ocultas. O limite de 300 conta só os visíveis. Ocultos não geram
aviso (o pedido não pode ser criado neles). Hoje um item inativo no envio dá 400; isso continua para uuid
inexistente ou oculto enviado explicitamente.

## API

### Público (`/servicos/publico`)

- `GET /categorias` passa a devolver a **árvore** só com o que está visível:
  `[{ uuid, nome, icone, imagemUrl, grupos: [{ uuid, nome, servicos: [{ uuid, nome }] }] }]`, ordenado por
  `ordem, nome` em cada nível. Uma chamada só basta para a grade, a página da categoria e a busca (feita no app).

### App (`/servicos/app`, JWT)

- `POST /pedidos`: `servicoUuid` no lugar de `categoriaUuid` (serviço visível, senão 400 "Serviço inválido").
  `titulo` padrão = nome do serviço.
- Respostas de pedido que hoje trazem a categoria passam a trazer também o serviço
  (`servico: { uuid, nome }`, mantendo `categoria`).
- `PUT /prestador`: `servicosUuids` no lugar de `categoriasUuids` (1..300, todos visíveis).
  O perfil devolve `servicos: [{ uuid, nome }]` no lugar de `categorias`.

### Painel (`/servicos/painel`)

- `GET /categorias` devolve a árvore completa (inclusive inativos), com `imagemUrl` na categoria.
- `POST/PATCH/DELETE /grupos[/:uuid]` (`categoriaUuid` só no POST, `nome`, `ordem`, `ativo`).
- `POST/PATCH/DELETE /servicos[/:uuid]` (`grupoUuid` só no POST, `nome`, `ordem`, `ativo`).
- Categoria: rotas atuais sem mudança.
- Filtros: pedidos por categoria (via `servico_pedidos.categoria_uuid`) e por serviço; prestadores por categoria
  (via serviços do prestador) e por serviço.

### Avisos

- `gerarAvisos` casa por `servico_prestador_servicos.servico_uuid = pedido.servico_uuid` + cidade.
- Texto do SMS/e-mail/push usa o **nome do serviço**: "novo pedido de Geladeira em Centro".

## Telas

### App de cliente e prestador (`app-servicos/`)

- **Vitrine `/servicos`** (pública): título, **busca em destaque** (campo grande, sem acento/maiúscula,
  procura em serviço, grupo e categoria; resultado = lista de serviços com "Categoria › Grupo" embaixo;
  tocar num resultado = pedir), e a **grade de categorias** (imagem ou ícone). Mantém o cartão "Quero trabalhar"
  e o botão fixo "Pedir um serviço".
- **Página da categoria `/servicos/:categoriaUuid`** (pública, nova): voltar, nome/ícone da categoria, cada
  grupo como seção com os serviços em chips. Tocar num serviço guarda o destino
  `pedidos/novo?servico=<uuid>` e vai para `entrar` (mecanismo `destino` que já existe).
- **Novo pedido, passo 1**: escolhe o serviço com a mesma navegação (busca + categoria → grupo/serviços).
  Com `?servico=<uuid>` visível, começa no passo 2 (substitui o `?categoria=` de hoje).
- **Pedido/meus pedidos/pedido disponível para o prestador**: mostram o nome do serviço (e a categoria onde já
  aparece hoje).
- **Quero trabalhar (perfil do prestador)**: lista por categoria (expansível) → grupo → serviços com caixas de
  marcar; caixa da categoria e do grupo marca/desmarca tudo abaixo e fica em estado parcial quando só parte
  está marcada; contador "N serviços escolhidos"; mensagem "Escolha ao menos um serviço".

### Painel (`frontend/`)

- A tela de categorias vira uma **árvore**: categoria (com imagem/ícone, como hoje) → grupos → serviços,
  com incluir/editar/excluir/ordenar/ativar em cada nível, no mesmo padrão visual das telas do módulo.
- Detalhe do prestador e do pedido mostram serviços em vez de categorias; filtros conforme a API.

## Testes e documentação

- Backend: atualizar os testes que existem (`categorias`, `pedidos`, `prestadores`, `avisos`, `schema.db.test`,
  `painel.test`) e cobrir: árvore pública só com visíveis, pedido em serviço inativo/da cadeia inativa → 400,
  exclusão em uso → 409, elegibilidade por serviço, limite de 300, proteção da migration.
- Atualizar `docs/backend/modulos/servicos.md` e `docs/frontend/modulos/servicos.md`.
- Verificar no navegador: vitrine (busca e categoria), novo pedido, perfil do prestador e árvore no painel.

## Riscos

- Se houver um ambiente com o UmTrampo em produção e dados reais, a migration recusa rodar (proteção acima);
  aí é preciso decidir um mapeamento de categorias antigas para serviços antes.
- As 5 categorias do dev ficam sem grupos/serviços (somem da vitrine até a equipe cadastrar).

## Decisões de quem desenhou (para o dono conferir)

- Sempre três níveis; categoria sem subdivisão usa um grupo com o mesmo nome.
- Imagem/ícone só na categoria.
- `categoria_uuid` continua no pedido, preenchida a partir do serviço.
- Grupo e serviço não mudam de pai.
- Categoria/grupo sem serviço visível não aparece para o cliente.
- Busca da vitrine no próprio app, sobre a árvore pública; buscar pelo nome de um grupo ou categoria lista os
  serviços dele.
- Desativar um serviço não mexe em pedidos abertos nem em avisos já gerados; só impede pedidos novos.
- O `GET /categorias` do painel vira árvore; os seletores de filtro do painel se adaptam a ela.
- Colunas novas usam `ativo` (a categoria segue com `ativa`, como já está).

## Deixado para quem implementa

- Nomes exatos de arquivos/classes, seguindo o padrão do módulo (`@modules/servicos/<feature>` com
  repository + usecases + `__test__`; controllers em `http/servicos`).
- Ordem das migrations e nomes de índices.
- Detalhes visuais finos (espaçamentos, cores) dentro do padrão Quasar já usado no app e no painel.
