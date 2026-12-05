import React, { useMemo, useState } from 'react';
import { Plus, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import type {
  AiQuotaRecord,
  CurriculumNode,
  DifficultyLevel,
  GradeBand,
  QuestionType,
  Quiz,
  QuizLanguage,
  QuizQuestion,
  UserProfile,
} from '../types/eduquizz.ts';
import {
  EDUQUIZZ_IMAGES,
  KENYAN_CBC_GRADES,
  KENYAN_LEARNING_AREAS,
  SAMPLE_CURRICULUM_NODES,
} from '../data/sampleData.ts';
import {
  getAuthHeaders,
  recordAiQuotaConsumption,
  saveQuizWithVersion,
} from '../lib/firestoreService.ts';
import { Button, Card, NoticeBanner, SafeImage } from '../components/ui/DesignSystem.tsx';

const QUESTION_TYPES: Array<{ value: QuestionType; label: string }> = [
  { value: 'multiple_choice', label: 'Multiple Choice' },
  { value: 'multiple_select', label: 'Multiple Select' },
  { value: 'true_false', label: 'True or False' },
  { value: 'matching', label: 'Matching Pairs' },
  { value: 'ordering', label: 'Ordering & Sequencing' },
  { value: 'short_answer', label: 'Short Answer' },
  { value: 'image_based', label: 'Image-Based Question' },
  { value: 'diagram_based', label: 'Diagram-Based Question' },
];

function createBlankQuestion(type: QuestionType = 'multiple_choice'): QuizQuestion {
  const id = `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'true_false') {
    return {
      id,
      type,
      prompt: '',
      options: ['True', 'False'],
      correctAnswers: ['True'],
      explanation: '',
      points: 100,
      timerSec: 15,
    };
  }
  if (type === 'matching') {
    return {
      id,
      type,
      prompt: '',
      options: [],
      correctAnswers: [],
      matchingPairs: [
        { left: 'Term A', right: 'Match A' },
        { left: 'Term B', right: 'Match B' },
        { left: 'Term C', right: 'Match C' },
      ],
      explanation: '',
      points: 150,
      timerSec: 30,
    };
  }
  if (type === 'ordering') {
    return {
      id,
      type,
      prompt: '',
      options: [],
      correctAnswers: ['Step 1', 'Step 2', 'Step 3', 'Step 4'],
      explanation: '',
      points: 150,
      timerSec: 30,
    };
  }
  if (type === 'short_answer') {
    return {
      id,
      type,
      prompt: '',
      options: [],
      correctAnswers: [''],
      explanation: '',
      points: 100,
      timerSec: 25,
      requiresTeacherReview: false,
    };
  }
  return {
    id,
    type,
    prompt: '',
    options: ['Option A', 'Option B', 'Option C', 'Option D'],
    correctAnswers: ['Option A'],
    mediaUrl: type === 'image_based' || type === 'diagram_based' ? EDUQUIZZ_IMAGES.stemLab : undefined,
    diagramLabels: type === 'diagram_based' ? ['Label A', 'Label B', 'Label C'] : undefined,
    explanation: '',
    points: 100,
    timerSec: 20,
  };
}

export function QuizCreatorView({
  user,
  editingQuiz,
  curriculumNodes,
  aiQuota,
  onSaved,
  onQuotaUpdated,
}: {
  user: UserProfile;
  editingQuiz: Quiz | null;
  curriculumNodes: CurriculumNode[];
  aiQuota: AiQuotaRecord | null;
  onSaved: (quiz: Quiz) => Promise<void>;
  onQuotaUpdated: (quota: AiQuotaRecord) => void;
}) {
  const [title, setTitle] = useState(editingQuiz?.title || '');
  const [description, setDescription] = useState(editingQuiz?.description || '');
  const [grade, setGrade] = useState(editingQuiz?.grade || 'Grade 7');
  const [learningArea, setLearningArea] = useState(editingQuiz?.learningArea || 'Integrated Science');
  const [strand, setStrand] = useState(editingQuiz?.strand || '');
  const [subStrand, setSubStrand] = useState(editingQuiz?.subStrand || '');
  const [learningOutcome, setLearningOutcome] = useState(editingQuiz?.learningOutcome || '');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(editingQuiz?.difficulty || 'Proficient');
  const [language, setLanguage] = useState<QuizLanguage>(editingQuiz?.language || 'English');
  const [questions, setQuestions] = useState<QuizQuestion[]>(
    editingQuiz && editingQuiz.questions.length > 0 ? editingQuiz.questions : [createBlankQuestion('multiple_choice')]
  );
  const [aiGenerated, setAiGenerated] = useState(Boolean(editingQuiz?.aiGenerated));

  // AI Generator sub-panel
  const [aiTopic, setAiTopic] = useState('');
  const [aiCount, setAiCount] = useState(5);
  const [aiType, setAiType] = useState<QuestionType | 'mixed'>('mixed');
  const [aiLoading, setAiLoading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const allNodes = useMemo(
    () => (curriculumNodes.length > 0 ? curriculumNodes : SAMPLE_CURRICULUM_NODES),
    [curriculumNodes]
  );

  const gradeBand: GradeBand =
    KENYAN_CBC_GRADES.find((g) => g.grade === grade)?.band || 'Grades 7-9';

  const matchingCurriculum = useMemo(
    () => allNodes.filter((n) => n.grade === grade && n.learningArea === learningArea),
    [allNodes, grade, learningArea]
  );

  const applyCurriculumNode = (nodeId: string) => {
    const node = allNodes.find((n) => n.id === nodeId);
    if (!node) return;
    setGrade(node.grade);
    setLearningArea(node.learningArea);
    setStrand(node.strand);
    setSubStrand(node.subStrand);
    setLearningOutcome(node.learningOutcome);
  };

  const updateQuestion = (index: number, patch: Partial<QuizQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const changeQuestionType = (index: number, nextType: QuestionType) => {
    const fresh = createBlankQuestion(nextType);
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === index ? { ...fresh, id: q.id, prompt: q.prompt, explanation: q.explanation } : q
      )
    );
  };

  const handleImageUpload = (index: number, file: File | null) => {
    if (!file) return;
    if (file.size > 350 * 1024) {
      setError('Please choose an image under 350 KB so quizzes load quickly on mobile data.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateQuestion(index, { mediaUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateWithAi = async () => {
    if (!aiTopic.trim() && !subStrand.trim()) {
      setError('Enter a topic or CBC sub-strand before generating AI draft questions.');
      return;
    }
    setAiLoading(true);
    setError('');
    setNotice('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/generate-questions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          grade,
          learningArea,
          strand,
          subStrand,
          learningOutcome,
          topic: aiTopic.trim() || subStrand.trim(),
          questionCount: aiCount,
          questionType: aiType,
          difficulty,
          language,
          syncedUsedCount: aiQuota?.usedCount ?? 0,
          syncedMonthlyLimit: aiQuota?.monthlyLimit ?? 20,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'AI generation failed. No credits were deducted.');
      }
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions((prev) => {
          const isSingleEmpty = prev.length === 1 && !prev[0].prompt.trim();
          return isSingleEmpty ? data.questions : [...prev, ...data.questions];
        });
        setAiGenerated(true);
        if (!title.trim()) {
          setTitle(`${grade} ${learningArea}: ${aiTopic.trim() || subStrand.trim()}`);
        }
        if (aiQuota) {
          const updated = await recordAiQuotaConsumption(aiQuota);
          onQuotaUpdated(updated);
        }
        setNotice(
          `Generated ${data.questions.length} editable draft questions. Review every question and answer before publishing.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = async (mode: 'draft' | 'published' | 'submit_shared') => {
    if (!title.trim()) {
      setError('Enter a quiz title before saving.');
      return;
    }
    const validQuestions = questions.filter((q) => q.prompt.trim().length > 0);
    if (validQuestions.length === 0) {
      setError('Add at least one question with prompt text.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await saveQuizWithVersion(user, {
        id: editingQuiz?.id,
        version: editingQuiz?.version,
        title,
        description,
        grade,
        gradeBand,
        learningArea,
        strand,
        subStrand,
        learningOutcome,
        difficulty,
        language,
        libraryScope: mode === 'submit_shared' ? 'shared' : 'private',
        moderationStatus:
          mode === 'submit_shared' ? 'pending_review' : mode === 'published' ? 'published' : 'draft',
        aiGenerated,
        questions: validQuestions,
      });
      setNotice(
        mode === 'submit_shared'
          ? `Saved v${saved.version} and submitted to the Content Review queue.`
          : `Saved "${saved.title}" (Version ${saved.version}) to Cloud Firestore.`
      );
      await onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save quiz.');
    } finally {
      setSaving(false);
    }
  };

  const remainingCredits = aiQuota ? Math.max(0, aiQuota.monthlyLimit - aiQuota.usedCount) : 20;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display">
            {editingQuiz ? `Edit Quiz (v${editingQuiz.version})` : 'CBC Quiz Creation Studio'}
          </h1>
          <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Author across all 8 interactive question types. Editing creates a preserved version so historical attempts stay accurate.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={saving} onClick={() => handleSave('draft')}>
            <Save className="w-4 h-4" />
            Save Draft
          </Button>
          <Button variant="secondary" disabled={saving} onClick={() => handleSave('submit_shared')}>
            Submit to Shared Library
          </Button>
          <Button disabled={saving} onClick={() => handleSave('published')}>
            Publish Quiz
          </Button>
        </div>
      </div>

      {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Quiz Metadata & Kenyan CBC Hierarchy */}
        <Card className="lg:col-span-7 space-y-4">
          <h2 className="text-base font-bold font-display">1. Quiz Details & CBC Alignment</h2>
          <div>
            <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Quiz Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Grade 7 Integrated Science — Separating Mixtures"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview for teachers and learners..."
              className="w-full p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">CBC Grade</label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              >
                {KENYAN_CBC_GRADES.map((g) => (
                  <option key={g.grade} value={g.grade}>{g.grade} ({g.band})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Learning Area / Subject</label>
              <select
                value={learningArea}
                onChange={(e) => setLearningArea(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              >
                {KENYAN_LEARNING_AREAS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
          </div>

          {matchingCurriculum.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-[#6D28D9] dark:text-[#C084FC] mb-1">
                Quick-Fill from Stored CBC Curriculum Record
              </label>
              <select
                defaultValue=""
                onChange={(e) => applyCurriculumNode(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F3FF] dark:bg-[#1E1832] border border-[#DDD6FE] dark:border-[#3B2E63] text-sm"
              >
                <option value="">Select a strand / sub-strand...</option>
                {matchingCurriculum.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.strand} → {n.subStrand} ({n.verificationStatus === 'verified' ? 'Verified' : 'Sample Preview'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Strand</label>
              <input
                type="text"
                value={strand}
                onChange={(e) => setStrand(e.target.value)}
                placeholder="e.g. Mixtures, Elements & Compounds"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Sub-strand</label>
              <input
                type="text"
                value={subStrand}
                onChange={(e) => setSubStrand(e.target.value)}
                placeholder="e.g. Separation of Mixtures"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Learning Outcome</label>
            <input
              type="text"
              value={learningOutcome}
              onChange={(e) => setLearningOutcome(e.target.value)}
              placeholder="Specify the target CBC learning outcome..."
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              >
                {(['Foundational', 'Developing', 'Proficient', 'Advanced'] as DifficultyLevel[]).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as QuizLanguage)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              >
                <option value="English">English</option>
                <option value="Kiswahili">Kiswahili</option>
              </select>
            </div>
          </div>
        </Card>

        {/* Server-Side Gemini AI Question Draft Assistant */}
        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold font-display flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#DB2777]" />
                AI Question Draft Assistant
              </h2>
              <p className="mt-0.5 text-xs text-[#6B6285] dark:text-[#988EB5]">
                Quota remaining: <span className="font-mono font-semibold tabular-nums">{remainingCredits} / {aiQuota?.monthlyLimit ?? 20}</span> this month
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Topic Focus</label>
            <input
              type="text"
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              placeholder="e.g. Filtration, decanting and evaporation"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Question Count</label>
              <input
                type="number"
                min={1}
                max={15}
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Question Type</label>
              <select
                value={aiType}
                onChange={(e) => setAiType(e.target.value as QuestionType | 'mixed')}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              >
                <option value="mixed">Mixed CBC Types</option>
                {QUESTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            disabled={aiLoading || remainingCredits <= 0}
            onClick={handleGenerateWithAi}
            className="w-full"
          >
            <Sparkles className="w-4 h-4" />
            {aiLoading ? 'Generating Editable Drafts...' : 'Generate AI Question Drafts'}
          </Button>
          <p className="text-xs text-[#6B6285] dark:text-[#988EB5] leading-relaxed">
            AI drafts are loaded directly into the editor below for teacher review. Failed generations never deduct credits, and manual authoring is always unlimited.
          </p>
        </Card>
      </div>

      {/* Questions Editor List */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold font-display">2. Questions ({questions.length})</h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setQuestions((prev) => [...prev, createBlankQuestion('multiple_choice')])}
          >
            <Plus className="w-4 h-4" />
            Add Question
          </Button>
        </div>

        {questions.map((q, idx) => (
          <Card key={q.id} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFEAF8] dark:border-[#241D3A]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm font-bold text-[#6D28D9] dark:text-[#C084FC]">Q{idx + 1}</span>
                <select
                  value={q.type}
                  onChange={(e) => changeQuestionType(idx, e.target.value as QuestionType)}
                  aria-label={`Question ${idx + 1} type`}
                  className="min-h-[38px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-xs font-medium"
                >
                  {QUESTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  Points
                  <input
                    type="number"
                    min={10}
                    max={500}
                    step={10}
                    value={q.points}
                    onChange={(e) => updateQuestion(idx, { points: Number(e.target.value) })}
                    className="w-20 min-h-[36px] px-2 rounded-lg bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] font-mono tabular-nums"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  Timer (s)
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={q.timerSec}
                    onChange={(e) => updateQuestion(idx, { timerSec: Number(e.target.value) })}
                    className="w-16 min-h-[36px] px-2 rounded-lg bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] font-mono tabular-nums"
                  />
                </label>
              </div>
              {questions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove question ${idx + 1}`}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Question Prompt</label>
              <textarea
                rows={2}
                value={q.prompt}
                onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                placeholder="Write a clear, focused question for learners..."
                className="w-full p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              />
            </div>

            {/* Image or Diagram Media Controls */}
            {(q.type === 'image_based' || q.type === 'diagram_based') && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-5 aspect-[16/9] rounded-xl overflow-hidden border border-[#E9E4F2] dark:border-[#2A2340]">
                  <SafeImage src={q.mediaUrl} alt="Question visual" className="w-full h-full object-cover" />
                </div>
                <div className="sm:col-span-7 space-y-2.5">
                  <label className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#F3EFFB] dark:bg-[#241D3A] text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE] cursor-pointer">
                    <Upload className="w-4 h-4" />
                    Upload Visual (max 350 KB)
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(idx, e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={q.mediaUrl || ''}
                    onChange={(e) => updateQuestion(idx, { mediaUrl: e.target.value })}
                    placeholder="Or paste image URL"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-xs"
                  />
                  {q.type === 'diagram_based' && (
                    <input
                      type="text"
                      value={(q.diagramLabels || []).join(', ')}
                      onChange={(e) =>
                        updateQuestion(idx, {
                          diagramLabels: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Diagram labels (comma-separated, e.g. A: Nucleus, B: Cell Wall)"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-xs"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Answer Editor per Question Type */}
            {(q.type === 'multiple_choice' ||
              q.type === 'multiple_select' ||
              q.type === 'true_false' ||
              q.type === 'image_based' ||
              q.type === 'diagram_based') && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6]">
                  Answer Options (check {q.type === 'multiple_select' ? 'all correct answers' : 'the correct answer'})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, oi) => {
                    const isCorrect = q.correctAnswers.includes(opt);
                    return (
                      <div key={oi} className="flex items-center gap-2">
                        <input
                          type={q.type === 'multiple_select' ? 'checkbox' : 'radio'}
                          name={`correct_${q.id}`}
                          checked={isCorrect}
                          onChange={() => {
                            if (q.type === 'multiple_select') {
                              const next = isCorrect
                                ? q.correctAnswers.filter((a) => a !== opt)
                                : [...q.correctAnswers, opt];
                              updateQuestion(idx, { correctAnswers: next });
                            } else {
                              updateQuestion(idx, { correctAnswers: [opt] });
                            }
                          }}
                          className="w-4 h-4 accent-[#6D28D9] cursor-pointer"
                        />
                        <input
                          type="text"
                          disabled={q.type === 'true_false'}
                          value={opt}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextOpts = q.options.map((o, k) => (k === oi ? val : o));
                            const nextCorrect = q.correctAnswers.map((c) => (c === opt ? val : c));
                            updateQuestion(idx, { options: nextOpts, correctAnswers: nextCorrect });
                          }}
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {q.type === 'matching' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6]">Matching Pairs (Left Term → Right Match)</p>
                {(q.matchingPairs || []).map((pair, pi) => (
                  <div key={pi} className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={pair.left}
                      onChange={(e) => {
                        const next = (q.matchingPairs || []).map((p, k) =>
                          k === pi ? { ...p, left: e.target.value } : p
                        );
                        updateQuestion(idx, { matchingPairs: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                    <input
                      type="text"
                      value={pair.right}
                      onChange={(e) => {
                        const next = (q.matchingPairs || []).map((p, k) =>
                          k === pi ? { ...p, right: e.target.value } : p
                        );
                        updateQuestion(idx, { matchingPairs: next });
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>
                ))}
              </div>
            )}

            {q.type === 'ordering' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6]">
                  Correct Sequence (top = first, bottom = last — automatically shuffled for learners)
                </p>
                {q.correctAnswers.map((step, si) => (
                  <div key={si} className="flex items-center gap-2">
                    <span className="font-mono text-xs w-6 text-[#6B6285]">{si + 1}.</span>
                    <input
                      type="text"
                      value={step}
                      onChange={(e) => {
                        const next = q.correctAnswers.map((s, k) => (k === si ? e.target.value : s));
                        updateQuestion(idx, { correctAnswers: next });
                      }}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>
                ))}
              </div>
            )}

            {q.type === 'short_answer' && (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={q.correctAnswers.join(', ')}
                  onChange={(e) =>
                    updateQuestion(idx, {
                      correctAnswers: e.target.value.split(',').map((s) => s.trim()),
                    })
                  }
                  placeholder="Accepted answers (comma-separated, e.g. filtrate, clear liquid)"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
                <label className="inline-flex items-center gap-2 text-xs text-[#5C5375] dark:text-[#A99FC4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(q.requiresTeacherReview)}
                    onChange={(e) => updateQuestion(idx, { requiresTeacherReview: e.target.checked })}
                    className="w-4 h-4 accent-[#6D28D9]"
                  />
                  Flag for manual teacher judgement review during assignment grading
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                Explanation (shown to learners after submission or reveal)
              </label>
              <input
                type="text"
                value={q.explanation}
                onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                placeholder="Explain why the correct answer works..."
                className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
