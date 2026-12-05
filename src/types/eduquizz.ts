export type UserRole = 'admin' | 'teacher' | 'student' | 'reviewer';
export type AccountStatus = 'active' | 'suspended';

export type QuestionType =
  | 'multiple_choice'
  | 'multiple_select'
  | 'true_false'
  | 'matching'
  | 'ordering'
  | 'short_answer'
  | 'image_based'
  | 'diagram_based';

export type GradeBand = 'Grades 1-3' | 'Grades 4-6' | 'Grades 7-9' | 'Grades 10-12';
export type DifficultyLevel = 'Foundational' | 'Developing' | 'Proficient' | 'Advanced';
export type QuizLanguage = 'English' | 'Kiswahili';
export type LibraryScope = 'private' | 'shared';
export type ModerationStatus =
  | 'draft'
  | 'published'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'changes_requested';

export type AssignmentMode = 'homework' | 'assessment' | 'revision';

export interface MatchingPair {
  left: string;
  right: string;
}

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  /** Indices for multiple_choice/multiple_select/true_false/image_based/diagram_based, or ordered strings for ordering, or accepted strings for short_answer */
  correctAnswers: string[];
  /** Matching pairs for matching questions */
  matchingPairs?: MatchingPair[];
  /** Optional image URL for image_based or diagram_based questions */
  mediaUrl?: string;
  /** Optional labeled hotspots / diagram markers */
  diagramLabels?: string[];
  explanation: string;
  points: number;
  timerSec: number;
  requiresTeacherReview?: boolean;
}

