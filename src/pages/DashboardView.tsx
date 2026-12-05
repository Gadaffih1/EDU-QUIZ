import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  ClipboardCheck,
  Flame,
  MessageSquareQuote,
  Play,
  Plus,
  Shield,
  Users,
} from 'lucide-react';
import type {
  AiQuotaRecord,
  AppView,
  Assignment,
  AttemptRecord,
  BadgeRecord,
  LiveSessionSummary,
  MediaUploadItem,
  PromoMediaItem,
  Quiz,
  TeacherClass,
  UserProfile,
} from '../types/eduquizz.ts';
import { Button, Card, ProgressBar, StatMetric } from '../components/ui/DesignSystem.tsx';
import { EduSmartPromoSection } from '../components/EduSmartPromoSection.tsx';

export function DashboardView({
  user,
  classes,
  privateQuizzes,
  assignments,
  attempts,
  badges,
  liveRecords,
  aiQuota,
  promoMedia,
  uploadedMedia = [],
  onNavigate,
  onStartNewQuiz,
  onHostQuiz,
}: {
  user: UserProfile;
  classes: TeacherClass[];
  privateQuizzes: Quiz[];
  assignments: Assignment[];
  attempts: AttemptRecord[];
  badges: BadgeRecord[];
  liveRecords: LiveSessionSummary[];
  aiQuota: AiQuotaRecord | null;
  promoMedia: PromoMediaItem[];
  uploadedMedia?: MediaUploadItem[];
  onNavigate: (view: AppView) => void;
  onStartNewQuiz: () => void;
  onHostQuiz: (quiz: Quiz) => void;
}) {
  const isTeacherOrAdmin = user.role === 'teacher' || user.role === 'admin' || user.role === 'reviewer';
  const avgScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length)
      : 0;

  // Subject mastery breakdown for students
  const subjectTotals = new Map<string, { sum: number; count: number }>();
  for (const att of attempts) {
    const area = att.learningArea || 'General';
    const curr = subjectTotals.get(area) || { sum: 0, count: 0 };
    curr.sum += att.percentage;
    curr.count += 1;
    subjectTotals.set(area, curr);
  }
  const subjectMastery = [...subjectTotals.entries()].map(([area, data]) => ({
    area,
    avg: Math.round(data.sum / data.count),
    count: data.count,
  }));

  const nextLevelXp = user.level * 500;
  const currentLevelProgress = user.xp % 500;

  return (
    <div className="space-y-8">
      {/* Greeting & Primary CTA */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
            {user.role === 'admin'
              ? 'Platform Administrator Workspace'
              : user.role === 'reviewer'
                ? 'Content Reviewer Workspace'
                : user.role === 'teacher'
                  ? 'Educator Workspace'
                  : 'Learner Workspace'}{' '}
            · {user.school || 'EduQuiz Kenya'} · {user.gradeFocus || 'CBC Grades 1–12'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold font-display tracking-tight">
            Welcome back, {user.displayName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isTeacherOrAdmin ? (
            <>
              <Button variant="outline" onClick={() => onNavigate('anonymous_qa')}>
                <MessageSquareQuote className="w-4 h-4" />
                Anonymous Q&amp;A
              </Button>
              <Button variant="outline" onClick={() => onNavigate('arena')}>
                <Play className="w-4 h-4" />
                Live Arena
              </Button>
              <Button onClick={onStartNewQuiz}>
                <Plus className="w-4 h-4" />
                Create Quiz
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onNavigate('anonymous_qa')}>
                <MessageSquareQuote className="w-4 h-4" />
                Anonymous Q&amp;A
              </Button>
              <Button variant="outline" onClick={() => onNavigate('assignments')}>
                <ClipboardCheck className="w-4 h-4" />
                My Assignments
              </Button>
              <Button onClick={() => onNavigate('arena')}>
                <Play className="w-4 h-4" />
                Join Live Quiz
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Role-Specific Key Metrics */}
      {isTeacherOrAdmin ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatMetric
            label="Active Learners Managed"
            value={`${user.activeStudentCount} / 200`}
            subtext={`${classes.length} active CBC class${classes.length === 1 ? '' : 'es'}`}
            accent="violet"
          />
          <StatMetric
            label="Quizzes Authored"
            value={privateQuizzes.length}
            subtext="Private & shared submissions"
            accent="pink"
          />
          <StatMetric
            label="Monthly AI Draft Quota"
            value={aiQuota ? `${Math.max(0, aiQuota.monthlyLimit - aiQuota.usedCount)} / ${aiQuota.monthlyLimit}` : '20 / 20'}
            subtext="Manual authoring uses 0 credits"
            accent="emerald"
          />
          <StatMetric
            label="Average Assessment Score"
            value={attempts.length > 0 ? `${avgScore}%` : '—'}
            subtext={`${attempts.length} graded submissions · ${liveRecords.length} live sessions`}
            accent="amber"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatMetric
            label="Learner Level"
            value={`Level ${user.level}`}
            subtext={`${user.xp.toLocaleString()} total verified XP`}
            accent="violet"
          />
          <StatMetric
            label="Learning Streak"
            value={`${user.streakDays} day${user.streakDays === 1 ? '' : 's'}`}
            subtext="Consistent study boosts mastery"
            accent="pink"
          />
          <StatMetric
            label="Average Accuracy"
            value={attempts.length > 0 ? `${avgScore}%` : '—'}
            subtext={`${attempts.length} completed assessment${attempts.length === 1 ? '' : 's'}`}
            accent="emerald"
          />
          <StatMetric
            label="Badges Earned"
            value={badges.length}
            subtext="Mastery, streak & improvement rewards"
            accent="amber"
          />
        </div>
      )}

      {/* Main Role Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {isTeacherOrAdmin ? (
          <>
            {/* Recent Teacher Quizzes */}
            <Card className="lg:col-span-7">
              <div className="flex items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-lg font-bold font-display">Your Recent Quizzes</h2>
                  <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                    Launch directly into a 200-learner live arena or assign as homework
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('library')}>
                  View Library
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>

              {privateQuizzes.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                    You haven&apos;t saved any private quizzes yet. Create one manually or draft with CBC AI.
                  </p>
                  <div className="mt-4 flex justify-center gap-3">
                    <Button size="sm" onClick={onStartNewQuiz}>Create First Quiz</Button>
                    <Button size="sm" variant="outline" onClick={() => onNavigate('library')}>
                      Browse Shared Library
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[#EFEAF8] dark:divide-[#241D3A]">
                  {privateQuizzes.slice(0, 5).map((q) => (
                    <div key={q.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-[#171226] dark:text-white truncate">{q.title}</h3>
                        <p className="mt-0.5 text-xs text-[#6B6285] dark:text-[#988EB5]">
                          {q.grade} · {q.learningArea} · {q.questionCount} questions · v{q.version} · {q.moderationStatus.replace('_', ' ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button size="sm" variant="secondary" onClick={() => onHostQuiz(q)}>
                          <Play className="w-3.5 h-3.5" />
                          Host Live
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Quick Workflow Shortcuts & Capacity */}
            <Card className="lg:col-span-5 space-y-5">
              <div>
                <h2 className="text-lg font-bold font-display">Workspace Limits & Controls</h2>
                <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                  Live account capacity enforced across server & database
                </p>
              </div>

              <ProgressBar
                label="Active Learners Capacity"
                value={user.activeStudentCount}
                max={200}
                valueText={`${user.activeStudentCount} / 200`}
              />

              <ProgressBar
                label="Monthly AI Drafts Used"
                value={aiQuota?.usedCount ?? 0}
                max={aiQuota?.monthlyLimit ?? 20}
                valueText={`${aiQuota?.usedCount ?? 0} / ${aiQuota?.monthlyLimit ?? 20}`}
              />

              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Button variant="outline" size="sm" onClick={() => onNavigate('classes')} className="justify-start">
                  <Users className="w-4 h-4 text-[#6D28D9]" />
                  Manage Classes
                </Button>
                <Button variant="outline" size="sm" onClick={() => onNavigate('assignments')} className="justify-start">
                  <ClipboardCheck className="w-4 h-4 text-[#DB2777]" />
                  Assignments
                </Button>
                <Button variant="outline" size="sm" onClick={() => onNavigate('reports')} className="justify-start">
                  <BookOpen className="w-4 h-4 text-[#059669]" />
                  Class Reports
                </Button>
                {(user.role === 'admin' || user.role === 'reviewer') && (
                  <Button variant="outline" size="sm" onClick={() => onNavigate('admin')} className="justify-start">
                    <Shield className="w-4 h-4 text-[#D97706]" />
                    Admin & Review
                  </Button>
                )}
              </div>
            </Card>
          </>
        ) : (
          <>
            {/* Student Progress & Subject Mastery */}
            <Card className="lg:col-span-7 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold font-display">Your Learning Progress</h2>
                  <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                    {500 - currentLevelProgress} XP needed to reach Level {user.level + 1}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#DB2777] dark:text-[#F472B6] font-mono tabular-nums">
                  <Flame className="w-4 h-4" />
                  <span>{user.streakDays}d streak</span>
                </div>
              </div>

              <ProgressBar
                label={`Level ${user.level} Progress`}
                value={currentLevelProgress}
                max={500}
                valueText={`${user.xp} / ${nextLevelXp} XP`}
              />

              <div className="pt-2 space-y-3">
                <h3 className="text-sm font-semibold">Subject Mastery Indicators</h3>
                {subjectMastery.length === 0 ? (
                  <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                    Complete your first assigned quiz or revision task to unlock subject strength and gap insights.
                  </p>
                ) : (
                  subjectMastery.map((item) => (
                    <ProgressBar
                      key={item.area}
                      label={`${item.area} (${item.count} attempt${item.count === 1 ? '' : 's'})`}
                      value={item.avg}
                      max={100}
                      valueText={`${item.avg}%`}
                    />
                  ))
                )}
              </div>
            </Card>

            {/* Student Badges & Open Assignments */}
            <Card className="lg:col-span-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold font-display">Open Assignments</h2>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('assignments')}>
                  See All
                </Button>
              </div>
              {assignments.filter((a) => a.status === 'active').length === 0 ? (
                <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                  No active assignments right now. Join a class with your teacher&apos;s invite code or enter a Live Arena PIN!
                </p>
              ) : (
                <div className="divide-y divide-[#EFEAF8] dark:divide-[#241D3A]">
                  {assignments
                    .filter((a) => a.status === 'active')
                    .slice(0, 4)
                    .map((a) => (
                      <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{a.title}</p>
                          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                            {a.learningArea} · {a.mode} · Due {a.dueDate}
                          </p>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => onNavigate('assignments')}>
                          Start
                        </Button>
                      </div>
                    ))}
                </div>
              )}

              <div className="pt-4 border-t border-[#EFEAF8] dark:border-[#241D3A]">
                <h3 className="text-sm font-semibold mb-2.5 flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#6D28D9]" />
                  Recent Badges
                </h3>
                {badges.length === 0 ? (
                  <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                    Complete quizzes with high accuracy or improve your score to earn achievement badges.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {badges.slice(0, 3).map((b) => (
                      <div key={b.id} className="text-xs">
                        <span className="font-semibold text-[#171226] dark:text-white">{b.title}</span>
                        <span className="text-[#6B6285] dark:text-[#988EB5]"> · {b.description}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </>
        )}
      </div>

      {/* Compact EduSmart Systems Promotional Section */}
      <div className="pt-4">
        <EduSmartPromoSection promoItems={promoMedia} uploadedMedia={uploadedMedia} compact />
      </div>
    </div>
  );
}
