import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'node:crypto';
import type { DifficultyLevel, QuestionType, QuizLanguage, QuizQuestion } from '../src/types/eduquizz.ts';

export interface AiGenerationParams {
  grade: string;
  learningArea: string;
  strand: string;
  subStrand: string;
  learningOutcome: string;
  topic: string;
  questionCount: number;
  questionType: QuestionType | 'mixed';
  difficulty: DifficultyLevel;
  language: QuizLanguage;
}

interface QuotaState {
  usedCount: number;
  monthlyLimit: number;
}

const DEFAULT_MONTHLY_LIMIT = 20;
let globalMonthlyLimit = DEFAULT_MONTHLY_LIMIT;
const serverQuotaLedger = new Map<string, QuotaState>();

function getCurrentMonthKey(): string {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${now.getUTCFullYear()}-${month}`;
}

export function getQuotaStatus(userId: string): { monthKey: string; usedCount: number; monthlyLimit: number; remaining: number } {
  const monthKey = getCurrentMonthKey();
  const key = `${userId}_${monthKey}`;
  const state = serverQuotaLedger.get(key) || { usedCount: 0, monthlyLimit: globalMonthlyLimit };
  return {
    monthKey,
    usedCount: state.usedCount,
    monthlyLimit: state.monthlyLimit,
    remaining: Math.max(0, state.monthlyLimit - state.usedCount),
  };
}

export function setGlobalMonthlyAiLimit(limit: number): number {
  const bounded = Math.max(0, Math.min(500, Math.floor(limit)));
  globalMonthlyLimit = bounded;
  for (const [, state] of serverQuotaLedger.entries()) {
    state.monthlyLimit = bounded;
  }
  return bounded;
}

export function setTeacherMonthlyAiLimit(userId: string, limit: number): QuotaState {
  const monthKey = getCurrentMonthKey();
  const key = `${userId}_${monthKey}`;
  const existing = serverQuotaLedger.get(key) || { usedCount: 0, monthlyLimit: globalMonthlyLimit };
  const updated: QuotaState = {
    usedCount: existing.usedCount,
    monthlyLimit: Math.max(0, Math.min(500, Math.floor(limit))),
  };
  serverQuotaLedger.set(key, updated);
  return updated;
}

export function syncClientQuotaToServer(userId: string, usedCount: number, monthlyLimit?: number): void {
  const monthKey = getCurrentMonthKey();
  const key = `${userId}_${monthKey}`;
  const existing = serverQuotaLedger.get(key);
  const effectiveLimit = typeof monthlyLimit === 'number' ? monthlyLimit : (existing?.monthlyLimit ?? globalMonthlyLimit);
  const effectiveUsed = Math.max(existing?.usedCount ?? 0, Math.max(0, Math.floor(usedCount)));
  serverQuotaLedger.set(key, { usedCount: effectiveUsed, monthlyLimit: effectiveLimit });
}

export class AiGeneratorError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'AiGeneratorError';
    this.statusCode = statusCode;
  }
}

const PLACEHOLDER_KEY_PATTERN =
  /^(MY_GEMINI_API_KEY|YOUR_GEMINI_API_KEY|YOUR_API_KEY|REPLACE_ME|CHANGE_ME|<.*>)$/i;

function sanitizeEnvSecret(raw: string | undefined): string {
  if (!raw) return '';
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (!value || PLACEHOLDER_KEY_PATTERN.test(value)) {
    return '';
  }
  return value;
}

export function resolveGeminiApiKey(): string {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.API_KEY,
    process.env.GOOGLE_GENAI_API_KEY,
  ];
  for (const candidate of candidates) {
    const cleaned = sanitizeEnvSecret(candidate);
    if (cleaned) return cleaned;
  }
  return '';
}

export function isGeminiConfigured(): boolean {
  return Boolean(resolveGeminiApiKey());
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new AiGeneratorError(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets (or your hosting Environment variables) and restart the server.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractGeminiErrorStatus(err: unknown): { status?: number; code?: string; message: string } {
  if (err instanceof AiGeneratorError) {
    return { status: err.statusCode, message: err.message };
  }
  const obj = (typeof err === 'object' && err !== null ? err : {}) as {
    status?: number;
    statusCode?: number;
    code?: string | number;
    message?: string;
    error?: { code?: number; status?: string; message?: string };
  };
  const status =
    typeof obj.status === 'number'
      ? obj.status
      : typeof obj.statusCode === 'number'
        ? obj.statusCode
        : typeof obj.error?.code === 'number'
          ? obj.error.code
          : undefined;
  const code = typeof obj.error?.status === 'string' ? obj.error.status : String(obj.code || '');
  const message = obj.error?.message || obj.message || String(err || 'Unknown Gemini API error');
  return { status, code, message };
}

function mapGeminiApiError(err: unknown): AiGeneratorError {
  if (err instanceof AiGeneratorError) return err;

  const { status, code, message } = extractGeminiErrorStatus(err);
  const upper = `${code || ''} ${message}`.toUpperCase();

  if (
    status === 400 && upper.includes('API_KEY') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID') ||
    status === 401 ||
    status === 403 ||
    upper.includes('PERMISSION_DENIED')
  ) {
    return new AiGeneratorError(
      'The configured Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets (or your hosting Environment variables).',
      403
    );
  }

  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return new AiGeneratorError(
      'Gemini API quota or rate limit exceeded. Wait a moment and try again, or select a billing-enabled key in Settings > Secrets. Your EduQuiz monthly AI credit was not deducted.',
      429
    );
  }

  if (status === 404 || upper.includes('NOT_FOUND')) {
    return new AiGeneratorError(
      'The configured Gemini model could not be reached. Please try again shortly. Your monthly AI quota was not deducted.',
      502
    );
  }

  return new AiGeneratorError(
    'Unable to reach the Gemini AI service right now. Please try again shortly. Your monthly AI quota was not deducted.',
    502
  );
}

function isRetryableGeminiError(err: unknown): boolean {
  if (err instanceof AiGeneratorError) return false;
  const { status, code, message } = extractGeminiErrorStatus(err);
  if (status === 400 || status === 401 || status === 403 || status === 404 || status === 429) {
    return false;
  }
  if (typeof status === 'number' && status >= 500) {
    return true;
  }
  const upper = `${code || ''} ${message}`.toUpperCase();
  return (
    upper.includes('UNAVAILABLE') ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('FETCH FAILED')
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generates CBC-aligned editable draft questions via server-side Gemini.
 * Strictly checks monthly quota before invoking Gemini and ONLY increments usage on success.
 */
export async function generateCbcQuestions(
  userId: string,
  params: AiGenerationParams
): Promise<{ questions: QuizQuestion[]; quota: ReturnType<typeof getQuotaStatus> }> {
  const status = getQuotaStatus(userId);
  if (status.remaining <= 0) {
    throw new AiGeneratorError(
      `Monthly AI generation quota reached (${status.usedCount}/${status.monthlyLimit} drafts for ${status.monthKey}). Manual quiz creation and quiz reuse remain available without AI credits.`,
      429
    );
  }

  const count = Math.max(1, Math.min(15, Number(params.questionCount) || 5));
  const ai = getGeminiClient();

  const allowedTypes: QuestionType[] =
    params.questionType === 'mixed'
      ? ['multiple_choice', 'multiple_select', 'true_false', 'ordering', 'short_answer']
      : [params.questionType];

  const prompt = [
    `Generate ${count} high-quality Kenyan Competency-Based Curriculum (CBC) quiz questions as editable teacher drafts.`,
    `Grade: ${params.grade}`,
    `Learning Area / Subject: ${params.learningArea}`,
    `Strand: ${params.strand || 'General'}`,
    `Sub-strand: ${params.subStrand || 'General'}`,
    `Learning Outcome: ${params.learningOutcome || 'Aligned to teacher-specified topic'}`,
    `Topic Focus: ${params.topic}`,
    `Difficulty: ${params.difficulty}`,
    `Language: ${params.language}`,
    `Allowed Question Types: ${allowedTypes.join(', ')}`,
    `Rules:`,
    `- Return strictly valid JSON matching the provided schema.`,
    `- For multiple_choice, provide 4 distinct options and 1 exact matching string in correctAnswers.`,
    `- For multiple_select, provide 4 options and 2-3 exact matching strings in correctAnswers.`,
    `- For true_false, provide options ["True", "False"] and 1 value in correctAnswers.`,
    `- For matching, provide 4 matchingPairs (left and right strings) and leave options empty.`,
    `- For ordering, provide 4 items in exact correct chronological/logical order in correctAnswers.`,
    `- For short_answer, provide 1-3 concise accepted answer keywords in correctAnswers.`,
    `- For image_based or diagram_based, provide 4 options, 1 correctAnswers value, and concise diagramLabels describing what the visual shows.`,
    `- Every question must include a clear pedagogical explanation for learners.`,
    `- Keep phrasing age-appropriate for ${params.grade} learners in Kenya.`,
  ].join('\n');

  let response;
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a Kenyan CBC curriculum assessment specialist assisting teachers on EduQuiz by EduSmart Systems. Produce accurate, pedagogically sound, culturally grounded draft questions for teacher review. Never fabricate official KICD reference codes.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswers: { type: Type.ARRAY, items: { type: Type.STRING } },
                matchingPairs: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      left: { type: Type.STRING },
                      right: { type: Type.STRING },
                    },
                  },
                },
                diagramLabels: { type: Type.ARRAY, items: { type: Type.STRING } },
                explanation: { type: Type.STRING },
                points: { type: Type.INTEGER },
                timerSec: { type: Type.INTEGER },
              },
              required: ['type', 'prompt', 'options', 'correctAnswers', 'explanation'],
            },
          },
        },
      });
      break;
    } catch (err) {
      if (attempt < maxAttempts && isRetryableGeminiError(err)) {
        await sleep(400 * 2 ** (attempt - 1));
        continue;
      }
      throw mapGeminiApiError(err);
    }
  }

  const rawText = (response?.text ?? '').trim();
  if (!rawText) {
    throw new AiGeneratorError('AI returned an empty response. Your monthly AI quota was not deducted.', 502);
  }

  let parsed: Array<Record<string, unknown>>;
  try {
    parsed = JSON.parse(rawText) as Array<Record<string, unknown>>;
  } catch {
    throw new AiGeneratorError('AI returned invalid structured data. Your monthly AI quota was not deducted.', 502);
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new AiGeneratorError('AI did not return any questions. Your monthly AI quota was not deducted.', 502);
  }

  const validTypeSet = new Set<QuestionType>([
    'multiple_choice',
    'multiple_select',
    'true_false',
    'matching',
    'ordering',
    'short_answer',
    'image_based',
    'diagram_based',
  ]);

  const normalized: QuizQuestion[] = parsed.slice(0, 15).map((item) => {
    const rawType = String(item.type || 'multiple_choice') as QuestionType;
    const type: QuestionType = validTypeSet.has(rawType) ? rawType : 'multiple_choice';
    const options = Array.isArray(item.options) ? item.options.map(String).filter(Boolean) : [];
    const correctAnswers = Array.isArray(item.correctAnswers) ? item.correctAnswers.map(String).filter(Boolean) : [];
    const matchingPairs = Array.isArray(item.matchingPairs)
      ? item.matchingPairs
          .map((p: unknown) => {
            const pair = p as { left?: string; right?: string };
            return { left: String(pair?.left || ''), right: String(pair?.right || '') };
          })
          .filter((p) => p.left && p.right)
      : undefined;

    return {
      id: `q_${crypto.randomBytes(5).toString('hex')}`,
      type,
      prompt: String(item.prompt || 'Untitled Question').slice(0, 500),
      options: type === 'true_false' ? ['True', 'False'] : options.slice(0, 6),
      correctAnswers: correctAnswers.length > 0 ? correctAnswers : options.slice(0, 1),
      ...(matchingPairs && matchingPairs.length > 0 ? { matchingPairs } : {}),
      ...(Array.isArray(item.diagramLabels) && item.diagramLabels.length > 0
        ? { diagramLabels: item.diagramLabels.map(String).slice(0, 6) }
        : {}),
      explanation: String(item.explanation || 'Review this concept with your teacher.').slice(0, 500),
      points: Math.max(50, Math.min(500, Number(item.points) || 100)),
      timerSec: Math.max(10, Math.min(120, Number(item.timerSec) || 25)),
    };
  });

  // Consume 1 quota credit ONLY after successful generation & parsing
  const monthKey = getCurrentMonthKey();
  const key = `${userId}_${monthKey}`;
  const updatedState: QuotaState = {
    usedCount: status.usedCount + 1,
    monthlyLimit: status.monthlyLimit,
  };
  serverQuotaLedger.set(key, updatedState);

  return {
    questions: normalized,
    quota: getQuotaStatus(userId),
  };
}