/** Student-facing sanitized question with answers and explanations stripped */
export interface StudentQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  matchingLeft?: string[];
  matchingRightShuffled?: string[];
  orderingItemsShuffled?: string[];
  mediaUrl?: string;
  diagramLabels?: string[];
  points: number;
  timerSec: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  publicAlias?: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  school?: string;
  county?: string;
  gradeFocus?: string;
  avatarColor?: string;
  activeStudentCount: number;
  xp: number;
  level: number;
  streakDays: number;
  soundEnabled: boolean;
  reducedMotion: boolean;
  theme: 'light' | 'dark';
  showOnLeaderboards?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeacherClass {
  id: string;
  teacherId: string;
  teacherName: string;
  name: string;
  grade: string;
  learningArea: string;
  inviteCode: string;
  activeCount: number;
  competitionsEnabled: boolean;
  showRankings: boolean;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassMembership {
  id: string;
  classId: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  grade: string;
  learningArea: string;
  status: 'active' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CurriculumNode {
  id: string;
  grade: string;
  gradeBand: GradeBand;
  learningArea: string;
  strand: string;
  subStrand: string;
  learningOutcome: string;
  verificationStatus: 'verified' | 'sample_preview' | 'draft';
  sourceNote?: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Quiz {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description?: string;
  grade: string;
  gradeBand: GradeBand;
  learningArea: string;
  strand?: string;
  subStrand?: string;
  learningOutcome?: string;
  difficulty: DifficultyLevel;
  language: QuizLanguage;
  libraryScope: LibraryScope;
  moderationStatus: ModerationStatus;
  reviewNotes?: string;
  reviewedBy?: string;
  version: number;
  aiGenerated: boolean;
  questionCount: number;
  questions: QuizQuestion[];
  isSamplePreview?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Assignment {
  id: string;
  teacherId: string;
  teacherName?: string;
  classId: string;
  className: string;
  assignedStudentIds?: string[];
  quizId: string;
  quizVersion: number;
  title: string;
  instructions?: string;
  mode: AssignmentMode;
  grade: string;
  learningArea: string;
  openDate?: string;
  dueDate: string;
  timeLimitMinutes?: number;
  maxAttempts: number;
  randomizeQuestions?: boolean;
  randomizeAnswers?: boolean;
  allowReview?: boolean;
  studentQuestions: StudentQuestion[];
  encryptedAnswerKey: string;
  sharePin?: string;
  shareEnabled?: boolean;
  status: 'scheduled' | 'active' | 'closed';
  isSamplePreview?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SharedAssignmentPublic = Omit<Assignment, 'encryptedAnswerKey'>;

export interface GradedQuestionResult {
  questionId: string;
  prompt: string;
  type: QuestionType;
  submittedAnswer: string[];
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
  needsTeacherReview: boolean;
  correctAnswers?: string[];
  explanation?: string;
}

export interface AttemptRecord {
  id: string;
  assignmentId: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  classId: string;
  quizId: string;
  quizVersion?: number;
  learningArea?: string;
  grade?: string;
  mode?: AssignmentMode;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  totalQuestions: number;
  xpAwarded: number;
  needsTeacherReview: boolean;
  teacherFeedback?: string;
  responses: GradedQuestionResult[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveLeaderboardEntry {
  participantId: string;
  displayName: string;
  teamName?: string;
  score: number;
  streak: number;
  correctCount: number;
  connected: boolean;
  approved: boolean;
}

export interface LiveTeamStanding {
  teamName: string;
  score: number;
  memberCount: number;
}

export interface LiveSessionSummary {
  id: string;
  hostId: string;
  hostName: string;
  quizId: string;
  quizTitle: string;
  learningArea?: string;
  grade?: string;
  pin: string;
  mode: 'individual' | 'team';
  participantCount: number;
  averageAccuracy: number;
  topPlayers: Array<{ displayName: string; score: number; teamName?: string }>;
  createdAt?: unknown;
}

export interface AiQuotaRecord {
  id: string;
  userId: string;
  monthKey: string;
  usedCount: number;
  monthlyLimit: number;
  updatedAt?: unknown;
}

export interface BadgeRecord {
  id: string;
  studentId: string;
  title: string;
  description: string;
  category: 'milestone' | 'streak' | 'mastery' | 'improvement' | 'participation';
  createdAt?: unknown;
}

export interface PromoMediaItem {
  id: string;
  type: 'slide' | 'video' | 'banner' | 'product';
  title: string;
  subtitle?: string;
  description: string;
  mediaUrl?: string;
  destinationUrl?: string;
  ctaLabel?: string;
  order: number;
  active: boolean;
  startDate?: string;
  endDate?: string;
  updatedAt?: unknown;
}

export interface PlatformConfig {
  defaultMonthlyAiLimit: number;
  maxStudentsPerTeacher: number;
  maxLiveParticipants: number;
  maintenanceMode?: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export type SitePageKey = 'landing' | 'dashboard' | 'promo' | 'footer';
export type SitePartType = 'hero' | 'feature' | 'banner' | 'announcement' | 'spotlight' | 'custom';
export type MediaKind = 'image' | 'video' | 'document';

export interface SiteSectionItem {
  id: string;
  pageKey: SitePageKey;
  sectionKey: string;
  partType: SitePartType;
  title: string;
  subtitle?: string;
  body: string;
  mediaUrl?: string;
  mediaType: 'none' | 'image' | 'video';
  ctaLabel?: string;
  ctaUrl?: string;
  order: number;
  visible: boolean;
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContentCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  order: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CmsPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  categoryId?: string;
  categoryName?: string;
  coverImageUrl?: string;
  videoUrl?: string;
  authorId: string;
  authorName: string;
  status: 'draft' | 'published';
  featured: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaUploadItem {
  id: string;
  title: string;
  mediaType: MediaKind;
  categoryId?: string;
  mimeType: string;
  fileName: string;
  fileSize: number;
  storageUrl: string;
  uploadedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SuperadminCapabilities {
  fullAccess: boolean;
  permissions: string[];
}

export type AnonymousQuestionType = 'open' | 'choice';

export interface AnonymousResponseItem {
  id: string;
  sessionId: string;
  questionIndex: number;
  content: string;
  createdAt: string;
}

export interface AnonymousQaSession {
  id: string;
  code: string;
  hostId: string;
  hostName: string;
  questionPrompt: string;
  questionType: AnonymousQuestionType;
  options: string[];
  questionIndex: number;
  grade?: string;
  learningArea?: string;
  acceptingResponses: boolean;
  allowMultipleResponses: boolean;
  shareResponsesWithParticipants: boolean;
  status: 'active' | 'ended';
  createdAt?: string;
  updatedAt?: string;
}

export interface AnonymousQaPublicState {
  sessionId: string;
  code: string;
  questionPrompt: string;
  questionType: AnonymousQuestionType;
  options: string[];
  questionIndex: number;
  grade?: string;
  learningArea?: string;
  acceptingResponses: boolean;
  allowMultipleResponses: boolean;
  shareResponsesWithParticipants: boolean;
  status: 'active' | 'ended';
  responseCount: number;
  connectedCount: number;
  responses: AnonymousResponseItem[];
}

export type ContactEnquiryStatus = 'unread' | 'read' | 'replied' | 'archived';

export interface ContactEnquiry {
  id: string;
  fullName: string;
  email: string;
  school: string;
  message: string;
  source?: string;
  status: ContactEnquiryStatus;
  adminNotes?: string;
  readAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export type AppView =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'classes'
  | 'library'
  | 'creator'
  | 'arena'
  | 'anonymous_qa'
  | 'assignments'
  | 'reports'
  | 'admin'
  | 'profile';
