/**
 * EduQuizz Firestore Rules Security Test Suite (Phase 0 TDD Specification)
 * Verifies the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation on Create',
    collectionPath: '/users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Only gadmoz@gmail.com (verified) can create an admin profile; other users are restricted to teacher or student.',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Profile Update',
    collectionPath: '/users/teacher_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'affectedKeys().hasOnly() + isValidUserProfile() rejects any undeclared shadow fields.',
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    collectionPath: '/users/student_b',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'User documents contain PII and are restricted strictly to isOwner(userId) || isAdmin().',
  },
  {
    id: 4,
    name: 'Direct Student Read of Private Quiz Answers',
    collectionPath: '/quizzes/quiz_private_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Private quizzes are restricted to ownerId, reviewers, and admins.',
  },
  {
    id: 5,
    name: '51st Active Student Cap Overflow',
    collectionPath: '/users/teacher_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidUserProfile enforces activeStudentCount <= 50 and classMemberships verifies getAfter <= 50.',
  },
  {
    id: 6,
    name: 'Shared Library Moderation Bypass',
    collectionPath: '/quizzes/quiz_shared_unapproved',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Teachers cannot create shared quizzes with moderationStatus approved; must enter pending_review.',
  },
  {
    id: 7,
    name: 'Unverified Email Admin Spoofing',
    collectionPath: '/platformConfig/global',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'isBootstrapAdmin requires request.auth.token.email_verified == true.',
  },
  {
    id: 8,
    name: 'Cross-Student Attempt Snooping',
    collectionPath: '/attempts/attempt_student_b',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Attempts are restricted strictly to studentId == uid, teacherId == uid, or admin.',
  },
  {
    id: 9,
    name: 'Path ID Poisoning Attack',
    collectionPath: '/classes/invalid id with spaces and $$$',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId enforces ^[a-zA-Z0-9_\\-]+$ and max length 128.',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery',
    collectionPath: '/classes/cls_forged',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt and updatedAt must strictly equal request.time.',
  },
  {
    id: 11,
    name: 'Audit Log Deletion or Tampering',
    collectionPath: '/auditLogs/log_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    rationale: 'Audit logs are strictly append-only (update and delete are permanently false).',
  },
  {
    id: 12,
    name: 'Cross-Teacher Class Modification',
    collectionPath: '/classes/cls_teacher_a',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Class mutations require existing().teacherId == request.auth.uid || isAdmin().',
  },
];
