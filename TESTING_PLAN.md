# EduQuizz — Testing & Verification Plan (`TESTING_PLAN.md`)

## 1. Automated Concurrency & Security Verification (`scripts/test-live-arena.ts`)
- **50-Participant Concurrency Test**: Connects 50 simultaneous WebSocket clients to a live session, submits answers concurrently, verifies 51st participant is rejected (`MAX_PARTICIPANTS_REACHED`), and asserts authoritative server scoring & leaderboard order.
- **Multi-Session Isolation Test**: Runs 2 simultaneous live sessions with distinct PINs and confirms zero cross-room message leakage.
- **Duplicate & Late Submission Rejection**: Verifies duplicate answers for the same question return `DUPLICATE_SUBMISSION` and answers after deadline return `QUESTION_CLOSED`.
- **Reconnection Integrity**: Drops a live participant socket, reconnects with the issued `reconnectToken`, and verifies score and streak preservation.
- **Answer Key Sealing & Grading Test**: Calls `/api/assignments/seal-key` and `/api/assignments/grade` across all 8 question types to verify ciphertext opacity and accurate server-side scoring + XP calculation.

## 2. Security Rules & Static Verification
- `npx eslint firestore.rules` via `@firebase/eslint-plugin-security-rules` (zero errors).
- `npm run lint` (`tsc --noEmit`) & `npm run build` (`vite build`).
- Dirty Dozen adversarial rules verification (`security_spec.md` & `firestore.rules.test.ts`).

## 3. Manual & Responsive Acceptance Matrix
- Viewport checks at 375px (Android phone), 768px (tablet), and 1440px (desktop): zero horizontal overflow, >=44px mobile touch targets, light & dark contrast checks.
- Persistence checks: Create class/quiz -> refresh browser -> sign out & sign in -> confirm records persist in Firestore.
- Production readiness & `eduquizz.edusmart.co.ke` DNS verification checklist (see `DEPLOYMENT_GUIDE.md` / Phase 10 summary).
