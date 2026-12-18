# Serviços — Entrar com Google: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Login com Google no app de Serviços, com celular confirmado por SMS exigido só ao contratar ou virar prestador.

**Architecture:** Identidade Google gravada em `auth_user_identidades` pelo `sub`; o backend valida o ID token com `google-auth-library` atrás de uma interface (`VerificadorGoogle`) e emite o mesmo `{ token, deviceToken? }` do login por SMS. `servico_pessoas.telefone` passa a aceitar `NULL`; um fluxo próprio de confirmação de celular grava o número em `servico_pessoas` e `auth_users`. Portões em contratar e salvar perfil de prestador.

**Tech Stack:** NestJS 11 + SQL puro (TypeORM `query`), PostgreSQL, Redis (`hub.cache`), `google-auth-library`; app Quasar 2 / Vue 3 / Pinia (PWA) com Google Identity Services; painel Quasar.

**Spec:** `docs/superpowers/specs/2026-12-18-servicos-login-google-design.md`

## Global Constraints

- Testes do backend só contra o banco `kehila` (container `kehila-database`, porta 5437) e Redis `kehila-redis` (6378). Nunca containers `flow-*`, `start-*`, `one-*`. Nunca `migration:revert` no banco compartilhado.
- Rodar testes com `npx jest <caminho> -i --forceExit` dentro de `backend/`.
- Frontend e app exigem Node 22: `export PATH=/home/dione/.nvm/versions/node/v22.22.3/bin:$PATH`.
- Nunca `git stash` sem tag; nunca push/merge.
- Commits terminam com `Co-Authored-By: <modelo> <noreply@anthropic.com>`.
- Nenhum teste chama o Google: usar implementação falsa de `VerificadorGoogle`.
- Vínculo Google sempre pelo `sub`, nunca pelo e-mail.
- Mensagens exatas:
  - `"Login com Google não está disponível"` (404)
  - `"Não foi possível validar sua conta Google"` (401)
  - `"Este e-mail já tem conta. Entre pelo celular e conecte o Google no seu perfil."` (409)
  - `"Esta conta Google já está ligada a outro cadastro"` (409)
  - `"Seu cadastro já tem uma conta Google"` (409)
  - `"Este celular já tem cadastro. Entre por ele."` (409)
  - `"Confirme seu celular para continuar"` (409, `data: { codigo: "CELULAR_NECESSARIO" }`)
  - `"Código inválido ou expirado"` (400)
- Código de celular: 6 dígitos, validade 10 min, no máximo 5 tentativas; limites de SMS por telefone reaproveitam `reservarEnvioSms`/`liberarReservaSms` (60 s, 5 por hora).
- Client ID: até 200 caracteres, regex `^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$`; fallback `SERVICOS_GOOGLE_CLIENT_ID`.

## Review Focus

- Conta existente com o mesmo e-mail do Google (inclusive com maiúsculas diferentes) → 409, nunca login nela.
- Google já ligado a uma conta entrando no app de **outra** empresa → mesma conta, ganha vínculo e `servico_pessoas` na nova empresa.
- Celular confirmado que pertence a outra pessoa da empresa (ou chega numa corrida) → 409, nada gravado.
- Pessoa sem celular abrindo telas do painel e do app (perfil, pedido, listagens) → mostra "—"/"Sem celular", nada quebra.
- Conversa e e-mails de quem não tem celular continuam funcionando; avisos por SMS são pulados.

---

### Task 1: Esquema, Client ID e configuração

