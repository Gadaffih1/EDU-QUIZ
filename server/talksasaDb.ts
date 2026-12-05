import mysql from 'mysql2/promise';
import pg, { type QueryResultRow } from 'pg';
import { POSTGRES_SCHEMA_STATEMENTS } from './postgresSchema.ts';
import type {
  AiQuotaRecord,
  AnonymousQaSession,
  AnonymousResponseItem,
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
  MediaUploadItem,
  PlatformConfig,
  PromoMediaItem,
  Quiz,
  SiteSectionItem,
  TeacherClass,
  UserProfile,
} from '../src/types/eduquizz.ts';

export interface StoredMediaUploadRecord extends MediaUploadItem {
  dataBase64?: string | null;
}

export const SUPERADMIN_FULL_PERMISSIONS: readonly string[] = [
  'parts:add', 'parts:edit', 'parts:remove',
  'sections:add', 'sections:edit', 'sections:remove',
  'users:add', 'users:edit', 'users:remove',
  'posts:add', 'posts:edit', 'posts:remove',
  'images:add', 'images:edit', 'images:remove',
  'videos:add', 'videos:edit', 'videos:remove',
  'categories:add', 'categories:edit', 'categories:remove',
  'uploads:add', 'uploads:edit', 'uploads:remove',
];

export interface StoredUserRecord extends UserProfile {
  passwordHash: string | null;
}

export interface QuizVersionRecord {
  id: string;
  quizId: string;
  ownerId: string;
  version: number;
  title: string;
  questions: Quiz['questions'];
  createdAt: string;
}

export interface TalkSasaDbStatus {
  provider: 'PostgreSQL';
  mode: 'postgresql' | 'preview_memory_awaiting_talksasa_env';
  connected: boolean;
  hostConfigured: boolean;
  databaseName: string;
  seeded: boolean;
}

