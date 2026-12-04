# EduQuizz — Database Schema (`DATABASE_SCHEMA.md`)

All persistent records are stored in Cloud Firestore (schema mirrored in `firebase-blueprint.json` and enforced by `firestore.rules`).

## Collections Overview

1. **`/users/{userId}`**: User profiles (`uid`, `displayName`, `publicAlias`, `email`, `role`, `status`, `school`, `county`, `gradeFocus`, `activeStudentCount` [0..50], `xp`, `level`, `streakDays`, `soundEnabled`, `reducedMotion`, `theme`, `showOnLeaderboards`, timestamps). PII isolated to owner and admin.
2. **`/admins/{userId}` & `/reviewers/{userId}`**: Trusted role authorization registries (never client-claimed).
3. **`/classes/{classId}`**: Teacher CBC classrooms (`teacherId`, `name`, `grade`, `learningArea`, `inviteCode`, `activeCount` [0..50], `competitionsEnabled`, `showRankings`, `archived`).
4. **`/classInvites/{inviteCode}`**: Exact-code invite lookup documents so students join classes without listing private teacher rosters.
5. **`/classMemberships/{membershipId}`**: Learner enrolment records (`classId`, `teacherId`, `studentId`, `studentName`, `grade`, `learningArea`, `status`). Enforces `activeStudentCount <= 50` via atomic `getAfter()` rule verification.
6. **`/curriculumNodes/{nodeId}`**: Kenyan CBC hierarchy (`grade`, `gradeBand`, `learningArea`, `strand`, `subStrand`, `learningOutcome`, `verificationStatus` [`verified` | `sample_preview` | `draft`], `sourceNote`).
7. **`/quizzes/{quizId}`**: Private and moderated shared quizzes (`ownerId`, CBC alignment fields, `difficulty`, `language`, `libraryScope`, `moderationStatus`, `reviewNotes`, `version`, `aiGenerated`, `questions[]` supporting all 8 question types).
8. **`/quizVersions/{versionId}`**: Immutable historical quiz snapshots written on every quiz update so historical attempts remain intact.
9. **`/assignments/{assignmentId}`**: Scheduled homework, assessment, and revision tasks containing answer-stripped `studentQuestions[]` and AES-256-GCM server-sealed `encryptedAnswerKey`.
10. **`/attempts/{attemptId}`**: Server-graded student attempts (`assignmentId`, `studentId`, `teacherId`, `score`, `maxScore`, `percentage`, `xpAwarded`, `needsTeacherReview`, `teacherFeedback`, `responses[]`).
11. **`/liveSessionRecords/{sessionId}`**: Persisted final results, participant counts, accuracy, and podium rankings from live multiplayer sessions.
12. **`/aiQuotas/{quotaId}`**: Per-teacher monthly AI generation usage counters (`{uid}_{YYYY-MM}`, `usedCount`, `monthlyLimit`).
13. **`/badges/{badgeId}`**: Student achievement badges (`milestone`, `streak`, `mastery`, `improvement`, `participation`).
14. **`/promoMedia/{mediaId}`**: Admin-managed EduSmart Systems promotional videos, carousel slides, banners, and product cards with display order and campaign schedule dates.
15. **`/platformConfig/{configId}`**: Global administrator configuration (`defaultMonthlyAiLimit`, `maxStudentsPerTeacher`, `maxLiveParticipants`, `maintenanceMode`).
16. **`/auditLogs/{logId}`**: Append-only administrative and content moderation audit log.
