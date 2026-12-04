import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, KeyRound, Play, ShieldCheck, UserCheck } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type { UserRole } from '../types/eduquizz.ts';
import { Button, Card, EduQuizzMark, NoticeBanner, SegmentedControl } from '../components/ui/DesignSystem.tsx';

export function AuthPage({
  onBack,
  onJoinAsGuest,
  pendingOnboardingUser,
  onCompleteOnboarding,
  verificationEmail,
  onCheckVerification,
  bootstrapError,
  onRetryBootstrap,
  onSignOut,
}: {
  onBack: () => void;
  onJoinAsGuest: (pin: string) => void;
  pendingOnboardingUser: { uid: string; email: string; displayName: string } | null;
  onCompleteOnboarding: (data: {
    displayName: string;
    role: UserRole;
    school: string;
    county: string;
    gradeFocus: string;
  }) => Promise<void>;
  verificationEmail: string | null;
  onCheckVerification: () => Promise<void>;
  bootstrapError: string;
  onRetryBootstrap: () => void;
  onSignOut: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'signin' | 'register' | 'reset'>('signin');
  const [role, setRole] = useState<'teacher' | 'student'>('teacher');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(pendingOnboardingUser?.displayName || '');
  const [school, setSchool] = useState('');
  const [county, setCounty] = useState('Nairobi');
  const [gradeFocus, setGradeFocus] = useState('Grade 7');
  const [guestPin, setGuestPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? err.code : '';
      if (code === 'auth/operation-not-allowed') {
        setError('Google sign-in is not enabled for this Firebase project. Contact the platform administrator.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('Google sign-in is not configured for this website address. Contact the platform administrator.');
      } else {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
        setError(msg.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (tab === 'signin') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else if (tab === 'register') {
        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters long.');
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        let profileUpdateFailed = false;
        if (fullName.trim()) {
          try {
            await updateProfile(cred.user, { displayName: fullName.trim() });
          } catch {
            profileUpdateFailed = true;
          }
        }
        try {
          await sendEmailVerification(cred.user);
          setNotice(
            profileUpdateFailed
              ? 'Account created. Check your inbox to verify your email, then enter your name during profile setup.'
              : 'Account created. Check your inbox to verify your email address.'
          );
        } catch {
          setError('Account created, but the verification email could not be sent. Please use Resend verification email.');
        }
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setNotice('Password reset instructions have been sent to your email address.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not yet enabled in the Firebase Console for this project. Use "Continue with Google" below, or enable Email/Password under Firebase Console > Authentication > Sign-in method.'
        );
      } else {
        setError(msg.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerificationAction = async (action: 'check' | 'resend' | 'signout') => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (action === 'check') {
        await onCheckVerification();
      } else if (action === 'resend') {
        const user = auth.currentUser;
        if (!user) throw new Error('Your session expired. Please sign in again.');
        await sendEmailVerification(user);
        setNotice('Verification email sent. Check your inbox and spam folder.');
      } else {
        await onSignOut();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message.replace('Firebase: ', '') : 'Unable to complete this action.');
    } finally {
      setBusy(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onCompleteOnboarding({
        displayName: fullName.trim() || pendingOnboardingUser?.displayName || 'EduQuiz Member',
        role,
        school: school.trim(),
        county: county.trim() || 'Nairobi',
        gradeFocus,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(false);
    }
  };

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
                {verificationEmail !== null ? 'Verify Your Email' : pendingOnboardingUser ? 'Complete Your EduQuiz Profile' : 'Sign in to EduQuiz'}
              </h1>
              <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                EduSmart Systems · Free Teacher & Student Accounts
              </p>
            </div>
          </div>

          {error && <div className="mb-4"><NoticeBanner tone="error" message={error} onDismiss={() => setError('')} /></div>}
          {notice && <div className="mb-4"><NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} /></div>}

          {verificationEmail !== null ? (
            <div className="space-y-4">
              <p className="text-sm text-[#52496B] dark:text-[#B4ABC9]">
                Verify <strong>{verificationEmail}</strong> using the link in your email, then continue to set up your account.
              </p>
              <Button type="button" disabled={busy} onClick={() => void handleVerificationAction('check')} className="w-full">
                I have verified my email
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void handleVerificationAction('resend')} className="w-full">
                Resend verification email
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void handleVerificationAction('signout')} className="w-full">
                Sign out
              </Button>
            </div>
          ) : bootstrapError ? (
            <div className="space-y-4">
              <NoticeBanner tone="error" message={bootstrapError} />
              <Button type="button" disabled={busy} onClick={onRetryBootstrap} className="w-full">Retry</Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void handleVerificationAction('signout')} className="w-full">
                Sign out
              </Button>
            </div>
          ) : pendingOnboardingUser ? (
            <form onSubmit={handleOnboardingSubmit} className="space-y-4">
              <p className="text-sm text-[#52496B] dark:text-[#B4ABC9]">
                Signed in as <strong className="text-[#171226] dark:text-white">{pendingOnboardingUser.email}</strong>. Choose your role and school details to set up your persistent workspace.
              </p>

              {['sadc@gadsasystems.co.ke', 'gadmoz@gmail.com'].includes(pendingOnboardingUser.email.toLowerCase()) ? (
                <NoticeBanner
                  tone="info"
                  message="Your email is recognised as the Super Administrator. Full admin, teacher, and reviewer tools will be enabled."
                />
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1.5">
                    Account Role
                  </label>
                  <SegmentedControl
                    value={role}
                    onChange={setRole}
                    options={[
                      { value: 'teacher', label: 'Teacher (Free · up to 50 learners)' },
                      { value: 'student', label: 'Student (Free)' },
                    ]}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">School Name</label>
                  <input
                    type="text"
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                    placeholder="e.g. Kilimani Junior School"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">County</label>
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
                <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Primary CBC Grade</label>
                <select
                  value={gradeFocus}
                  onChange={(e) => setGradeFocus(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                >
                  {Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <Button type="submit" disabled={busy} className="w-full">
                <UserCheck className="w-4 h-4" />
                {busy ? 'Creating Workspace...' : 'Finish Account Setup'}
              </Button>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Primary Recommended Google Auth */}
              <Button onClick={handleGoogleSignIn} disabled={busy} className="w-full" size="lg">
                <ShieldCheck className="w-5 h-5" />
                {busy ? 'Connecting...' : 'Continue with Google'}
              </Button>

              <div className="flex items-center gap-3 text-xs text-[#6B6285] dark:text-[#988EB5]">
                <div className="h-px flex-1 bg-[#E9E4F2] dark:bg-[#2A2340]" />
                <span>or use email & password</span>
                <div className="h-px flex-1 bg-[#E9E4F2] dark:bg-[#2A2340]" />
              </div>

              <SegmentedControl
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'signin', label: 'Sign In' },
                  { value: 'register', label: 'Register' },
                  { value: 'reset', label: 'Reset Password' },
                ]}
              />

              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                {tab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="David Ochieng"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teacher@school.ac.ke"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                  />
                </div>

                {tab !== 'reset' && (
                  <div>
                    <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Password</label>
                    <input
                      type="password"
                      required
                      minLength={tab === 'register' ? 8 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />
                  </div>
                )}

                <Button type="submit" variant="outline" disabled={busy} className="w-full">
                  <KeyRound className="w-4 h-4" />
                  {tab === 'signin'
                    ? 'Sign In with Email'
                    : tab === 'register'
                      ? 'Create Free Account'
                      : 'Send Password Reset Email'}
                </Button>
              </form>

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
