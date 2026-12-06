$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

git pull --ff-only
npm ci
npm run db:generate
npm run deploy:migrate
npm run deploy:check
docker compose build
docker compose up -d --remove-orphans
docker compose ps
