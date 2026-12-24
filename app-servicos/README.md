<div align="center">

# kehila - App Serviços

</div>

App PWA de cliente e prestador do módulo Serviços.

### Desenvolvimento

```bash
URL_API=http://localhost:3007 npm run dev
```

- O servidor de dev sobe em **HTTPS** (`https://<host>:9100`) com um certificado autoassinado do Quasar: aceite o
  aviso do navegador na primeira vez. Sem HTTPS, fora de `localhost`, o navegador bloqueia a localização do aparelho
  e o PWA. `DEV_HTTPS=false` volta ao http.
- A empresa é achada pela origem exata (esquema + host + porta): cadastre `https://<host>:9100` nos domínios dela, e
  também nas origens do Client ID do Google e nos referenciadores da chave do Google Maps.
- A API pode continuar em `http://localhost:3007`: o navegador aceita `localhost` a partir de uma página HTTPS.

### Gerando Imagem

```bash
docker build -t registry.owlcode.com.br/kehila-app-servicos:latest .
docker push registry.owlcode.com.br/kehila-app-servicos:latest
```

### Executando a Imagem

```bash
docker run -d -p 8080:80 -e URL_API=https://sua-api registry.owlcode.com.br/kehila-app-servicos:latest
```

- `URL_API`: endereço da API, lido quando o container inicia. Para trocar, basta recriar o container, sem gerar outra imagem. Sem ela, o app usa `http://localhost:3007`.
- Em produção, sirva o app por HTTPS: sem ele, o navegador não permite instalar o PWA nem usar a localização do aparelho.
