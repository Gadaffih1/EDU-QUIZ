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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.');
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
    throw new Error(
      `Monthly AI generation quota reached (${status.usedCount}/${status.monthlyLimit} drafts for ${status.monthKey}). Manual quiz creation and quiz reuse remain available without AI credits.`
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

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a Kenyan CBC curriculum assessment specialist assisting teachers on EduQuizz by EduSmart Systems. Produce accurate, pedagogically sound, culturally grounded draft questions for teacher review. Never fabricate official KICD reference codes.',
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

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('AI returned an empty response. Your monthly AI quota was not deducted.');
  }

  let parsed: Array<Record<string, unknown>>;
  try {
    parsed = JSON.parse(rawText) as Array<Record<string, unknown>>;
  } catch {
    throw new Error('AI returned invalid structured data. Your monthly AI quota was not deducted.');
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('AI did not return any questions. Your monthly AI quota was not deducted.');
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
