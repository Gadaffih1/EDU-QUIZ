import crypto from 'node:crypto';
import type { Express, Response } from 'express';
import {
  createRateLimiter,
  hashPassword,
  hasSuperAdminEnvPassword,
  isSuperAdminEmail,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requireReviewerOrAdmin,
  signSessionToken,
  verifyPassword,
  verifySuperAdminEnvPassword,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import {
  dbAddBadge,
  dbAddMembership,
  dbAdminDeleteUser,
  dbAdminUpdateUserFull,
  dbAdminUpdateUserRoleOrStatus,
  dbCountTeacherActiveStudents,
  dbCountUnreadContactEnquiries,
  dbCreateAssignment,
  dbCreateAttempt,
  dbCreateClass,
  dbCreateContactEnquiry,
  dbCreateUser,
  dbDeleteCmsPost,
  dbDeleteContactEnquiry,
  dbDeleteContentCategory,
  dbDeleteMediaUpload,
  dbDeletePromoMedia,
  dbDeleteQuiz,
  dbDeleteSiteSection,
  dbExportMysqlDump,
  dbFindAssignmentBySharePin,
  dbFindUserByEmail,
  dbFindUserByUid,
  dbGetAssignmentById,
  dbGetAttemptById,
  dbGetClassById,
  dbGetClassByInviteCode,
  dbGetContactEnquiryById,
  dbGetMediaUploadBinary,
  dbGetMembershipById,
  dbGetOrInitAiQuota,
  dbGetPlatformConfig,
  dbGetQuizById,
  dbIncrementAiQuota,
  dbListAllUsers,
  dbListApprovedSharedQuizzes,
  dbListAssignments,
  dbListAttempts,
  dbListAuditLogs,
  dbListBadges,
  dbListClasses,
  dbListCmsPosts,
  dbListContactEnquiries,
  dbListContentCategories,
  dbListCurriculumNodes,
  dbListLiveSessionRecords,
  dbListMediaUploads,
  dbListMemberships,
  dbListPendingReviewQuizzes,
  dbListPrivateQuizzes,
  dbListPromoMedia,
  dbListSiteSections,
  dbMarkAllContactEnquiriesRead,
  dbModerateQuiz,
  dbSaveCmsPost,
  dbSaveContentCategory,
  dbSaveCurriculumNode,
  dbSaveLiveSessionRecord,
  dbSaveMediaUpload,
  dbSavePlatformConfig,
  dbSavePromoMedia,
  dbSaveQuizWithVersion,
  dbSaveSiteSection,
  dbTeacherReviewAttempt,
  dbUpdateAssignmentShare,
  dbUpdateClass,
  dbUpdateContactEnquiry,
  dbUpdateMembershipStatus,
  dbUpdateStudentProgress,
  dbUpdateUserPasswordHash,
  dbUpdateUserPreferences,
  dbWriteAuditLog,
  getTalkSasaDbStatus,
  stripPasswordHash,
  SUPERADMIN_EMAIL,
  SUPERADMIN_FULL_PERMISSIONS,
} from './talksasaDb.ts';
import {
  gradeAssignmentSubmission,
  sanitizeQuestionsForStudent,
  sealAnswerKey,
} from './grading.ts';
import type {
  Assignment,
  AttemptRecord,
  ClassMembership,
  CmsPost,
  ContactEnquiryStatus,
  ContentCategory,
  CurriculumNode,
  LiveSessionSummary,
  MediaKind,
  MediaUploadItem,
  ModerationStatus,
  PlatformConfig,
  PromoMediaItem,
  Quiz,
  QuizQuestion,
  SharedAssignmentPublic,
  SitePageKey,
  SitePartType,
  SiteSectionItem,
  TeacherClass,
  UserRole,
} from '../src/types/eduquizz.ts';

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = 'EQ';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

async function generateUniqueSharePin(): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt++) {
    const pin = String(crypto.randomInt(100000, 1000000));
    const existing = await dbFindAssignmentBySharePin(pin);
    if (!existing) return pin;
  }
  return String(crypto.randomInt(100000, 1000000));
}

