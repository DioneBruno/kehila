# Módulo Serviços — Etapa 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar de ponta a ponta (sem cobrança) a plataforma de intermediação de serviços: módulo `servicos` por empresa, cadastro por SMS, prestadores aprovados com plano, pedidos com mídia, avisos em ondas por plano, chat, contratação, finalização, avaliação e ocorrência — com painel da empresa no frontend atual e um app PWA separado (`app-servicos/`) para cliente e prestador.

**Architecture:** Backend NestJS: novo módulo `@modules/servicos/` (entidades + use cases + repositórios SQL, padrão do Imóveis) e `http/servicos/` com três grupos de rotas (`publico`, `app`, `painel`). Avisos em ondas por tabela `servico_avisos` + cron; chat por REST com gateway Socket.IO autenticado avisando mudanças. Frontend: seção SERVIÇOS no painel atual; novo projeto Quasar PWA `app-servicos/` no mesmo repo.

**Tech Stack:** NestJS 11, TypeScript, PostgreSQL 17 (SQL puro via `connectionHub.database.query`), Redis, `@nestjs/schedule`, `@nestjs/platform-socket.io`/`socket.io`, S3 (`ConnectionStorageAwsS3`), Vonage (SMS); Quasar 2 + Vue 3 + Pinia + `socket.io-client`.

**Spec:** `docs/superpowers/specs/2026-12-17-servicos-etapa1-design.md` (ler junto; os § abaixo referem-se a ele).

## Global Constraints

- Chave do módulo: **`servicos`**; prefixo de tabelas **`servico_`**; migrations em `backend/src/@infra/database/migrations/servicos/`, timestamps a partir de **`1793000000100`** (o último existente é `1792000001800`).
- Toda tabela: `created_at`, `updated_at`, `deleted_at`, `uuid` PK, `company_uuid` (FK `auth_companies`, `ON DELETE CASCADE`). Todo SQL filtra `company_uuid` (sempre de `req.companyUuid`, nunca do body) e `deleted_at IS NULL`.
- Rotas: `/servicos/publico/*` (`DominioMiddleware` + `ModuloServicosMiddleware`), `/servicos/app/*` (`JwtAuthMiddleware` + `ModuloServicosMiddleware`, externo permitido), `/servicos/painel/*` (`JwtAuthMiddleware` + `InternoMiddleware` + `ModuloServicosMiddleware`; exclusões com `exigirAdmin`).
- Erros com `ApiError(mensagem, status)`; mensagens em português.
- Celular: só dígitos com DDD, 10 ou 11 dígitos (sem `55`); obrigatório e único por empresa entre `servico_pessoas` ativas.
- Avisos em ondas: `liberar_em = pedido.created_at + plano.atraso_aviso_minutos`; antes disso o pedido **não existe** para o prestador (lista, detalhe, mídia, conversa → 404).
- Pedido: expira em **30 dias** aberto; "não realizado" só a partir de **7 dias** após `contratado_em`; nota **1..5**.
- Limites de mídia (env com estes padrões): `SERVICOS_PEDIDO_MAX_FOTOS=10`, `SERVICOS_PEDIDO_MAX_VIDEOS=2`, `SERVICOS_PEDIDO_MAX_AUDIOS=3`, `SERVICOS_FOTO_MAX_MB=10`, `SERVICOS_VIDEO_MAX_MB=80`, `SERVICOS_VIDEO_MAX_SEG=60`, `SERVICOS_AUDIO_MAX_MB=10`, `SERVICOS_AUDIO_MAX_SEG=180`, `SERVICOS_PORTFOLIO_MAX_FOTOS=20`.
- SMS de código: máx. **5 por telefone por hora** e **1 a cada 60 s**.
- E-mail de mensagem nova: no máximo **1 a cada 15 min por conversa e destinatário**.
- Testes backend: integração no banco `kehila` (container `kehila-database`, porta 5437); **nunca** containers `flow-*`. Checagem sem banco: `npx tsc --noEmit --incremental false`.
- Frontends não têm suíte de testes: verificação = `npm run lint` + `npx quasar build` + conferência no navegador.
- Comportamento das igrejas e do Imóveis não muda (login por código delas continua por e-mail).

## Review Focus

1. **Prestador de plano baixo descobrindo o pedido antes da onda** por outro caminho (URL de mídia, `GET /conversas`, socket `pedido:atualizado`) — esperado: 404/nenhum evento antes de `liberar_em`. Teste em Task 10 e Task 13.
2. **Dois cliques em "Contratar" quase simultâneos** (mesmo prestador ou prestadores diferentes) — esperado: um vence, o outro recebe 409 "Pedido não está mais aberto". Teste em Task 12.
3. **Telefone digitado com máscara/`+55`/espaços** no cadastro e no login (`(65) 99999-8888`, `+55 65 999998888`) — esperado: normaliza para `65999998888` e encontra a mesma pessoa. Teste em Task 3 e Task 6.
4. **Mesmo usuário cliente e prestador no próprio pedido** — esperado: não é elegível para aviso, não vê o pedido como prestador, não consegue iniciar conversa. Teste em Task 9/10.
5. **Prestador suspenso no meio de conversas** — esperado: para de receber avisos/pedidos novos, mas consegue continuar respondendo e finalizar trabalho já contratado. Teste em Task 8/11.

---

## File Structure

```
backend/src/@modules/servicos/
  shared/servicos.tipos.ts           tipos/enums e constantes (status, mídia, limites)
  shared/telefone.ts                 normalizarTelefone()
  shared/servicos.query.ts           consultas de leitura usadas por vários controllers (paginado)
  cidades/municipios.json            lista IBGE estática {ibge, nome, uf}
  cidades/cidades.ts                 buscarCidades(), cidadePorIbge()
  categorias/  categoria.entity.ts, categorias.usecases.ts, categorias.repository.ts, __test__/
  planos/      plano.entity.ts, planos.usecases.ts, planos.repository.ts, __test__/
  pessoas/     pessoa.entity.ts, cadastroApp.usecase.ts, perfil.usecases.ts, pessoas.repository.ts, __test__/
  arquivos/    arquivos.service.ts (upload/limites/URL), acessoArquivo.ts, arquivos.repository.ts, __test__/
  prestadores/ prestador.entity.ts, perfilPrestador.usecases.ts, aprovacao.usecases.ts, prestadores.repository.ts, __test__/
  pedidos/     pedido.entity.ts (máquina de estados), criarPedido.usecase.ts, acoesPedido.usecases.ts,
               pedidos.repository.ts, elegiveis.ts, __test__/
  avisos/      enviarAvisos.usecase.ts, avisos.repository.ts, templates.ts, __test__/
  conversas/   conversa.entity.ts, conversas.usecases.ts, conversas.repository.ts, emailAgrupado.ts, __test__/
  avaliacoes/  avaliacoes.usecases.ts, avaliacoes.repository.ts, __test__/
  ocorrencias/ ocorrencias.usecases.ts, ocorrencias.repository.ts, __test__/
  config/      configServicos.ts (servico_config: aparência), config.repository.ts
  eventos/     servicosEventos.ts (interface ServicosNotificador + implementação socket)
backend/src/http/servicos/
  servicos.module.ts, publico.controller.ts, app*.controller.ts (pessoas, pedidos, prestador, conversas),
  painel*.controller.ts, servicos.gateway.ts (Socket.IO), servicos.cron.ts, __test__/
backend/src/@modules/notificacao/sms/      (ajuste: gateway por empresa + await)
backend/src/@modules/auth/generateTokenAuthenticationRandomCode/ (ajuste: SMS quando username é telefone)
frontend/src/  layouts/menu.ts, pages/admin/admin.service.ts, router/routes.ts, boot/servicos.boot.ts,
               @modules/servicos/*.http.ts, pages/servicos/*
app-servicos/  novo projeto Quasar PWA (Dockerfile, nginx.conf, src/...)
docs/backend/modulos/servicos.md, docs/frontend/modulos/servicos.md, docs/README.md, README.md
```

