import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  AiQuotaRecord,
  Assignment,
  AttemptRecord,
  AuditLogEntry,
  BadgeRecord,
  ClassMembership,
  CurriculumNode,
  LiveSessionSummary,
  ModerationStatus,
  PlatformConfig,
  PromoMediaItem,
  Quiz,
  TeacherClass,
  UserProfile,
  UserRole,
} from '../types/eduquizz.ts';

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'EQ';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${now.getUTCFullYear()}-${m}`;
}

// --- User Profile & Role Management ---

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  school?: string;
  county?: string;
  gradeFocus?: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const lowerEmail = params.email.toLowerCase();
  const isBootstrapAdmin =
    lowerEmail === 'sadc@gadsasystems.co.ke' || lowerEmail === 'gadmoz@gmail.com';
  const safeRole: UserRole = isBootstrapAdmin
    ? 'admin'
    : params.role === 'teacher'
      ? 'teacher'
      : 'student';

  const aliasPrefix = params.displayName.split(' ')[0]?.slice(0, 14) || 'Learner';
  const publicAlias = `${aliasPrefix}_${params.uid.slice(0, 4).toUpperCase()}`;

  const payload = {
    uid: params.uid,
    displayName: params.displayName.trim().slice(0, 80),
    publicAlias,
    email: params.email,
    role: safeRole,
    status: 'active' as const,
    school: (params.school || '').trim().slice(0, 120),
    county: (params.county || 'Nairobi').trim().slice(0, 60),
    gradeFocus: (params.gradeFocus || 'Grade 7').trim().slice(0, 40),
    avatarColor: '#6D28D9',
    activeStudentCount: 0,
    xp: 0,
    level: 1,
    streakDays: 0,
    soundEnabled: true,
    reducedMotion: false,
    theme: 'light' as const,
    showOnLeaderboards: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid), payload);
    if (isBootstrapAdmin) {
      await setDoc(doc(db, 'admins', params.uid), {
        uid: params.uid,
        email: params.email,
        grantedBy: 'bootstrap',
        createdAt: serverTimestamp(),
      });
    }
    return { ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'publicAlias' | 'school' | 'county' | 'gradeFocus' | 'avatarColor' | 'soundEnabled' | 'reducedMotion' | 'theme' | 'showOnLeaderboards'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAllUsersForAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminUpdateUserRoleOrStatus(
  actor: UserProfile,
  targetUid: string,
  targetEmail: string,
  updates: { role?: UserRole; status?: 'active' | 'suspended' }
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });

    if (updates.role === 'admin') {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        email: targetEmail,
        grantedBy: actor.uid,
        createdAt: serverTimestamp(),
      });
    } else if (updates.role === 'reviewer') {
      await setDoc(doc(db, 'reviewers', targetUid), {
        uid: targetUid,
        email: targetEmail,
        grantedBy: actor.uid,
        createdAt: serverTimestamp(),
      });
    }

    await writeAuditLog(actor, 'USER_ACCOUNT_UPDATED', 'user', targetUid, `Updated ${targetEmail}: ${JSON.stringify(updates)}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Audit Logs ---

export async function writeAuditLog(
  actor: UserProfile,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): Promise<void> {
  const id = generateId('log');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorId: actor.uid,
      actorEmail: actor.email,
      action: action.slice(0, 80),
      targetType: targetType.slice(0, 60),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('[AuditLog] Failed to record audit entry:', error);
  }
}

export async function listAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AuditLogEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

// --- Teacher Classes & 50-Student Cap Enforcement ---

export async function listTeacherClasses(teacherId: string, isAdmin = false): Promise<TeacherClass[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'classes'))
      : query(collection(db, 'classes'), where('teacherId', '==', teacherId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TeacherClass);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'classes');
  }
}

