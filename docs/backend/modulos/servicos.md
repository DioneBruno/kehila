# Módulo Serviços (backend)

> Plataforma de intermediação entre clientes (PF/PJ) e prestadores de serviço (faxineiras, pedreiros,
> jardineiros etc.), vendida como módulo por empresa. A primeira empresa é a UmTrampo. Etapa 1: de ponta a
> ponta **sem cobrança** — categorias › grupos › serviços, planos atribuídos à mão, cadastro e aprovação de prestador, pedido com
> foto/vídeo/áudio, avisos em ondas por plano, chat em tempo real, contratar/cancelar, finalizar, avaliar e
> ocorrência de "serviço não realizado". Design completo em
> `docs/superpowers/specs/2026-12-17-servicos-etapa1-design.md`.

- Código: `backend/src/@modules/servicos/` (`arquivos`, `avaliacoes`, `avisos`, `arvore` (grupos e serviços), `categorias`, `cidades`, `config`,
  `conversas`, `eventos`, `ocorrencias`, `pedidos`, `pessoas`, `planos`, `prestadores`, `shared`)
- HTTP: `backend/src/http/servicos/` (`PublicoController`, `AppPessoasController`, `AppPrestadorController`,
  `AppArquivosController`, `AppPedidosController`, `AppConversasController`, `PainelCadastrosController`,
  `PainelPrestadoresController`, `PainelOperacaoController`, `ServicosGateway` (Socket.IO), `ServicosCron`)
- Módulo por empresa: chave `servicos` em `MODULOS_VALIDOS` (`@modules/empresa/modulos/modulos.ts`) e
  `ModuloServicosMiddleware` (`http/middleware/modulo.middleware.ts`)
- Migrations: `backend/src/@infra/database/migrations/servicos/`
- Frontend: painel da empresa em [frontend › serviços](../../frontend/modulos/servicos.md) (inclui o app
  `app-servicos/`)

## Ligar o módulo para uma empresa

