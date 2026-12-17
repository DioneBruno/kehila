# Módulo Serviços (intermediação de prestadores) — Etapa 1 — design

Data: 2026-12-17 · Tamanho: projeto (design completo)

> Nome de código do módulo: **`servicos`**. O nome comercial da plataforma ainda será escolhido
> pelo dono; trocá-lo só muda textos de tela. **Untrampo** é o primeiro produto (primeira empresa)
> que usa a plataforma.

## Intenção

Prestadores de serviço (faxineiras, pedreiros, carpinteiros, serviços gerais, motoristas,
jardineiros etc.) têm dificuldade para **divulgar o seu trabalho**. A plataforma liga quem precisa
de um serviço (**cliente**, PF ou PJ) a quem o executa (**prestador**, PF ou PJ).

O cliente posta o que precisa (texto, fotos, vídeos, áudios); a plataforma avisa os prestadores
daquela categoria na região; os interessados conversam com o cliente dentro do app; o cliente
contrata um deles; o prestador informa que terminou e o cliente avalia.

**Modelo de negócio:** cada prestador paga uma **mensalidade**, em planos. Plano mais alto =
**prioridade** para receber o aviso de pedido novo. O cliente não paga nada; o pagamento do
serviço é combinado entre cliente e prestador, fora da plataforma.

**Produto vendável:** a plataforma é um módulo do Kehila vendido a várias empresas. Cada empresa
compradora é uma `auth_companies` com o módulo `servicos` ligado, com sua marca, domínio,
prestadores, categorias, planos e mensalidades. Untrampo é a primeira.

O app de cliente/prestador precisa ser **muito simples de usar**, pensado para celular.

## Etapas

1. **Etapa 1 (este documento):** de ponta a ponta sem cobrança — categorias, planos (atribuídos
   à mão pela empresa), cadastro e aprovação de prestador, pedido com mídia, avisos em ondas por
   plano, chat, contratar/cancelar, finalizar, avaliar, ocorrência de "não realizado".
2. **Etapa 2 (esboço no fim):** mensalidade pelo Financeiro/Asaas (Pix ou cartão), tolerância de
   atraso, bloqueio e liberação automáticos.
3. **Etapa 3 (esboço no fim):** push notification e apps de loja (Capacitor).

## Objetivos, não-objetivos, anti-objetivos

- **Objetivo:** um cliente consegue, pelo celular, postar um pedido com foto/vídeo/áudio em
  poucos toques, e prestadores aprovados da categoria e cidade recebem aviso em ondas conforme o
  plano, conversam com ele e um é contratado, finaliza e é avaliado.
- **Objetivo:** a equipe de cada empresa aprova prestadores, mantém categorias e planos e
  acompanha pedidos e ocorrências pelo painel do Kehila.
- **Objetivo:** testar com prestadores reais antes de cobrar (por isso cobrança é etapa 2).
- **Não-objetivos (etapa 1):** cobrança/mensalidade, bloqueio por atraso, push notification,
  apps de loja, pagamento do serviço pela plataforma, raio em km, WhatsApp.
- **Anti-objetivos:**
  - dados de uma empresa visíveis a outra (clientes, prestadores, pedidos, mídia);
  - prestador de plano mais baixo ver um pedido **antes** da sua onda (por aviso, por lista no
    app ou pela API) — isso anula o valor do plano;
  - endereço completo do cliente exposto a quem não foi contratado;
  - app pesado ou confuso: se o cliente não consegue postar um pedido sozinho, falhou;
  - igrejas e escritórios de imóveis passarem a ver qualquer coisa do módulo.

## Decisões do dono (na conversa)

- Módulo separado, mesma lógica do Imóveis: chave em `auth_company_modulos`, tabelas próprias
  (pessoas, arquivos, pedidos, serviços/atividades), tudo por `company_uuid`.
- Aprovar prestadores, cuidar das categorias e acompanhar mensalidades é **de cada empresa**.
- Pedido novo avisa **todos** os prestadores cadastrados naquela categoria; **planos** definem a
  prioridade do aviso.
- Canal agora: e-mail/SMS e app. **Push e socket** podem vir depois (o chat em tempo real é
  desejável já, ver §8; push fica para a etapa 3).
