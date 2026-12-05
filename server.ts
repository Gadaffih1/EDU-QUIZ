import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: '.env.local' });
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  requireAuth,
  requireAdmin,
  createRateLimiter,
  type AuthenticatedRequest,
} from './server/authMiddleware.ts';
import {
  getTalkSasaDbStatus,
  initAndSeedTalkSasaDb,
} from './server/talksasaDb.ts';
import { attachTalkSasaRoutes } from './server/talksasaRoutes.ts';
import {
  sanitizeQuestionsForStudent,
  sealAnswerKey,
  gradeAssignmentSubmission,
} from './server/grading.ts';
import {
  AiGeneratorError,
  generateCbcQuestions,
  getQuotaStatus,
  isGeminiConfigured,
  setGlobalMonthlyAiLimit,
  setTeacherMonthlyAiLimit,
  syncClientQuotaToServer,
} from './server/aiGenerator.ts';
import {
  attachLiveArenaWebSocket,
  createLiveSession,
  getPublicSessionCheck,
  listActiveSessionsForAdmin,
  MAX_LIVE_PARTICIPANTS,
} from './server/liveArena.ts';
import {
  attachAnonymousQaRoutes,
  attachAnonymousQaWebSocket,
} from './server/anonymousQa.ts';
import type { QuizQuestion } from './src/types/eduquizz.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  // Initialize & seed TalkSasa hosting database before accepting requests
  await initAndSeedTalkSasaDb();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  const aiRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 10, keyPrefix: 'ai' });
  const apiRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 180, keyPrefix: 'api' });

  app.use('/api', apiRateLimiter);

  // Health Check (includes TalkSasa DB status)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'EduQuiz by EduSmart Systems',
      maxStudentsPerTeacher: 200,
      maxLiveParticipants: MAX_LIVE_PARTICIPANTS,
      database: getTalkSasaDbStatus(),
      aiConfigured: isGeminiConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  // Mount TalkSasa Auth + Data API Routes
  attachTalkSasaRoutes(app);

  // Mount Anonymous Q&A Hosting & Zero-Name Response Routes
  attachAnonymousQaRoutes(app);

  // Server-side enforcement of 200 active students per teacher
  app.post('/api/classes/validate-cap', requireAuth, (req: AuthenticatedRequest, res) => {
    const currentActive = Number(req.body?.currentActiveCount);
    const adding = Number(req.body?.addingCount ?? 1);
    if (!Number.isFinite(currentActive) || !Number.isFinite(adding) || currentActive < 0 || adding < 0) {
      res.status(400).json({ error: 'Invalid student count payload.' });
      return;
    }
    const nextTotal = currentActive + adding;
    if (nextTotal > 200) {
      res.status(403).json({
        allowed: false,
        maxAllowed: 200,
        error: 'Teacher student limit reached. Each teacher can manage a maximum of 200 active learners.',
      });
      return;
    }
    res.json({ allowed: true, nextTotal, maxAllowed: 200 });
  });

  // AI Quota Status & Admin Limit Controls
  app.get('/api/ai/quota', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    res.json(getQuotaStatus(uid));
  });

  app.post('/api/ai/quota/sync', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const usedCount = Number(req.body?.usedCount ?? 0);
    const monthlyLimit = typeof req.body?.monthlyLimit === 'number' ? req.body.monthlyLimit : undefined;
    syncClientQuotaToServer(uid, usedCount, monthlyLimit);
    res.json(getQuotaStatus(uid));
  });

  app.post('/api/admin/quota-config', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { defaultMonthlyAiLimit, targetUserId, teacherMonthlyLimit } = req.body || {};
    if (typeof defaultMonthlyAiLimit === 'number') {
      const updated = setGlobalMonthlyAiLimit(defaultMonthlyAiLimit);
      res.json({ defaultMonthlyAiLimit: updated });
      return;
    }
    if (targetUserId && typeof teacherMonthlyLimit === 'number') {
      const updated = setTeacherMonthlyAiLimit(String(targetUserId), teacherMonthlyLimit);
      res.json({ targetUserId, ...updated });
      return;
    }
    res.status(400).json({ error: 'Specify defaultMonthlyAiLimit or targetUserId + teacherMonthlyLimit.' });
  });

  // Server-Side Gemini AI CBC Question Generator
  app.post('/api/ai/generate-questions', requireAuth, aiRateLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body || {};
      if (typeof body.syncedUsedCount === 'number') {
        syncClientQuotaToServer(uid, body.syncedUsedCount, body.syncedMonthlyLimit);
      }

      const result = await generateCbcQuestions(uid, {
        grade: String(body.grade || 'Grade 7'),
        learningArea: String(body.learningArea || 'Integrated Science'),
        strand: String(body.strand || ''),
        subStrand: String(body.subStrand || ''),
        learningOutcome: String(body.learningOutcome || ''),
        topic: String(body.topic || body.subStrand || 'Core Concepts'),
        questionCount: Number(body.questionCount || 5),
        questionType: body.questionType || 'mixed',
        difficulty: body.difficulty || 'Proficient',
        language: body.language || 'English',
      });

      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI questions.';
      const statusCode =
        err instanceof AiGeneratorError
          ? err.statusCode
          : message.includes('quota reached')
            ? 429
            : 500;
      console.error('[AI Generator Error]', message);
      res.status(statusCode).json({ error: message });
    }
  });

  // Seal Assignment Answer Key (AES-256-GCM) so Students Never See Plaintext Answers
  app.post('/api/assignments/seal-key', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const { quizId, quizVersion, questions, randomizeQuestions, randomizeAnswers, allowReview } = req.body || {};
      if (!quizId || !Array.isArray(questions) || questions.length === 0) {
        res.status(400).json({ error: 'Quiz ID and non-empty questions array are required.' });
        return;
      }

      const studentQuestions = sanitizeQuestionsForStudent(questions as QuizQuestion[], {
        randomizeQuestions: Boolean(randomizeQuestions),
        randomizeAnswers: Boolean(randomizeAnswers),
      });

      const encryptedAnswerKey = sealAnswerKey({
        quizId: String(quizId),
        quizVersion: Number(quizVersion) || 1,
        allowReview: allowReview !== false,
        questions: questions as QuizQuestion[],
      });

      res.json({ studentQuestions, encryptedAnswerKey });
    } catch (err) {
      console.error('[Seal Key Error]', err);
      res.status(500).json({ error: 'Unable to seal assignment answer key.' });
    }
  });

  // Server-Authoritative Assignment Grading & Verified XP Calculation
  app.post('/api/assignments/grade', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const { encryptedAnswerKey, responses, allowReviewOverride, previousPercentage, streakDays } = req.body || {};
      if (!encryptedAnswerKey || typeof responses !== 'object' || responses === null) {
        res.status(400).json({ error: 'Sealed answer key and student responses are required.' });
        return;
      }

      const graded = gradeAssignmentSubmission(String(encryptedAnswerKey), responses, {
        allowReviewOverride: typeof allowReviewOverride === 'boolean' ? allowReviewOverride : undefined,
        previousPercentage: typeof previousPercentage === 'number' ? previousPercentage : undefined,
        streakDays: typeof streakDays === 'number' ? streakDays : 0,
      });

      res.json(graded);
    } catch (err) {
      console.error('[Grade Assignment Error]', err);
      res.status(400).json({ error: 'Failed to verify and grade submission.' });
    }
  });

  // Live Quiz Arena: Create Authoritative Session
  app.post('/api/live/sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const hostName = String(body.hostName || req.user?.displayName || req.user?.email || 'EduQuiz Teacher');
      const appOrigin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;

      const created = await createLiveSession({
        hostId: req.user!.uid,
        hostName,
        quizId: String(body.quizId || 'custom_quiz'),
        quizTitle: String(body.quizTitle || 'Live EduQuiz Session'),
        grade: String(body.grade || 'Grade 7'),
        learningArea: String(body.learningArea || 'General'),
        mode: body.mode === 'team' ? 'team' : 'individual',
        requireApproval: Boolean(body.requireApproval),
        speedBonusEnabled: body.speedBonusEnabled !== false,
        questions: body.questions as QuizQuestion[],
        appOrigin,
      });

      res.status(201).json(created);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to start live session.';
      res.status(400).json({ error: message });
    }
  });

  // Public PIN lookup (exposes zero question/answer data)
  app.get('/api/live/sessions/:pin/check', (req, res) => {
    const info = getPublicSessionCheck(req.params.pin);
    if (!info) {
      res.status(404).json({ error: 'No active live session found with that PIN.' });
      return;
    }
    res.json(info);
  });

  // Admin Live Session Monitoring
  app.get('/api/live/admin/active', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({ sessions: listActiveSessionsForAdmin() });
  });

  // Internal test-only session creation route guarded by loopback check when running local load tests
  if (!IS_PROD) {
    app.post('/api/internal/test-live-session', async (req, res) => {
      const remoteAddr = req.socket.remoteAddress || '';
      const isLocal = remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr === '::ffff:127.0.0.1';
      if (!isLocal) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      try {
        const body = req.body || {};
        const created = await createLiveSession({
          hostId: 'load_test_host',
          hostName: 'Load Test Host',
          quizId: 'load_test_quiz',
          quizTitle: String(body.quizTitle || 'Concurrency Stress Test'),
          grade: 'Grade 8',
          learningArea: 'Mathematics',
          mode: body.mode === 'team' ? 'team' : 'individual',
          questions: body.questions as QuizQuestion[],
          appOrigin: `http://127.0.0.1:${PORT}`,
        });
        res.status(201).json(created);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Test session creation failed' });
      }
    });
  }

  const httpServer = http.createServer(app);
  attachLiveArenaWebSocket(httpServer);
  attachAnonymousQaWebSocket(httpServer);

  // Mount Vite Dev Middleware OR Production Static Assets
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[EduQuiz Server] Listening on http://0.0.0.0:${PORT} (mode: ${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[EduQuiz Server] Fatal startup error:', err);
  process.exit(1);
});
