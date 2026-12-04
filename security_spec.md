# EduQuizz Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants

1. **PII Isolation**: User documents under `/users/{userId}` contain email and personal details; only the owning user or a verified platform administrator can read them.
2. **Privilege Escalation Prevention**: Users registering a profile can only self-select `teacher` or `student` (except the bootstrapped admin email `gadmoz@gmail.com` with `email_verified == true`). Ordinary users can never escalate `role` or `status` on update.
3. **50-Student Teacher Cap**: A teacher's `activeStudentCount` must always be `>= 0` and `<= 50`. Creating an active membership validates teacher ownership and count boundaries.
4. **Quiz Moderation Boundary**: Ordinary teachers cannot directly publish a quiz with `libraryScope: 'shared'` and `moderationStatus: 'approved'`. Shared submissions enter `pending_review` and only authorised reviewers or administrators can transition `moderationStatus` to `approved`, `rejected`, or `changes_requested`.
5. **Answer Key Confidentiality**: Students cannot read `/quizzes/{quizId}` owned by teachers. Assignments under `/assignments/{assignmentId}` store only `studentQuestions` (answers stripped) plus an AES-256-GCM server-encrypted `encryptedAnswerKey`.
6. **Attempt Privacy**: Students can only read their own `/attempts/{attemptId}` (`studentId == request.auth.uid`), and teachers can only read attempts belonging to their assignments (`teacherId == request.auth.uid`).
7. **Immutable Audit Trail & Quiz Versions**: `/auditLogs/{logId}` and `/quizVersions/{versionId}` cannot be updated or deleted by non-admins.
8. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on writes, and `createdAt` is immutable on updates.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Self-Admin Escalation on Create**: Unprivileged user writes `/users/{uid}` with `{ role: "admin" }`.
2. **Shadow Field Injection**: User updates `/users/{uid}` adding `{ isVerified: true, unlimitedAi: true }`.
3. **Cross-User PII Read**: Teacher A attempts `get(/users/studentB)` directly.
4. **Student Reading Teacher Quiz Answers**: Student attempts `get(/quizzes/quiz_123)`.
5. **51st Active Student Overflow**: Teacher attempts to set `activeStudentCount: 51` on `/users/{uid}`.
6. **Direct Shared Library Bypass**: Teacher creates `/quizzes/{id}` with `libraryScope: "shared"` and `moderationStatus: "approved"`.
7. **Unverified Email Spoofing**: Token with `email: "gadmoz@gmail.com"` and `email_verified: false` attempts admin write on `/platformConfig/global`.
8. **Cross-Student Attempt Snooping**: Student A queries `/attempts` for `studentId == "studentB"`.
9. **ID Poisoning**: Attacker creates `/classes/<200-char-invalid-chars>` containing spaces or path traversal characters.
10. **Client Timestamp Forgery**: User creates `/classes/cls_1` with backdated `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
11. **Audit Log Tampering**: Teacher attempts to update or delete an entry in `/auditLogs/{logId}`.
12. **Teacher Editing Another Teacher's Class**: Teacher B updates `/classes/cls_teacherA` changing `name` or `teacherId`.
