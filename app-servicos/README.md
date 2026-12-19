<div align="center">

# kehila - App Serviços

</div>

App PWA de cliente e prestador do módulo Serviços.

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
