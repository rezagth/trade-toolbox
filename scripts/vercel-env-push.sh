#!/usr/bin/env bash
# Envoie les variables d'un fichier .env vers Vercel (environnement Production), sans les afficher.
# Usage : bash scripts/vercel-env-push.sh [fichier]   (par défaut : .env)
# À lancer depuis le dossier du projet, déjà lié à Vercel (vercel link).
set -euo pipefail

FILE="${1:-.env}"
ENVIRONMENT="production"

# Jamais envoyées en production.
SKIP=" MARKET_DATA_DEMO VERCEL_OIDC_TOKEN "
# Valeurs lisibles dans Vercel (pas des secrets). Tout le reste est enregistré comme Secret.
CONFIG=" SEC_USER_AGENT TWELVEDATA_PER_MIN ALLOW_REGISTRATION "

[ -f "$FILE" ] || { echo "Fichier introuvable : $FILE"; exit 1; }
command -v vercel >/dev/null || { echo "Vercel CLI absent (npm i -g vercel)"; exit 1; }
[ -f .vercel/project.json ] || { echo "Dossier non lié : lance d'abord « vercel link »"; exit 1; }

added=0
while IFS= read -r line || [ -n "$line" ]; do
  line="${line%$'\r'}"
  [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
  line="${line#export }"
  [[ "$line" == *=* ]] || continue
  name="${line%%=*}"; name="${name//[[:space:]]/}"
  value="${line#*=}"
  # Retire les guillemets autour de la valeur.
  if [[ "$value" =~ ^\"(.*)\"$ ]] || [[ "$value" =~ ^\'(.*)\'$ ]]; then value="${BASH_REMATCH[1]}"; fi
  [[ "$name" =~ ^[A-Z_][A-Z0-9_]*$ ]] || continue
  [[ "$SKIP" == *" $name "* ]] && { echo "· $name ignorée"; continue; }
  [ -n "$value" ] || { echo "· $name vide, ignorée"; continue; }

  if [ "$name" = "DATABASE_URL" ] && [[ "$value" == *localhost* || "$value" == *127.0.0.1* ]]; then
    echo "! DATABASE_URL pointe vers une base locale : ignorée (mets l'adresse de la base de production)"; continue
  fi
  # Un secret de session neuf pour la production, différent de celui du poste.
  if [ "$name" = "AUTH_SECRET" ]; then value="$(openssl rand -hex 32)"; fi

  if [[ "$CONFIG" == *" $name "* ]]; then type="config"; else type="secret"; fi
  if printf '%s' "$value" | vercel env add "$name" --environment "$ENVIRONMENT" --type "$type" --force --yes >/dev/null 2>&1; then
    echo "✓ $name ($type)"; added=$((added + 1))
  else
    echo "✗ $name : échec (relance « vercel env add $name --environment $ENVIRONMENT » pour voir l'erreur)"
  fi
done < "$FILE"

echo
echo "$added variable(s) envoyée(s) en $ENVIRONMENT. Vérifie avec : vercel env ls"