- Conversa **dentro do app**; o cliente conversa com **N prestadores** ao mesmo tempo no mesmo
  pedido.
- O pedido fica **indisponível** para outros prestadores quando o cliente **cancela** ou
  **contrata** um prestador.
- **Avaliação** (nota + comentário) só depois que o **prestador informa que finalizou**.
- Prestador não finaliza em **7 dias** após contratado → cliente pode registrar
  **"serviço não realizado"**: vira ocorrência para a empresa e **não conta na nota**.
- Mensalidade por **Pix ou cartão via Asaas**; **atrasou, para de receber pedidos** (etapa 2).
- **App separado** para cliente/prestador (abordagem B abaixo).
- Ordem das etapas como acima.
- **Login por SMS já na etapa 1**; **telefone liberado entre cliente e prestador após a
  contratação**; **servidor/DNS/HTTPS do app ficam com o dono**.

## Abordagens consideradas (onde ficam as telas de cliente/prestador)

Backend é um só nos dois casos (módulo `servicos` no NestJS). O painel da empresa fica no
frontend atual.

| | Abordagem | Troca | |
|---|---|---|---|
| A | Páginas públicas no frontend atual (`/publico/...`, como o portal de eventos) | Mais rápido, reaproveita login e componentes; PWA com nome/ícone do Kehila, bundle do painel inteiro no celular, app de loja misturado com gestão de igreja | — |
| **B** | **App Quasar separado no mesmo repositório (`app-servicos/`)** | Leve, mobile-first, marca por produto, vira app de loja limpo; começa duplicando login/HTTP/tema | **Escolhida** |

## Design

### 1. Módulo e acesso

- Nova chave **`servicos`** em `MODULOS_VALIDOS` (`@modules/empresa/modulos/modulos.ts`) — já
  aparece na tela Admin para ligar por empresa. Cache e relogin funcionam como no Imóveis.
- Middleware `exigirModulo("servicos")` (mesmo padrão do `ModuloImoveisMiddleware`) em **todas**
  as rotas do módulo, inclusive públicas (empresa vem do domínio).
- Três grupos de rotas (backend em `@modules/servicos/`, HTTP em `http/servicos/`):

| Grupo | Prefixo | Middlewares | Quem |
|---|---|---|---|
| Público | `/servicos/publico/*` | `DominioMiddleware` + módulo | qualquer um: categorias, cidades atendidas, layout/manifest |
| App | `/servicos/app/*` | `JwtAuthMiddleware` + módulo | cliente e prestador (usuário **externo** permitido) |
| Painel | `/servicos/painel/*` | `JwtAuthMiddleware` + `InternoMiddleware` + módulo | equipe da empresa |

- O app separado identifica a empresa pelo `Origin` (web) e, no futuro app de loja, pelo header
  `Tenant` com `Platform=mobile` — ambos já suportados pelo `DominioMiddleware`.
- Regra de ouro mantida: `company_uuid` sempre do `req`; todo SQL filtra por ele e por
  `deleted_at IS NULL`.

### 2. Cadastro e login (cliente e prestador)

- **Login por código**, **por SMS ou por e-mail** (decisão do dono: SMS já na etapa 1), mais
  **dispositivo confiável** para não pedir código a cada abertura do app. Sem senha.
  - **Celular é o identificador principal** do app: obrigatório e único por empresa entre as
    `servico_pessoas` ativas; e-mail opcional. O código vai por SMS; por e-mail só se a pessoa
    tiver e-mail e pedir.
  - Hoje o envio por SMS do login está comentado em
    `@modules/auth/generateTokenAuthenticationRandomCode/enviarCodigoValidador.usecase.ts` e o
    `EnviarSmsUsecase` não faz `await` (erros se perdem). A etapa 1 corrige o `await`, religa o
    SMS para o login (sem mudar o comportamento das igrejas, que continuam por e-mail) e aceita
    telefone como `username` no login e no cadastro rápido.
  - **Quem paga o SMS (decisão minha):** cada empresa, com as credenciais Vonage dela em
    `notificacao_gateways` (`type = 'sms'`), como já acontece com o SMTP; sem gateway da empresa,
    cai nas variáveis `NOTIFICACAO_VONAGE_*` atuais. Limite contra abuso: no máximo 5 códigos por
    telefone por hora e 1 a cada 60 s.
