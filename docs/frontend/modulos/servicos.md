# Serviços (frontend)

O módulo tem **duas** interfaces:

1. **Painel da empresa**, dentro do `frontend/` atual (seção SERVIÇOS do menu), para a equipe interna.
2. **App de cliente e prestador**, um projeto Quasar separado em `app-servicos/` (PWA, mobile-first).

Backend: [serviços](../../backend/modulos/servicos.md).

## Painel da empresa (`frontend/`)

- HTTP + tipos: `src/@modules/servicos/` — `categoria.http.ts`, `plano.http.ts`, `prestador.http.ts`,
  `pedido.http.ts`, `ocorrencia.http.ts`, `avaliacao.http.ts`, `aparencia.http.ts`
- Service: `pages/servicos/servicos.service.ts` — CRUD e ações com loading/notify, opções de status
  (`PRESTADOR_STATUS`, `PEDIDO_STATUS`, `OCORRENCIA_STATUS`) e formatadores (`labelDe`, `corDe`,
  `formatarDataHora`, `formatarDocumento`, `formatarTelefone`); resolve URLs assinadas de mídia e envia o ícone do app
- Boot: `boot/servicos.boot.ts` → `provide("servicoCategoriaHttp" | "servicoPlanoHttp" | "servicoPrestadorHttp" |
  "servicoPedidoHttp" | "servicoOcorrenciaHttp" | "servicoAvaliacaoHttp" | "servicoAparenciaHttp")`
- Menu: seção **SERVIÇOS** em `layouts/menu.ts` (`modulo: "servicos"`, visível a usuário interno de empresa com o
  módulo ligado; o menu lê `company.modulos` do JWT, então é preciso relogar depois de ligar o módulo)

### Telas

Destino depois do login (`@modules/sessao/destino.ts`): a vitrine e o guard do router (rota protegida sem sessão)
guardam o caminho na `sessionStorage` (`servicos:destino`); `entrar` (Google) e `CodigoSms` chamam
`irDepoisDeEntrar`, que vai para ele (só caminho interno) ou para o `inicio`. Abrir a vitrine ou o "Entrar" do
topo dela limpa o destino; na tela de entrar, com destino guardado, aparece o aviso "Para fazer seu pedido...".


