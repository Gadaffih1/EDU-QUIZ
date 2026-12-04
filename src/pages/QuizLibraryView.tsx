import React, { useMemo, useState } from 'react';
import { Copy, Edit3, Eye, Play, Plus, Search, Send, Trash2 } from 'lucide-react';
import type { GradeBand, Quiz, UserProfile } from '../types/eduquizz.ts';
import { KENYAN_LEARNING_AREAS, SAMPLE_SHARED_QUIZZES } from '../data/sampleData.ts';
import {
  deleteQuiz,
  duplicateQuizToPrivate,
  saveQuizWithVersion,
} from '../lib/firestoreService.ts';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  NoticeBanner,
  SegmentedControl,
} from '../components/ui/DesignSystem.tsx';

export function QuizLibraryView({
  user,
  privateQuizzes,
  sharedQuizzes,
  onEditQuiz,
  onCreateNew,
  onHostLive,
  onAssignQuiz,
  onRefresh,
}: {
  user: UserProfile;
  privateQuizzes: Quiz[];
  sharedQuizzes: Quiz[];
  onEditQuiz: (quiz: Quiz) => void;
  onCreateNew: () => void;
  onHostLive: (quiz: Quiz) => void;
  onAssignQuiz: (quiz: Quiz) => void;
  onRefresh: () => Promise<void>;
}) {
  const [libraryTab, setLibraryTab] = useState<'private' | 'shared'>('private');
  const [search, setSearch] = useState('');
  const [gradeBand, setGradeBand] = useState<'all' | GradeBand>('all');
  const [subject, setSubject] = useState('all');
  const [previewQuiz, setPreviewQuiz] = useState<Quiz | null>(null);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Combine persisted approved shared quizzes with clearly labeled sample previews
  const combinedShared = useMemo(() => {
    const existingIds = new Set(sharedQuizzes.map((q) => q.id));
    return [...sharedQuizzes, ...SAMPLE_SHARED_QUIZZES.filter((s) => !existingIds.has(s.id))];
  }, [sharedQuizzes]);

  const list = libraryTab === 'private' ? privateQuizzes : combinedShared;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return list.filter((q) => {
      if (gradeBand !== 'all' && q.gradeBand !== gradeBand) return false;
      if (subject !== 'all' && q.learningArea !== subject) return false;
      if (term) {
        const hay = `${q.title} ${q.learningArea} ${q.grade} ${q.strand || ''} ${q.subStrand || ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [list, search, gradeBand, subject]);

  const handleDuplicate = async (quiz: Quiz) => {
    setBusyId(quiz.id);
    setError('');
    setNotice('');
    try {
      const copied = await duplicateQuizToPrivate(user, quiz);
      setNotice(`Duplicated "${copied.title}" to your Private Library (0 AI credits used).`);
      setLibraryTab('private');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to duplicate quiz.');
    } finally {
      setBusyId('');
    }
  };

  const handleSubmitForReview = async (quiz: Quiz) => {
    setBusyId(quiz.id);
    setError('');
    setNotice('');
    try {
      await saveQuizWithVersion(user, {
        ...quiz,
        libraryScope: 'shared',
        moderationStatus: 'pending_review',
      });
      setNotice(`"${quiz.title}" submitted to the Content Reviewer moderation queue.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quiz for review.');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (quiz: Quiz) => {
    setBusyId(quiz.id);
    setError('');
    try {
      await deleteQuiz(quiz.id);
      setNotice(`Deleted "${quiz.title}".`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete quiz.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display">Quiz Library</h1>
          <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Manage your private teacher library and discover moderated shared CBC quizzes. Duplicating and reusing quizzes never consumes AI credits.
          </p>
        </div>
        <Button onClick={onCreateNew}>
          <Plus className="w-4 h-4" />
          New Quiz
        </Button>
      </div>

      {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {/* Filter Toolbar */}
      <Card padding="p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <SegmentedControl
            value={libraryTab}
            onChange={setLibraryTab}
            options={[
              { value: 'private', label: `Private Library (${privateQuizzes.length})` },
              { value: 'shared', label: `Shared EduQuizz Library (${combinedShared.length})` },
            ]}
          />

          <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7A7194] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, strand, or topic..."
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
              />
            </div>
            <select
              value={gradeBand}
              onChange={(e) => setGradeBand(e.target.value as 'all' | GradeBand)}
              aria-label="Filter by CBC grade band"
              className="min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
            >
              <option value="all">All Grades 1–12</option>
              <option value="Grades 1-3">Grades 1–3</option>
              <option value="Grades 4-6">Grades 4–6</option>
              <option value="Grades 7-9">Grades 7–9</option>
              <option value="Grades 10-12">Grades 10–12</option>
            </select>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              aria-label="Filter by learning area"
              className="min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
            >
              <option value="all">All Subjects</option>
              {KENYAN_LEARNING_AREAS.map((area) => (
                <option key={area} value={area}>{area}</option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Quiz Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          title={libraryTab === 'private' ? 'No quizzes in your private library' : 'No matching shared quizzes'}
          description={
            libraryTab === 'private'
              ? 'Create a manual CBC quiz, generate an editable AI draft, or duplicate any template from the Shared EduQuizz Library.'
              : 'Try broadening your grade band or subject filter.'
          }
          action={
            libraryTab === 'private' ? (
              <div className="flex flex-wrap gap-3 justify-center">
                <Button onClick={onCreateNew}>Create Quiz</Button>
                <Button variant="outline" onClick={() => setLibraryTab('shared')}>
                  Explore Shared Library
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((q, idx) => {
            const cardTints = ['lavender', 'sky', 'mint', 'peach', 'rose', 'butter'] as const;
            const tint = cardTints[idx % cardTints.length];
            return (
              <Card key={q.id} tint={tint} interactive className="flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold opacity-80">
                    {q.grade} · {q.learningArea} · {q.language}
                    {q.isSamplePreview ? ' · Sample Preview' : ''}
                  </p>
                  <h3 className="mt-1.5 text-lg font-bold font-display leading-snug">{q.title}</h3>
                  {q.description && (
                    <p className="mt-1.5 text-sm opacity-90 line-clamp-2">
                      {q.description}
                    </p>
                  )}
                  <p className="mt-3 text-xs font-medium opacity-80">
                    {q.questionCount} questions · {q.difficulty} · v{q.version} · {q.moderationStatus.replace('_', ' ')}
                  </p>
                  {q.strand && (
                    <p className="mt-1 text-xs opacity-75 truncate">
                      Strand: {q.strand}{q.subStrand ? ` / ${q.subStrand}` : ''}
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-black/10 dark:border-white/10 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => onHostLive(q)}>
                  <Play className="w-3.5 h-3.5" />
                  Host Live
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onAssignQuiz(q)}>
                  Assign
                </Button>
                <Button size="sm" variant="outline" onClick={() => setPreviewQuiz(q)}>
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === q.id}
                  onClick={() => handleDuplicate(q)}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Reuse
                </Button>
                {libraryTab === 'private' && q.ownerId === user.uid && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => onEditQuiz(q)}>
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </Button>
                    {q.moderationStatus !== 'pending_review' && q.moderationStatus !== 'approved' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === q.id}
                        onClick={() => handleSubmitForReview(q)}
                      >
                        <Send className="w-3.5 h-3.5" />
                        Share
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === q.id}
                      onClick={() => handleDelete(q)}
                      aria-label={`Delete ${q.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#DC2626]" />
                    </Button>
                  </>
                )}
              </div>
            </Card>
            );
          })}
        </div>
      )}

      {/* Preview Quiz Modal */}
      <Modal
        open={Boolean(previewQuiz)}
        onClose={() => setPreviewQuiz(null)}
        title={previewQuiz?.title || 'Quiz Preview'}
      >
        {previewQuiz && (
          <div className="space-y-4">
            <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
              {previewQuiz.grade} · {previewQuiz.learningArea} · {previewQuiz.difficulty} · {previewQuiz.language} · By {previewQuiz.ownerName}
            </p>
            <div className="space-y-3">
              {previewQuiz.questions.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#E9E4F2] dark:border-[#2A2340]"
                >
                  <p className="text-xs font-mono text-[#6D28D9] dark:text-[#C084FC]">
                    Q{idx + 1} · {item.type.replace('_', ' ')} · {item.points} pts · {item.timerSec}s
                  </p>
                  <p className="mt-1 text-sm font-semibold">{item.prompt}</p>
                  {item.options.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-[#52496B] dark:text-[#B4ABC9]">
                      {item.options.map((opt, oi) => (
                        <li key={oi}>
                          {String.fromCharCode(65 + oi)}. {opt}
                          {user.role !== 'student' && item.correctAnswers.includes(opt) ? ' (Correct)' : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                  {item.matchingPairs && item.matchingPairs.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-[#52496B] dark:text-[#B4ABC9]">
                      {item.matchingPairs.map((pair, pi) => (
                        <li key={pi}>{pair.left} → {user.role !== 'student' ? pair.right : '???'}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setPreviewQuiz(null)}>Close</Button>
              <Button onClick={() => { const q = previewQuiz; setPreviewQuiz(null); void handleDuplicate(q); }}>
                Duplicate to Private Library
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