- **Cadastro rápido** público: cria/acha o `auth_users` (por e-mail/telefone/CPF) e o vínculo
  com a empresa como **usuário externo** (role `usuario-externo`, sem `position`), reaproveitando
  o que o portal de eventos já faz em `cadastrarUsuario`; e cria a `servico_pessoas` (§3).
- **A mesma pessoa pode ser cliente e prestador** com o mesmo login: flags `eh_cliente` e
  `eh_prestador`. No app, quem é as duas coisas alterna entre "Preciso de um serviço" e
  "Meus trabalhos".
- Virar prestador = preencher o perfil de prestador e enviar para aprovação (status `pendente`).

### 3. Modelo de dados (prefixo `servico_`, migrations em `migrations/servicos/`)

Todas com `uuid` PK, `company_uuid` (FK `auth_companies`, `ON DELETE CASCADE`), `created_at`,
`updated_at`, `deleted_at`.

```
servico_categorias            -- "Faxina", "Pedreiro", "Jardinagem"...
  nome           varchar(80) NOT NULL, UNIQUE (company_uuid, lower(nome)) entre ativas
  icone          varchar(60) NULL      -- nome de ícone material
  ordem          smallint default 0
  ativa          boolean default true

servico_planos
  nome                   varchar(60) NOT NULL      -- "Ouro", "Prata", "Básico"
  prioridade             smallint NOT NULL         -- 1 = mais alta; único por empresa entre ativos
  atraso_aviso_minutos   integer NOT NULL default 0 -- quanto depois do pedido este plano é avisado
  valor_mensal           decimal(12,2) NOT NULL default 0   -- usado na etapa 2
  dias_gratis            integer NOT NULL default 0         -- usado na etapa 2
  ativo                  boolean default true

servico_pessoas               -- cliente e/ou prestador (um por usuário por empresa)
  user_uuid      -> auth_users NOT NULL, UNIQUE (company_uuid, user_uuid) entre ativas
  tipo           'PF' | 'PJ'
  documento      CPF/CNPJ só dígitos, NULL para cliente, obrigatório para prestador;
                 UNIQUE (company_uuid, documento) entre ativas quando não nulo
  nome           varchar NOT NULL      -- nome / razão social
  nome_fantasia  NULL
  telefone, email
  endereco_*     cep, logradouro, numero, complemento, bairro, cidade, uf, cidade_ibge
  eh_cliente     boolean default false
  eh_prestador   boolean default false
  foto_arquivo_uuid -> servico_arquivos NULL

servico_prestadores           -- perfil de prestador (1:1 com pessoa)
  pessoa_uuid    -> servico_pessoas UNIQUE
  descricao      text NULL             -- "Faço faxina residencial há 10 anos..."
  status         'pendente' | 'aprovado' | 'recusado' | 'suspenso'
  motivo_status  text NULL             -- motivo de recusa/suspensão, mostrado ao prestador
  plano_uuid     -> servico_planos NULL  -- etapa 1: atribuído pela empresa
  aprovado_em, aprovado_por_uuid (auth_users)
  nota_media     decimal(3,2) NULL     -- cache recalculado a cada avaliação
  avaliacoes_qtd integer default 0

servico_prestador_categorias  (prestador_uuid, categoria_uuid) UNIQUE
servico_prestador_cidades     (prestador_uuid, cidade_ibge, cidade, uf) UNIQUE (prestador_uuid, cidade_ibge)

servico_arquivos              -- toda mídia do módulo
  dono_tipo      'pedido' | 'portfolio' | 'mensagem' | 'foto_pessoa'
  dono_uuid      uuid NOT NULL
  midia          'foto' | 'video' | 'audio'
  path           varchar NOT NULL      -- chave no S3: servicos/<company_uuid>/<dono_tipo>/<uuid>.<ext>
  mime, tamanho_bytes, duracao_segundos NULL
  enviado_por_pessoa_uuid -> servico_pessoas

servico_pedidos
  cliente_uuid     -> servico_pessoas NOT NULL
  categoria_uuid   -> servico_categorias NOT NULL
  titulo           varchar(120) NOT NULL   -- pode ser sugerido pela categoria ("Faxina")
  descricao        text NULL               -- opcional se houver áudio/foto
  quando           varchar(60) NULL        -- texto livre curto: "sexta de manhã", "urgente"
  endereco_*       cep, logradouro, numero, complemento, bairro, cidade, uf, cidade_ibge
  status           'aberto' | 'contratado' | 'finalizado' | 'avaliado'
                   | 'cancelado' | 'nao_realizado' | 'expirado'
  prestador_contratado_uuid -> servico_prestadores NULL
  contratado_em, finalizado_em, cancelado_em, expira_em (timestamptz)

servico_avisos                -- fila de avisos em ondas (§5)
  pedido_uuid, prestador_uuid  UNIQUE (pedido_uuid, prestador_uuid)
  liberar_em     timestamptz NOT NULL   -- quando este prestador pode ver/receber o pedido
  enviado_em     timestamptz NULL
  canal          'email' | 'sms' | NULL
  erro           text NULL

servico_conversas
  pedido_uuid, prestador_uuid  UNIQUE (pedido_uuid, prestador_uuid)
  status         'ativa' | 'somente_leitura'
  ultima_mensagem_em timestamptz

servico_mensagens
  conversa_uuid  -> servico_conversas
  autor_pessoa_uuid -> servico_pessoas
  texto          text NULL
  arquivo_uuid   -> servico_arquivos NULL   -- foto ou áudio no chat
  sistema        boolean default false      -- "O cliente contratou outro prestador"
  lida_em        timestamptz NULL

servico_avaliacoes
  pedido_uuid UNIQUE, prestador_uuid, cliente_uuid
  nota           smallint 1..5
  comentario     text NULL
  comentario_oculto boolean default false   -- moderação pela empresa

servico_ocorrencias           -- "serviço não realizado"
  pedido_uuid UNIQUE, prestador_uuid, cliente_uuid
  tipo           'nao_realizado'
  relato         text NULL
  status         'aberta' | 'resolvida'
  resolvida_por_uuid (auth_users), resolvida_em, observacao_empresa
```

