# HoneyMeet – Plateforme Web de Rencontre

**Skeleton officiel** – Honey Group  
Stage : Conception et développement d’une plateforme de rencontre internationale avec support Mobile Money Madagascar.

---

## 🎯 Objectif du projet

Développer une plateforme de rencontre moderne permettant :
- L’accès aux utilisateurs **Internationaux** et **Locaux (Madagascar)**
- Un système de matching avancé (algorithmes + géolocalisation + filtres)
- Une messagerie / chat
- Un modèle économique payant (abonnements)
- Des paiements via **Stripe** (international) et **Mobile Money** (MVola, Orange Money, Airtel Money) avec transfert direct vers les comptes Honey Group

---

## 🏗️ Architecture système

```
USER ACCESS & CLIENTS
├── Web (Next.js)
├── iOS App
└── Android App
        │
        ▼ Secure HTTPS
ACCESS & LOAD BALANCER (AWS)
        │
        ▼
SYSTEM BACKEND
├── Auth & Security (Auth.js Credentials + JWT)
├── User Profile Management
├── Matching Engine (Algorithms + Geolocation + Filters)
├── Communications (Chat + Messaging + Notifications) → Jitsi
└── Subscriptions & Memberships
        │
        ▼
PAYMENT & SUBSCRIPTION MODULE
├── Stripe (conservé pendant la validation de PAPI)
└── PAPI Hosted Checkout (Mobile Money / carte, MGA)
        │
        ▼
DATA LAYER
├── Main DB          → PostgreSQL (Profiles, Matches...)
├── Cache            → Redis
├── Object Storage   → Cloudinary (Photos)
└── Analytics & Reporting
```

---

## 🗄️ Modèle de données (PostgreSQL)

Tables principales (selon spécifications Honey Group) :

| Table                    | Description                              |
|--------------------------|------------------------------------------|
| `users`                  | Comptes utilisateurs (International / Local) |
| `profiles`               | Profils membres + géolocalisation + is_premium |
| `photos_videos`          | URLs des médias stockés sur Cloudinary   |
| `matches_interactions`   | Likes, Dislikes, SuperLikes, Matchs      |
| `subscriptions`          | Abonnements (Mensuel, Trimestriel, Pass) |
| `transactions_payments`  | Historique des paiements (Stripe + Mobile Money) |

### Paiements et vérification des contacts

Stripe reste disponible. PAPI utilise un lien de paiement Hosted Checkout et un
callback signé; Premium n’est activé qu’après vérification de la signature et des
références de transaction. Le paiement mensuel PAPI est une transaction ponctuelle
à renouveler manuellement : la documentation PAPI ne confirme pas les prélèvements
récurrents automatiques.

Les paramètres PAPI sont `PAPI_API_KEY` et `PAPI_WEBHOOK_SECRET`. Le callback
`/api/webhooks/papi` doit être joignable en HTTPS. Les codes de vérification des
e-mails nécessitent `OTP_HMAC_SECRET` (au moins 32 caractères) et Brevo
(`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`). L’envoi OTP par SMS est désactivé par
défaut (`PHONE_OTP_ENABLED=false`) afin d’éviter des frais; le numéro reste alors
non vérifié. Pour réactiver les SMS, configurez Twilio (`TWILIO_ACCOUNT_SID`,
`TWILIO_AUTH_TOKEN` et `TWILIO_FROM` ou `TWILIO_MESSAGING_SERVICE_SID`), puis
définissez `PHONE_OTP_ENABLED=true`. Ces secrets restent côté serveur; configurez-les
dans le gestionnaire de secrets de l’hébergeur et non dans le dépôt.

---

## 🛠️ Stack technique

| Couche              | Technologie                     |
|---------------------|---------------------------------|
| Framework           | Next.js 15 (App Router)         |
| Langage             | TypeScript                      |
| Styling             | Tailwind CSS                    |
| Base de données     | PostgreSQL + Prisma             |
| Auth                | Auth.js (Credentials + JWT)     |
| Paiements           | Stripe + Mobile Money           |
| Stockage médias     | Cloudinary                      |
| Chat (prévu)        | Jitsi / temps réel              |
| Cache               | Redis                           |
| Déploiement         | Vercel + AWS                    |

---

## 📁 Structure du projet (Skeleton)

```
src/
├── app/
│   ├── (auth)/
│   │   ├── login/
│   │   └── register/
│   ├── (protected)/
│   │   ├── dashboard/
│   │   ├── profile/
│   │   ├── search/          ← Matching Engine
│   │   ├── matches/
│   │   ├── messages/        ← Communications
│   │   └── subscription/    ← Paiements & Abonnements
│   └── api/
│       ├── auth/
│       ├── payments/
│       └── webhooks/
├── components/
│   ├── ui/
│   ├── layout/
│   ├── profile/
│   ├── matching/
│   ├── chat/
│   └── payments/
├── lib/
├── types/
└── styles/
prisma/
└── schema.prisma            ← Schéma officiel complet
```

---

## 🚀 Installation & Démarrage

```bash
# 1. Installer les dépendances
npm install

# 2. Configurer la base de données
cp .env.example .env
# → Renseigner DATABASE_URL, AUTH_SECRET et les clés Cloudinary

# 3. Générer le client Prisma
npx prisma generate

# 4. Pousser le schéma (création des tables)
npx prisma db push

# 5. Lancer le serveur de développement
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000)

## Déploiement Infomaniak avec Docker

Le projet fournit [docker-compose.yml](docker-compose.yml), un [Dockerfile](Dockerfile),
une configuration Nginx d’exemple dans [deploy/infomaniak/nginx-honeymeet.conf](deploy/infomaniak/nginx-honeymeet.conf)
et des scripts de déploiement dans [scripts/](scripts/).

1. Utilisez un Cloud Server Infomaniak compatible Node.js/Docker.
2. Créez `.env` à partir de `.env.example` sans publier les secrets dans Git.
3. Sauvegardez la base Neon puis contrôlez les doublons :
   `npm run db:check-duplicates`
4. Configurez puis appliquez les migrations :
   `npm run deploy:migrate`
5. Lancez les validations et le conteneur :
   `npm run deploy:check`
   `docker compose up -d --build`
6. Configurez Nginx, Certbot/SSL et le domaine
   `honeymeet.honeygroupmadatourism.com`.
7. Configurez les webhooks PAPI et Stripe uniquement après validation des clés.
8. Le code reste entièrement modifiable après le déploiement : mettre à jour
   le dépôt, reconstruire l’image Docker et redémarrer Compose.

L’endpoint `GET /api/health` permet à Docker et à l’hébergeur de vérifier
l’application et sa connexion PostgreSQL.

---

## 📋 Prochaines étapes (après validation du Skeleton)

1. Ajouter d’autres fournisseurs d’authentification si nécessaire (Auth.js Credentials + JWT actuellement)
2. CRUD Profils + Upload photos (Cloudinary)
3. Matching Engine (filtres + score de compatibilité)
4. Système de Likes / Matchs
5. Messagerie temps réel
6. Module Paiements :
   - Stripe (international) → activation automatique
   - Mobile Money → flux Pending → Success
7. Dashboard Admin (validation manuelle des paiements Mobile Money)

---

## 👤 Auteur

**FANAMBINATSOA Alfa**  
Stage à distance – Honey Group  
Gérant : Robert Samson RAKOTOARISON

---

## 📄 Licence

Projet privé – Honey Group © 2024-2026