**Files:**
- Create: `backend/src/@infra/database/migrations/servicos/1793000001700-create-auth_user_identidades.migration.ts`
- Create: `backend/src/@infra/database/migrations/servicos/1793000001800-servico_pessoas-telefone-opcional.migration.ts`
- Create: `backend/src/@infra/database/migrations/servicos/1793000001900-servico_config-google_client_id.migration.ts`
- Modify: `backend/src/@modules/servicos/config/{config.repository.ts,configServicos.ts,aparencia.usecases.ts}`
- Modify: `backend/src/@modules/servicos/__test__/schema.db.test.ts`, `backend/.env.example`
- Modify: `frontend/src/@modules/servicos/aparencia.http.ts`, `frontend/src/pages/servicos/aparencia.vue`
- Test: `backend/src/@modules/servicos/__test__/schema.db.test.ts`, teste de aparência existente em `backend/src/@modules/servicos/__test__/painel.test.ts`

**Interfaces:**
- Produces: tabela `auth_user_identidades (created_at, updated_at, deleted_at, uuid PK, user_uuid uuid NOT NULL REFERENCES auth_users ON DELETE CASCADE, provedor varchar(20) NOT NULL, sub varchar(255) NOT NULL, email varchar(150) NULL)` com únicos parciais (`deleted_at IS NULL`) `(provedor, sub)` e `(user_uuid, provedor)`.
- Produces: `servico_pessoas.telefone` nulo permitido; `servico_config.google_client_id varchar(200) NULL`.
- Produces: `LayoutServicos.googleClientId: string | null` (config da empresa, senão `process.env.SERVICOS_GOOGLE_CLIENT_ID`, senão `null`); `ConfigServicos.googleClientId(companyUuid): Promise<string | null>` usado pelas tarefas seguintes.
- Produces: aparência aceita/devolve `googleClientId` (vazio → `null`).

- [ ] **Step 1: Testes que falham** — em `schema.db.test.ts`: identidade duplicada `(google, sub)` falha; duas pessoas da mesma empresa com `telefone NULL` são aceitas; `google_client_id` existe. Em `painel.test.ts`: salvar aparência com `googleClientId: "123-abc.apps.googleusercontent.com"` grava e `layout()` devolve; `"x"` → 400 `"Client ID do Google inválido"`; sem config e com env definida, `layout()` devolve a env.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** migrations (rodar com `npm run migration:run` no banco `kehila`), repository/usecases/config; campo "Client ID do Google" com dica na tela Aparência do painel.
- [ ] **Step 4:** testes passam; `npx tsc --noEmit` limpo; painel `npm run lint` e `npx quasar build` OK.
- [ ] **Step 5:** commit `feat(servicos): esquema e configuração do login com Google`.

### Task 2: Entrar com Google e conectar Google (backend)

**Files:**
- Create: `backend/src/@modules/servicos/google/verificadorGoogle.ts` (interface + implementação com `google-auth-library`)
- Create: `backend/src/@modules/servicos/google/google.repository.ts`, `backend/src/@modules/servicos/google/google.usecases.ts`
- Modify: `backend/src/http/servicos/publico.controller.ts` (`POST google`), `backend/src/http/servicos/appPessoas.controller.ts` (`POST eu/google`), `backend/src/http/servicos/servicos.module.ts`, `backend/package.json`
- Test: `backend/src/@modules/servicos/google/__test__/google.test.ts`, `backend/src/http/servicos/__test__/publico.controller.test.ts`

**Interfaces:**
- Consumes: `ConfigServicos.googleClientId`, `LimiteCadastroServicos.consumir(companyUuid, ip)`, `GenerateTokenAuthenticationRandomCodeRepository.gerarTokenAuthentication(companyUuid, userUuid)` (ou o usecase de token por usuário que ele usa), `TrustedDeviceUsecase.emitir({ companyUuid, userUuid, deviceName })`.
- Produces: `interface VerificadorGoogle { verificar(idToken: string, clientId: string): Promise<{ sub: string; email: string; emailVerificado: boolean; nome: string }> }` (lança em token inválido).
- Produces: `EntrarComGoogleUsecase.execute({ companyUuid, credential, ip }): Promise<{ userUuid: string }>`; o controller gera token e, com `trustDevice === true`, `deviceToken` (mesmo formato do `random-code-authentication/validate`).
- Produces: `ConectarGoogleUsecase.execute({ companyUuid, userUuid, credential }): Promise<void>`.
- Produces: `GET /servicos/app/eu` passa a incluir `temGoogle: boolean`.

