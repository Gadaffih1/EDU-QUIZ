import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Download,
  Flame,
  Printer,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type {
  Assignment,
  AttemptRecord,
  BadgeRecord,
  ClassMembership,
  LiveSessionSummary,
  TeacherClass,
  UserProfile,
} from '../types/eduquizz.ts';
import {
  Button,
  Card,
  EmptyState,
  ProgressBar,
  SegmentedControl,
  StatMetric,
} from '../components/ui/DesignSystem.tsx';

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function ReportsView({
  user,
  classes,
  memberships,
  assignments,
  attempts,
  badges,
  liveRecords,
}: {
  user: UserProfile;
  classes: TeacherClass[];
  memberships: ClassMembership[];
  assignments: Assignment[];
  attempts: AttemptRecord[];
  badges: BadgeRecord[];
  liveRecords: LiveSessionSummary[];
}) {
  const isStudent = user.role === 'student';
  const [section, setSection] = useState<'analytics' | 'leaderboards'>('analytics');
  const [reportScope, setReportScope] = useState<'overview' | 'subjects' | 'questions' | 'learners'>('overview');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [leaderboardScope, setLeaderboardScope] = useState<'individual' | 'class' | 'grade' | 'subject'>('individual');
  const [timeframe, setTimeframe] = useState<'weekly' | 'monthly'>('weekly');

  const filteredAttempts = useMemo(() => {
    if (selectedClassFilter === 'all') return attempts;
    return attempts.filter((a) => a.classId === selectedClassFilter);
  }, [attempts, selectedClassFilter]);

  const sortedByTime = useMemo(
    () => [...filteredAttempts].sort((a, b) => toTimestampMs(a.createdAt) - toTimestampMs(b.createdAt)),
    [filteredAttempts]
  );

  // Core KPI metrics
  const averageScore = useMemo(() => {
    if (filteredAttempts.length === 0) return 0;
    return Math.round(
      filteredAttempts.reduce((acc, item) => acc + item.percentage, 0) / filteredAttempts.length
    );
  }, [filteredAttempts]);

  const completionRate = useMemo(() => {
    const scopedAssignments =
      selectedClassFilter === 'all'
        ? assignments
        : assignments.filter((a) => a.classId === selectedClassFilter);
    if (scopedAssignments.length === 0) return 0;

    if (isStudent) {
      const completedIds = new Set(filteredAttempts.map((a) => a.assignmentId));
      return Math.min(100, Math.round((completedIds.size / scopedAssignments.length) * 100));
    }

    const activeLearners =
      selectedClassFilter === 'all'
        ? memberships.filter((m) => m.status === 'active').length
        : memberships.filter((m) => m.classId === selectedClassFilter && m.status === 'active').length;

    const expectedTotal = Math.max(1, scopedAssignments.length * Math.max(1, activeLearners));
    const uniquePairs = new Set(filteredAttempts.map((a) => `${a.assignmentId}_${a.studentId}`));
    return Math.min(100, Math.round((uniquePairs.size / expectedTotal) * 100));
  }, [assignments, filteredAttempts, isStudent, memberships, selectedClassFilter]);

  const improvementTrend = useMemo(() => {
    if (sortedByTime.length < 2) return 0;
    const mid = Math.max(1, Math.floor(sortedByTime.length / 2));
    const early = sortedByTime.slice(0, mid);
    const recent = sortedByTime.slice(mid);
    const earlyAvg = early.reduce((s, a) => s + a.percentage, 0) / early.length;
    const recentAvg = recent.reduce((s, a) => s + a.percentage, 0) / recent.length;
    return Math.round(recentAvg - earlyAvg);
  }, [sortedByTime]);

  // Subject performance breakdown
  const subjectStats = useMemo(() => {
    const map = new Map<string, { totalPct: number; count: number; totalXp: number }>();
    for (const att of filteredAttempts) {
      const subject = att.learningArea || 'General CBC';
      const cur = map.get(subject) || { totalPct: 0, count: 0, totalXp: 0 };
      cur.totalPct += att.percentage;
      cur.count += 1;
      cur.totalXp += att.xpAwarded;
      map.set(subject, cur);
    }
    return Array.from(map.entries())
      .map(([subject, data]) => ({
        subject,
        average: Math.round(data.totalPct / data.count),
        attempts: data.count,
        xp: data.totalXp,
      }))
      .sort((a, b) => b.average - a.average);
  }, [filteredAttempts]);

  const learningGaps = useMemo(
    () => subjectStats.filter((s) => s.average < 65),
    [subjectStats]
  );

  // Question-level analysis
  const questionAnalysis = useMemo(() => {
    const map = new Map<
      string,
      { prompt: string; type: string; correct: number; total: number; needsReview: number }
    >();
    for (const att of filteredAttempts) {
      for (const r of att.responses || []) {
        const key = `${r.questionId}_${r.prompt.slice(0, 40)}`;
        const cur = map.get(key) || {
          prompt: r.prompt,
          type: r.type,
          correct: 0,
          total: 0,
          needsReview: 0,
        };
        cur.total += 1;
        if (r.isCorrect) cur.correct += 1;
        if (r.needsTeacherReview) cur.needsReview += 1;
        map.set(key, cur);
      }
    }
    return Array.from(map.values())
      .map((q) => ({
        ...q,
        accuracy: q.total > 0 ? Math.round((q.correct / q.total) * 100) : 0,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [filteredAttempts]);

  // Per-learner report summary
  const learnerSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        studentId: string;
        studentName: string;
        classId: string;
        grade: string;
        learningArea: string;
        attempts: number;
        totalPct: number;
        totalXp: number;
        firstPct: number;
        lastPct: number;
      }
    >();
    for (const att of sortedByTime) {
      const existing = map.get(att.studentId);
      if (!existing) {
        map.set(att.studentId, {
          studentId: att.studentId,
          studentName: att.studentName,
          classId: att.classId,
          grade: att.grade || 'Grade 7',
          learningArea: att.learningArea || 'General',
          attempts: 1,
          totalPct: att.percentage,
          totalXp: att.xpAwarded,
          firstPct: att.percentage,
          lastPct: att.percentage,
        });
      } else {
        existing.attempts += 1;
        existing.totalPct += att.percentage;
        existing.totalXp += att.xpAwarded;
        existing.lastPct = att.percentage;
      }
    }
    return Array.from(map.values())
      .map((l) => ({
        ...l,
        average: Math.round(l.totalPct / l.attempts),
        growth: l.attempts > 1 ? l.lastPct - l.firstPct : 0,
        balancedScore: Math.round(
          (l.totalPct / l.attempts) * 0.6 +
            Math.min(100, l.attempts * 15) * 0.2 +
            Math.max(0, l.lastPct - l.firstPct) * 0.2 +
            l.totalXp * 0.1
        ),
      }))
      .sort((a, b) => b.balancedScore - a.balancedScore);
  }, [sortedByTime]);

  // Timeframe-filtered attempts for Weekly / Monthly leaderboards
  const timeframeAttempts = useMemo(() => {
    const now = Date.now();
    const cutoffMs = timeframe === 'weekly' ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    const withinWindow = attempts.filter((a) => {
      const ts = toTimestampMs(a.createdAt);
      return ts === 0 || now - ts <= cutoffMs;
    });
    return withinWindow.length > 0 ? withinWindow : attempts;
  }, [attempts, timeframe]);

  // Honor teacher privacy settings on leaderboards
  const classVisibilityMap = useMemo(() => {
    const map = new Map<string, TeacherClass>();
    for (const c of classes) {
      map.set(c.id, c);
    }
    return map;
  }, [classes]);

  const competitionsRestricted = useMemo(() => {
    if (selectedClassFilter === 'all') return false;
    const cls = classVisibilityMap.get(selectedClassFilter);
    return Boolean(cls && (!cls.competitionsEnabled || !cls.showRankings));
  }, [classVisibilityMap, selectedClassFilter]);

  const leaderboardRows = useMemo(() => {
    const visibleAttempts = timeframeAttempts.filter((att) => {
      const cls = classVisibilityMap.get(att.classId);
      if (cls && (!cls.competitionsEnabled || !cls.showRankings)) return false;
      return true;
    });

    if (leaderboardScope === 'individual') {
      const map = new Map<string, { label: string; meta: string; xp: number; accuracySum: number; count: number }>();
      for (const att of visibleAttempts) {
        const key = att.studentId;
        const safeName =
          att.studentId === user.uid
            ? user.publicAlias || user.displayName
            : `${att.studentName.split(' ')[0]} ${att.studentId.slice(-3).toUpperCase()}`;
        const cur = map.get(key) || {
          label: safeName,
          meta: `${att.grade || 'CBC'} · ${att.learningArea || 'Learning'}`,
          xp: 0,
          accuracySum: 0,
          count: 0,
        };
        cur.xp += att.xpAwarded;
        cur.accuracySum += att.percentage;
        cur.count += 1;
        map.set(key, cur);
      }
      return Array.from(map.values())
        .map((r) => ({
          label: r.label,
          meta: r.meta,
          average: Math.round(r.accuracySum / r.count),
          xp: r.xp,
          count: r.count,
          composite: Math.round((r.accuracySum / r.count) * 4 + r.xp + r.count * 25),
        }))
        .sort((a, b) => b.composite - a.composite);
    }

    if (leaderboardScope === 'class') {
      const map = new Map<string, { label: string; meta: string; xp: number; accuracySum: number; count: number }>();
      for (const att of visibleAttempts) {
        const cls = classVisibilityMap.get(att.classId);
        const key = att.classId || 'general';
        const cur = map.get(key) || {
          label: cls?.name || `Class ${key.slice(-4).toUpperCase()}`,
          meta: `${cls?.grade || att.grade || 'CBC'} · ${cls?.learningArea || att.learningArea || 'Multi-subject'}`,
          xp: 0,
          accuracySum: 0,
          count: 0,
        };
        cur.xp += att.xpAwarded;
        cur.accuracySum += att.percentage;
        cur.count += 1;
        map.set(key, cur);
      }
      return Array.from(map.values())
        .map((r) => ({
          label: r.label,
          meta: r.meta,
          average: Math.round(r.accuracySum / r.count),
          xp: r.xp,
          count: r.count,
          composite: Math.round((r.accuracySum / r.count) * 4 + r.xp),
        }))
        .sort((a, b) => b.composite - a.composite);
    }

    if (leaderboardScope === 'grade') {
      const map = new Map<string, { label: string; meta: string; xp: number; accuracySum: number; count: number }>();
      for (const att of visibleAttempts) {
        const key = att.grade || 'Grade 7';
        const cur = map.get(key) || {
          label: key,
          meta: 'CBC Grade Cohort',
          xp: 0,
          accuracySum: 0,
          count: 0,
        };
        cur.xp += att.xpAwarded;
        cur.accuracySum += att.percentage;
        cur.count += 1;
        map.set(key, cur);
      }
      return Array.from(map.values())
        .map((r) => ({
          label: r.label,
          meta: r.meta,
          average: Math.round(r.accuracySum / r.count),
          xp: r.xp,
          count: r.count,
          composite: Math.round((r.accuracySum / r.count) * 4 + r.xp),
        }))
        .sort((a, b) => b.composite - a.composite);
    }

    // subject scope
    const map = new Map<string, { label: string; meta: string; xp: number; accuracySum: number; count: number }>();
    for (const att of visibleAttempts) {
      const key = att.learningArea || 'Integrated Science';
      const cur = map.get(key) || {
        label: key,
        meta: 'CBC Learning Area',
        xp: 0,
        accuracySum: 0,
        count: 0,
      };
      cur.xp += att.xpAwarded;
      cur.accuracySum += att.percentage;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((r) => ({
        label: r.label,
        meta: r.meta,
        average: Math.round(r.accuracySum / r.count),
        xp: r.xp,
        count: r.count,
        composite: Math.round((r.accuracySum / r.count) * 4 + r.xp),
      }))
      .sort((a, b) => b.composite - a.composite);
  }, [classVisibilityMap, leaderboardScope, timeframeAttempts, user.displayName, user.publicAlias, user.uid]);

  const handleExportCsv = () => {
    const headers = [
      'Learner',
      'Grade',
      'Learning Area',
      'Mode',
      'Score',
      'Max Score',
      'Percentage',
      'XP Awarded',
      'Needs Review',
    ];
    const rows = filteredAttempts.map((a) => [
      `"${a.studentName.replace(/"/g, '""')}"`,
      `"${(a.grade || '').replace(/"/g, '""')}"`,
      `"${(a.learningArea || '').replace(/"/g, '""')}"`,
      a.mode || 'homework',
      a.score,
      a.maxScore,
      `${a.percentage}%`,
      a.xpAwarded,
      a.needsTeacherReview ? 'Yes' : 'No',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `eduquizz-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-[#171226] dark:text-white">
            Reports & Gamified Leaderboards
          </h1>
          <p className="mt-1 text-sm text-[#5C5375] dark:text-[#A99FC4]">
            CBC mastery analytics, question insights, learning gaps, and balanced engagement rankings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={filteredAttempts.length === 0}>
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4" />
            Print Report
          </Button>
        </div>
      </div>

      {/* Primary Section Switch & Class Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <SegmentedControl
          value={section}
          onChange={setSection}
          options={[
            { value: 'analytics', label: 'Assessment Reports' },
            { value: 'leaderboards', label: 'Gamification & Leaderboards' },
          ]}
        />

        {!isStudent && classes.length > 0 && (
          <select
            aria-label="Filter by class"
            value={selectedClassFilter}
            onChange={(e) => setSelectedClassFilter(e.target.value)}
            className="min-h-[42px] rounded-xl px-3.5 py-2 text-sm bg-white dark:bg-[#161224] border border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-white"
          >
            <option value="all">All Classes ({classes.length})</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name} ({cls.grade})
              </option>
            ))}
          </select>
        )}
      </div>

      {section === 'analytics' ? (
        <div className="space-y-6">
          {/* Top KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatMetric
              label="Average Mastery Score"
              value={`${averageScore}%`}
              subtext={`${filteredAttempts.length} graded submission${filteredAttempts.length === 1 ? '' : 's'}`}
              accent="violet"
            />
            <StatMetric
              label="Completion Rate"
              value={`${completionRate}%`}
              subtext={`${assignments.length} active or closed assignment${assignments.length === 1 ? '' : 's'}`}
              accent="emerald"
            />
            <StatMetric
              label="Improvement Trend"
              value={`${improvementTrend >= 0 ? '+' : ''}${improvementTrend}%`}
              subtext="Recent vs earlier attempts"
              accent={improvementTrend >= 0 ? 'emerald' : 'amber'}
            />
            <StatMetric
              label="Live Sessions Recorded"
              value={liveRecords.length}
              subtext={isStudent ? `${user.xp} total XP · Level ${user.level}` : `${learningGaps.length} learning gap area${learningGaps.length === 1 ? '' : 's'}`}
              accent="pink"
            />
          </div>

          {/* Report Sub-tabs */}
          <div className="no-print">
            <SegmentedControl
              value={reportScope}
              onChange={setReportScope}
              options={[
                { value: 'overview', label: 'Overview & Gaps' },
                { value: 'subjects', label: 'Subject Mastery' },
                { value: 'questions', label: 'Question Analysis' },
                ...(!isStudent ? [{ value: 'learners' as const, label: 'Individual Learners' }] : []),
              ]}
            />
          </div>

          {filteredAttempts.length === 0 ? (
            <EmptyState
              title="No graded attempts yet"
              description="Once learners submit assignments or homework, CBC performance analytics, learning gaps, and printable reports will populate automatically."
            />
          ) : (
            <>
              {reportScope === 'overview' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                        CBC Subject Performance
                      </h2>
                      <BarChart3 className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
                    </div>
                    <div className="space-y-4">
                      {subjectStats.map((s) => (
                        <ProgressBar
                          key={s.subject}
                          label={`${s.subject} (${s.attempts} attempt${s.attempts === 1 ? '' : 's'})`}
                          value={s.average}
                          valueText={`${s.average}%`}
                        />
                      ))}
                    </div>
                  </Card>

                  <Card>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                        Learning Gaps & Coaching Focus
                      </h2>
                      {improvementTrend >= 0 ? (
                        <TrendingUp className="w-5 h-5 text-[#059669] dark:text-[#34D399]" />
                      ) : (
                        <TrendingDown className="w-5 h-5 text-[#D97706] dark:text-[#FBBF24]" />
                      )}
                    </div>
                    {learningGaps.length === 0 ? (
                      <p className="text-sm text-[#463D5E] dark:text-[#CFC7E6]">
                        Every evaluated learning area is currently at or above 65% average accuracy. Continue using spaced revision assignments to reinforce long-term retention.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {learningGaps.map((gap) => (
                          <div
                            key={gap.subject}
                            className="p-3.5 rounded-xl bg-[#FAF7FF] dark:bg-[#1E1832] border border-[#E9E4F2] dark:border-[#2A2340]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-[#171226] dark:text-white">
                                {gap.subject}
                              </span>
                              <span className="font-mono text-sm font-bold text-[#D97706] dark:text-[#FBBF24]">
                                {gap.average}% avg
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                              Recommended action: Assign a targeted 5-question revision quiz with immediate explanation review.
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              )}

              {reportScope === 'subjects' && (
                <Card>
                  <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white mb-4">
                    Learning Area Breakdown
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#EFEAF8] dark:border-[#2A2340] text-xs text-[#5C5375] dark:text-[#A99FC4]">
                          <th className="py-2.5 pr-4">Learning Area</th>
                          <th className="py-2.5 pr-4">Attempts</th>
                          <th className="py-2.5 pr-4">Average Score</th>
                          <th className="py-2.5 pr-4">XP Earned</th>
                          <th className="py-2.5">Mastery Indicator</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EFFB] dark:divide-[#241D3A]">
                        {subjectStats.map((row) => (
                          <tr key={row.subject}>
                            <td className="py-3 pr-4 font-medium text-[#171226] dark:text-white">{row.subject}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums text-[#5C5375] dark:text-[#A99FC4]">{row.attempts}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-[#171226] dark:text-white">
                              {row.average}%
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums text-[#6D28D9] dark:text-[#C084FC]">
                              +{row.xp} XP
                            </td>
                            <td className="py-3 text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6]">
                              {row.average >= 80
                                ? 'Exceeding Expectations'
                                : row.average >= 65
                                  ? 'Meeting Expectations'
                                  : row.average >= 50
                                    ? 'Approaching Expectations'
                                    : 'Below Expectations'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              {reportScope === 'questions' && (
                <Card>
                  <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white mb-1">
                    Question Difficulty & Accuracy Analysis
                  </h2>
                  <p className="text-xs text-[#5C5375] dark:text-[#A99FC4] mb-4">
                    Ordered from lowest accuracy to highest so teachers can quickly identify misconceptions.
                  </p>
                  <div className="space-y-3">
                    {questionAnalysis.map((q, idx) => (
                      <div
                        key={`${q.prompt.slice(0, 20)}_${idx}`}
                        className="p-4 rounded-xl border border-[#EFEAF8] dark:border-[#2A2340] bg-[#FAF9FC] dark:bg-[#1B162C]"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                          <p className="text-sm font-medium text-[#171226] dark:text-white">{q.prompt}</p>
                          <span className="text-xs font-mono shrink-0 text-[#5C5375] dark:text-[#A99FC4]">
                            {q.type.replace('_', ' ')} · {q.correct}/{q.total} correct
                          </span>
                        </div>
                        <ProgressBar value={q.accuracy} valueText={`${q.accuracy}% accuracy`} />
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {reportScope === 'learners' && !isStudent && (
                <Card>
                  <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white mb-4">
                    Individual Learner Performance
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#EFEAF8] dark:border-[#2A2340] text-xs text-[#5C5375] dark:text-[#A99FC4]">
                          <th className="py-2.5 pr-4">Learner</th>
                          <th className="py-2.5 pr-4">Grade</th>
                          <th className="py-2.5 pr-4">Attempts</th>
                          <th className="py-2.5 pr-4">Average</th>
                          <th className="py-2.5 pr-4">Improvement</th>
                          <th className="py-2.5">Total XP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EFFB] dark:divide-[#241D3A]">
                        {learnerSummaries.map((l) => (
                          <tr key={l.studentId}>
                            <td className="py-3 pr-4 font-medium text-[#171226] dark:text-white">{l.studentName}</td>
                            <td className="py-3 pr-4 text-[#5C5375] dark:text-[#A99FC4]">{l.grade}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums">{l.attempts}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums font-semibold">{l.average}%</td>
                            <td className="py-3 pr-4 font-mono tabular-nums">
                              {l.growth > 0 ? `+${l.growth}%` : `${l.growth}%`}
                            </td>
                            <td className="py-3 font-mono tabular-nums text-[#6D28D9] dark:text-[#C084FC]">
                              {l.totalXp} XP
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      ) : (
        /* Phase 6: Gamification & Multi-Scope Leaderboards */
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#F3EFFB] dark:bg-[#241D3A] flex items-center justify-center text-[#6D28D9] dark:text-[#C084FC]">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">Level & XP</p>
                  <p className="text-xl font-bold font-display text-[#171226] dark:text-white">
                    Level {user.level} · {user.xp} XP
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <ProgressBar
                  value={user.xp % 500}
                  max={500}
                  label="Progress to next level"
                  valueText={`${user.xp % 500}/500 XP`}
                />
              </div>
            </Card>

            <Card>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#FDF2F8] dark:bg-[#3B122C] flex items-center justify-center text-[#DB2777] dark:text-[#F472B6]">
                  <Flame className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">Learning Consistency Streak</p>
                  <p className="text-xl font-bold font-display text-[#171226] dark:text-white">
                    {user.streakDays} active day{user.streakDays === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                Balanced scoring rewards accuracy, improvement, participation, and steady habits—never speed alone.
              </p>
            </Card>

            <Card>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] dark:bg-[#052E16] flex items-center justify-center text-[#059669] dark:text-[#34D399]">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">Verified Badges Earned</p>
                  <p className="text-xl font-bold font-display text-[#171226] dark:text-white">
                    {badges.length} achievement{badges.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                All XP and badges are computed on the EduQuizz server during verified grading.
              </p>
            </Card>
          </div>

          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                  EduQuizz Balanced Leaderboards
                </h2>
                <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  Age-appropriate display names · Honors teacher class competition & visibility settings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  value={timeframe}
                  onChange={setTimeframe}
                  options={[
                    { value: 'weekly', label: 'Weekly' },
                    { value: 'monthly', label: 'Monthly' },
                  ]}
                />
              </div>
            </div>

            <div className="mb-5">
              <SegmentedControl
                value={leaderboardScope}
                onChange={setLeaderboardScope}
                options={[
                  { value: 'individual', label: 'Individual' },
                  { value: 'class', label: 'Class' },
                  { value: 'grade', label: 'Grade' },
                  { value: 'subject', label: 'Subject' },
                ]}
              />
            </div>

            {competitionsRestricted ? (
              <EmptyState
                title="Class rankings are currently hidden"
                description="The teacher has disabled public competitions or ranking visibility for this class. Individual progress remains available privately."
              />
            ) : leaderboardRows.length === 0 ? (
              <EmptyState
                title="No leaderboard entries for this window"
                description="Complete graded quizzes or assignments to appear on the Weekly and Monthly balanced leaderboards."
              />
            ) : (
              <div className="space-y-2.5">
                {leaderboardRows.map((entry, idx) => (
                  <div
                    key={`${entry.label}_${idx}`}
                    className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-sm font-bold shrink-0 ${
                          idx === 0
                            ? 'bg-[#6D28D9] text-white'
                            : idx === 1
                              ? 'bg-[#DB2777] text-white'
                              : idx === 2
                                ? 'bg-[#059669] text-white'
                                : 'bg-[#EFEAF8] dark:bg-[#241D3A] text-[#5C5375] dark:text-[#A99FC4]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#171226] dark:text-white truncate">
                          {entry.label}
                        </p>
                        <p className="text-xs text-[#5C5375] dark:text-[#A99FC4] truncate">
                          {entry.meta} · {entry.count} completed · {entry.average}% avg accuracy
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-bold text-sm text-[#6D28D9] dark:text-[#C084FC]">
                        {entry.xp} XP
                      </p>
                      <p className="text-[11px] text-[#6B6285] dark:text-[#988EB5] font-mono">
                        Index {entry.composite}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {badges.length > 0 && (
            <Card>
              <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white mb-4">
                Earned Achievement Badges
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {badges.map((badge) => (
                  <div
                    key={badge.id}
                    className="p-4 rounded-xl border border-[#EFEAF8] dark:border-[#2A2340] bg-[#FAF9FC] dark:bg-[#1B162C]"
                  >
                    <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC] capitalize">
                      {badge.category}
                    </p>
                    <p className="mt-1 font-semibold text-sm text-[#171226] dark:text-white">
                      {badge.title}
                    </p>
                    <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                      {badge.description}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
