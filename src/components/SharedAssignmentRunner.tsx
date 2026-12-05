import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, KeyRound, Send } from 'lucide-react';
import type { AttemptRecord, SharedAssignmentPublic, UserProfile } from '../types/eduquizz.ts';
import {
  lookupSharedAssignmentByPin,
  submitSharedAssignmentByPin,
} from '../lib/firestoreService.ts';
import { soundEngine } from '../lib/soundEngine.ts';
import { Button, Card, EduQuizzMark, NoticeBanner } from './ui/DesignSystem.tsx';
import { QuestionAnswerInput } from './QuestionAnswerInput.tsx';

export function SharedAssignmentRunner({
  initialPin,
  user,
  onExit,
  onSubmitted,
}: {
  initialPin: string;
  user: UserProfile | null;
  onExit: () => void;
  onSubmitted?: () => Promise<void>;
}) {
  const [pinInput, setPinInput] = useState(initialPin.replace(/\D/g, '').slice(0, 6));
  const [activePin, setActivePin] = useState(initialPin.replace(/\D/g, '').slice(0, 6));
  const [assignment, setAssignment] = useState<SharedAssignmentPublic | null>(null);
  const [guestName, setGuestName] = useState(user?.displayName || '');
  const [started, setStarted] = useState(false);
  const [answersMap, setAnswersMap] = useState<Record<string, string[]>>({});
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [attempt, setAttempt] = useState<AttemptRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadByPin = async (pinToLoad: string) => {
    const clean = pinToLoad.replace(/\D/g, '').slice(0, 6);
    if (clean.length < 4) {
      setError('Enter a valid 6-digit joining PIN.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const found = await lookupSharedAssignmentByPin(clean);
      setAssignment(found);
      setActivePin(clean);
      setPinInput(clean);
      setAttempt(null);
      setStarted(false);
    } catch (err) {
      setAssignment(null);
      setError(err instanceof Error ? err.message : 'Unable to find shared assigned quiz for that PIN.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPin.replace(/\D/g, '').length >= 4) {
      void loadByPin(initialPin);
    }
  }, [initialPin]);

  const handleStartQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment) return;
    const learnerName = user ? user.displayName : guestName.trim();
    if (learnerName.length < 2) {
      setError('Please enter your full name (at least 2 characters) to begin.');
      return;
    }
    setError('');
    const initial: Record<string, string[]> = {};
    for (const q of assignment.studentQuestions) {
      initial[q.id] = q.type === 'ordering' && q.orderingItemsShuffled ? [...q.orderingItemsShuffled] : [];
    }
    setAnswersMap(initial);
    setStarted(true);
    setSecondsRemaining(
      assignment.timeLimitMinutes && assignment.timeLimitMinutes > 0
        ? assignment.timeLimitMinutes * 60
        : null
    );
  };

  const handleSubmit = async () => {
    if (!assignment || !activePin || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const graded = await submitSharedAssignmentByPin(
        activePin,
        answersMap,
        user ? user.displayName : guestName.trim()
      );
      soundEngine.correct();
      setAttempt(graded);
      setStarted(false);
      setSecondsRemaining(null);
      if (onSubmitted) {
        await onSubmitted().catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your responses.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!started || secondsRemaining === null) return;
    if (secondsRemaining <= 0) {
      void handleSubmit();
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsRemaining((s) => (s !== null ? Math.max(0, s - 1) : null));
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, secondsRemaining]);

  return (
    <div className="min-h-screen eduquiz-canvas-bg px-4 py-6 sm:px-6 lg:px-8 text-[#171226] dark:text-[#F5F3FA]">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <EduQuizzMark size={28} />
            <div>
              <p className="font-display font-bold text-base leading-tight">EduQuiz Shared Assignment</p>
              <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                Synced Link & 6-Digit Joining PIN Runner
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={onExit}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
        </div>

        {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}

        {/* PIN Lookup Form when no assignment is loaded yet */}
        {!assignment && !attempt && (
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
              <h1 className="text-xl font-bold font-display">Join Assigned Quiz with PIN</h1>
            </div>
            <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
              Enter the 6-digit joining PIN shared by your teacher (or open their shared quiz link directly).
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadByPin(pinInput);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit Assigned Quiz PIN"
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] font-mono text-base tracking-widest"
              />
              <Button type="submit" disabled={loading}>
                {loading ? 'Checking PIN...' : 'Load Assigned Quiz'}
              </Button>
            </form>
          </Card>
        )}

        {/* Pre-start Assignment Briefing */}
        {assignment && !started && !attempt && (
          <Card className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                  {assignment.grade} · {assignment.learningArea} · {assignment.mode} · {assignment.className}
                </p>
                <h1 className="mt-1 text-2xl font-bold font-display">{assignment.title}</h1>
                {assignment.teacherName && (
                  <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                    Assigned by {assignment.teacherName}
                    {assignment.dueDate ? ` · Due ${assignment.dueDate}` : ''}
                  </p>
                )}
              </div>
              <div className="px-3.5 py-2 rounded-2xl bg-[#F3EEFF] dark:bg-[#241D3A] border border-[#DDD4F2] dark:border-[#3A2F5C] text-right">
                <p className="text-[11px] font-medium text-[#5C5375] dark:text-[#A99FC4]">Synced Joining PIN</p>
                <p className="font-mono text-lg font-bold tracking-widest text-[#6D28D9] dark:text-[#C084FC]">
                  {assignment.sharePin || activePin}
                </p>
              </div>
            </div>

            {assignment.instructions && (
              <p className="text-sm text-[#463D5E] dark:text-[#CFC7E6] bg-[#FAF9FC] dark:bg-[#1B162C] p-3.5 rounded-xl border border-[#EFEAF8] dark:border-[#2A2340]">
                {assignment.instructions}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]">
                <p className="text-[#5C5375] dark:text-[#A99FC4]">Questions</p>
                <p className="mt-0.5 font-bold text-sm">{assignment.studentQuestions.length}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]">
                <p className="text-[#5C5375] dark:text-[#A99FC4]">Time Limit</p>
                <p className="mt-0.5 font-bold text-sm">
                  {assignment.timeLimitMinutes ? `${assignment.timeLimitMinutes} minutes` : 'Untimed'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]">
                <p className="text-[#5C5375] dark:text-[#A99FC4]">Grading</p>
                <p className="mt-0.5 font-bold text-sm">Server-Verified</p>
              </div>
            </div>

            <form onSubmit={handleStartQuiz} className="space-y-3 pt-2 border-t border-[#EFEAF8] dark:border-[#2A2340]">
              {user ? (
                <p className="text-xs text-[#059669] dark:text-[#34D399]">
                  Signed in as <strong>{user.displayName}</strong> — your score and verified XP will be recorded automatically.
                </p>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                    Enter Your Full Name (sent to your teacher with your submission)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Amina Wanjiku"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                  />
                </div>
              )}
              <Button type="submit" size="lg">
                <CheckCircle2 className="w-4 h-4" />
                Start Assigned Quiz
              </Button>
            </form>
          </Card>
        )}

        {/* Active Quiz Questions */}
        {assignment && started && (
          <div className="space-y-5">
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
                  PIN {assignment.sharePin || activePin} · {assignment.grade} · {assignment.learningArea}
                </p>
                <h1 className="text-xl font-bold font-display">{assignment.title}</h1>
              </div>
              {secondsRemaining !== null && (
                <div className="inline-flex items-center gap-2 font-mono text-lg font-bold tabular-nums text-[#DB2777] shrink-0">
                  <Clock className="w-5 h-5" />
                  <span>
                    {String(Math.floor(secondsRemaining / 60)).padStart(2, '0')}:
                    {String(secondsRemaining % 60).padStart(2, '0')}
                  </span>
                </div>
              )}
            </Card>

            {assignment.studentQuestions.map((q, idx) => (
              <Card key={q.id} className="space-y-4">
                <p className="text-xs font-mono text-[#6D28D9] dark:text-[#C084FC]">
                  Question {idx + 1} of {assignment.studentQuestions.length} · {q.points} points
                </p>
                <h2 className="text-base sm:text-lg font-bold font-display">{q.prompt}</h2>
                <QuestionAnswerInput
                  question={q}
                  value={answersMap[q.id] || []}
                  onChange={(next) => setAnswersMap((prev) => ({ ...prev, [q.id]: next }))}
                />
              </Card>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button variant="outline" onClick={() => { setStarted(false); setSecondsRemaining(null); }}>
                Exit Quiz
              </Button>
              <Button size="lg" disabled={submitting} onClick={() => void handleSubmit()}>
                <Send className="w-4 h-4" />
                {submitting ? 'Grading on Server...' : 'Submit Answers'}
              </Button>
            </div>
          </div>
        )}

        {/* Server-Graded Submission Summary */}
        {attempt && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#059669]">Server-Verified Result Submitted</p>
                <h2 className="text-2xl font-bold font-display">
                  {attempt.percentage}% · {attempt.score} / {attempt.maxScore} pts
                </h2>
                <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  Learner: {attempt.studentName} · {attempt.correctCount} of {attempt.totalQuestions} correct
                </p>
              </div>
              {attempt.xpAwarded > 0 && (
                <p className="font-mono text-sm font-bold text-[#6D28D9] dark:text-[#C084FC]">
                  +{attempt.xpAwarded} Verified XP
                </p>
              )}
            </div>

            <div className="divide-y divide-[#EFEAF8] dark:divide-[#241D3A]">
              {attempt.responses.map((r, i) => (
                <div key={r.questionId} className="py-3 text-sm space-y-1">
                  <p className="font-semibold">
                    {i + 1}. {r.prompt}
                  </p>
                  <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                    Your answer: {r.submittedAnswer.join(', ') || '(blank)'} ·{' '}
                    {r.needsTeacherReview
                      ? 'Pending teacher review'
                      : r.isCorrect
                        ? `Correct (+${r.pointsEarned} pts)`
                        : `Incorrect (${r.pointsEarned}/${r.maxPoints} pts)`}
                  </p>
                  {r.correctAnswers && (
                    <p className="text-xs text-[#059669]">
                      Correct answer: {r.correctAnswers.join(' · ')}
                    </p>
                  )}
                  {r.explanation && (
                    <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">{r.explanation}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2">
              <Button onClick={onExit}>Done</Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
