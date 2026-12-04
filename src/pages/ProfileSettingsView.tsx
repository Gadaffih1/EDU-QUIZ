import React, { useMemo, useState } from 'react';
import { Award, Flame, KeyRound, Moon, Save, Sun, Volume2, VolumeX } from 'lucide-react';
import { changeAccountPassword } from '../lib/authSession.ts';
import { updateUserPreferences } from '../lib/firestoreService.ts';
import type { AttemptRecord, BadgeRecord, UserProfile } from '../types/eduquizz.ts';
import { KENYAN_CBC_GRADES } from '../data/sampleData.ts';
import { Button, Card, NoticeBanner, ProgressBar } from '../components/ui/DesignSystem.tsx';
import { PWAInstallButton } from '../components/PWAExperience.tsx';

const AVATAR_SWATCHES = ['#6D28D9', '#9333EA', '#DB2777', '#059669', '#2563EB', '#D97706'];

export function ProfileSettingsView({
  user,
  attempts,
  badges,
  onProfileUpdated,
}: {
  user: UserProfile;
  attempts: AttemptRecord[];
  badges: BadgeRecord[];
  onProfileUpdated: (next: UserProfile) => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [publicAlias, setPublicAlias] = useState(user.publicAlias || '');
  const [school, setSchool] = useState(user.school || '');
  const [county, setCounty] = useState(user.county || 'Nairobi');
  const [gradeFocus, setGradeFocus] = useState(user.gradeFocus || 'Grade 7');
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || '#6D28D9');
  const [theme, setTheme] = useState<'light' | 'dark'>(user.theme);
  const [soundEnabled, setSoundEnabled] = useState(user.soundEnabled);
  const [reducedMotion, setReducedMotion] = useState(user.reducedMotion);
  const [showOnLeaderboards, setShowOnLeaderboards] = useState(user.showOnLeaderboards !== false);

  const [showPasswordPanel, setShowPasswordPanel] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'error'; message: string } | null>(null);

  const subjectSummary = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const a of attempts) {
      const key = a.learningArea || 'General';
      const cur = map.get(key) || { sum: 0, count: 0 };
      cur.sum += a.percentage;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .map(([subject, data]) => ({ subject, avg: Math.round(data.sum / data.count), count: data.count }))
      .sort((a, b) => b.avg - a.avg);
  }, [attempts]);

  const strengths = subjectSummary.filter((s) => s.avg >= 70);
  const needsFocus = subjectSummary.filter((s) => s.avg < 70);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const updates = {
        displayName: displayName.trim().slice(0, 80) || user.displayName,
        publicAlias: publicAlias.trim().slice(0, 40) || user.publicAlias,
        school: school.trim().slice(0, 120),
        county: county.trim().slice(0, 60),
        gradeFocus,
        avatarColor,
        theme,
        soundEnabled,
        reducedMotion,
        showOnLeaderboards,
      };
      await updateUserPreferences(user.uid, updates);
      onProfileUpdated({ ...user, ...updates });
      setNotice({ tone: 'success', message: 'Profile and accessibility preferences saved.' });
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to save preferences.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (newPassword.length < 8) {
      setNotice({ tone: 'error', message: 'New password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setNotice({ tone: 'error', message: 'New passwords do not match.' });
      return;
    }
    setChangingPassword(true);
    try {
      const msg = await changeAccountPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowPasswordPanel(false);
      setNotice({ tone: 'success', message: msg });
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not update password.',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const initials = (displayName || user.email)
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold font-display text-[#171226] dark:text-white">
          Profile & Accessibility Settings
        </h1>
        <p className="mt-1 text-sm text-[#5C5375] dark:text-[#A99FC4]">
          Manage your EduQuiz identity, display privacy, sound effects, motion controls, and learning milestones.
        </p>
      </div>

      {notice && (
        <NoticeBanner tone={notice.tone} message={notice.message} onDismiss={() => setNotice(null)} />
      )}

      {/* Identity & Gamification Hero Card */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center text-white text-xl font-bold font-display shrink-0"
              style={{ backgroundColor: avatarColor }}
            >
              {initials}
            </div>
            <div>
              <h2 className="text-xl font-bold font-display text-[#171226] dark:text-white">
                {user.displayName}
              </h2>
              <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                {user.role.charAt(0).toUpperCase() + user.role.slice(1)} · {user.email}
              </p>
              <p className="mt-1 text-xs text-[#6B6285] dark:text-[#988EB5]">
                Leaderboard Alias: {user.publicAlias || 'Not set'} · {user.school || 'School not set'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 sm:min-w-[300px]">
            <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] text-center">
              <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">Level</p>
              <p className="mt-1 text-xl font-bold font-display text-[#6D28D9] dark:text-[#C084FC]">
                {user.level}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] text-center">
              <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">Total XP</p>
              <p className="mt-1 text-xl font-bold font-display text-[#DB2777] dark:text-[#F472B6]">
                {user.xp}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] text-center">
              <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">Streak</p>
              <p className="mt-1 text-xl font-bold font-display text-[#059669] dark:text-[#34D399] inline-flex items-center gap-1">
                <Flame className="w-4 h-4" />
                {user.streakDays}d
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <ProgressBar
            value={user.xp % 500}
            max={500}
            label={`Level ${user.level} Progress`}
            valueText={`${user.xp % 500} / 500 XP`}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Editable Profile Form */}
        <Card className="lg:col-span-2">
          <h3 className="text-lg font-bold font-display text-[#171226] dark:text-white mb-4">
            Account & Learning Preferences
          </h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">
                  Full Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">
                  Age-Appropriate Public Alias (Leaderboards)
                </label>
                <input
                  type="text"
                  value={publicAlias}
                  onChange={(e) => setPublicAlias(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">
                  School / Institution
                </label>
                <input
                  type="text"
                  value={school}
                  onChange={(e) => setSchool(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">
                  County
                </label>
                <input
                  type="text"
                  value={county}
                  onChange={(e) => setCounty(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">
                  Primary CBC Grade
                </label>
                <select
                  value={gradeFocus}
                  onChange={(e) => setGradeFocus(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                >
                  {KENYAN_CBC_GRADES.map((g) => (
                    <option key={g.grade} value={g.grade}>
                      {g.grade}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Avatar Accent Swatches */}
            <div>
              <span className="block text-xs font-medium mb-2 text-[#463D5E] dark:text-[#CFC7E6]">
                Avatar Accent
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                {AVATAR_SWATCHES.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Select avatar color ${color}`}
                    onClick={() => setAvatarColor(color)}
                    className={`w-9 h-9 rounded-xl cursor-pointer transition-transform ${
                      avatarColor === color ? 'ring-2 ring-offset-2 ring-[#6D28D9] scale-105' : ''
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* Accessibility & Privacy Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                className="flex items-center justify-between p-3.5 rounded-xl border border-[#DED7EC] dark:border-[#342B4F] bg-[#FAF9FC] dark:bg-[#1B162C] text-left cursor-pointer"
              >
                <span className="text-sm font-medium text-[#171226] dark:text-white">
                  Appearance Theme
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#6D28D9] dark:text-[#C084FC]">
                  {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  {theme === 'dark' ? 'Dark' : 'Light'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                className="flex items-center justify-between p-3.5 rounded-xl border border-[#DED7EC] dark:border-[#342B4F] bg-[#FAF9FC] dark:bg-[#1B162C] text-left cursor-pointer"
              >
                <span className="text-sm font-medium text-[#171226] dark:text-white">
                  Arena Sound Effects
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#6D28D9] dark:text-[#C084FC]">
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  {soundEnabled ? 'On' : 'Muted'}
                </span>
              </button>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#DED7EC] dark:border-[#342B4F] bg-[#FAF9FC] dark:bg-[#1B162C] cursor-pointer">
                <span className="text-sm font-medium text-[#171226] dark:text-white">
                  Reduced Motion
                </span>
                <input
                  type="checkbox"
                  checked={reducedMotion}
                  onChange={(e) => setReducedMotion(e.target.checked)}
                  className="w-5 h-5 accent-[#6D28D9]"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#DED7EC] dark:border-[#342B4F] bg-[#FAF9FC] dark:bg-[#1B162C] cursor-pointer">
                <span className="text-sm font-medium text-[#171226] dark:text-white">
                  Appear on Class Leaderboards
                </span>
                <input
                  type="checkbox"
                  checked={showOnLeaderboards}
                  onChange={(e) => setShowOnLeaderboards(e.target.checked)}
                  className="w-5 h-5 accent-[#6D28D9]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" disabled={saving}>
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Preferences'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowPasswordPanel((v) => !v)}
              >
                <KeyRound className="w-4 h-4" />
                {showPasswordPanel ? 'Cancel Password Change' : 'Change Password'}
              </Button>
            </div>
          </form>

          {showPasswordPanel && (
            <form
              onSubmit={handleChangePassword}
              className="mt-5 pt-5 border-t border-[#EFEAF8] dark:border-[#2A2340] space-y-3"
            >
              <h4 className="text-sm font-bold font-display text-[#171226] dark:text-white">
                Update Account Password
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full min-h-[42px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (8+ chars)"
                  className="w-full min-h-[42px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full min-h-[42px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
              </div>
              <Button type="submit" size="sm" tint="lavender" disabled={changingPassword}>
                <KeyRound className="w-4 h-4" />
                {changingPassword ? 'Updating...' : 'Save New Password'}
              </Button>
            </form>
          )}
        </Card>

        {/* Strengths, Areas for Growth & Badges */}
        <div className="space-y-6">
          <Card>
            <h3 className="text-base font-bold font-display text-[#171226] dark:text-white mb-3">
              Subject Strengths & Focus
            </h3>
            {subjectSummary.length === 0 ? (
              <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                Complete assignments to see your subject strengths and targeted CBC revision recommendations.
              </p>
            ) : (
              <div className="space-y-4">
                {strengths.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-[#059669] dark:text-[#34D399] mb-2">
                      Strongest Learning Areas
                    </p>
                    <div className="space-y-2">
                      {strengths.slice(0, 3).map((s) => (
                        <ProgressBar key={s.subject} label={s.subject} value={s.avg} valueText={`${s.avg}%`} />
                      ))}
                    </div>
                  </div>
                )}
                {needsFocus.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-[#D97706] dark:text-[#FBBF24] mb-2">
                      Areas Needing Revision
                    </p>
                    <div className="space-y-2">
                      {needsFocus.slice(0, 3).map((s) => (
                        <ProgressBar key={s.subject} label={s.subject} value={s.avg} valueText={`${s.avg}%`} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card>
            <div className="flex items-center gap-2 mb-3">
              <Award className="w-4 h-4 text-[#6D28D9] dark:text-[#C084FC]" />
              <h3 className="text-base font-bold font-display text-[#171226] dark:text-white">
                Badges ({badges.length})
              </h3>
            </div>
            {badges.length === 0 ? (
              <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                Complete your first quiz to unlock milestone, mastery, and streak achievements.
              </p>
            ) : (
              <div className="space-y-2">
                {badges.slice(0, 6).map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]"
                  >
                    <p className="text-sm font-semibold text-[#171226] dark:text-white">{b.title}</p>
                    <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">{b.description}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Progressive Web App Installation & App Status */}
      <PWAInstallButton showStatusCard />
    </div>
  );
}
