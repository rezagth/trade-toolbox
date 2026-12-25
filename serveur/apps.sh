#!/usr/bin/env bash
# Héberge le terminal et les deux CRM sur un serveur Debian ou Ubuntu (conteneur Proxmox, machine virtuelle, Oracle Cloud…).
# Rien n'est ouvert sur la box : l'accès passe par Tailscale, qui fournit aussi le HTTPS.
#
#   bash apps.sh installe            prépare le serveur (une seule fois)
#   apps variables <app> [fichier]   variables secrètes de l'app (reprises d'un fichier, ou saisies dans l'éditeur)
#   apps deploie <app>               récupère la dernière version, la construit, la lance ; garde l'ancienne si ça échoue
#   apps adresse                     rend les apps accessibles en https et affiche leurs adresses
#   apps horloge <app> on|off        tâches automatiques (robot, mails de prospection…)
#   apps etat                        ce qui tourne
#   apps journal <app>               derniers messages de l'app
#
# <app> : terminal, crm-infracyb, crm-securite
set -euo pipefail

RACINE=${RACINE:-/srv/apps} CONF=${CONF:-/etc/apps} CRON=${CRON:-/etc/cron.d}
APPS="terminal crm-infracyb crm-securite"
dit() { printf '\n\033[1m%s\033[0m\n' "$*"; }
stop() { printf '\n\033[31mArrêt : %s\033[0m\n' "$*" >&2; exit 1; }

depot() { case "$1" in terminal) echo rezagth/trade-toolbox ;; crm-infracyb) echo rezagth/inracyb-crm ;; crm-securite) echo rezagth/gestion-securite ;; *) stop "app inconnue « $1 ». Choix : $APPS" ;; esac; }
port() { case "$1" in terminal) echo 3001 ;; crm-infracyb) echo 3002 ;; crm-securite) echo 3003 ;; esac; }
public() { case "$1" in terminal) echo 443 ;; crm-infracyb) echo 8443 ;; crm-securite) echo 10000 ;; esac; }
valeur() { sed -n "s/^$2=//p" "$CONF/$1.env" 2>/dev/null | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"; }
choisie() { [ -n "${1:-}" ] || stop "indique l'app : $APPS"; depot "$1" >/dev/null; }

installe() {
  . /etc/os-release; case "$ID ${ID_LIKE:-}" in *debian*|*ubuntu*) ;; *) stop "il faut Debian ou Ubuntu" ;; esac
  dit "1/5 Paquets"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq && apt-get install -y -qq ca-certificates curl git gpg openssl cron nano python3 build-essential >/dev/null
  timedatectl set-timezone UTC 2>/dev/null || ln -sf /usr/share/zoneinfo/UTC /etc/localtime   # les horaires des tâches sont en UTC, comme sur Vercel
  dit "2/5 Node.js 22"
  case "$(node -v 2>/dev/null || true)" in v2[2-9].*) ;; *) curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null && apt-get install -y -qq nodejs >/dev/null ;; esac
  npm install -g --silent pnpm@10
  dit "3/5 GitHub"
  if ! command -v gh >/dev/null; then
    curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /usr/share/keyrings/githubcli.gpg && chmod 644 /usr/share/keyrings/githubcli.gpg
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list
    apt-get update -qq && apt-get install -y -qq gh >/dev/null
  fi
  dit "4/5 Tailscale"
  command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh >/dev/null
  if [ ! -e /dev/net/tun ]; then echo 'FLAGS="--tun=userspace-networking"' >> /etc/default/tailscaled; systemctl restart tailscaled; fi   # conteneur Proxmox sans carte virtuelle
  dit "5/5 Services"
  id apps >/dev/null 2>&1 || useradd --system --create-home --home-dir "$RACINE" --shell /usr/sbin/nologin apps
  mkdir -p "$RACINE" "$CONF"; chmod 700 "$CONF"; chown apps:apps "$RACINE"
  cat > /etc/systemd/system/app@.service <<UNIT
[Unit]
Description=App %i
After=network-online.target
Wants=network-online.target

[Service]
User=apps
WorkingDirectory=$RACINE/%i/actuel
EnvironmentFile=$CONF/%i.env
EnvironmentFile=$CONF/%i.port
Environment=NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p \${PORT_LOCAL}
Restart=always
RestartSec=5
MemoryMax=1500M
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=$RACINE/%i