- [ ] **Step 1: Testes que falham** (verificador falso):
  - sem Client ID → 404 com a mensagem exata;
  - verificador lança, ou `emailVerificado: false` → 401;
  - `sub` novo e e-mail livre → cria `auth_users` sem phone/cpf/password, vínculo, `servico_pessoas` (PF, `eh_cliente`, telefone `NULL`, e-mail do Google) e identidade;
  - `sub` novo e `auth_users` ativo com `EMAIL@x` quando o Google diz `email@x` → 409 com a mensagem exata, nada criado;
  - `sub` já vinculado → mesmo `userUuid`; em outra empresa (com o módulo) → cria vínculo e `servico_pessoas` lá, sem novo `auth_users`;
  - limite de cadastro consumido só na criação;
  - conectar: `sub` de outra conta → 409; conta que já tem Google → 409; caso feliz grava, e depois `EntrarComGoogle` com esse `sub` devolve a conta;
  - controller: `trustDevice: true` devolve `deviceToken`.
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar (criação numa transação; `npm i google-auth-library` em `backend/`).
- [ ] **Step 4:** testes passam; `tsc` limpo; suíte `src/@modules/servicos src/http/servicos` verde.
- [ ] **Step 5:** commit `feat(servicos): entrar e conectar com Google`.

### Task 3: Confirmar celular, portões e tolerância a telefone nulo (backend)

**Files:**
- Create: `backend/src/@modules/servicos/pessoas/confirmarCelular.ts`
- Modify: `backend/src/http/servicos/appPessoas.controller.ts`, `backend/src/http/servicos/servicos.module.ts`
- Modify: `backend/src/@modules/servicos/pedidos/acoesPedido.usecases.ts` (ou o repository de contratar), `backend/src/@modules/servicos/prestadores/prestadores.usecases.ts`
- Modify: tipos/consultas com `telefone` em `pessoas`, `pedidos`, `prestadores`, `ocorrencias`, `painelPedidos` (`string | null`)
- Test: `backend/src/@modules/servicos/pessoas/__test__/confirmarCelular.test.ts`, `backend/src/@modules/servicos/pedidos/__test__/contratacao.test.ts`, `backend/src/@modules/servicos/prestadores/__test__/prestadores.test.ts`

**Interfaces:**
- Consumes: `normalizarTelefone`, `reservarEnvioSms`/`liberarReservaSms`/`enviarSms` (via `GenerateTokenAuthenticationRandomCodeRepository` ou extraídos), `hub.cache`.
- Produces: `ConfirmarCelularUsecase.pedir(companyUuid, pessoa, telefone): Promise<{ telefone: string }>` (mascarado) e `.confirmar(companyUuid, pessoa, codigo): Promise<{ pessoa }>`; rotas `POST /servicos/app/eu/celular` `{ telefone }` e `POST /servicos/app/eu/celular/confirmar` `{ codigo }`.
- Produces: `MSG_CELULAR_NECESSARIO` e o 409 com `data: { codigo: "CELULAR_NECESSARIO" }`.

