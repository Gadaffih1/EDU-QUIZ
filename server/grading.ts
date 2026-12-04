import crypto from 'node:crypto';
import type {
  GradedQuestionResult,
  QuizQuestion,
  StudentQuestion,
} from '../src/types/eduquizz.ts';

// Derive a 32-byte AES-256-GCM key from server-side environment secret or ephemeral fallback
const RAW_SECRET = process.env.EDUQUIZZ_KEY_SECRET || crypto.randomBytes(32).toString('hex');
const ENCRYPTION_KEY = crypto.createHash('sha256').update(RAW_SECRET).digest();

interface SealedAnswerPayload {
  quizId: string;
  quizVersion: number;
  allowReview: boolean;
  questions: QuizQuestion[];
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Strips correct answers and explanations from questions so students never see them before submission.
 */
export function sanitizeQuestionsForStudent(
  questions: QuizQuestion[],
  options?: { randomizeQuestions?: boolean; randomizeAnswers?: boolean }
): StudentQuestion[] {
  const source = options?.randomizeQuestions ? shuffleArray(questions) : questions;

  return source.map((q) => {
    const sanitized: StudentQuestion = {
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options || [],
      mediaUrl: q.mediaUrl,
      diagramLabels: q.diagramLabels,
      points: q.points || 100,
      timerSec: q.timerSec || 20,
    };

    if (q.type === 'matching' && q.matchingPairs && q.matchingPairs.length > 0) {
      sanitized.matchingLeft = q.matchingPairs.map((p) => p.left);
      sanitized.matchingRightShuffled = shuffleArray(q.matchingPairs.map((p) => p.right));
    }

    if (q.type === 'ordering' && q.correctAnswers && q.correctAnswers.length > 0) {
      sanitized.orderingItemsShuffled = shuffleArray(q.correctAnswers);
    }

    return sanitized;
  });
}

/**
 * Encrypts the quiz answer key with AES-256-GCM so it can be stored safely on Firestore assignment docs.
 */
export function sealAnswerKey(payload: SealedAnswerPayload): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${authTag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function unsealAnswerKey(sealedBlob: string): SealedAnswerPayload {
  const parts = sealedBlob.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed sealed answer key.');
  }
  const iv = Buffer.from(parts[0], 'base64');
  const authTag = Buffer.from(parts[1], 'base64');
  const ciphertext = Buffer.from(parts[2], 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as SealedAnswerPayload;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Authoritatively evaluates a single question across all 8 EduQuizz question types.
 */
export function evaluateSingleQuestion(
  question: QuizQuestion,
  submitted: string[],
  revealAnswer: boolean
): GradedQuestionResult {
  const maxPoints = Math.max(10, Number(question.points) || 100);
  const cleanSubmitted = Array.isArray(submitted) ? submitted.map((s) => String(s)) : [];
  let isCorrect = false;
  let pointsEarned = 0;
  let needsTeacherReview = false;

  switch (question.type) {
    case 'multiple_choice':
    case 'true_false':
    case 'image_based':
    case 'diagram_based': {
      const expected = question.correctAnswers[0] ?? '';
      isCorrect = cleanSubmitted.length === 1 && normalizeText(cleanSubmitted[0]) === normalizeText(expected);
      pointsEarned = isCorrect ? maxPoints : 0;
      break;
    }

    case 'multiple_select': {
      const expectedSet = new Set(question.correctAnswers.map(normalizeText));
      const submittedSet = new Set(cleanSubmitted.map(normalizeText));
      isCorrect =
        expectedSet.size > 0 &&
        expectedSet.size === submittedSet.size &&
        [...expectedSet].every((ans) => submittedSet.has(ans));
      if (isCorrect) {
        pointsEarned = maxPoints;
      } else if (expectedSet.size > 0) {
        // Partial credit only when zero wrong options selected
        const hasWrong = [...submittedSet].some((ans) => !expectedSet.has(ans));
        if (!hasWrong && submittedSet.size > 0) {
          pointsEarned = Math.round((submittedSet.size / expectedSet.size) * maxPoints * 0.5);
        }
      }
      break;
    }

    case 'matching': {
      const pairs = question.matchingPairs || [];
      const expected = pairs.map((p) => `${normalizeText(p.left)}=>${normalizeText(p.right)}`);
      const actual = cleanSubmitted.map((s) => {
        const [l, r] = s.split('=>');
        return `${normalizeText(l || '')}=>${normalizeText(r || '')}`;
      });
      const matchCount = expected.filter((pair, idx) => actual[idx] === pair).length;
      isCorrect = expected.length > 0 && matchCount === expected.length;
      pointsEarned = expected.length > 0 ? Math.round((matchCount / expected.length) * maxPoints) : 0;
      break;
    }

    case 'ordering': {
      const expected = question.correctAnswers.map(normalizeText);
      const actual = cleanSubmitted.map(normalizeText);
      isCorrect =
        expected.length > 0 &&
        expected.length === actual.length &&
        expected.every((val, idx) => actual[idx] === val);
      pointsEarned = isCorrect ? maxPoints : 0;
      break;
    }

    case 'short_answer': {
      const accepted = question.correctAnswers.map(normalizeText).filter(Boolean);
      const answer = normalizeText(cleanSubmitted[0] || '');
      if (question.requiresTeacherReview || accepted.length === 0) {
        needsTeacherReview = true;
        isCorrect = false;
        pointsEarned = 0;
      } else {
        isCorrect = accepted.some((acc) => answer === acc || (acc.length >= 4 && answer.includes(acc)));
        pointsEarned = isCorrect ? maxPoints : 0;
      }
      break;
    }
  }

  return {
    questionId: question.id,
    prompt: question.prompt,
    type: question.type,
    submittedAnswer: cleanSubmitted,
    isCorrect,
    pointsEarned,
    maxPoints,
    needsTeacherReview,
    ...(revealAnswer
      ? {
          correctAnswers:
            question.type === 'matching' && question.matchingPairs
              ? question.matchingPairs.map((p) => `${p.left} => ${p.right}`)
              : question.correctAnswers,
          explanation: question.explanation,
        }
      : {}),
  };
}

/**
 * Authoritatively grades an assignment submission and computes server-verified XP rewards.
 */
export function gradeAssignmentSubmission(
  sealedBlob: string,
  responsesByQuestionId: Record<string, string[]>,
  options?: { allowReviewOverride?: boolean; previousPercentage?: number; streakDays?: number }
) {
  const payload = unsealAnswerKey(sealedBlob);
  const reveal = options?.allowReviewOverride ?? payload.allowReview;

  let score = 0;
  let maxScore = 0;
  let correctCount = 0;
  let needsTeacherReview = false;

  const gradedResponses: GradedQuestionResult[] = payload.questions.map((q) => {
    const submitted = responsesByQuestionId[q.id] || [];
    const result = evaluateSingleQuestion(q, submitted, reveal);
    score += result.pointsEarned;
    maxScore += result.maxPoints;
    if (result.isCorrect) correctCount += 1;
    if (result.needsTeacherReview) needsTeacherReview = true;
    return result;
  });

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

  // Balanced XP calculation: completion + accuracy + consistency streak + improvement bonus (not speed alone)
  const completionXp = 40;
  const accuracyXp = Math.round(percentage * 1.2);
  const streakBonus = Math.min((options?.streakDays || 0) * 5, 50);
  const improvementBonus =
    typeof options?.previousPercentage === 'number' && percentage > options.previousPercentage
      ? Math.min((percentage - options.previousPercentage) * 2, 60)
      : 0;
  const xpAwarded = completionXp + accuracyXp + streakBonus + improvementBonus;

  const unlockedBadges: Array<{ title: string; description: string; category: 'milestone' | 'streak' | 'mastery' | 'improvement' | 'participation' }> = [];
  if (percentage >= 90) {
    unlockedBadges.push({
      title: 'CBC Mastery Distinction',
      description: 'Scored 90% or higher on a CBC assessment.',
      category: 'mastery',
    });
  } else if (percentage >= 75) {
    unlockedBadges.push({
      title: 'Proficient Achiever',
      description: 'Demonstrated strong proficiency (75%+) on an assessment.',
      category: 'milestone',
    });
  }
  if (improvementBonus >= 20) {
    unlockedBadges.push({
      title: 'Rising Improver',
      description: 'Improved score significantly compared to a prior attempt.',
      category: 'improvement',
    });
  }

  return {
    quizId: payload.quizId,
    quizVersion: payload.quizVersion,
    score,
    maxScore,
    percentage,
    correctCount,
    totalQuestions: payload.questions.length,
    needsTeacherReview,
    xpAwarded,
    unlockedBadges,
    responses: gradedResponses,
  };
}
