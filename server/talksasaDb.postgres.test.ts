import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import pg from 'pg';
import type { Quiz } from '../src/types/eduquizz.ts';
import type { StoredUserRecord } from './talksasaDb.ts';
import * as db from './talksasaDb.ts';

test('production requires a PostgreSQL connection URL', async () => {
  const previous = process.env.DATABASE_URL;
  const nodeEnv = process.env.NODE_ENV;
  delete process.env.DATABASE_URL;
  process.env.NODE_ENV = 'production';
  try {
    await assert.rejects(db.initAndSeedTalkSasaDb(), /DATABASE_URL is required/);
    process.env.DATABASE_URL = 'mysql://localhost/example';
    await assert.rejects(db.initAndSeedTalkSasaDb(), /PostgreSQL host and database/);
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  }
});

test('unreachable private PostgreSQL host falls back in development but fails in production', async () => {
  const previous = process.env.DATABASE_URL;
  const nodeEnv = process.env.NODE_ENV;
  process.env.DATABASE_URL = 'postgresql://user:pass@nonexistent-internal-host.invalid:5432/eduquiz';
  try {
    process.env.NODE_ENV = 'development';
    const devStatus = await db.initAndSeedTalkSasaDb();
    assert.equal(devStatus.mode, 'preview_memory_awaiting_talksasa_env');
    assert.equal(devStatus.hostConfigured, true);
    assert.equal(devStatus.connected, false);
    assert.equal(devStatus.seeded, true);

    process.env.NODE_ENV = 'production';
    await assert.rejects(db.initAndSeedTalkSasaDb());
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  }
});

test('PostgreSQL persists and exports application data', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const connectionString = process.env.TEST_DATABASE_URL!;
  const admin = new pg.Client({ connectionString });
  const schema = `eduquiz_test_${randomUUID().replaceAll('-', '')}`;
  const previous = process.env.DATABASE_URL;
  await admin.connect();
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const url = new URL(connectionString);
  url.searchParams.set('options', `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  try {
    const status = await db.initAndSeedTalkSasaDb();
    assert.equal(status.mode, 'postgresql');
    assert.equal(status.connected, true);
    assert.ok((await db.dbListCurriculumNodes()).length > 0);

    const user: StoredUserRecord = {
      uid: 'teacher', displayName: "O'Brien", email: 'teacher@example.test',
      role: 'teacher', status: 'active', passwordHash: 'secret-hash',
      activeStudentCount: 0, xp: 0, level: 1, streakDays: 0,
      soundEnabled: true, reducedMotion: false, theme: 'light',
    };
    await db.dbCreateUser(user);
    assert.equal((await db.dbFindUserByEmail('TEACHER@example.test'))?.displayName, "O'Brien");
    await db.dbUpdateUserPreferences(user.uid, { reducedMotion: true });
    assert.equal((await db.dbFindUserByUid(user.uid))?.reducedMotion, true);

    await db.dbCreateClass({
      id: 'class', teacherId: user.uid, teacherName: user.displayName,
      name: 'Class', grade: 'Grade 7', learningArea: 'Math',
      inviteCode: 'CODE', activeCount: 0, competitionsEnabled: true,
      showRankings: false, archived: false,
    });
    await db.dbAddMembership({
      id: 'membership', classId: 'class', teacherId: user.uid,
      studentId: 'student', studentName: 'Student', grade: 'Grade 7',
      learningArea: 'Math', status: 'active',
    });
    assert.equal(await db.dbCountTeacherActiveStudents(user.uid), 1);
    await db.dbUpdateMembershipStatus('membership', 'inactive');
    assert.equal((await db.dbGetClassByInviteCode('code'))?.activeCount, 0);

    const quiz: Quiz = {
      id: 'quiz', ownerId: user.uid, ownerName: user.displayName, title: 'First',
      grade: 'Grade 7', gradeBand: 'Grades 7-9', learningArea: 'Math',
      difficulty: 'Proficient', language: 'English', libraryScope: 'private',
      moderationStatus: 'draft', version: 1, aiGenerated: false, questionCount: 0, questions: [],
    };
    await db.dbSaveQuizWithVersion(quiz);
    await db.dbSaveQuizWithVersion({ ...quiz, title: 'Updated' });
    assert.equal((await db.dbGetQuizById('quiz'))?.title, 'Updated');
    await db.dbCreateAssignment({
      id: 'assignment', teacherId: user.uid, classId: 'class', className: 'Class',
      assignedStudentIds: ['student'], quizId: quiz.id, quizVersion: 1, title: 'Assignment',
      mode: 'homework', grade: 'Grade 7', learningArea: 'Math', dueDate: '',
      maxAttempts: 1, allowReview: true, studentQuestions: [], encryptedAnswerKey: 'sealed', status: 'active',
    });
    assert.deepEqual((await db.dbListAssignments(user))[0].assignedStudentIds, ['student']);
    await db.dbCreateAttempt({
      id: 'attempt', assignmentId: 'assignment', teacherId: user.uid, studentId: 'student',
      studentName: 'Student', classId: 'class', quizId: quiz.id, score: 1, maxScore: 1,
      percentage: 100, correctCount: 1, totalQuestions: 1, xpAwarded: 10,
      needsTeacherReview: false, responses: [],
    });
    assert.equal((await db.dbGetAttemptById('attempt'))?.percentage, 100);
    await db.dbSaveLiveSessionRecord({
      id: 'live', pin: '123456', hostId: user.uid, hostName: user.displayName,
      quizId: quiz.id, quizTitle: quiz.title, mode: 'individual', participantCount: 1,
      averageAccuracy: 100, topPlayers: [{ displayName: 'Student', score: 10 }],
    });
    assert.equal((await db.dbListLiveSessionRecords(user))[0].topPlayers[0].score, 10);
    await db.dbSavePlatformConfig({ defaultMonthlyAiLimit: 25, maxStudentsPerTeacher: 50, maxLiveParticipants: 50 }, user.uid);
    assert.equal((await db.dbGetPlatformConfig()).defaultMonthlyAiLimit, 25);
    const quota = await db.dbGetOrInitAiQuota(user.uid, '2026-12', 25);
    assert.equal((await db.dbIncrementAiQuota(quota.id))?.usedCount, 1);

    await db.dbSavePromoMedia({ id: 'promo', type: 'slide', title: 'Test', description: 'First', order: 0, active: true });
    await db.dbSavePromoMedia({ id: 'promo', type: 'slide', title: 'Test', description: 'Updated', order: 0, active: false });
    assert.equal((await db.dbListPromoMedia()).some((item) => item.id === 'promo'), false);
    assert.equal((await db.dbListPromoMedia(true)).find((item) => item.id === 'promo')?.description, 'Updated');

    const dump = await db.dbExportMysqlDump();
    assert.equal(dump.tableCounts.users, 2);
    assert.match(dump.sql, /INSERT INTO `users`/);
    assert.doesNotMatch(dump.sql, /secret-hash/);
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.end();
  }
});