*(Ajuste ao spec, decisão de construção: a aparência do app — nome, cor, ícone — fica numa tabela `servico_config` (1 linha por empresa) em vez de `auth_companies.layout.servicos`; não mexe na validação do layout das igrejas e já recebe a tolerância de atraso da etapa 2.)*

---

### Task 1: Módulo `servicos` habilitável

**Files:**
- Modify: `backend/src/@modules/empresa/modulos/modulos.ts` (`MODULOS_VALIDOS` += `"servicos"`)
- Modify: `backend/src/http/middleware/modulo.middleware.ts` (nova `ModuloServicosMiddleware`)
- Modify: `frontend/src/layouts/menu.ts` (`Modulo` += `"servicos"`; regra igual à de `imoveis`: interno com o módulo), `frontend/src/pages/admin/admin.service.ts` (opção `{ label: "Serviços", value: "servicos" }`)
- Test: `backend/src/http/middleware/__test__/modulo.middleware.test.ts`

**Interfaces:**
- Produces: `ModuloServicosMiddleware` (Injectable, `modulos = ["servicos"]`); `ModuloChave` inclui `"servicos"`.

- [ ] **Step 1: Testes** — em `modulo.middleware.test.ts`: `"servicos libera empresa com servicos"` (`exigirModulo(repoFake(["servicos"]), undefined, "c1", "servicos")` resolve) e `"servicos bloqueia empresa só com imoveis"` (rejeita com status 403, mensagem `"Módulo não habilitado para esta empresa"`); `validarModulos(["servicos"])` devolve `["servicos"]`.
- [ ] **Step 2:** `cd backend && npx jest src/http/middleware/__test__/modulo.middleware.test.ts` → FAIL (`"servicos"` inválido no tipo/validação).
- [ ] **Step 3:** Implementar as mudanças listadas.
- [ ] **Step 4:** Mesmo comando → PASS; `npx tsc --noEmit --incremental false` sem erros.
- [ ] **Step 5:** Commit `feat(servicos): chave de módulo servicos`.

---

### Task 2: Migrations e tipos do módulo

**Files:**
- Create: `backend/src/@infra/database/migrations/servicos/1793000000100-create-servico_config.migration.ts` … até `1793000001300` (uma por tabela, na ordem: `servico_config`, `servico_categorias`, `servico_planos`, `servico_arquivos`, `servico_pessoas`, `servico_prestadores`, `servico_prestador_categorias`, `servico_prestador_cidades`, `servico_pedidos`, `servico_avisos`, `servico_conversas`, `servico_mensagens`, `servico_avaliacoes`, `servico_ocorrencias`)
- Create: `backend/src/@modules/servicos/shared/servicos.tipos.ts`
- Test: `backend/src/@modules/servicos/__test__/schema.db.test.ts`

**Interfaces:**
- Produces (em `servicos.tipos.ts`): `PessoaTipo = "PF"|"PJ"`; `PrestadorStatus = "pendente"|"aprovado"|"recusado"|"suspenso"`; `PedidoStatus = "aberto"|"contratado"|"finalizado"|"avaliado"|"cancelado"|"nao_realizado"|"expirado"`; `ConversaStatus = "ativa"|"somente_leitura"`; `MidiaTipo = "foto"|"video"|"audio"`; `ArquivoDono = "pedido"|"portfolio"|"mensagem"|"foto_pessoa"|"icone_app"`; `OcorrenciaStatus = "aberta"|"resolvida"`; `LIMITES_MIDIA` (lido do env com os padrões das Global Constraints).

Colunas exatamente como §3 do spec, mais:
- `servico_config`: `company_uuid` UNIQUE, `nome_app varchar(60) NOT NULL`, `cor_primaria varchar(7) NULL` (CHECK `~ '^#[0-9a-fA-F]{6}$'`), `icone_arquivo_uuid uuid NULL`.
- `servico_arquivos.dono_tipo` inclui `'icone_app'`; coluna extra `confirmado boolean NOT NULL default false` (Task 7); `dono_uuid` **NULL** permitido (arquivo de pedido enviado antes do pedido existir).
- `servico_pessoas.telefone varchar(11) NOT NULL`, UNIQUE parcial `(company_uuid, telefone) WHERE deleted_at IS NULL`; `documento` UNIQUE parcial `WHERE deleted_at IS NULL AND documento IS NOT NULL`.
- `servico_planos`: UNIQUE parcial `(company_uuid, prioridade) WHERE deleted_at IS NULL AND ativo`.
- `servico_pedidos`: CHECK do status; índice `(company_uuid, status, categoria_uuid, cidade_ibge)`.
- `servico_avisos`: índice parcial `(liberar_em) WHERE enviado_em IS NULL`; índice `(prestador_uuid, liberar_em)`.
- `servico_mensagens`: CHECK `texto IS NOT NULL OR arquivo_uuid IS NOT NULL OR sistema`.
- `servico_avaliacoes.nota` CHECK `BETWEEN 1 AND 5`; `pedido_uuid` UNIQUE.
- `servico_ocorrencias.pedido_uuid` UNIQUE.
- Mais `servico_email_envios (conversa_uuid, destinatario_pessoa_uuid, enviado_em)` UNIQUE `(conversa_uuid, destinatario_pessoa_uuid)` para o e-mail agrupado (Task 11) — incluir aqui como `1793000001400`.