*(Decisão minha: a tabela de "serviços/atividades" citada pelo dono é `servico_categorias` — o
tipo de serviço — e o serviço postado é `servico_pedidos`.)*

*(Decisão minha: cidade identificada pelo **código IBGE**, escolhida numa lista, para evitar que
"Cuiaba" e "Cuiabá" não casem. O builder escolhe a fonte da lista — tabela estática no repo ou
API do IBGE em cache.)*

### 4. Pedido — ciclo de vida

```
aberto ──(cliente contrata um prestador)──► contratado ──(prestador: "finalizei")──► finalizado ──(cliente avalia)──► avaliado
  │                                            │
  │                                            └──(7 dias sem finalizar; cliente: "não foi realizado")──► nao_realizado (+ ocorrência)
  ├──(cliente cancela)──► cancelado
  └──(30 dias aberto sem contratação)──► expirado
```

Regras:
- **Criar:** cliente escolhe categoria, descreve (texto e/ou áudio), anexa fotos/vídeos, informa
  endereço (pré-preenchido com o dele) e "quando". `expira_em = criado + 30 dias`
  *(decisão minha, para prestadores não verem pedidos parados)*.
- **Contratar:** só em pedido `aberto` e só um prestador **com quem já existe conversa**.
  Transação: pedido → `contratado`, grava prestador/`contratado_em`; demais conversas →
  `somente_leitura` com mensagem de sistema "O cliente fechou com outro prestador"; avisos
  pendentes (`enviado_em IS NULL`) deixam de sair. `SELECT ... FOR UPDATE` no pedido.
- **Cancelar:** só `aberto`. Conversas → `somente_leitura` com mensagem "O cliente cancelou o
  pedido". *(Decisão minha: depois de contratado não se cancela; o caminho é finalizar ou
  "não realizado".)*
- **Finalizar:** só o prestador contratado, só `contratado`. Cliente recebe aviso (e-mail + app)
  pedindo a avaliação.
