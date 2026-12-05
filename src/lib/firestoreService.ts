import { buildAuthHeaders, getSessionToken } from './authSession.ts';
import type {
  AiQuotaRecord,
  AnonymousQaPublicState,
  AnonymousQaSession,
  AnonymousQuestionType,
  Assignment,
  AttemptRecord,
  AuditLogEntry,
  BadgeRecord,
  ClassMembership,
  CmsPost,
  ContactEnquiry,
  ContactEnquiryStatus,
  ContentCategory,
  CurriculumNode,
  LiveSessionSummary,
  MediaKind,
  MediaUploadItem,
  PlatformConfig,
  PromoMediaItem,
  Quiz,
  SharedAssignmentPublic,
  SiteSectionItem,
  SuperadminCapabilities,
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

export async function getSuperadminCapabilities(): Promise<SuperadminCapabilities> {
  return apiRequest<SuperadminCapabilities>('/api/data/admin/capabilities');
}

export async function adminCreateUser(input: {
  displayName: string;
  email: string;
  password: string;
  role: UserRole;
  status?: 'active' | 'suspended';
  school?: string;
  county?: string;
  gradeFocus?: string;
}): Promise<UserProfile> {
  const data = await apiRequest<{ user: UserProfile }>('/api/data/admin/users', {
    method: 'POST',
    body: input,
  });
  return data.user;
}

export async function adminEditUser(
  targetUid: string,
  updates: {
    displayName?: string;
    email?: string;
    role?: UserRole;
    status?: 'active' | 'suspended';
    school?: string;
    county?: string;
    gradeFocus?: string;
    password?: string;
  }
): Promise<UserProfile> {
  const data = await apiRequest<{ user: UserProfile }>(`/api/data/admin/users/${encodeURIComponent(targetUid)}`, {
    method: 'PUT',
    body: updates,
  });
  return data.user;
}

export async function adminDeleteUser(targetUid: string): Promise<void> {
  await apiRequest(`/api/data/admin/users/${encodeURIComponent(targetUid)}`, {
    method: 'DELETE',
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

export async function updateAssignmentShareSettings(
  assignmentId: string,
  options: { shareEnabled?: boolean; regeneratePin?: boolean }
): Promise<Assignment> {
  const data = await apiRequest<{ assignment: Assignment }>(
    `/api/data/assignments/${encodeURIComponent(assignmentId)}/share`,
    {
      method: 'PATCH',
      body: options,
    }
  );
  return data.assignment;
}

export async function lookupSharedAssignmentByPin(pin: string): Promise<SharedAssignmentPublic> {
  const cleanPin = pin.replace(/\D/g, '');
  const data = await apiRequest<{ assignment: SharedAssignmentPublic }>(
    `/api/data/assignments/join/${encodeURIComponent(cleanPin)}`,
    { requireAuth: false }
  );
  return data.assignment;
}

export async function submitSharedAssignmentByPin(
  pin: string,
  responsesByQuestionId: Record<string, string[]>,
  studentName?: string
): Promise<AttemptRecord> {
  const cleanPin = pin.replace(/\D/g, '');
  const hasToken = Boolean(getSessionToken());
  const data = await apiRequest<{ attempt: AttemptRecord }>(
    `/api/data/assignments/join/${encodeURIComponent(cleanPin)}/submit`,
    {
      method: 'POST',
      requireAuth: hasToken,
      body: {
        responsesByQuestionId,
        studentName,
      },
    }
  );
  return data.attempt;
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

// --- Superadmin CMS: Parts & Sections, Categories, Posts, Images/Videos/Uploads ---

export async function listSiteSections(includeHidden = false): Promise<SiteSectionItem[]> {
  const query = includeHidden ? '?includeHidden=true' : '';
  const data = await apiRequest<{ sections: SiteSectionItem[] }>(`/api/data/sections${query}`, {
    requireAuth: includeHidden,
  });
  return data.sections;
}

export async function saveSiteSection(
  item: Omit<SiteSectionItem, 'id'> & { id?: string }
): Promise<SiteSectionItem> {
  const data = await apiRequest<{ section: SiteSectionItem }>('/api/data/admin/sections', {
    method: 'POST',
    body: item,
  });
  return data.section;
}

export async function deleteSiteSection(id: string): Promise<void> {
  await apiRequest(`/api/data/admin/sections/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function listContentCategories(includeInactive = false): Promise<ContentCategory[]> {
  const query = includeInactive ? '?includeInactive=true' : '';
  const data = await apiRequest<{ categories: ContentCategory[] }>(`/api/data/categories${query}`, {
    requireAuth: includeInactive,
  });
  return data.categories;
}

export async function saveContentCategory(
  item: Omit<ContentCategory, 'id' | 'slug'> & { id?: string; slug?: string }
): Promise<ContentCategory> {
  const data = await apiRequest<{ category: ContentCategory }>('/api/data/admin/categories', {
    method: 'POST',
    body: item,
  });
  return data.category;
}

export async function deleteContentCategory(id: string): Promise<void> {
  await apiRequest(`/api/data/admin/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function listCmsPosts(includeDrafts = false): Promise<CmsPost[]> {
  const query = includeDrafts ? '?includeDrafts=true' : '';
  const data = await apiRequest<{ posts: CmsPost[] }>(`/api/data/posts${query}`, {
    requireAuth: includeDrafts,
  });
  return data.posts;
}

export async function saveCmsPost(
  item: Omit<CmsPost, 'id' | 'slug' | 'authorId' | 'authorName'> & { id?: string; slug?: string }
): Promise<CmsPost> {
  const data = await apiRequest<{ post: CmsPost }>('/api/data/admin/posts', {
    method: 'POST',
    body: item,
  });
  return data.post;
}

export async function deleteCmsPost(id: string): Promise<void> {
  await apiRequest(`/api/data/admin/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function listPublicMediaShowcase(): Promise<MediaUploadItem[]> {
  const data = await apiRequest<{ uploads: MediaUploadItem[] }>('/api/data/media-showcase', {
    requireAuth: false,
  });
  return data.uploads;
}

export async function listMediaUploads(): Promise<MediaUploadItem[]> {
  const data = await apiRequest<{ uploads: MediaUploadItem[] }>('/api/data/admin/uploads');
  return data.uploads;
}

export async function createMediaUpload(input: {
  title: string;
  mediaType?: MediaKind;
  categoryId?: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  storageUrl?: string;
  dataBase64?: string;
}): Promise<MediaUploadItem> {
  const data = await apiRequest<{ upload: MediaUploadItem }>('/api/data/admin/uploads', {
    method: 'POST',
    body: input,
  });
  return data.upload;
}

export async function updateMediaUpload(
  id: string,
  updates: { title?: string; mediaType?: MediaKind; categoryId?: string; storageUrl?: string }
): Promise<MediaUploadItem> {
  const data = await apiRequest<{ upload: MediaUploadItem }>(`/api/data/admin/uploads/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: updates,
  });
  return data.upload;
}

export async function deleteMediaUpload(id: string): Promise<void> {
  await apiRequest(`/api/data/admin/uploads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

// =====================================================================
// Anonymous Q&A Hosting & Zero-Name Participation API Helpers
// =====================================================================

export interface HostedAnonymousQaBundle {
  session: AnonymousQaSession;
  hostToken: string;
  joinUrl: string;
  qrDataUrl: string;
  state: AnonymousQaPublicState;
}

export async function createAnonymousQaSession(input: {
  questionPrompt: string;
  questionType: AnonymousQuestionType;
  options?: string[];
  grade?: string;
  learningArea?: string;
  allowMultipleResponses?: boolean;
  shareResponsesWithParticipants?: boolean;
}): Promise<HostedAnonymousQaBundle> {
  return apiRequest<HostedAnonymousQaBundle>('/api/anon/sessions', {
    method: 'POST',
    body: input,
  });
}

export async function listHostedAnonymousQaSessions(): Promise<
  Array<AnonymousQaSession & { responseCount: number; connectedCount: number }>
> {
  const data = await apiRequest<{
    sessions: Array<AnonymousQaSession & { responseCount: number; connectedCount: number }>;
  }>('/api/anon/sessions');
  return data.sessions;
}

export async function getHostedAnonymousQaSession(id: string): Promise<HostedAnonymousQaBundle> {
  return apiRequest<HostedAnonymousQaBundle>(`/api/anon/sessions/${encodeURIComponent(id)}`);
}

export async function updateHostedAnonymousQaSession(
  id: string,
  patch: {
    nextQuestion?: boolean;
    questionPrompt?: string;
    questionType?: AnonymousQuestionType;
    options?: string[];
    acceptingResponses?: boolean;
    allowMultipleResponses?: boolean;
    shareResponsesWithParticipants?: boolean;
    status?: 'active' | 'ended';
  }
): Promise<{ session: AnonymousQaSession; state: AnonymousQaPublicState }> {
  return apiRequest<{ session: AnonymousQaSession; state: AnonymousQaPublicState }>(
    `/api/anon/sessions/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: patch,
    }
  );
}

export async function deleteAnonymousQaResponse(sessionId: string, responseId: string): Promise<void> {
  await apiRequest(
    `/api/anon/sessions/${encodeURIComponent(sessionId)}/responses/${encodeURIComponent(responseId)}`,
    { method: 'DELETE' }
  );
}

export async function lookupAnonymousQaByCode(code: string): Promise<AnonymousQaPublicState> {
  const clean = code.replace(/\D/g, '').slice(0, 6);
  const data = await apiRequest<{ state: AnonymousQaPublicState }>(
    `/api/anon/join/${encodeURIComponent(clean)}`,
    { requireAuth: false }
  );
  return data.state;
}

export async function submitAnonymousQaResponse(
  code: string,
  content: string,
  clientNonce: string
): Promise<{ accepted: boolean; responseId: string; questionIndex: number; responseCount: number }> {
  const clean = code.replace(/\D/g, '').slice(0, 6);
  return apiRequest<{ accepted: boolean; responseId: string; questionIndex: number; responseCount: number }>(
    `/api/anon/join/${encodeURIComponent(clean)}/respond`,
    {
      method: 'POST',
      body: { content, clientNonce },
      requireAuth: false,
    }
  );
}

// =====================================================================
// Contact Gadsa Systems Enquiries & Superadmin Notifications
// =====================================================================

export async function submitContactEnquiry(input: {
  fullName: string;
  email: string;
  school?: string;
  message: string;
  source?: string;
}): Promise<{ id: string; createdAt: string }> {
  const data = await apiRequest<{ enquiry: { id: string; createdAt: string } }>(
    '/api/data/enquiries',
    {
      method: 'POST',
      body: input,
      requireAuth: false,
    }
  );
  return data.enquiry;
}

export async function listContactEnquiriesForAdmin(): Promise<{
  enquiries: ContactEnquiry[];
  unreadCount: number;
}> {
  return apiRequest<{ enquiries: ContactEnquiry[]; unreadCount: number }>(
    '/api/data/admin/enquiries'
  );
}

export async function getUnreadContactEnquiriesCount(): Promise<number> {
  const data = await apiRequest<{ unreadCount: number }>(
    '/api/data/admin/enquiries/unread-count'
  );
  return Number(data.unreadCount || 0);
}

export async function updateContactEnquiryForAdmin(
  id: string,
  patch: { status?: ContactEnquiryStatus; adminNotes?: string }
): Promise<{ enquiry: ContactEnquiry; unreadCount: number }> {
  return apiRequest<{ enquiry: ContactEnquiry; unreadCount: number }>(
    `/api/data/admin/enquiries/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: patch,
    }
  );
}

export async function markAllContactEnquiriesReadForAdmin(): Promise<{
  updatedCount: number;
  unreadCount: number;
}> {
  return apiRequest<{ updatedCount: number; unreadCount: number }>(
    '/api/data/admin/enquiries/mark-all-read',
    { method: 'POST' }
  );
}

export async function deleteContactEnquiryForAdmin(
  id: string
): Promise<{ ok: boolean; unreadCount: number }> {
  return apiRequest<{ ok: boolean; unreadCount: number }>(
    `/api/data/admin/enquiries/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}