1. Tela **Admin** → empresa → aba Módulos → ligar **servicos** (mesmo mecanismo do Imóveis, ver
   [imóveis](imoveis.md#módulos-por-empresa-habilitar-o-módulo) e [admin](admin.md)). A tela limpa o cache
   Redis `modulos:<companyUuid>` (300 s); por SQL, apague a chave ou espere 5 min. O usuário precisa logar de
   novo para o menu aparecer (o menu lê `company.modulos` do JWT).
2. **Domínio do app:** cadastrar em `auth_company_domains` (Admin → Domínios) o domínio em que o
   `app-servicos` roda, **exatamente como o navegador envia a `Origin`: esquema + host + porta**
   (ex.: `https://app.umtrampo.com.br`; em dev, `http://umtrampo.localhost:9100`). O `DominioMiddleware`
   compara a `Origin` com o campo `domain` por igualdade. O gateway de socket usa a mesma regra.
3. **SMS do login e dos avisos:** em **Notificações** da empresa, cadastrar um gateway com `type = 'sms'`
   (`usuario` = apiKey Vonage, `senha` = apiSecret, `meta.remetente` opcional) e `status = 'ativo'`. Sem
   gateway da empresa o backend cai nas variáveis `NOTIFICACAO_VONAGE_APIKEY`/`NOTIFICACAO_VONAGE_APISECRET`
   (remetente "Vonage APIs"). O SMTP já era por empresa (gateway `email`) com fallback em `NOTIFICACAO_SMTP_*`.
4. **Aparência** (nome, cor e ícone do app) pela tela do painel; sem isso o app usa o nome da empresa e a cor
   `#1976d2`.
5. **Login com Google (opcional):** ver [Google Cloud, passo a passo](#google-cloud-passo-a-passo).
6. Criar a árvore **categoria › grupo › serviço** e os **planos** no painel (categoria ou grupo sem serviço visível não aparece no app). Prestador só recebe pedidos com plano atribuído.

## Deploy

As migrations **não** rodam sozinhas (`backend/start.sh`). Rode `npm run migration:run` **antes** de subir o
código novo. São 16 migrations do módulo, timestamps `1793000000100..1793000001600`, mais 3 do login com
Google (`1793000001700..1793000001900`), 1 da imagem de categoria (`1793000002000`) e 1 da árvore de serviços (`1793000002100`), tabela abaixo:

| Migration | Cria |
|---|---|
| `1793000000100-create-servico_arquivos` | `servico_arquivos` |
| `1793000000200-create-servico_config` | `servico_config` (aparência do app) |
| `1793000000300-create-servico_categorias` | `servico_categorias` |
| `1793000000400-create-servico_planos` | `servico_planos` |
| `1793000000500-create-servico_pessoas` | `servico_pessoas` |
| `1793000000600-create-servico_prestadores` | `servico_prestadores` |
| `1793000000700-create-servico_prestador_categorias` | `servico_prestador_categorias` (removida pela `1793000002100`) |
| `1793000000800-create-servico_prestador_cidades` | `servico_prestador_cidades` |
| `1793000000900-create-servico_pedidos` | `servico_pedidos` |
| `1793000001000-create-servico_avisos` | `servico_avisos` |
| `1793000001100-create-servico_conversas` | `servico_conversas` |
| `1793000001200-create-servico_mensagens` | `servico_mensagens` |
| `1793000001300-create-servico_avaliacoes` | `servico_avaliacoes` |
| `1793000001400-create-servico_ocorrencias` | `servico_ocorrencias` |
| `1793000001500-create-servico_email_envios` | `servico_email_envios` (janela do e-mail agrupado) |
| `1793000001600-index-servico_conversas_prestador` | índice em `servico_conversas(prestador_uuid)` |
| `1793000001700-create-auth_user_identidades` | `auth_user_identidades` (contas Google ligadas a `auth_users`) |
| `1793000001800-servico_pessoas-telefone-opcional` | `servico_pessoas.telefone` passa a aceitar `NULL` |
| `1793000001900-servico_config-google_client_id` | coluna `servico_config.google_client_id` |
| `1793000002000-servico_categorias-imagem` | dono de arquivo `categoria` e coluna `servico_categorias.imagem_arquivo_uuid` |
| `1793000002100-servico-arvore` | `servico_grupos`, `servico_servicos`, `servico_prestador_servicos`, coluna `servico_pedidos.servico_uuid` (NOT NULL); remove `servico_prestador_categorias`. **Falha de propósito** ("mapeie para serviços antes de migrar") se houver qualquer linha em `servico_pedidos` ou `servico_prestador_categorias` ativa: num banco com dados reais, mapeie as categorias antigas para serviços antes. `down` recria a tabela antiga vazia |
| `1793000002800-servico_config-google_maps_key` | coluna `servico_config.google_maps_key` (`varchar(100)`, opcional) |
| `1793000002200-servico_pedidos-latitude-longitude` | colunas `servico_pedidos.latitude` e `longitude` (`numeric(9,6)`, opcionais) com CHECK: as duas ou nenhuma, dentro de ±90 / ±180 |
| `1793000002300-create-servico_cidades` | `servico_cidades` (cidades atendidas com `poligonos` jsonb); única por empresa e `cidade_ibge` entre as ativas |
| `1793000002400-servico-trajeto-midia` | parâmetros de trajeto e mídia por serviço (`pede_trajeto`, `aceita_midia`) |
| `1793000002500-servico_categorias-mostrar-no-inicio` | coluna `servico_categorias.mostrar_no_inicio` (padrão `true`): a categoria entra na faixa do início do app |
| `1793000002600-servico-grupos-servicos-icone` | coluna `icone` em `servico_grupos` e `servico_servicos` |
| `1793000002700-servico_grupos_servicos-imagem-inicio` | donos de arquivo `grupo` e `servico`; colunas `imagem_arquivo_uuid` e `mostrar_no_inicio` em `servico_grupos` (padrão `false`) e `servico_servicos` (padrão `true`) |

Observações de release:

- Sem as migrations, as rotas `/servicos/*` respondem 500. As rotas das igrejas e do Imóveis não dependem delas.
- Banco **novo do zero** não consegue rodar todas as migrations (problema pré-existente, ver
  [pendências](../../pendencias.md) B1); aplique em bancos já existentes.
- **Storage S3** obrigatório (mesmas variáveis `STORAGE_*` da imagem de login): toda a mídia vai para
  `servicos/<company_uuid>/<dono_tipo>/<uuid>.<ext>`. O bucket precisa de **CORS liberando `PUT`** a partir do
  domínio do **app**, porque a mídia do app sobe por URL pré-assinada direto do navegador. O **painel** não
  precisa: o ícone do app e a imagem de categoria passam pelo backend (multipart, como no Imóveis).
- **HTTPS obrigatório em produção** para o PWA (service worker, câmera, microfone). Servidor, DNS e certificado
  ficam com o dono do produto.
- Backend e socket usam a **mesma porta HTTP** (namespace `/servicos`); o proxy reverso precisa repassar
  WebSocket (`Upgrade`). O `SOCKET_PORT` antigo não é usado pelo módulo.
- Rodar **uma só instância** do backend por enquanto (ver [limitações](#limitações-conhecidas--pendências)).
- Confirme o `TZ` do servidor (cron diário às 3h e janelas de 7/30 dias).

### Variáveis de ambiente

Todas opcionais, com os padrões abaixo (valor inválido ou ≤ 0 cai no padrão). Constam em `backend/.env.example`.

| Variável | Padrão | Efeito |
|---|---|---|
| `SERVICOS_PEDIDO_MAX_FOTOS` | 10 | fotos por pedido |
| `SERVICOS_PEDIDO_MAX_VIDEOS` | 2 | vídeos por pedido |
| `SERVICOS_PEDIDO_MAX_AUDIOS` | 3 | áudios por pedido |
| `SERVICOS_FOTO_MAX_MB` | 10 | tamanho máximo da foto |
| `SERVICOS_VIDEO_MAX_MB` | 80 | tamanho máximo do vídeo |
| `SERVICOS_VIDEO_MAX_SEG` | 60 | duração máxima do vídeo |
| `SERVICOS_AUDIO_MAX_MB` | 10 | tamanho máximo do áudio |
| `SERVICOS_AUDIO_MAX_SEG` | 180 | duração máxima do áudio |
| `SERVICOS_PORTFOLIO_MAX_FOTOS` | 20 | fotos do portfólio do prestador |
| `SERVICOS_AVISO_SMS` | `true` | `false` desliga **só** o SMS do aviso de pedido novo (o e-mail continua); SMS de login, de contratado/finalizado e de aprovação não dependem dela |
| `SERVICOS_CADASTRO_LIMITE_IP_HORA` | 10 | cadastros públicos por IP por hora (acima → 429) |
| `SERVICOS_CADASTRO_LIMITE_EMPRESA_HORA` | 200 | cadastros públicos por empresa por hora (acima → 429) |

Outras variáveis usadas pelo módulo (já existentes, agora também documentadas no `.env.example`):

| Variável | Uso |
|---|---|
| `NOTIFICACAO_VONAGE_APIKEY` / `NOTIFICACAO_VONAGE_APISECRET` | fallback do SMS (login e avisos) quando a empresa não tem gateway `sms` |
| `NOTIFICACAO_SMTP_HOST/PORT/SECURE/USER/PASS` | fallback do e-mail (avisos, mensagens) quando a empresa não tem gateway `email` |
| `AUTH_TRUSTED_DEVICE_DAYS` | validade do dispositivo confiável do app (padrão 30 dias) |
| `STORAGE_*` | S3 da mídia |
| `REDIS_URL` | cache dos módulos, limites de SMS, limite do cadastro público, códigos de login e de confirmação de celular |
| `SERVICOS_GOOGLE_CLIENT_ID` | Client ID do Google usado pelas empresas que não informam o próprio em Aparência (vazio e sem Client ID da empresa → login com Google desligado) |
| `SERVICOS_GOOGLE_MAPS_KEY` | chave do Google Maps (Maps JavaScript API) usada pelas empresas que não informam a própria em Aparência (vazia e sem chave da empresa → o app usa o mapa do OpenStreetMap) |

Os limites de mídia também chegam ao app em `GET /servicos/publico/layout`.

## Acesso

| Grupo | Prefixo | Middlewares | Quem |
|---|---|---|---|
| Público | `/servicos/publico/*` | `DominioMiddleware` + `ModuloServicosMiddleware` | qualquer um (empresa vem do domínio) |
| App | `/servicos/app/*` | `JwtAuthMiddleware` + `ModuloServicosMiddleware` | cliente e prestador; usuário **externo** permitido |
| Painel | `/servicos/painel/*` | `JwtAuthMiddleware` + `InternoMiddleware` + `ModuloServicosMiddleware` | equipe da empresa; exclusões com `exigirAdmin` |

`company_uuid` vem sempre de `req.companyUuid`, nunca do body. Todo SQL filtra `company_uuid` e
`deleted_at IS NULL`. Módulo desligado → `403 "Módulo não habilitado para esta empresa"`. Erros são `ApiError`
com mensagem em português.

## Login e cadastro

- Login **por código sem senha**, por **SMS** (celular como `username`) ou e-mail, mais **dispositivo
  confiável**. As igrejas continuam por e-mail.
- `POST /auth/random-code-authentication/generate` aceita o celular (só dígitos, com DDD) e envia o SMS.
  Limites por telefone: **5 por hora** e **1 a cada 60 s** (contadores no Redis; se o SMS falha a reserva é
  desfeita).
- `POST /auth/random-code-authentication/validate` aceita **`trustDevice: true`** e, nesse caso, devolve
  `deviceToken` junto do `token`; o app guarda o `deviceToken` e reloga por ele sem pedir código novo
  (`TrustedDeviceUsecase`, validade `AUTH_TRUSTED_DEVICE_DAYS`).
- **Cadastro por e-mail e senha** (o que o app usa): `POST /servicos/publico/cadastro-email` com
  `{ nome, email, senha, tipo?, trustDevice? }` cria `auth_users` (e-mail em minúsculas, senha com bcrypt, **sem
  telefone**), o vínculo como usuário externo e a `servico_pessoas` cliente sem telefone, numa transação, e já
  devolve **201 `{ token, deviceToken? }`** (como o login). O e-mail **não é confirmado**; por isso nunca reaproveita
  conta: e-mail usado por qualquer `auth_users` ativo (sem diferenciar maiúsculas) → **409** "Este e-mail já tem
  cadastro. Entre com ele." (dois cadastros simultâneos com o mesmo e-mail: um advisory lock por e-mail deixa só um
  passar). Senha com **8 a 72** caracteres (400 "A senha deve ter pelo menos 8 caracteres"). Usa o mesmo limite do
  cadastro público por IP e por empresa (429). O login depois é o `POST /token-generate` (`username` = e-mail,
  `password`, `trustDevice: true`); conta sem senha (só SMS ou Google) recebe 401 "Credenciais inválidas" ali.
- Cadastro rápido por celular (legado; o app não usa mais): `POST /servicos/publico/cadastro` cria/acha o `auth_users`, o vínculo como **usuário
  externo** (`usuario-externo`, sem `position`) e a `servico_pessoas`, e dispara o SMS com o código.
  A rota é pública e não prova posse de nada, por isso:
  - **não aceita e-mail** (campo ignorado; nada é gravado em `auth_users` nem em `servico_pessoas`). O e-mail
    entra depois, já autenticado por SMS, pelo `PATCH /servicos/app/eu` (só em `servico_pessoas.email`);
  - celular que já tem `servico_pessoas` na empresa, ou cujo `auth_users` já tem vínculo com a empresa (veio de
    outro módulo), → **409** "Este celular já tem cadastro. Entre com o código." sem alterar nada;
  - `auth_users` achado pelo celular que tem **e-mail, CPF ou senha** (entra por algo além do SMS: login por
    senha usa e-mail/CPF; o login por código aceita CPF, e-mail ou celular) → **409** "Não foi possível cadastrar
    este celular. Fale com o suporte." sem alterar nada. Reaproveitar essa conta daria a ela dados que ninguém
    provou aqui (ex.: conta do Portal de Eventos com e-mail e celular livres);
  - só a conta **"só SMS"** (sem e-mail, CPF nem senha, como as criadas pelo próprio Serviços) e sem vínculo com a
    empresa é reaproveitada (só o `phone` é normalizado);
  - limite no Redis por IP (`SERVICOS_CADASTRO_LIMITE_IP_HORA`, padrão 10/h) e por empresa
    (`SERVICOS_CADASTRO_LIMITE_EMPRESA_HORA`, padrão 200/h) → **429** "Muitas tentativas. Tente mais tarde.".
    O IP é o `req.ip` (o `main.ts` usa `trust proxy`, então vale o `X-Forwarded-For` do nginx).
- Celular: só dígitos com DDD, **10 ou 11 dígitos** (sem `55`); obrigatório e **único por empresa** entre as
  `servico_pessoas` ativas.
- A mesma pessoa pode ser cliente e prestador (flags `eh_cliente`/`eh_prestador`).

## Login com Google

"Entrar com Google" usa o Google Identity Services: o app mostra o botão do Google, recebe um **ID token**
(`credential`) e o manda ao backend, que o valida com `google-auth-library` (`VerificadorGoogleOAuth`, assinatura e
`audience` = Client ID da empresa). O botão só aparece se a empresa tem Client ID (`googleClientId` em
`GET /publico/layout`, `null` desliga).

**Client ID.** Vem de `servico_config.google_client_id` (painel → Serviços → Aparência, formato
`<número>-<texto>.apps.googleusercontent.com`; outro formato → 400 "Client ID do Google inválido"; vazio salva `null`)
ou, sem ele, de `SERVICOS_GOOGLE_CLIENT_ID`. Sem nenhum dos dois, as rotas respondem 404.

### Tabela `auth_user_identidades`

`uuid`, `created_at/updated_at/deleted_at`, `user_uuid` (FK `auth_users`, `ON DELETE CASCADE`), `provedor`
(`google`), `sub`, `email` (e-mail do Google na hora do vínculo, só informativo). Dois índices únicos parciais
(`deleted_at IS NULL`): `(provedor, sub)` (uma conta Google só liga a um cadastro) e `(user_uuid, provedor)` (um
cadastro só tem uma conta Google). A tabela é de `auth`, não do módulo: serve a qualquer módulo no futuro.

### Regra: vínculo pelo `sub`, nunca pelo e-mail

A conta é achada **só pelo `sub`** do Google. Se o `sub` é novo e o e-mail já existe em `auth_users`, o backend
**não junta** as contas: responde 409. Motivo: `auth_users` é compartilhado com os outros módulos (igrejas,
Imóveis, Portal de Eventos), onde o e-mail pode nunca ter sido confirmado; juntar por e-mail deixaria quem cadastrou
o e-mail de outra pessoa tomar a conta dela. Quem já tem conta conecta o Google **depois de entrar pelo celular**
(`POST /app/eu/google`), provando a posse da conta existente. Só e-mail **verificado** pelo Google
(`email_verified`) é aceito.

### Google Cloud, passo a passo

Cada empresa pode ter o próprio Client ID (recomendado: a tela de consentimento mostra o nome dela) ou todas usarem o
do ambiente (`SERVICOS_GOOGLE_CLIENT_ID`).

1. No [Google Cloud Console](https://console.cloud.google.com), crie ou escolha um projeto.
2. **APIs e serviços → Tela de permissão OAuth**: configure o app (nome, e-mail de suporte, logotipo opcional).
   Tipo **Externo**; escopos básicos (`openid`, `email`, `profile`) não exigem verificação. Enquanto estiver em
   "Teste", só os e-mails cadastrados como usuários de teste conseguem entrar; **publique** o app para abrir ao público.
3. **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**, tipo de aplicativo
   **"Aplicativo da Web"**.
4. Em **Origens JavaScript autorizadas**, adicione a origem do app de cada empresa **exatamente como o navegador a
   envia: esquema + host + porta**, sem barra no fim e sem caminho (`https://app.umtrampo.com.br`; em dev,
   `http://localhost:9100`). Diferença de esquema, `www` ou porta faz o botão falhar. Se a empresa abre o app por
   mais de um domínio, cadastre todos.
5. **URIs de redirecionamento não são necessários** (o fluxo devolve o token por JavaScript, sem redirecionar).
6. Crie e copie o **ID do cliente** (`...apps.googleusercontent.com`; o segredo do cliente não é usado).
7. Cole o ID em **painel → Serviços → Aparência → Client ID do Google** e salve (ou defina
   `SERVICOS_GOOGLE_CLIENT_ID` no backend para valer para todas as empresas sem ID próprio). O botão aparece no app
   no próximo carregamento do layout. Para desligar, esvazie o campo (e a variável, se houver).

### Google Maps (marcar o local do pedido)

O mapa em que o cliente marca o local do serviço usa o Google Maps quando há chave: a da empresa
(**painel → Serviços → Aparência → Chave do Google Maps**, formato `AIza` + 35 caracteres; inválida → 400
"Chave do Google Maps inválida") ou, sem ela, `SERVICOS_GOOGLE_MAPS_KEY`. Ela chega ao app em
`GET /servicos/publico/layout` (`googleMapsKey`). Sem nenhuma, ou se o script do Google não carregar, o app usa o
mapa do OpenStreetMap (Leaflet).

No Google Cloud Console: ative a **Maps JavaScript API** no projeto, crie uma **chave de API** em Credenciais e
**restrinja** a chave a sites (referenciadores HTTP: o domínio do app de cada empresa, ex.
`https://app.untrampo.com.br/*`; em dev, `http://localhost:9100/*`) e à API Maps JavaScript. A chave fica visível no
navegador, então a restrição é o que impede o uso por terceiros.

### Rotas

| Rota | Corpo | Resposta e erros |
|---|---|---|
| `POST /servicos/publico/google` | `{ credential, trustDevice? }` | 200 `{ token, deviceToken? }` (igual ao login por código; `deviceToken` só com `trustDevice: true`). 404 "Login com Google não está disponível"; 401 "Não foi possível validar sua conta Google" (token inválido, sem `sub`/e-mail ou e-mail não verificado); 409 "Este e-mail já tem conta. Entre pelo celular e conecte o Google no seu perfil."; 403 "Não foi possível entrar com esta conta Google" (usuário removido); 429 "Muitas tentativas. Tente mais tarde." (limite do cadastro por IP e por empresa, só quando cria conta) |
| `POST /servicos/app/eu/google` (JWT) | `{ credential }` | 204. Mesmos 404/401; 409 "Esta conta Google já está ligada a outro cadastro"; 409 "Seu cadastro já tem uma conta Google". Repetir com a conta já ligada ao próprio usuário é 204 sem mudar nada |
| `POST /servicos/app/eu/celular` (JWT) | `{ telefone }` | 200 `{ telefone }` (mascarado). 400 "Celular inválido"; 409 "Seu celular já está confirmado"; 409 "Este celular já tem cadastro. Entre por ele."; 429 "Muitas tentativas. Tente mais tarde." |
| `POST /servicos/app/eu/celular/confirmar` (JWT) | `{ codigo }` | 200 `{ pessoa }` com o telefone gravado. 400 "Código inválido ou expirado"; 409 "Seu celular já está confirmado"; 409 "Este celular já tem cadastro. Entre por ele." |

`GET /servicos/app/eu` passa a devolver também `temGoogle` (boolean).

**Primeiro acesso.** Cria numa transação o `auth_users` (nome e e-mail do Google; sem telefone, CPF ou senha), o
vínculo com a empresa como usuário externo, a `servico_pessoas` (cliente PF, **sem telefone**) e a identidade. Dois
primeiros acessos simultâneos com o mesmo `sub` terminam na mesma conta. Acessos seguintes só garantem o vínculo e a
pessoa na empresa (conta que veio de outra empresa/módulo ganha o vínculo aqui).

### Celular opcional

Celular **nunca é exigido**: quem se cadastra por e-mail e senha ou entra pelo Google pede, contrata e vira prestador
sem ele. O painel, as listagens, o contato e os trabalhos aceitam `telefone` nulo (aparece vazio); o contato liberado
após a contratação traz também o `email`. Sem telefone, os avisos saem só por e-mail. Confirmar um celular pelo Perfil
continua possível (abaixo) e passa a valer para SMS e para entrar com código.

### Confirmação do celular

1. `POST /app/eu/celular`: normaliza o número (10 ou 11 dígitos), recusa se já é de outra pessoa da empresa ou de
   outro usuário vinculado à empresa e envia o SMS ("<nome do app>: seu código para confirmar o celular é NNNNNN").
2. O código (6 dígitos) fica no Redis em `servicos_celular:<empresa>:<pessoa>` junto com o número pretendido, vale
   **600 s** (a validade **não** é renovada por palpite) e aceita **5 palpites**;
   o quinto errado descarta o código. Pedir de novo troca o código e o número.
3. `POST /app/eu/celular/confirmar`: com o código certo grava o número em `servico_pessoas.telefone` e em
   `auth_users.phone` (**só se a conta ainda não tem telefone de login**; quem já tem mantém o login por SMS e as
   outras empresas intactos) numa transação (o índice único parcial `(company_uuid, telefone)` resolve a corrida entre duas
   pessoas: 409). O código certo vale uma vez só.

Limites: **5 pedidos de código por hora por pessoa** (a rota aceita qualquer número, então o limite por número do
SMS não basta) e, por número, os limites do SMS de login (1 a cada 60 s e 5 por hora). Se o SMS falha, o pedido da
pessoa e a reserva do número são devolvidos. Trocar um celular **já confirmado** está fora do escopo (409).
**Não há teto total de SMS de confirmação por empresa**: o custo é limitado só pelos limites do cadastro (por IP e
por empresa) vezes 5 pedidos por hora por pessoa; uma mesma conta Google que entra em N empresas pode gerar 5×N
pedidos por hora.

Quem já tem celular de login (`auth_users.phone`) e entra numa empresa nova pelo Google recebe `servico_pessoas.telefone`
a partir dele (sem confirmar de novo), desde que o número não seja de outra pessoa ativa nem de outro usuário vinculado
à empresa; senão fica sem telefone e o portão pede a confirmação.

### Contador atômico no cache

`ConnectionCacheInterface.incrementar(chave, campo, ttlSegundos, por = 1)` (Redis: script Lua com `HINCRBY` e
`EXPIRE` só se a chave ainda não tem validade) devolve o novo valor. É atômico, então rajadas paralelas não furam os
limites, e não renova o TTL. Usado pelo limite do cadastro (`LimiteCadastroServicos`, que desfaz com `por = -1` ao
barrar), pelos pedidos e palpites do celular e pelos contadores de SMS.

## Tabelas

Todas com `uuid` PK, `company_uuid` (FK `auth_companies`, `ON DELETE CASCADE`), `created_at`, `updated_at`,
`deleted_at`.

| Tabela | Observações |
|---|---|
| `servico_categorias` | `nome` (único por empresa, sem diferenciar maiúsculas, entre ativas), `icone` (nome de ícone material), `imagem_arquivo_uuid` (arquivo `categoria`, opcional), `ordem`, `ativa` |
| `servico_cidades` | cidades atendidas: `cidade_ibge`, `cidade`, `uf` (do IBGE) e `poligonos` (jsonb: lista de polígonos, cada um lista de `{ latitude, longitude }` com 3+ pontos, sem repetir o primeiro no fim; até 50 polígonos de até 1000 pontos) |
| `servico_planos` | `nome`, `prioridade` (1 = mais alta; única entre ativos), `atraso_aviso_minutos`, `valor_mensal` e `dias_gratis` (usados só na etapa 2), `ativo` |
| `servico_pessoas` | `user_uuid` (único por empresa), `tipo` PF/PJ, `documento` (só dígitos; nulo para cliente, obrigatório para prestador; único), `nome`, `nome_fantasia`, `telefone` (**nulo** para quem entrou pelo Google e ainda não confirmou o celular), `email`, `endereco_*`, `cidade_ibge`, `eh_cliente`, `eh_prestador`, `foto_arquivo_uuid` |
| `servico_prestadores` | 1:1 com a pessoa: `descricao`, `status` (`pendente/aprovado/recusado/suspenso`), `motivo_status`, `plano_uuid`, `aprovado_em/por`, `nota_media`, `avaliacoes_qtd` |
| `servico_grupos` | `categoria_uuid`, `nome` (1..80; único por categoria, sem diferenciar maiúsculas, entre não excluídos), `ordem`, `ativo` |
| `servico_servicos` | `grupo_uuid`, `nome` (1..80; único por grupo), `ordem`, `ativo` |
| `servico_prestador_servicos` | serviços que o prestador faz (único `(prestador_uuid, servico_uuid)`); substitui `servico_prestador_categorias` |
| `servico_prestador_cidades` | cidades atendidas (cidade por código IBGE, lista estática em `cidades/municipios.json`) |
| `servico_arquivos` | toda mídia: `dono_tipo` (`pedido/portfolio/mensagem/foto_pessoa/icone_app/categoria`), `midia` (`foto/video/audio`), `path`, `mime`, `tamanho_bytes`, `duracao_segundos`, `confirmado` |
| `servico_config` | aparência por empresa: nome do app, cor primária, ícone, `google_client_id` (nulo → usa `SERVICOS_GOOGLE_CLIENT_ID`), `google_maps_key` (nulo → usa `SERVICOS_GOOGLE_MAPS_KEY`) |
| `servico_pedidos` | `cliente_uuid`, `servico_uuid` (o que foi pedido), `categoria_uuid` (derivada do serviço na criação; serve de filtro), `titulo`, `descricao`, `quando`, `endereco_*`, `latitude`/`longitude` (opcionais), `status`, `prestador_contratado_uuid`, `contratado_em`, `finalizado_em`, `cancelado_em`, `expira_em` |
| `servico_avisos` | fila de ondas: único `(pedido_uuid, prestador_uuid)`, `liberar_em`, `enviado_em`, `canal`, `erro` |
| `servico_conversas` | único `(pedido_uuid, prestador_uuid)`, `status` (`ativa/somente_leitura`), `ultima_mensagem_em` |
| `servico_mensagens` | `autor_pessoa_uuid`, `texto`, `arquivo_uuid` (foto ou áudio), `sistema`, `lida_em` |
| `servico_avaliacoes` | `pedido_uuid` único, `nota` 1..5, `comentario`, `comentario_oculto` |
| `servico_ocorrencias` | `pedido_uuid` único, `tipo` `nao_realizado`, `relato`, `status` (`aberta/resolvida`), `resolvida_por_uuid`, `resolvida_em`, `observacao_empresa` |
| `servico_email_envios` | último e-mail de "mensagem nova" por `(conversa, destinatário)` |

## Regras de domínio

**Cidade pelo perímetro.** Pedido com `latitude`/`longitude` **não** usa a cidade nem exige o bairro enviados: a
cidade é a de `servico_cidades` (da empresa) cujo algum polígono contém o ponto (`LocalizarCidadeUsecase`, ray casting
em `cidades/perimetro.ts`; se mais de uma contiver, vale a primeira por UF e nome). O pedido grava cidade, UF e IBGE
dessa cidade e vai para os prestadores que atendem nela, como qualquer pedido. Ponto fora de todos os perímetros (ou
empresa sem nenhum) → **400** "O local marcado fica fora da área atendida". Sem coordenadas, cidade e bairro continuam
obrigatórios. Sem bairro, os avisos dizem "em <cidade>".

**Ciclo do pedido** (`pedidos/pedido.entity.ts`)

```
aberto ─contratar─► contratado ─finalizar (prestador)─► finalizado ─avaliar (cliente)─► avaliado
  ├─cancelar (cliente)─► cancelado                 └─não realizado (cliente, ≥ 7 dias)─► nao_realizado (+ocorrência)
  └─30 dias sem contratação─► expirado
```

- **Criar:** `servicoUuid` de serviço **visível** (senão 400 "Serviço inválido"), `endereco.cidadeIbge` válido, `endereco.bairro` e (descrição, foto ou áudio —
  vídeo sozinho não basta) obrigatórios; `titulo` opcional (padrão: nome do serviço); CEP, se vier, com 8 dígitos. `expira_em = criado + 30 dias`. Na mesma transação gera os avisos (ver abaixo).
- **Contratar:** só `aberto` e só prestador **com conversa** no pedido. Transação com `SELECT ... FOR UPDATE`
  no pedido: demais conversas viram `somente_leitura` com mensagem de sistema ("O cliente fechou com outro
  prestador") e avisos pendentes deixam de sair.
- **Cancelar:** só `aberto`; conversas viram `somente_leitura`. Depois de contratado não se cancela.
- **Finalizar:** só o prestador contratado, só `contratado`; o cliente é avisado para avaliar.
- **Avaliar:** só o cliente, só `finalizado`, uma vez, **nota 1..5**; recalcula `nota_media`/`avaliacoes_qtd`
  na mesma transação.
- **Não realizado:** só o cliente, só `contratado` e a partir de **7 dias** após `contratado_em`; cria a
  ocorrência `aberta`, não gera avaliação nem mexe na nota.
- **Expirar:** cron diário (3h) marca `aberto` com `expira_em < now()` como `expirado`.

**Avisos em ondas.** Ao criar o pedido, são elegíveis os prestadores `aprovado`, com plano, que fazem o
**serviço** (`servico_prestador_servicos`) **e** atendem a cidade do pedido e não são o próprio cliente. Cada um recebe uma linha em `servico_avisos`
com `liberar_em = pedido.created_at + plano.atraso_aviso_minutos`. **`liberar_em` governa tudo:** antes dele o
pedido **não existe** para o prestador (lista, detalhe, mídia e início de conversa respondem 404). Prestador
aprovado depois do pedido criado não entra. `ServicosCron` (a cada minuto, `FOR UPDATE SKIP LOCKED`) envia os
avisos vencidos de pedidos ainda abertos: e-mail pelo SMTP da empresa e SMS curto (`"<nome do app>: <texto>"`, ex.: "novo pedido de Geladeira em Centro" — nome do **serviço** e bairro),
registrando `enviado_em`, `canal` e `erro`. O instante de referência é o `now()` do banco. Todo aviso reivindicado
de pedido aberto emite `pedido:liberado` para a pessoa, qualquer que seja o canal (ou a falha). Com
`SERVICOS_AVISO_SMS=false` o aviso sai só por e-mail. A expiração diária segue nos outros pedidos se um falhar
(o erro é logado).

**Privacidade.** Antes da contratação o prestador vê só **bairro e cidade**. Depois, cliente e prestador
contratado veem o contato um do outro — telefone (pode ser nulo) e e-mail (`GET /servicos/app/pedidos/:uuid/contato`) —
e o prestador vê o endereço completo, com `latitude`/`longitude` quando o cliente marcou o local. Quem não foi
contratado nunca recebe telefone, e-mail, endereço nem coordenadas (elas só saem no detalhe do cliente dono, nos
trabalhos e no contato do prestador contratado e no painel).

**Árvore (categoria › grupo › serviço).** Pedido e perfil do prestador apontam só para **serviço**; categoria e grupo organizam.
- *Visível:* o serviço está ativo e não excluído, e o grupo e a categoria dele também. Só o visível aparece na vitrine, aceita pedido novo e gera aviso; categoria ou grupo sem nenhum serviço visível não aparece. Desativar não mexe em pedidos abertos nem em avisos já gerados.
- *Auto-ligação:* ao criar um serviço, na mesma transação, ele é ligado a todo prestador que tinha **todos** os serviços visíveis do grupo antes (grupo sem serviço visível não liga ninguém; quem marcou só parte não é ligado). Ligações que passariam o prestador de 300 serviços visíveis são puladas.
- *Exclusão* (soft delete, só admin): categoria com grupo, grupo com serviço e serviço com pedido ou prestador ligado → 409 (ex.: "Serviço em uso: desative em vez de excluir"). Grupo e serviço não mudam de pai; só nome, ordem e `ativo`.

**Prestador.** `pendente` ao salvar o perfil pela primeira vez; a equipe aprova (escolhendo o plano), recusa
(motivo), suspende (motivo) e reativa; o prestador recebe e-mail em cada mudança. Suspenso/recusado não recebe
avisos nem vê pedidos novos; conversas em andamento continuam. Editar serviços/cidades não exige nova
aprovação; documento e nome voltam o status de `aprovado` para `pendente`, e o prestador `recusado` volta a
`pendente` ao salvar o perfil (reenvio). Cidades: no máximo 50 ("Escolha no máximo 50"); serviços: de 1 a **300** ("Escolha ao menos um serviço" / "Escolha no máximo 300 serviços"). O perfil devolve só os serviços **visíveis**; o `PUT` troca só as marcações visíveis e **preserva** as de serviços ocultos (desativados, ou de grupo/categoria desativados ou excluídos), que voltam a valer quando o serviço volta a ser visível; o limite de 300 conta só os visíveis. Uuid inexistente ou oculto no envio → 400 "Serviço inválido".
A foto de perfil confirmada não substitui a anterior sozinha: a troca (ou remoção) acontece ao salvar o perfil
(`PUT /prestador`) com o novo `fotoArquivoUuid`; aí as outras fotos da pessoa saem do banco e do S3.

**Chat.** A conversa nasce quando o **prestador** (com aviso liberado) envia a primeira mensagem
("Tenho interesse"); o cliente não inicia. Mensagem = texto e/ou um anexo (foto ou áudio). `somente_leitura`
não aceita mensagem. Quem recebe sem estar com socket conectado recebe **e-mail agrupado**: no máximo
**1 a cada 15 min por conversa e destinatário**.

**Mídia.** Limites pelas variáveis `SERVICOS_*`. Formatos: foto jpeg/png/webp/heic; vídeo mp4/webm/mov; áudio
webm/ogg/m4a/mp3. Fluxo: `solicitar` (valida tipo, formato, tamanho, duração e dono; devolve `uuid` e
`uploadUrl` pré-assinada de PUT, 15 min) → o app envia direto ao S3 → `confirmar`. Na cota do pedido, arquivo
ainda sem pedido conta por 24 h se confirmado e só nos primeiros 15 min se nunca foi confirmado. Leitura sempre por URL
assinada de 10 min, só para quem pode ver o dono (cliente do pedido, prestador com aviso liberado,
participantes da conversa, equipe; portfólio de prestador aprovado: qualquer logado da empresa). O ícone do app
(`icone_app`) e a imagem de categoria (`categoria`) são da empresa: só a equipe envia, pelo painel, e o arquivo
**passa pelo backend** (multipart no campo `arquivo`), que confere o formato pelos bytes iniciais e o limite de
foto, grava no storage e registra o arquivo já confirmado (falha no storage desfaz o registro). Ícone só PNG;
categoria em JPG, PNG ou WebP (sem HEIC, porque aparece no app em qualquer navegador). Esses dois tipos nunca
usam `solicitar`/`confirmar`.

## Endpoints

Resposta de sucesso: `{ success: true, data, meta? }` nas rotas do painel; as rotas `/app` e `/publico`
devolvem o objeto/lista direto. `:uuid` malformado → 404.

### Público (`/servicos/publico`)

| Método e rota | Notas |
|---|---|
| `GET /cidades?busca=&uf=` | lista de municípios IBGE (estática) |
| `GET /categorias` | **árvore** só com o visível, ordenada por `ordem, nome` em cada nível: `[{ uuid, nome, icone, imagemUrl, grupos: [{ uuid, nome, servicos: [{ uuid, nome }] }] }]` (`imagemUrl` assinada por 24 h; `null` sem imagem). Uma chamada serve a grade, a página da categoria e a busca do app |
| `GET /layout` | `nomeApp`, `corPrimaria`, `iconeUrl`, `googleClientId` (ou `null`), `limites` de mídia |
| `GET /manifest.webmanifest` | manifest PWA da empresa (`application/manifest+json`); com `Origin` (sem header `platform`) os ícones padrão, `start_url` e `scope` saem absolutos nessa origem (`https://app.exemplo/icons/icon-192x192.png`), senão relativos |
| `POST /cadastro-email` | `{ nome, email, senha, tipo?, trustDevice? }` → 201 `{ token, deviceToken? }`; cria usuário externo e pessoa sem telefone (400/409/429, ver acima) |
| `POST /cadastro` | `{ nome, telefone, tipo? }` → 201; cria usuário externo e pessoa (e-mail não é aceito; 409/429, ver acima). Legado: o app usa `/cadastro-email` |
| `POST /google` | `{ credential, trustDevice? }` → 200 `{ token, deviceToken? }` (ver [Login com Google](#login-com-google)) |

### App (`/servicos/app`, JWT)

| Método e rota | Notas |
|---|---|
| `GET /eu` / `PATCH /eu` | cadastro da pessoa logada (`GET` inclui `temGoogle`) |
| `POST /eu/google` | `{ credential }` → 204; conecta a conta Google ao cadastro logado |
| `POST /eu/celular` · `POST /eu/celular/confirmar` | `{ telefone }` → `{ telefone }` mascarado; `{ codigo }` → `{ pessoa }` (ver [Login com Google](#login-com-google)) |
| `POST /arquivos/solicitar` | `{ donoTipo, donoUuid?, midia, mime, tamanhoBytes, duracaoSegundos? }` → 201 `{ uuid, uploadUrl }`; nunca aceita `icone_app` nem `categoria` |
| `POST /arquivos/:uuid/confirmar` | confirma o upload |
| `GET /arquivos/:uuid/url` | URL assinada de leitura (checa quem pode ver) |
| `POST /pedidos` | cliente cria: `{ servicoUuid, titulo?, descricao?, quando?, endereco: { cidadeIbge?, bairro?, cep?, ..., latitude?, longitude? }, arquivosUuids? }` → 201 `{ uuid }`. Latitude e longitude são opcionais, as duas ou nenhuma (número ou texto com ponto/vírgula), dentro de ±90 / ±180 e gravadas com 6 casas; senão 400 "Localização inválida". Com elas, a cidade vem do perímetro e o bairro é opcional (ver "Cidade pelo perímetro"); sem elas, `cidadeIbge` e `bairro` são obrigatórios |
| `GET /pedidos/cidade-do-local?latitude=&longitude=` | `{ cidade: { ibge, nome, uf } \| null }`: a cidade atendida cujo perímetro contém o ponto (o app mostra antes de enviar) |
| `GET /pedidos/meus` | pedidos do cliente (traz `servicoUuid` e `servicoNome` planos, mais `categoriaNome`) |
| `GET /pedidos/:uuid` | detalhe do cliente: pedido (com `servicoUuid`/`servicoNome` planos e `categoriaUuid`/`categoriaNome`), `arquivos` e `interessados`; cada interessado traz `prestadorUuid`, `nome`, **`descricao`**, `fotoUrl` (URL assinada ou `null`), `notaMedia`, `avaliacoesQtd`, `conversaUuid`, **`portfolioUuids`** (fotos do portfólio) e **`comentarios`** (até 3 últimos não ocultos: `nota`, `comentario`, `criadaEm`) |
| `POST /pedidos/:uuid/cancelar` | só `aberto` |
| `POST /pedidos/:uuid/contratar` | `{ prestadorUuid }` (não exige celular) |
| `GET /pedidos/:uuid/contato` | telefone (e endereço, para o prestador) após a contratação |
| `POST /pedidos/:uuid/avaliar` | `{ nota, comentario? }` |
| `POST /pedidos/:uuid/nao-realizado` | `{ relato? }` |
| `PUT /prestador` | (não exige celular) perfil de prestador: `tipo`, `documento`, `nome`, `nomeFantasia`, `descricao`, `servicosUuids` (1..300), `cidadesIbge`, `fotoArquivoUuid`, `portfolioUuids`; primeira vez → `pendente`; o perfil (`GET /eu`/prestador) devolve `servicos: [{ uuid, nome }]` |
| `GET /prestador/pedidos` | pedidos liberados para o prestador (respeita `liberar_em`); `servico` é o nome (string) |
| `GET /prestador/pedidos/:uuid` | detalhe (404 antes da onda); `servico` é o nome (string) |
| `POST /prestador/pedidos/:uuid/interesse` | `{ texto }` (obrigatório; sem anexo) → 201; cria a conversa |
| `GET /prestador/trabalhos` | pedidos contratados do prestador; `servico` é o nome (string) |
| `POST /prestador/trabalhos/:uuid/finalizar` | só o contratado |
| `GET /prestador/avaliacoes` | avaliações recebidas pelo prestador logado |
| `GET /conversas` | conversas da pessoa, com não lidas |
| `GET /conversas/:uuid/mensagens?antesDe=` | histórico paginado |
| `POST /conversas/:uuid/mensagens` | `{ texto?, arquivoUuid? }` → 201 |
| `POST /conversas/:uuid/lidas` | marca como lidas |

### Painel (`/servicos/painel`, interno)

| Método e rota | Notas |
|---|---|
| `GET /cidades`, `POST /cidades`, `PATCH /cidades/:uuid`, `DELETE /cidades/:uuid` | cidades atendidas e perímetros. Corpo: `cidadeIbge` (município do IBGE; nome e UF vêm dele), `poligonos` (lista; cada polígono com 3+ pontos `{ latitude, longitude }`; vazio vale). Mesma cidade duas vezes → 409 "Esta cidade já está cadastrada"; perímetro com menos de 3 pontos → 400; exclusão só admin |
| `GET /municipios?busca=&uf=` | busca de municípios do IBGE por nome (sem acento), até 20, para o cadastro de cidades |
| `GET /categorias` | **árvore completa** (inclusive inativos e ramos vazios): categoria (com `imagemUrl`) → `grupos` → `servicos` |
| `POST /categorias`, `PATCH /categorias/:uuid`, `DELETE /categorias/:uuid` | exclusão só admin (409 se tem grupo ou pedido). Corpo: `nome`, `icone`, `ordem`, `ativa`, `imagemArquivoUuid` (ausente mantém; `null`/vazio remove; uuid de arquivo `categoria` confirmado da empresa, senão 400 "Imagem inválida"). |
| `POST /grupos`, `PATCH /grupos/:uuid`, `DELETE /grupos/:uuid` | corpo: `categoriaUuid` (só no POST), `nome` (1..80), `ordem`, `ativo`; nome repetido na categoria → 409; exclusão só admin, 409 se tem serviço |
| `POST /servicos`, `PATCH /servicos/:uuid`, `DELETE /servicos/:uuid` | corpo: `grupoUuid` (só no POST), `nome`, `ordem`, `ativo`; o POST faz a auto-ligação; exclusão só admin, 409 se tem pedido ou prestador ligado |
| `POST /catalogo-base` | só admin; cadastra o catálogo de `@modules/servicos/categorias/seed-service-catalog.json` (validado ao usar; `id`, `code`, `slug` e `description` são ignorados) **só acrescentando o que falta**: casa pelo nome sem diferenciar maiúsculas dentro do mesmo pai e não altera nome, ordem, ativo, ícone nem imagem do que já existe; inativos do arquivo entram inativos; uma transação, `INSERT … ON CONFLICT DO NOTHING` nos índices de `lower(nome)`; serviço novo em grupo que já existia faz a auto-ligação. Resposta `201 { categorias, grupos, servicos, existentes, ligados }` (criados, já existentes, marcações da auto-ligação) |
| `POST /categorias/imagem` | multipart, campo `arquivo` → 201 `{ uuid }`: só JPG, PNG ou WebP pelos bytes ("Envie a imagem em JPG, PNG ou WebP"), limite de foto (`SERVICOS_FOTO_MAX_MB`); vira arquivo `categoria` confirmado, sem pessoa. Depois mande o `uuid` em `imagemArquivoUuid` |
| `GET /planos`, `POST /planos`, `PATCH /planos/:uuid`, `DELETE /planos/:uuid` | exclusão só admin |
| `GET /prestadores?...`, `GET /prestadores/:uuid` | filtros de status, `categoria` e `servico` (via serviços do prestador), cidade e busca; detalhe com perfil, portfólio e avaliações |
| `POST /prestadores/:uuid/aprovar` | `{ planoUuid }` (obrigatório) |
| `POST /prestadores/:uuid/recusar` · `/suspender` | `{ motivo }` |
| `POST /prestadores/:uuid/reativar` | volta a `aprovado` |
| `PATCH /prestadores/:uuid/plano` | `{ planoUuid }` |
| `GET /pedidos?...`, `GET /pedidos/:uuid` | consulta (status, `categoria` — pela `categoria_uuid` do pedido —, `servico`, cidade, período); detalhe **sem** conversas |
| `GET /ocorrencias`, `GET /ocorrencias/:uuid`, `POST /ocorrencias/:uuid/resolver` | `{ observacao }` |
| `GET /avaliacoes`, `POST /avaliacoes/:uuid/ocultar-comentario`, `POST /avaliacoes/:uuid/exibir-comentario` | a nota continua contando |
| `GET /aparencia`, `PUT /aparencia` | `{ nomeApp (até 60), corPrimaria (#RRGGBB), iconeArquivoUuid?, googleClientId? }` |
| `POST /arquivos/icone-app` | multipart, campo `arquivo` → 201 `{ uuid }`: só PNG pelos bytes ("Envie o ícone em PNG"), limite de foto; depois mande o `uuid` em `PUT /aparencia` |

## Tempo real (Socket.IO)

`ServicosGateway`, namespace **`/servicos`**, mesma porta HTTP do backend. Autenticação **no handshake**
(`auth: { token }` com o JWT): o token precisa ser válido, a `Origin`/`Tenant` precisa ser da mesma empresa do
token, o módulo precisa estar ligado e o usuário precisa ter cadastro de pessoa. Cada pessoa entra na sala
`c:<companyUuid>:p:<pessoaUuid>`. Eventos (só ids e status; o app busca o resto pelo REST, que é a fonte da
verdade): `mensagem:nova`, `conversa:atualizada`, `pedido:atualizado`, `pedido:liberado`. Sem socket, o app
faz polling (~10 s na conversa aberta). Recusa de autorização responde `connect_error` com "não autorizado" (o
app para de tentar até o token mudar); falha de banco/Redis responde "erro temporário" (logada; o app segue
reconectando).

## Concorrência

Contratar, cancelar, finalizar, avaliar e registrar "não realizado" travam o pedido com `SELECT ... FOR UPDATE`
(`pedidos/travarPedido.ts`) e decidem sobre o estado travado. O envio de avisos usa `SKIP LOCKED`. O e-mail
agrupado reivindica a vaga com um upsert atômico antes de enviar.

## Testes

Integração no banco `kehila` (container `kehila-database`, porta 5437; nunca containers `flow-*`), com
empresas de teste de uuid fixo (únicos por suíte) apagadas por `company_uuid`; as suítes de Serviços rodam também
em paralelo (sem `-i`). `--forceExit` por causa de handles Redis de auth que já existiam.

```bash
cd backend
npx jest -i --forceExit src/@modules/servicos src/http/servicos src/@modules/auth src/@modules/notificacao src/http/middleware
npx tsc --noEmit --incremental false
```

Prioridades cobertas: isolamento por empresa, `liberar_em` (lista, detalhe, mídia e conversa), contratação
concorrente, transições de status e permissões, limites de SMS, privacidade de telefone/endereço.

## Limitações conhecidas / pendências

- **Socket em uma instância só.** `estaOnline` e as salas valem na instância atual; com várias réplicas é
  preciso o `@socket.io/redis-adapter`. O **JWT é validado só no handshake**: token expirado ou usuário
  removido continua conectado até a conexão cair.
- **Cada aviso tem uma única tentativa de envio.** Falha grava `erro` e o aviso não é reenviado.
- **O e-mail agrupado consome a janela de 15 min mesmo quando falha**: a vaga é reivindicada antes do envio,
  então uma falha silencia novos e-mails da conversa até a janela passar.
- **Etapa 2 não feita:** mensalidade pelo Financeiro/Asaas (Pix/cartão), tolerância de atraso, bloqueio e
  liberação automáticos (`valor_mensal` e `dias_gratis` já existem no plano, sem uso).
- **Etapa 3 não feita:** push notification (web push, FCM/APNs) e apps de loja (Capacitor).
- **Login com Google:** não há como desconectar o Google do cadastro; não há junção assistida de contas (e-mail
  que já tem conta → 409, o usuário entra pelo celular e conecta). Se esse e-mail pertence a uma conta de **outro
  módulo** que não tem celular, a mensagem "entre pelo celular" engana e a pessoa não consegue entrar: o suporte
  precisa resolver à mão (a mensagem é fixada pelo spec); não há teto total de SMS de confirmação de celular por
  empresa (5 pedidos/h por pessoa × limites do cadastro; uma conta Google em N empresas gera 5×N/h); o painel não tem login com Google; trocar um
  celular já confirmado não é possível; um vínculo/pessoa **removido pela empresa** (soft delete) é **recriado** pelo
  login com Google (e pelo cadastro por SMS) — política de produto a definir.
- Lista de cidades IBGE é estática (`cidades/municipios.json`); não há raio em km nem integração com WhatsApp
  (o app só abre o link `wa.me` com o telefone liberado).

Ver também a seção "Serviços (etapa 1)" em [pendências](../../pendencias.md).