| Rota | Arquivo | Conteúdo |
|---|---|---|
| `servicos.prestadores` | `prestadorListar.vue` | lista com filtros de status, categoria, serviço, cidade e busca |
| `servicos.prestadores.detalhe` | `prestadorDetalhe.vue` | perfil, portfólio, avaliações; **aprovar** (escolhe o plano), **recusar** e **suspender** (motivo), **reativar**, trocar plano |
| `servicos.pedidos` / `.detalhe` | `pedidoListar.vue` / `pedidoDetalhe.vue` | consulta por status, categoria, serviço, cidade e período (coluna Serviço e Categoria); detalhe sem conversas (chat é privado) |
| `servicos.ocorrencias` / `.detalhe` | `ocorrenciaListar.vue` / `ocorrenciaDetalhe.vue` | "serviço não realizado"; conversa do pedido com os anexos visíveis (foto ampliável, vídeo, player de áudio); resolver com observação |
| `servicos.avaliacoes` | `avaliacaoListar.vue` | lista; ocultar/reexibir comentário (a nota continua contando) |
| `servicos.categorias` | `categoriaListar.vue` | **árvore** categoria → grupos → serviços (`GET /categorias` do painel, com inativos); em cada nível incluir, editar (nome, ordem, ativo), ativar/desativar e excluir (só admin; 409 "em uso" vira aviso); a categoria mantém ícone material e imagem (JPG/PNG/WebP, prévia, remover; sobe ao salvar) com miniatura; grupo e serviço têm nome, ícone, **imagem** (mesmo envio da categoria: `POST /grupos/imagem` e `POST /servicos/imagem`, multipart), ordem, ativo e **Mostrar no início do app** (grupo novo vem desligado, serviço novo ligado), com miniatura na árvore, etiqueta "No início" no grupo e "Fora do início" no serviço desmarcado de um grupo que está no início; "Novo grupo" na categoria, "Novo serviço" no grupo; inativos aparecem esmaecidos com a etiqueta Inativo; botão **Cadastrar Serviços Base** (só admin) pede confirmação, chama `POST /catalogo-base`, avisa "Importados: X categorias, Y grupos, Z serviços (N já existiam)" (ou "Nada novo…") e recarrega a árvore |
| `servicos.cidades` | `cidadeListar.vue` | cidades atendidas (cidade, UF, quantidade de perímetros; "Sem perímetro" em destaque). Diálogo em tela cheia: busca do município (`GET /municipios`) e `components/servicos/EditorPerimetros.vue` (Leaflet + OpenStreetMap): "Novo perímetro" → clicar no mapa marca os pontos do contorno (tracejado), "Desfazer ponto", "Concluir perímetro" (mínimo 3) ou "Cancelar"; clicar num perímetro (ou no chip dele) seleciona e permite excluir; vários perímetros por cidade. Sem perímetros, o mapa tenta centralizar na cidade escolhida (busca do Nominatim/OpenStreetMap). Excluir só admin |
| `servicos.planos` | `planoListar.vue` | CRUD (nome, prioridade, atraso do aviso em minutos; valor e dias grátis para a etapa 2); excluir só admin |
| `servicos.aparencia` | `aparencia.vue` | nome do app, cor primária (`#RRGGBB`), ícone PNG (envio por URL pré-assinada) e **Client ID do Google** (opcional; vazio usa o do ambiente; ver [Google Cloud](../../backend/modulos/servicos.md#google-cloud-passo-a-passo)) |

**Filtros por categoria e serviço.** `components/servicos/FiltroCategoriaServico.vue` (usado em `prestadorListar` e `pedidoListar`): select de Categoria e select de Serviço com busca sem acento; o de serviço mostra "Categoria › Grupo" embaixo de cada opção e se restringe à categoria escolhida. As opções vêm da árvore do painel (`servicos.service.ts`) e os filtros seguem como `categoria` e `servico` na consulta. Nos detalhes de pedido e de prestador aparecem os serviços em vez das categorias.

### Verificação

O frontend não tem suíte de testes: `npm run lint`, `npx quasar build` e conferência no navegador. O build do
`vue-tsc` tem erros de tipo pré-existentes em outras páginas (ver [pendências](../../pendencias.md)).

## App de cliente e prestador (`app-servicos/`)

Quasar 2 + Vue 3 + TypeScript + Pinia em modo **PWA**, organizado como o `frontend/` (`@modules/`, `pages/`,
`boot/`, `stores/`, `components/`). A **marca** (nome, cor, ícone) vem do backend pelo domínio
(`/servicos/publico/layout`) e o **manifest** é dinâmico (`/servicos/publico/manifest.webmanifest`, ligado em
`stores/marca.ts`), então a mesma build serve várias empresas. A empresa é resolvida pela `Origin`; o app **não**
envia `Tenant`.

### Telas

| Rota | Arquivo | Conteúdo |
|---|---|---|
| `vitrine` (`/servicos`) | `pages/vitrine.vue`, `layouts/VitrineLayout.vue` | espaço público: quem abre o app sem login cai aqui (o `inicio` sem sessão redireciona). Mostra as categorias ativas (árvore de `/servicos/publico/categorias`): **busca em destaque** (`BuscaServicos`, sem acento nem maiúscula, a partir de 2 letras; procura em serviço, grupo e categoria; cada resultado é um serviço com "Categoria › Grupo"), **grade de categorias** (imagem ou ícone), "Pedir um serviço" e "Quero trabalhar". Tocar num resultado da busca guarda o destino `pedidos/novo?servico=<uuid>` e vai para `entrar`; tocar numa categoria abre `vitrine-categoria`; "Quero trabalhar" guarda `prestador/perfil` e vai para `cadastro`. Sair do Perfil volta para cá |
| `vitrine-categoria` (`/servicos/:categoriaUuid`) | `pages/vitrineCategoria.vue` | pública: voltar, nome/ícone da categoria, cada grupo como seção com os serviços em chips (da mesma árvore pública). Tocar num serviço guarda o destino `pedidos/novo?servico=<uuid>` e vai para `entrar` (mesmo mecanismo do `destino`) |
| `entrar` / `cadastro` | `pages/entrar.vue`, `pages/cadastro.vue` | login por **e-mail e senha** (padrão; `POST /token-generate`), por código SMS (botão "Entrar com código por SMS") ou **Entrar com Google** (botão abaixo do "ou", só se a empresa tem Client ID); o aparelho fica sempre como dispositivo confiável (`trustDevice: true`, sem opção na tela); cadastro só com tipo, nome, e-mail e senha (mín. 8), sem celular, que já entra (`POST /servicos/publico/cadastro-email`) |
| `inicio` | `pages/inicio.vue` | modo cliente: faixa de categorias (as com `mostrarNoInicio`), a **busca de serviços** (`BuscaServicos`, como no novo pedido: com 2 letras mostra os resultados no lugar das listas de grupos; tocar num resultado abre `pedidos/novo?servico=<uuid>`), depois **uma lista por grupo marcado "Mostrar no início"** no painel (na ordem da árvore), com os serviços marcados em cartões de rolagem horizontal (imagem do serviço ou o ícone, herdado do grupo/categoria); tocar num serviço abre `pedidos/novo?servico=<uuid>`; grupo sem serviço marcado não aparece. Em seguida, o botão "Pedir um serviço" e os pedidos abertos; modo prestador: mostra `pages/prestador/pedidosParaMim.vue` |
| (dentro de `inicio`) | `pages/prestador/pedidosParaMim.vue` | pedidos liberados para o prestador (sem rota própria; é o início no modo prestador) |
| `pedidos`, `pedidos/novo` | `pages/cliente/meusPedidos.vue`, `novoPedido.vue` | meus pedidos; novo pedido em 3 passos (**serviço** — busca + categorias que abrem grupos e chips de serviço, com a imagem ou o ícone da categoria —, descrição com áudio/foto/vídeo, onde e quando); com `?servico=<uuid>` de serviço visível já começa no passo 2 (uuid inválido, oculto ou o antigo `?categoria=` fica no passo 1, sem erro). Pedidos e telas do prestador mostram o nome do serviço |
| `pedidos/:uuid` | `pages/cliente/pedido.vue` | interessados com cartão do prestador (foto, nota, descrição, portfólio, comentários), conversar, contratar, cancelar, contato após contratar |
| `pedidos/:uuid/avaliar`, `.../nao-realizado` | `pages/cliente/avaliar.vue`, `naoRealizado.vue` | nota 1..5 e comentário; "não foi realizado" (a partir de 7 dias da contratação) |
| `conversas`, `conversas/:uuid` | `pages/conversas.vue`, `conversa.vue` | chat com texto, foto e áudio; tempo real com polling de reserva |
| `prestador/perfil` | `pages/prestador/queroTrabalhar.vue` | perfil de prestador, **serviços** (`SeletorServicos`), cidades, portfólio, envio para aprovação e status |
| `prestador/pedidos/:uuid` | `pages/prestador/pedidoDisponivel.vue` | detalhe do pedido liberado e "Tenho interesse" |
| `trabalhos` | `pages/prestador/trabalhos.vue` | trabalhos contratados e **finalizar** |
| `prestador/avaliacoes` | `pages/prestador/minhasAvaliacoes.vue` | avaliações recebidas |
| `perfil` | `pages/perfil.vue` | meus dados; **Celular** opcional: vazio com botão "Confirmar celular" para quem não tem; seção "Entrar com Google" (botão de conectar) enquanto `temGoogle` é falso e a empresa tem Client ID |

**Seletor de serviços** (`components/SeletorServicos.vue`, `v-model` com os uuids marcados): categorias expansíveis (uma aberta por vez) → grupos → serviços com caixa de marcar. A caixa da categoria e a do grupo marcam ou desmarcam tudo abaixo e ficam em estado **parcial** (tri-state) quando só parte está marcada; só o cabeçalho da categoria mostra a legenda "N de M escolhidos" (ou "M serviços" sem nenhum marcado). Contador "N serviços escolhidos" no topo. Limite de **300**: marcar tudo que passaria do limite não marca nada e mostra o aviso "Escolha no máximo 300 serviços"; sem nenhum, o envio mostra "Escolha ao menos um serviço". Só os serviços visíveis aparecem, e o app envia só esses (`servicosUuids`); marcações em serviços ocultos ficam guardadas no backend.

Componentes: `CapturaMidia` (câmera, reduz foto para ~1600 px), `GravadorAudio` (`MediaRecorder`),
`PlayerAudio`, `MidiaArquivo`, `CartaoPrestador`, `CodigoSms`, `SeletorCidade`, `SeletorServicos`, `BuscaServicos`, `StatusPrestador`, `BotaoGoogle`,
`ConfirmarCelular`, `MapaLocal`.

**Local exato do pedido.** No passo "Onde e quando" do novo pedido, o primeiro bloco é o opcional "Local do serviço
no mapa". Com o local marcado, **some a cidade** e o **bairro fica opcional**: o app consulta
`GET /pedidos/cidade-do-local` e mostra "Cidade: X - UF" (vinda do perímetro cadastrado no painel) ou o aviso "O local
marcado fica fora da área atendida" (que bloqueia o envio); sem o local, cidade e bairro voltam a ser obrigatórios.
Campos
Latitude e Longitude (aceitam vírgula; os dois juntos ou nenhum, dentro de ±90 / ±180), "Usar minha localização"
(geolocalização do aparelho) e "Mostrar no mapa", que abre `MapaLocal`: diálogo com Leaflet e mapas do
OpenStreetMap (sem chave), aberto no ponto já informado ou no Brasil inteiro, com um **pino fixo no centro** (a
ponta marca o centro do mapa): a pessoa arrasta o mapa até o pino ficar sobre o local, e o rodapé mostra as
coordenadas do centro enquanto o mapa se move; o botão de mira centraliza na localização do aparelho; "Confirmar
local" pega a latitude e a longitude do **centro do mapa** e preenche os campos (`abrir()` resolve com as
coordenadas ou `null`). Funções em `@modules/servicos/localizacao.ts`. O cliente vê
"Ver o local no mapa" no detalhe do pedido; nos trabalhos do prestador o link do endereço abre o ponto exato no
Google Maps quando há coordenadas (senão busca pelo endereço). O painel mostra as coordenadas com link para o mapa.

**Google.** `BotaoGoogle` (props `clientId`, `texto`; emite `credential`) carrega o script do Google Identity Services
(`@modules/servicos/google.ts`) e renderiza o botão oficial; se o script não carrega mostra "Não foi possível carregar o
login do Google." e some quando a empresa não tem Client ID (`marca.googleClientId`). Em `entrar`, o `credential` vai
para `sessao.entrarComGoogle` (`POST /servicos/publico/google`, tratado como rota de login no `boot/axios.ts`, sem
refresh de 401); com sucesso abre o `inicio`. `ConfirmarCelular` é um diálogo em dois passos (celular → código SMS de 6
dígitos), aberto por `abrir()` que resolve `true` se confirmou; só o Perfil o usa (celular é opcional: contratar e
enviar o perfil de prestador não pedem celular). Quem não tem celular vê o campo vazio no perfil (`formatarTelefone`
aceita nulo), com o hint "Opcional: confirme um celular para receber avisos por SMS e entrar com código". No contato
após a contratação (`cliente/pedido.vue`, `prestador/trabalhos.vue`), "Ligar" e "WhatsApp" só aparecem com telefone;
o e-mail aparece como link `mailto:`. `/token-generate` e `/servicos/publico/cadastro-email` são rotas de login no
`boot/axios.ts` (401 nelas não é sessão vencida).

Sessão: `boot/axios.ts` trata o 401. Com `deviceToken` guardado, troca-o por um token novo **uma vez** (promessa
única para as requisições simultâneas) e repete a requisição; só se falhar limpa a sessão e vai para `/entrar`.
O token novo reconecta o socket. Se o `entrar` falhar depois de validar o código, o `deviceToken` emitido é
revogado. A marca (`stores/marca.ts`) espera o layout por no máximo 5 s no boot; depois segue com o padrão.

Tempo real: `boot/socket.ts` conecta em `<URL_API>/servicos` com o JWT no handshake e reconecta sozinho, exceto
quando o servidor responde "não autorizado" (aí espera o token mudar); em "erro temporário" religa com espera
crescente (até 30 s);
`@modules/servicos/aoVivo.ts` assina eventos e refaz a consulta ao reconectar. Enquanto o socket está caído,
as telas fazem polling.

### Desenvolvimento

Node 22.

```bash
cd app-servicos
npm ci
URL_API=http://localhost:3007 npm run dev   # porta 9100 (PORT para mudar); 3007 = CONTAINER_BACKEND_PORT local
```

Abra **`http://untrampo.localhost:9100`** (e não `localhost:9100`): a empresa é resolvida pela `Origin`, então
esse domínio precisa estar em `auth_company_domains` da empresa de teste. `*.localhost` conta como contexto
seguro, então câmera, microfone e service worker funcionam sem HTTPS. A `URL_API` aponta para a porta em que o
backend está publicado: dentro do container ele escuta na 3000 (`PORT`) e o `docker-compose-dev.yml` publica
`${CONTAINER_BACKEND_PORT:-3000}:3000`. O `backend/.env.example` traz `CONTAINER_BACKEND_PORT=3000`; o `.env`
local deste projeto usa 3007, por isso o exemplo acima. Rodando o backend fora do Docker, use a porta do `PORT`
(padrão 3000).

Checagem: `npm run lint` e `npx quasar build -m pwa` (o `Dockerfile` usa `SKIP_TYPE_CHECK=true`).

### Build e deploy

- **Build PWA:** `npm run build` → estáticos em `app-servicos/dist/pwa`.
- **Docker:** `app-servicos/Dockerfile` (build com Node 22, servido por nginx). A URL da API é definida **em
  runtime**: o `docker-entrypoint.sh` gera `/usr/share/nginx/html/env-config.js` com `window.__env = { URL_API }`
  a partir da variável de ambiente `URL_API` do container (padrão `http://localhost:3007`), então a mesma imagem
  serve qualquer ambiente.

  ```bash
  docker build -t app-servicos ./app-servicos
  docker run -p 8080:80 -e URL_API=https://api.exemplo.com.br app-servicos
  ```

  O `nginx.conf` faz fallback de SPA para `index.html` e não deixa em cache `index.html`, `sw.js` e
  `env-config.js`. Em dev, `urlApi()` usa `window.__env.URL_API`, depois `process.env.URL_API`, depois
  `http://localhost:3007`.
- **HTTPS é obrigatório em produção:** PWA instalável, service worker, câmera e microfone exigem contexto
  seguro. Servidor, DNS e certificado ficam com o dono do produto.
- **Domínio:** cada empresa aponta o domínio dela para o mesmo build e cadastra esse domínio em
  `auth_company_domains` **exatamente como a `Origin` que o navegador envia: esquema + host + porta**
  (`https://app.untrampo.com.br`, ou `http://untrampo.localhost:9100` em dev). Diferença de esquema, `www` ou
  porta faz o backend não achar a empresa (e o socket recusar a conexão).
- **CORS do S3:** o bucket precisa liberar `PUT` a partir do domínio do app (upload direto por URL pré-assinada).
- O proxy reverso da API precisa repassar WebSocket para o namespace `/servicos`.
- Passos de ligar o módulo, SMS por empresa e migrations: ver
  [backend › serviços](../../backend/modulos/servicos.md#ligar-o-módulo-para-uma-empresa).
