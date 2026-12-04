# EduQuizz — Production Deployment & Domain Guide (`DEPLOYMENT_GUIDE.md`)

**Target Production Domain**: `eduquizz.edusmart.co.ke`  
**Hosting**: Google Cloud Run (Node.js 22 full-stack container with WebSockets enabled)  
**Database & Auth**: Cloud Firestore Enterprise Edition + Firebase Authentication

## 1. Required Production Environment Variables
Configure in Cloud Run Secrets / Environment Variables (never commit to Git):
- `NODE_ENV=production`
- `PORT=3000` (or Cloud Run default `8080`, automatically honored by `process.env.PORT || 3000`)
- `APP_URL=https://eduquizz.edusmart.co.ke`
- `GEMINI_API_KEY=<Secret Manager reference>`
- `EDUQUIZZ_KEY_SECRET=<32+ byte hex secret for AES-256-GCM assignment answer sealing>`

## 2. Custom Domain DNS Records (`eduquizz.edusmart.co.ke`)
In your DNS registrar for `edusmart.co.ke`, create the Cloud Run domain mapping first (`gcloud beta run domain-mappings create --service eduquizz --domain eduquizz.edusmart.co.ke --region europe-west3`), then add the returned records:

| Record Type | Host / Name | Value / Target | TTL |
| :--- | :--- | :--- | :--- |
| `CNAME` | `eduquizz` | `ghs.googlehosted.com.` | `300` |
| `TXT` | `eduquizz` (or `@`) | Google Site Verification token returned by Cloud Run | `300` |

> **Important**: Cloud Run automatically provisions a managed Let's Encrypt/Google Trust Services TLS certificate once DNS propagation completes. Enable **Session Affinity** and minimum timeout (`3600s`) on Cloud Run for stable Live Quiz Arena WebSocket connections.

## 3. Firebase Authentication Configuration
1. Open Firebase Console -> Authentication -> Settings -> **Authorized domains**.
2. Add `eduquizz.edusmart.co.ke`.
3. Confirm Google Sign-In is enabled (and optionally enable Email/Password if password registration is desired alongside Google Sign-In).

## 4. Database Backups & Recovery (Cloud Firestore)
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
- [ ] Daily Firestore backups verified