- [ ] **Step 1: Testes** (`schema.db.test.ts`): inserir empresa de teste e verificar: duplicar telefone ativo na mesma empresa → erro `23505`; mesmo telefone em outra empresa → ok; nota `6` → erro `23514`; segunda avaliação do mesmo pedido → `23505`; mensagem sem texto/arquivo/sistema → `23514`; `cor_primaria = 'azul'` → `23514`.
- [ ] **Step 2:** `npx jest src/@modules/servicos/__test__/schema.db.test.ts` → FAIL (tabelas não existem).
- [ ] **Step 3:** Escrever migrations (estilo de `1792000001000-create-imovel_documentos`) e `servicos.tipos.ts`; `npm run migration:run-dev`.
- [ ] **Step 4:** Teste → PASS; `down` de cada migration testado com `npm run typeorm migration:revert -- -d src/@infra/database/datasource` (14 vezes) e `migration:run-dev` de novo.
- [ ] **Step 5:** Commit `feat(servicos): tabelas do módulo`.

---

### Task 3: SMS por empresa e login por código via SMS

**Files:**
- Modify: `backend/src/@modules/notificacao/sms/enviarSms.usecase.ts` (`await gateway.enviar`, recebe `companyUuid`), `enviarSmsRepository.ts` (busca `notificacao_gateways` `type='sms'`, `status='ativo'` da empresa; senão env), `enviarSmsGateway.vonage.ts` (credenciais vindas do repositório: `usuario`=apiKey, `senha`=apiSecret, `meta.remetente` opcional; repassa erro)
- Modify: `backend/src/@modules/auth/generateTokenAuthenticationRandomCode/enviarCodigoValidador.usecase.ts`, `generateTokenAuthenticationRandomCodeRepository.ts`
- Create: `backend/src/@modules/servicos/shared/telefone.ts`
- Test: `backend/src/@modules/notificacao/__test__/enviarSms.test.ts`, `backend/src/@modules/auth/generateTokenAuthenticationRandomCode/__test__/codigoSms.test.ts`, `backend/src/@modules/servicos/shared/__test__/telefone.test.ts`

**Interfaces:**
- Produces: `normalizarTelefone(valor: string | null | undefined): string | null` (tira não-dígitos, remove `55` inicial quando sobram 12–13 dígitos, aceita 10–11; senão `null`); `EnviarSmsUsecase.execute({ companyUuid, destinatario, mensagem }): Promise<void>` (lança `ApiError("Falha ao enviar SMS", 502)` se o gateway falhar).
- Regra de envio do código: se `normalizarTelefone(username)` não é nulo **e** a empresa tem o módulo `servicos` → busca usuário por `phone = <normalizado>`, envia **SMS** (`"<nome_app>: seu código de acesso é 123456"`) e não e-mail; senão comportamento atual (e-mail). Rate limit no Redis: `auth_sms_limite:<companyUuid>:<telefone>` (contador 1h, máx 5) e `auth_sms_ultimo:<companyUuid>:<telefone>` (TTL 60 s) → `ApiError("Aguarde para pedir um novo código", 429)`.
- O código fica no cache sob a chave do telefone **normalizado**; `random-code-authentication/validate` normaliza o `username` do mesmo jeito antes de buscar.

- [ ] **Step 1: Testes** — `telefone.test.ts`: `"(65) 99999-8888"`→`"65999998888"`, `"+55 65 99999-8888"`→`"65999998888"`, `"6533221100"`→`"6533221100"`, `"123"`→`null`, `"maria@x.com"`→`null`. `enviarSms.test.ts` (gateway fake): com gateway da empresa usa as credenciais dele; sem, usa env; erro do Vonage vira `ApiError` 502. `codigoSms.test.ts` (repo fake): empresa com `servicos` + telefone → chama `enviarSms` e não `enviarEmail`; empresa sem `servicos` → `enviarEmail`; 2º pedido em < 60 s → 429; 6º pedido na hora → 429; código validado com `username` mascarado.
- [ ] **Step 2:** Rodar os três → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar os três + `src/@modules/auth` inteiro → PASS (login das igrejas inalterado).
- [ ] **Step 5:** Commit `feat(auth): código de acesso por SMS para o módulo servicos`.

---

### Task 4: Cidades (IBGE) e rotas públicas base

**Files:**
- Create: `backend/src/@modules/servicos/cidades/municipios.json` (gerado uma vez a partir de `https://servicodados.ibge.gov.br/api/v1/localidades/municipios`, só `{ "ibge": number, "nome": string, "uf": string }`), `cidades.ts`
- Create: `backend/src/http/servicos/servicos.module.ts`, `publico.controller.ts`; registrar `ServicosModule` em `backend/src/http/app.module.ts`
- Create: `backend/src/@modules/servicos/config/configServicos.ts`, `config.repository.ts`
- Test: `backend/src/@modules/servicos/cidades/__test__/cidades.test.ts`, `backend/src/http/servicos/__test__/publico.controller.test.ts`

**Interfaces:**
- Produces: `buscarCidades(busca: string, uf?: string, limite = 20): Cidade[]` (ignora acento/caixa, prefixo primeiro); `cidadePorIbge(ibge: number): Cidade | null`; `type Cidade = { ibge: number; nome: string; uf: string }`.
- Rotas: `GET /servicos/publico/cidades?busca=&uf=`; `GET /servicos/publico/categorias` (ativas, por `ordem`, `nome`) — lê de `CategoriasRepository` (Task 5; até lá devolve `[]` via query direta); `GET /servicos/publico/layout` → `{ nomeApp, corPrimaria, iconeUrl, limites: LIMITES_MIDIA }` (sem config: `nomeApp` = `auth_companies.name`, `corPrimaria` `#1976d2`, `iconeUrl` null); `GET /servicos/publico/manifest.webmanifest` → JSON `{ name, short_name, start_url: "/", display: "standalone", theme_color, background_color: "#ffffff", icons: [...] }` com `Content-Type: application/manifest+json` (ícones: URL assinada 24 h do ícone ou os ícones padrão do app `/icons/icon-192x192.png` e `-512x512`).
- `ConfigServicosRepository.buscar(companyUuid)` / `salvar(companyUuid, { nomeApp, corPrimaria, iconeArquivoUuid })` (upsert).