- **Avaliar:** só o cliente do pedido, só `finalizado`, uma vez. Recalcula
  `nota_media`/`avaliacoes_qtd` do prestador na mesma transação.
- **Não realizado:** só o cliente, só `contratado` e `now() >= contratado_em + 7 dias`. Cria a
  ocorrência (`aberta`); não gera avaliação nem mexe na nota. A empresa vê e marca como
  resolvida no painel (com observação).
- **Visibilidade para quem não foi contratado:** ao sair de `aberto`, o pedido some da lista de
  "pedidos disponíveis" de todos; quem conversou ainda vê a conversa (somente leitura).
- **Endereço e contato:** antes da contratação, prestadores veem só **bairro e cidade**. Depois
  de contratado, **cliente e prestador contratado veem o telefone um do outro** (com botão
  WhatsApp/ligar) e o prestador vê o endereço completo (decisão do dono). Quem não foi contratado
  nunca vê telefone nem endereço completo — testar isso.
- **Expirar:** job diário marca `aberto` com `expira_em < now()` como `expirado` (mesmo efeito
  do cancelamento nas conversas).

### 5. Avisos em ondas (prioridade por plano)

- Ao criar o pedido, na mesma transação, o sistema seleciona os prestadores **elegíveis**:
  `status = 'aprovado'`, com `plano_uuid` definido, que atendem a **categoria** e a
  **cidade (IBGE)** do pedido, e que não sejam o próprio cliente. Para cada um grava
  `servico_avisos.liberar_em = pedido.created_at + plano.atraso_aviso_minutos`.
- **`liberar_em` governa tudo:** o pedido só aparece na lista do prestador no app, só pode ser
  aberto pela API e só aceita início de conversa quando `now() >= liberar_em`. Sem linha em
  `servico_avisos` para aquele prestador → o pedido não existe para ele (404).
- Cron a cada minuto (`@nestjs/schedule`, como o `PagamentoService`) envia os avisos vencidos
  (`liberar_em <= now() AND enviado_em IS NULL` e pedido ainda `aberto`): e-mail pelo SMTP da
  empresa e, se o prestador tiver telefone e o SMS estiver habilitado por env, SMS curto com o
  link (o mesmo gateway SMS da empresa do §2). Marca `enviado_em`/`canal`/`erro`. Envio com `FOR UPDATE SKIP LOCKED` para não duplicar
  com mais de uma instância.
- Prestador aprovado **depois** do pedido criado não é incluído (simples; o pedido dura pouco).
  *(Decisão minha.)*
- Prestador sem plano atribuído não recebe pedidos (a empresa atribui na aprovação). *(Decisão
  minha; a tela de aprovação exige escolher o plano.)*
- Também emite evento de socket para o prestador online quando a onda dele libera (§8).

### 6. Mídia (fotos, vídeos, áudios)

- Armazenamento no S3 já existente (`ConnectionStorageAwsS3`), chave
  `servicos/<company_uuid>/...`; leitura sempre por **URL assinada** de curta duração, emitida só
  para quem pode ver o dono (cliente do pedido, prestador com aviso liberado, participantes da
  conversa, equipe da empresa; portfólio do prestador aprovado: qualquer logado da empresa).
- **Limites (decisão minha, ajustáveis por env):** pedido até 10 fotos, 2 vídeos e 3 áudios;
  foto até 10 MB (o app reduz para ~1600 px antes de enviar), vídeo até 60 s / 80 MB, áudio até
  3 min / 10 MB. Formatos: jpeg/png/webp/heic, mp4/webm/mov, webm/ogg/m4a/mp3.
- O app grava áudio e captura foto/vídeo direto pela câmera/microfone do celular
  (`MediaRecorder` / `<input capture>`).
- Envio de vídeo: o builder decide entre upload pelo backend (padrão atual) e **URL pré-assinada
  de PUT** direto no S3; para vídeos de 80 MB a pré-assinada é preferível.
- Portfólio do prestador: até 20 fotos.

### 7. Prestador — perfil e aprovação

- Perfil: nome/razão social, documento, foto, categorias (1+), cidades atendidas (1+),
  descrição, portfólio (fotos). Ao salvar pela primeira vez → `pendente`.
