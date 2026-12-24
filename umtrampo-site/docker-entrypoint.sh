#!/bin/sh
set -e

# URL_APP: endereço do app de serviços (app-servicos), para onde vão os botões do site.
cat > /usr/share/nginx/html/env-config.js <<CFG
window.__env = {
  URL_APP: "${URL_APP:-https://app.umtrampo.com.br}",
};
CFG

echo "[entrypoint] env-config.js gerado:"
cat /usr/share/nginx/html/env-config.js

exec "$@"