- [ ] **Step 1: Testes que falham:**
  - pedir com número em `servico_pessoas` da empresa, ou em `auth_users` vinculado à empresa → 409 `"Este celular já tem cadastro. Entre por ele."`, sem SMS;
  - pedir duas vezes em menos de 60 s → recusado pelo limite;
  - confirmar com código certo grava `servico_pessoas.telefone` e `auth_users.phone` normalizados; depois `buscarUsuarioPorTelefone` acha o usuário;
  - código errado 5 vezes → descartado (`"Código inválido ou expirado"` na próxima, mesmo certo);
  - corrida: outro cadastro ocupa o número entre pedir e confirmar → 409, nada gravado;
  - contratar com cliente sem telefone → 409 com `data.codigo === "CELULAR_NECESSARIO"`, pedido segue `aberto`;
  - salvar perfil de prestador sem telefone → mesmo 409, nenhum `servico_prestadores` criado;
  - painel: listar/detalhar pedido, ocorrência e prestador com cliente sem telefone não quebra (telefone `null`).
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar (código no Redis por pessoa com o número pretendido, TTL 600 s, contador de tentativas lido com `Number()`).
- [ ] **Step 4:** testes passam; `tsc` limpo; suíte `src/@modules/servicos src/http/servicos` verde.
- [ ] **Step 5:** commit `feat(servicos): confirmação de celular e portões para quem entrou pelo Google`.

### Task 4: App — botão do Google, confirmação de celular e perfil

**Files:**
- Create: `app-servicos/src/@modules/servicos/google.ts` (carrega `https://accounts.google.com/gsi/client` sob demanda e renderiza o botão)
- Create: `app-servicos/src/components/BotaoGoogle.vue`, `app-servicos/src/components/ConfirmarCelular.vue`
- Modify: `app-servicos/src/stores/{sessao.ts,marca.ts}`, `app-servicos/src/@modules/http/servicos.http.ts`, `app-servicos/src/@modules/servicos/{pedido.http.ts,prestador.http.ts}`
- Modify: `app-servicos/src/pages/{entrar.vue,perfil.vue,cliente/pedido.vue,prestador/queroTrabalhar.vue}` e onde o telefone é exibido/formatado (`@modules/servicos/formatar.ts`)
- Modify: `frontend/src/pages/servicos/*` onde o telefone é exibido (mostrar "—" quando nulo)

**Interfaces:**
- Consumes: `layout.googleClientId`; `POST /servicos/publico/google`, `POST /servicos/app/eu/google`, `POST /servicos/app/eu/celular`, `POST /servicos/app/eu/celular/confirmar`; `GET /eu` com `telefone: string | null` e `temGoogle`.
- Produces: `sessao.entrarComGoogle(credential)` (mesma lógica de `receberTokens` e `trustDevice: true` do SMS); `ConfirmarCelular` emite `confirmado` com a pessoa atualizada.

- [ ] **Step 1:** entrar: botão aparece só com `googleClientId`; 409 de e-mail existente mostra a mensagem do backend.
- [ ] **Step 2:** contratar e salvar "Quero trabalhar": sem telefone abre `ConfirmarCelular` antes; também abre ao receber 409 `CELULAR_NECESSARIO`; após confirmar, repete a ação.
- [ ] **Step 3:** perfil: "Confirmar celular" quando `telefone` nulo; "Conectar Google" quando `!temGoogle` e há Client ID.
- [ ] **Step 4:** telefone nulo exibido como "Sem celular" no app e "—" no painel.
- [ ] **Step 5:** `app-servicos`: `npm run lint`, `npx vue-tsc --noEmit`, `npx quasar build -m pwa` OK; `frontend`: `npm run lint`, `npx quasar build` OK.
- [ ] **Step 6:** commit `feat(app-servicos): entrar com Google e confirmar celular`.

### Task 5: Documentação

**Files:**
- Modify: `docs/backend/modulos/servicos.md`, `docs/frontend/modulos/servicos.md`, `docs/pendencias.md`, `backend/.env.example` (se faltar)

- [ ] **Step 1:** documentar rotas, tabela, regra de não juntar por e-mail, portões, `SERVICOS_GOOGLE_CLIENT_ID`, e o passo a passo do Google Cloud (criar Client ID "Aplicativo da Web", autorizar a origem exata do app de cada empresa, colar no painel → Aparência).
- [ ] **Step 2:** pendências: desconectar Google; junção assistida de contas; login Google no painel.
- [ ] **Step 3:** commit `docs(servicos): login com Google`.
