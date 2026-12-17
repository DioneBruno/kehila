#!/bin/sh
set -e

echo "[entrypoint] Gerando env-config.js..."
echo "[entrypoint] URL_API=${URL_API}"

cat > /usr/share/nginx/html/env-config.js <<EOF
window.__env = {
  URL_API: "${URL_API:-http://localhost:3007}",
};
EOF

echo "[entrypoint] env-config.js gerado:"
cat /usr/share/nginx/html/env-config.js

exec "$@"