function stripEncryptedKey(assignment: Assignment): SharedAssignmentPublic {
  const { encryptedAnswerKey: _redacted, ...publicView } = assignment;
  return publicView;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${now.getUTCFullYear()}-${m}`;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function slugify(input: string, fallbackPrefix = 'item'): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}-${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * Validates external/internal URLs to block javascript:, vbscript:, data:, and protocol-relative injection.
 */
function sanitizeSafeUrl(raw: unknown, maxLen = 512): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const MAX_UPLOAD_BYTES = Math.floor(3.5 * 1024 * 1024);
const ALLOWED_UPLOAD_MIMES: Record<string, MediaKind> = {
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/ogg': 'video',
  'application/pdf': 'document',
};

function handleServerError(res: Response, scope: string, err: unknown): void {
  console.error(`[TalkSasa API:${scope}]`, err instanceof Error ? err.message : err);
  res.status(500).json({ error: 'Unable to process request against the hosting database.' });
}

let superAdminBootstrapLock = false;

export function attachTalkSasaRoutes(app: Express): void {
  const authRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'auth' });
  const pinRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 45, keyPrefix: 'assign-pin' });
  const enquiryRateLimiter = createRateLimiter({ windowMs: 15 * 60_000, maxRequests: 15, keyPrefix: 'contact-enquiry' });

  // ============================================================================
  // AUTHENTICATION ROUTES (STRICTLY BACKED BY TALKSASA DATABASE)
  // ============================================================================

  app.get('/api/auth/status', async (_req, res) => {
    try {
      const adminRecord = await dbFindUserByEmail(SUPERADMIN_EMAIL);
      const envConfigured = hasSuperAdminEnvPassword();
      const superAdminNeedsSetup = !envConfigured && (!adminRecord || !adminRecord.passwordHash);
      res.json({
        superAdminEmail: SUPERADMIN_EMAIL,
        superAdminNeedsSetup,
        superAdminUsesEnvPassword: envConfigured,
        database: getTalkSasaDbStatus(),
      });
    } catch (err) {
      handleServerError(res, 'auth-status', err);
    }
  });

  /**
   * One-time atomic first-run Super Admin password claim.
   * Permanently locks itself as soon as claimed OR whenever SUPERADMIN_PASSWORD env var is set.
   */
  app.post('/api/auth/bootstrap-superadmin', authRateLimiter, async (req, res) => {
    if (hasSuperAdminEnvPassword()) {
      res.status(409).json({
        error: 'Super Admin password is already managed by the server environment. Sign in directly.',
      });
      return;
    }

    if (superAdminBootstrapLock) {
      res.status(409).json({ error: 'Super Admin setup is already in progress. Please retry.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const displayName = String(req.body?.displayName || 'EduQuiz Super Administrator').trim().slice(0, 80);

    if (email !== SUPERADMIN_EMAIL) {
      res.status(403).json({
        error: `First-run Super Admin setup is restricted to ${SUPERADMIN_EMAIL}.`,
      });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: 'Super Admin password must be at least 8 characters long.' });
      return;
    }

    superAdminBootstrapLock = true;
    try {
      let adminUser = await dbFindUserByEmail(SUPERADMIN_EMAIL);
      if (adminUser && adminUser.passwordHash) {
        res.status(409).json({
          error: 'Super Admin account has already been configured. Please sign in with your password.',
        });
        return;
      }

      const passwordHash = hashPassword(password);
      if (!adminUser) {
        adminUser = await dbCreateUser({
          uid: 'superadmin_talksasa_root',
          displayName: displayName || 'EduQuiz Super Administrator',
          publicAlias: 'SuperAdmin',
          email: SUPERADMIN_EMAIL,
          passwordHash,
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
        });
      } else {
        await dbUpdateUserPasswordHash(adminUser.uid, passwordHash);
        if (displayName && displayName !== adminUser.displayName) {
          await dbUpdateUserPreferences(adminUser.uid, { displayName });
          adminUser.displayName = displayName;
        }
        adminUser.passwordHash = passwordHash;
      }

      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: adminUser.uid,
        actorEmail: SUPERADMIN_EMAIL,
        action: 'SUPERADMIN_CLAIMED',
        targetType: 'user',
        targetId: adminUser.uid,
        summary: 'Completed one-time first-run Super Admin password setup on TalkSasa database.',
      });

      const safeUser = stripPasswordHash(adminUser);
      const token = signSessionToken(safeUser.uid, safeUser.role);
      res.status(201).json({ token, user: safeUser });
    } catch (err) {
      handleServerError(res, 'bootstrap-superadmin', err);
    } finally {
      superAdminBootstrapLock = false;
    }
  });

  app.post('/api/auth/login', authRateLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!email || !password) {
        res.status(400).json({ error: 'Email address and password are required.' });
        return;
      }

      let stored = await dbFindUserByEmail(email);

      if (isSuperAdminEmail(email)) {
        const envPasswordSet = hasSuperAdminEnvPassword();
        if (envPasswordSet) {
          if (!verifySuperAdminEnvPassword(password)) {
            res.status(401).json({ error: 'Invalid email or password.' });
            return;
          }
          // Ensure Super Admin row exists in TalkSasa DB
          if (!stored) {
            stored = await dbCreateUser({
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
            });
          }
        } else {
          if (!stored || !stored.passwordHash) {
            res.status(409).json({
              code: 'SUPERADMIN_SETUP_REQUIRED',
              error: 'Super Admin password has not been set yet. Complete the first-run Super Admin setup below.',
            });
            return;
          }
          if (!verifyPassword(password, stored.passwordHash)) {
            res.status(401).json({ error: 'Invalid email or password.' });
            return;
          }
        }
      } else {
        if (!stored || !verifyPassword(password, stored.passwordHash)) {
          res.status(401).json({ error: 'Invalid email or password.' });
          return;
        }
      }

      if (stored.status === 'suspended') {
        res.status(403).json({
          error: 'Your EduQuiz account is currently suspended. Contact your school coordinator or EduSmart Systems.',
        });
        return;
      }

      const safeUser = stripPasswordHash(stored);
      const token = signSessionToken(safeUser.uid, safeUser.role);
      res.json({ token, user: safeUser });
    } catch (err) {
      handleServerError(res, 'login', err);
    }
  });

  app.post('/api/auth/register', authRateLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const displayName = String(req.body?.displayName || '').trim().slice(0, 80);
      const requestedRole = String(req.body?.role || 'student').toLowerCase();
      const school = String(req.body?.school || '').trim().slice(0, 120);
      const county = String(req.body?.county || 'Nairobi').trim().slice(0, 60);
      const gradeFocus = String(req.body?.gradeFocus || 'Grade 7').trim().slice(0, 40);

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }
      if (displayName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (isSuperAdminEmail(email)) {
        res.status(409).json({
          error: 'This email is reserved for the EduQuiz Super Administrator. Please use Sign In or First-Run Super Admin Setup.',
        });
        return;
      }

      const existing = await dbFindUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'An EduQuiz account with this email already exists. Please sign in.' });
        return;
      }

      // Strictly allow self-registration only as teacher or student
      const safeRole: UserRole = requestedRole === 'teacher' ? 'teacher' : 'student';
      const uid = generateId('usr');
      const aliasPrefix = displayName.split(' ')[0]?.slice(0, 14) || 'Learner';
      const publicAlias = `${aliasPrefix}_${uid.slice(-4).toUpperCase()}`;

      const created = await dbCreateUser({
        uid,
        displayName,
        publicAlias,
        email,
        passwordHash: hashPassword(password),
        role: safeRole,
        status: 'active',
        school,
        county: county || 'Nairobi',
        gradeFocus: gradeFocus || 'Grade 7',
        avatarColor: '#6D28D9',
        activeStudentCount: 0,
        xp: 0,
        level: 1,
        streakDays: 0,
        soundEnabled: true,
        reducedMotion: false,
        theme: 'light',
        showOnLeaderboards: true,
      });

      const safeUser = stripPasswordHash(created);
      const token = signSessionToken(safeUser.uid, safeUser.role);
      res.status(201).json({ token, user: safeUser });
    } catch (err) {
      handleServerError(res, 'register', err);
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/auth/change-password', requireAuth, authRateLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');

      if (newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      if (isSuperAdminEmail(user.email) && hasSuperAdminEnvPassword()) {
        res.status(400).json({
          error: 'Super Admin password is controlled by the SUPERADMIN_PASSWORD environment variable on your hosting server.',
        });
        return;
      }

      const stored = await dbFindUserByUid(user.uid);
      if (!stored || !verifyPassword(currentPassword, stored.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      await dbUpdateUserPasswordHash(user.uid, hashPassword(newPassword));
      res.json({ ok: true, message: 'Password updated successfully.' });
    } catch (err) {
      handleServerError(res, 'change-password', err);
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // ============================================================================
  // PUBLIC READ ROUTES (PROMO MEDIA, PLATFORM CONFIG, CBC CURRICULUM)
  // ============================================================================

  app.get('/api/data/promo', optionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      if (includeInactive && req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Administrator permission required to view inactive campaigns.' });
        return;
      }
      const items = await dbListPromoMedia(includeInactive);
      res.json({ items });
    } catch (err) {
      handleServerError(res, 'list-promo', err);
    }
  });

  app.get('/api/data/config', async (_req, res) => {
    try {
      const config = await dbGetPlatformConfig();
      res.json({ config });
    } catch (err) {
      handleServerError(res, 'get-config', err);
    }
  });

  app.get('/api/data/curriculum', async (_req, res) => {
    try {
      const nodes = await dbListCurriculumNodes();
      res.json({ nodes });
    } catch (err) {
      handleServerError(res, 'list-curriculum', err);
    }
  });

  app.get('/api/data/sections', optionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const includeHidden = req.query.includeHidden === 'true';
      if (includeHidden && req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Administrator permission required to view hidden sections.' });
        return;
      }
      const sections = await dbListSiteSections(includeHidden);
      res.json({ sections });
    } catch (err) {
      handleServerError(res, 'list-sections', err);
    }
  });

  app.get('/api/data/categories', optionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      if (includeInactive && req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Administrator permission required to view inactive categories.' });
        return;
      }
      const categories = await dbListContentCategories(includeInactive);
      res.json({ categories });
    } catch (err) {
      handleServerError(res, 'list-categories', err);
    }
  });

  app.get('/api/data/posts', optionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const includeDrafts = req.query.includeDrafts === 'true';
      if (includeDrafts && req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Administrator permission required to view draft posts.' });
        return;
      }
      const posts = await dbListCmsPosts(includeDrafts);
      res.json({ posts });
    } catch (err) {
      handleServerError(res, 'list-posts', err);
    }
  });

  app.get('/api/media/:id', async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const record = await dbGetMediaUploadBinary(id);
      if (!record || !record.dataBase64) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }
      if (!ALLOWED_UPLOAD_MIMES[record.mimeType]) {
        res.status(415).json({ error: 'Unsupported media asset type.' });
        return;
      }
      const buf = Buffer.from(record.dataBase64, 'base64');
      res.setHeader('Content-Type', record.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      if (record.mimeType === 'application/pdf') {
        const safeName = record.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      }
      res.send(buf);
    } catch (err) {
      handleServerError(res, 'serve-media', err);
    }
  });

  // ============================================================================
  // USER PROFILE & ADMIN ROUTES
  // ============================================================================

  app.get('/api/data/users/:uid', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const uid = String(req.params.uid);
      if (req.user!.uid !== uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const stored = await dbFindUserByUid(uid);
      if (!stored) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: stripPasswordHash(stored) });
    } catch (err) {
      handleServerError(res, 'get-user', err);
    }
  });

  app.patch('/api/data/users/:uid/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const uid = String(req.params.uid);
      if (req.user!.uid !== uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'You can only update your own profile preferences.' });
        return;
      }
      const updated = await dbUpdateUserPreferences(uid, req.body || {});
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    } catch (err) {
      handleServerError(res, 'update-preferences', err);
    }
  });

  app.get('/api/data/admin/capabilities', requireAuth, requireAdmin, (_req, res) => {
    res.json({
      fullAccess: true,
      permissions: [...SUPERADMIN_FULL_PERMISSIONS],
    });
  });

  app.get('/api/data/admin/users', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const users = await dbListAllUsers();
      res.json({ users });
    } catch (err) {
      handleServerError(res, 'admin-list-users', err);
    }
  });

  app.post('/api/data/admin/users', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const email = String(body.email || '').trim().toLowerCase();
      const displayName = String(body.displayName || '').trim().slice(0, 80);
      const password = String(body.password || '');
      const validRoles: UserRole[] = ['admin', 'teacher', 'student', 'reviewer'];
      const role: UserRole = validRoles.includes(body.role) ? body.role : 'student';
      const status: 'active' | 'suspended' = body.status === 'suspended' ? 'suspended' : 'active';
      const school = String(body.school || '').trim().slice(0, 120);
      const county = String(body.county || 'Nairobi').trim().slice(0, 60);
      const gradeFocus = String(body.gradeFocus || 'Grade 7').trim().slice(0, 40);

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (displayName.length < 2) {
        res.status(400).json({ error: 'Display name must be at least 2 characters.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Initial password must be at least 8 characters.' });
        return;
      }
      const existing = await dbFindUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'A user with this email address already exists.' });
        return;
      }

      const uid = generateId('usr');
      const aliasPrefix = displayName.split(' ')[0]?.slice(0, 14) || 'Member';
      const created = await dbCreateUser({
        uid,
        displayName,
        publicAlias: `${aliasPrefix}_${uid.slice(-4).toUpperCase()}`,
        email,
        passwordHash: hashPassword(password),
        role,
        status,
        school,
        county: county || 'Nairobi',
        gradeFocus: gradeFocus || 'Grade 7',
        avatarColor: '#6D28D9',
        activeStudentCount: 0,
        xp: 0,
        level: 1,
        streakDays: 0,
        soundEnabled: true,
        reducedMotion: false,
        theme: 'light',
        showOnLeaderboards: role === 'student',
      });

      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'USER_CREATED_BY_SUPERADMIN',
        targetType: 'user',
        targetId: created.uid,
        summary: `Created ${role} account for ${email} (${displayName})`,
      });
      res.status(201).json({ user: stripPasswordHash(created) });
    } catch (err) {
      handleServerError(res, 'admin-create-user', err);
    }
  });

  app.put('/api/data/admin/users/:uid', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const targetUid = String(req.params.uid);
      const body = req.body || {};
      const existing = await dbFindUserByUid(targetUid);
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const validRoles: UserRole[] = ['admin', 'teacher', 'student', 'reviewer'];
      const validStatuses = ['active', 'suspended'];
      const nextRole = body.role && validRoles.includes(body.role) ? (body.role as UserRole) : undefined;
      const nextStatus = body.status && validStatuses.includes(body.status) ? (body.status as 'active' | 'suspended') : undefined;
      const nextEmail = typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : undefined;

      if (nextEmail && !isValidEmail(nextEmail)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (isSuperAdminEmail(existing.email)) {
        if (nextStatus === 'suspended' || (nextRole && nextRole !== 'admin')) {
          res.status(400).json({ error: 'The primary Super Administrator account cannot be demoted or suspended.' });
          return;
        }
        if (nextEmail && nextEmail !== SUPERADMIN_EMAIL) {
          res.status(400).json({ error: 'The primary Super Administrator email cannot be changed.' });
          return;
        }
      }
      if (nextEmail && nextEmail !== existing.email.toLowerCase()) {
        const collision = await dbFindUserByEmail(nextEmail);
        if (collision && collision.uid !== targetUid) {
          res.status(409).json({ error: 'Another account already uses that email address.' });
          return;
        }
      }

      let passwordHash: string | undefined;
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length < 8) {
          res.status(400).json({ error: 'New password must be at least 8 characters.' });
          return;
        }
        passwordHash = hashPassword(body.password);
      }

      const updated = await dbAdminUpdateUserFull(targetUid, {
        displayName: typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 80) : undefined,
        email: nextEmail,
        role: nextRole,
        status: nextStatus,
        school: typeof body.school === 'string' ? body.school.trim().slice(0, 120) : undefined,
        county: typeof body.county === 'string' ? body.county.trim().slice(0, 60) : undefined,
        gradeFocus: typeof body.gradeFocus === 'string' ? body.gradeFocus.trim().slice(0, 40) : undefined,
        passwordHash,
      });

      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'USER_EDITED_BY_SUPERADMIN',
        targetType: 'user',
        targetId: targetUid,
        summary: `Edited user ${updated?.email || existing.email} (role=${updated?.role}, status=${updated?.status})`,
      });
      res.json({ user: updated });
    } catch (err) {
      handleServerError(res, 'admin-edit-user', err);
    }
  });

  app.delete('/api/data/admin/users/:uid', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const targetUid = String(req.params.uid);
      const existing = await dbFindUserByUid(targetUid);
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (isSuperAdminEmail(existing.email)) {
        res.status(400).json({ error: 'The primary Super Administrator root account cannot be removed.' });
        return;
      }
      if (targetUid === req.user!.uid) {
        res.status(400).json({ error: 'You cannot delete the currently signed-in administrator account.' });
        return;
      }

      await dbAdminDeleteUser(targetUid);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'USER_DELETED_BY_SUPERADMIN',
        targetType: 'user',
        targetId: targetUid,
        summary: `Removed user account ${existing.email} (${existing.displayName})`,
      });
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'admin-delete-user', err);
    }
  });

  app.patch('/api/data/admin/users/:uid', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const targetUid = String(req.params.uid);
      const { role, status } = req.body || {};

      const validRoles: UserRole[] = ['admin', 'teacher', 'student', 'reviewer'];
      const validStatuses = ['active', 'suspended'];

      const safeRole = role && validRoles.includes(role) ? (role as UserRole) : undefined;
      const safeStatus = status && validStatuses.includes(status) ? (status as 'active' | 'suspended') : undefined;

      const existing = await dbFindUserByUid(targetUid);
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (isSuperAdminEmail(existing.email) && (safeStatus === 'suspended' || (safeRole && safeRole !== 'admin'))) {
        res.status(400).json({ error: 'The primary Super Administrator account cannot be demoted or suspended.' });
        return;
      }

      const updated = await dbAdminUpdateUserRoleOrStatus(targetUid, { role: safeRole, status: safeStatus });
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'USER_ACCOUNT_UPDATED',
        targetType: 'user',
        targetId: targetUid,
        summary: `Updated ${existing.email}: ${JSON.stringify({ role: safeRole, status: safeStatus })}`,
      });
      res.json({ user: updated });
    } catch (err) {
      handleServerError(res, 'admin-update-user', err);
    }
  });

  app.get('/api/data/admin/audit-logs', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const logs = await dbListAuditLogs();
      res.json({ logs });
    } catch (err) {
      handleServerError(res, 'list-audit-logs', err);
    }
  });

  app.post('/api/data/admin/audit-logs', requireAuth, requireReviewerOrAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const { action, targetType, targetId, summary } = req.body || {};
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: String(action || 'ADMIN_ACTION'),
        targetType: String(targetType || 'system'),
        targetId: String(targetId || 'global'),
        summary: String(summary || ''),
      });
      res.status(201).json({ ok: true });
    } catch (err) {
      handleServerError(res, 'write-audit-log', err);
    }
  });

  app.put('/api/data/admin/config', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as PlatformConfig;
      const saved = await dbSavePlatformConfig(body, req.user!.uid);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'PLATFORM_CONFIG_UPDATED',
        targetType: 'platformConfig',
        targetId: 'global',
        summary: `AI limit=${saved.defaultMonthlyAiLimit}, maxStudents=${saved.maxStudentsPerTeacher}, maxLive=${saved.maxLiveParticipants}, maintenance=${saved.maintenanceMode}`,
      });
      res.json({ config: saved });
    } catch (err) {
      handleServerError(res, 'save-config', err);
    }
  });

  app.post('/api/data/admin/curriculum', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const id = String(body.id || generateId('cbc'));
      const node: CurriculumNode = {
        id,
        grade: String(body.grade || 'Grade 7').slice(0, 40),
        gradeBand: body.gradeBand || 'Grades 7-9',
        learningArea: String(body.learningArea || 'Integrated Science').slice(0, 100),
        strand: String(body.strand || '').slice(0, 120),
        subStrand: String(body.subStrand || '').slice(0, 120),
        learningOutcome: String(body.learningOutcome || '').slice(0, 500),
        verificationStatus: body.verificationStatus || 'verified',
        sourceNote: String(body.sourceNote || '').slice(0, 255),
        updatedBy: req.user!.uid,
      };
      const saved = await dbSaveCurriculumNode(node);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'CURRICULUM_SAVED',
        targetType: 'curriculumNode',
        targetId: saved.id,
        summary: `${saved.grade} ${saved.learningArea} — ${saved.strand}`,
      });
      res.status(201).json({ node: saved });
    } catch (err) {
      handleServerError(res, 'save-curriculum', err);
    }
  });

  app.post('/api/data/admin/promo', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const id = String(body.id || generateId('promo'));
      const item: PromoMediaItem = {
        id,
        type: body.type || 'slide',
        title: String(body.title || '').trim().slice(0, 160),
        subtitle: body.subtitle ? String(body.subtitle).trim().slice(0, 160) : undefined,
        description: String(body.description || '').trim(),
        mediaUrl: sanitizeSafeUrl(body.mediaUrl),
        destinationUrl: sanitizeSafeUrl(body.destinationUrl),
        ctaLabel: body.ctaLabel ? String(body.ctaLabel).trim().slice(0, 80) : undefined,
        order: Number(body.order ?? 0),
        active: body.active !== false,
        startDate: body.startDate ? String(body.startDate) : undefined,
        endDate: body.endDate ? String(body.endDate) : undefined,
      };
      const saved = await dbSavePromoMedia(item);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'PROMO_MEDIA_SAVED',
        targetType: 'promoMedia',
        targetId: saved.id,
        summary: `Saved ${saved.type}: ${saved.title}`,
      });
      res.status(201).json({ item: saved });
    } catch (err) {
      handleServerError(res, 'save-promo', err);
    }
  });

  app.delete('/api/data/admin/promo/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      await dbDeletePromoMedia(id);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'PROMO_MEDIA_DELETED',
        targetType: 'promoMedia',
        targetId: id,
        summary: `Removed promo item ${id}`,
      });
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'delete-promo', err);
    }
  });

  // --- Superadmin CMS: Parts & Sections, Categories, Posts, Images/Videos/Uploads ---

  app.post('/api/data/admin/sections', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const validPages: SitePageKey[] = ['landing', 'dashboard', 'promo', 'footer'];
      const validParts: SitePartType[] = ['hero', 'feature', 'banner', 'announcement', 'spotlight', 'custom'];
      const title = String(body.title || '').trim().slice(0, 180);
      if (!title) {
        res.status(400).json({ error: 'Section title is required.' });
        return;
      }
      const id = String(body.id || generateId('sec'));
      const mediaType: SiteSectionItem['mediaType'] =
        body.mediaType === 'image' || body.mediaType === 'video' ? body.mediaType : 'none';

      const item: SiteSectionItem = {
        id,
        pageKey: validPages.includes(body.pageKey) ? body.pageKey : 'landing',
        sectionKey: slugify(String(body.sectionKey || title), 'section').slice(0, 80),
        partType: validParts.includes(body.partType) ? body.partType : 'custom',
        title,
        subtitle: body.subtitle ? String(body.subtitle).trim().slice(0, 180) : undefined,
        body: String(body.body || '').trim().slice(0, 4000),
        mediaUrl: sanitizeSafeUrl(body.mediaUrl),
        mediaType: sanitizeSafeUrl(body.mediaUrl) ? mediaType : 'none',
        ctaLabel: body.ctaLabel ? String(body.ctaLabel).trim().slice(0, 80) : undefined,
        ctaUrl: sanitizeSafeUrl(body.ctaUrl),
        order: Number(body.order ?? 0),
        visible: body.visible !== false,
        updatedBy: req.user!.uid,
      };
      const saved = await dbSaveSiteSection(item);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'SITE_SECTION_SAVED',
        targetType: 'siteSection',
        targetId: saved.id,
        summary: `Saved ${saved.pageKey}/${saved.partType}: ${saved.title}`,
      });
      res.status(201).json({ section: saved });
    } catch (err) {
      handleServerError(res, 'save-section', err);
    }
  });

  app.delete('/api/data/admin/sections/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      await dbDeleteSiteSection(id);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'SITE_SECTION_DELETED',
        targetType: 'siteSection',
        targetId: id,
        summary: `Removed section/part ${id}`,
      });
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'delete-section', err);
    }
  });

  app.post('/api/data/admin/categories', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim().slice(0, 100);
      if (!name) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const id = String(body.id || generateId('cat'));
      const rawColor = String(body.color || '#6D28D9').trim();
      const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(rawColor) ? rawColor : '#6D28D9';
      const category: ContentCategory = {
        id,
        name,
        slug: slugify(String(body.slug || name), 'category'),
        description: String(body.description || '').trim().slice(0, 500),
        color: safeColor,
        order: Number(body.order ?? 0),
        active: body.active !== false,
      };
      const saved = await dbSaveContentCategory(category);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'CATEGORY_SAVED',
        targetType: 'category',
        targetId: saved.id,
        summary: `Saved category "${saved.name}" (${saved.slug})`,
      });
      res.status(201).json({ category: saved });
    } catch (err) {
      handleServerError(res, 'save-category', err);
    }
  });

  app.delete('/api/data/admin/categories/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      await dbDeleteContentCategory(id);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'CATEGORY_DELETED',
        targetType: 'category',
        targetId: id,
        summary: `Removed category ${id}`,
      });
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'delete-category', err);
    }
  });

  app.post('/api/data/admin/posts', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const title = String(body.title || '').trim().slice(0, 180);
      if (!title) {
        res.status(400).json({ error: 'Post title is required.' });
        return;
      }
      const id = String(body.id || generateId('post'));
      let categoryName = body.categoryName ? String(body.categoryName).trim().slice(0, 100) : undefined;
      const categoryId = body.categoryId ? String(body.categoryId).trim().slice(0, 128) : undefined;
      if (categoryId && !categoryName) {
        const cats = await dbListContentCategories(true);
        categoryName = cats.find((c) => c.id === categoryId)?.name;
      }

      const post: CmsPost = {
        id,
        title,
        slug: slugify(String(body.slug || title), 'post'),
        excerpt: String(body.excerpt || '').trim().slice(0, 400),
        body: String(body.body || '').trim().slice(0, 12000),
        categoryId,
        categoryName,
        coverImageUrl: sanitizeSafeUrl(body.coverImageUrl),
        videoUrl: sanitizeSafeUrl(body.videoUrl),
        authorId: req.user!.uid,
        authorName: req.user!.displayName,
        status: body.status === 'draft' ? 'draft' : 'published',
        featured: Boolean(body.featured),
      };
      const saved = await dbSaveCmsPost(post);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'CMS_POST_SAVED',
        targetType: 'post',
        targetId: saved.id,
        summary: `Saved ${saved.status} post: ${saved.title}`,
      });
      res.status(201).json({ post: saved });
    } catch (err) {
      handleServerError(res, 'save-post', err);
    }
  });

  app.delete('/api/data/admin/posts/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      await dbDeleteCmsPost(id);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'CMS_POST_DELETED',
        targetType: 'post',
        targetId: id,
        summary: `Removed post ${id}`,
      });
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'delete-post', err);
    }
  });

  app.get('/api/data/media-showcase', async (_req, res) => {
    try {
      const uploads = await dbListMediaUploads();
      const showcase = uploads
        .filter((u) => (u.mediaType === 'image' || u.mediaType === 'video') && Boolean(u.storageUrl))
        .map((u) => ({
          id: u.id,
          title: u.title,
          mediaType: u.mediaType,
          categoryId: u.categoryId,
          mimeType: u.mimeType,
          fileName: u.fileName,
          fileSize: u.fileSize,
          storageUrl: u.storageUrl,
          uploadedBy: 'Admin',
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
        }));
      res.json({ uploads: showcase });
    } catch (err) {
      handleServerError(res, 'list-media-showcase', err);
    }
  });

  app.get('/api/data/admin/uploads', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const uploads = await dbListMediaUploads();
      res.json({ uploads });
    } catch (err) {
      handleServerError(res, 'list-uploads', err);
    }
  });

  app.post('/api/data/admin/uploads', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const title = String(body.title || '').trim().slice(0, 160);
      if (!title) {
        res.status(400).json({ error: 'Media title is required.' });
        return;
      }

      const id = String(body.id || generateId('med'));
      const categoryId = body.categoryId ? String(body.categoryId).trim().slice(0, 128) : undefined;
      const rawDataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

      if (rawDataBase64) {
        const mimeType = String(body.mimeType || '').trim().toLowerCase();
        const inferredKind = ALLOWED_UPLOAD_MIMES[mimeType];
        if (!inferredKind) {
          res.status(400).json({
            error: 'Unsupported file type. Allowed formats: PNG, JPEG, WEBP, GIF images, MP4/WEBM/OGG videos, and PDF documents.',
          });
          return;
        }
        const strippedBase64 = rawDataBase64.includes(',')
          ? rawDataBase64.slice(rawDataBase64.indexOf(',') + 1)
          : rawDataBase64;
        const decoded = Buffer.from(strippedBase64, 'base64');
        if (decoded.length === 0 || decoded.length > MAX_UPLOAD_BYTES) {
          res.status(400).json({ error: 'Uploaded file must be between 1 byte and 3.5 MB.' });
          return;
        }
        const safeFileName = String(body.fileName || `${id}.bin`)
          .trim()
          .replace(/[^a-zA-Z0-9._ -]/g, '_')
          .slice(0, 180);

        const item: MediaUploadItem = {
          id,
          title,
          mediaType: inferredKind,
          categoryId,
          mimeType,
          fileName: safeFileName,
          fileSize: decoded.length,
          storageUrl: `/api/media/${id}`,
          uploadedBy: req.user!.uid,
        };
        const saved = await dbSaveMediaUpload(item, decoded.toString('base64'));
        await dbWriteAuditLog({
          id: generateId('log'),
          actorId: req.user!.uid,
          actorEmail: req.user!.email,
          action: 'MEDIA_FILE_UPLOADED',
          targetType: 'mediaUpload',
          targetId: saved.id,
          summary: `Uploaded ${saved.mediaType} "${saved.title}" (${Math.round(saved.fileSize / 1024)} KB)`,
        });
        res.status(201).json({ upload: saved });
        return;
      }

      const safeUrl = sanitizeSafeUrl(body.storageUrl);
      if (!safeUrl) {
        res.status(400).json({ error: 'Provide either a valid file upload or a safe http(s) / relative media URL.' });
        return;
      }
      const mediaType: MediaKind =
        body.mediaType === 'video' || body.mediaType === 'document' ? body.mediaType : 'image';
      const defaultMime =
        mediaType === 'video' ? 'video/mp4' : mediaType === 'document' ? 'application/pdf' : 'image/jpeg';

      const item: MediaUploadItem = {
        id,
        title,
        mediaType,
        categoryId,
        mimeType: String(body.mimeType || defaultMime).slice(0, 120),
        fileName: String(body.fileName || title).trim().slice(0, 180),
        fileSize: Math.max(0, Number(body.fileSize) || 0),
        storageUrl: safeUrl,
        uploadedBy: req.user!.uid,
      };
      const saved = await dbSaveMediaUpload(item, null);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'MEDIA_URL_SAVED',
        targetType: 'mediaUpload',
        targetId: saved.id,
        summary: `Saved external ${saved.mediaType} "${saved.title}"`,
      });
      res.status(201).json({ upload: saved });
    } catch (err) {
      handleServerError(res, 'create-upload', err);
    }
  });

  app.put('/api/data/admin/uploads/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      const existing = await dbGetMediaUploadBinary(id);
      if (!existing) {
        res.status(404).json({ error: 'Media item not found.' });
        return;
      }
      const body = req.body || {};
      const nextUrl = body.storageUrl ? sanitizeSafeUrl(body.storageUrl) : existing.storageUrl;
      if (!nextUrl) {
        res.status(400).json({ error: 'Invalid media URL.' });
        return;
      }
      const mediaType: MediaKind =
        body.mediaType === 'image' || body.mediaType === 'video' || body.mediaType === 'document'
          ? body.mediaType
          : existing.mediaType;

      const updated = await dbSaveMediaUpload({
        id: existing.id,
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title,
        mediaType,
        categoryId: body.categoryId !== undefined ? (body.categoryId ? String(body.categoryId) : undefined) : existing.categoryId,
        mimeType: existing.mimeType,
        fileName: existing.fileName,
        fileSize: existing.fileSize,
        storageUrl: existing.dataBase64 ? `/api/media/${existing.id}` : nextUrl,
        uploadedBy: existing.uploadedBy,
      });
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'MEDIA_ITEM_UPDATED',
        targetType: 'mediaUpload',
        targetId: id,
        summary: `Updated media item "${updated.title}"`,
      });
      res.json({ upload: updated });
    } catch (err) {
      handleServerError(res, 'update-upload', err);
    }
  });

  app.delete('/api/data/admin/uploads/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      await dbDeleteMediaUpload(id);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'MEDIA_ITEM_DELETED',
        targetType: 'mediaUpload',
        targetId: id,
        summary: `Removed media upload ${id}`,
      });
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'delete-upload', err);
    }
  });

  app.get('/api/data/admin/export-mysql', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const { filename, sql, tableCounts } = await dbExportMysqlDump();
      const totalRows = Object.values(tableCounts).reduce((sum, n) => sum + n, 0);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'MYSQL_DATABASE_EXPORTED',
        targetType: 'database',
        targetId: 'talksasa_mysql',
        summary: `Exported MySQL dump ${filename} (${totalRows} total rows across ${Object.keys(tableCounts).length} tables).`,
      });
      res.setHeader('Content-Type', 'application/sql; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(sql);
    } catch (err) {
      handleServerError(res, 'export-mysql', err);
    }
  });

  // ============================================================================
  // CLASSES & MEMBERSHIPS (STRICT 50-ACTIVE-STUDENTS SERVER ENFORCEMENT)
  // ============================================================================

  app.get('/api/data/classes', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const classes = await dbListClasses(req.user!);
      res.json({ classes });
    } catch (err) {
      handleServerError(res, 'list-classes', err);
    }
  });

  app.post('/api/data/classes', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      if (user.role === 'student') {
        res.status(403).json({ error: 'Only teachers and administrators can create classes.' });
        return;
      }
      const name = String(req.body?.name || '').trim().slice(0, 100);
      const grade = String(req.body?.grade || 'Grade 7').trim().slice(0, 40);
      const learningArea = String(req.body?.learningArea || 'Integrated Science').trim().slice(0, 100);
      if (!name) {
        res.status(400).json({ error: 'Class name is required.' });
        return;
      }

      const cls: TeacherClass = {
        id: generateId('cls'),
        teacherId: user.uid,
        teacherName: user.displayName,
        name,
        grade,
        learningArea,
        inviteCode: generateInviteCode(),
        activeCount: 0,
        competitionsEnabled: true,
        showRankings: true,
        archived: false,
      };
      const created = await dbCreateClass(cls);
      res.status(201).json({ classItem: created });
    } catch (err) {
      handleServerError(res, 'create-class', err);
    }
  });

  app.patch('/api/data/classes/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const classId = String(req.params.id);
      const existing = await dbGetClassById(classId);
      if (!existing) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }
      if (existing.teacherId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'You do not have permission to edit this class.' });
        return;
      }
      const updated = await dbUpdateClass(classId, req.body || {});
      res.json({ classItem: updated });
    } catch (err) {
      handleServerError(res, 'update-class', err);
    }
  });

  app.get('/api/data/memberships', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const memberships = await dbListMemberships(req.user!);
      res.json({ memberships });
    } catch (err) {
      handleServerError(res, 'list-memberships', err);
    }
  });

  app.post('/api/data/memberships', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      if (user.role === 'student') {
        res.status(403).json({ error: 'Only teachers and administrators can add learners directly.' });
        return;
      }
      const classId = String(req.body?.classId || '');
      const learnerName = String(req.body?.learnerName || '').trim().slice(0, 80);
      const learnerUid = req.body?.learnerUid ? String(req.body.learnerUid) : generateId('stu');

      if (!classId || !learnerName) {
        res.status(400).json({ error: 'Class ID and learner name are required.' });
        return;
      }

      const cls = await dbGetClassById(classId);
      if (!cls) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }
      if (cls.teacherId !== user.uid && user.role !== 'admin') {
        res.status(403).json({ error: 'You can only add learners to your own classes.' });
        return;
      }

      const cfg = await dbGetPlatformConfig();
      const maxStudents = Math.min(200, cfg.maxStudentsPerTeacher || 200);
      const activeCount = await dbCountTeacherActiveStudents(cls.teacherId);
      if (activeCount >= maxStudents) {
        res.status(403).json({
          error: `Teacher student limit reached. Each teacher can manage a maximum of ${maxStudents} active learners.`,
        });
        return;
      }

      const membership: ClassMembership = {
        id: generateId('mem'),
        classId: cls.id,
        teacherId: cls.teacherId,
        studentId: learnerUid,
        studentName: learnerName,
        grade: cls.grade,
        learningArea: cls.learningArea,
        status: 'active',
      };
      const saved = await dbAddMembership(membership);
      res.status(201).json({ membership: saved });
    } catch (err) {
      handleServerError(res, 'add-membership', err);
    }
  });

  app.patch('/api/data/memberships/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      const nextStatus = req.body?.status === 'inactive' ? 'inactive' : 'active';
      const existing = await dbGetMembershipById(id);
      if (!existing) {
        res.status(404).json({ error: 'Membership record not found.' });
        return;
      }
      if (existing.teacherId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'You do not have permission to update this learner membership.' });
        return;
      }
      if (existing.status === nextStatus) {
        res.json({ membership: existing });
        return;
      }

      if (nextStatus === 'active') {
        const cfg = await dbGetPlatformConfig();
        const maxStudents = Math.min(200, cfg.maxStudentsPerTeacher || 200);
        const activeCount = await dbCountTeacherActiveStudents(existing.teacherId);
        if (activeCount >= maxStudents) {
          res.status(403).json({
            error: `Teacher student limit reached. Maximum of ${maxStudents} active learners allowed.`,
          });
          return;
        }
      }

      const updated = await dbUpdateMembershipStatus(id, nextStatus);
      res.json({ membership: updated });
    } catch (err) {
      handleServerError(res, 'update-membership', err);
    }
  });

  app.post('/api/data/memberships/join-invite', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const student = req.user!;
      const cleanCode = String(req.body?.inviteCode || '').trim().toUpperCase();
      if (!cleanCode) {
        res.status(400).json({ error: 'Enter a valid class invite code.' });
        return;
      }

      const cls = await dbGetClassByInviteCode(cleanCode);
      if (!cls) {
        res.status(404).json({ error: 'Class invite code not found or no longer active.' });
        return;
      }

      const membershipId = `mem_${cls.id}_${student.uid}`.slice(0, 120);
      const existing = await dbGetMembershipById(membershipId);
      if (!existing || existing.status !== 'active') {
        const cfg = await dbGetPlatformConfig();
        const maxStudents = Math.min(200, cfg.maxStudentsPerTeacher || 200);
        const activeCount = await dbCountTeacherActiveStudents(cls.teacherId);
        if (activeCount >= maxStudents) {
          res.status(403).json({
            error: `This teacher has reached the maximum limit of ${maxStudents} active learners.`,
          });
          return;
        }
      }

      const membership: ClassMembership = {
        id: membershipId,
        classId: cls.id,
        teacherId: cls.teacherId,
        studentId: student.uid,
        studentName: student.displayName,
        grade: cls.grade,
        learningArea: cls.learningArea,
        status: 'active',
      };
      const saved = await dbAddMembership(membership);
      res.status(201).json({ membership: saved });
    } catch (err) {
      handleServerError(res, 'join-invite', err);
    }
  });

  // ============================================================================
  // QUIZZES, VERSIONING & MODERATION
  // ============================================================================

  app.get('/api/data/quizzes/private', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const quizzes = await dbListPrivateQuizzes(req.user!.uid);
      res.json({ quizzes });
    } catch (err) {
      handleServerError(res, 'list-private-quizzes', err);
    }
  });

  app.get('/api/data/quizzes/shared', requireAuth, async (_req, res) => {
    try {
      const quizzes = await dbListApprovedSharedQuizzes();
      res.json({ quizzes });
    } catch (err) {
      handleServerError(res, 'list-shared-quizzes', err);
    }
  });

  app.get('/api/data/quizzes/pending', requireAuth, requireReviewerOrAdmin, async (_req, res) => {
    try {
      const quizzes = await dbListPendingReviewQuizzes();
      res.json({ quizzes });
    } catch (err) {
      handleServerError(res, 'list-pending-quizzes', err);
    }
  });

  app.post('/api/data/quizzes', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const owner = req.user!;
      if (owner.role === 'student') {
        res.status(403).json({ error: 'Only teachers, reviewers, and administrators can create quizzes.' });
        return;
      }

      const body = req.body || {};
      const existing = body.id ? await dbGetQuizById(String(body.id)) : null;
      if (existing && existing.ownerId !== owner.uid && owner.role !== 'admin') {
        res.status(403).json({ error: 'You can only edit quizzes you own.' });
        return;
      }

      const id = existing ? existing.id : generateId('quiz');
      const nextVersion = existing ? existing.version + 1 : 1;

      const requestedScope = body.libraryScope === 'shared' ? 'shared' : 'private';
      let safeStatus: ModerationStatus = body.moderationStatus || 'draft';
      if (requestedScope === 'shared' && safeStatus === 'approved' && owner.role !== 'admin') {
        safeStatus = 'pending_review';
      }

      const questions = Array.isArray(body.questions) ? (body.questions as QuizQuestion[]).slice(0, 50) : [];
      const record: Quiz = {
        id,
        ownerId: existing ? existing.ownerId : owner.uid,
        ownerName: existing ? existing.ownerName : owner.displayName,
        title: String(body.title || 'Untitled Quiz').trim().slice(0, 140),
        description: String(body.description || '').trim().slice(0, 600),
        grade: String(body.grade || 'Grade 7').slice(0, 40),
        gradeBand: body.gradeBand || 'Grades 7-9',
        learningArea: String(body.learningArea || 'Integrated Science').slice(0, 100),
        strand: String(body.strand || '').slice(0, 120),
        subStrand: String(body.subStrand || '').slice(0, 120),
        learningOutcome: String(body.learningOutcome || '').slice(0, 400),
        difficulty: body.difficulty || 'Proficient',
        language: body.language || 'English',
        libraryScope: requestedScope,
        moderationStatus: safeStatus,
        version: nextVersion,
        aiGenerated: Boolean(body.aiGenerated),
        questionCount: questions.length,
        questions,
      };

      const saved = await dbSaveQuizWithVersion(record);
      res.status(existing ? 200 : 201).json({ quiz: saved });
    } catch (err) {
      handleServerError(res, 'save-quiz', err);
    }
  });

  app.patch('/api/data/quizzes/:id/moderate', requireAuth, requireReviewerOrAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const quizId = String(req.params.id);
      const decision = req.body?.decision;
      if (!['approved', 'rejected', 'changes_requested'].includes(decision)) {
        res.status(400).json({ error: 'Invalid moderation decision.' });
        return;
      }
      const reviewNotes = String(req.body?.reviewNotes || '').trim().slice(0, 500);
      await dbModerateQuiz(quizId, req.user!.uid, decision, reviewNotes);
      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: `QUIZ_MODERATION_${String(decision).toUpperCase()}`,
        targetType: 'quiz',
        targetId: quizId,
        summary: `Decision: ${decision}. Notes: ${reviewNotes.slice(0, 180)}`,
      });
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'moderate-quiz', err);
    }
  });

  app.delete('/api/data/quizzes/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const quizId = String(req.params.id);
      const existing = await dbGetQuizById(quizId);
      if (!existing) {
        res.status(404).json({ error: 'Quiz not found.' });
        return;
      }
      if (existing.ownerId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'You do not have permission to delete this quiz.' });
        return;
      }
      await dbDeleteQuiz(quizId);
      res.json({ ok: true });
    } catch (err) {
      handleServerError(res, 'delete-quiz', err);
    }
  });

  // ============================================================================
  // ASSIGNMENTS, SERVER-SEALED GRADING, ATTEMPTS & BADGES
  // ============================================================================

  app.get('/api/data/assignments', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const assignments = await dbListAssignments(req.user!);
      const hydrated: Assignment[] = [];
      for (const a of assignments) {
        if (!a.sharePin) {
          const pin = await generateUniqueSharePin();
          const updated = await dbUpdateAssignmentShare(a.id, { sharePin: pin, shareEnabled: a.shareEnabled !== false });
          hydrated.push(updated || { ...a, sharePin: pin, shareEnabled: a.shareEnabled !== false });
        } else {
          hydrated.push(a);
        }
      }
      res.json({ assignments: hydrated });
    } catch (err) {
      handleServerError(res, 'list-assignments', err);
    }
  });

  app.post('/api/data/assignments', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const teacher = req.user!;
      if (teacher.role === 'student') {
        res.status(403).json({ error: 'Only teachers and administrators can create assignments.' });
        return;
      }

      const { cls, quiz, config } = req.body || {};
      if (!cls?.id || !quiz?.id || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
        res.status(400).json({ error: 'Valid class, quiz, and questions are required.' });
        return;
      }

      const studentQuestions = sanitizeQuestionsForStudent(quiz.questions as QuizQuestion[], {
        randomizeQuestions: Boolean(config?.randomizeQuestions),
        randomizeAnswers: Boolean(config?.randomizeAnswers),
      });

      const encryptedAnswerKey = sealAnswerKey({
        quizId: String(quiz.id),
        quizVersion: Number(quiz.version) || 1,
        allowReview: config?.allowReview !== false,
        questions: quiz.questions as QuizQuestion[],
      });

      const nowIso = new Date().toISOString().slice(0, 10);
      const openDate = String(config?.openDate || '');
      const status: 'scheduled' | 'active' = openDate && openDate > nowIso ? 'scheduled' : 'active';
      const sharePin = await generateUniqueSharePin();

      const assignment: Assignment = {
        id: generateId('asgn'),
        teacherId: teacher.uid,
        teacherName: teacher.displayName,
        classId: String(cls.id),
        className: String(cls.name || 'Class').slice(0, 100),
        assignedStudentIds: Array.isArray(config?.assignedStudentIds) ? config.assignedStudentIds : [],
        quizId: String(quiz.id),
        quizVersion: Number(quiz.version) || 1,
        title: String(config?.title || quiz.title || 'Assignment').trim().slice(0, 140),
        instructions: String(config?.instructions || '').trim().slice(0, 800),
        mode: config?.mode === 'assessment' || config?.mode === 'revision' ? config.mode : 'homework',
        grade: String(quiz.grade || 'Grade 7'),
        learningArea: String(quiz.learningArea || 'General'),
        openDate,
        dueDate: String(config?.dueDate || ''),
        timeLimitMinutes: Math.max(0, Number(config?.timeLimitMinutes) || 0),
        maxAttempts: Math.max(1, Number(config?.maxAttempts) || 1),
        randomizeQuestions: Boolean(config?.randomizeQuestions),
        randomizeAnswers: Boolean(config?.randomizeAnswers),
        allowReview: config?.allowReview !== false,
        studentQuestions,
        encryptedAnswerKey,
        sharePin,
        shareEnabled: config?.shareEnabled !== false,
        status,
      };

      const saved = await dbCreateAssignment(assignment);
      res.status(201).json({ assignment: saved });
    } catch (err) {
      handleServerError(res, 'create-assignment', err);
    }
  });

  /**
   * Toggle link sharing or regenerate a fresh synced 6-digit joining PIN for an assigned quiz.
   */
  app.patch('/api/data/assignments/:id/share', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      const existing = await dbGetAssignmentById(id);
      if (!existing) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }
      if (existing.teacherId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the assigning teacher or an administrator can manage sharing for this quiz.' });
        return;
      }

      const regeneratePin = Boolean(req.body?.regeneratePin);
      const shareEnabled =
        typeof req.body?.shareEnabled === 'boolean' ? req.body.shareEnabled : existing.shareEnabled !== false;
      const nextPin = regeneratePin || !existing.sharePin ? await generateUniqueSharePin() : existing.sharePin;

      const updated = await dbUpdateAssignmentShare(id, {
        sharePin: nextPin,
        shareEnabled,
      });
      res.json({ assignment: updated });
    } catch (err) {
      handleServerError(res, 'update-assignment-share', err);
    }
  });

  /**
   * Public lookup of a shared assigned quiz via its synced 6-digit joining PIN (never returns encryptedAnswerKey).
   */
  app.get('/api/data/assignments/join/:pin', pinRateLimiter, async (req, res) => {
    try {
      const cleanPin = String(req.params.pin || '').replace(/\D/g, '').slice(0, 12);
      if (cleanPin.length < 4) {
        res.status(400).json({ error: 'Enter a valid 6-digit joining PIN.' });
        return;
      }
      const assignment = await dbFindAssignmentBySharePin(cleanPin);
      if (!assignment) {
        res.status(404).json({ error: 'No shared assigned quiz was found for that joining PIN.' });
        return;
      }
      if (assignment.shareEnabled === false) {
        res.status(403).json({ error: 'Link and PIN sharing is currently paused by the teacher for this assignment.' });
        return;
      }
      if (assignment.status === 'closed') {
        res.status(410).json({ error: 'This assigned quiz has already closed.' });
        return;
      }
      res.json({ assignment: stripEncryptedKey(assignment) });
    } catch (err) {
      handleServerError(res, 'lookup-assignment-pin', err);
    }
  });

  /**
   * Submit answers to a shared assigned quiz using its synced 6-digit joining PIN.
   * Always grades strictly using the server-stored encryptedAnswerKey.
   */
  app.post('/api/data/assignments/join/:pin/submit', pinRateLimiter, optionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cleanPin = String(req.params.pin || '').replace(/\D/g, '').slice(0, 12);
      const assignment = await dbFindAssignmentBySharePin(cleanPin);
      if (!assignment) {
        res.status(404).json({ error: 'Shared assigned quiz not found for this PIN.' });
        return;
      }
      if (assignment.shareEnabled === false) {
        res.status(403).json({ error: 'Link and PIN sharing is paused for this assignment.' });
        return;
      }
      if (assignment.status === 'closed') {
        res.status(410).json({ error: 'This assigned quiz is closed.' });
        return;
      }

      const { responsesByQuestionId, studentName } = req.body || {};
      if (typeof responsesByQuestionId !== 'object' || responsesByQuestionId === null) {
        res.status(400).json({ error: 'Quiz responses are required.' });
        return;
      }

      const authedUser = req.user;
      const safeName = authedUser
        ? authedUser.displayName
        : String(studentName || '').trim().slice(0, 80);

      if (!safeName || safeName.length < 2) {
        res.status(400).json({ error: 'Please enter your name (at least 2 characters) before submitting.' });
        return;
      }

      const graded = gradeAssignmentSubmission(assignment.encryptedAnswerKey, responsesByQuestionId, {
        allowReviewOverride: typeof assignment.allowReview === 'boolean' ? assignment.allowReview : undefined,
        streakDays: authedUser?.streakDays ?? 0,
      });

      const attempt: AttemptRecord = {
        id: generateId('att'),
        assignmentId: assignment.id,
        teacherId: assignment.teacherId,
        studentId: authedUser ? authedUser.uid : generateId('guest'),
        studentName: safeName,
        classId: assignment.classId,
        quizId: assignment.quizId,
        quizVersion: assignment.quizVersion || 1,
        learningArea: assignment.learningArea || 'General',
        grade: assignment.grade || 'Grade 7',
        mode: assignment.mode || 'homework',
        score: graded.score,
        maxScore: graded.maxScore,
        percentage: graded.percentage,
        correctCount: graded.correctCount,
        totalQuestions: graded.totalQuestions,
        xpAwarded: authedUser ? graded.xpAwarded : 0,
        needsTeacherReview: Boolean(graded.needsTeacherReview),
        responses: graded.responses,
      };

      const saved = await dbCreateAttempt(attempt);

      if (authedUser) {
        await dbUpdateStudentProgress(authedUser.uid, graded.xpAwarded);
        if (Array.isArray(graded.unlockedBadges)) {
          for (const b of graded.unlockedBadges) {
            await dbAddBadge({
              id: generateId('bdg'),
              studentId: authedUser.uid,
              title: b.title,
              description: b.description,
              category: b.category,
            });
          }
        }
      }

      res.status(201).json({ attempt: saved });
    } catch (err) {
      handleServerError(res, 'submit-assignment-pin', err);
    }
  });

  app.get('/api/data/attempts', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const attempts = await dbListAttempts(req.user!);
      res.json({ attempts });
    } catch (err) {
      handleServerError(res, 'list-attempts', err);
    }
  });

  app.post('/api/data/attempts', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const student = req.user!;
      const { assignment, responsesByQuestionId, previousPercentage } = req.body || {};
      if (!assignment?.id || typeof responsesByQuestionId !== 'object' || responsesByQuestionId === null) {
        res.status(400).json({ error: 'Assignment details and responses are required.' });
        return;
      }

      const storedAssignment = await dbGetAssignmentById(String(assignment.id));
      const answerKeyToGrade = storedAssignment?.encryptedAnswerKey || String(assignment.encryptedAnswerKey || '');
      if (!answerKeyToGrade) {
        res.status(400).json({ error: 'Valid assignment answer key not found.' });
        return;
      }

      const graded = gradeAssignmentSubmission(answerKeyToGrade, responsesByQuestionId, {
        allowReviewOverride:
          typeof storedAssignment?.allowReview === 'boolean'
            ? storedAssignment.allowReview
            : typeof assignment.allowReview === 'boolean'
              ? assignment.allowReview
              : undefined,
        previousPercentage: typeof previousPercentage === 'number' ? previousPercentage : undefined,
        streakDays: student.streakDays,
      });

      const attempt: AttemptRecord = {
        id: generateId('att'),
        assignmentId: String(storedAssignment?.id || assignment.id),
        teacherId: String(storedAssignment?.teacherId || assignment.teacherId),
        studentId: student.uid,
        studentName: student.displayName,
        classId: String(storedAssignment?.classId || assignment.classId),
        quizId: String(storedAssignment?.quizId || assignment.quizId),
        quizVersion: Number(storedAssignment?.quizVersion || assignment.quizVersion) || 1,
        learningArea: String(storedAssignment?.learningArea || assignment.learningArea || 'General'),
        grade: String(storedAssignment?.grade || assignment.grade || 'Grade 7'),
        mode: storedAssignment?.mode || assignment.mode || 'homework',
        score: graded.score,
        maxScore: graded.maxScore,
        percentage: graded.percentage,
        correctCount: graded.correctCount,
        totalQuestions: graded.totalQuestions,
        xpAwarded: graded.xpAwarded,
        needsTeacherReview: Boolean(graded.needsTeacherReview),
        responses: graded.responses,
      };

      const saved = await dbCreateAttempt(attempt);
      await dbUpdateStudentProgress(student.uid, graded.xpAwarded);

      if (Array.isArray(graded.unlockedBadges)) {
        for (const b of graded.unlockedBadges) {
          await dbAddBadge({
            id: generateId('bdg'),
            studentId: student.uid,
            title: b.title,
            description: b.description,
            category: b.category,
          });
        }
      }

      res.status(201).json({ attempt: saved });
    } catch (err) {
      handleServerError(res, 'submit-attempt', err);
    }
  });

  app.patch('/api/data/attempts/:id/review', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id);
      const existing = await dbGetAttemptById(id);
      if (!existing) {
        res.status(404).json({ error: 'Attempt not found.' });
        return;
      }
      if (existing.teacherId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the assigning teacher or an administrator can review this attempt.' });
        return;
      }
      const updatedScore = Math.max(0, Math.min(existing.maxScore, Number(req.body?.updatedScore) || 0));
      const percentage = existing.maxScore > 0 ? Math.round((updatedScore / existing.maxScore) * 100) : 0;
      const teacherFeedback = String(req.body?.teacherFeedback || '').trim().slice(0, 500);

      await dbTeacherReviewAttempt(id, updatedScore, percentage, teacherFeedback);
      res.json({ ok: true, score: updatedScore, percentage });
    } catch (err) {
      handleServerError(res, 'review-attempt', err);
    }
  });

  app.get('/api/data/badges/:studentId', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const studentId = String(req.params.studentId);
      if (req.user!.uid !== studentId && req.user!.role === 'student') {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const badges = await dbListBadges(studentId);
      res.json({ badges });
    } catch (err) {
      handleServerError(res, 'list-badges', err);
    }
  });

  // ============================================================================
  // LIVE SESSION RECORDS & AI QUOTA RECORDS
  // ============================================================================

  app.get('/api/data/live-records', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const records = await dbListLiveSessionRecords(req.user!);
      res.json({ records });
    } catch (err) {
      handleServerError(res, 'list-live-records', err);
    }
  });

  app.post('/api/data/live-records', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      if (user.role === 'student') {
        res.status(403).json({ error: 'Only hosts and administrators can save live session records.' });
        return;
      }
      const body = req.body as LiveSessionSummary;
      const record: LiveSessionSummary = {
        ...body,
        id: String(body.id || generateId('live')),
        hostId: user.uid,
        hostName: String(body.hostName || user.displayName),
      };
      await dbSaveLiveSessionRecord(record);
      res.status(201).json({ record });
    } catch (err) {
      handleServerError(res, 'save-live-record', err);
    }
  });

  app.get('/api/data/ai-quota', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cfg = await dbGetPlatformConfig();
      const monthKey = getCurrentMonthKey();
      const quota = await dbGetOrInitAiQuota(req.user!.uid, monthKey, cfg.defaultMonthlyAiLimit);
      res.json({ quota });
    } catch (err) {
      handleServerError(res, 'get-ai-quota', err);
    }
  });

  app.post('/api/data/ai-quota/consume', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cfg = await dbGetPlatformConfig();
      const monthKey = getCurrentMonthKey();
      const current = await dbGetOrInitAiQuota(req.user!.uid, monthKey, cfg.defaultMonthlyAiLimit);
      const updated = await dbIncrementAiQuota(current.id);
      res.json({ quota: updated || { ...current, usedCount: current.usedCount + 1 } });
    } catch (err) {
      handleServerError(res, 'consume-ai-quota', err);
    }
  });

  // ============================================================================
  // CONTACT GADSA SYSTEMS ENQUIRIES & SUPERADMIN NOTIFICATIONS INBOX
  // ============================================================================

  app.post('/api/data/enquiries', enquiryRateLimiter, async (req, res) => {
    try {
      const body = req.body || {};
      const fullName = String(body.fullName || '').trim().slice(0, 120);
      const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
      const school = String(body.school || '').trim().slice(0, 160);
      const message = String(body.message || '').trim().slice(0, 2000);
      const source = String(body.source || 'contact_modal').trim().slice(0, 80) || 'contact_modal';

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
        return;
      }
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(email)) {
        res.status(400).json({ error: 'Please enter a valid work or school email address.' });
        return;
      }
      if (message.length < 2) {
        res.status(400).json({ error: 'Please tell us how Gadsa Systems can help.' });
        return;
      }

      const saved = await dbCreateContactEnquiry({
        id: generateId('enq'),
        fullName,
        email,
        school,
        message,
        source,
      });

      res.status(201).json({
        enquiry: {
          id: saved.id,
          createdAt: saved.createdAt,
        },
      });
    } catch (err) {
      handleServerError(res, 'create-contact-enquiry', err);
    }
  });

  app.get('/api/data/admin/enquiries', requireAuth, requireAdmin, async (_req: AuthenticatedRequest, res) => {
    try {
      const [enquiries, unreadCount] = await Promise.all([
        dbListContactEnquiries(200),
        dbCountUnreadContactEnquiries(),
      ]);
      res.json({ enquiries, unreadCount });
    } catch (err) {
      handleServerError(res, 'admin-list-enquiries', err);
    }
  });

  app.get('/api/data/admin/enquiries/unread-count', requireAuth, requireAdmin, async (_req: AuthenticatedRequest, res) => {
    try {
      const unreadCount = await dbCountUnreadContactEnquiries();
      res.json({ unreadCount });
    } catch (err) {
      handleServerError(res, 'admin-unread-enquiries-count', err);
    }
  });

  app.post('/api/data/admin/enquiries/mark-all-read', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const updatedCount = await dbMarkAllContactEnquiriesRead();
      if (updatedCount > 0) {
        await dbWriteAuditLog({
          id: generateId('log'),
          actorId: req.user!.uid,
          actorEmail: req.user!.email,
          action: 'ENQUIRIES_MARK_ALL_READ',
          targetType: 'contactEnquiry',
          targetId: 'all',
          summary: `Marked ${updatedCount} unread Gadsa Systems enquiry notification(s) as read.`,
        });
      }
      res.json({ updatedCount, unreadCount: 0 });
    } catch (err) {
      handleServerError(res, 'admin-mark-all-enquiries-read', err);
    }
  });

  app.patch('/api/data/admin/enquiries/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const existing = await dbGetContactEnquiryById(id);
      if (!existing) {
        res.status(404).json({ error: 'Enquiry notification not found.' });
        return;
      }

      const rawStatus = req.body?.status;
      let status: ContactEnquiryStatus | undefined;
      if (rawStatus !== undefined) {
        if (rawStatus === 'unread' || rawStatus === 'read' || rawStatus === 'replied' || rawStatus === 'archived') {
          status = rawStatus;
        } else {
          res.status(400).json({ error: 'Invalid enquiry status.' });
          return;
        }
      }

      const adminNotes =
        typeof req.body?.adminNotes === 'string'
          ? req.body.adminNotes.trim().slice(0, 1500)
          : undefined;

      const updated = await dbUpdateContactEnquiry(id, { status, adminNotes });
      const unreadCount = await dbCountUnreadContactEnquiries();

      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'ENQUIRY_UPDATED',
        targetType: 'contactEnquiry',
        targetId: id,
        summary: `Updated enquiry from ${existing.fullName} (${existing.email}) to status "${updated?.status || existing.status}".`,
      });

      res.json({ enquiry: updated, unreadCount });
    } catch (err) {
      handleServerError(res, 'admin-update-enquiry', err);
    }
  });

  app.delete('/api/data/admin/enquiries/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const existing = await dbGetContactEnquiryById(id);
      if (!existing) {
        res.status(404).json({ error: 'Enquiry notification not found.' });
        return;
      }
      await dbDeleteContactEnquiry(id);
      const unreadCount = await dbCountUnreadContactEnquiries();

      await dbWriteAuditLog({
        id: generateId('log'),
        actorId: req.user!.uid,
        actorEmail: req.user!.email,
        action: 'ENQUIRY_DELETED',
        targetType: 'contactEnquiry',
        targetId: id,
        summary: `Deleted enquiry from ${existing.fullName} (${existing.email}).`,
      });

      res.json({ ok: true, unreadCount });
    } catch (err) {
      handleServerError(res, 'admin-delete-enquiry', err);
    }
  });
}