[Install]
WantedBy=multi-user.target
UNIT
  for a in $APPS; do echo "PORT_LOCAL=$(port "$a")" > "$CONF/$a.port"; done
  [ "$(readlink -f "$0")" = /usr/local/bin/apps ] || install -m 755 "$0" /usr/local/bin/apps
  systemctl daemon-reload
  dit "Serveur prêt. Il reste deux connexions à faire :"
  echo "  gh auth login --web --git-protocol https"
  echo "  tailscale up"
}

variables() {
  choisie "${1:-}"; local f="$CONF/$1.env"
  if [ -n "${2:-}" ]; then [ -s "$2" ] || stop "fichier introuvable ou vide : $2"; [ -f "$f" ] && cp -p "$f" "$f.avant"
    # Les variables propres à Vercel sont retirées : elles n'ont pas de sens ici
    grep -vE '^(VERCEL|TURBO|NX_)[A-Z_0-9]*=' "$2" | tr -d '\r' > "$f"
  elif [ ! -f "$f" ]; then printf '# Une variable par ligne : NOM="valeur". Recopie celles de Vercel.\nDATABASE_URL=""\nAUTH_SECRET=""\nCRON_SECRET=""\n' > "$f"; nano "$f"
  else nano "$f"; fi
  chmod 600 "$f"
  # Sans ce code, un CRM sans aucun compte laisserait n'importe qui créer le premier
  [ "$1" = terminal ] || [ -n "$(valeur "$1" SETUP_TOKEN)" ] || echo "SETUP_TOKEN=\"$(openssl rand -hex 12)\"" >> "$f"
  local vides; vides=$(grep -E '^[A-Z_0-9]+=("")?$' "$f" | cut -d= -f1 | tr '\n' ' ' || true)
  [ -z "$vides" ] || echo "Variables vides, à compléter avec « apps variables $1 » : $vides"
  for v in DATABASE_URL AUTH_SECRET CRON_SECRET; do [ -n "$(valeur "$1" "$v")" ] || echo "Attention : $v manque, l'app ou ses tâches ne marcheront pas."; done
  echo "Enregistré. Prends en compte avec : apps deploie $1"
}

deploie() {
  choisie "${1:-}"; local a=$1 d="$RACINE/$1" n; n="$d/v-$(date +%Y%m%d-%H%M%S)"
  [ -n "$(valeur "$a" DATABASE_URL)" ] || stop "commence par : apps variables $a"
  mkdir -p "$d"
  dit "Récupération de $(depot "$a")"
  gh repo clone "$(depot "$a")" "$n" -- --depth 1 --quiet || stop "GitHub refuse : lance « gh auth login »"
  chown -R apps:apps "$d"
  dit "Construction (quelques minutes)"
  local cmd='npm ci --no-audit --no-fund && npm run build'
  [ "$a" = terminal ] && cmd='pnpm install --frozen-lockfile && pnpm run build'
  if ! systemd-run --quiet --wait --pipe --collect -p User=apps -p WorkingDirectory="$n" -p EnvironmentFile="$CONF/$a.env" -E HOME="$d" -E NEXT_TELEMETRY_DISABLED=1 -E PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin bash -c "$cmd"; then
    rm -rf "$n"; stop "la construction a échoué, l'ancienne version continue de tourner"
  fi
  local avant; avant=$(readlink "$d/actuel" 2>/dev/null || true)
  ln -sfn "$n" "$d/actuel"; systemctl enable --quiet "app@$a"; systemctl restart "app@$a"
  if repond "$a"; then dit "$a tourne avec la nouvelle version"; else
    if [ -n "$avant" ] && [ -d "$avant" ]; then ln -sfn "$avant" "$d/actuel"; systemctl restart "app@$a"; stop "la nouvelle version ne répond pas : retour à l'ancienne. Détail : apps journal $a"; fi
    stop "l'app ne répond pas. Détail : apps journal $a"
  fi
  # On garde la version en service et la précédente
  find "$d" -maxdepth 1 -type d -name 'v-*' | sort | head -n -2 | while read -r x; do [ "$x" = "$(readlink "$d/actuel")" ] || rm -rf "$x"; done
  if [ -f "$CRON/app-$a" ]; then horloge "$a" on; fi
}
repond() { local c; for _ in $(seq 1 30); do c=$(curl -s -o /dev/null -m 10 -w '%{http_code}' "http://127.0.0.1:$(port "$1")/login" || true); case "$c" in 200|30?) return 0 ;; esac; sleep 2; done; return 1; }

