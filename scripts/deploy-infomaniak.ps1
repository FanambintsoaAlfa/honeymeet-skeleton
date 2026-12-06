$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

if (-not (Test-Path ".env")) {
    throw "Créez d’abord le fichier .env à partir de .env.example."
}

Write-Host "Sauvegardez la base Neon avant toute migration."
npm ci
npm run db:generate
npm run db:check-duplicates
npm run deploy:migrate
npm run deploy:check

docker compose build
docker compose up -d --remove-orphans
docker compose ps