- Painel da empresa: lista de pendentes; **aprovar** (escolhendo o plano) / **recusar** (motivo) /
  **suspender** e **reativar**. Prestador recebe e-mail em cada mudança.
- Prestador `suspenso`/`recusado` não recebe avisos nem vê pedidos novos; conversas em andamento
  continuam *(mesma regra combinada para o atraso na etapa 2)*.
- Editar categorias/cidades de prestador aprovado não exige nova aprovação *(decisão minha;
  documento e nome exigem — voltam para `pendente`)*.
- O cliente vê, na conversa, o cartão do prestador: foto, nome, nota média, nº de avaliações,
  descrição, portfólio e os últimos comentários (não ocultos).

### 8. Chat

- Conversa nasce quando o **prestador** (com aviso liberado) envia a primeira mensagem no
  pedido — botão "Tenho interesse" já com campo de mensagem. O cliente não inicia conversas
  *(ele não sabe quem são os prestadores)*.
- Mensagem: texto e/ou um anexo (foto ou áudio). Conversa `somente_leitura` não aceita mensagem.
- **Tempo real:** o `SocketConnection` atual só faz broadcast para todos, sem autenticação — não
  serve. Criar um gateway Socket.IO do Nest (`@nestjs/platform-socket.io` já está nas
  dependências) com **JWT no handshake**, salas por `pessoa_uuid` e checagem de `company_uuid`.
  Eventos: `mensagem:nova`, `conversa:atualizada`, `pedido:atualizado`, `pedido:liberado`.
- **Fallback:** se o socket cair, o app atualiza por polling (a cada ~10 s na conversa aberta).
  O REST é a fonte da verdade; o socket só avisa que algo mudou.
- Não lidas: `lida_em` por mensagem; o app mostra contador por conversa e no ícone de
  "Conversas".
- Sem socket conectado, quem recebe mensagem também recebe e-mail **agrupado** (no máximo um a
  cada 15 min por conversa). *(Decisão minha — sem push, é o que traz a pessoa de volta.)*

### 9. App de cliente/prestador (`app-servicos/`)

- Novo projeto Quasar 2 + Vue 3 + TypeScript + Pinia na raiz do repo, ao lado de `frontend/`,
  em modo **PWA**; mesma organização do `frontend/` (`@modules/<x>.http`, `pages/`, `boot/`,
  `*.service.ts`). Copiar e enxugar do `frontend/` o que precisa (HTTP/interceptors, login por
  código, dispositivo confiável) — o builder decide se vale extrair um pacote comum depois.
- **Marca por empresa:** nome, cores, logo e ícones vêm do backend pelo domínio
  (`/servicos/publico/layout`) e um **manifest PWA dinâmico** (`/servicos/publico/manifest.webmanifest`)
  com o nome do produto (ex.: "Untrampo"). Campos novos em `auth_companies.layout.servicos`
  (nome do app, cor primária, ícone) editados no painel.
- **Telas (mobile-first, botões grandes, poucos campos por tela):**

```
┌ Início ───────────────────────┐   ┌ Novo pedido ─────────────────┐
│  [ Preciso de um serviço ]    │   │ 1. Que serviço?  (grade de    │
│  [ Quero trabalhar ]          │   │    categorias com ícone)      │
│                               │   │ 2. Conte o que precisa        │
│  Meus pedidos      (2 ativos) │   │    [🎤 gravar] [📷] [🎥]       │
│  Conversas            (3) ●   │   │    texto opcional             │
└───────────────────────────────┘   │ 3. Onde e quando  [Enviar]    │
                                    └───────────────────────────────┘
┌ Pedido (cliente) ─────────────┐   ┌ Pedidos para mim (prestador) ┐
│ Faxina · sexta · aberto       │   │ Faxina · Bairro X · há 5 min  │
│ 3 prestadores interessados:   │   │ 🎤 0:42  📷 3                 │
│  ★4,8 Maria  (conversar)      │   │  [Tenho interesse]            │
│  ★4,5 João   (conversar)      │   │ ...                           │
│ [Cancelar pedido]             │   │ Meus trabalhos (contratados)  │
└───────────────────────────────┘   └───────────────────────────────┘
```

  - Cliente: início, novo pedido (3 passos), meus pedidos, pedido (interessados + conversas +
    contratar/cancelar), conversa, avaliar, "não foi realizado", meu perfil.
  - Prestador: quero trabalhar (perfil + envio para aprovação + status), pedidos para mim,
    pedido (detalhe + tenho interesse), conversas, meus trabalhos (finalizar), minhas avaliações.