export async function createTeacherClass(
  teacher: UserProfile,
  input: { name: string; grade: string; learningArea: string }
): Promise<TeacherClass> {
  const id = generateId('cls');
  const inviteCode = generateInviteCode();

  const classDoc: TeacherClass = {
    id,
    teacherId: teacher.uid,
    teacherName: teacher.displayName,
    name: input.name.trim().slice(0, 100),
    grade: input.grade,
    learningArea: input.learningArea,
    inviteCode,
    activeCount: 0,
    competitionsEnabled: true,
    showRankings: true,
    archived: false,
  };

  try {
    await setDoc(doc(db, 'classes', id), {
      ...classDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'classInvites', inviteCode), {
      code: inviteCode,
      classId: id,
      teacherId: teacher.uid,
      className: classDoc.name,
      grade: classDoc.grade,
      learningArea: classDoc.learningArea,
      active: true,
      createdAt: serverTimestamp(),
    });
    return classDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classes/${id}`);
  }
}

export async function updateClassSettings(
  classId: string,
  updates: Partial<Pick<TeacherClass, 'name' | 'grade' | 'learningArea' | 'competitionsEnabled' | 'showRankings' | 'archived'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'classes', classId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `classes/${classId}`);
  }
}

export async function listClassMemberships(uid: string, role: UserRole): Promise<ClassMembership[]> {
  try {
    const q =
      role === 'admin'
        ? query(collection(db, 'classMemberships'))
        : role === 'student'
          ? query(collection(db, 'classMemberships'), where('studentId', '==', uid))
          : query(collection(db, 'classMemberships'), where('teacherId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClassMembership);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'classMemberships');
  }
}

export async function addLearnerToClass(
  teacher: UserProfile,
  cls: TeacherClass,
  learnerName: string,
  learnerUid?: string
): Promise<ClassMembership> {
  // 1. Server-side 50 active learners validation
  const headers = await getAuthHeaders();
  const capRes = await fetch('/api/classes/validate-cap', {
    method: 'POST',
    headers,
    body: JSON.stringify({ currentActiveCount: teacher.activeStudentCount, addingCount: 1 }),
  });
  const capData = await capRes.json();
  if (!capRes.ok || !capData.allowed) {
    throw new Error(capData.error || 'Maximum of 50 active students per teacher reached.');
  }

  // 2. Atomic Firestore batch write (verified by rules getAfter activeStudentCount <= 50)
  const id = generateId('mem');
  const studentId = learnerUid || generateId('stu');
  const membership: ClassMembership = {
    id,
    classId: cls.id,
    teacherId: teacher.uid,
    studentId,
    studentName: learnerName.trim().slice(0, 80),
    grade: cls.grade,
    learningArea: cls.learningArea,
    status: 'active',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'classMemberships', id), {
      ...membership,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', teacher.uid), {
      activeStudentCount: teacher.activeStudentCount + 1,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'classes', cls.id), {
      activeCount: cls.activeCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return membership;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classMemberships/${id}`);
  }
}

export async function toggleLearnerMembershipStatus(
  teacher: UserProfile,
  cls: TeacherClass,
  membership: ClassMembership,
  nextStatus: 'active' | 'inactive'
): Promise<void> {
  if (membership.status === nextStatus) return;

  if (nextStatus === 'active') {
    const headers = await getAuthHeaders();
    const capRes = await fetch('/api/classes/validate-cap', {
      method: 'POST',
      headers,
      body: JSON.stringify({ currentActiveCount: teacher.activeStudentCount, addingCount: 1 }),
    });
    const capData = await capRes.json();
    if (!capRes.ok || !capData.allowed) {
      throw new Error(capData.error || 'Maximum of 50 active students per teacher reached.');
    }
  }

  const delta = nextStatus === 'active' ? 1 : -1;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'classMemberships', membership.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', teacher.uid), {
      activeStudentCount: Math.max(0, teacher.activeStudentCount + delta),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'classes', cls.id), {
      activeCount: Math.max(0, cls.activeCount + delta),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `classMemberships/${membership.id}`);
  }
}

