import { buildAuthHeaders, getSessionToken } from './authSession.ts';
import type {
  AiQuotaRecord,
  Assignment,
  AttemptRecord,
  AuditLogEntry,
  BadgeRecord,
  ClassMembership,
  CurriculumNode,
  LiveSessionSummary,
  PlatformConfig,
  PromoMediaItem,
  Quiz,
  TeacherClass,
  UserProfile,
  UserRole,
} from '../types/eduquizz.ts';

async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const requireAuth = options.requireAuth !== false;
  const headers = buildAuthHeaders(requireAuth);
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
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
  return buildAuthHeaders(true);
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${now.getUTCFullYear()}-${m}`;
}

// --- User Profile & Role Management ---

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!getSessionToken()) return null;
  try {
    const data = await apiRequest<{ user: UserProfile }>(`/api/data/users/${encodeURIComponent(uid)}`);
    return data.user;
  } catch {
    return null;
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'displayName' | 'publicAlias' | 'school' | 'county' | 'gradeFocus' | 'avatarColor' | 'soundEnabled' | 'reducedMotion' | 'theme' | 'showOnLeaderboards'
    >
  >
): Promise<void> {
  await apiRequest(`/api/data/users/${encodeURIComponent(uid)}/preferences`, {
    method: 'PATCH',
    body: updates,
  });
}

export async function listAllUsersForAdmin(): Promise<UserProfile[]> {
  const data = await apiRequest<{ users: UserProfile[] }>('/api/data/admin/users');
  return data.users;
}

export async function adminUpdateUserRoleOrStatus(
  _actor: UserProfile,
  targetUid: string,
  _targetEmail: string,
  updates: { role?: UserRole; status?: 'active' | 'suspended' }
): Promise<void> {
  await apiRequest(`/api/data/admin/users/${encodeURIComponent(targetUid)}`, {
    method: 'PATCH',
    body: updates,
  });
}

// --- Audit Logs ---

export async function writeAuditLog(
  _actor: UserProfile,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): Promise<void> {
  try {
    await apiRequest('/api/data/admin/audit-logs', {
      method: 'POST',
      body: { action, targetType, targetId, summary },
    });
  } catch (error) {
    console.warn('[AuditLog] Failed to record audit entry:', error);
  }
}

export async function listAuditLogs(): Promise<AuditLogEntry[]> {
  const data = await apiRequest<{ logs: AuditLogEntry[] }>('/api/data/admin/audit-logs');
  return data.logs;
}

// --- Teacher Classes & 50-Student Cap Enforcement ---

export async function listTeacherClasses(_teacherId: string, _isAdmin = false): Promise<TeacherClass[]> {
  const data = await apiRequest<{ classes: TeacherClass[] }>('/api/data/classes');
  return data.classes;
}

export async function createTeacherClass(
  _teacher: UserProfile,
  input: { name: string; grade: string; learningArea: string }
): Promise<TeacherClass> {
  const data = await apiRequest<{ classItem: TeacherClass }>('/api/data/classes', {
    method: 'POST',
    body: input,
  });
  return data.classItem;
}

export async function updateClassSettings(
  classId: string,
  updates: Partial<Pick<TeacherClass, 'name' | 'grade' | 'learningArea' | 'competitionsEnabled' | 'showRankings' | 'archived'>>
): Promise<void> {
  await apiRequest(`/api/data/classes/${encodeURIComponent(classId)}`, {
    method: 'PATCH',
    body: updates,
  });
}

export async function listClassMemberships(_uid: string, _role: UserRole): Promise<ClassMembership[]> {
  const data = await apiRequest<{ memberships: ClassMembership[] }>('/api/data/memberships');
  return data.memberships;
}

export async function addLearnerToClass(
  _teacher: UserProfile,
  cls: TeacherClass,
  learnerName: string,
  learnerUid?: string
): Promise<ClassMembership> {
  const data = await apiRequest<{ membership: ClassMembership }>('/api/data/memberships', {
    method: 'POST',
    body: {
      classId: cls.id,
      learnerName,
      learnerUid,
    },
  });
  return data.membership;
}

export async function toggleLearnerMembershipStatus(
  _teacher: UserProfile,
  _cls: TeacherClass,
  membership: ClassMembership,
  nextStatus: 'active' | 'inactive'
): Promise<void> {
  if (membership.status === nextStatus) return;
  await apiRequest(`/api/data/memberships/${encodeURIComponent(membership.id)}`, {
    method: 'PATCH',
    body: { status: nextStatus },
  });
}

export async function studentJoinClassByInvite(_student: UserProfile, inviteCode: string): Promise<ClassMembership> {
  const data = await apiRequest<{ membership: ClassMembership }>('/api/data/memberships/join-invite', {
    method: 'POST',
    body: { inviteCode },
  });
  return data.membership;
}

// --- CBC Curriculum Nodes ---

export async function listCurriculumNodes(): Promise<CurriculumNode[]> {
  const data = await apiRequest<{ nodes: CurriculumNode[] }>('/api/data/curriculum', {
    requireAuth: false,
  });
  return data.nodes;
}

export async function saveCurriculumNode(
  _actor: UserProfile,
  node: Omit<CurriculumNode, 'id' | 'updatedBy'> & { id?: string }
): Promise<CurriculumNode> {
  const data = await apiRequest<{ node: CurriculumNode }>('/api/data/admin/curriculum', {
    method: 'POST',
    body: node,
  });
  return data.node;
}

// --- Quizzes, Versioning & Moderation ---

export async function listPrivateQuizzes(_ownerId: string): Promise<Quiz[]> {
  const data = await apiRequest<{ quizzes: Quiz[] }>('/api/data/quizzes/private');
  return data.quizzes;
}

export async function listApprovedSharedQuizzes(): Promise<Quiz[]> {
  const data = await apiRequest<{ quizzes: Quiz[] }>('/api/data/quizzes/shared');
  return data.quizzes;
}

export async function listPendingReviewQuizzes(): Promise<Quiz[]> {
  const data = await apiRequest<{ quizzes: Quiz[] }>('/api/data/quizzes/pending');
  return data.quizzes;
}

export async function saveQuizWithVersion(
  _owner: UserProfile,
  quizInput: Omit<Quiz, 'id' | 'ownerId' | 'ownerName' | 'version' | 'questionCount'> & { id?: string; version?: number }
): Promise<Quiz> {
  const data = await apiRequest<{ quiz: Quiz }>('/api/data/quizzes', {
    method: 'POST',
    body: quizInput,
  });
  return data.quiz;
}

export async function duplicateQuizToPrivate(owner: UserProfile, sourceQuiz: Quiz): Promise<Quiz> {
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
  _reviewer: UserProfile,
  quizId: string,
  decision: 'approved' | 'rejected' | 'changes_requested',
  reviewNotes: string
): Promise<void> {
  await apiRequest(`/api/data/quizzes/${encodeURIComponent(quizId)}/moderate`, {
    method: 'PATCH',
    body: { decision, reviewNotes },
  });
}

export async function deleteQuiz(quizId: string): Promise<void> {
  await apiRequest(`/api/data/quizzes/${encodeURIComponent(quizId)}`, {
    method: 'DELETE',
  });
}

// --- Assignments & Server-Sealed Grading ---

export async function createAssignmentWithSealedKey(
  _teacher: UserProfile,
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
  const data = await apiRequest<{ assignment: Assignment }>('/api/data/assignments', {
    method: 'POST',
    body: { cls, quiz, config },
  });
  return data.assignment;
}

export async function listAssignments(_user: UserProfile): Promise<Assignment[]> {
  const data = await apiRequest<{ assignments: Assignment[] }>('/api/data/assignments');
  return data.assignments;
}

export async function submitAndGradeAssignment(
  _student: UserProfile,
  assignment: Assignment,
  responsesByQuestionId: Record<string, string[]>,
  previousPercentage?: number
): Promise<AttemptRecord> {
  const data = await apiRequest<{ attempt: AttemptRecord }>('/api/data/attempts', {
    method: 'POST',
    body: {
      assignment,
      responsesByQuestionId,
      previousPercentage,
    },
  });
  return data.attempt;
}

export async function listAttempts(_user: UserProfile): Promise<AttemptRecord[]> {
  const data = await apiRequest<{ attempts: AttemptRecord[] }>('/api/data/attempts');
  return data.attempts;
}

export async function teacherReviewAttempt(
  attempt: AttemptRecord,
  updatedScore: number,
  teacherFeedback: string
): Promise<void> {
  await apiRequest(`/api/data/attempts/${encodeURIComponent(attempt.id)}/review`, {
    method: 'PATCH',
    body: { updatedScore, teacherFeedback },
  });
}

// --- Badges, Live Session Records, AI Quotas, Promo Media, Platform Config ---

export async function listStudentBadges(studentId: string): Promise<BadgeRecord[]> {
  const data = await apiRequest<{ badges: BadgeRecord[] }>(`/api/data/badges/${encodeURIComponent(studentId)}`);
  return data.badges;
}

export async function saveLiveSessionRecord(record: LiveSessionSummary): Promise<void> {
  await apiRequest('/api/data/live-records', {
    method: 'POST',
    body: record,
  });
}

export async function listLiveSessionRecords(_user: UserProfile): Promise<LiveSessionSummary[]> {
  const data = await apiRequest<{ records: LiveSessionSummary[] }>('/api/data/live-records');
  return data.records;
}

export async function getOrInitMonthlyAiQuota(_userId: string, _defaultLimit = 20): Promise<AiQuotaRecord> {
  const data = await apiRequest<{ quota: AiQuotaRecord }>('/api/data/ai-quota');
  return data.quota;
}

export async function recordAiQuotaConsumption(_quota: AiQuotaRecord): Promise<AiQuotaRecord> {
  const data = await apiRequest<{ quota: AiQuotaRecord }>('/api/data/ai-quota/consume', {
    method: 'POST',
  });
  return data.quota;
}

export async function listPromoMedia(includeInactive = false): Promise<PromoMediaItem[]> {
  const query = includeInactive ? '?includeInactive=true' : '';
  const data = await apiRequest<{ items: PromoMediaItem[] }>(`/api/data/promo${query}`, {
    requireAuth: includeInactive,
  });
  return data.items;
}

export async function savePromoMediaItem(
  _actor: UserProfile,
  item: Omit<PromoMediaItem, 'id'> & { id?: string }
): Promise<PromoMediaItem> {
  const data = await apiRequest<{ item: PromoMediaItem }>('/api/data/admin/promo', {
    method: 'POST',
    body: item,
  });
  return data.item;
}

export async function deletePromoMediaItem(_actor: UserProfile, id: string): Promise<void> {
  await apiRequest(`/api/data/admin/promo/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function getPlatformConfig(): Promise<PlatformConfig> {
  try {
    const data = await apiRequest<{ config: PlatformConfig }>('/api/data/config', {
      requireAuth: false,
    });
    return data.config;
  } catch {
    return {
      defaultMonthlyAiLimit: 20,
      maxStudentsPerTeacher: 200,
      maxLiveParticipants: 200,
      maintenanceMode: false,
    };
  }
}

export async function savePlatformConfig(_actor: UserProfile, config: PlatformConfig): Promise<void> {
  await apiRequest('/api/data/admin/config', {
    method: 'PUT',
    body: config,
  });
}