- Deploy: build estático servido por nginx como o `frontend/` (Dockerfile próprio). Cada empresa
  aponta o domínio dela para o mesmo build; o domínio é cadastrado em `auth_company_domains`.
  **Servidor, DNS e certificado HTTPS ficam com o dono** (decisão do dono); a etapa 1 entrega o
  app com Dockerfile pronto para subir. PWA, câmera e microfone exigem HTTPS; em desenvolvimento
  usar `*.localhost`.

### 10. Painel da empresa (frontend atual)

Seção **SERVIÇOS** no menu (`modulo: "servicos"`), para usuário interno:
- **Prestadores:** filtros por status/categoria/cidade; aprovar (com plano) / recusar /
  suspender / reativar; trocar plano; ver perfil, nota e avaliações.
- **Categorias:** CRUD com ícone e ordem; desativar em vez de excluir quando houver pedidos.
- **Planos:** CRUD (nome, prioridade, atraso do aviso em minutos; valor e dias grátis já
  editáveis, usados na etapa 2).
- **Pedidos:** consulta com filtros (status, categoria, cidade, período) e detalhe (sem
  conversas — *decisão minha: chat é privado entre cliente e prestador; a empresa só vê conversa
  de pedido com ocorrência*).
- **Ocorrências:** lista e resolução com observação.
- **Avaliações:** lista; ocultar/reexibir comentário (a nota continua contando).
- **Aparência do app:** nome, cor, ícone (§9).
- Exclusões exigem admin, como no Imóveis.

### 11. Testes

Mesmo padrão do Imóveis: `__test__` por caso de uso, regras de entidade sem banco e testes de
repositório no banco de desenvolvimento. Cobrir com prioridade: isolamento por empresa,
`liberar_em` (prestador não vê pedido antes da onda pela lista, detalhe, mídia e início de
conversa), contratação concorrente, transições de status e permissões de quem pode cada ação.

### 12. Deploy

- Migrations novas em `migrations/servicos/` rodam antes do backend (`npm run migration:run`).
- Ligar o módulo para a empresa Untrampo pela tela Admin; cadastrar domínio do app.
- Variáveis novas: limites de mídia (opcionais), porta/origem CORS do socket para o domínio do
  app, habilitação de SMS dos avisos.
- Novo container/estático do `app-servicos`.

## Etapa 2 — esboço (mensalidade)

- Assinatura do prestador ao plano: tabela `servico_assinaturas` (prestador, plano, início,
  próxima cobrança, status `em_dia | atrasada | cancelada`), com período grátis = `dias_gratis`.
- Todo mês gera a cobrança pelo **Financeiro** (`financeiro_cobrancas` com `origem_tipo =
  'servico_assinatura'`), na conta Asaas da empresa: **cartão** cobrado automaticamente com o
  cartão tokenizado; **Pix** enviado por e-mail/SMS antes do vencimento.
- **Tolerância** configurável por empresa (padrão 3 dias). Passou → prestador para de receber
  avisos e pedidos novos (conversas em andamento continuam). Pagou (verificação automática do
  Financeiro) → volta na hora.
- O prestador escolhe/troca o plano no app; painel mostra adimplência e mensalidades.

## Etapa 3 — esboço

- Push notification (web push no PWA; FCM/APNs nos apps de loja) para aviso de pedido, mensagem
  e finalização.
- Empacotar `app-servicos` com Capacitor para Play Store/App Store, por produto (marca).
- Possíveis: raio em km, WhatsApp.

## O que fica com o builder

- Fonte da lista de cidades IBGE.
- Upload de vídeo por backend ou URL pré-assinada.
- Detalhes do gateway Socket.IO (namespace, reconexão) e intervalo do polling.
- Extrair ou não código comum entre `frontend/` e `app-servicos/`.
- Nomes exatos de rotas/arquivos, seguindo as convenções do repositório.