export async function studentJoinClassByInvite(student: UserProfile, inviteCode: string): Promise<ClassMembership> {
  const cleanCode = inviteCode.trim().toUpperCase();
  if (!cleanCode) throw new Error('Enter a valid class invite code.');

  const inviteSnap = await getDoc(doc(db, 'classInvites', cleanCode));
  if (!inviteSnap.exists()) {
    throw new Error('Class invite code not found.');
  }
  const invite = inviteSnap.data() as {
    code: string;
    classId: string;
    teacherId: string;
    className: string;
    grade: string;
    learningArea: string;
    active: boolean;
  };
  if (!invite.active) {
    throw new Error('This class invite code is no longer active.');
  }

  const id = `mem_${invite.classId}_${student.uid}`.slice(0, 120);
  const membership: ClassMembership = {
    id,
    classId: invite.classId,
    teacherId: invite.teacherId,
    studentId: student.uid,
    studentName: student.displayName,
    grade: invite.grade,
    learningArea: invite.learningArea,
    status: 'active',
  };

  try {
    await setDoc(doc(db, 'classMemberships', id), {
      ...membership,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return membership;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classMemberships/${id}`);
  }
}

// --- CBC Curriculum Nodes ---

export async function listCurriculumNodes(): Promise<CurriculumNode[]> {
  try {
    const q = query(
      collection(db, 'curriculumNodes'),
      where('verificationStatus', 'in', ['verified', 'sample_preview', 'draft'])
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CurriculumNode);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'curriculumNodes');
  }
}

export async function saveCurriculumNode(actor: UserProfile, node: Omit<CurriculumNode, 'id' | 'updatedBy'> & { id?: string }): Promise<CurriculumNode> {
  const id = node.id || generateId('cbc');
  const record: CurriculumNode = {
    ...node,
    id,
    updatedBy: actor.uid,
  };
  try {
    await setDoc(doc(db, 'curriculumNodes', id), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'CURRICULUM_SAVED', 'curriculumNode', id, `${record.grade} ${record.learningArea} — ${record.strand}`);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `curriculumNodes/${id}`);
  }
}

// --- Quizzes, Versioning & Moderation ---

export async function listPrivateQuizzes(ownerId: string): Promise<Quiz[]> {
  try {
    const q = query(collection(db, 'quizzes'), where('ownerId', '==', ownerId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Quiz);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizzes');
  }
}

export async function listApprovedSharedQuizzes(): Promise<Quiz[]> {
  try {
    const q = query(
      collection(db, 'quizzes'),
      where('libraryScope', '==', 'shared'),
      where('moderationStatus', '==', 'approved')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Quiz);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizzes');
  }
}

export async function listPendingReviewQuizzes(): Promise<Quiz[]> {
  try {
    const q = query(collection(db, 'quizzes'), where('moderationStatus', '==', 'pending_review'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Quiz);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizzes');
  }
}

export async function saveQuizWithVersion(
  owner: UserProfile,
  quizInput: Omit<Quiz, 'id' | 'ownerId' | 'ownerName' | 'version' | 'questionCount'> & { id?: string; version?: number }
): Promise<Quiz> {
  const isUpdate = Boolean(quizInput.id);
  const id = quizInput.id || generateId('quiz');
  const nextVersion = isUpdate ? (quizInput.version || 1) + 1 : 1;

  // Enforce moderation rule: non-admins cannot directly set shared + approved
  let safeStatus: ModerationStatus = quizInput.moderationStatus;
  if (quizInput.libraryScope === 'shared' && safeStatus === 'approved' && owner.role !== 'admin') {
    safeStatus = 'pending_review';
  }

  const record: Quiz = {
    id,
    ownerId: owner.uid,
    ownerName: owner.displayName,
    title: quizInput.title.trim().slice(0, 140),
    description: (quizInput.description || '').trim().slice(0, 600),
    grade: quizInput.grade,
    gradeBand: quizInput.gradeBand,
    learningArea: quizInput.learningArea,
    strand: (quizInput.strand || '').slice(0, 120),
    subStrand: (quizInput.subStrand || '').slice(0, 120),
    learningOutcome: (quizInput.learningOutcome || '').slice(0, 400),
    difficulty: quizInput.difficulty,
    language: quizInput.language,
    libraryScope: quizInput.libraryScope,
    moderationStatus: safeStatus,
    version: nextVersion,
    aiGenerated: Boolean(quizInput.aiGenerated),
    questionCount: quizInput.questions.length,
    questions: quizInput.questions.slice(0, 50),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'quizzes', id), {
        title: record.title,
        description: record.description,
        grade: record.grade,
        gradeBand: record.gradeBand,
        learningArea: record.learningArea,
        strand: record.strand,
        subStrand: record.subStrand,
        learningOutcome: record.learningOutcome,
        difficulty: record.difficulty,
        language: record.language,
        libraryScope: record.libraryScope,
        moderationStatus: record.moderationStatus,
        version: record.version,
        questionCount: record.questionCount,
        questions: record.questions,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'quizzes', id), {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Preserve immutable quiz version snapshot so historical attempts are never broken
    const versionId = `${id}_v${nextVersion}`;
    await setDoc(doc(db, 'quizVersions', versionId), {
      id: versionId,
      quizId: id,
      ownerId: owner.uid,
      version: nextVersion,
      title: record.title,
      questions: record.questions,
      createdAt: serverTimestamp(),
    });

    return record;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `quizzes/${id}`);
  }
}

export async function duplicateQuizToPrivate(owner: UserProfile, sourceQuiz: Quiz): Promise<Quiz> {
  // Duplicating consumes ZERO AI credits
  return saveQuizWithVersion(owner, {
    title: `${sourceQuiz.title} (Copy)`.slice(0, 140),
    description: sourceQuiz.description || '',
    grade: sourceQuiz.grade,
    gradeBand: sourceQuiz.gradeBand,
    learningArea: sourceQuiz.learningArea,
    strand: sourceQuiz.strand || '',
    subStrand: sourceQuiz.subStrand || '',
    learningOutcome: sourceQuiz.learningOutcome || '',
    difficulty: sourceQuiz.difficulty,
    language: sourceQuiz.language,
    libraryScope: 'private',
    moderationStatus: 'draft',
    aiGenerated: false,
    questions: sourceQuiz.questions,
  });
}

export async function moderateSharedQuiz(
  reviewer: UserProfile,
  quizId: string,
  decision: 'approved' | 'rejected' | 'changes_requested',
  reviewNotes: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'quizzes', quizId), {
      moderationStatus: decision,
      reviewNotes: reviewNotes.trim().slice(0, 500),
      reviewedBy: reviewer.uid,
      libraryScope: decision === 'rejected' ? 'private' : 'shared',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      reviewer,
      `QUIZ_MODERATION_${decision.toUpperCase()}`,
      'quiz',
      quizId,
      `Decision: ${decision}. Notes: ${reviewNotes.slice(0, 180)}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `quizzes/${quizId}`);
  }
}

export async function deleteQuiz(quizId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'quizzes', quizId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `quizzes/${quizId}`);
  }
}

