#!/bin/sh
# Eerste keer op de server: sh installeren.sh
set -eu
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  umask 077
  W=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
  sed "s/^ONTVANGER_WACHTWOORD=.*/ONTVANGER_WACHTWOORD=$W/" .env.example > .env
  echo "Instellingen gemaakt in .env"
fi
docker compose up -d --build
echo; echo "Even kijken wat er van de Urker vloot te horen is:"
docker compose exec -T binnengaats node proef.js || true
