#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "Vérification du dépôt..."
test -f .env || { echo "Erreur : créez d’abord le fichier .env à partir de .env.example."; exit 1; }

echo "Sauvegardez votre base Neon avant les migrations."
npm ci
npm run db:generate
npm run db:check-duplicates || true
npm run deploy:migrate
npm run deploy:check

docker compose build
docker compose up -d --remove-orphans
docker compose ps

echo "Déploiement local terminé. Configurez Nginx/SSL avant de publier le domaine."