// --- Assignments & Server-Sealed Grading ---

export async function createAssignmentWithSealedKey(
  teacher: UserProfile,
  cls: TeacherClass,
  quiz: Quiz,
  config: {
    title: string;
    instructions: string;
    mode: 'homework' | 'assessment' | 'revision';
    openDate: string;
    dueDate: string;
    timeLimitMinutes: number;
    maxAttempts: number;
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
    allowReview: boolean;
    assignedStudentIds?: string[];
  }
): Promise<Assignment> {
  // 1. Seal answer key via AES-256-GCM on Express server
  const headers = await getAuthHeaders();
  const res = await fetch('/api/assignments/seal-key', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      quizId: quiz.id,
      quizVersion: quiz.version,
      questions: quiz.questions,
      randomizeQuestions: config.randomizeQuestions,
      randomizeAnswers: config.randomizeAnswers,
      allowReview: config.allowReview,
    }),
  });
  const sealed = await res.json();
  if (!res.ok) {
    throw new Error(sealed.error || 'Unable to seal assignment answer key.');
  }

  const id = generateId('asgn');
  const nowIso = new Date().toISOString().slice(0, 10);
  const status: 'scheduled' | 'active' = config.openDate && config.openDate > nowIso ? 'scheduled' : 'active';

  const assignment: Assignment = {
    id,
    teacherId: teacher.uid,
    teacherName: teacher.displayName,
    classId: cls.id,
    className: cls.name,
    assignedStudentIds: config.assignedStudentIds || [],
    quizId: quiz.id,
    quizVersion: quiz.version,
    title: config.title.trim().slice(0, 140),
    instructions: config.instructions.trim().slice(0, 800),
    mode: config.mode,
    grade: quiz.grade,
    learningArea: quiz.learningArea,
    openDate: config.openDate,
    dueDate: config.dueDate,
    timeLimitMinutes: config.timeLimitMinutes,
    maxAttempts: config.maxAttempts,
    randomizeQuestions: config.randomizeQuestions,
    randomizeAnswers: config.randomizeAnswers,
    allowReview: config.allowReview,
    studentQuestions: sealed.studentQuestions,
    encryptedAnswerKey: sealed.encryptedAnswerKey,
    status,
  };

  try {
    await setDoc(doc(db, 'assignments', id), {
      ...assignment,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return assignment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assignments/${id}`);
  }
}

export async function listAssignments(user: UserProfile): Promise<Assignment[]> {
  try {
    const q =
      user.role === 'teacher'
        ? query(collection(db, 'assignments'), where('teacherId', '==', user.uid))
        : user.role === 'admin'
          ? query(collection(db, 'assignments'))
          : query(collection(db, 'assignments'), where('status', 'in', ['active', 'closed']));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Assignment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'assignments');
  }
}

export async function submitAndGradeAssignment(
  student: UserProfile,
  assignment: Assignment,
  responsesByQuestionId: Record<string, string[]>,
  previousPercentage?: number
): Promise<AttemptRecord> {
  // 1. Authoritative server grading & XP calculation
  const headers = await getAuthHeaders();
  const res = await fetch('/api/assignments/grade', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      encryptedAnswerKey: assignment.encryptedAnswerKey,
      responses: responsesByQuestionId,
      allowReviewOverride: assignment.allowReview,
      previousPercentage,
      streakDays: student.streakDays,
    }),
  });
  const graded = await res.json();
  if (!res.ok) {
    throw new Error(graded.error || 'Unable to grade assignment.');
  }

  const attemptId = generateId('att');
  const attempt: AttemptRecord = {
    id: attemptId,
    assignmentId: assignment.id,
    teacherId: assignment.teacherId,
    studentId: student.uid,
    studentName: student.displayName,
    classId: assignment.classId,
    quizId: assignment.quizId,
    quizVersion: assignment.quizVersion,
    learningArea: assignment.learningArea,
    grade: assignment.grade,
    mode: assignment.mode,
    score: graded.score,
    maxScore: graded.maxScore,
    percentage: graded.percentage,
    correctCount: graded.correctCount,
    totalQuestions: graded.totalQuestions,
    xpAwarded: graded.xpAwarded,
    needsTeacherReview: Boolean(graded.needsTeacherReview),
    responses: graded.responses,
  };

  try {
    await setDoc(doc(db, 'attempts', attemptId), {
      ...attempt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Update student XP, Level, and Streak
    const nextXp = student.xp + graded.xpAwarded;
    const nextLevel = Math.max(1, Math.floor(nextXp / 500) + 1);
    const nextStreak = Math.max(1, student.streakDays + 1);
    await updateDoc(doc(db, 'users', student.uid), {
      xp: nextXp,
      level: nextLevel,
      streakDays: nextStreak,
      updatedAt: serverTimestamp(),
    });

    // Award unlocked badges
    if (Array.isArray(graded.unlockedBadges)) {
      for (const b of graded.unlockedBadges) {
        const badgeId = generateId('bdg');
        await setDoc(doc(db, 'badges', badgeId), {
          id: badgeId,
          studentId: student.uid,
          title: b.title,
          description: b.description,
          category: b.category,
          createdAt: serverTimestamp(),
        });
      }
    }

    return attempt;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attempts/${attemptId}`);
  }
}

