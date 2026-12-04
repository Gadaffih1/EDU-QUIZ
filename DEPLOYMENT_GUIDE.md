# EduQuizz — Production Deployment & Domain Guide (`DEPLOYMENT_GUIDE.md`)

**Target Production Domain**: `eduquizz.edusmart.co.ke`  
**Hosting**: Google Cloud Run (Node.js 22 full-stack container with WebSockets enabled)  
**Database & Auth**: PostgreSQL for server APIs; Cloud Firestore Enterprise Edition + Firebase Authentication

## 1. Required Production Environment Variables
Configure in Cloud Run Secrets / Environment Variables (never commit to Git):
- `NODE_ENV=production`
- `PORT=3000` (or Cloud Run default `8080`, automatically honored by `process.env.PORT || 3000`)
- `APP_URL=https://eduquizz.edusmart.co.ke`
- `GEMINI_API_KEY=<Secret Manager reference>`
- `EDUQUIZZ_KEY_SECRET=<32+ byte hex secret for AES-256-GCM assignment answer sealing>`
- `DATABASE_URL=<PostgreSQL connection URL, stored as a secret>`

Use a URL in the form `postgresql://USER:PASSWORD@HOST:5432/DATABASE`, with
URL-encoded credentials if needed. Configure TLS according to the PostgreSQL
provider's requirements. Never commit the URL or its password to Git.

The server connects to PostgreSQL and creates/seeds its schema before listening for
requests. Provision a reachable database and a user with the necessary schema and
data permissions, then configure these values in the deployment's Environment
settings and restart or redeploy. Check the startup logs and `/api/health` after
the restart. Production does not fall back to the in-memory preview store.
The old `TALKSASA_DB_*` MySQL settings no longer configure the live database.
Existing MySQL data is not automatically transferred to PostgreSQL; back it up and
migrate it separately before switching an existing installation.

## 2. Custom Domain DNS Records (`eduquizz.edusmart.co.ke`)
In your DNS registrar for `edusmart.co.ke`, create the Cloud Run domain mapping first (`gcloud beta run domain-mappings create --service eduquizz --domain eduquizz.edusmart.co.ke --region europe-west3`), then add the returned records:

| Record Type | Host / Name | Value / Target | TTL |
| :--- | :--- | :--- | :--- |
| `CNAME` | `eduquizz` | `ghs.googlehosted.com.` | `300` |
| `TXT` | `eduquizz` (or `@`) | Google Site Verification token returned by Cloud Run | `300` |

> **Important**: Cloud Run automatically provisions a managed Let's Encrypt/Google Trust Services TLS certificate once DNS propagation completes. Enable **Session Affinity** and minimum timeout (`3600s`) on Cloud Run for stable Live Quiz Arena WebSocket connections.

## 3. Firebase Authentication Configuration
These settings are managed in Firebase, not by the web app. A project administrator must configure the project in `firebase-applet-config.json`:

1. In Firebase Console, select the project and open **Authentication -> Sign-in method**.
2. Enable **Email/Password** (the password option, not just email-link sign-in).
3. Enable **Google**, configure the required project support email, and save.
4. Under **Authentication -> Settings -> Authorized domains**, add `eduquizz.edusmart.co.ke` and the exact hostnames used for any other deployed or preview environments. Do not include protocols or paths.
5. Verify the app's `authDomain` in `firebase-applet-config.json` is the project's configured Firebase Auth domain and deploy the Firestore rules to its named database.
6. Test registration with a real email address: open the verification link, return to the app, and select **I have verified my email** before completing the profile. Test an existing email/password account and a Google account on each authorized hostname.

Accounts are created by users through registration or Google sign-in; there are no seeded passwords or pre-created accounts. Google accounts must provide a verified email. Provider enablement, authorized domains, and Firestore rule deployment require Firebase project permissions; deploying the app alone does not enable them.

## 4. Database Backups & Recovery (Cloud Firestore)
Configure and verify PostgreSQL backups and recovery with the database provider as
well; the MySQL-format admin export omits password hashes and is not a complete
PostgreSQL backup.

1. Enable **Point-in-Time Recovery (PITR)** on the `ai-studio-eduquizz-*` Firestore database.
2. Schedule automated daily exports to a versioned Cloud Storage bucket (`gs://edusmart-eduquizz-backups`):
   ```bash
   gcloud firestore backups schedules create \
     --database="ai-studio-eduquizz-0617c664-059c-40f1-8214-15fed1f9b41e" \
     --recurrence=daily \
     --retention=14d
   ```
3. Recovery: Use `gcloud firestore databases restore` to restore to a new database instance and verify integrity before cutover.

## 5. Pre-Launch Checklist
- [ ] `npm run build` and `npm run lint` pass with zero errors
- [ ] `npx eslint firestore.rules` passes and rules are deployed
- [ ] 50-participant WebSocket concurrency test passes (`npx tsx scripts/test-live-arena.ts`)
- [ ] `EDUQUIZZ_KEY_SECRET` and `GEMINI_API_KEY` stored in Cloud Secret Manager
- [ ] `eduquizz.edusmart.co.ke` mapped with active HTTPS certificate and added to Firebase Authorized Domains
- [ ] Email/Password and Google providers enabled and both sign-in flows verified
- [ ] Daily Firestore backups verified
- [ ] PostgreSQL backups and recovery verified

For PostgreSQL integration tests, set `TEST_DATABASE_URL` to a disposable database
whose user can create and drop schemas, then run
`node --import tsx --test server/talksasaDb.postgres.test.ts`.