- [ ] **Step 1: Testes** — `cidades.test.ts`: `buscarCidades("cuiaba")[0]` = `{ ibge: 5103403, nome: "Cuiabá", uf: "MT" }`; `cidadePorIbge(9999999)` = `null`; total do JSON = 5570. `publico.controller.test.ts`: manifest sem config usa o nome da empresa e `theme_color: "#1976d2"`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): cidades IBGE e rotas públicas`.

---

### Task 5: Categorias e planos (painel)

**Files:**
- Create: `@modules/servicos/categorias/*`, `@modules/servicos/planos/*`, `http/servicos/painelCadastros.controller.ts`
- Test: `@modules/servicos/categorias/__test__/categorias.test.ts`, `@modules/servicos/planos/__test__/planos.test.ts`

**Interfaces:**
- Rotas painel: `GET|POST /servicos/painel/categorias`, `PATCH|DELETE /servicos/painel/categorias/:uuid`; `GET|POST /servicos/painel/planos`, `PATCH|DELETE /servicos/painel/planos/:uuid`.
- Categoria: `{ nome (1..80, trim), icone?, ordem?, ativa? }`; nome duplicado (sem caixa) → 409 `"Já existe uma categoria com este nome"`. DELETE com pedido ou prestador ligado → 409 `"Categoria em uso: desative em vez de excluir"`.
- Plano: `{ nome (1..60), prioridade (>=1), atrasoAvisoMinutos (>=0, <=10080), valorMensal (>=0), diasGratis (>=0), ativo? }`; prioridade repetida entre ativos → 409 `"Já existe um plano com esta prioridade"`. DELETE de plano com prestador → 409 `"Plano em uso"`.

- [ ] **Step 1: Testes** dos casos acima + isolamento: categoria da empresa B não aparece nem pode ser alterada pela A (404 `"Categoria não encontrada"`).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar (use cases com repositório, padrão Imóveis). **Step 4:** PASS. **Step 5:** Commit `feat(servicos): categorias e planos`.

---

### Task 6: Cadastro no app e perfil da pessoa

**Files:**
- Create: `@modules/servicos/pessoas/*`, `http/servicos/appPessoas.controller.ts`
- Test: `@modules/servicos/pessoas/__test__/cadastroApp.test.ts`

**Interfaces:**
- `POST /servicos/publico/cadastro` `{ nome, telefone, email?, tipo?: "PF"|"PJ" (padrão PF) }` → cria (ou reaproveita por `phone` normalizado / `email`) `auth_users`; cria vínculo `auth_users_companies` com `roles = ["usuario-externo"]`, `is_accepted = true`, se não houver; cria `servico_pessoas` com `eh_cliente = true`; dispara o envio do código por SMS (Task 3) e responde `{ telefone: "<mascarado>" }`. Telefone já cadastrado em `servico_pessoas` da empresa → 409 `"Este celular já tem cadastro. Entre com o código."`.
- `GET /servicos/app/eu` → `{ pessoa, prestador | null }` (prestador com status, plano, categorias, cidades); se o usuário logado não tem `servico_pessoas` (ex.: veio de outro módulo) → cria com `eh_cliente = true` a partir de `auth_users`.
- `PATCH /servicos/app/eu` `{ nome?, email?, tipo?, documento?, endereco?: {cep, logradouro, numero, complemento, bairro, cidadeIbge} }` (cidade/uf derivados de `cidadePorIbge`; IBGE inexistente → 400 `"Cidade inválida"`). Telefone não muda nesta etapa.
- `PessoasRepository.porUsuario(companyUuid, userUuid): Promise<PessoaServico | null>` — usado por todas as rotas `/app` para achar a pessoa do token; helper `pessoaDoReq(req)` em `http/servicos/pessoaDoReq.ts` lança 403 `"Cadastro não encontrado"`.

- [ ] **Step 1: Testes** — cadastro novo cria as 3 linhas e roles `usuario-externo`; telefone com máscara salva normalizado; telefone repetido na empresa → 409; usuário existente em outra empresa (mesmo phone) é reaproveitado, sem duplicar `auth_users`; `PATCH` com `cidadeIbge: 5103403` grava `cidade="Cuiabá"`, `uf="MT"`; `PATCH` documento CPF inválido → 400 `"CPF inválido"`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): cadastro e perfil no app`.

---

### Task 7: Arquivos (mídia) com limites e acesso

**Files:**
- Create: `@modules/servicos/arquivos/arquivos.service.ts`, `acessoArquivo.ts`, `arquivos.repository.ts`, `http/servicos/appArquivos.controller.ts`
- Test: `@modules/servicos/arquivos/__test__/arquivos.test.ts`

**Interfaces:**
- Upload em duas etapas, por URL pré-assinada de PUT (decisão: vídeo de 80 MB não passa pelo backend):
  - `POST /servicos/app/arquivos/solicitar` `{ donoTipo, donoUuid?, midia, mime, tamanhoBytes, duracaoSegundos? }` → valida limites/formatos e permissão do dono, cria `servico_arquivos` com `confirmado=false` e devolve `{ uuid, uploadUrl }` (PUT pré-assinado, 15 min, `ContentType` fixo). Adicionar `generatePresignerPutUrl(path, contentType, expiresIn)` em `ConnectionStorageAwsS3` e na `StorageInterface`.
  - `POST /servicos/app/arquivos/:uuid/confirmar` → `HeadObject` confere tamanho ≤ limite; marca `confirmado = true`.
  - Para `donoTipo = "pedido"` o arquivo pode ser solicitado **antes** do pedido existir (`donoUuid` null); `criarPedido` (Task 9) recebe `arquivosUuids` e associa.
- `GET /servicos/app/arquivos/:uuid/url` → `{ url }` (GET assinado, 10 min) se `podeVerArquivo` permitir; senão 404.
- `podeVerArquivo(ctx: { companyUuid, pessoaUuid, interno: boolean }, arquivo): Promise<boolean>` em `acessoArquivo.ts`: pedido → cliente do pedido, prestador com aviso liberado (`liberar_em <= now()`) ou com conversa; mensagem → participantes da conversa; portfólio/foto_pessoa → qualquer pessoa da empresa; `interno` → sempre.
- Formatos aceitos: foto `image/jpeg|png|webp|heic`; vídeo `video/mp4|webm|quicktime`; áudio `audio/webm|ogg|mp4|mpeg|x-m4a`. Mensagens de erro: `"Formato não aceito"`, `"Arquivo maior que o permitido (máx. X MB)"`, `"Vídeo maior que 60 segundos"`, `"Limite de N fotos por pedido"`.
- Chave S3: `servicos/<company_uuid>/<dono_tipo>/<uuid>.<ext>`.

- [ ] **Step 1: Testes** (storage fake): foto de 11 MB → 400; vídeo 61 s → 400; 11ª foto do pedido → 400; prestador sem aviso liberado pede URL de foto de pedido → 404; com aviso liberado → `{ url }`; arquivo de outra empresa → 404; confirmar com `HeadObject` maior que o declarado → 400 e arquivo removido.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): upload de mídia com limites e acesso`.

---

### Task 8: Prestador — perfil, envio para aprovação e aprovação no painel

**Files:**
- Create: `@modules/servicos/prestadores/*`, `http/servicos/appPrestador.controller.ts`, `http/servicos/painelPrestadores.controller.ts`
- Test: `@modules/servicos/prestadores/__test__/prestadores.test.ts`

**Interfaces:**
- `PUT /servicos/app/prestador` `{ tipo, documento, nome, nomeFantasia?, descricao?, categoriasUuids: string[] (1+), cidadesIbge: number[] (1+), fotoArquivoUuid?, portfolioUuids?: string[] }` → cria/atualiza `servico_prestadores`; liga `eh_prestador`. Primeira vez → `pendente`. Prestador `aprovado` que muda `documento` ou `nome` → volta a `pendente` (motivo limpo); mudar só categorias/cidades/descrição/portfólio mantém status. `recusado` que reenvia → `pendente`. Documento obrigatório e válido (CPF/CNPJ conforme tipo).
- Painel: `GET /servicos/painel/prestadores?status=&categoria=&cidadeIbge=&busca=&pagina=&porPagina=`; `GET /servicos/painel/prestadores/:uuid` (perfil + avaliações); `POST /servicos/painel/prestadores/:uuid/aprovar` `{ planoUuid }` (obrigatório, plano ativo da empresa); `/recusar` `{ motivo }` (obrigatório); `/suspender` `{ motivo }`; `/reativar`; `PATCH /servicos/painel/prestadores/:uuid/plano` `{ planoUuid }`.
- Transições válidas: `pendente→aprovado|recusado`, `aprovado→suspenso`, `suspenso→aprovado` (reativar), demais → 409 `"Ação não permitida para prestador <status>"`.
- Cada mudança de status envia e-mail (se a pessoa tiver e-mail) **e** SMS curto: aprovado `"<nome_app>: seu cadastro de prestador foi aprovado!"`, recusado/suspenso com o motivo. Usar `ServicosAvisosPessoa.avisar(companyUuid, pessoaUuid, { titulo, texto })` em `@modules/servicos/avisos/avisarPessoa.ts` (falha de envio só é logada).

- [ ] **Step 1: Testes** — transições válidas/ inválidas; aprovar sem plano → 400 `"Escolha o plano do prestador"`; aprovado muda nome → `pendente`; aprovado muda categorias → continua `aprovado`; `avisarPessoa` chamado com o texto de aprovado.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): perfil e aprovação de prestador`.

---

### Task 9: Pedido — criar, listar (cliente), cancelar e expirar

**Files:**
- Create: `@modules/servicos/eventos/servicosEventos.ts` (interface `ServicosNotificador` + `NotificadorNulo`, assinatura na Task 13; provider padrão = `NotificadorNulo` até a Task 13), `@modules/servicos/pedidos/pedido.entity.ts`, `criarPedido.usecase.ts`, `elegiveis.ts`, `acoesPedido.usecases.ts` (cancelar/expirar aqui; contratar/finalizar/não realizado na Task 12), `pedidos.repository.ts`, `http/servicos/appPedidos.controller.ts`, `http/servicos/servicos.cron.ts`
- Test: `@modules/servicos/pedidos/__test__/pedido.entity.test.ts`, `pedidos.test.ts`

**Interfaces:**
- `PedidoEntity.transicionar(acao: "contratar"|"cancelar"|"finalizar"|"avaliar"|"nao_realizado"|"expirar", agora: Date): PedidoStatus` — tabela de estados do §4; inválida → `ApiError("Pedido não está mais aberto", 409)` para contratar/cancelar e `ApiError("Ação não permitida para pedido <status>", 409)` para as demais; `nao_realizado` antes de `contratado_em + 7 dias` → 409 `"Só é possível informar após 7 dias da contratação"`.
- `POST /servicos/app/pedidos` `{ categoriaUuid, titulo?, descricao?, quando?, endereco: {cep?, logradouro?, numero?, complemento?, bairro, cidadeIbge}, arquivosUuids?: string[] }` → exige `descricao` **ou** pelo menos um arquivo de áudio/foto (400 `"Conte o que precisa por texto, áudio ou foto"`); `titulo` padrão = nome da categoria; associa arquivos (devem ser do próprio cliente, `confirmado`, sem dono); `expira_em = now() + 30 dias`; na mesma transação chama `gerarAvisos(pedido)`.
- `gerarAvisos` (em `elegiveis.ts`): `INSERT INTO servico_avisos ... SELECT` dos prestadores `aprovado`, com plano ativo, categoria = pedido, cidade = pedido, `pessoa_uuid <> cliente`, `liberar_em = pedido.created_at + plano.atraso_aviso_minutos * interval '1 minute'`.
- `GET /servicos/app/pedidos/meus` (cliente; com contagem de conversas e não lidas); `GET /servicos/app/pedidos/:uuid` (cliente dono: tudo + interessados `[{ prestadorUuid, nome, fotoUrl, notaMedia, avaliacoesQtd, conversaUuid }]`).
- `POST /servicos/app/pedidos/:uuid/cancelar` → só dono; conversas → `somente_leitura` + mensagem de sistema `"O cliente cancelou o pedido"`; emite `pedido:atualizado` via `ServicosNotificador`.
- Cron `@Cron(CronExpression.EVERY_DAY_AT_3AM)` `expirarPedidos()` → `aberto` com `expira_em < now()` vira `expirado`, mesmo efeito do cancelamento com a mensagem `"O pedido expirou"`.

- [ ] **Step 1: Testes** — entidade: todas as transições do diagrama do §4 e as inválidas; `nao_realizado` em 6 dias 23 h → 409, em 7 dias → ok. Banco: criar pedido gera avisos só para prestador aprovado + categoria + cidade certos (prestador pendente, de outra cidade, sem plano, ou o próprio cliente não recebem); `liberar_em` = criado + 0/30/120 min para planos 1/2/3; arquivo de outro cliente → 400; cancelar torna conversas `somente_leitura`; expirar só pega vencidos.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): pedidos do cliente e avisos elegíveis`.

---

### Task 10: Pedidos para o prestador e envio dos avisos em ondas

**Files:**
- Create: `@modules/servicos/avisos/enviarAvisos.usecase.ts`, `avisos.repository.ts`, `templates.ts`; rotas em `http/servicos/appPrestador.controller.ts`; cron em `servicos.cron.ts`
- Test: `@modules/servicos/avisos/__test__/avisos.test.ts`, `@modules/servicos/pedidos/__test__/pedidosPrestador.test.ts`

**Interfaces:**
- `GET /servicos/app/prestador/pedidos` → pedidos `aberto` com aviso do prestador e `liberar_em <= now()`, mais recentes primeiro: `{ uuid, titulo, categoria, bairro, cidade, quando, criadoEm, midias: { fotos, videos, audios }, jaConversando: boolean }`. Prestador não `aprovado` → lista vazia.
- `GET /servicos/app/prestador/pedidos/:uuid` → mesmo filtro (senão 404 `"Pedido não encontrado"`); endereço só `bairro`, `cidade`, `uf`; inclui `arquivos: [{ uuid, midia }]`.
- `GET /servicos/app/prestador/trabalhos` → pedidos em que é o contratado (`contratado|finalizado|avaliado|nao_realizado`), com endereço completo e telefone do cliente.
- `EnviarAvisosUsecase.execute(agora: Date, lote = 200)`: em transação `SELECT ... FOR UPDATE SKIP LOCKED` de `servico_avisos` com `liberar_em <= agora AND enviado_em IS NULL` e pedido `aberto` e prestador `aprovado`; para cada: SMS (`"<nome_app>: novo pedido de <categoria> em <bairro>. Veja: <url do app>/pedidos/<uuid>"`) e e-mail se houver; grava `enviado_em`, `canal` (`sms` ou `email`), `erro`; emite `pedido:liberado` para o prestador. Avisos de pedidos que não estão mais `aberto` recebem `enviado_em = agora`, `canal = NULL` (descartados). URL do app = primeiro domínio ativo da empresa em `auth_company_domains`.
- Cron `@Cron(CronExpression.EVERY_MINUTE)` chama `execute(new Date())`.

- [ ] **Step 1: Testes** — prestador do plano 2 (30 min) **não** vê na lista nem no detalhe aos 29 min e vê aos 30; o próprio cliente-prestador nunca vê; `execute` envia só os vencidos, não reenvia, descarta os de pedido cancelado; duas execuções concorrentes não enviam em dobro (duas transações em paralelo no teste, gateway fake conta chamadas = 1).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): avisos em ondas e pedidos para o prestador`.

---

### Task 11: Conversas e mensagens (REST) com e-mail agrupado

**Files:**
- Create: `@modules/servicos/conversas/*`, `http/servicos/appConversas.controller.ts`
- Test: `@modules/servicos/conversas/__test__/conversas.test.ts`

**Interfaces:**
- `POST /servicos/app/prestador/pedidos/:uuid/interesse` `{ texto }` (texto obrigatório, 1..2000) → exige aviso liberado + pedido `aberto` + prestador `aprovado`; cria conversa (ou reaproveita a existente) e a primeira mensagem. Retorna `{ conversaUuid }`.
- `GET /servicos/app/conversas` → conversas da pessoa (como cliente ou prestador): `{ uuid, pedido: {uuid, titulo, status}, outro: {nome, fotoUrl, notaMedia?}, ultimaMensagem, naoLidas, status }`.
- `GET /servicos/app/conversas/:uuid/mensagens?antesDe=` (50 por página) ; `POST /servicos/app/conversas/:uuid/mensagens` `{ texto?, arquivoUuid? }` (arquivo `foto|audio`, `donoTipo = "mensagem"`, do próprio autor) → 409 `"Conversa encerrada"` se `somente_leitura`; `POST /servicos/app/conversas/:uuid/lidas` marca as do outro lado como lidas.
- Prestador `suspenso` **continua** podendo enviar mensagem em conversa `ativa` existente (só não inicia novas).
- E-mail agrupado (`emailAgrupado.ts`): ao gravar mensagem, se o destinatário **não** está online (`ServicosNotificador.estaOnline(pessoaUuid)`, Task 13; até lá `false`) e tem e-mail e não houve envio para (conversa, destinatário) nos últimos 15 min (`servico_email_envios`) → envia `"Nova mensagem sobre <titulo>"` com link e faz upsert de `enviado_em`.
- Toda mensagem emite `mensagem:nova` para o outro participante.

- [ ] **Step 1: Testes** — interesse antes da onda → 404; interesse duas vezes → mesma conversa; terceiro (nem cliente nem prestador da conversa) lê mensagens → 404; mensagem em conversa `somente_leitura` → 409; suspenso responde conversa ativa → ok, suspenso inicia nova → 404/403; e-mail agrupado: 3 mensagens em 10 min → 1 e-mail; nova mensagem aos 16 min → 2º e-mail.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): chat entre cliente e prestadores`.

---

### Task 12: Contratar, finalizar, avaliar, não realizado e contato liberado

**Files:**
- Modify: `@modules/servicos/pedidos/acoesPedido.usecases.ts`, `appPedidos.controller.ts`, `appPrestador.controller.ts`
- Create: `@modules/servicos/avaliacoes/*`, `@modules/servicos/ocorrencias/*`
- Test: `@modules/servicos/pedidos/__test__/contratacao.test.ts`

**Interfaces:**
- `POST /servicos/app/pedidos/:uuid/contratar` `{ prestadorUuid }` → dono; precisa haver conversa entre os dois; transação com `SELECT ... FOR UPDATE` no pedido: `contratado`, `prestador_contratado_uuid`, `contratado_em`; demais conversas `somente_leitura` + sistema `"O cliente fechou com outro prestador"`; na conversa escolhida, mensagem de sistema `"Prestador contratado! Agora vocês podem ver o telefone um do outro."`; SMS ao contratado `"<nome_app>: você foi contratado para <titulo>!"`.
- `GET /servicos/app/pedidos/:uuid/contato` → só cliente dono ou prestador contratado, só a partir de `contratado`: `{ nome, telefone, whatsappUrl: "https://wa.me/55<telefone>", endereco? }` (endereço completo só para o prestador). Qualquer outro → 404.
- `POST /servicos/app/prestador/trabalhos/:uuid/finalizar` → só contratado; `finalizado`, `finalizado_em`; SMS/e-mail ao cliente `"<prestador> informou que terminou o serviço. Avalie!"`.
- `POST /servicos/app/pedidos/:uuid/avaliar` `{ nota: 1..5, comentario? (<=1000) }` → só dono, só `finalizado`; cria avaliação, pedido `avaliado`, recalcula `nota_media = round(avg(nota),2)` e `avaliacoes_qtd` (todas as avaliações do prestador, inclusive com comentário oculto) na mesma transação.
- `POST /servicos/app/pedidos/:uuid/nao-realizado` `{ relato? }` → só dono; regra de 7 dias; cria ocorrência `aberta`; pedido `nao_realizado`; não mexe na nota.

- [ ] **Step 1: Testes** — duas contratações paralelas (`Promise.all`) → uma ok, outra 409 `"Pedido não está mais aberto"`; contratar prestador sem conversa → 400 `"Converse com o prestador antes de contratar"`; contato: prestador não contratado → 404, cliente antes de contratar → 404, contratado → telefone do cliente + endereço completo; avaliar antes de finalizar → 409; nota 0 → 400; média de 5 e 4 → 4.50; não realizado não altera `nota_media`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): contratação, finalização, avaliação e ocorrência`.

---

### Task 13: Gateway Socket.IO autenticado

**Files:**
- Create: `backend/src/http/servicos/servicos.gateway.ts`
- Modify: `servicos.module.ts` (provider do `ServicosNotificador` = gateway); `backend/src/main.ts` só se precisar do adapter (usar `IoAdapter` padrão na mesma porta HTTP, namespace `/servicos`)
- Test: `backend/src/http/servicos/__test__/servicos.gateway.test.ts`

**Interfaces:**
- (definida na Task 9) `interface ServicosNotificador { emitirParaPessoa(companyUuid: string, pessoaUuid: string, evento: "mensagem:nova"|"conversa:atualizada"|"pedido:atualizado"|"pedido:liberado", dados: object): void; estaOnline(companyUuid: string, pessoaUuid: string): boolean }` + `NotificadorNulo` (usado nos testes e antes desta task).
- Handshake: `auth.token` (JWT, mesmo `apiJwt`) + header `origin`/`tenant` resolvido como o `DominioMiddleware`; empresa do token ≠ empresa do domínio ou sem módulo `servicos` → desconecta. Sala `c:<companyUuid>:p:<pessoaUuid>`.
- Eventos carregam só ids e status (`{ pedidoUuid, status }`, `{ conversaUuid }`); o app busca o resto via REST (que já aplica as regras de acesso).
- CORS do gateway: mesma política do HTTP.

- [ ] **Step 1: Testes** (socket.io-client contra app Nest de teste): sem token → desconectado; token de outra empresa → desconectado; pessoa A recebe `mensagem:nova` dirigida a A e pessoa B não; `estaOnline` true com socket conectado e false após desconectar; `pedido:liberado` não é emitido para prestador antes de `liberar_em` (vem só do `EnviarAvisosUsecase`).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): eventos em tempo real por socket`.

---

### Task 14: Painel — pedidos, ocorrências, avaliações e aparência (backend)

**Files:**
- Create: `http/servicos/painelOperacao.controller.ts`; use cases em `ocorrencias/`, `avaliacoes/`, `config/`
- Test: `@modules/servicos/__test__/painel.test.ts`

**Interfaces:**
- `GET /servicos/painel/pedidos?status=&categoria=&cidadeIbge=&de=&ate=&pagina=&porPagina=`; `GET /servicos/painel/pedidos/:uuid` (dados, arquivos, interessados, contratado; **sem** mensagens).
- `GET /servicos/painel/ocorrencias?status=`; `GET /servicos/painel/ocorrencias/:uuid` (inclui mensagens da conversa do contratado — única exceção); `POST /servicos/painel/ocorrencias/:uuid/resolver` `{ observacao }`.
- `GET /servicos/painel/avaliacoes?prestador=&pagina=`; `POST /servicos/painel/avaliacoes/:uuid/ocultar-comentario` e `/exibir-comentario`.
- `GET|PUT /servicos/painel/aparencia` `{ nomeApp (1..60), corPrimaria (#RRGGBB), iconeArquivoUuid? }` — ícone enviado pelo fluxo da Task 7 com `donoTipo = "icone_app"` (o controller do painel aceita esse dono para interno).

- [ ] **Step 1: Testes** — detalhe de pedido no painel não tem `mensagens`; ocorrência tem; ocultar comentário mantém `nota_media`; aparência com cor `azul` → 400 `"Cor inválida. Use #RRGGBB"`; outra empresa → 404.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `feat(servicos): painel da empresa (backend)`.

---

### Task 15: Painel no frontend atual

**Files:**
- Create: `frontend/src/@modules/servicos/{categoria,plano,prestador,pedido,ocorrencia,avaliacao,aparencia}.http.ts`, `frontend/src/boot/servicos.boot.ts` (registrar em `quasar.config.ts` `boot`), `frontend/src/pages/servicos/{servicos.service.ts, prestadorListar.vue, prestadorDetalhe.vue, categoriaListar.vue, planoListar.vue, pedidoListar.vue, pedidoDetalhe.vue, ocorrenciaListar.vue, ocorrenciaDetalhe.vue, avaliacaoListar.vue, aparencia.vue}`
- Modify: `frontend/src/layouts/menu.ts` (seção `SERVIÇOS` com `modulo: "servicos"`: Prestadores `engineering`, Pedidos `assignment`, Ocorrências `report`, Avaliações `star`, Categorias `category`, Planos `workspace_premium`, Aparência do app `palette`), `frontend/src/router/routes.ts` (rotas `servicos.*` sob `MainLayout`)

**Interfaces:**
- Consome as rotas `/servicos/painel/*` das Tasks 5, 8, 14 e o upload da Task 7.
- Padrão de tela do Imóveis (listagem com `q-table` paginada no servidor, filtros no topo, diálogos para ações). Aprovar abre diálogo com seleção de plano obrigatória; recusar/suspender pedem motivo.

- [ ] **Step 1:** Implementar http + boot + páginas + menu + rotas.
- [ ] **Step 2:** `cd frontend && npm run lint` → sem erros; `npx quasar build` → build ok.
- [ ] **Step 3:** No navegador (`npm run dev`, empresa com `servicos` ligado): criar categoria e 3 planos, aprovar um prestador pendente escolhendo plano, ver pedido e resolver ocorrência; empresa sem `servicos` não vê a seção.
- [ ] **Step 4:** Commit `feat(servicos): painel da empresa no frontend`.

---

### Task 16: App `app-servicos` — base, marca, login por SMS e cadastro

**Files:**
- Create: `app-servicos/` (Quasar 2 + Vite + TS + Pinia, modo PWA: `quasar mode add pwa`), `app-servicos/Dockerfile`, `nginx.conf`, `docker-entrypoint.sh` e `public/env-config.js` no mesmo esquema do `frontend/`; `src/boot/{axios,marca,socket}.ts`, `src/@modules/http/*` (copiado e enxugado do `frontend/`), `src/stores/{sessao,marca}.ts`, `src/pages/{entrar.vue, cadastro.vue, inicio.vue}`, `src/layouts/AppLayout.vue` (barra inferior: Início, Pedidos, Conversas, Perfil)
- `src-pwa/manifest.json` mínimo; `index.html` com `<link rel="manifest" href="<URL_API>/servicos/publico/manifest.webmanifest">` injetado em runtime pelo boot `marca` (com `crossorigin="use-credentials"` não é necessário — manifest público).

**Interfaces:**
- Consome: `/servicos/publico/layout`, `/servicos/publico/manifest.webmanifest`, `/servicos/publico/cadastro`, `/random-code-authentication/generate|validate`, `/trusted-device/login` (o validate passa `trustDevice: true`; o `deviceToken` fica no `localStorage`), `/servicos/app/eu`.
- Produz: store `sessao` (`token`, `pessoa`, `prestador`, `modo: "cliente"|"prestador"`), store `marca` (`nomeApp`, `corPrimaria` aplicada com `setCssVar('primary', ...)`), boot `socket` (`io(URL_API + "/servicos", { auth: { token } })` com reconexão; expõe `onEvento(nome, cb)`).
- Entrar: um campo "Seu celular" (máscara `(##) #####-####`) → código de 6 dígitos (`autocomplete="one-time-code"`) → início. "Não tenho cadastro" → nome + celular (+ e-mail opcional) → código.

- [ ] **Step 1:** Criar o projeto e as telas.
- [ ] **Step 2:** `cd app-servicos && npm run lint && npx quasar build -m pwa` → ok; `docker build -t app-servicos .` → ok.
- [ ] **Step 3:** Navegador em `http://untrampo.localhost:<porta>` (domínio cadastrado na empresa de teste): título/cor vêm do backend; cadastro → SMS (ver log do gateway fake/Vonage sandbox) → código → início; recarregar a página mantém sessão via dispositivo confiável; Lighthouse aponta o app como instalável.
- [ ] **Step 4:** Commit `feat(app-servicos): base PWA, marca e login por SMS`.

---

### Task 17: App — fluxos do cliente

**Files:**
- Create: `app-servicos/src/@modules/servicos/{pedido,conversa,arquivo,cidade,categoria}.http.ts`, `src/components/{GravadorAudio.vue, CapturaMidia.vue, PlayerAudio.vue, CartaoPrestador.vue, SeletorCidade.vue}`, `src/pages/cliente/{novoPedido.vue, meusPedidos.vue, pedido.vue, avaliar.vue, naoRealizado.vue}`, `src/pages/{conversas.vue, conversa.vue, perfil.vue}`

**Interfaces:**
- Consome Tasks 6, 7, 9, 11, 12, 13.
- `GravadorAudio`: `MediaRecorder` (`audio/webm`, ou `audio/mp4` no Safari), botão segurar/soltar ou tocar para iniciar/parar, limites vindos de `/servicos/publico/layout` (`limites`, Task 4).
- `CapturaMidia`: `<input type="file" accept="image/*" capture="environment">` e `accept="video/*"`; foto redimensionada no navegador para 1600 px (canvas, `image/jpeg` 0.85) antes do upload; vídeo validado pela duração (`<video>.duration`) antes de pedir URL; progresso por arquivo; upload `solicitar → PUT → confirmar`.
- Novo pedido em 3 passos (`q-stepper`): categoria (grade com ícone), "conte o que precisa" (áudio/foto/vídeo/texto), "onde e quando" (endereço pré-preenchido do perfil, cidade via `SeletorCidade`, campo "quando" com chips "Hoje", "Esta semana", "Sem pressa" + texto) → enviar.
- Pedido: interessados com `CartaoPrestador` (foto, nome, ★ média, nº avaliações, descrição, portfólio, últimos comentários) → conversar / contratar (confirmação); após contratado, cartão de contato (ligar / WhatsApp); após finalizado, botão "Avaliar"; após 7 dias contratado sem finalização, botão "O serviço não foi realizado".
- Conversa: lista de mensagens, envio de texto/foto/áudio, atualização por socket `mensagem:nova` e polling de 10 s quando o socket está desconectado, marca lidas ao abrir.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm run lint && npx quasar build -m pwa` → ok.
- [ ] **Step 3:** Celular real (ou DevTools mobile + HTTPS local): criar pedido com áudio de 10 s, 2 fotos e 1 vídeo curto; ver interessados chegarem; conversar; contratar; ver telefone; avaliar após finalização.
- [ ] **Step 4:** Commit `feat(app-servicos): fluxos do cliente`.

---

### Task 18: App — fluxos do prestador

**Files:**
- Create: `app-servicos/src/@modules/servicos/prestador.http.ts`, `src/pages/prestador/{queroTrabalhar.vue, pedidosParaMim.vue, pedidoDisponivel.vue, trabalhos.vue, minhasAvaliacoes.vue}`

**Interfaces:**
- Consome Tasks 7, 8, 10, 11, 12, 13.
- Quero trabalhar: formulário do perfil (tipo, documento, nome, categorias como chips, cidades via `SeletorCidade` múltiplo, descrição, foto, portfólio) → envia; mostra status (`pendente` "Em análise", `recusado`/`suspenso` com motivo, `aprovado` com plano).
- Pedidos para mim: lista (atualiza com `pedido:liberado`/`pedido:atualizado`); detalhe com mídia (player de áudio, galeria, vídeo) e "Tenho interesse" com campo de mensagem obrigatório.
- Trabalhos: contratados com contato (ligar/WhatsApp, endereço completo com link para mapa `https://www.google.com/maps/search/?api=1&query=<endereço>`) e botão "Finalizei o serviço" (confirmação).
- Alternância cliente/prestador no `AppLayout` quando `eh_cliente && eh_prestador`.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm run lint && npx quasar build -m pwa` → ok.
- [ ] **Step 3:** Com dois prestadores (planos 0 min e 30 min): só o primeiro vê o pedido na hora; o segundo vê após 30 min (ou ajustando o plano para 1 min no teste); fluxo interesse → contratado → finalizar.
- [ ] **Step 4:** Commit `feat(app-servicos): fluxos do prestador`.

---

### Task 19: Documentação e deploy

**Files:**
- Create: `docs/backend/modulos/servicos.md`, `docs/frontend/modulos/servicos.md` (formato dos docs do Imóveis: acesso, tabelas, regras, rotas, deploy, envs)
- Modify: `docs/README.md` (linha na tabela de módulos), `README.md` (seção "Módulo Serviços (status)"), `backend/.env.example` (variáveis `SERVICOS_*`)

- [ ] **Step 1:** Escrever docs incluindo: ligar o módulo pela tela Admin, cadastrar domínio do app em `auth_company_domains`, gateway SMS por empresa em Notificações (`type = 'sms'`, apiKey/apiSecret), migrations `1793000000100..1793000001400` antes do deploy, HTTPS obrigatório para o PWA, build/serviço do `app-servicos`.
- [ ] **Step 2:** `cd backend && npx jest src/@modules/servicos src/http/servicos src/@modules/auth src/@modules/notificacao src/http/middleware` → tudo PASS; `npx tsc --noEmit --incremental false` → ok.
- [ ] **Step 3:** Commit `docs(servicos): documentação do módulo e deploy`.