# Tâches planifiées : celles de vercel.json, plus celles que GitHub lançait pour le terminal
taches() {
  node -e '
    const [f, app] = process.argv.slice(1), l = (JSON.parse(require("fs").readFileSync(f, "utf8")).crons ?? []).map((c) => [c.schedule, c.path]);
    if (app === "terminal") l.push(["*/15 * * * 0-5", "/api/cron?task=alerts"], ["15 6 * * 1-5", "/api/cron?task=brief"], ["38,48 19,20 * * 1-5", "/api/cron?task=alerts"]);
    for (const [s, p] of l) { if (!/^[\d*,\/ -]+$/.test(s) || !/^\/api\/cron[\w\/?=&-]*$/.test(p)) throw new Error("tâche refusée : " + s + " " + p); console.log(`${s} root /usr/local/bin/apps tache ${app} "${p}"`) }
  ' "$1" "$2"
}
horloge() {
  choisie "${1:-}"; local f="$CRON/app-$1"
  case "${2:-}" in
    on) [ -n "$(valeur "$1" CRON_SECRET)" ] || stop "CRON_SECRET manque : apps variables $1"
        { echo "# Écrit par « apps horloge $1 on ». Heures en UTC."; taches "$RACINE/$1/actuel/vercel.json" "$1"; } > "$f.tmp" || { rm -f "$f.tmp"; stop "tâches illisibles"; }
        mv "$f.tmp" "$f"; chmod 644 "$f"; echo "Tâches automatiques de $1 : en marche ($(grep -c ' root ' "$f"))" ;;
    off) rm -f "$f"; echo "Tâches automatiques de $1 : arrêtées" ;;
    *) stop "apps horloge $1 on, ou off" ;;
  esac
}
# Lancée par cron. Le secret passe par l'entrée de curl, pas par la ligne de commande, visible des autres programmes.
tache() {
  local r; r=$(printf 'header = "Authorization: Bearer %s"\n' "$(valeur "$1" CRON_SECRET)" | flock -w 600 "/run/lock/app-$1" curl -sS -m 900 -o /dev/null -w '%{http_code}' -K - "http://127.0.0.1:$(port "$1")$2" 2>&1) || true
  logger -t "tache-$1" "$2 : $r"
}

adresse() {
  local h a; h=$(tailscale status --json | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).Self.DNSName.replace(/\.$/,"")') || stop "lance d'abord : tailscale up"
  for a in $APPS; do systemctl is-active --quiet "app@$a" || continue
    tailscale funnel --bg --https="$(public "$a")" "http://127.0.0.1:$(port "$a")" >/dev/null || stop "Tailscale demande d'activer « Funnel » : ouvre le lien affiché, puis relance"
    if [ "$(public "$a")" = 443 ]; then echo "$a : https://$h"; else echo "$a : https://$h:$(public "$a")"; fi
  done
}
etat() { local a; for a in $APPS; do printf '%-14s %-10s tâches : %s\n' "$a" "$(systemctl is-active "app@$a" 2>/dev/null || true)" "$([ -f "$CRON/app-$a" ] && echo oui || echo non)"; done; journalctl --no-pager -n 8 -t tache-terminal -t tache-crm-infracyb -t tache-crm-securite -o short 2>/dev/null || true; }

main() {
  local c=${1:-}; [ $# -gt 0 ] && shift
  case "$c" in installe|variables|deploie|horloge|adresse|etat|tache|journal) [ "$(id -u)" = 0 ] || stop "à lancer en root" ;; esac
  case "$c" in
    installe|variables|deploie|horloge|adresse|etat|tache) "$c" "$@" ;;
    journal) choisie "${1:-}"; journalctl --no-pager -u "app@$1" -n 60 ;;
    *) sed -n '2,/^set /p' "${BASH_SOURCE[0]}" | grep '^#' | sed 's/^# \{0,1\}//' ;;
  esac
}
if [ "${BASH_SOURCE[0]}" = "$0" ]; then main "$@"; fi