export async function listAttempts(user: UserProfile): Promise<AttemptRecord[]> {
  try {
    const q =
      user.role === 'student'
        ? query(collection(db, 'attempts'), where('studentId', '==', user.uid))
        : user.role === 'teacher'
          ? query(collection(db, 'attempts'), where('teacherId', '==', user.uid))
          : query(collection(db, 'attempts'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AttemptRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attempts');
  }
}

export async function teacherReviewAttempt(
  attempt: AttemptRecord,
  updatedScore: number,
  teacherFeedback: string
): Promise<void> {
  const safeScore = Math.max(0, Math.min(attempt.maxScore, updatedScore));
  const percentage = attempt.maxScore > 0 ? Math.round((safeScore / attempt.maxScore) * 100) : 0;
  try {
    await updateDoc(doc(db, 'attempts', attempt.id), {
      score: safeScore,
      percentage,
      needsTeacherReview: false,
      teacherFeedback: teacherFeedback.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `attempts/${attempt.id}`);
  }
}

// --- Badges, Live Session Records, AI Quotas, Promo Media, Platform Config ---

export async function listStudentBadges(studentId: string): Promise<BadgeRecord[]> {
  try {
    const q = query(collection(db, 'badges'), where('studentId', '==', studentId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BadgeRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'badges');
  }
}

export async function saveLiveSessionRecord(record: LiveSessionSummary): Promise<void> {
  try {
    await setDoc(doc(db, 'liveSessionRecords', record.id), {
      ...record,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `liveSessionRecords/${record.id}`);
  }
}

export async function listLiveSessionRecords(user: UserProfile): Promise<LiveSessionSummary[]> {
  try {
    const q =
      user.role === 'admin'
        ? query(collection(db, 'liveSessionRecords'))
        : query(collection(db, 'liveSessionRecords'), where('hostId', '==', user.uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LiveSessionSummary);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'liveSessionRecords');
  }
}

export async function getOrInitMonthlyAiQuota(userId: string, defaultLimit = 20): Promise<AiQuotaRecord> {
  const monthKey = getCurrentMonthKey();
  const id = `${userId}_${monthKey}`;
  try {
    const snap = await getDoc(doc(db, 'aiQuotas', id));
    if (snap.exists()) {
      return snap.data() as AiQuotaRecord;
    }
    const fresh: AiQuotaRecord = {
      id,
      userId,
      monthKey,
      usedCount: 0,
      monthlyLimit: defaultLimit,
    };
    await setDoc(doc(db, 'aiQuotas', id), {
      ...fresh,
      updatedAt: serverTimestamp(),
    });
    return fresh;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `aiQuotas/${id}`);
  }
}

export async function recordAiQuotaConsumption(quota: AiQuotaRecord): Promise<AiQuotaRecord> {
  try {
    await updateDoc(doc(db, 'aiQuotas', quota.id), {
      usedCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    return { ...quota, usedCount: quota.usedCount + 1 };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `aiQuotas/${quota.id}`);
  }
}

export async function listPromoMedia(includeInactive = false): Promise<PromoMediaItem[]> {
  try {
    const q = includeInactive
      ? query(collection(db, 'promoMedia'))
      : query(collection(db, 'promoMedia'), where('active', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PromoMediaItem)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'promoMedia');
  }
}

export async function savePromoMediaItem(actor: UserProfile, item: Omit<PromoMediaItem, 'id'> & { id?: string }): Promise<PromoMediaItem> {
  const id = item.id || generateId('promo');
  const record: PromoMediaItem = { ...item, id };
  try {
    await setDoc(doc(db, 'promoMedia', id), {
      ...record,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'PROMO_MEDIA_SAVED', 'promoMedia', id, `Saved ${record.type}: ${record.title}`);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promoMedia/${id}`);
  }
}

export async function deletePromoMediaItem(actor: UserProfile, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'promoMedia', id));
    await writeAuditLog(actor, 'PROMO_MEDIA_DELETED', 'promoMedia', id, `Removed promo item ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promoMedia/${id}`);
  }
}

export async function getPlatformConfig(): Promise<PlatformConfig> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'global'));
    if (snap.exists()) {
      return snap.data() as PlatformConfig;
    }
    return {
      defaultMonthlyAiLimit: 20,
      maxStudentsPerTeacher: 50,
      maxLiveParticipants: 50,
      maintenanceMode: false,
    };
  } catch {
    return {
      defaultMonthlyAiLimit: 20,
      maxStudentsPerTeacher: 50,
      maxLiveParticipants: 50,
      maintenanceMode: false,
    };
  }
}

export async function savePlatformConfig(actor: UserProfile, config: PlatformConfig): Promise<void> {
  try {
    await setDoc(doc(db, 'platformConfig', 'global'), {
      defaultMonthlyAiLimit: Math.max(0, Math.min(500, config.defaultMonthlyAiLimit)),
      maxStudentsPerTeacher: Math.max(1, Math.min(50, config.maxStudentsPerTeacher)),
      maxLiveParticipants: Math.max(1, Math.min(50, config.maxLiveParticipants)),
      maintenanceMode: Boolean(config.maintenanceMode),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'PLATFORM_CONFIG_UPDATED',
      'platformConfig',
      'global',
      `AI limit=${config.defaultMonthlyAiLimit}, maxStudents=${config.maxStudentsPerTeacher}, maxLive=${config.maxLiveParticipants}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformConfig/global');
  }
}
