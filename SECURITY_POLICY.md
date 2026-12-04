# EduQuizz — Security Policy (`SECURITY_POLICY.md`)

## 1. Secret Management
- `GEMINI_API_KEY` and `EDUQUIZZ_KEY_SECRET` live strictly on the Node.js server (`process.env`). They are never bundled into frontend code or committed to GitHub.
- Firebase web configuration (`firebase-applet-config.json`) contains only public client identifiers; data protection is enforced by hardened `firestore.rules` and server-side ID token verification.

## 2. Authentication & Role-Based Access Control (RBAC)
- Four distinct roles: `admin`, `reviewer`, `teacher`, `student`, plus unauthenticated `guest` for PIN-based live sessions only.
- Protected backend endpoints (`/api/ai/*`, `/api/assignments/*`, `/api/live/sessions`, `/api/classes/*`) verify Firebase ID tokens via `firebase-admin` `verifyIdToken(token)`.
- PIN-based guests operate strictly within an ephemeral live WebSocket room and receive zero access to Firestore user profiles, classes, assignments, or reports.

## 3. Answer Confidentiality & Anti-Cheating
- **Live Arena**: Server holds authoritative questions, answers, and countdown timers. Correct answers are never sent to clients until after question closure (`question:reveal`).
- **Assignments**: Stored in Firestore with answers stripped (`studentQuestions[]`) alongside an AES-256-GCM server-encrypted `encryptedAnswerKey`. Grading and XP calculation run exclusively on the server (`/api/assignments/grade`).
- **Rate Limiting & Input Validation**: API routes apply per-IP/per-user rate limits, strict payload size checks, and schema validation.

## 4. Database Protection & Auditability
- Default-deny Firestore rules (`match /{document=**} { allow read, write: if false; }`).
- PII isolation on `/users/{userId}`, verified-email requirement on writes, atomic `activeStudentCount <= 50` enforcement, and append-only `/auditLogs/{logId}` for administrative and moderation actions.

## 5. Production Deployment & Custom Domain (`eduquizz.edusmart.co.ke`)
- Enforce HTTPS/TLS via Cloud Run managed certificates.
- Add `eduquizz.edusmart.co.ke` to Firebase Authentication Authorized Domains before launch.
- Configure scheduled Cloud Firestore automated daily exports to a locked Cloud Storage bucket for point-in-time disaster recovery.
