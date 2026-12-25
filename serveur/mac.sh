#!/usr/bin/env bash
# Terminal sur le Mac, sans hébergeur : bash serveur/mac.sh   (Ctrl+C pour l'arrêter)
# Les variables sont lues dans ~/.trade-toolbox.env, hors du projet pour ne jamais partir sur GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
f="${ENV_FILE:-$HOME/.trade-toolbox.env}" port=${PORT:-3001}
[ -s "$f" ] || { echo "Fichier de variables absent. Lance d'abord :"; echo "  npx vercel env pull ~/.trade-toolbox.env --environment=production"; exit 1; }
chmod 600 "$f"
for v in DATABASE_URL AUTH_SECRET; do grep -qE "^$v=\"?[^\"]" "$f" || { echo "$v est vide dans $f : complète-la à la main."; exit 1; }; done
version="$(git rev-parse HEAD)$(git status --porcelain -- app lib components public prisma proxy.ts package.json | cksum)"
if [ ! -f .next/BUILD_ID ] || [ "$(cat .next/version-locale 2>/dev/null)" != "$version" ]; then
  echo "Préparation de la nouvelle version (une à deux minutes)…"
  [ -d node_modules/next ] || npx --yes pnpm@10 install --frozen-lockfile
  node_modules/.bin/prisma generate >/dev/null
  node_modules/.bin/next build
  echo "$version" > .next/version-locale
fi
echo "Terminal : http://localhost:$port"
( for _ in $(seq 1 40); do curl -s -o /dev/null -m 2 "http://localhost:$port/login" && { open "http://localhost:$port" 2>/dev/null || true; break; }; sleep 0.5; done ) &
exec env -u VERCEL node --env-file="$f" node_modules/next/dist/bin/next start -H localhost -p "$port"
