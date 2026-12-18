# Serviços — Entrar com Google (desenho)

Data: 2026-12-18 · Módulo: `servicos` (app `app-servicos/` + backend + painel) · Base: etapa 1 (`2026-12-17-servicos-etapa1-design.md`)

## Por quê

Hoje o app de Serviços só entra por código SMS. O usuário pediu a opção "Entrar com Google" para reduzir o atrito do primeiro acesso: quem entra pelo Google publica pedidos e conversa sem informar celular. O celular continua sendo a base do módulo (aviso de novos pedidos por SMS ao prestador, telefone liberado aos dois lados após a contratação), então ele passa a ser pedido **só ao contratar ou ao virar prestador** (decisão do usuário).

## Objetivos

- Botão "Entrar com Google" na tela de entrada do app, ao lado do SMS.
- Primeiro acesso pelo Google cria a conta (nome e e-mail confirmados pelo Google), sem celular.
- Celular confirmado por código SMS exigido em dois pontos: **contratar** um prestador e **salvar o perfil de prestador** ("Quero trabalhar"). O app abre a confirmação no ponto e a pessoa segue de onde parou.
- Perfil: "Confirmar celular" (quem não tem) e "Conectar Google" (quem entrou por SMS).
- Cada empresa usa o próprio Client ID do Google (painel → Aparência), com `SERVICOS_GOOGLE_CLIENT_ID` no `.env` como padrão; sem nenhum, o botão não aparece.
- Sessão e "lembrar este aparelho" iguais ao login por SMS (`token` + `deviceToken`).

## Não objetivos

- Login com Google no painel administrativo (frontend principal).
- Outros provedores (Apple, Facebook).
- Junção automática de contas pelo e-mail.
- Desconectar o Google pelo app (fica para depois).

## Anti-objetivos (seria falha mesmo funcionando)

- O Google entrar numa conta que já existia só porque o e-mail bate. O Kehila tem contas de outros módulos com e-mail nunca confirmado (ex.: Portal de Eventos); juntar por e-mail reabre a tomada de conta fechada na etapa 1 (R11/R21).
- Contratação concluída sem celular do cliente, ou prestador sem celular.
- Celular confirmado que já pertence a outra conta da empresa.

## Abordagens consideradas

1. **Celular obrigatório no primeiro acesso** — menos casos (todo usuário tem celular), um passo a mais na entrada. Recusada pelo usuário.
2. **Celular só ao contratar ou oferecer (escolhida)** — entrada mais rápida; o app passa a ter usuários sem celular, e as telas e consultas que usam o celular precisam tolerar `null`.
3. Junção de contas pelo e-mail do Google — recusada por segurança (anti-objetivo).

## Desenho

### Identidade Google
- Nova tabela `auth_user_identidades` (provedor `google`, `sub` do Google, `user_uuid`, e-mail no momento do vínculo). Únicos: (provedor, sub) e (user_uuid, provedor). O vínculo é pelo `sub`, nunca pelo e-mail.
- O backend valida o ID token com `google-auth-library` (`verifyIdToken`, `audience` = Client ID da empresa) e exige `email_verified`.

### Entrar com Google — `POST /servicos/publico/google` `{ credential, trustDevice? }`
1. Sem Client ID configurado → 404 "Login com Google não está disponível".
2. Token inválido ou e-mail não verificado → 401.
3. `sub` já vinculado → esse usuário. Se ainda não tem vínculo com a empresa ou `servico_pessoas` nela, cria (cliente PF, nome e e-mail do Google, telefone nulo).
4. `sub` novo e existe `auth_users` ativo com o mesmo e-mail (sem diferenciar maiúsculas) → 409 "Este e-mail já tem conta. Entre pelo celular e conecte o Google no seu perfil."
5. `sub` novo e e-mail livre → cria `auth_users` (nome, e-mail; sem telefone, CPF ou senha), vínculo com a empresa, `servico_pessoas` e a identidade, numa transação. Consome o limite de cadastro (R19) só nesse caso.
6. Responde `{ token, deviceToken? }` como o login por SMS.

### Conectar Google — `POST /servicos/app/eu/google` `{ credential }` (autenticado)
- Valida o token igual ao login. `sub` já vinculado a outra conta → 409; esta conta já tem Google → 409; senão grava a identidade.

### Celular
- `servico_pessoas.telefone` passa a aceitar `NULL` (o índice único parcial continua valendo para os preenchidos).
- `POST /servicos/app/eu/celular` `{ telefone }`: normaliza; recusa (409) se o número já está em `servico_pessoas` da empresa ou em `auth_users` vinculado à empresa; respeita os limites de SMS por telefone (60 s / 5 por hora); envia código de 6 dígitos guardado no Redis por pessoa (validade 10 min, 5 tentativas).
- `POST /servicos/app/eu/celular/confirmar` `{ codigo }`: confere; grava o número em `servico_pessoas.telefone` e `auth_users.phone` na mesma transação (o índice único resolve corrida → 409). Depois disso a pessoa também entra por SMS.
- Portões no backend: `ContratarPrestadorUsecase` (cliente sem telefone) e `SalvarPerfilPrestadorUsecase` (pessoa sem telefone) respondem 409 com `data.codigo = "CELULAR_NECESSARIO"`.
- Tolerância a `null`: avisos (já pulam SMS sem telefone), listagens e detalhes do painel, `GET /eu`, telas do app e máscara de telefone.

### Configuração
- `servico_config.google_client_id` (até 200, formato `<números>-<texto>.apps.googleusercontent.com`), editável no painel → Aparência; `GET /servicos/publico/layout` devolve `googleClientId` (config ou `.env`; Client ID é público).

### App
- Entrada: botão oficial do Google (Google Identity Services, script `https://accounts.google.com/gsi/client` carregado só quando há Client ID).
- Componente de confirmação de celular (diálogo: número → código), usado antes de contratar e antes de salvar o perfil de prestador quando a pessoa não tem celular; também reage ao 409 `CELULAR_NECESSARIO`.
- Perfil: "Confirmar celular" e "Conectar Google".

## Restrições

- Mesmos padrões da etapa 1 (SQL puro, entity/usecase/repository, testes de integração no banco `kehila`).
- Nenhum teste chama o Google: a verificação fica atrás de uma interface com implementação falsa nos testes.
- O que fica com o usuário: criar o Client ID no Google Cloud e autorizar nele a origem do app de cada empresa.

## Fica a critério de quem constrói

Nomes internos, layout exato do diálogo e do botão, mensagens além das citadas, e a forma de tratar o 409 no app (diálogo antes da ação e repetição após confirmar).
