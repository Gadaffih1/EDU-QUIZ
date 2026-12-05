import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Play, ShieldCheck, UserPlus } from 'lucide-react';
import {
  bootstrapSuperAdmin,
  fetchAuthStatus,
  loginWithEmailPassword,
  registerAccount,
  type AuthStatusResponse,
} from '../lib/authSession.ts';
import type { UserProfile } from '../types/eduquizz.ts';
import { KENYAN_CBC_GRADES } from '../data/sampleData.ts';
import { Button, Card, EduQuizzMark, NoticeBanner, SegmentedControl } from '../components/ui/DesignSystem.tsx';

export function AuthPage({
  onBack,
  onJoinAsGuest,
  onAuthenticated,
}: {
  onBack: () => void;
  onJoinAsGuest: (pin: string) => void;
  onAuthenticated: (user: UserProfile) => Promise<void>;
}) {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [showSuperAdminSetup, setShowSuperAdminSetup] = useState(false);

  const [role, setRole] = useState<'teacher' | 'student'>('teacher');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [school, setSchool] = useState('');
  const [county, setCounty] = useState('Nairobi');
  const [gradeFocus, setGradeFocus] = useState('Grade 7');
  const [guestPin, setGuestPin] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void fetchAuthStatus()
      .then((status) => {
        if (!active) return;
        setAuthStatus(status);
      })
      .catch(() => {
        // Fallback smoothly to standard sign-in form
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const result = await loginWithEmailPassword(email.trim(), password);
      await onAuthenticated(result.user);
    } catch (err) {
      const typedErr = err as Error & { code?: string };
      if (typedErr.code === 'SUPERADMIN_SETUP_REQUIRED') {
        setShowSuperAdminSetup(true);
        setEmail(authStatus?.superAdminEmail || 'sadc@gadsasystems.co.ke');
        setPassword('');
        setConfirmPassword('');
        setNotice('Complete the one-time Super Admin password setup below to activate administrator sign-in.');
      } else {
        setError(typedErr.message || 'Sign in failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your password.');
      return;
    }
    setBusy(true);
    try {
      const result = await registerAccount({
        displayName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        school: school.trim(),
        county: county.trim() || 'Nairobi',
        gradeFocus,
      });
      await onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleSuperAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 8) {
      setError('Super Admin password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const adminEmail = authStatus?.superAdminEmail || 'sadc@gadsasystems.co.ke';
      const result = await bootstrapSuperAdmin({
        email: adminEmail,
        password,
        displayName: fullName.trim() || 'EduQuiz Super Administrator',
      });
      await onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete Super Admin setup.');
    } finally {
      setBusy(false);
    }
  };

  const superAdminEmail = authStatus?.superAdminEmail || 'sadc@gadsasystems.co.ke';
  const superAdminNeedsSetup = Boolean(authStatus?.superAdminNeedsSetup);

  return (
    <div className="min-h-screen eduquiz-canvas-bg text-[#171226] dark:text-[#F5F3FA] py-8 px-4 sm:px-6 flex flex-col justify-center">
      <div className="max-w-xl w-full mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-2xl bg-[#FFF1E0] hover:bg-[#FFE3C2] text-[#7C2D12] dark:bg-[#3D2414] dark:text-[#FFF7ED] border border-[#FDBA74] dark:border-[#7D4722] border-b-[3px] border-b-[#F59E0B] text-sm font-semibold mb-6 transition-all duration-150 hover:-translate-y-0.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to EduQuiz Home
        </button>

        <Card>
          <div className="flex items-center gap-3 mb-6">
            <EduQuizzMark size={34} />
            <div>
              <h1 className="text-xl font-bold font-display">
                {showSuperAdminSetup ? 'First-Run Super Admin Setup' : 'Sign in to EduQuiz'}
              </h1>
              <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                EduSmart Systems · Teacher, Student &amp; Administrator Portal
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4">
              <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />
            </div>
          )}
          {notice && (
            <div className="mb-4">
              <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />
            </div>
          )}

          {/* First-Run Super Admin Claim Callout (shown only until claimed or SUPERADMIN_PASSWORD is set) */}
          {superAdminNeedsSetup && !showSuperAdminSetup && (
            <div className="mb-5 p-4 rounded-2xl bg-[#FEF9C3] dark:bg-[#3A3010] border border-[#FDE047] dark:border-[#7A641D] text-xs sm:text-sm text-[#5C4104] dark:text-[#FEFCE8] space-y-2.5">
              <p className="font-bold font-display">First-Time Super Administrator Setup</p>
              <p className="opacity-95">
                Set the initial password for <strong>{superAdminEmail}</strong> to activate Super Admin access. Once claimed, this one-time setup locks permanently.
              </p>
              <Button
                type="button"
                size="sm"
                tint="lavender"
                onClick={() => {
                  setShowSuperAdminSetup(true);
                  setEmail(superAdminEmail);
                  setPassword('');
                  setConfirmPassword('');
                  setError('');
                }}
              >
                <ShieldCheck className="w-4 h-4" />
                Set Up Super Admin Password
              </Button>
            </div>
          )}

          {showSuperAdminSetup ? (
            <form onSubmit={handleSuperAdminClaim} className="space-y-4">
              <NoticeBanner
                tone="info"
                message={`Configuring one-time Super Administrator credentials for ${superAdminEmail}.`}
              />

              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                  Super Administrator Email
                </label>
                <input
                  type="email"
                  readOnly
                  value={superAdminEmail}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F3EFFB] dark:bg-[#1A142D] border border-[#DED7EC] dark:border-[#342B4F] text-sm font-medium opacity-90"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                  Administrator Display Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="EduQuiz Super Administrator"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                  Choose Super Admin Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" tint="lavender" disabled={busy} className="flex-1">
                  <ShieldCheck className="w-4 h-4" />
                  {busy ? 'Activating Super Admin...' : 'Save Password & Enter Admin'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setShowSuperAdminSetup(false);
                    setError('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <SegmentedControl
                value={tab}
                onChange={(next) => {
                  setTab(next);
                  setError('');
                  setNotice('');
                }}
                options={[
                  { value: 'signin', label: 'Sign In' },
                  { value: 'register', label: 'Create Free Account' },
                ]}
              />

              {tab === 'signin' ? (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@school.ac.ke"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>

                  <Button type="submit" disabled={busy} size="lg" className="w-full">
                    <KeyRound className="w-4 h-4" />
                    {busy ? 'Signing In...' : 'Sign In to EduQuiz'}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1.5">
                      Account Role
                    </label>
                    <SegmentedControl
                      value={role}
                      onChange={setRole}
                      options={[
                        { value: 'teacher', label: 'Teacher (Free · 200 learners)' },
                        { value: 'student', label: 'Student (Free)' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="David Ochieng"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="teacher@school.ac.ke"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                        School Name
                      </label>
                      <input
                        type="text"
                        value={school}
                        onChange={(e) => setSchool(e.target.value)}
                        placeholder="e.g. Kilimani Junior School"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                        County
                      </label>
                      <input
                        type="text"
                        value={county}
                        onChange={(e) => setCounty(e.target.value)}
                        placeholder="Nairobi"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                      Primary CBC Grade
                    </label>
                    <select
                      value={gradeFocus}
                      onChange={(e) => setGradeFocus(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    >
                      {KENYAN_CBC_GRADES.map((g) => (
                        <option key={g.grade} value={g.grade}>
                          {g.grade}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button type="submit" disabled={busy} size="lg" className="w-full">
                    <UserPlus className="w-4 h-4" />
                    {busy ? 'Creating Account...' : 'Create Free EduQuiz Account'}
                  </Button>
                </form>
              )}

              {/* Guest Live PIN Entry */}
              <div className="pt-5 border-t border-[#EFEAF8] dark:border-[#241D3A]">
                <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                  Joining a Live Classroom Quiz as a Guest?
                </p>
                <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={guestPin}
                    onChange={(e) => setGuestPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit Session PIN"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm font-mono tabular-nums"
                  />
                  <Button type="button" variant="secondary" onClick={() => onJoinAsGuest(guestPin)}>
                    <Play className="w-4 h-4" />
                    Enter Arena
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
