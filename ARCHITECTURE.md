# EduQuizz — System Architecture (`ARCHITECTURE.md`)

## 1. Runtime & Persistence Decision

- **Selected Persistence Architecture**: **Firebase Authentication + Cloud Firestore Enterprise Edition** (`ai-studio-eduquizz-...`) paired with a **Node.js + Express + WebSocket (`ws`)** full-stack server running on port 3000. The server's TalkSasa data APIs also use PostgreSQL, configured via `DATABASE_URL`.
  - *Note*: Cloud SQL (PostgreSQL) eligibility check returned project-level Developer Edition quota exhaustion (`QUOTA_EXCEEDED`), so per the Master Project Architecture directive ("Firebase Authentication and Firestore are acceptable alternatives if they are the most reliable supported integration for this project"), EduQuizz uses Cloud Firestore as its persistent cloud database — never browser `localStorage`.

## 2. High-Level Architecture

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   React 19 + TypeScript + Tailwind v4 SPA                  │
│  Landing · Auth · Teacher · Student · Admin/Reviewer · Studio · Arena      │
└──────────────┬──────────────────────────────────┬──────────────────────────┘
               │ Firebase Web SDK (Auth/Firestore)│ HTTPS REST + WebSocket
               ▼                                  ▼
┌──────────────────────────────┐   ┌─────────────────────────────────────────┐
│   Firebase Auth & Firestore  │   │  Express + WS Node.js Server (Port 3000)│
│  - Hardened firestore.rules  │   │  - Firebase ID Token verifyIdToken()    │
│  - Persistent collections    │   │  - Authoritative Live Arena Engine (ws) │
│  - Real-time listeners       │   │  - AES-256-GCM Answer Key Sealing/Grade │
│  - 50-student cap rules      │   │  - Server-side Gemini AI Generator      │
└──────────────────────────────┘   │  - PostgreSQL data APIs                │
│  - Server-validated XP & Quota checks   │
                                   │  - QR Code generator & Rate limiting    │
                                   └─────────────────────────────────────────┘
```

## 3. Application Module Map

1. **Design System & Shared UI (`src/components/ui/`)**: Reusable cards, buttons, modals, segmented controls, sound/motion controls, error boundary, theme toggle.
2. **Data & Domain Layer (`src/types/`, `src/lib/firebase.ts`, `src/lib/firestoreService.ts`, `src/data/sampleData.ts`)**: Strict separation between realistic preview sample data (`sampleData.ts`) and live persistent Cloud Firestore operations (`firestoreService.ts`).
3. **Backend Services (`server.ts`, `server/liveArena.ts`, `server/grading.ts`, `server/aiGenerator.ts`, `server/authMiddleware.ts`)**:
   - Real WebSocket multiplayer room manager (up to 50 participants/room, server timers, speed + accuracy scoring, reconnect tokens, session expiry).
   - Cryptographic AES-256-GCM assignment answer key sealing & server-side grading across all 8 question types.
   - Server-side `@google/genai` (`gemini-4-hydrogen`) structured JSON CBC question generator with quota enforcement.
4. **Workspace Views (`src/pages/`)**: Landing + EduSmart Promo, Auth & Role Onboarding, Teacher Dashboard + Class Manager, Student Dashboard + Gamification Profile, Quiz Library (Private & Shared), CBC Quiz Editor & AI Studio, Live Quiz Arena (Host & Player), Assignments & Assessment Runner, Reports & Analytics, Platform Admin & Content Reviewer Console, Profile & Settings.
