-- ============================================================================
-- EduQuiz by EduSmart Systems — Full TalkSasa MySQL / MariaDB Export
-- Website: https://eduquizz.edusmart.co.ke
-- Exported (UTC): 2026-12-04T18:23:03.709Z
-- Import via TalkSasa cPanel -> phpMyAdmin -> Import
-- Note: password_hash values are excluded (NULL) for account security.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. SCHEMA DEFINITIONS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS platform_config (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    default_monthly_ai_limit INT NOT NULL DEFAULT 20,
    max_students_per_teacher INT NOT NULL DEFAULT 50,
    max_live_participants INT NOT NULL DEFAULT 50,
    maintenance_mode TINYINT(1) NOT NULL DEFAULT 0,
    updated_by VARCHAR(128) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS classes (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS class_memberships (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS curriculum_nodes (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quizzes (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_versions (
    id VARCHAR(160) NOT NULL PRIMARY KEY,
    quiz_id VARCHAR(128) NOT NULL,
    owner_id VARCHAR(128) NOT NULL,
    version INT NOT NULL,
    title VARCHAR(140) NOT NULL,
    questions_json LONGTEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assignments (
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
    status ENUM('scheduled', 'active', 'closed') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attempts (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS badges (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    student_id VARCHAR(128) NOT NULL,
    title VARCHAR(100) NOT NULL,
    description VARCHAR(255) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'milestone',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS live_session_records (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_quotas (
    id VARCHAR(160) NOT NULL PRIMARY KEY,
    user_id VARCHAR(128) NOT NULL,
    month_key VARCHAR(16) NOT NULL,
    used_count INT NOT NULL DEFAULT 0,
    monthly_limit INT NOT NULL DEFAULT 20,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promo_media (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(128) NOT NULL PRIMARY KEY,
    actor_id VARCHAR(128) NOT NULL,
    actor_email VARCHAR(160) NOT NULL,
    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(60) NOT NULL,
    target_id VARCHAR(128) NOT NULL,
    summary VARCHAR(300) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. DATA EXPORT (IDEMPOTENT UPSERTS)
-- ----------------------------------------------------------------------------

-- Table: platform_config (1 rows)
INSERT INTO `platform_config` (`id`, `default_monthly_ai_limit`, `max_students_per_teacher`, `max_live_participants`, `maintenance_mode`, `updated_by`) VALUES ('global', 20, 50, 50, 0, 'talksasa_seed') ON DUPLICATE KEY UPDATE `default_monthly_ai_limit` = VALUES(`default_monthly_ai_limit`), `max_students_per_teacher` = VALUES(`max_students_per_teacher`), `max_live_participants` = VALUES(`max_live_participants`), `maintenance_mode` = VALUES(`maintenance_mode`), `updated_by` = VALUES(`updated_by`);

-- Table: users (1 rows)
INSERT INTO `users` (`uid`, `display_name`, `public_alias`, `email`, `password_hash`, `role`, `status`, `school`, `county`, `grade_focus`, `avatar_color`, `active_student_count`, `xp`, `level`, `streak_days`, `sound_enabled`, `reduced_motion`, `theme`, `show_on_leaderboards`) VALUES ('superadmin_talksasa_root', 'EduQuiz Super Administrator', 'SuperAdmin', 'sadc@gadsasystems.co.ke', NULL, 'admin', 'active', 'EduSmart Systems', 'Nairobi', 'Grade 7', '#6D28D9', 0, 0, 1, 0, 1, 0, 'light', 0) ON DUPLICATE KEY UPDATE `display_name` = VALUES(`display_name`), `public_alias` = VALUES(`public_alias`), `email` = VALUES(`email`), `password_hash` = VALUES(`password_hash`), `role` = VALUES(`role`), `status` = VALUES(`status`), `school` = VALUES(`school`), `county` = VALUES(`county`), `grade_focus` = VALUES(`grade_focus`), `avatar_color` = VALUES(`avatar_color`), `active_student_count` = VALUES(`active_student_count`), `xp` = VALUES(`xp`), `level` = VALUES(`level`), `streak_days` = VALUES(`streak_days`), `sound_enabled` = VALUES(`sound_enabled`), `reduced_motion` = VALUES(`reduced_motion`), `theme` = VALUES(`theme`), `show_on_leaderboards` = VALUES(`show_on_leaderboards`);

-- Table: classes (0 rows)
-- No rows currently in `classes`

-- Table: class_memberships (0 rows)
-- No rows currently in `class_memberships`

-- Table: curriculum_nodes (6 rows)
INSERT INTO `curriculum_nodes` (`id`, `grade`, `grade_band`, `learning_area`, `strand`, `sub_strand`, `learning_outcome`, `verification_status`, `source_note`, `updated_by`) VALUES ('cbc_g3_math', 'Grade 3', 'Grades 1-3', 'Mathematics', 'Numbers', 'Addition and Subtraction within 1,000', 'Add and subtract whole numbers up to 1,000 in everyday contexts.', 'verified', 'Kenyan CBC Lower Primary Core', 'talksasa_seed') ON DUPLICATE KEY UPDATE `grade` = VALUES(`grade`), `grade_band` = VALUES(`grade_band`), `learning_area` = VALUES(`learning_area`), `strand` = VALUES(`strand`), `sub_strand` = VALUES(`sub_strand`), `learning_outcome` = VALUES(`learning_outcome`), `verification_status` = VALUES(`verification_status`), `source_note` = VALUES(`source_note`), `updated_by` = VALUES(`updated_by`);
INSERT INTO `curriculum_nodes` (`id`, `grade`, `grade_band`, `learning_area`, `strand`, `sub_strand`, `learning_outcome`, `verification_status`, `source_note`, `updated_by`) VALUES ('cbc_g5_sci', 'Grade 5', 'Grades 4-6', 'Integrated Science', 'Living Things', 'Plants and Classification', 'Classify local flowering and non-flowering plants in the community.', 'verified', 'Kenyan CBC Upper Primary Core', 'talksasa_seed') ON DUPLICATE KEY UPDATE `grade` = VALUES(`grade`), `grade_band` = VALUES(`grade_band`), `learning_area` = VALUES(`learning_area`), `strand` = VALUES(`strand`), `sub_strand` = VALUES(`sub_strand`), `learning_outcome` = VALUES(`learning_outcome`), `verification_status` = VALUES(`verification_status`), `source_note` = VALUES(`source_note`), `updated_by` = VALUES(`updated_by`);
INSERT INTO `curriculum_nodes` (`id`, `grade`, `grade_band`, `learning_area`, `strand`, `sub_strand`, `learning_outcome`, `verification_status`, `source_note`, `updated_by`) VALUES ('cbc_g7_sci', 'Grade 7', 'Grades 7-9', 'Integrated Science', 'Mixtures, Elements and Compounds', 'Separation of Mixtures', 'Identify and justify appropriate laboratory separation methods.', 'verified', 'Kenyan CBC Junior School Core', 'talksasa_seed') ON DUPLICATE KEY UPDATE `grade` = VALUES(`grade`), `grade_band` = VALUES(`grade_band`), `learning_area` = VALUES(`learning_area`), `strand` = VALUES(`strand`), `sub_strand` = VALUES(`sub_strand`), `learning_outcome` = VALUES(`learning_outcome`), `verification_status` = VALUES(`verification_status`), `source_note` = VALUES(`source_note`), `updated_by` = VALUES(`updated_by`);
INSERT INTO `curriculum_nodes` (`id`, `grade`, `grade_band`, `learning_area`, `strand`, `sub_strand`, `learning_outcome`, `verification_status`, `source_note`, `updated_by`) VALUES ('cbc_g8_math', 'Grade 8', 'Grades 7-9', 'Mathematics', 'Algebra', 'Linear Equations in One Unknown', 'Formulate and solve real-world one-variable linear equations.', 'verified', 'Kenyan CBC Junior School Core', 'talksasa_seed') ON DUPLICATE KEY UPDATE `grade` = VALUES(`grade`), `grade_band` = VALUES(`grade_band`), `learning_area` = VALUES(`learning_area`), `strand` = VALUES(`strand`), `sub_strand` = VALUES(`sub_strand`), `learning_outcome` = VALUES(`learning_outcome`), `verification_status` = VALUES(`verification_status`), `source_note` = VALUES(`source_note`), `updated_by` = VALUES(`updated_by`);
INSERT INTO `curriculum_nodes` (`id`, `grade`, `grade_band`, `learning_area`, `strand`, `sub_strand`, `learning_outcome`, `verification_status`, `source_note`, `updated_by`) VALUES ('cbc_g9_kisw', 'Grade 9', 'Grades 7-9', 'Kiswahili', 'Sarufi', 'Ngeli za Nomino', 'Kutumia ngeli za nomino kwa usahihi katika sentensi na methali.', 'verified', 'Kenyan CBC Junior School Core', 'talksasa_seed') ON DUPLICATE KEY UPDATE `grade` = VALUES(`grade`), `grade_band` = VALUES(`grade_band`), `learning_area` = VALUES(`learning_area`), `strand` = VALUES(`strand`), `sub_strand` = VALUES(`sub_strand`), `learning_outcome` = VALUES(`learning_outcome`), `verification_status` = VALUES(`verification_status`), `source_note` = VALUES(`source_note`), `updated_by` = VALUES(`updated_by`);
INSERT INTO `curriculum_nodes` (`id`, `grade`, `grade_band`, `learning_area`, `strand`, `sub_strand`, `learning_outcome`, `verification_status`, `source_note`, `updated_by`) VALUES ('cbc_g10_bio', 'Grade 10', 'Grades 10-12', 'Biology', 'Cell Biology and Biodiversity', 'Cell Organelles and Microscopy', 'Relate cell structures observed under a microscope to their functions.', 'verified', 'Kenyan CBC Senior School STEM', 'talksasa_seed') ON DUPLICATE KEY UPDATE `grade` = VALUES(`grade`), `grade_band` = VALUES(`grade_band`), `learning_area` = VALUES(`learning_area`), `strand` = VALUES(`strand`), `sub_strand` = VALUES(`sub_strand`), `learning_outcome` = VALUES(`learning_outcome`), `verification_status` = VALUES(`verification_status`), `source_note` = VALUES(`source_note`), `updated_by` = VALUES(`updated_by`);

-- Table: quizzes (0 rows)
-- No rows currently in `quizzes`

-- Table: quiz_versions (0 rows)
-- No rows currently in `quiz_versions`

-- Table: assignments (0 rows)
-- No rows currently in `assignments`

-- Table: attempts (0 rows)
-- No rows currently in `attempts`

-- Table: badges (0 rows)
-- No rows currently in `badges`

-- Table: live_session_records (0 rows)
-- No rows currently in `live_session_records`

-- Table: ai_quotas (0 rows)
-- No rows currently in `ai_quotas`

-- Table: promo_media (7 rows)
INSERT INTO `promo_media` (`id`, `type`, `title`, `subtitle`, `description`, `media_url`, `destination_url`, `cta_label`, `display_order`, `active`, `start_date`, `end_date`) VALUES ('promo_slide_1', 'slide', 'Live Classroom Arenas Built for Kenyan Schools', 'EduSmart Systems · Interactive Learning', 'Host energized 50-learner quiz competitions on Android phones, tablets, and projectors with instant QR join and real-time leaderboards.', '/src/assets/images/edusmart_showcase_arena_1796379997952.jpg', 'https://edusmart.co.ke', 'Explore EduSmart', 1, 1, NULL, NULL) ON DUPLICATE KEY UPDATE `type` = VALUES(`type`), `title` = VALUES(`title`), `subtitle` = VALUES(`subtitle`), `description` = VALUES(`description`), `media_url` = VALUES(`media_url`), `destination_url` = VALUES(`destination_url`), `cta_label` = VALUES(`cta_label`), `display_order` = VALUES(`display_order`), `active` = VALUES(`active`), `start_date` = VALUES(`start_date`), `end_date` = VALUES(`end_date`);
INSERT INTO `promo_media` (`id`, `type`, `title`, `subtitle`, `description`, `media_url`, `destination_url`, `cta_label`, `display_order`, `active`, `start_date`, `end_date`) VALUES ('promo_slide_2', 'slide', 'CBC Competency Insights Without Paperwork Overload', 'EduSmart Systems · School Analytics', 'Track strand-by-strand learner mastery across Grades 1–12, spot learning gaps early, and print clean class reports in seconds.', '/src/assets/images/edusmart_showcase_analytics_1796379995528.jpg', 'https://edusmart.co.ke/analytics', 'Request School Demo', 2, 1, NULL, NULL) ON DUPLICATE KEY UPDATE `type` = VALUES(`type`), `title` = VALUES(`title`), `subtitle` = VALUES(`subtitle`), `description` = VALUES(`description`), `media_url` = VALUES(`media_url`), `destination_url` = VALUES(`destination_url`), `cta_label` = VALUES(`cta_label`), `display_order` = VALUES(`display_order`), `active` = VALUES(`active`), `start_date` = VALUES(`start_date`), `end_date` = VALUES(`end_date`);
INSERT INTO `promo_media` (`id`, `type`, `title`, `subtitle`, `description`, `media_url`, `destination_url`, `cta_label`, `display_order`, `active`, `start_date`, `end_date`) VALUES ('promo_slide_3', 'slide', 'STEM & Inquiry-Ready Digital Assessments', 'EduSmart Systems · Junior & Senior School', 'Bring diagrams, lab photography, matching, ordering, and AI-drafted CBC questions together in one focused studio.', '/src/assets/images/edusmart_showcase_stem_1796379997800.jpg', 'https://edusmart.co.ke/cbc', 'See CBC Solutions', 3, 1, NULL, NULL) ON DUPLICATE KEY UPDATE `type` = VALUES(`type`), `title` = VALUES(`title`), `subtitle` = VALUES(`subtitle`), `description` = VALUES(`description`), `media_url` = VALUES(`media_url`), `destination_url` = VALUES(`destination_url`), `cta_label` = VALUES(`cta_label`), `display_order` = VALUES(`display_order`), `active` = VALUES(`active`), `start_date` = VALUES(`start_date`), `end_date` = VALUES(`end_date`);
INSERT INTO `promo_media` (`id`, `type`, `title`, `subtitle`, `description`, `media_url`, `destination_url`, `cta_label`, `display_order`, `active`, `start_date`, `end_date`) VALUES ('promo_video_main', 'video', 'Inside EduSmart Systems: Transforming Classroom Engagement', '90-Second Platform Showcase', 'Watch how Kenyan educators combine EduQuiz Live Arenas, CBC revision assignments, and real-time analytics to elevate every learner.', '', 'https://edusmart.co.ke', 'Contact EduSmart', 0, 1, NULL, NULL) ON DUPLICATE KEY UPDATE `type` = VALUES(`type`), `title` = VALUES(`title`), `subtitle` = VALUES(`subtitle`), `description` = VALUES(`description`), `media_url` = VALUES(`media_url`), `destination_url` = VALUES(`destination_url`), `cta_label` = VALUES(`cta_label`), `display_order` = VALUES(`display_order`), `active` = VALUES(`active`), `start_date` = VALUES(`start_date`), `end_date` = VALUES(`end_date`);
INSERT INTO `promo_media` (`id`, `type`, `title`, `subtitle`, `description`, `media_url`, `destination_url`, `cta_label`, `display_order`, `active`, `start_date`, `end_date`) VALUES ('promo_product_1', 'product', 'EduSmart School ERP', 'Administration & Attendance', 'Streamlined timetables, parent SMS updates, CBC assessment portfolios, and fee tracking for primary, junior school, and senior school institutions.', '', 'https://edusmart.co.ke/erp', 'Learn More', 10, 1, NULL, NULL) ON DUPLICATE KEY UPDATE `type` = VALUES(`type`), `title` = VALUES(`title`), `subtitle` = VALUES(`subtitle`), `description` = VALUES(`description`), `media_url` = VALUES(`media_url`), `destination_url` = VALUES(`destination_url`), `cta_label` = VALUES(`cta_label`), `display_order` = VALUES(`display_order`), `active` = VALUES(`active`), `start_date` = VALUES(`start_date`), `end_date` = VALUES(`end_date`);
INSERT INTO `promo_media` (`id`, `type`, `title`, `subtitle`, `description`, `media_url`, `destination_url`, `cta_label`, `display_order`, `active`, `start_date`, `end_date`) VALUES ('promo_product_2', 'product', 'EduSmart CBE Resource Hub', 'Grades 1–12 Curriculum Portal', 'Access structured Kenyan CBC schemes of work, lesson guides, and assessment blueprints at cbe.edusmart.co.ke.', '', 'https://cbe.edusmart.co.ke', 'Visit CBE Hub', 11, 1, NULL, NULL) ON DUPLICATE KEY UPDATE `type` = VALUES(`type`), `title` = VALUES(`title`), `subtitle` = VALUES(`subtitle`), `description` = VALUES(`description`), `media_url` = VALUES(`media_url`), `destination_url` = VALUES(`destination_url`), `cta_label` = VALUES(`cta_label`), `display_order` = VALUES(`display_order`), `active` = VALUES(`active`), `start_date` = VALUES(`start_date`), `end_date` = VALUES(`end_date`);
INSERT INTO `promo_media` (`id`, `type`, `title`, `subtitle`, `description`, `media_url`, `destination_url`, `cta_label`, `display_order`, `active`, `start_date`, `end_date`) VALUES ('promo_product_3', 'product', 'EduSmart Parent & School Portal', 'Real-Time Learner Progress', 'Keep parents and school administrators informed with verified assessment reports, attendance logs, and termly analytics.', '', 'https://edusmart.co.ke/portal', 'Request Demo', 12, 1, NULL, NULL) ON DUPLICATE KEY UPDATE `type` = VALUES(`type`), `title` = VALUES(`title`), `subtitle` = VALUES(`subtitle`), `description` = VALUES(`description`), `media_url` = VALUES(`media_url`), `destination_url` = VALUES(`destination_url`), `cta_label` = VALUES(`cta_label`), `display_order` = VALUES(`display_order`), `active` = VALUES(`active`), `start_date` = VALUES(`start_date`), `end_date` = VALUES(`end_date`);

-- Table: audit_logs (1 rows)
INSERT INTO `audit_logs` (`id`, `actor_id`, `actor_email`, `action`, `target_type`, `target_id`, `summary`) VALUES ('log_talksasa_seed_init', 'superadmin_talksasa_root', 'sadc@gadsasystems.co.ke', 'TALKSASA_DB_INITIALIZED', 'platformConfig', 'global', 'Initialized and seeded EduQuiz settings, CBC curriculum, and EduSmart showcase.') ON DUPLICATE KEY UPDATE `actor_id` = VALUES(`actor_id`), `actor_email` = VALUES(`actor_email`), `action` = VALUES(`action`), `target_type` = VALUES(`target_type`), `target_id` = VALUES(`target_id`), `summary` = VALUES(`summary`);

SET FOREIGN_KEY_CHECKS = 1;