export const SUPERADMIN_EMAIL = (
  process.env.SUPERADMIN_EMAIL || 'sadc@gadsasystems.co.ke'
).trim().toLowerCase();

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS platform_config (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    default_monthly_ai_limit INT NOT NULL DEFAULT 20,
    max_students_per_teacher INT NOT NULL DEFAULT 200,
    max_live_participants INT NOT NULL DEFAULT 200,
    maintenance_mode TINYINT(1) NOT NULL DEFAULT 0,
    updated_by VARCHAR(128) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS users (
    uid VARCHAR(128) NOT NULL PRIMARY KEY,
    display_name VARCHAR(80) NOT NULL,
    public_alias VARCHAR(40) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NULL,
    role ENUM('admin', 'teacher', 'student', 'reviewer') NOT NULL DEFAULT 'student',
    status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
    school VARCHAR(120) NOT NULL DEFAULT '',
    county VARCHAR(60) NOT NULL DEFAULT 'Nairobi',
    grade_focus VARCHAR(40) NOT NULL DEFAULT 'Grade 7',
    avatar_color VARCHAR(32) NOT NULL DEFAULT '#6D28D9',
    active_student_count INT NOT NULL DEFAULT 0,
    xp INT NOT NULL DEFAULT 0,
    level INT NOT NULL DEFAULT 1,
    streak_days INT NOT NULL DEFAULT 0,
    sound_enabled TINYINT(1) NOT NULL DEFAULT 1,
    reduced_motion TINYINT(1) NOT NULL DEFAULT 0,
    theme ENUM('light', 'dark') NOT NULL DEFAULT 'light',
    show_on_leaderboards TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS classes (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    teacher_id VARCHAR(128) NOT NULL,
    teacher_name VARCHAR(80) NOT NULL,
    name VARCHAR(100) NOT NULL,
    grade VARCHAR(40) NOT NULL,
    learning_area VARCHAR(100) NOT NULL,
    invite_code VARCHAR(24) NOT NULL UNIQUE,
    active_count INT NOT NULL DEFAULT 0,
    competitions_enabled TINYINT(1) NOT NULL DEFAULT 1,
    show_rankings TINYINT(1) NOT NULL DEFAULT 1,
    archived TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS class_memberships (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    class_id VARCHAR(128) NOT NULL,
    teacher_id VARCHAR(128) NOT NULL,
    student_id VARCHAR(128) NOT NULL,
    student_name VARCHAR(80) NOT NULL,
    grade VARCHAR(40) NOT NULL,
    learning_area VARCHAR(100) NOT NULL,
    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS curriculum_nodes (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    grade VARCHAR(40) NOT NULL,
    grade_band VARCHAR(32) NOT NULL,
    learning_area VARCHAR(100) NOT NULL,
    strand VARCHAR(120) NOT NULL,
    sub_strand VARCHAR(120) NOT NULL,
    learning_outcome TEXT NOT NULL,
    verification_status ENUM('verified', 'sample_preview', 'draft') NOT NULL DEFAULT 'sample_preview',
    source_note VARCHAR(255) NOT NULL DEFAULT '',
    updated_by VARCHAR(128) NOT NULL DEFAULT 'talksasa_seed',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS quizzes (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    owner_id VARCHAR(128) NOT NULL,
    owner_name VARCHAR(80) NOT NULL,
    title VARCHAR(140) NOT NULL,
    description TEXT NOT NULL,
    grade VARCHAR(40) NOT NULL,
    grade_band VARCHAR(32) NOT NULL,
    learning_area VARCHAR(100) NOT NULL,
    strand VARCHAR(120) NOT NULL DEFAULT '',
    sub_strand VARCHAR(120) NOT NULL DEFAULT '',
    learning_outcome TEXT NULL,
    difficulty VARCHAR(32) NOT NULL DEFAULT 'Proficient',
    language VARCHAR(32) NOT NULL DEFAULT 'English',
    library_scope ENUM('private', 'shared') NOT NULL DEFAULT 'private',
    moderation_status ENUM('draft', 'pending_review', 'approved', 'rejected', 'changes_requested') NOT NULL DEFAULT 'draft',
    review_notes TEXT NULL,
    reviewed_by VARCHAR(128) NULL,
    version INT NOT NULL DEFAULT 1,
    ai_generated TINYINT(1) NOT NULL DEFAULT 0,
    question_count INT NOT NULL DEFAULT 0,
    questions_json LONGTEXT NOT NULL,
    is_sample_preview TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS quiz_versions (
    id VARCHAR(160) NOT NULL PRIMARY KEY,
    quiz_id VARCHAR(128) NOT NULL,
    owner_id VARCHAR(128) NOT NULL,
    version INT NOT NULL,
    title VARCHAR(140) NOT NULL,
    questions_json LONGTEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS assignments (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    teacher_id VARCHAR(128) NOT NULL,
    teacher_name VARCHAR(80) NOT NULL,
    class_id VARCHAR(128) NOT NULL,
    class_name VARCHAR(100) NOT NULL,
    assigned_student_ids_json LONGTEXT NOT NULL,
    quiz_id VARCHAR(128) NOT NULL,
    quiz_version INT NOT NULL DEFAULT 1,
    title VARCHAR(140) NOT NULL,
    instructions TEXT NOT NULL,
    mode ENUM('homework', 'assessment', 'revision') NOT NULL DEFAULT 'homework',
    grade VARCHAR(40) NOT NULL,
    learning_area VARCHAR(100) NOT NULL,
    open_date VARCHAR(32) NOT NULL DEFAULT '',
    due_date VARCHAR(32) NOT NULL DEFAULT '',
    time_limit_minutes INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 1,
    randomize_questions TINYINT(1) NOT NULL DEFAULT 0,
    randomize_answers TINYINT(1) NOT NULL DEFAULT 0,
    allow_review TINYINT(1) NOT NULL DEFAULT 1,
    student_questions_json LONGTEXT NOT NULL,
    encrypted_answer_key LONGTEXT NOT NULL,
    share_pin VARCHAR(12) NULL,
    share_enabled TINYINT(1) NOT NULL DEFAULT 1,
    status ENUM('scheduled', 'active', 'closed') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS attempts (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    assignment_id VARCHAR(128) NOT NULL,
    teacher_id VARCHAR(128) NOT NULL,
    student_id VARCHAR(128) NOT NULL,
    student_name VARCHAR(80) NOT NULL,
    class_id VARCHAR(128) NOT NULL,
    quiz_id VARCHAR(128) NOT NULL,
    quiz_version INT NOT NULL DEFAULT 1,
    learning_area VARCHAR(100) NOT NULL,
    grade VARCHAR(40) NOT NULL,
    mode ENUM('homework', 'assessment', 'revision', 'live') NOT NULL DEFAULT 'homework',
    score INT NOT NULL DEFAULT 0,
    max_score INT NOT NULL DEFAULT 0,
    percentage INT NOT NULL DEFAULT 0,
    correct_count INT NOT NULL DEFAULT 0,
    total_questions INT NOT NULL DEFAULT 0,
    xp_awarded INT NOT NULL DEFAULT 0,
    needs_teacher_review TINYINT(1) NOT NULL DEFAULT 0,
    teacher_feedback TEXT NULL,
    responses_json LONGTEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS badges (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    student_id VARCHAR(128) NOT NULL,
    title VARCHAR(100) NOT NULL,
    description VARCHAR(255) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'milestone',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS live_session_records (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    pin VARCHAR(12) NOT NULL,
    host_id VARCHAR(128) NOT NULL,
    host_name VARCHAR(80) NOT NULL,
    quiz_id VARCHAR(128) NOT NULL,
    quiz_title VARCHAR(140) NOT NULL,
    grade VARCHAR(40) NOT NULL,
    learning_area VARCHAR(100) NOT NULL,
    mode ENUM('individual', 'team') NOT NULL DEFAULT 'individual',
    participant_count INT NOT NULL DEFAULT 0,
    average_accuracy INT NOT NULL DEFAULT 0,
    top_performers_json LONGTEXT NOT NULL,
    ended_at VARCHAR(40) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS ai_quotas (
    id VARCHAR(160) NOT NULL PRIMARY KEY,
    user_id VARCHAR(128) NOT NULL,
    month_key VARCHAR(16) NOT NULL,
    used_count INT NOT NULL DEFAULT 0,
    monthly_limit INT NOT NULL DEFAULT 20,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS promo_media (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    type ENUM('slide', 'video', 'banner', 'product') NOT NULL,
    title VARCHAR(160) NOT NULL,
    subtitle VARCHAR(160) NULL,
    description TEXT NOT NULL,
    media_url VARCHAR(512) NULL,
    destination_url VARCHAR(512) NULL,
    cta_label VARCHAR(80) NULL,
    display_order INT NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1,
    start_date VARCHAR(32) NULL,
    end_date VARCHAR(32) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    actor_id VARCHAR(128) NOT NULL,
    actor_email VARCHAR(160) NOT NULL,
    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(60) NOT NULL,
    target_id VARCHAR(128) NOT NULL,
    summary VARCHAR(300) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS site_sections (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    page_key ENUM('landing', 'dashboard', 'promo', 'footer') NOT NULL DEFAULT 'landing',
    section_key VARCHAR(80) NOT NULL,
    part_type ENUM('hero', 'feature', 'banner', 'announcement', 'spotlight', 'custom') NOT NULL DEFAULT 'custom',
    title VARCHAR(180) NOT NULL,
    subtitle VARCHAR(180) NULL,
    body TEXT NOT NULL,
    media_url VARCHAR(512) NULL,
    media_type ENUM('none', 'image', 'video') NOT NULL DEFAULT 'none',
    cta_label VARCHAR(80) NULL,
    cta_url VARCHAR(512) NULL,
    display_order INT NOT NULL DEFAULT 0,
    visible TINYINT(1) NOT NULL DEFAULT 1,
    updated_by VARCHAR(128) NOT NULL DEFAULT 'superadmin_talksasa_root',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS content_categories (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    description TEXT NOT NULL,
    color VARCHAR(32) NOT NULL DEFAULT '#6D28D9',
    display_order INT NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS cms_posts (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    slug VARCHAR(180) NOT NULL,
    excerpt TEXT NOT NULL,
    body TEXT NOT NULL,
    category_id VARCHAR(128) NULL,
    category_name VARCHAR(100) NULL,
    cover_image_url VARCHAR(512) NULL,
    video_url VARCHAR(512) NULL,
    author_id VARCHAR(128) NOT NULL,
    author_name VARCHAR(100) NOT NULL,
    status ENUM('draft', 'published') NOT NULL DEFAULT 'published',
    featured TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS media_uploads (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    title VARCHAR(160) NOT NULL,
    media_type ENUM('image', 'video', 'document') NOT NULL DEFAULT 'image',
    category_id VARCHAR(128) NULL,
    mime_type VARCHAR(120) NOT NULL,
    file_name VARCHAR(180) NOT NULL,
    file_size INT NOT NULL DEFAULT 0,
    storage_url VARCHAR(512) NOT NULL,
    data_base64 LONGTEXT NULL,
    uploaded_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS contact_enquiries (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL,
    school VARCHAR(160) NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    source VARCHAR(80) NOT NULL DEFAULT 'contact_modal',
    status ENUM('unread', 'read', 'replied', 'archived') NOT NULL DEFAULT 'unread',
    admin_notes TEXT NOT NULL,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const DEFAULT_CONFIG: PlatformConfig = {
  defaultMonthlyAiLimit: 20,
  maxStudentsPerTeacher: 200,
  maxLiveParticipants: 200,
  maintenanceMode: false,
  updatedBy: 'talksasa_seed',
};

const SEED_CURRICULUM_NODES: CurriculumNode[] = [
  {
    id: 'cbc_g3_math',
    grade: 'Grade 3',
    gradeBand: 'Grades 1-3',
    learningArea: 'Mathematics',
    strand: 'Numbers',
    subStrand: 'Addition and Subtraction within 1,000',
    learningOutcome: 'Add and subtract whole numbers up to 1,000 in everyday contexts.',
    verificationStatus: 'verified',
    sourceNote: 'Kenyan CBC Lower Primary Core',
    updatedBy: 'talksasa_seed',
  },
  {
    id: 'cbc_g5_sci',
    grade: 'Grade 5',
    gradeBand: 'Grades 4-6',
    learningArea: 'Integrated Science',
    strand: 'Living Things',
    subStrand: 'Plants and Classification',
    learningOutcome: 'Classify local flowering and non-flowering plants in the community.',
    verificationStatus: 'verified',
    sourceNote: 'Kenyan CBC Upper Primary Core',
    updatedBy: 'talksasa_seed',
  },
  {
    id: 'cbc_g7_sci',
    grade: 'Grade 7',
    gradeBand: 'Grades 7-9',
    learningArea: 'Integrated Science',
    strand: 'Mixtures, Elements and Compounds',
    subStrand: 'Separation of Mixtures',
    learningOutcome: 'Identify and justify appropriate laboratory separation methods.',
    verificationStatus: 'verified',
    sourceNote: 'Kenyan CBC Junior School Core',
    updatedBy: 'talksasa_seed',
  },
  {
    id: 'cbc_g8_math',
    grade: 'Grade 8',
    gradeBand: 'Grades 7-9',
    learningArea: 'Mathematics',
    strand: 'Algebra',
    subStrand: 'Linear Equations in One Unknown',
    learningOutcome: 'Formulate and solve real-world one-variable linear equations.',
    verificationStatus: 'verified',
    sourceNote: 'Kenyan CBC Junior School Core',
    updatedBy: 'talksasa_seed',
  },
  {
    id: 'cbc_g9_kisw',
    grade: 'Grade 9',
    gradeBand: 'Grades 7-9',
    learningArea: 'Kiswahili',
    strand: 'Sarufi',
    subStrand: 'Ngeli za Nomino',
    learningOutcome: 'Kutumia ngeli za nomino kwa usahihi katika sentensi na methali.',
    verificationStatus: 'verified',
    sourceNote: 'Kenyan CBC Junior School Core',
    updatedBy: 'talksasa_seed',
  },
  {
    id: 'cbc_g10_bio',
    grade: 'Grade 10',
    gradeBand: 'Grades 10-12',
    learningArea: 'Biology',
    strand: 'Cell Biology and Biodiversity',
    subStrand: 'Cell Organelles and Microscopy',
    learningOutcome: 'Relate cell structures observed under a microscope to their functions.',
    verificationStatus: 'verified',
    sourceNote: 'Kenyan CBC Senior School STEM',
    updatedBy: 'talksasa_seed',
  },
];

const SEED_PROMO_MEDIA: PromoMediaItem[] = [
  {
    id: 'promo_slide_1',
    type: 'slide',
    title: 'Live Classroom Arenas Built for Kenyan Schools',
    subtitle: 'EduSmart Systems · Interactive Learning',
    description: 'Host energized 200-learner quiz competitions on Android phones, tablets, and projectors with instant QR join and real-time leaderboards.',
    mediaUrl: '/src/assets/images/edusmart_showcase_arena_1796379997952.jpg',
    destinationUrl: 'https://edusmart.co.ke',
    ctaLabel: 'Explore EduSmart',
    order: 1,
    active: true,
  },
  {
    id: 'promo_slide_2',
    type: 'slide',
    title: 'CBC Competency Insights Without Paperwork Overload',
    subtitle: 'EduSmart Systems · School Analytics',
    description: 'Track strand-by-strand learner mastery across Grades 1–12, spot learning gaps early, and print clean class reports in seconds.',
    mediaUrl: '/src/assets/images/edusmart_showcase_analytics_1796379995528.jpg',
    destinationUrl: 'https://edusmart.co.ke/analytics',
    ctaLabel: 'Request School Demo',
    order: 2,
    active: true,
  },
  {
    id: 'promo_slide_3',
    type: 'slide',
    title: 'STEM & Inquiry-Ready Digital Assessments',
    subtitle: 'EduSmart Systems · Junior & Senior School',
    description: 'Bring diagrams, lab photography, matching, ordering, and AI-drafted CBC questions together in one focused studio.',
    mediaUrl: '/src/assets/images/edusmart_showcase_stem_1796379997800.jpg',
    destinationUrl: 'https://edusmart.co.ke/cbc',
    ctaLabel: 'See CBC Solutions',
    order: 3,
    active: true,
  },
  {
    id: 'promo_video_main',
    type: 'video',
    title: 'Inside EduSmart Systems: Transforming Classroom Engagement',
    subtitle: '90-Second Platform Showcase',
    description: 'Watch how Kenyan educators combine EduQuiz Live Arenas, CBC revision assignments, and real-time analytics to elevate every learner.',
    mediaUrl: '',
    destinationUrl: 'https://edusmart.co.ke',
    ctaLabel: 'Contact Gadsa Systems',
    order: 0,
    active: true,
  },
  {
    id: 'promo_product_1',
    type: 'product',
    title: 'EduSmart School ERP',
    subtitle: 'Administration & Attendance',
    description: 'Streamlined timetables, parent SMS updates, CBC assessment portfolios, and fee tracking for primary, junior school, and senior school institutions.',
    destinationUrl: 'https://edusmart.co.ke/erp',
    ctaLabel: 'Learn More',
    order: 10,
    active: true,
  },
  {
    id: 'promo_product_2',
    type: 'product',
    title: 'EduSmart CBE Resource Hub',
    subtitle: 'Grades 1–12 Curriculum Portal',
    description: 'Access structured Kenyan CBC schemes of work, lesson guides, and assessment blueprints at cbe.edusmart.co.ke.',
    destinationUrl: 'https://cbe.edusmart.co.ke',
    ctaLabel: 'Visit CBE Hub',
    order: 11,
    active: true,
  },
  {
    id: 'promo_product_3',
    type: 'product',
    title: 'EduSmart Parent & School Portal',
    subtitle: 'Real-Time Learner Progress',
    description: 'Keep parents and school administrators informed with verified assessment reports, attendance logs, and termly analytics.',
    destinationUrl: 'https://edusmart.co.ke/portal',
    ctaLabel: 'Request Demo',
    order: 12,
    active: true,
  },
];

const SEED_CONTENT_CATEGORIES: ContentCategory[] = [
  {
    id: 'cat_cbc_news',
    name: 'CBC News & Updates',
    slug: 'cbc-news-updates',
    description: 'Platform announcements, term updates, and Kenyan CBC assessment news.',
    color: '#6D28D9',
    order: 1,
    active: true,
  },
  {
    id: 'cat_teacher_guides',
    name: 'Teacher Guides',
    slug: 'teacher-guides',
    description: 'Step-by-step classroom workflows for live quizzes, homework, and reporting.',
    color: '#0284C7',
    order: 2,
    active: true,
  },
  {
    id: 'cat_live_competitions',
    name: 'Live Competitions',
    slug: 'live-competitions',
    description: 'Inter-class and whole-school live arena quiz challenges for up to 200 learners.',
    color: '#059669',
    order: 3,
    active: true,
  },
  {
    id: 'cat_stem_revision',
    name: 'STEM & Revision',
    slug: 'stem-revision',
    description: 'Diagram-based STEM activities, lab questions, and revision packs for Grades 1-12.',
    color: '#DB2777',
    order: 4,
    active: true,
  },
];

const SEED_SITE_SECTIONS: SiteSectionItem[] = [
  {
    id: 'sec_school_rollout_banner',
    pageKey: 'landing',
    sectionKey: 'school-rollout-banner',
    partType: 'announcement',
    title: 'Whole-School Live Arenas Now Support Up to 200 Learners',
    subtitle: 'EduSmart Systems · Termly Rollout',
    body: 'Run inter-stream CBC challenges across Lower Primary, Upper Primary, Junior School, and Senior School with instant QR code join and zero downloads.',
    mediaUrl: '/src/assets/images/edusmart_showcase_arena_1796379997952.jpg',
    mediaType: 'image',
    ctaLabel: 'Explore EduSmart',
    ctaUrl: 'https://edusmart.co.ke',
    order: 1,
    visible: true,
    updatedBy: 'superadmin_talksasa_root',
  },
  {
    id: 'sec_stem_studio_part',
    pageKey: 'landing',
    sectionKey: 'stem-assessment-part',
    partType: 'spotlight',
    title: 'Visual Lab & Diagram Assessments Built for Kenyan Classrooms',
    subtitle: 'Managed Site Part · STEM Spotlight',
    body: 'Upload custom lab images, educational videos, and structured CBC question drafts directly from the Super Administration Console or Teacher Studio.',
    mediaUrl: '/src/assets/images/edusmart_showcase_stem_1796379997800.jpg',
    mediaType: 'image',
    ctaLabel: 'Visit CBE Hub',
    ctaUrl: 'https://cbe.edusmart.co.ke',
    order: 2,
    visible: true,
    updatedBy: 'superadmin_talksasa_root',
  },
];

const SEED_CMS_POSTS: CmsPost[] = [
  {
    id: 'post_welcome_eduquiz',
    title: 'How Kenyan Schools Run 200-Learner Live CBC Quiz Competitions',
    slug: 'how-kenyan-schools-run-200-learner-live-cbc-quiz-competitions',
    excerpt: 'Use 6-digit PINs, scannable QR codes, and balanced speed + accuracy scoring on Android phones and classroom projectors.',
    body: 'EduQuiz enables teachers to launch synchronized live multiplayer sessions for up to 200 learners at once. Scores and timers are verified on the server, while automatic reconnection keeps learners in the game even on mobile data.',
    categoryId: 'cat_live_competitions',
    categoryName: 'Live Competitions',
    coverImageUrl: '/src/assets/images/edusmart_showcase_arena_1796379997952.jpg',
    videoUrl: '',
    authorId: 'superadmin_talksasa_root',
    authorName: 'EduQuiz Super Administrator',
    status: 'published',
    featured: true,
  },
  {
    id: 'post_cbc_ai_drafts',
    title: 'Authoring CBC Quizzes Faster with Editable AI Question Drafts',
    slug: 'authoring-cbc-quizzes-faster-with-editable-ai-question-drafts',
    excerpt: 'Combine teacher expertise with AI-assisted drafts across multiple choice, ordering, matching, and short-answer items.',
    body: 'Teachers can generate editable question drafts aligned to Grades 1-12 learning areas in seconds, inspect every explanation and answer key, and publish straight to private classes or the moderated Shared Library.',
    categoryId: 'cat_teacher_guides',
    categoryName: 'Teacher Guides',
    coverImageUrl: '/src/assets/images/edusmart_showcase_analytics_1796379995528.jpg',
    videoUrl: '',
    authorId: 'superadmin_talksasa_root',
    authorName: 'EduQuiz Super Administrator',
    status: 'published',
    featured: false,
  },
];

const SEED_MEDIA_UPLOADS: StoredMediaUploadRecord[] = [
  {
    id: 'media_seed_arena',
    title: 'Live Classroom Arena Showcase',
    mediaType: 'image',
    categoryId: 'cat_live_competitions',
    mimeType: 'image/jpeg',
    fileName: 'edusmart_showcase_arena.jpg',
    fileSize: 184320,
    storageUrl: '/src/assets/images/edusmart_showcase_arena_1796379997952.jpg',
    uploadedBy: 'superadmin_talksasa_root',
    dataBase64: null,
  },
  {
    id: 'media_seed_analytics',
    title: 'CBC Analytics Center Visual',
    mediaType: 'image',
    categoryId: 'cat_teacher_guides',
    mimeType: 'image/jpeg',
    fileName: 'edusmart_showcase_analytics.jpg',
    fileSize: 162400,
    storageUrl: '/src/assets/images/edusmart_showcase_analytics_1796379995528.jpg',
    uploadedBy: 'superadmin_talksasa_root',
    dataBase64: null,
  },
  {
    id: 'media_seed_stem',
    title: 'Junior & Senior School STEM Lab',
    mediaType: 'image',
    categoryId: 'cat_stem_revision',
    mimeType: 'image/jpeg',
    fileName: 'edusmart_showcase_stem.jpg',
    fileSize: 175900,
    storageUrl: '/src/assets/images/edusmart_showcase_stem_1796379997800.jpg',
    uploadedBy: 'superadmin_talksasa_root',
    dataBase64: null,
  },
];

// In-memory store strictly for local preview before database secrets are attached
const mem = {
  config: { ...DEFAULT_CONFIG } as PlatformConfig,
  users: new Map<string, StoredUserRecord>(),
  classes: new Map<string, TeacherClass>(),
  memberships: new Map<string, ClassMembership>(),
  curriculum: new Map<string, CurriculumNode>(),
  quizzes: new Map<string, Quiz>(),
  quizVersions: new Map<string, QuizVersionRecord>(),
  assignments: new Map<string, Assignment>(),
  attempts: new Map<string, AttemptRecord>(),
  badges: new Map<string, BadgeRecord>(),
  liveRecords: new Map<string, LiveSessionSummary>(),
  aiQuotas: new Map<string, AiQuotaRecord>(),
  promoMedia: new Map<string, PromoMediaItem>(),
  siteSections: new Map<string, SiteSectionItem>(),
  categories: new Map<string, ContentCategory>(),
  posts: new Map<string, CmsPost>(),
  mediaUploads: new Map<string, StoredMediaUploadRecord>(),
  auditLogs: [] as AuditLogEntry[],
  anonSessions: new Map<string, AnonymousQaSession>(),
  anonResponses: new Map<string, AnonymousResponseItem>(),
  contactEnquiries: new Map<string, ContactEnquiry>(),
};

let pool: pg.Pool | null = null;
let dbStatus: TalkSasaDbStatus = {
  provider: 'PostgreSQL',
  mode: 'preview_memory_awaiting_talksasa_env',
  connected: false,
  hostConfigured: false,
  databaseName: '',
  seeded: false,
};

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return (raw as T) ?? fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function mapUserRow(r: QueryResultRow): StoredUserRecord {
  return {
    uid: String(r.uid),
    displayName: String(r.display_name),
    publicAlias: String(r.public_alias),
    email: String(r.email),
    passwordHash: r.password_hash ? String(r.password_hash) : null,
    role: r.role,
    status: r.status,
    school: String(r.school || ''),
    county: String(r.county || 'Nairobi'),
    gradeFocus: String(r.grade_focus || 'Grade 7'),
    avatarColor: String(r.avatar_color || '#6D28D9'),
    activeStudentCount: Number(r.active_student_count || 0),
    xp: Number(r.xp || 0),
    level: Number(r.level || 1),
    streakDays: Number(r.streak_days || 0),
    soundEnabled: Boolean(r.sound_enabled),
    reducedMotion: Boolean(r.reduced_motion),
    theme: r.theme === 'dark' ? 'dark' : 'light',
    showOnLeaderboards: Boolean(r.show_on_leaderboards),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export function stripPasswordHash(user: StoredUserRecord): UserProfile {
  const { passwordHash: _ignored, ...safeProfile } = user;
  return safeProfile;
}

export function getTalkSasaDbStatus(): TalkSasaDbStatus {
  return { ...dbStatus };
}

function seedMemoryDefaults() {
  if (!mem.users.has('superadmin_talksasa_root')) {
    const now = new Date().toISOString();
    mem.users.set('superadmin_talksasa_root', {
      uid: 'superadmin_talksasa_root',
      displayName: 'EduQuiz Super Administrator',
      publicAlias: 'SuperAdmin',
      email: SUPERADMIN_EMAIL,
      passwordHash: null,
      role: 'admin',
      status: 'active',
      school: 'EduSmart Systems',
      county: 'Nairobi',
      gradeFocus: 'Grade 7',
      avatarColor: '#6D28D9',
      activeStudentCount: 0,
      xp: 0,
      level: 1,
      streakDays: 0,
      soundEnabled: true,
      reducedMotion: false,
      theme: 'light',
      showOnLeaderboards: false,
      createdAt: now,
      updatedAt: now,
    });
  }
  for (const node of SEED_CURRICULUM_NODES) {
    if (!mem.curriculum.has(node.id)) mem.curriculum.set(node.id, node);
  }
  for (const promo of SEED_PROMO_MEDIA) {
    if (!mem.promoMedia.has(promo.id)) mem.promoMedia.set(promo.id, promo);
  }
  const nowIso = new Date().toISOString();
  for (const cat of SEED_CONTENT_CATEGORIES) {
    if (!mem.categories.has(cat.id)) mem.categories.set(cat.id, { ...cat, createdAt: nowIso, updatedAt: nowIso });
  }
  for (const sec of SEED_SITE_SECTIONS) {
    if (!mem.siteSections.has(sec.id)) mem.siteSections.set(sec.id, { ...sec, createdAt: nowIso, updatedAt: nowIso });
  }
  for (const post of SEED_CMS_POSTS) {
    if (!mem.posts.has(post.id)) mem.posts.set(post.id, { ...post, createdAt: nowIso, updatedAt: nowIso });
  }
  for (const media of SEED_MEDIA_UPLOADS) {
    if (!mem.mediaUploads.has(media.id)) mem.mediaUploads.set(media.id, { ...media, createdAt: nowIso, updatedAt: nowIso });
  }
  if (mem.auditLogs.length === 0) {
    mem.auditLogs.push({
      id: 'log_talksasa_seed_init',
      actorId: 'superadmin_talksasa_root',
      actorEmail: SUPERADMIN_EMAIL,
      action: 'TALKSASA_DB_INITIALIZED',
      targetType: 'platformConfig',
      targetId: 'global',
      summary: 'Initialized and seeded EduQuiz settings, Superadmin full CMS rights, categories, sections, posts, and media library.',
      createdAt: nowIso,
    });
  }
}

/**
 * Initializes the PostgreSQL connection pool, applies idempotent schema DDL,
 * and seeds all baseline settings, Super Admin shell, CBC curriculum, and promotional items.
 */
export async function initAndSeedTalkSasaDb(): Promise<TalkSasaDbStatus> {
  let connectionString = (process.env.DATABASE_URL || '').trim();
  if (
    (connectionString.startsWith('"') && connectionString.endsWith('"')) ||
    (connectionString.startsWith("'") && connectionString.endsWith("'"))
  ) {
    connectionString = connectionString.slice(1, -1).trim();
  }
  if (!connectionString) {
    if (process.env.NODE_ENV === 'production' || process.env.TALKSASA_DB_HOST) {
      throw new Error('PostgreSQL DATABASE_URL is required. MySQL TALKSASA_DB_* settings are no longer supported for the live database.');
    }
    seedMemoryDefaults();
    dbStatus = {
      provider: 'PostgreSQL',
      mode: 'preview_memory_awaiting_talksasa_env',
      connected: false,
      hostConfigured: false,
      databaseName: '(set DATABASE_URL)',
      seeded: true,
    };
    console.log('[Database] DATABASE_URL not set; running seeded in-memory preview store.');
    return dbStatus;
  }

  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
    throw new Error('DATABASE_URL must identify a PostgreSQL host and database.');
  }

  if (pool) {
    const previousPool = pool;
    pool = null;
    await previousPool.end().catch(() => {});
  }

  pool = new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', (err) => {
    console.error('[Database] Unexpected idle PostgreSQL client error:', err instanceof Error ? err.message : err);
  });

  // Verify connectivity before applying idempotent schema creation
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const message = err instanceof Error ? err.message : String(err);
    const failedPool = pool;
    pool = null;
    await failedPool.end().catch(() => {});

    if (process.env.NODE_ENV !== 'production') {
      seedMemoryDefaults();
      dbStatus = {
        provider: 'PostgreSQL',
        mode: 'preview_memory_awaiting_talksasa_env',
        connected: false,
        hostConfigured: true,
        databaseName: url.pathname.slice(1),
        seeded: true,
      };
      console.warn(
        `[Database] Could not reach PostgreSQL host "${url.hostname}" (${code || message}) in development/preview mode; falling back to seeded in-memory preview store.`
      );
      return dbStatus;
    }

    throw err;
  }

  for (const ddl of POSTGRES_SCHEMA_STATEMENTS) {
    await pool.query(ddl);
  }

  // Idempotent seed: platform_config
  await pool.query(
    `INSERT INTO platform_config (id, default_monthly_ai_limit, max_students_per_teacher, max_live_participants, maintenance_mode, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
    ['global', DEFAULT_CONFIG.defaultMonthlyAiLimit, DEFAULT_CONFIG.maxStudentsPerTeacher, DEFAULT_CONFIG.maxLiveParticipants, 0, 'talksasa_seed']
  );

  // Idempotent seed: Super Admin user record (password hash set via first-run claim or SUPERADMIN_PASSWORD env)
  await pool.query(
    `INSERT INTO users (
      uid, display_name, public_alias, email, password_hash, role, status,
      school, county, grade_focus, avatar_color, active_student_count, xp, level, streak_days,
      sound_enabled, reduced_motion, theme, show_on_leaderboards
    ) VALUES ($1, $2, $3, $4, NULL, 'admin', 'active', 'EduSmart Systems', 'Nairobi', 'Grade 7', '#6D28D9', 0, 0, 1, 0, 1, 0, 'light', 0) ON CONFLICT DO NOTHING`,
    ['superadmin_talksasa_root', 'EduQuiz Super Administrator', 'SuperAdmin', SUPERADMIN_EMAIL]
  );

  // Idempotent seed: CBC curriculum nodes
  for (const n of SEED_CURRICULUM_NODES) {
    await pool.query(
      `INSERT INTO curriculum_nodes (id, grade, grade_band, learning_area, strand, sub_strand, learning_outcome, verification_status, source_note, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
      [n.id, n.grade, n.gradeBand, n.learningArea, n.strand, n.subStrand, n.learningOutcome, n.verificationStatus, n.sourceNote || '', 'talksasa_seed']
    );
  }

  // Idempotent seed: EduSmart promotional media
  for (const p of SEED_PROMO_MEDIA) {
    await pool.query(
      `INSERT INTO promo_media (id, type, title, subtitle, description, media_url, destination_url, cta_label, display_order, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
      [p.id, p.type, p.title, p.subtitle || '', p.description, p.mediaUrl || '', p.destinationUrl || '', p.ctaLabel || '', p.order, p.active ? 1 : 0]
    );
  }

  // Idempotent seed: Content Categories
  for (const c of SEED_CONTENT_CATEGORIES) {
    await pool.query(
      `INSERT INTO content_categories (id, name, slug, description, color, display_order, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
      [c.id, c.name, c.slug, c.description, c.color, c.order, c.active ? 1 : 0]
    );
  }

  // Idempotent seed: Site Sections & Parts
  for (const s of SEED_SITE_SECTIONS) {
    await pool.query(
      `INSERT INTO site_sections (id, page_key, section_key, part_type, title, subtitle, body, media_url, media_type, cta_label, cta_url, display_order, visible, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) ON CONFLICT DO NOTHING`,
      [s.id, s.pageKey, s.sectionKey, s.partType, s.title, s.subtitle || '', s.body, s.mediaUrl || '', s.mediaType, s.ctaLabel || '', s.ctaUrl || '', s.order, s.visible ? 1 : 0, s.updatedBy || 'superadmin_talksasa_root']
    );
  }

  // Idempotent seed: CMS Posts
  for (const post of SEED_CMS_POSTS) {
    await pool.query(
      `INSERT INTO cms_posts (id, title, slug, excerpt, body, category_id, category_name, cover_image_url, video_url, author_id, author_name, status, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT DO NOTHING`,
      [post.id, post.title, post.slug, post.excerpt, post.body, post.categoryId || null, post.categoryName || '', post.coverImageUrl || '', post.videoUrl || '', post.authorId, post.authorName, post.status, post.featured ? 1 : 0]
    );
  }

  // Idempotent seed: Media & Uploads Library
  for (const m of SEED_MEDIA_UPLOADS) {
    await pool.query(
      `INSERT INTO media_uploads (id, title, media_type, category_id, mime_type, file_name, file_size, storage_url, data_base64, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
      [m.id, m.title, m.mediaType, m.categoryId || null, m.mimeType, m.fileName, m.fileSize, m.storageUrl, m.dataBase64 || null, m.uploadedBy]
    );
  }

  // Idempotent seed: initial audit entry
  await pool.query(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, target_type, target_id, summary)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
    ['log_talksasa_seed_init', 'superadmin_talksasa_root', SUPERADMIN_EMAIL, 'TALKSASA_DB_INITIALIZED', 'platformConfig', 'global', 'Initialized and seeded EduQuiz schema, Superadmin full CMS rights, categories, sections, posts, and media library.']
  );

  dbStatus = {
    provider: 'PostgreSQL',
    mode: 'postgresql',
    connected: true,
    hostConfigured: true,
    databaseName: url.pathname.slice(1),
    seeded: true,
  };
  console.log('[Database] Connected and seeded PostgreSQL database.');
  return dbStatus;
}

// ============================================================================
// REPOSITORY OPERATIONS (STRICTLY PARAMETERIZED POSTGRESQL QUERIES)
// ============================================================================

export async function dbFindUserByEmail(email: string): Promise<StoredUserRecord | null> {
  const clean = email.trim().toLowerCase();
  if (!pool) {
    for (const u of mem.users.values()) {
      if (u.email.toLowerCase() === clean) return { ...u };
    }
    return null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1', [clean]);
  return rows.length > 0 ? mapUserRow(rows[0]) : null;
}

export async function dbFindUserByUid(uid: string): Promise<StoredUserRecord | null> {
  if (!pool) {
    const u = mem.users.get(uid);
    return u ? { ...u } : null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM users WHERE uid = $1 LIMIT 1', [uid]);
  return rows.length > 0 ? mapUserRow(rows[0]) : null;
}

export async function dbCreateUser(user: StoredUserRecord): Promise<StoredUserRecord> {
  const now = new Date().toISOString();
  const record: StoredUserRecord = { ...user, createdAt: now, updatedAt: now };
  if (!pool) {
    mem.users.set(record.uid, record);
    return { ...record };
  }
  await pool.query(
    `INSERT INTO users (
      uid, display_name, public_alias, email, password_hash, role, status,
      school, county, grade_focus, avatar_color, active_student_count, xp, level, streak_days,
      sound_enabled, reduced_motion, theme, show_on_leaderboards
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
    [
      record.uid,
      record.displayName,
      record.publicAlias || record.displayName.slice(0, 20),
      record.email.toLowerCase(),
      record.passwordHash,
      record.role,
      record.status,
      record.school || '',
      record.county || 'Nairobi',
      record.gradeFocus || 'Grade 7',
      record.avatarColor || '#6D28D9',
      record.activeStudentCount || 0,
      record.xp || 0,
      record.level || 1,
      record.streakDays || 0,
      record.soundEnabled ? 1 : 0,
      record.reducedMotion ? 1 : 0,
      record.theme === 'dark' ? 'dark' : 'light',
      record.showOnLeaderboards !== false ? 1 : 0,
    ]
  );
  return record;
}

export async function dbUpdateUserPasswordHash(uid: string, passwordHash: string): Promise<void> {
  if (!pool) {
    const u = mem.users.get(uid);
    if (u) {
      u.passwordHash = passwordHash;
      u.updatedAt = new Date().toISOString();
    }
    return;
  }
  await pool.query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE uid = $2', [
    passwordHash,
    uid,
  ]);
}

export async function dbUpdateUserPreferences(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'displayName' | 'publicAlias' | 'school' | 'county' | 'gradeFocus' | 'avatarColor' | 'soundEnabled' | 'reducedMotion' | 'theme' | 'showOnLeaderboards'
    >
  >
): Promise<UserProfile | null> {
  const existing = await dbFindUserByUid(uid);
  if (!existing) return null;

  const merged: StoredUserRecord = {
    ...existing,
    displayName: updates.displayName !== undefined ? updates.displayName.trim().slice(0, 80) : existing.displayName,
    publicAlias: updates.publicAlias !== undefined ? updates.publicAlias.trim().slice(0, 40) : existing.publicAlias,
    school: updates.school !== undefined ? updates.school.trim().slice(0, 120) : existing.school,
    county: updates.county !== undefined ? updates.county.trim().slice(0, 60) : existing.county,
    gradeFocus: updates.gradeFocus !== undefined ? updates.gradeFocus.trim().slice(0, 40) : existing.gradeFocus,
    avatarColor: updates.avatarColor !== undefined ? updates.avatarColor.trim().slice(0, 32) : existing.avatarColor,
    soundEnabled: updates.soundEnabled !== undefined ? Boolean(updates.soundEnabled) : existing.soundEnabled,
    reducedMotion: updates.reducedMotion !== undefined ? Boolean(updates.reducedMotion) : existing.reducedMotion,
    theme: updates.theme === 'dark' ? 'dark' : updates.theme === 'light' ? 'light' : existing.theme,
    showOnLeaderboards:
      updates.showOnLeaderboards !== undefined ? Boolean(updates.showOnLeaderboards) : existing.showOnLeaderboards,
    updatedAt: new Date().toISOString(),
  };

  if (!pool) {
    mem.users.set(uid, merged);
    return stripPasswordHash(merged);
  }

  await pool.query(
    `UPDATE users SET
      display_name = $1, public_alias = $2, school = $3, county = $4, grade_focus = $5,
      avatar_color = $6, sound_enabled = $7, reduced_motion = $8, theme = $9, show_on_leaderboards = $10,
      updated_at = CURRENT_TIMESTAMP
     WHERE uid = $11`,
    [
      merged.displayName,
      merged.publicAlias || '',
      merged.school || '',
      merged.county || 'Nairobi',
      merged.gradeFocus || 'Grade 7',
      merged.avatarColor || '#6D28D9',
      merged.soundEnabled ? 1 : 0,
      merged.reducedMotion ? 1 : 0,
      merged.theme,
      merged.showOnLeaderboards !== false ? 1 : 0,
      uid,
    ]
  );
  return stripPasswordHash(merged);
}

export async function dbListAllUsers(): Promise<UserProfile[]> {
  if (!pool) {
    return Array.from(mem.users.values()).map(stripPasswordHash);
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM users ORDER BY created_at DESC');
  return rows.map((r) => stripPasswordHash(mapUserRow(r)));
}

export async function dbAdminUpdateUserRoleOrStatus(
  targetUid: string,
  updates: { role?: UserProfile['role']; status?: 'active' | 'suspended' }
): Promise<UserProfile | null> {
  const existing = await dbFindUserByUid(targetUid);
  if (!existing) return null;

  const nextRole = updates.role || existing.role;
  const nextStatus = updates.status || existing.status;

  if (!pool) {
    existing.role = nextRole;
    existing.status = nextStatus;
    existing.updatedAt = new Date().toISOString();
    mem.users.set(targetUid, existing);
    return stripPasswordHash(existing);
  }

  await pool.query('UPDATE users SET role = $1, status = $2, updated_at = CURRENT_TIMESTAMP WHERE uid = $3', [
    nextRole,
    nextStatus,
    targetUid,
  ]);
  return stripPasswordHash({ ...existing, role: nextRole, status: nextStatus });
}

export async function dbAdminUpdateUserFull(
  targetUid: string,
  updates: {
    displayName?: string;
    publicAlias?: string;
    email?: string;
    role?: UserProfile['role'];
    status?: 'active' | 'suspended';
    school?: string;
    county?: string;
    gradeFocus?: string;
    passwordHash?: string;
  }
): Promise<UserProfile | null> {
  const existing = await dbFindUserByUid(targetUid);
  if (!existing) return null;

  const merged: StoredUserRecord = {
    ...existing,
    displayName: updates.displayName !== undefined ? updates.displayName.trim().slice(0, 80) : existing.displayName,
    publicAlias: updates.publicAlias !== undefined ? updates.publicAlias.trim().slice(0, 40) : existing.publicAlias,
    email: updates.email !== undefined ? updates.email.trim().toLowerCase().slice(0, 160) : existing.email,
    role: updates.role || existing.role,
    status: updates.status || existing.status,
    school: updates.school !== undefined ? updates.school.trim().slice(0, 120) : existing.school,
    county: updates.county !== undefined ? updates.county.trim().slice(0, 60) : existing.county,
    gradeFocus: updates.gradeFocus !== undefined ? updates.gradeFocus.trim().slice(0, 40) : existing.gradeFocus,
    passwordHash: updates.passwordHash !== undefined ? updates.passwordHash : existing.passwordHash,
    updatedAt: new Date().toISOString(),
  };

  if (!pool) {
    mem.users.set(targetUid, merged);
    return stripPasswordHash(merged);
  }

  await pool.query(
    `UPDATE users SET
      display_name = $1, public_alias = $2, email = $3, role = $4, status = $5,
      school = $6, county = $7, grade_focus = $8, password_hash = $9, updated_at = CURRENT_TIMESTAMP
     WHERE uid = $10`,
    [
      merged.displayName,
      merged.publicAlias || '',
      merged.email,
      merged.role,
      merged.status,
      merged.school || '',
      merged.county || 'Nairobi',
      merged.gradeFocus || 'Grade 7',
      merged.passwordHash,
      targetUid,
    ]
  );
  return stripPasswordHash(merged);
}

export async function dbAdminDeleteUser(targetUid: string): Promise<boolean> {
  if (!pool) {
    return mem.users.delete(targetUid);
  }
  const result = await pool.query('DELETE FROM users WHERE uid = $1', [targetUid]);
  return (result.rowCount ?? 0) > 0;
}

export async function dbUpdateStudentProgress(uid: string, xpDelta: number): Promise<void> {
  const existing = await dbFindUserByUid(uid);
  if (!existing) return;
  const nextXp = Math.max(0, existing.xp + xpDelta);
  const nextLevel = Math.max(1, Math.floor(nextXp / 500) + 1);
  const nextStreak = Math.max(1, existing.streakDays + 1);
  if (!pool) {
    existing.xp = nextXp;
    existing.level = nextLevel;
    existing.streakDays = nextStreak;
    existing.updatedAt = new Date().toISOString();
    mem.users.set(uid, existing);
    return;
  }
  await pool.query(
    'UPDATE users SET xp = $1, level = $2, streak_days = $3, updated_at = CURRENT_TIMESTAMP WHERE uid = $4',
    [nextXp, nextLevel, nextStreak, uid]
  );
}

// --- Audit Logs ---

export async function dbWriteAuditLog(entry: AuditLogEntry): Promise<void> {
  const now = new Date().toISOString();
  const safe: AuditLogEntry = {
    id: entry.id,
    actorId: entry.actorId,
    actorEmail: entry.actorEmail,
    action: entry.action.slice(0, 80),
    targetType: entry.targetType.slice(0, 60),
    targetId: entry.targetId.slice(0, 128),
    summary: entry.summary.slice(0, 300),
    createdAt: now,
  };
  if (!pool) {
    mem.auditLogs.unshift(safe);
    if (mem.auditLogs.length > 500) mem.auditLogs.length = 500;
    return;
  }
  await pool.query(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, target_type, target_id, summary)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [safe.id, safe.actorId, safe.actorEmail, safe.action, safe.targetType, safe.targetId, safe.summary]
  );
}

export async function dbListAuditLogs(): Promise<AuditLogEntry[]> {
  if (!pool) {
    return [...mem.auditLogs];
  }
  const { rows } = await pool.query<QueryResultRow>(
    'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200'
  );
  return rows.map((r) => ({
    id: String(r.id),
    actorId: String(r.actor_id),
    actorEmail: String(r.actor_email),
    action: String(r.action),
    targetType: String(r.target_type),
    targetId: String(r.target_id),
    summary: String(r.summary),
    createdAt: toIso(r.created_at),
  }));
}

// --- Platform Config ---

export async function dbGetPlatformConfig(): Promise<PlatformConfig> {
  if (!pool) {
    return { ...mem.config };
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM platform_config WHERE id = $1 LIMIT 1', ['global']);
  if (rows.length === 0) return { ...DEFAULT_CONFIG };
  const r = rows[0];
  return {
    defaultMonthlyAiLimit: Number(r.default_monthly_ai_limit ?? 20),
    maxStudentsPerTeacher: Number(r.max_students_per_teacher ?? 200),
    maxLiveParticipants: Number(r.max_live_participants ?? 200),
    maintenanceMode: Boolean(r.maintenance_mode),
    updatedBy: r.updated_by ? String(r.updated_by) : undefined,
    updatedAt: toIso(r.updated_at),
  };
}

export async function dbSavePlatformConfig(config: PlatformConfig, actorUid: string): Promise<PlatformConfig> {
  const safe: PlatformConfig = {
    defaultMonthlyAiLimit: Math.max(0, Math.min(500, Number(config.defaultMonthlyAiLimit) || 20)),
    maxStudentsPerTeacher: Math.max(1, Math.min(200, Number(config.maxStudentsPerTeacher) || 200)),
    maxLiveParticipants: Math.max(1, Math.min(200, Number(config.maxLiveParticipants) || 200)),
    maintenanceMode: Boolean(config.maintenanceMode),
    updatedBy: actorUid,
    updatedAt: new Date().toISOString(),
  };
  if (!pool) {
    mem.config = safe;
    return safe;
  }
  await pool.query(
    `INSERT INTO platform_config (id, default_monthly_ai_limit, max_students_per_teacher, max_live_participants, maintenance_mode, updated_by)
     VALUES ('global', $1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET
       default_monthly_ai_limit = EXCLUDED.default_monthly_ai_limit,
       max_students_per_teacher = EXCLUDED.max_students_per_teacher,
       max_live_participants = EXCLUDED.max_live_participants,
       maintenance_mode = EXCLUDED.maintenance_mode,
       updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP`,
    [safe.defaultMonthlyAiLimit, safe.maxStudentsPerTeacher, safe.maxLiveParticipants, safe.maintenanceMode ? 1 : 0, actorUid]
  );
  return safe;
}

// --- Classes & Memberships (Strict 50 Active Learners / Teacher Cap) ---

function mapClassRow(r: QueryResultRow): TeacherClass {
  return {
    id: String(r.id),
    teacherId: String(r.teacher_id),
    teacherName: String(r.teacher_name),
    name: String(r.name),
    grade: String(r.grade),
    learningArea: String(r.learning_area),
    inviteCode: String(r.invite_code),
    activeCount: Number(r.active_count || 0),
    competitionsEnabled: Boolean(r.competitions_enabled),
    showRankings: Boolean(r.show_rankings),
    archived: Boolean(r.archived),
    createdAt: toIso(r.created_at),
  };
}

function mapMembershipRow(r: QueryResultRow): ClassMembership {
  return {
    id: String(r.id),
    classId: String(r.class_id),
    teacherId: String(r.teacher_id),
    studentId: String(r.student_id),
    studentName: String(r.student_name),
    grade: String(r.grade),
    learningArea: String(r.learning_area),
    status: r.status === 'inactive' ? 'inactive' : 'active',
    createdAt: toIso(r.created_at),
  };
}

export async function dbListClasses(user: UserProfile): Promise<TeacherClass[]> {
  if (!pool) {
    const list = Array.from(mem.classes.values());
    return user.role === 'admin' ? list : list.filter((c) => c.teacherId === user.uid);
  }
  const { rows } =
    user.role === 'admin'
      ? await pool.query<QueryResultRow>('SELECT * FROM classes ORDER BY created_at DESC')
      : await pool.query<QueryResultRow>('SELECT * FROM classes WHERE teacher_id = $1 ORDER BY created_at DESC', [user.uid]);
  return rows.map(mapClassRow);
}

export async function dbGetClassById(classId: string): Promise<TeacherClass | null> {
  if (!pool) {
    const c = mem.classes.get(classId);
    return c ? { ...c } : null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM classes WHERE id = $1 LIMIT 1', [classId]);
  return rows.length > 0 ? mapClassRow(rows[0]) : null;
}

export async function dbGetClassByInviteCode(code: string): Promise<TeacherClass | null> {
  const clean = code.trim().toUpperCase();
  if (!pool) {
    for (const c of mem.classes.values()) {
      if (c.inviteCode.toUpperCase() === clean && !c.archived) return { ...c };
    }
    return null;
  }
  const { rows } = await pool.query<QueryResultRow>(
    'SELECT * FROM classes WHERE UPPER(invite_code) = $1 AND archived = 0 LIMIT 1',
    [clean]
  );
  return rows.length > 0 ? mapClassRow(rows[0]) : null;
}

export async function dbCreateClass(cls: TeacherClass): Promise<TeacherClass> {
  const record: TeacherClass = { ...cls, createdAt: new Date().toISOString() };
  if (!pool) {
    mem.classes.set(record.id, record);
    return record;
  }
  await pool.query(
    `INSERT INTO classes (id, teacher_id, teacher_name, name, grade, learning_area, invite_code, active_count, competitions_enabled, show_rankings, archived)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      record.id,
      record.teacherId,
      record.teacherName,
      record.name,
      record.grade,
      record.learningArea,
      record.inviteCode,
      record.activeCount,
      record.competitionsEnabled ? 1 : 0,
      record.showRankings ? 1 : 0,
      record.archived ? 1 : 0,
    ]
  );
  return record;
}

export async function dbUpdateClass(
  classId: string,
  updates: Partial<Pick<TeacherClass, 'name' | 'grade' | 'learningArea' | 'competitionsEnabled' | 'showRankings' | 'archived'>>
): Promise<TeacherClass | null> {
  const existing = await dbGetClassById(classId);
  if (!existing) return null;
  const merged: TeacherClass = {
    ...existing,
    name: updates.name !== undefined ? updates.name.trim().slice(0, 100) : existing.name,
    grade: updates.grade !== undefined ? updates.grade : existing.grade,
    learningArea: updates.learningArea !== undefined ? updates.learningArea : existing.learningArea,
    competitionsEnabled: updates.competitionsEnabled !== undefined ? Boolean(updates.competitionsEnabled) : existing.competitionsEnabled,
    showRankings: updates.showRankings !== undefined ? Boolean(updates.showRankings) : existing.showRankings,
    archived: updates.archived !== undefined ? Boolean(updates.archived) : existing.archived,
  };
  if (!pool) {
    mem.classes.set(classId, merged);
    return merged;
  }
  await pool.query(
    `UPDATE classes SET name = $1, grade = $2, learning_area = $3, competitions_enabled = $4, show_rankings = $5, archived = $6, updated_at = CURRENT_TIMESTAMP
     WHERE id = $7`,
    [merged.name, merged.grade, merged.learningArea, merged.competitionsEnabled ? 1 : 0, merged.showRankings ? 1 : 0, merged.archived ? 1 : 0, classId]
  );
  return merged;
}

export async function dbListMemberships(user: UserProfile): Promise<ClassMembership[]> {
  if (!pool) {
    const list = Array.from(mem.memberships.values());
    if (user.role === 'admin') return list;
    if (user.role === 'student') return list.filter((m) => m.studentId === user.uid);
    return list.filter((m) => m.teacherId === user.uid);
  }
  const { rows } =
    user.role === 'admin'
      ? await pool.query<QueryResultRow>('SELECT * FROM class_memberships ORDER BY created_at DESC')
      : user.role === 'student'
        ? await pool.query<QueryResultRow>('SELECT * FROM class_memberships WHERE student_id = $1 ORDER BY created_at DESC', [user.uid])
        : await pool.query<QueryResultRow>('SELECT * FROM class_memberships WHERE teacher_id = $1 ORDER BY created_at DESC', [user.uid]);
  return rows.map(mapMembershipRow);
}

async function recountTeacherAndClassActive(teacherId: string, classId: string): Promise<void> {
  if (!pool) {
    let teacherActive = 0;
    let classActive = 0;
    for (const m of mem.memberships.values()) {
      if (m.status === 'active') {
        if (m.teacherId === teacherId) teacherActive += 1;
        if (m.classId === classId) classActive += 1;
      }
    }
    const teacher = mem.users.get(teacherId);
    if (teacher) teacher.activeStudentCount = teacherActive;
    const cls = mem.classes.get(classId);
    if (cls) cls.activeCount = classActive;
    return;
  }
  const { rows: [tRow] } = await pool.query<QueryResultRow>(
    "SELECT COUNT(*) AS cnt FROM class_memberships WHERE teacher_id = $1 AND status = 'active'",
    [teacherId]
  );
  const { rows: [cRow] } = await pool.query<QueryResultRow>(
    "SELECT COUNT(*) AS cnt FROM class_memberships WHERE class_id = $1 AND status = 'active'",
    [classId]
  );
  await pool.query('UPDATE users SET active_student_count = $1, updated_at = CURRENT_TIMESTAMP WHERE uid = $2', [Number(tRow?.cnt || 0), teacherId]);
  await pool.query('UPDATE classes SET active_count = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [Number(cRow?.cnt || 0), classId]);
}

export async function dbCountTeacherActiveStudents(teacherId: string): Promise<number> {
  if (!pool) {
    let count = 0;
    for (const m of mem.memberships.values()) {
      if (m.teacherId === teacherId && m.status === 'active') count += 1;
    }
    return count;
  }
  const { rows: [row] } = await pool.query<QueryResultRow>(
    "SELECT COUNT(*) AS cnt FROM class_memberships WHERE teacher_id = $1 AND status = 'active'",
    [teacherId]
  );
  return Number(row?.cnt || 0);
}

export async function dbAddMembership(membership: ClassMembership): Promise<ClassMembership> {
  const record: ClassMembership = { ...membership, createdAt: new Date().toISOString() };
  if (!pool) {
    mem.memberships.set(record.id, record);
    await recountTeacherAndClassActive(record.teacherId, record.classId);
    return record;
  }
  await pool.query(
    `INSERT INTO class_memberships (id, class_id, teacher_id, student_id, student_name, grade, learning_area, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, student_name = EXCLUDED.student_name, updated_at = CURRENT_TIMESTAMP`,
    [record.id, record.classId, record.teacherId, record.studentId, record.studentName, record.grade, record.learningArea, record.status]
  );
  await recountTeacherAndClassActive(record.teacherId, record.classId);
  return record;
}

export async function dbGetMembershipById(id: string): Promise<ClassMembership | null> {
  if (!pool) {
    const m = mem.memberships.get(id);
    return m ? { ...m } : null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM class_memberships WHERE id = $1 LIMIT 1', [id]);
  return rows.length > 0 ? mapMembershipRow(rows[0]) : null;
}

export async function dbUpdateMembershipStatus(
  id: string,
  nextStatus: 'active' | 'inactive'
): Promise<ClassMembership | null> {
  const existing = await dbGetMembershipById(id);
  if (!existing) return null;
  if (!pool) {
    existing.status = nextStatus;
    mem.memberships.set(id, existing);
    await recountTeacherAndClassActive(existing.teacherId, existing.classId);
    return existing;
  }
  await pool.query('UPDATE class_memberships SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [nextStatus, id]);
  await recountTeacherAndClassActive(existing.teacherId, existing.classId);
  return { ...existing, status: nextStatus };
}

// --- Curriculum Nodes ---

export async function dbListCurriculumNodes(): Promise<CurriculumNode[]> {
  if (!pool) {
    return Array.from(mem.curriculum.values());
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM curriculum_nodes ORDER BY grade, learning_area');
  return rows.map((r) => ({
    id: String(r.id),
    grade: String(r.grade),
    gradeBand: r.grade_band,
    learningArea: String(r.learning_area),
    strand: String(r.strand),
    subStrand: String(r.sub_strand),
    learningOutcome: String(r.learning_outcome),
    verificationStatus: r.verification_status,
    sourceNote: String(r.source_note || ''),
    updatedBy: String(r.updated_by || 'talksasa_seed'),
    updatedAt: toIso(r.updated_at),
  }));
}

export async function dbSaveCurriculumNode(node: CurriculumNode): Promise<CurriculumNode> {
  const record: CurriculumNode = { ...node, updatedAt: new Date().toISOString() };
  if (!pool) {
    mem.curriculum.set(record.id, record);
    return record;
  }
  await pool.query(
    `INSERT INTO curriculum_nodes (id, grade, grade_band, learning_area, strand, sub_strand, learning_outcome, verification_status, source_note, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       grade = EXCLUDED.grade, grade_band = EXCLUDED.grade_band, learning_area = EXCLUDED.learning_area,
       strand = EXCLUDED.strand, sub_strand = EXCLUDED.sub_strand, learning_outcome = EXCLUDED.learning_outcome,
       verification_status = EXCLUDED.verification_status, source_note = EXCLUDED.source_note, updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP`,
    [
      record.id,
      record.grade,
      record.gradeBand,
      record.learningArea,
      record.strand,
      record.subStrand,
      record.learningOutcome,
      record.verificationStatus,
      record.sourceNote || '',
      record.updatedBy,
    ]
  );
  return record;
}

// --- Quizzes & Versions ---

function mapQuizRow(r: QueryResultRow): Quiz {
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    ownerName: String(r.owner_name),
    title: String(r.title),
    description: String(r.description || ''),
    grade: String(r.grade),
    gradeBand: r.grade_band,
    learningArea: String(r.learning_area),
    strand: String(r.strand || ''),
    subStrand: String(r.sub_strand || ''),
    learningOutcome: r.learning_outcome ? String(r.learning_outcome) : '',
    difficulty: r.difficulty,
    language: r.language,
    libraryScope: r.library_scope,
    moderationStatus: r.moderation_status,
    reviewNotes: r.review_notes ? String(r.review_notes) : undefined,
    reviewedBy: r.reviewed_by ? String(r.reviewed_by) : undefined,
    version: Number(r.version || 1),
    aiGenerated: Boolean(r.ai_generated),
    questionCount: Number(r.question_count || 0),
    questions: safeJsonParse<Quiz['questions']>(r.questions_json, []),
    isSamplePreview: Boolean(r.is_sample_preview),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export async function dbGetQuizById(id: string): Promise<Quiz | null> {
  if (!pool) {
    const q = mem.quizzes.get(id);
    return q ? { ...q } : null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM quizzes WHERE id = $1 LIMIT 1', [id]);
  return rows.length > 0 ? mapQuizRow(rows[0]) : null;
}

export async function dbListPrivateQuizzes(ownerId: string): Promise<Quiz[]> {
  if (!pool) {
    return Array.from(mem.quizzes.values()).filter((q) => q.ownerId === ownerId);
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM quizzes WHERE owner_id = $1 ORDER BY updated_at DESC', [ownerId]);
  return rows.map(mapQuizRow);
}

export async function dbListApprovedSharedQuizzes(): Promise<Quiz[]> {
  if (!pool) {
    return Array.from(mem.quizzes.values()).filter((q) => q.libraryScope === 'shared' && q.moderationStatus === 'approved');
  }
  const { rows } = await pool.query<QueryResultRow>(
    "SELECT * FROM quizzes WHERE library_scope = 'shared' AND moderation_status = 'approved' ORDER BY updated_at DESC"
  );
  return rows.map(mapQuizRow);
}

export async function dbListPendingReviewQuizzes(): Promise<Quiz[]> {
  if (!pool) {
    return Array.from(mem.quizzes.values()).filter((q) => q.moderationStatus === 'pending_review');
  }
  const { rows } = await pool.query<QueryResultRow>(
    "SELECT * FROM quizzes WHERE moderation_status = 'pending_review' ORDER BY updated_at DESC"
  );
  return rows.map(mapQuizRow);
}

export async function dbSaveQuizWithVersion(quiz: Quiz): Promise<Quiz> {
  const now = new Date().toISOString();
  const record: Quiz = { ...quiz, updatedAt: now, createdAt: quiz.createdAt || now };
  const versionId = `${record.id}_v${record.version}`;
  if (!pool) {
    mem.quizzes.set(record.id, record);
    mem.quizVersions.set(versionId, {
      id: versionId,
      quizId: record.id,
      ownerId: record.ownerId,
      version: record.version,
      title: record.title,
      questions: record.questions,
      createdAt: now,
    });
    return record;
  }
  await pool.query(
    `INSERT INTO quizzes (
      id, owner_id, owner_name, title, description, grade, grade_band, learning_area, strand, sub_strand,
      learning_outcome, difficulty, language, library_scope, moderation_status, review_notes, reviewed_by,
      version, ai_generated, question_count, questions_json, is_sample_preview
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title, description = EXCLUDED.description, grade = EXCLUDED.grade, grade_band = EXCLUDED.grade_band,
      learning_area = EXCLUDED.learning_area, strand = EXCLUDED.strand, sub_strand = EXCLUDED.sub_strand,
      learning_outcome = EXCLUDED.learning_outcome, difficulty = EXCLUDED.difficulty, language = EXCLUDED.language,
      library_scope = EXCLUDED.library_scope, moderation_status = EXCLUDED.moderation_status,
      version = EXCLUDED.version, question_count = EXCLUDED.question_count, questions_json = EXCLUDED.questions_json, updated_at = CURRENT_TIMESTAMP`,
    [
      record.id,
      record.ownerId,
      record.ownerName,
      record.title,
      record.description || '',
      record.grade,
      record.gradeBand,
      record.learningArea,
      record.strand || '',
      record.subStrand || '',
      record.learningOutcome || '',
      record.difficulty,
      record.language,
      record.libraryScope,
      record.moderationStatus,
      record.reviewNotes || null,
      record.reviewedBy || null,
      record.version,
      record.aiGenerated ? 1 : 0,
      record.questionCount,
      JSON.stringify(record.questions),
      record.isSamplePreview ? 1 : 0,
    ]
  );
  await pool.query(
    `INSERT INTO quiz_versions (id, quiz_id, owner_id, version, title, questions_json)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, questions_json = EXCLUDED.questions_json`,
    [versionId, record.id, record.ownerId, record.version, record.title, JSON.stringify(record.questions)]
  );
  return record;
}

export async function dbModerateQuiz(
  quizId: string,
  reviewerUid: string,
  decision: 'approved' | 'rejected' | 'changes_requested',
  reviewNotes: string
): Promise<void> {
  const nextScope = decision === 'rejected' ? 'private' : 'shared';
  if (!pool) {
    const q = mem.quizzes.get(quizId);
    if (q) {
      q.moderationStatus = decision;
      q.reviewNotes = reviewNotes;
      q.reviewedBy = reviewerUid;
      q.libraryScope = nextScope;
      q.updatedAt = new Date().toISOString();
    }
    return;
  }
  await pool.query(
    `UPDATE quizzes SET moderation_status = $1, review_notes = $2, reviewed_by = $3, library_scope = $4, updated_at = CURRENT_TIMESTAMP
     WHERE id = $5`,
    [decision, reviewNotes, reviewerUid, nextScope, quizId]
  );
}

export async function dbDeleteQuiz(quizId: string): Promise<void> {
  if (!pool) {
    mem.quizzes.delete(quizId);
    return;
  }
  await pool.query('DELETE FROM quizzes WHERE id = $1', [quizId]);
}

// --- Assignments, Attempts & Badges ---

function mapAssignmentRow(r: QueryResultRow): Assignment {
  return {
    id: String(r.id),
    teacherId: String(r.teacher_id),
    teacherName: String(r.teacher_name),
    classId: String(r.class_id),
    className: String(r.class_name),
    assignedStudentIds: safeJsonParse<string[]>(r.assigned_student_ids_json, []),
    quizId: String(r.quiz_id),
    quizVersion: Number(r.quiz_version || 1),
    title: String(r.title),
    instructions: String(r.instructions || ''),
    mode: r.mode,
    grade: String(r.grade),
    learningArea: String(r.learning_area),
    openDate: String(r.open_date || ''),
    dueDate: String(r.due_date || ''),
    timeLimitMinutes: Number(r.time_limit_minutes || 0),
    maxAttempts: Number(r.max_attempts || 1),
    randomizeQuestions: Boolean(r.randomize_questions),
    randomizeAnswers: Boolean(r.randomize_answers),
    allowReview: Boolean(r.allow_review),
    studentQuestions: safeJsonParse<Assignment['studentQuestions']>(r.student_questions_json, []),
    encryptedAnswerKey: String(r.encrypted_answer_key),
    sharePin: r.share_pin ? String(r.share_pin) : undefined,
    shareEnabled: r.share_enabled === undefined || r.share_enabled === null ? true : Boolean(r.share_enabled),
    status: r.status,
    createdAt: toIso(r.created_at),
  };
}

export async function dbCreateAssignment(assignment: Assignment): Promise<Assignment> {
  const record: Assignment = {
    ...assignment,
    shareEnabled: assignment.shareEnabled !== false,
    createdAt: new Date().toISOString(),
  };
  if (!pool) {
    mem.assignments.set(record.id, record);
    return record;
  }
  await pool.query(
    `INSERT INTO assignments (
      id, teacher_id, teacher_name, class_id, class_name, assigned_student_ids_json, quiz_id, quiz_version,
      title, instructions, mode, grade, learning_area, open_date, due_date, time_limit_minutes, max_attempts,
      randomize_questions, randomize_answers, allow_review, student_questions_json, encrypted_answer_key,
      share_pin, share_enabled, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25)`,
    [
      record.id,
      record.teacherId,
      record.teacherName || '',
      record.classId,
      record.className,
      JSON.stringify(record.assignedStudentIds || []),
      record.quizId,
      record.quizVersion,
      record.title,
      record.instructions || '',
      record.mode,
      record.grade,
      record.learningArea,
      record.openDate || '',
      record.dueDate || '',
      record.timeLimitMinutes ?? 0,
      record.maxAttempts,
      record.randomizeQuestions ? 1 : 0,
      record.randomizeAnswers ? 1 : 0,
      record.allowReview ? 1 : 0,
      JSON.stringify(record.studentQuestions),
      record.encryptedAnswerKey,
      record.sharePin || null,
      record.shareEnabled !== false ? 1 : 0,
      record.status,
    ]
  );
  return record;
}

export async function dbGetAssignmentById(id: string): Promise<Assignment | null> {
  if (!pool) {
    const a = mem.assignments.get(id);
    return a ? { ...a } : null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM assignments WHERE id = $1 LIMIT 1', [id]);
  return rows.length > 0 ? mapAssignmentRow(rows[0]) : null;
}

export async function dbFindAssignmentBySharePin(pin: string): Promise<Assignment | null> {
  const cleanPin = pin.replace(/\D/g, '').slice(0, 12);
  if (!cleanPin) return null;
  if (!pool) {
    for (const a of mem.assignments.values()) {
      if (a.sharePin === cleanPin) return { ...a };
    }
    return null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM assignments WHERE share_pin = $1 LIMIT 1', [cleanPin]);
  return rows.length > 0 ? mapAssignmentRow(rows[0]) : null;
}

export async function dbUpdateAssignmentShare(
  id: string,
  updates: { sharePin?: string; shareEnabled?: boolean }
): Promise<Assignment | null> {
  const existing = await dbGetAssignmentById(id);
  if (!existing) return null;
  const nextPin = updates.sharePin !== undefined ? updates.sharePin : existing.sharePin;
  const nextEnabled = updates.shareEnabled !== undefined ? updates.shareEnabled : existing.shareEnabled !== false;
  if (!pool) {
    const updated: Assignment = {
      ...existing,
      sharePin: nextPin,
      shareEnabled: nextEnabled,
      updatedAt: new Date().toISOString(),
    };
    mem.assignments.set(id, updated);
    return { ...updated };
  }
  await pool.query(
    'UPDATE assignments SET share_pin = $1, share_enabled = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
    [nextPin || null, nextEnabled ? 1 : 0, id]
  );
  return dbGetAssignmentById(id);
}

export async function dbListAssignments(user: UserProfile): Promise<Assignment[]> {
  if (!pool) {
    const all = Array.from(mem.assignments.values());
    if (user.role === 'admin') return all;
    if (user.role === 'teacher' || user.role === 'reviewer') return all.filter((a) => a.teacherId === user.uid);
    return all.filter((a) => a.status === 'active' || a.status === 'closed');
  }
  const { rows } =
    user.role === 'admin'
      ? await pool.query<QueryResultRow>('SELECT * FROM assignments ORDER BY created_at DESC')
      : user.role === 'teacher' || user.role === 'reviewer'
        ? await pool.query<QueryResultRow>('SELECT * FROM assignments WHERE teacher_id = $1 ORDER BY created_at DESC', [user.uid])
        : await pool.query<QueryResultRow>("SELECT * FROM assignments WHERE status IN ('active', 'closed') ORDER BY created_at DESC");
  return rows.map(mapAssignmentRow);
}

function mapAttemptRow(r: QueryResultRow): AttemptRecord {
  return {
    id: String(r.id),
    assignmentId: String(r.assignment_id),
    teacherId: String(r.teacher_id),
    studentId: String(r.student_id),
    studentName: String(r.student_name),
    classId: String(r.class_id),
    quizId: String(r.quiz_id),
    quizVersion: Number(r.quiz_version || 1),
    learningArea: String(r.learning_area),
    grade: String(r.grade),
    mode: r.mode,
    score: Number(r.score || 0),
    maxScore: Number(r.max_score || 0),
    percentage: Number(r.percentage || 0),
    correctCount: Number(r.correct_count || 0),
    totalQuestions: Number(r.total_questions || 0),
    xpAwarded: Number(r.xp_awarded || 0),
    needsTeacherReview: Boolean(r.needs_teacher_review),
    teacherFeedback: r.teacher_feedback ? String(r.teacher_feedback) : undefined,
    responses: safeJsonParse<AttemptRecord['responses']>(r.responses_json, []),
    createdAt: toIso(r.created_at),
  };
}

export async function dbCreateAttempt(attempt: AttemptRecord): Promise<AttemptRecord> {
  const record: AttemptRecord = { ...attempt, createdAt: new Date().toISOString() };
  if (!pool) {
    mem.attempts.set(record.id, record);
    return record;
  }
  await pool.query(
    `INSERT INTO attempts (
      id, assignment_id, teacher_id, student_id, student_name, class_id, quiz_id, quiz_version,
      learning_area, grade, mode, score, max_score, percentage, correct_count, total_questions,
      xp_awarded, needs_teacher_review, teacher_feedback, responses_json
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
    [
      record.id,
      record.assignmentId,
      record.teacherId,
      record.studentId,
      record.studentName,
      record.classId,
      record.quizId,
      record.quizVersion ?? 1,
      record.learningArea || '',
      record.grade || '',
      record.mode || 'homework',
      record.score,
      record.maxScore,
      record.percentage,
      record.correctCount,
      record.totalQuestions,
      record.xpAwarded,
      record.needsTeacherReview ? 1 : 0,
      record.teacherFeedback || null,
      JSON.stringify(record.responses),
    ]
  );
  return record;
}

export async function dbGetAttemptById(id: string): Promise<AttemptRecord | null> {
  if (!pool) {
    const a = mem.attempts.get(id);
    return a ? { ...a } : null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM attempts WHERE id = $1 LIMIT 1', [id]);
  return rows.length > 0 ? mapAttemptRow(rows[0]) : null;
}

export async function dbListAttempts(user: UserProfile): Promise<AttemptRecord[]> {
  if (!pool) {
    const all = Array.from(mem.attempts.values());
    if (user.role === 'student') return all.filter((a) => a.studentId === user.uid);
    if (user.role === 'teacher') return all.filter((a) => a.teacherId === user.uid);
    return all;
  }
  const { rows } =
    user.role === 'student'
      ? await pool.query<QueryResultRow>('SELECT * FROM attempts WHERE student_id = $1 ORDER BY created_at DESC', [user.uid])
      : user.role === 'teacher'
        ? await pool.query<QueryResultRow>('SELECT * FROM attempts WHERE teacher_id = $1 ORDER BY created_at DESC', [user.uid])
        : await pool.query<QueryResultRow>('SELECT * FROM attempts ORDER BY created_at DESC');
  return rows.map(mapAttemptRow);
}

export async function dbTeacherReviewAttempt(
  id: string,
  score: number,
  percentage: number,
  teacherFeedback: string
): Promise<void> {
  if (!pool) {
    const a = mem.attempts.get(id);
    if (a) {
      a.score = score;
      a.percentage = percentage;
      a.needsTeacherReview = false;
      a.teacherFeedback = teacherFeedback;
    }
    return;
  }
  await pool.query(
    'UPDATE attempts SET score = $1, percentage = $2, needs_teacher_review = 0, teacher_feedback = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4',
    [score, percentage, teacherFeedback, id]
  );
}

export async function dbAddBadge(badge: BadgeRecord): Promise<void> {
  const record: BadgeRecord = { ...badge, createdAt: new Date().toISOString() };
  if (!pool) {
    mem.badges.set(record.id, record);
    return;
  }
  await pool.query(
    'INSERT INTO badges (id, student_id, title, description, category) VALUES ($1, $2, $3, $4, $5)',
    [record.id, record.studentId, record.title, record.description, record.category]
  );
}

export async function dbListBadges(studentId: string): Promise<BadgeRecord[]> {
  if (!pool) {
    return Array.from(mem.badges.values()).filter((b) => b.studentId === studentId);
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM badges WHERE student_id = $1 ORDER BY created_at DESC', [studentId]);
  return rows.map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    title: String(r.title),
    description: String(r.description),
    category: r.category,
    createdAt: toIso(r.created_at),
  }));
}

// --- Live Session Records, AI Quotas & Promo Media ---

export async function dbSaveLiveSessionRecord(record: LiveSessionSummary): Promise<void> {
  const createdAt = typeof record.createdAt === 'string' && record.createdAt ? record.createdAt : new Date().toISOString();
  if (!pool) {
    mem.liveRecords.set(record.id, { ...record, createdAt });
    return;
  }
  await pool.query(
    `INSERT INTO live_session_records (
      id, pin, host_id, host_name, quiz_id, quiz_title, grade, learning_area, mode,
      participant_count, average_accuracy, top_performers_json, ended_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    ON CONFLICT (id) DO UPDATE SET participant_count = EXCLUDED.participant_count, average_accuracy = EXCLUDED.average_accuracy`,
    [
      record.id,
      record.pin,
      record.hostId,
      record.hostName,
      record.quizId,
      record.quizTitle,
      record.grade || '',
      record.learningArea || '',
      record.mode,
      record.participantCount,
      record.averageAccuracy,
      JSON.stringify(record.topPlayers || []),
      createdAt,
    ]
  );
}

export async function dbListLiveSessionRecords(user: UserProfile): Promise<LiveSessionSummary[]> {
  if (!pool) {
    const all = Array.from(mem.liveRecords.values());
    return user.role === 'admin' ? all : all.filter((r) => r.hostId === user.uid);
  }
  const { rows } =
    user.role === 'admin'
      ? await pool.query<QueryResultRow>('SELECT * FROM live_session_records ORDER BY created_at DESC')
      : await pool.query<QueryResultRow>('SELECT * FROM live_session_records WHERE host_id = $1 ORDER BY created_at DESC', [user.uid]);
  return rows.map((r) => ({
    id: String(r.id),
    pin: String(r.pin),
    hostId: String(r.host_id),
    hostName: String(r.host_name),
    quizId: String(r.quiz_id),
    quizTitle: String(r.quiz_title),
    grade: String(r.grade || ''),
    learningArea: String(r.learning_area || ''),
    mode: r.mode === 'team' ? 'team' : 'individual',
    participantCount: Number(r.participant_count || 0),
    averageAccuracy: Number(r.average_accuracy || 0),
    topPlayers: safeJsonParse<LiveSessionSummary['topPlayers']>(r.top_performers_json, []),
    createdAt: r.ended_at ? String(r.ended_at) : toIso(r.created_at),
  }));
}

export async function dbGetOrInitAiQuota(userId: string, monthKey: string, defaultLimit: number): Promise<AiQuotaRecord> {
  const id = `${userId}_${monthKey}`;
  if (!pool) {
    const existing = mem.aiQuotas.get(id);
    if (existing) return { ...existing };
    const fresh: AiQuotaRecord = { id, userId, monthKey, usedCount: 0, monthlyLimit: defaultLimit, updatedAt: new Date().toISOString() };
    mem.aiQuotas.set(id, fresh);
    return fresh;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM ai_quotas WHERE id = $1 LIMIT 1', [id]);
  if (rows.length > 0) {
    const r = rows[0];
    return {
      id: String(r.id),
      userId: String(r.user_id),
      monthKey: String(r.month_key),
      usedCount: Number(r.used_count || 0),
      monthlyLimit: Number(r.monthly_limit ?? defaultLimit),
      updatedAt: toIso(r.updated_at),
    };
  }
  await pool.query(
    'INSERT INTO ai_quotas (id, user_id, month_key, used_count, monthly_limit) VALUES ($1, $2, $3, 0, $4)',
    [id, userId, monthKey, defaultLimit]
  );
  return { id, userId, monthKey, usedCount: 0, monthlyLimit: defaultLimit, updatedAt: new Date().toISOString() };
}

export async function dbIncrementAiQuota(id: string): Promise<AiQuotaRecord | null> {
  if (!pool) {
    const q = mem.aiQuotas.get(id);
    if (!q) return null;
    q.usedCount += 1;
    q.updatedAt = new Date().toISOString();
    return { ...q };
  }
  await pool.query('UPDATE ai_quotas SET used_count = used_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [id]);
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM ai_quotas WHERE id = $1 LIMIT 1', [id]);
  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    id: String(r.id),
    userId: String(r.user_id),
    monthKey: String(r.month_key),
    usedCount: Number(r.used_count || 0),
    monthlyLimit: Number(r.monthly_limit || 20),
    updatedAt: toIso(r.updated_at),
  };
}

export async function dbListPromoMedia(includeInactive = false): Promise<PromoMediaItem[]> {
  if (!pool) {
    return Array.from(mem.promoMedia.values())
      .filter((p) => includeInactive || p.active)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  const { rows } = includeInactive
    ? await pool.query<QueryResultRow>('SELECT * FROM promo_media ORDER BY display_order ASC')
    : await pool.query<QueryResultRow>('SELECT * FROM promo_media WHERE active = 1 ORDER BY display_order ASC');
  return rows.map((r) => ({
    id: String(r.id),
    type: r.type,
    title: String(r.title),
    subtitle: r.subtitle ? String(r.subtitle) : undefined,
    description: String(r.description || ''),
    mediaUrl: r.media_url ? String(r.media_url) : undefined,
    destinationUrl: r.destination_url ? String(r.destination_url) : undefined,
    ctaLabel: r.cta_label ? String(r.cta_label) : undefined,
    order: Number(r.display_order || 0),
    active: Boolean(r.active),
    startDate: r.start_date ? String(r.start_date) : undefined,
    endDate: r.end_date ? String(r.end_date) : undefined,
  }));
}

export async function dbSavePromoMedia(item: PromoMediaItem): Promise<PromoMediaItem> {
  if (!pool) {
    mem.promoMedia.set(item.id, item);
    return item;
  }
  await pool.query(
    `INSERT INTO promo_media (id, type, title, subtitle, description, media_url, destination_url, cta_label, display_order, active, start_date, end_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (id) DO UPDATE SET
       type = EXCLUDED.type, title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, description = EXCLUDED.description,
       media_url = EXCLUDED.media_url, destination_url = EXCLUDED.destination_url, cta_label = EXCLUDED.cta_label,
       display_order = EXCLUDED.display_order, active = EXCLUDED.active, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, updated_at = CURRENT_TIMESTAMP`,
    [
      item.id,
      item.type,
      item.title,
      item.subtitle || '',
      item.description,
      item.mediaUrl || '',
      item.destinationUrl || '',
      item.ctaLabel || '',
      Number(item.order || 0),
      item.active ? 1 : 0,
      item.startDate || null,
      item.endDate || null,
    ]
  );
  return item;
}

export async function dbDeletePromoMedia(id: string): Promise<void> {
  if (!pool) {
    mem.promoMedia.delete(id);
    return;
  }
  await pool.query('DELETE FROM promo_media WHERE id = $1', [id]);
}

// ============================================================================
// SUPERADMIN CMS: SITE SECTIONS/PARTS, CATEGORIES, POSTS, MEDIA & UPLOADS
// ============================================================================

export async function dbListSiteSections(includeHidden = false): Promise<SiteSectionItem[]> {
  if (!pool) {
    return Array.from(mem.siteSections.values())
      .filter((s) => includeHidden || s.visible)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  const { rows } = includeHidden
    ? await pool.query<QueryResultRow>('SELECT * FROM site_sections ORDER BY display_order ASC, updated_at DESC')
    : await pool.query<QueryResultRow>('SELECT * FROM site_sections WHERE visible = 1 ORDER BY display_order ASC, updated_at DESC');
  return rows.map((r) => ({
    id: String(r.id),
    pageKey: r.page_key,
    sectionKey: String(r.section_key),
    partType: r.part_type,
    title: String(r.title),
    subtitle: r.subtitle ? String(r.subtitle) : undefined,
    body: String(r.body || ''),
    mediaUrl: r.media_url ? String(r.media_url) : undefined,
    mediaType: r.media_type || 'none',
    ctaLabel: r.cta_label ? String(r.cta_label) : undefined,
    ctaUrl: r.cta_url ? String(r.cta_url) : undefined,
    order: Number(r.display_order || 0),
    visible: Boolean(r.visible),
    updatedBy: r.updated_by ? String(r.updated_by) : undefined,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  }));
}

export async function dbSaveSiteSection(item: SiteSectionItem): Promise<SiteSectionItem> {
  const now = new Date().toISOString();
  const record: SiteSectionItem = { ...item, updatedAt: now, createdAt: item.createdAt || now };
  if (!pool) {
    mem.siteSections.set(record.id, record);
    return record;
  }
  await pool.query(
    `INSERT INTO site_sections (
      id, page_key, section_key, part_type, title, subtitle, body, media_url, media_type, cta_label, cta_url, display_order, visible, updated_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    ON CONFLICT (id) DO UPDATE SET
      page_key = EXCLUDED.page_key, section_key = EXCLUDED.section_key, part_type = EXCLUDED.part_type,
      title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, body = EXCLUDED.body,
      media_url = EXCLUDED.media_url, media_type = EXCLUDED.media_type,
      cta_label = EXCLUDED.cta_label, cta_url = EXCLUDED.cta_url,
      display_order = EXCLUDED.display_order, visible = EXCLUDED.visible,
      updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP`,
    [
      record.id,
      record.pageKey,
      record.sectionKey,
      record.partType,
      record.title,
      record.subtitle || '',
      record.body,
      record.mediaUrl || '',
      record.mediaType,
      record.ctaLabel || '',
      record.ctaUrl || '',
      Number(record.order || 0),
      record.visible ? 1 : 0,
      record.updatedBy || 'superadmin_talksasa_root',
    ]
  );
  return record;
}

export async function dbDeleteSiteSection(id: string): Promise<void> {
  if (!pool) {
    mem.siteSections.delete(id);
    return;
  }
  await pool.query('DELETE FROM site_sections WHERE id = $1', [id]);
}

export async function dbListContentCategories(includeInactive = false): Promise<ContentCategory[]> {
  if (!pool) {
    return Array.from(mem.categories.values())
      .filter((c) => includeInactive || c.active)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  const { rows } = includeInactive
    ? await pool.query<QueryResultRow>('SELECT * FROM content_categories ORDER BY display_order ASC, name ASC')
    : await pool.query<QueryResultRow>('SELECT * FROM content_categories WHERE active = 1 ORDER BY display_order ASC, name ASC');
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    description: String(r.description || ''),
    color: String(r.color || '#6D28D9'),
    order: Number(r.display_order || 0),
    active: Boolean(r.active),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  }));
}

export async function dbSaveContentCategory(cat: ContentCategory): Promise<ContentCategory> {
  const now = new Date().toISOString();
  const record: ContentCategory = { ...cat, updatedAt: now, createdAt: cat.createdAt || now };
  if (!pool) {
    mem.categories.set(record.id, record);
    return record;
  }
  await pool.query(
    `INSERT INTO content_categories (id, name, slug, description, color, display_order, active)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name, slug = EXCLUDED.slug, description = EXCLUDED.description,
       color = EXCLUDED.color, display_order = EXCLUDED.display_order, active = EXCLUDED.active,
       updated_at = CURRENT_TIMESTAMP`,
    [record.id, record.name, record.slug, record.description, record.color, Number(record.order || 0), record.active ? 1 : 0]
  );
  return record;
}

export async function dbDeleteContentCategory(id: string): Promise<void> {
  if (!pool) {
    mem.categories.delete(id);
    return;
  }
  await pool.query('DELETE FROM content_categories WHERE id = $1', [id]);
}

export async function dbListCmsPosts(includeDrafts = false): Promise<CmsPost[]> {
  if (!pool) {
    return Array.from(mem.posts.values())
      .filter((p) => includeDrafts || p.status === 'published')
      .sort((a, b) => Number(b.featured) - Number(a.featured));
  }
  const { rows } = includeDrafts
    ? await pool.query<QueryResultRow>('SELECT * FROM cms_posts ORDER BY featured DESC, created_at DESC')
    : await pool.query<QueryResultRow>("SELECT * FROM cms_posts WHERE status = 'published' ORDER BY featured DESC, created_at DESC");
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    slug: String(r.slug),
    excerpt: String(r.excerpt || ''),
    body: String(r.body || ''),
    categoryId: r.category_id ? String(r.category_id) : undefined,
    categoryName: r.category_name ? String(r.category_name) : undefined,
    coverImageUrl: r.cover_image_url ? String(r.cover_image_url) : undefined,
    videoUrl: r.video_url ? String(r.video_url) : undefined,
    authorId: String(r.author_id),
    authorName: String(r.author_name),
    status: r.status === 'draft' ? 'draft' : 'published',
    featured: Boolean(r.featured),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  }));
}

export async function dbSaveCmsPost(post: CmsPost): Promise<CmsPost> {
  const now = new Date().toISOString();
  const record: CmsPost = { ...post, updatedAt: now, createdAt: post.createdAt || now };
  if (!pool) {
    mem.posts.set(record.id, record);
    return record;
  }
  await pool.query(
    `INSERT INTO cms_posts (
      id, title, slug, excerpt, body, category_id, category_name, cover_image_url, video_url, author_id, author_name, status, featured
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title, slug = EXCLUDED.slug, excerpt = EXCLUDED.excerpt, body = EXCLUDED.body,
      category_id = EXCLUDED.category_id, category_name = EXCLUDED.category_name,
      cover_image_url = EXCLUDED.cover_image_url, video_url = EXCLUDED.video_url,
      status = EXCLUDED.status, featured = EXCLUDED.featured, updated_at = CURRENT_TIMESTAMP`,
    [
      record.id,
      record.title,
      record.slug,
      record.excerpt,
      record.body,
      record.categoryId || null,
      record.categoryName || '',
      record.coverImageUrl || '',
      record.videoUrl || '',
      record.authorId,
      record.authorName,
      record.status,
      record.featured ? 1 : 0,
    ]
  );
  return record;
}

export async function dbDeleteCmsPost(id: string): Promise<void> {
  if (!pool) {
    mem.posts.delete(id);
    return;
  }
  await pool.query('DELETE FROM cms_posts WHERE id = $1', [id]);
}

function stripMediaBinary(rec: StoredMediaUploadRecord): MediaUploadItem {
  const { dataBase64: _ignored, ...publicItem } = rec;
  return publicItem;
}

export async function dbListMediaUploads(): Promise<MediaUploadItem[]> {
  if (!pool) {
    return Array.from(mem.mediaUploads.values()).map(stripMediaBinary);
  }
  const { rows } = await pool.query<QueryResultRow>(
    'SELECT id, title, media_type, category_id, mime_type, file_name, file_size, storage_url, uploaded_by, created_at, updated_at FROM media_uploads ORDER BY created_at DESC'
  );
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    mediaType: r.media_type,
    categoryId: r.category_id ? String(r.category_id) : undefined,
    mimeType: String(r.mime_type),
    fileName: String(r.file_name),
    fileSize: Number(r.file_size || 0),
    storageUrl: String(r.storage_url),
    uploadedBy: String(r.uploaded_by),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  }));
}

export async function dbGetMediaUploadBinary(id: string): Promise<StoredMediaUploadRecord | null> {
  if (!pool) {
    const rec = mem.mediaUploads.get(id);
    return rec ? { ...rec } : null;
  }
  const { rows } = await pool.query<QueryResultRow>('SELECT * FROM media_uploads WHERE id = $1 LIMIT 1', [id]);
  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    id: String(r.id),
    title: String(r.title),
    mediaType: r.media_type,
    categoryId: r.category_id ? String(r.category_id) : undefined,
    mimeType: String(r.mime_type),
    fileName: String(r.file_name),
    fileSize: Number(r.file_size || 0),
    storageUrl: String(r.storage_url),
    dataBase64: r.data_base64 ? String(r.data_base64) : null,
    uploadedBy: String(r.uploaded_by),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export async function dbSaveMediaUpload(
  item: MediaUploadItem,
  dataBase64?: string | null
): Promise<MediaUploadItem> {
  const now = new Date().toISOString();
  const existing = await dbGetMediaUploadBinary(item.id);
  const nextData = dataBase64 !== undefined ? dataBase64 : (existing?.dataBase64 ?? null);
  const record: StoredMediaUploadRecord = {
    ...item,
    dataBase64: nextData,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  if (!pool) {
    mem.mediaUploads.set(record.id, record);
    return stripMediaBinary(record);
  }
  await pool.query(
    `INSERT INTO media_uploads (id, title, media_type, category_id, mime_type, file_name, file_size, storage_url, data_base64, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET
       title = EXCLUDED.title, media_type = EXCLUDED.media_type, category_id = EXCLUDED.category_id,
       mime_type = EXCLUDED.mime_type, file_name = EXCLUDED.file_name, file_size = EXCLUDED.file_size,
       storage_url = EXCLUDED.storage_url, data_base64 = COALESCE(EXCLUDED.data_base64, media_uploads.data_base64),
       updated_at = CURRENT_TIMESTAMP`,
    [
      record.id,
      record.title,
      record.mediaType,
      record.categoryId || null,
      record.mimeType,
      record.fileName,
      record.fileSize,
      record.storageUrl,
      nextData,
      record.uploadedBy,
    ]
  );
  return stripMediaBinary(record);
}

export async function dbDeleteMediaUpload(id: string): Promise<void> {
  if (!pool) {
    mem.mediaUploads.delete(id);
    return;
  }
  await pool.query('DELETE FROM media_uploads WHERE id = $1', [id]);
}

// ============================================================================
// MYSQL / MARIADB FULL SQL EXPORT (PHPMYADMIN & TALKSASA COMPATIBLE)
// ============================================================================

function sqlVal(val: unknown): string {
  if (val === undefined || val === null) return 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '0';
  return mysql.escape(String(val));
}

function formatInsertUpsert(table: string, columns: string[], rows: unknown[][]): string[] {
  if (rows.length === 0) return [`-- No rows currently in \`${table}\``];
  const colList = columns.map((c) => `\`${c}\``).join(', ');
  const updateCols = columns
    .slice(1)
    .map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
    .join(', ');

  return rows.map((row) => {
    const valuesSql = row.map(sqlVal).join(', ');
    if (!updateCols) {
      return `INSERT IGNORE INTO \`${table}\` (${colList}) VALUES (${valuesSql});`;
    }
    return `INSERT INTO \`${table}\` (${colList}) VALUES (${valuesSql}) ON DUPLICATE KEY UPDATE ${updateCols};`;
  });
}

/**
 * Generates a complete, idempotent TalkSasa MySQL/MariaDB `.sql` dump containing all 14 table
 * definitions plus live rows. Password hashes are intentionally exported as NULL so credential
 * hashes are never exposed in downloaded SQL files.
 */
export async function dbExportMysqlDump(): Promise<{
  filename: string;
  sql: string;
  tableCounts: Record<string, number>;
}> {
  const exportedAt = new Date().toISOString();
  const dateStamp = exportedAt.slice(0, 10);
  const filename = `eduquiz_talksasa_export_${dateStamp}.sql`;

  const lines: string[] = [
    '-- ============================================================================',
    '-- EduQuiz by EduSmart Systems — Full TalkSasa MySQL / MariaDB Export',
    '-- Website: https://eduquizz.edusmart.co.ke',
    `-- Exported (UTC): ${exportedAt}`,
    '-- Import via TalkSasa cPanel -> phpMyAdmin -> Import',
    '-- Note: password_hash values are excluded (NULL) for account security.',
    '-- ============================================================================',
    '',
    'SET NAMES utf8mb4;',
    "SET time_zone = '+00:00';",
    'SET FOREIGN_KEY_CHECKS = 0;',
    '',
    '-- ----------------------------------------------------------------------------',
    '-- 1. SCHEMA DEFINITIONS',
    '-- ----------------------------------------------------------------------------',
    '',
  ];

  for (const ddl of SCHEMA_STATEMENTS) {
    lines.push(`${ddl.trim()};`, '');
  }

  lines.push(
    '-- ----------------------------------------------------------------------------',
    '-- 2. DATA EXPORT (IDEMPOTENT UPSERTS)',
    '-- ----------------------------------------------------------------------------',
    ''
  );

  const tableCounts: Record<string, number> = {};

  if (pool) {
    const tableSpecs: Array<{ name: string; columns: string[]; redactColumn?: string }> = [
      {
        name: 'platform_config',
        columns: ['id', 'default_monthly_ai_limit', 'max_students_per_teacher', 'max_live_participants', 'maintenance_mode', 'updated_by'],
      },
      {
        name: 'users',
        columns: [
          'uid', 'display_name', 'public_alias', 'email', 'password_hash', 'role', 'status',
          'school', 'county', 'grade_focus', 'avatar_color', 'active_student_count', 'xp', 'level', 'streak_days',
          'sound_enabled', 'reduced_motion', 'theme', 'show_on_leaderboards',
        ],
        redactColumn: 'password_hash',
      },
      {
        name: 'classes',
        columns: ['id', 'teacher_id', 'teacher_name', 'name', 'grade', 'learning_area', 'invite_code', 'active_count', 'competitions_enabled', 'show_rankings', 'archived'],
      },
      {
        name: 'class_memberships',
        columns: ['id', 'class_id', 'teacher_id', 'student_id', 'student_name', 'grade', 'learning_area', 'status'],
      },
      {
        name: 'curriculum_nodes',
        columns: ['id', 'grade', 'grade_band', 'learning_area', 'strand', 'sub_strand', 'learning_outcome', 'verification_status', 'source_note', 'updated_by'],
      },
      {
        name: 'quizzes',
        columns: [
          'id', 'owner_id', 'owner_name', 'title', 'description', 'grade', 'grade_band', 'learning_area', 'strand', 'sub_strand',
          'learning_outcome', 'difficulty', 'language', 'library_scope', 'moderation_status', 'review_notes', 'reviewed_by',
          'version', 'ai_generated', 'question_count', 'questions_json', 'is_sample_preview',
        ],
      },
      {
        name: 'quiz_versions',
        columns: ['id', 'quiz_id', 'owner_id', 'version', 'title', 'questions_json'],
      },
      {
        name: 'assignments',
        columns: [
          'id', 'teacher_id', 'teacher_name', 'class_id', 'class_name', 'assigned_student_ids_json', 'quiz_id', 'quiz_version',
          'title', 'instructions', 'mode', 'grade', 'learning_area', 'open_date', 'due_date', 'time_limit_minutes', 'max_attempts',
          'randomize_questions', 'randomize_answers', 'allow_review', 'student_questions_json', 'encrypted_answer_key',
          'share_pin', 'share_enabled', 'status',
        ],
      },
      {
        name: 'attempts',
        columns: [
          'id', 'assignment_id', 'teacher_id', 'student_id', 'student_name', 'class_id', 'quiz_id', 'quiz_version',
          'learning_area', 'grade', 'mode', 'score', 'max_score', 'percentage', 'correct_count', 'total_questions',
          'xp_awarded', 'needs_teacher_review', 'teacher_feedback', 'responses_json',
        ],
      },
      {
        name: 'badges',
        columns: ['id', 'student_id', 'title', 'description', 'category'],
      },
      {
        name: 'live_session_records',
        columns: ['id', 'pin', 'host_id', 'host_name', 'quiz_id', 'quiz_title', 'grade', 'learning_area', 'mode', 'participant_count', 'average_accuracy', 'top_performers_json', 'ended_at'],
      },
      {
        name: 'ai_quotas',
        columns: ['id', 'user_id', 'month_key', 'used_count', 'monthly_limit'],
      },
      {
        name: 'promo_media',
        columns: ['id', 'type', 'title', 'subtitle', 'description', 'media_url', 'destination_url', 'cta_label', 'display_order', 'active', 'start_date', 'end_date'],
      },
      {
        name: 'audit_logs',
        columns: ['id', 'actor_id', 'actor_email', 'action', 'target_type', 'target_id', 'summary'],
      },
      {
        name: 'site_sections',
        columns: ['id', 'page_key', 'section_key', 'part_type', 'title', 'subtitle', 'body', 'media_url', 'media_type', 'cta_label', 'cta_url', 'display_order', 'visible', 'updated_by'],
      },
      {
        name: 'content_categories',
        columns: ['id', 'name', 'slug', 'description', 'color', 'display_order', 'active'],
      },
      {
        name: 'cms_posts',
        columns: ['id', 'title', 'slug', 'excerpt', 'body', 'category_id', 'category_name', 'cover_image_url', 'video_url', 'author_id', 'author_name', 'status', 'featured'],
      },
      {
        name: 'media_uploads',
        columns: ['id', 'title', 'media_type', 'category_id', 'mime_type', 'file_name', 'file_size', 'storage_url', 'uploaded_by'],
      },
      {
        name: 'contact_enquiries',
        columns: ['id', 'full_name', 'email', 'school', 'message', 'source', 'status', 'admin_notes', 'read_at'],
      },
    ];

    for (const spec of tableSpecs) {
      const colSelect = spec.columns.map((c) => `"${c}"`).join(', ');
      const { rows } = await pool.query<QueryResultRow>(`SELECT ${colSelect} FROM "${spec.name}"`);
      tableCounts[spec.name] = rows.length;
      const matrix = rows.map((r) =>
        spec.columns.map((c) => (spec.redactColumn === c ? null : r[c]))
      );
      lines.push(`-- Table: ${spec.name} (${rows.length} rows)`);
      lines.push(...formatInsertUpsert(spec.name, spec.columns, matrix), '');
    }
  } else {
    const sections: Array<{ name: string; columns: string[]; rows: unknown[][] }> = [
      {
        name: 'platform_config',
        columns: ['id', 'default_monthly_ai_limit', 'max_students_per_teacher', 'max_live_participants', 'maintenance_mode', 'updated_by'],
        rows: [[
          'global',
          mem.config.defaultMonthlyAiLimit,
          mem.config.maxStudentsPerTeacher,
          mem.config.maxLiveParticipants,
          mem.config.maintenanceMode ? 1 : 0,
          mem.config.updatedBy || 'talksasa_seed',
        ]],
      },
      {
        name: 'users',
        columns: [
          'uid', 'display_name', 'public_alias', 'email', 'password_hash', 'role', 'status',
          'school', 'county', 'grade_focus', 'avatar_color', 'active_student_count', 'xp', 'level', 'streak_days',
          'sound_enabled', 'reduced_motion', 'theme', 'show_on_leaderboards',
        ],
        rows: Array.from(mem.users.values()).map((u) => [
          u.uid, u.displayName, u.publicAlias || '', u.email, null, u.role, u.status,
          u.school || '', u.county || 'Nairobi', u.gradeFocus || 'Grade 7', u.avatarColor || '#6D28D9',
          u.activeStudentCount, u.xp, u.level, u.streakDays,
          u.soundEnabled ? 1 : 0, u.reducedMotion ? 1 : 0, u.theme, u.showOnLeaderboards !== false ? 1 : 0,
        ]),
      },
      {
        name: 'classes',
        columns: ['id', 'teacher_id', 'teacher_name', 'name', 'grade', 'learning_area', 'invite_code', 'active_count', 'competitions_enabled', 'show_rankings', 'archived'],
        rows: Array.from(mem.classes.values()).map((c) => [
          c.id, c.teacherId, c.teacherName, c.name, c.grade, c.learningArea, c.inviteCode,
          c.activeCount, c.competitionsEnabled ? 1 : 0, c.showRankings ? 1 : 0, c.archived ? 1 : 0,
        ]),
      },
      {
        name: 'class_memberships',
        columns: ['id', 'class_id', 'teacher_id', 'student_id', 'student_name', 'grade', 'learning_area', 'status'],
        rows: Array.from(mem.memberships.values()).map((m) => [
          m.id, m.classId, m.teacherId, m.studentId, m.studentName, m.grade, m.learningArea, m.status,
        ]),
      },
      {
        name: 'curriculum_nodes',
        columns: ['id', 'grade', 'grade_band', 'learning_area', 'strand', 'sub_strand', 'learning_outcome', 'verification_status', 'source_note', 'updated_by'],
        rows: Array.from(mem.curriculum.values()).map((n) => [
          n.id, n.grade, n.gradeBand, n.learningArea, n.strand, n.subStrand, n.learningOutcome, n.verificationStatus, n.sourceNote || '', n.updatedBy,
        ]),
      },
      {
        name: 'quizzes',
        columns: [
          'id', 'owner_id', 'owner_name', 'title', 'description', 'grade', 'grade_band', 'learning_area', 'strand', 'sub_strand',
          'learning_outcome', 'difficulty', 'language', 'library_scope', 'moderation_status', 'review_notes', 'reviewed_by',
          'version', 'ai_generated', 'question_count', 'questions_json', 'is_sample_preview',
        ],
        rows: Array.from(mem.quizzes.values()).map((q) => [
          q.id, q.ownerId, q.ownerName, q.title, q.description || '', q.grade, q.gradeBand, q.learningArea, q.strand || '', q.subStrand || '',
          q.learningOutcome || '', q.difficulty, q.language, q.libraryScope, q.moderationStatus, q.reviewNotes || null, q.reviewedBy || null,
          q.version, q.aiGenerated ? 1 : 0, q.questionCount, JSON.stringify(q.questions), q.isSamplePreview ? 1 : 0,
        ]),
      },
      {
        name: 'quiz_versions',
        columns: ['id', 'quiz_id', 'owner_id', 'version', 'title', 'questions_json'],
        rows: Array.from(mem.quizVersions.values()).map((v) => [
          v.id, v.quizId, v.ownerId, v.version, v.title, JSON.stringify(v.questions),
        ]),
      },
      {
        name: 'assignments',
        columns: [
          'id', 'teacher_id', 'teacher_name', 'class_id', 'class_name', 'assigned_student_ids_json', 'quiz_id', 'quiz_version',
          'title', 'instructions', 'mode', 'grade', 'learning_area', 'open_date', 'due_date', 'time_limit_minutes', 'max_attempts',
          'randomize_questions', 'randomize_answers', 'allow_review', 'student_questions_json', 'encrypted_answer_key',
          'share_pin', 'share_enabled', 'status',
        ],
        rows: Array.from(mem.assignments.values()).map((a) => [
          a.id, a.teacherId, a.teacherName || '', a.classId, a.className, JSON.stringify(a.assignedStudentIds || []),
          a.quizId, a.quizVersion, a.title, a.instructions || '', a.mode, a.grade, a.learningArea, a.openDate || '', a.dueDate || '',
          a.timeLimitMinutes ?? 0, a.maxAttempts, a.randomizeQuestions ? 1 : 0, a.randomizeAnswers ? 1 : 0, a.allowReview !== false ? 1 : 0,
          JSON.stringify(a.studentQuestions), a.encryptedAnswerKey, a.sharePin || null, a.shareEnabled !== false ? 1 : 0, a.status,
        ]),
      },
      {
        name: 'attempts',
        columns: [
          'id', 'assignment_id', 'teacher_id', 'student_id', 'student_name', 'class_id', 'quiz_id', 'quiz_version',
          'learning_area', 'grade', 'mode', 'score', 'max_score', 'percentage', 'correct_count', 'total_questions',
          'xp_awarded', 'needs_teacher_review', 'teacher_feedback', 'responses_json',
        ],
        rows: Array.from(mem.attempts.values()).map((a) => [
          a.id, a.assignmentId, a.teacherId, a.studentId, a.studentName, a.classId, a.quizId, a.quizVersion ?? 1,
          a.learningArea || '', a.grade || '', a.mode || 'homework', a.score, a.maxScore, a.percentage,
          a.correctCount, a.totalQuestions, a.xpAwarded, a.needsTeacherReview ? 1 : 0, a.teacherFeedback || null,
          JSON.stringify(a.responses),
        ]),
      },
      {
        name: 'badges',
        columns: ['id', 'student_id', 'title', 'description', 'category'],
        rows: Array.from(mem.badges.values()).map((b) => [b.id, b.studentId, b.title, b.description, b.category]),
      },
      {
        name: 'live_session_records',
        columns: ['id', 'pin', 'host_id', 'host_name', 'quiz_id', 'quiz_title', 'grade', 'learning_area', 'mode', 'participant_count', 'average_accuracy', 'top_performers_json', 'ended_at'],
        rows: Array.from(mem.liveRecords.values()).map((r) => [
          r.id, r.pin, r.hostId, r.hostName, r.quizId, r.quizTitle, r.grade || '', r.learningArea || '', r.mode,
          r.participantCount, r.averageAccuracy, JSON.stringify(r.topPlayers || []),
          typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : exportedAt,
        ]),
      },
      {
        name: 'ai_quotas',
        columns: ['id', 'user_id', 'month_key', 'used_count', 'monthly_limit'],
        rows: Array.from(mem.aiQuotas.values()).map((q) => [q.id, q.userId, q.monthKey, q.usedCount, q.monthlyLimit]),
      },
      {
        name: 'promo_media',
        columns: ['id', 'type', 'title', 'subtitle', 'description', 'media_url', 'destination_url', 'cta_label', 'display_order', 'active', 'start_date', 'end_date'],
        rows: Array.from(mem.promoMedia.values()).map((p) => [
          p.id, p.type, p.title, p.subtitle || '', p.description, p.mediaUrl || '', p.destinationUrl || '',
          p.ctaLabel || '', p.order, p.active ? 1 : 0, p.startDate || null, p.endDate || null,
        ]),
      },
      {
        name: 'audit_logs',
        columns: ['id', 'actor_id', 'actor_email', 'action', 'target_type', 'target_id', 'summary'],
        rows: mem.auditLogs.map((l) => [l.id, l.actorId, l.actorEmail, l.action, l.targetType, l.targetId, l.summary]),
      },
      {
        name: 'site_sections',
        columns: ['id', 'page_key', 'section_key', 'part_type', 'title', 'subtitle', 'body', 'media_url', 'media_type', 'cta_label', 'cta_url', 'display_order', 'visible', 'updated_by'],
        rows: Array.from(mem.siteSections.values()).map((s) => [
          s.id, s.pageKey, s.sectionKey, s.partType, s.title, s.subtitle || '', s.body, s.mediaUrl || '', s.mediaType, s.ctaLabel || '', s.ctaUrl || '', s.order, s.visible ? 1 : 0, s.updatedBy || 'superadmin_talksasa_root',
        ]),
      },
      {
        name: 'content_categories',
        columns: ['id', 'name', 'slug', 'description', 'color', 'display_order', 'active'],
        rows: Array.from(mem.categories.values()).map((c) => [
          c.id, c.name, c.slug, c.description, c.color, c.order, c.active ? 1 : 0,
        ]),
      },
      {
        name: 'cms_posts',
        columns: ['id', 'title', 'slug', 'excerpt', 'body', 'category_id', 'category_name', 'cover_image_url', 'video_url', 'author_id', 'author_name', 'status', 'featured'],
        rows: Array.from(mem.posts.values()).map((p) => [
          p.id, p.title, p.slug, p.excerpt, p.body, p.categoryId || null, p.categoryName || '', p.coverImageUrl || '', p.videoUrl || '', p.authorId, p.authorName, p.status, p.featured ? 1 : 0,
        ]),
      },
      {
        name: 'media_uploads',
        columns: ['id', 'title', 'media_type', 'category_id', 'mime_type', 'file_name', 'file_size', 'storage_url', 'uploaded_by'],
        rows: Array.from(mem.mediaUploads.values()).map((m) => [
          m.id, m.title, m.mediaType, m.categoryId || null, m.mimeType, m.fileName, m.fileSize, m.storageUrl, m.uploadedBy,
        ]),
      },
      {
        name: 'contact_enquiries',
        columns: ['id', 'full_name', 'email', 'school', 'message', 'source', 'status', 'admin_notes', 'read_at'],
        rows: Array.from(mem.contactEnquiries.values()).map((e) => [
          e.id, e.fullName, e.email, e.school || '', e.message, e.source || 'contact_modal', e.status, e.adminNotes || '', e.readAt || null,
        ]),
      },
    ];

    for (const sec of sections) {
      tableCounts[sec.name] = sec.rows.length;
      lines.push(`-- Table: ${sec.name} (${sec.rows.length} rows)`);
      lines.push(...formatInsertUpsert(sec.name, sec.columns, sec.rows), '');
    }
  }

  lines.push('SET FOREIGN_KEY_CHECKS = 1;', '');
  return { filename, sql: lines.join('\n'), tableCounts };
}

// =====================================================================
// Anonymous Q&A Sessions & Responses (Strictly Zero Participant Identity)
// =====================================================================

function mapAnonSessionRow(r: QueryResultRow): AnonymousQaSession {
  return {
    id: String(r.id),
    code: String(r.code),
    hostId: String(r.host_id),
    hostName: String(r.host_name),
    questionPrompt: String(r.question_prompt),
    questionType: r.question_type === 'choice' ? 'choice' : 'open',
    options: safeJsonParse<string[]>(r.options_json, []),
    questionIndex: Number(r.question_index) || 1,
    grade: String(r.grade || ''),
    learningArea: String(r.learning_area || ''),
    acceptingResponses: Boolean(r.accepting_responses),
    allowMultipleResponses: Boolean(r.allow_multiple_responses),
    shareResponsesWithParticipants: Boolean(r.share_responses_with_participants),
    status: r.status === 'ended' ? 'ended' : 'active',
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

function mapAnonResponseRow(r: QueryResultRow): AnonymousResponseItem {
  return {
    id: String(r.id),
    sessionId: String(r.session_id),
    questionIndex: Number(r.question_index) || 1,
    content: String(r.content),
    createdAt: toIso(r.created_at),
  };
}

export async function dbCreateAnonymousSession(
  session: Omit<AnonymousQaSession, 'createdAt' | 'updatedAt'>
): Promise<AnonymousQaSession> {
  const now = new Date().toISOString();
  const full: AnonymousQaSession = {
    ...session,
    createdAt: now,
    updatedAt: now,
  };
  if (pool) {
    await pool.query(
      `INSERT INTO anonymous_qa_sessions
        (id, code, host_id, host_name, question_prompt, question_type, options_json, question_index,
         grade, learning_area, accepting_responses, allow_multiple_responses, share_responses_with_participants, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        full.id,
        full.code,
        full.hostId,
        full.hostName,
        full.questionPrompt,
        full.questionType,
        JSON.stringify(full.options || []),
        full.questionIndex,
        full.grade || '',
        full.learningArea || '',
        full.acceptingResponses ? 1 : 0,
        full.allowMultipleResponses ? 1 : 0,
        full.shareResponsesWithParticipants ? 1 : 0,
        full.status,
      ]
    );
    return (await dbGetAnonymousSessionById(full.id)) || full;
  }
  mem.anonSessions.set(full.id, full);
  return full;
}

export async function dbGetAnonymousSessionById(id: string): Promise<AnonymousQaSession | null> {
  if (pool) {
    const res = await pool.query(`SELECT * FROM anonymous_qa_sessions WHERE id = $1 LIMIT 1`, [id]);
    return res.rows[0] ? mapAnonSessionRow(res.rows[0]) : null;
  }
  return mem.anonSessions.get(id) || null;
}

export async function dbFindAnonymousSessionByCode(code: string): Promise<AnonymousQaSession | null> {
  const clean = code.trim();
  if (!clean) return null;
  if (pool) {
    const res = await pool.query(`SELECT * FROM anonymous_qa_sessions WHERE code = $1 LIMIT 1`, [clean]);
    return res.rows[0] ? mapAnonSessionRow(res.rows[0]) : null;
  }
  return Array.from(mem.anonSessions.values()).find((s) => s.code === clean) || null;
}

export async function dbListAnonymousSessionsByHost(
  hostId: string,
  includeAll = false
): Promise<AnonymousQaSession[]> {
  if (pool) {
    const res = includeAll
      ? await pool.query(`SELECT * FROM anonymous_qa_sessions ORDER BY created_at DESC LIMIT 60`)
      : await pool.query(
          `SELECT * FROM anonymous_qa_sessions WHERE host_id = $1 ORDER BY created_at DESC LIMIT 60`,
          [hostId]
        );
    return res.rows.map(mapAnonSessionRow);
  }
  return Array.from(mem.anonSessions.values())
    .filter((s) => includeAll || s.hostId === hostId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 60);
}

export async function dbUpdateAnonymousSession(
  id: string,
  patch: Partial<
    Pick<
      AnonymousQaSession,
      | 'questionPrompt'
      | 'questionType'
      | 'options'
      | 'questionIndex'
      | 'grade'
      | 'learningArea'
      | 'acceptingResponses'
      | 'allowMultipleResponses'
      | 'shareResponsesWithParticipants'
      | 'status'
    >
  >
): Promise<AnonymousQaSession | null> {
  const existing = await dbGetAnonymousSessionById(id);
  if (!existing) return null;

  const updated: AnonymousQaSession = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  if (pool) {
    await pool.query(
      `UPDATE anonymous_qa_sessions
       SET question_prompt = $1,
           question_type = $2,
           options_json = $3,
           question_index = $4,
           grade = $5,
           learning_area = $6,
           accepting_responses = $7,
           allow_multiple_responses = $8,
           share_responses_with_participants = $9,
           status = $10,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $11`,
      [
        updated.questionPrompt,
        updated.questionType,
        JSON.stringify(updated.options || []),
        updated.questionIndex,
        updated.grade || '',
        updated.learningArea || '',
        updated.acceptingResponses ? 1 : 0,
        updated.allowMultipleResponses ? 1 : 0,
        updated.shareResponsesWithParticipants ? 1 : 0,
        updated.status,
        id,
      ]
    );
    return (await dbGetAnonymousSessionById(id)) || updated;
  }
  mem.anonSessions.set(id, updated);
  return updated;
}

export async function dbAddAnonymousResponse(
  response: Omit<AnonymousResponseItem, 'createdAt'>
): Promise<AnonymousResponseItem> {
  const full: AnonymousResponseItem = {
    id: response.id,
    sessionId: response.sessionId,
    questionIndex: response.questionIndex,
    content: response.content,
    createdAt: new Date().toISOString(),
  };
  if (pool) {
    await pool.query(
      `INSERT INTO anonymous_qa_responses (id, session_id, question_index, content)
       VALUES ($1, $2, $3, $4)`,
      [full.id, full.sessionId, full.questionIndex, full.content]
    );
    return full;
  }
  mem.anonResponses.set(full.id, full);
  return full;
}

export async function dbListAnonymousResponses(
  sessionId: string,
  questionIndex?: number
): Promise<AnonymousResponseItem[]> {
  if (pool) {
    const res =
      typeof questionIndex === 'number'
        ? await pool.query(
            `SELECT * FROM anonymous_qa_responses WHERE session_id = $1 AND question_index = $2 ORDER BY created_at DESC`,
            [sessionId, questionIndex]
          )
        : await pool.query(
            `SELECT * FROM anonymous_qa_responses WHERE session_id = $1 ORDER BY created_at DESC`,
            [sessionId]
          );
    return res.rows.map(mapAnonResponseRow);
  }
  return Array.from(mem.anonResponses.values())
    .filter(
      (r) =>
        r.sessionId === sessionId &&
        (typeof questionIndex !== 'number' || r.questionIndex === questionIndex)
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function dbDeleteAnonymousResponse(sessionId: string, responseId: string): Promise<boolean> {
  if (pool) {
    const res = await pool.query(
      `DELETE FROM anonymous_qa_responses WHERE id = $1 AND session_id = $2`,
      [responseId, sessionId]
    );
    return (res.rowCount || 0) > 0;
  }
  const item = mem.anonResponses.get(responseId);
  if (!item || item.sessionId !== sessionId) return false;
  mem.anonResponses.delete(responseId);
  return true;
}

// ============================================================================
// CONTACT ENQUIRIES & SUPERADMIN NOTIFICATIONS INBOX
// ============================================================================

function mapContactEnquiryRow(r: QueryResultRow): ContactEnquiry {
  const rawStatus = String(r.status || 'unread');
  const status: ContactEnquiryStatus =
    rawStatus === 'read' || rawStatus === 'replied' || rawStatus === 'archived'
      ? rawStatus
      : 'unread';
  return {
    id: String(r.id),
    fullName: String(r.full_name || ''),
    email: String(r.email || ''),
    school: String(r.school || ''),
    message: String(r.message || ''),
    source: String(r.source || 'contact_modal'),
    status,
    adminNotes: String(r.admin_notes || ''),
    readAt: r.read_at ? toIso(r.read_at) : undefined,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export async function dbCreateContactEnquiry(input: {
  id: string;
  fullName: string;
  email: string;
  school: string;
  message: string;
  source?: string;
}): Promise<ContactEnquiry> {
  const now = new Date().toISOString();
  const full: ContactEnquiry = {
    id: input.id,
    fullName: input.fullName,
    email: input.email,
    school: input.school,
    message: input.message,
    source: input.source || 'contact_modal',
    status: 'unread',
    adminNotes: '',
    createdAt: now,
    updatedAt: now,
  };
  if (pool) {
    await pool.query(
      `INSERT INTO contact_enquiries (id, full_name, email, school, message, source, status, admin_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        full.id,
        full.fullName,
        full.email,
        full.school,
        full.message,
        full.source || 'contact_modal',
        full.status,
        '',
      ]
    );
    return (await dbGetContactEnquiryById(full.id)) || full;
  }
  mem.contactEnquiries.set(full.id, full);
  return full;
}

export async function dbGetContactEnquiryById(id: string): Promise<ContactEnquiry | null> {
  if (pool) {
    const res = await pool.query(`SELECT * FROM contact_enquiries WHERE id = $1 LIMIT 1`, [id]);
    return res.rows[0] ? mapContactEnquiryRow(res.rows[0]) : null;
  }
  return mem.contactEnquiries.get(id) || null;
}

export async function dbListContactEnquiries(limit = 200): Promise<ContactEnquiry[]> {
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 200));
  if (pool) {
    const res = await pool.query(
      `SELECT * FROM contact_enquiries ORDER BY created_at DESC LIMIT $1`,
      [safeLimit]
    );
    return res.rows.map(mapContactEnquiryRow);
  }
  return Array.from(mem.contactEnquiries.values())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, safeLimit);
}

export async function dbCountUnreadContactEnquiries(): Promise<number> {
  if (pool) {
    const res = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM contact_enquiries WHERE status = 'unread'`
    );
    return Number(res.rows[0]?.cnt || 0);
  }
  let count = 0;
  for (const item of mem.contactEnquiries.values()) {
    if (item.status === 'unread') count += 1;
  }
  return count;
}

export async function dbUpdateContactEnquiry(
  id: string,
  patch: { status?: ContactEnquiryStatus; adminNotes?: string }
): Promise<ContactEnquiry | null> {
  const existing = await dbGetContactEnquiryById(id);
  if (!existing) return null;

  const nextStatus: ContactEnquiryStatus = patch.status || existing.status;
  const nextNotes =
    typeof patch.adminNotes === 'string' ? patch.adminNotes : existing.adminNotes || '';
  const now = new Date().toISOString();
  const nextReadAt =
    nextStatus === 'unread'
      ? undefined
      : existing.readAt || now;

  const updated: ContactEnquiry = {
    ...existing,
    status: nextStatus,
    adminNotes: nextNotes,
    readAt: nextReadAt,
    updatedAt: now,
  };

  if (pool) {
    await pool.query(
      `UPDATE contact_enquiries
       SET status = $1,
           admin_notes = $2,
           read_at = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [updated.status, updated.adminNotes || '', updated.readAt || null, id]
    );
    return (await dbGetContactEnquiryById(id)) || updated;
  }
  mem.contactEnquiries.set(id, updated);
  return updated;
}

export async function dbMarkAllContactEnquiriesRead(): Promise<number> {
  const now = new Date().toISOString();
  if (pool) {
    const res = await pool.query(
      `UPDATE contact_enquiries
       SET status = 'read',
           read_at = COALESCE(read_at, CURRENT_TIMESTAMP),
           updated_at = CURRENT_TIMESTAMP
       WHERE status = 'unread'`
    );
    return Number(res.rowCount || 0);
  }
  let updatedCount = 0;
  for (const [id, item] of mem.contactEnquiries.entries()) {
    if (item.status === 'unread') {
      mem.contactEnquiries.set(id, {
        ...item,
        status: 'read',
        readAt: item.readAt || now,
        updatedAt: now,
      });
      updatedCount += 1;
    }
  }
  return updatedCount;
}

export async function dbDeleteContactEnquiry(id: string): Promise<boolean> {
  if (pool) {
    const res = await pool.query(`DELETE FROM contact_enquiries WHERE id = $1`, [id]);
    return (res.rowCount || 0) > 0;
  }
  return mem.contactEnquiries.delete(id);
}



