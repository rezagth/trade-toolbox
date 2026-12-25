#!/usr/bin/env bash
# Passage du soir du robot, hors de Vercel : lance l'app sur la machine de GitHub, appelle la tâche planifiée une fois, s'arrête.
# Attend la variable TERMINAL_ENV (contenu du fichier de variables). N'affiche ni secret, ni montant du compte.
set -euo pipefail
cd "$(dirname "$0")/.."
f=$(mktemp); trap 'rm -f "$f" "$f.log"; [ -z "${pid:-}" ] || kill "$pid" 2>/dev/null || true' EXIT
[ -n "${TERMINAL_ENV:-}" ] || { echo "ÉCHEC : le secret TERMINAL_ENV est vide."; exit 1; }
secret=$(openssl rand -hex 24)
printf '%s\n' "$TERMINAL_ENV" | tr -d '\r' | grep -vE '^((VERCEL|TURBO|NX_)[A-Z_0-9]*|CRON_SECRET|NODE_ENV)=' > "$f"; echo "CRON_SECRET=$secret" >> "$f"
manque=""; for v in DATABASE_URL AUTH_SECRET CAPITAL_API_KEY CAPITAL_IDENTIFIER CAPITAL_API_PASSWORD CAPITAL_ENV; do grep -qE "^$v=\"?[^\"]" "$f" || manque="$manque $v"; done
[ -z "$manque" ] || { echo "ÉCHEC : variables absentes ou vides dans TERMINAL_ENV :$manque"; exit 1; }
unset TERMINAL_ENV
node --env-file="$f" node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3210 > "$f.log" 2>&1 & pid=$!
for _ in $(seq 1 60); do [ "$(curl -s -o /dev/null -m 5 -w '%{http_code}' http://127.0.0.1:3210/login || true)" = 200 ] && pret=1 && break; sleep 1; done
[ -n "${pret:-}" ] || { echo "ÉCHEC : l'app n'a pas démarré."; exit 1; }
printf 'header = "Authorization: Bearer %s"\n' "$secret" | curl -sS -m 600 -K - "http://127.0.0.1:3210/api/cron?task=alerts" -o "$f.json" -w 'Réponse : %{http_code} en %{time_total} s\n'
node -e '
  let j; try { j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")) } catch { console.log("ÉCHEC : réponse illisible"); process.exit(1) }
  const e = j.exec ?? {}; console.log("Signaux figés :", j.bot ? `${j.bot.date} (${j.bot.recorded ? "nouveau" : "déjà fait ou trop tôt"})` : "indisponibles");
  console.log("Robot :", e.ran ? "passage effectué" : `pas de passage (${String(e.reason ?? "raison inconnue").slice(0, 200)})`);
  if (!j.ok) process.exit(1)
' "$f.json"; rm -f "$f.json"
