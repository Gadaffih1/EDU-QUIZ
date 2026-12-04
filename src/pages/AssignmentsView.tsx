import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Plus, Send } from 'lucide-react';
import type {
  Assignment,
  AssignmentMode,
  AttemptRecord,
  ClassMembership,
  Quiz,
  TeacherClass,
  UserProfile,
} from '../types/eduquizz.ts';
import { SAMPLE_SHARED_QUIZZES } from '../data/sampleData.ts';
import {
  createAssignmentWithSealedKey,
  submitAndGradeAssignment,
  teacherReviewAttempt,
} from '../lib/firestoreService.ts';
import { soundEngine } from '../lib/soundEngine.ts';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  NoticeBanner,
  SegmentedControl,
} from '../components/ui/DesignSystem.tsx';
import { QuestionAnswerInput } from '../components/QuestionAnswerInput.tsx';

export function AssignmentsView({
  user,
  classes,
  memberships,
  quizzes,
  assignments,
  attempts,
  preselectedQuiz,
  onRefresh,
}: {
  user: UserProfile;
  classes: TeacherClass[];
  memberships: ClassMembership[];
  quizzes: Quiz[];
  assignments: Assignment[];
  attempts: AttemptRecord[];
  preselectedQuiz?: Quiz | null;
  onRefresh: () => Promise<void>;
}) {
  const isTeacherOrAdmin = user.role === 'teacher' || user.role === 'admin';
  const quizChoices = quizzes.length > 0 ? quizzes : SAMPLE_SHARED_QUIZZES;

  // Teacher Assignment Creator state
  const [selectedQuizId, setSelectedQuizId] = useState(preselectedQuiz?.id || quizChoices[0]?.id || '');
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [title, setTitle] = useState(preselectedQuiz ? `${preselectedQuiz.title} — Homework` : '');
  const [instructions, setInstructions] = useState('Read every question carefully before submitting your responses.');
  const [mode, setMode] = useState<AssignmentMode>('homework');
  const [openDate, setOpenDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10)
  );
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(20);
  const [maxAttempts, setMaxAttempts] = useState(2);
  const [randomizeQuestions, setRandomizeQuestions] = useState(true);
  const [randomizeAnswers, setRandomizeAnswers] = useState(true);
  const [allowReview, setAllowReview] = useState(true);

  // Student Assessment Runner state
  const [activeAssignment, setActiveAssignment] = useState<Assignment | null>(null);
  const [answersMap, setAnswersMap] = useState<Record<string, string[]>>({});
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [lastSubmittedAttempt, setLastSubmittedAttempt] = useState<AttemptRecord | null>(null);

  // Teacher Manual Review Modal
  const [reviewingAttempt, setReviewingAttempt] = useState<AttemptRecord | null>(null);
  const [reviewScore, setReviewScore] = useState(0);
  const [reviewFeedback, setReviewFeedback] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Countdown timer during active timed assignment
  useEffect(() => {
    if (!activeAssignment || secondsRemaining === null) return;
    if (secondsRemaining <= 0) {
      void handleSubmitAttempt();
      return;
    }
    const id = window.setInterval(() => {
      setSecondsRemaining((s) => (s !== null ? Math.max(0, s - 1) : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeAssignment, secondsRemaining]);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const quiz = quizChoices.find((q) => q.id === selectedQuizId);
    const cls = classes.find((c) => c.id === selectedClassId);
    if (!quiz) {
      setError('Choose a quiz to assign.');
      return;
    }
    if (!cls) {
      setError('Create a class first in the Classes section before assigning quizzes.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await createAssignmentWithSealedKey(user, cls, quiz, {
        title: title.trim() || `${quiz.title} (${mode})`,
        instructions,
        mode,
        openDate,
        dueDate,
        timeLimitMinutes,
        maxAttempts,
        randomizeQuestions,
        randomizeAnswers,
        allowReview,
      });
      setTitle('');
      setNotice(`Assigned "${created.title}" to ${cls.name} with server-sealed answer key.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create assignment.');
    } finally {
      setBusy(false);
    }
  };

  const startAssignmentAttempt = (asgn: Assignment) => {
    setError('');
    setNotice('');
    setLastSubmittedAttempt(null);
    const initial: Record<string, string[]> = {};
    for (const q of asgn.studentQuestions) {
      if (q.type === 'ordering' && q.orderingItemsShuffled) {
        initial[q.id] = [...q.orderingItemsShuffled];
      } else {
        initial[q.id] = [];
      }
    }
    setAnswersMap(initial);
    setActiveAssignment(asgn);
    setSecondsRemaining(asgn.timeLimitMinutes && asgn.timeLimitMinutes > 0 ? asgn.timeLimitMinutes * 60 : null);
  };

  const handleSubmitAttempt = async () => {
    if (!activeAssignment || busy) return;
    setBusy(true);
    setError('');
    try {
      const prior = attempts.filter((a) => a.assignmentId === activeAssignment.id);
      const prevPct = prior.length > 0 ? prior[prior.length - 1].percentage : undefined;
      const attempt = await submitAndGradeAssignment(user, activeAssignment, answersMap, prevPct);
      soundEngine.correct();
      setLastSubmittedAttempt(attempt);
      setActiveAssignment(null);
      setSecondsRemaining(null);
      setNotice(
        `Submitted! Score: ${attempt.percentage}% (${attempt.score}/${attempt.maxScore}) · +${attempt.xpAwarded} verified XP.`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit assignment.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTeacherReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingAttempt) return;
    setBusy(true);
    setError('');
    try {
      await teacherReviewAttempt(reviewingAttempt, reviewScore, reviewFeedback);
      setReviewingAttempt(null);
      setNotice('Updated learner grade and feedback.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setBusy(false);
    }
  };

  // Active Student Assessment Runner View
  if (activeAssignment) {
    const mins = secondsRemaining !== null ? Math.floor(secondsRemaining / 60) : null;
    const secs = secondsRemaining !== null ? secondsRemaining % 60 : null;

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
              {activeAssignment.grade} · {activeAssignment.learningArea} · {activeAssignment.mode}
            </p>
            <h1 className="text-xl font-bold font-display">{activeAssignment.title}</h1>
            {activeAssignment.instructions && (
              <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">{activeAssignment.instructions}</p>
            )}
          </div>
          {mins !== null && secs !== null && (
            <div className="inline-flex items-center gap-2 font-mono text-lg font-bold tabular-nums text-[#DB2777] shrink-0">
              <Clock className="w-5 h-5" />
              <span>{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}</span>
            </div>
          )}
        </Card>

        {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}

        <div className="space-y-5">
          {activeAssignment.studentQuestions.map((q, idx) => (
            <Card key={q.id} className="space-y-4">
              <p className="text-xs font-mono text-[#6D28D9] dark:text-[#C084FC]">
                Question {idx + 1} of {activeAssignment.studentQuestions.length} · {q.points} points
              </p>
              <h2 className="text-base sm:text-lg font-bold font-display">{q.prompt}</h2>
              <QuestionAnswerInput
                question={q}
                value={answersMap[q.id] || []}
                onChange={(next) => setAnswersMap((prev) => ({ ...prev, [q.id]: next }))}
              />
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button variant="outline" onClick={() => { setActiveAssignment(null); setSecondsRemaining(null); }}>
            Exit Without Submitting
          </Button>
          <Button size="lg" disabled={busy} onClick={handleSubmitAttempt}>
            <Send className="w-4 h-4" />
            {busy ? 'Grading on Server...' : 'Submit Assessment'}
          </Button>
        </div>
      </div>
    );
  }

  // Filter assignments relevant to student's enrolled classes (or open class assignments)
  const enrolledClassIds = new Set(memberships.map((m) => m.classId));
  const visibleAssignments = isTeacherOrAdmin
    ? assignments
    : assignments.filter(
        (a) =>
          (enrolledClassIds.size === 0 || enrolledClassIds.has(a.classId)) &&
          (!a.assignedStudentIds || a.assignedStudentIds.length === 0 || a.assignedStudentIds.includes(user.uid))
      );

  const pendingTeacherReviews = attempts.filter((a) => a.needsTeacherReview);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-display">Assignments, Homework & Assessments</h1>
        <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
          Answer keys are AES-256-GCM sealed on the server and never exposed to students before authorised release.
        </p>
      </div>

      {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {/* Post-submission Graded Feedback Card */}
      {lastSubmittedAttempt && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#059669]">Server-Verified Assessment Result</p>
              <h2 className="text-xl font-bold font-display">
                {lastSubmittedAttempt.percentage}% · {lastSubmittedAttempt.score} / {lastSubmittedAttempt.maxScore} pts
              </h2>
            </div>
            <p className="font-mono text-sm font-bold text-[#6D28D9] dark:text-[#C084FC]">
              +{lastSubmittedAttempt.xpAwarded} Verified XP
            </p>
          </div>
          <div className="divide-y divide-[#EFEAF8] dark:divide-[#241D3A]">
            {lastSubmittedAttempt.responses.map((r, i) => (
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
        </Card>
      )}

      {/* Teacher Assignment Scheduler */}
      {isTeacherOrAdmin && (
        <Card>
          <h2 className="text-base font-bold font-display mb-4">Assign Quiz to Class</h2>
          <form onSubmit={handleCreateAssignment} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Quiz</label>
                <select
                  value={selectedQuizId}
                  onChange={(e) => setSelectedQuizId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                >
                  {quizChoices.map((q) => (
                    <option key={q.id} value={q.id}>{q.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Target Class</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                >
                  {classes.length === 0 && <option value="">No classes yet — create one first</option>}
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.grade})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Assignment Mode</label>
                <SegmentedControl
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'homework', label: 'Homework' },
                    { value: 'assessment', label: 'Assessment' },
                    { value: 'revision', label: 'Revision' },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Assignment Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Week 6 CBC Revision Assessment"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Learner Instructions</label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Open Date</label>
                <input
                  type="date"
                  value={openDate}
                  onChange={(e) => setOpenDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Due Date</label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Time Limit (min)</label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Max Attempts</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs text-[#463D5E] dark:text-[#CFC7E6]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={randomizeQuestions} onChange={(e) => setRandomizeQuestions(e.target.checked)} className="w-4 h-4 accent-[#6D28D9]" />
                Randomize question order
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={randomizeAnswers} onChange={(e) => setRandomizeAnswers(e.target.checked)} className="w-4 h-4 accent-[#6D28D9]" />
                Randomize answer order
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowReview} onChange={(e) => setAllowReview(e.target.checked)} className="w-4 h-4 accent-[#6D28D9]" />
                Release correct answers & explanations after submission
              </label>
            </div>

            <Button type="submit" disabled={busy || classes.length === 0}>
              <Plus className="w-4 h-4" />
              {busy ? 'Sealing & Publishing...' : 'Create Sealed Assignment'}
            </Button>
          </form>
        </Card>
      )}

      {/* Teacher Manual Review Queue for Short Answers */}
      {isTeacherOrAdmin && pendingTeacherReviews.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-base font-bold font-display">
            Submissions Awaiting Teacher Review ({pendingTeacherReviews.length})
          </h2>
          <div className="divide-y divide-[#EFEAF8] dark:divide-[#241D3A]">
            {pendingTeacherReviews.map((att) => (
              <div key={att.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{att.studentName}</p>
                  <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                    {att.learningArea} · Auto-graded subtotal: {att.score}/{att.maxScore} ({att.percentage}%)
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setReviewingAttempt(att);
                    setReviewScore(att.score);
                    setReviewFeedback(att.teacherFeedback || '');
                  }}
                >
                  Review & Grade
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Assignment List */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold font-display">
          {isTeacherOrAdmin ? `Published Assignments (${visibleAssignments.length})` : `Your Assigned Quizzes (${visibleAssignments.length})`}
        </h2>

        {visibleAssignments.length === 0 ? (
          <EmptyState
            title="No assignments available"
            description={
              isTeacherOrAdmin
                ? 'Schedule your first homework, assessment, or revision task using the form above.'
                : 'Your teachers have not assigned any quizzes yet. Check back soon or join a class with an invite code.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleAssignments.map((asgn) => {
              const myAttempts = attempts.filter((a) => a.assignmentId === asgn.id);
              const remaining = Math.max(0, asgn.maxAttempts - myAttempts.length);
              const best = myAttempts.length > 0 ? Math.max(...myAttempts.map((a) => a.percentage)) : null;

              return (
                <Card key={asgn.id} className="flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
                      {asgn.grade} · {asgn.learningArea} · {asgn.mode} · {asgn.className}
                    </p>
                    <h3 className="mt-1 text-lg font-bold font-display">{asgn.title}</h3>
                    <p className="mt-1.5 text-xs text-[#6B6285] dark:text-[#988EB5]">
                      Due {asgn.dueDate} · {asgn.studentQuestions.length} questions ·{' '}
                      {asgn.timeLimitMinutes ? `${asgn.timeLimitMinutes} min limit` : 'Untimed'} · Max {asgn.maxAttempts} attempt{asgn.maxAttempts === 1 ? '' : 's'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#EFEAF8] dark:border-[#241D3A] flex items-center justify-between gap-3">
                    {isTeacherOrAdmin ? (
                      <span className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                        {attempts.filter((a) => a.assignmentId === asgn.id).length} submission(s) · {asgn.status}
                      </span>
                    ) : (
                      <>
                        <span className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                          {best !== null ? `Best: ${best}% · ` : ''}
                          {remaining} attempt{remaining === 1 ? '' : 's'} left
                        </span>
                        <Button
                          size="sm"
                          disabled={remaining <= 0 || asgn.status !== 'active'}
                          onClick={() => startAssignmentAttempt(asgn)}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {myAttempts.length > 0 ? 'Retry' : 'Start'}
                        </Button>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Teacher Manual Short-Answer Grading Modal */}
      <Modal
        open={Boolean(reviewingAttempt)}
        onClose={() => setReviewingAttempt(null)}
        title={`Review Submission — ${reviewingAttempt?.studentName || ''}`}
      >
        {reviewingAttempt && (
          <form onSubmit={handleSaveTeacherReview} className="space-y-4">
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {reviewingAttempt.responses.map((r, idx) => (
                <div key={r.questionId} className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#E9E4F2] dark:border-[#2A2340] text-sm">
                  <p className="font-semibold">Q{idx + 1}. {r.prompt}</p>
                  <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                    Learner response: <strong>{r.submittedAnswer.join(', ') || '(no answer)'}</strong>
                  </p>
                </div>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Final Verified Score (max {reviewingAttempt.maxScore})
              </label>
              <input
                type="number"
                min={0}
                max={reviewingAttempt.maxScore}
                value={reviewScore}
                onChange={(e) => setReviewScore(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Teacher Feedback</label>
              <textarea
                rows={3}
                value={reviewFeedback}
                onChange={(e) => setReviewFeedback(e.target.value)}
                placeholder="Write constructive CBC competency feedback..."
                className="w-full p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setReviewingAttempt(null)}>Cancel</Button>
              <Button type="submit" disabled={busy}>Save Reviewed Grade</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
