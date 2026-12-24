# UmTrampo · site

One-pager público do UmTrampo, a primeira empresa do **módulo Serviços** do Kehila. Explica como pedir um
serviço e como trabalhar como prestador; os botões levam para o app (`app-servicos/`).

HTML + CSS puros com Vite (sem framework). Fontes self-hosted via Fontsource (Bricolage Grotesque e
Atkinson Hyperlegible).

## Desenvolvimento

```bash
npm install
npm run dev      # http://localhost:9200
```

Os links do app usam `URL_APP`. Em dev, preencha `public/env-config.js`
(ex.: `http://umtrampo.localhost:9100`); vazio, cai em `https://app.umtrampo.com.br`.

## Imagem

```bash
docker build -t REGISTRY_URL/umtrampo-site:latest .
docker run -d -p 8080:80 -e URL_APP=https://app.umtrampo.com.br REGISTRY_URL/umtrampo-site:latest
```

- `URL_APP` é lida quando o container inicia (`docker-entrypoint.sh` gera `env-config.js`): trocar não exige
  nova imagem.
- `docker-compose.yml` segue o padrão Traefik dos outros sites; confirme registry e domínio antes do deploy.

## Rotas do app usadas pelos botões

| Botão | Rota |
|---|---|
| Entrar | `/entrar` |
| Pedir um serviço | `/cadastro` |
| Ver todos os serviços | `/servicos` (vitrine pública) |
| Quero trabalhar | `/prestador/perfil` (pede login antes) |
