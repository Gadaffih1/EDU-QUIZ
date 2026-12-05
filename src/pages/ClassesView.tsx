import React, { useState } from 'react';
import { Copy, Check, Plus, UserMinus, UserPlus, Users } from 'lucide-react';
import type { ClassMembership, TeacherClass, UserProfile } from '../types/eduquizz.ts';
import { KENYAN_CBC_GRADES, KENYAN_LEARNING_AREAS } from '../data/sampleData.ts';
import {
  addLearnerToClass,
  createTeacherClass,
  studentJoinClassByInvite,
  toggleLearnerMembershipStatus,
  updateClassSettings,
} from '../lib/firestoreService.ts';
import { Button, Card, EmptyState, NoticeBanner, ProgressBar } from '../components/ui/DesignSystem.tsx';

export function ClassesView({
  user,
  classes,
  memberships,
  onRefresh,
}: {
  user: UserProfile;
  classes: TeacherClass[];
  memberships: ClassMembership[];
  onRefresh: () => Promise<void>;
}) {
  const isStudent = user.role === 'student';

  // Teacher create class state
  const [className, setClassName] = useState('');
  const [grade, setGrade] = useState('Grade 7');
  const [learningArea, setLearningArea] = useState('Integrated Science');
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');
  const [newLearnerName, setNewLearnerName] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  // Student join by code state
  const [inviteCodeInput, setInviteCodeInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const activeClassMembers = activeClass
    ? memberships.filter((m) => m.classId === activeClass.id)
    : [];

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await createTeacherClass(user, { name: className, grade, learningArea });
      setClassName('');
      setSelectedClassId(created.id);
      setNotice(`Class "${created.name}" created with invite code ${created.inviteCode}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create class.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddLearner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !newLearnerName.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await addLearnerToClass(user, activeClass, newLearnerName);
      setNewLearnerName('');
      setNotice(`Added learner to ${activeClass.name}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add learner.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMember = async (mem: ClassMembership) => {
    if (!activeClass) return;
    setBusy(true);
    setError('');
    try {
      const next = mem.status === 'active' ? 'inactive' : 'active';
      await toggleLearnerMembershipStatus(user, activeClass, mem, next);
      setNotice(`${mem.studentName} marked as ${next}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update learner status.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCompetitionSetting = async (field: 'competitionsEnabled' | 'showRankings') => {
    if (!activeClass) return;
    setBusy(true);
    setError('');
    try {
      await updateClassSettings(activeClass.id, { [field]: !activeClass[field] });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update class settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleStudentJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCodeInput.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const mem = await studentJoinClassByInvite(user, inviteCodeInput);
      setInviteCodeInput('');
      setNotice(`Joined ${mem.grade} · ${mem.learningArea} successfully!`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join class.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(''), 2000);
  };

  if (isStudent) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold font-display">My Classes</h1>
          <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Join your teacher&apos;s Kenyan CBC class using their 8-character invite code.
          </p>
        </div>

        {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
        {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

        <Card>
          <h2 className="text-base font-bold font-display mb-3">Join a Class</h2>
          <form onSubmit={handleStudentJoin} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter invite code (e.g. EQ7K4M2P)"
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] font-mono text-sm uppercase"
            />
            <Button type="submit" disabled={busy}>
              <UserPlus className="w-4 h-4" />
              Join Class
            </Button>
          </form>
        </Card>

        {memberships.length === 0 ? (
          <EmptyState
            title="No classes joined yet"
            description="Ask your teacher for a class invite code to receive assignments, homework, and class leaderboards."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {memberships.map((m) => (
              <Card key={m.id}>
                <p className="text-xs text-[#6D28D9] dark:text-[#C084FC] font-medium">
                  {m.grade} · {m.learningArea}
                </p>
                <h3 className="mt-1 text-lg font-bold font-display">Enrolled Learner</h3>
                <p className="mt-1 text-xs text-[#6B6285] dark:text-[#988EB5]">
                  Status: {m.status === 'active' ? 'Active Member' : 'Inactive'}
                </p>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display">Class & Learner Management</h1>
          <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Organise learners by Kenyan CBC grade and learning area. Maximum 200 active learners per teacher, enforced on the server.
          </p>
        </div>
        <div className="w-full md:w-72">
          <ProgressBar
            label="Active Learner Quota"
            value={user.activeStudentCount}
            max={200}
            valueText={`${user.activeStudentCount} / 200 active`}
          />
        </div>
      </div>

      {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Create Class & Class List */}
        <div className="lg:col-span-5 space-y-5">
          <Card>
            <h2 className="text-base font-bold font-display mb-4">Create New CBC Class</h2>
            <form onSubmit={handleCreateClass} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Class Name</label>
                <input
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. Grade 7 East — Integrated Science"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">CBC Grade</label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                  >
                    {KENYAN_CBC_GRADES.map((g) => (
                      <option key={g.grade} value={g.grade}>{g.grade}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Learning Area</label>
                  <select
                    value={learningArea}
                    onChange={(e) => setLearningArea(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                  >
                    {KENYAN_LEARNING_AREAS.map((area) => (
                      <option key={area} value={area}>{area}</option>
                    ))}
                  </select>
                </div>
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                <Plus className="w-4 h-4" />
                Create Class
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-base font-bold font-display mb-3">Your Classes ({classes.length})</h2>
            {classes.length === 0 ? (
              <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">No classes created yet.</p>
            ) : (
              <div className="space-y-2">
                {classes.map((c) => {
                  const selected = activeClass?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedClassId(c.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#F5F3FF] dark:bg-[#241D3A] border-[#6D28D9] dark:border-[#A855F7]'
                          : 'bg-[#FAF9FC] dark:bg-[#0D0B14] border-[#E9E4F2] dark:border-[#2A2340] hover:border-[#A78BFA]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm truncate">{c.name}</span>
                        <span className="font-mono text-xs tabular-nums text-[#6D28D9] dark:text-[#C084FC] shrink-0">
                          {c.activeCount} active
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#6B6285] dark:text-[#988EB5]">
                        {c.grade} · {c.learningArea} · Code: <span className="font-mono">{c.inviteCode}</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Active Class Roster & Privacy Controls */}
        <Card className="lg:col-span-7">
          {!activeClass ? (
            <EmptyState
              title="Select or create a class"
              description="Create your first CBC classroom on the left to invite learners, manage membership, and configure class leaderboards."
            />
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFEAF8] dark:border-[#241D3A]">
                <div>
                  <h2 className="text-xl font-bold font-display">{activeClass.name}</h2>
                  <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                    {activeClass.grade} · {activeClass.learningArea} · {activeClass.activeCount} active learners
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleCopyCode(activeClass.inviteCode)}
                >
                  {copiedCode === activeClass.inviteCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  Invite Code: {activeClass.inviteCode}
                </Button>
              </div>

              {/* Phase 6 Teacher Competition & Ranking Privacy Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleCompetitionSetting('competitionsEnabled')}
                  className="p-3.5 rounded-xl border border-[#E9E4F2] dark:border-[#2A2340] text-left hover:border-[#6D28D9] cursor-pointer"
                >
                  <p className="text-xs font-medium text-[#6B6285] dark:text-[#988EB5]">Class Competitions</p>
                  <p className="mt-0.5 text-sm font-semibold">
                    {activeClass.competitionsEnabled ? 'Enabled for Learners' : 'Paused by Teacher'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleCompetitionSetting('showRankings')}
                  className="p-3.5 rounded-xl border border-[#E9E4F2] dark:border-[#2A2340] text-left hover:border-[#6D28D9] cursor-pointer"
                >
                  <p className="text-xs font-medium text-[#6B6285] dark:text-[#988EB5]">Learner Rankings Visibility</p>
                  <p className="mt-0.5 text-sm font-semibold">
                    {activeClass.showRankings ? 'Public Aliases Visible' : 'Private (Teacher Only)'}
                  </p>
                </button>
              </div>

              {/* Add Learner Form */}
              <form onSubmit={handleAddLearner} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  value={newLearnerName}
                  onChange={(e) => setNewLearnerName(e.target.value)}
                  placeholder="Add learner full name (counts toward 200 active cap)"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
                <Button type="submit" disabled={busy || user.activeStudentCount >= 200}>
                  <UserPlus className="w-4 h-4" />
                  Add Learner
                </Button>
              </form>

              {/* Roster Table */}
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#6D28D9]" />
                  Class Roster ({activeClassMembers.length})
                </h3>
                {activeClassMembers.length === 0 ? (
                  <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                    No learners enrolled yet. Add learners above or share invite code <span className="font-mono font-semibold">{activeClass.inviteCode}</span>.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFEAF8] dark:divide-[#241D3A]">
                    {activeClassMembers.map((mem) => (
                      <div key={mem.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{mem.studentName}</p>
                          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                            {mem.grade} · {mem.learningArea} · {mem.status === 'active' ? 'Active' : 'Deactivated'}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant={mem.status === 'active' ? 'outline' : 'secondary'}
                          disabled={busy}
                          onClick={() => handleToggleMember(mem)}
                        >
                          {mem.status === 'active' ? (
                            <>
                              <UserMinus className="w-3.5 h-3.5" />
                              Deactivate
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              Reactivate
                            </>
                          )}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
