import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Radio,
  Shield,
  Sun,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase.ts';
import { setSoundMuted } from './lib/soundEngine.ts';
import {
  createUserProfile,
  getOrInitMonthlyAiQuota,
  getPlatformConfig,
  getUserProfile,
  listApprovedSharedQuizzes,
  listAssignments,
  listAttempts,
  listClassMemberships,
  listCurriculumNodes,
  listLiveSessionRecords,
  listPrivateQuizzes,
  listPromoMedia,
  listStudentBadges,
  listTeacherClasses,
  updateUserPreferences,
} from './lib/firestoreService.ts';
import { DEFAULT_PROMO_MEDIA, SAMPLE_CURRICULUM_NODES } from './data/sampleData.ts';
import type {
  AiQuotaRecord,
  AppView,
  Assignment,
  AttemptRecord,
  BadgeRecord,
  ClassMembership,
  CurriculumNode,
  LiveSessionSummary,
  PromoMediaItem,
  Quiz,
  TeacherClass,
  UserProfile,
  UserRole,
} from './types/eduquizz.ts';
import { Button, Card, EduQuizzMark, ErrorBoundary } from './components/ui/DesignSystem.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardView } from './pages/DashboardView.tsx';
import { ClassesView } from './pages/ClassesView.tsx';
import { QuizLibraryView } from './pages/QuizLibraryView.tsx';
import { QuizCreatorView } from './pages/QuizCreatorView.tsx';
import { LiveArenaView } from './pages/LiveArenaView.tsx';
import { AssignmentsView } from './pages/AssignmentsView.tsx';
import { ReportsView } from './pages/ReportsView.tsx';
import { AdminConsoleView } from './pages/AdminConsoleView.tsx';
import { ProfileSettingsView } from './pages/ProfileSettingsView.tsx';

function getInitialPinFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('pin') || '').replace(/\D/g, '').slice(0, 6);
}

function EduQuizzAppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [pendingOnboardingUser, setPendingOnboardingUser] = useState<{
    uid: string;
    email: string;
    displayName: string;
  } | null>(null);

  const [view, setView] = useState<AppView>(() => (getInitialPinFromUrl() ? 'arena' : 'landing'));
  const [initialPin, setInitialPin] = useState<string>(() => getInitialPinFromUrl());
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Domain datasets synced with Firestore
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [memberships, setMemberships] = useState<ClassMembership[]>([]);
  const [curriculumNodes, setCurriculumNodes] = useState<CurriculumNode[]>(SAMPLE_CURRICULUM_NODES);
  const [privateQuizzes, setPrivateQuizzes] = useState<Quiz[]>([]);
  const [sharedQuizzes, setSharedQuizzes] = useState<Quiz[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [liveRecords, setLiveRecords] = useState<LiveSessionSummary[]>([]);
  const [aiQuota, setAiQuota] = useState<AiQuotaRecord | null>(null);
  const [promoMedia, setPromoMedia] = useState<PromoMediaItem[]>(DEFAULT_PROMO_MEDIA);

  // Cross-view handoff states
  const [editingQuiz, setEditingQuiz] = useState<Quiz | null>(null);
  const [hostQuizForArena, setHostQuizForArena] = useState<Quiz | null>(null);
  const [preselectedAssignmentQuiz, setPreselectedAssignmentQuiz] = useState<Quiz | null>(null);

  // Sync theme, reduced motion, and sound engine
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    setSoundMuted(!soundEnabled);
  }, [soundEnabled]);

  // Load public promotional campaigns on startup
  useEffect(() => {
    void listPromoMedia(false)
      .then((items) => {
        if (items.length > 0) setPromoMedia(items);
      })
      .catch(() => {
        // Default EduSmart showcase remains active
      });
  }, []);

  const loadWorkspaceData = useCallback(async (profile: UserProfile) => {
    const isAdmin = profile.role === 'admin';
    const isTeacherLike = profile.role === 'teacher' || profile.role === 'admin' || profile.role === 'reviewer';

    const [
      loadedClasses,
      loadedMemberships,
      loadedCurriculum,
      loadedPrivate,
      loadedShared,
      loadedAssignments,
      loadedAttempts,
      loadedBadges,
      loadedLive,
      loadedPromo,
      cfg,
    ] = await Promise.all([
      isTeacherLike ? listTeacherClasses(profile.uid, isAdmin).catch(() => []) : Promise.resolve([]),
      listClassMemberships(profile.uid, profile.role).catch(() => []),
      listCurriculumNodes().catch(() => []),
      isTeacherLike ? listPrivateQuizzes(profile.uid).catch(() => []) : Promise.resolve([]),
      listApprovedSharedQuizzes().catch(() => []),
      listAssignments(profile).catch(() => []),
      listAttempts(profile).catch(() => []),
      listStudentBadges(profile.uid).catch(() => []),
      isTeacherLike ? listLiveSessionRecords(profile).catch(() => []) : Promise.resolve([]),
      listPromoMedia(false).catch(() => []),
      getPlatformConfig().catch(() => ({
        defaultMonthlyAiLimit: 20,
        maxStudentsPerTeacher: 50,
        maxLiveParticipants: 50,
      })),
    ]);

    setClasses(loadedClasses);
    setMemberships(loadedMemberships);
    setCurriculumNodes(loadedCurriculum.length > 0 ? loadedCurriculum : SAMPLE_CURRICULUM_NODES);
    setPrivateQuizzes(loadedPrivate);
    setSharedQuizzes(loadedShared);
    setAssignments(loadedAssignments);
    setAttempts(loadedAttempts);
    setBadges(loadedBadges);
    setLiveRecords(loadedLive);
    if (loadedPromo.length > 0) setPromoMedia(loadedPromo);

    if (isTeacherLike) {
      const quota = await getOrInitMonthlyAiQuota(profile.uid, cfg.defaultMonthlyAiLimit).catch(() => null);
      setAiQuota(quota);
    }

    // Refresh user profile document for latest XP/activeStudentCount
    const freshProfile = await getUserProfile(profile.uid).catch(() => null);
    if (freshProfile) {
      setUserProfile(freshProfile);
    }
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUserProfile(null);
        setPendingOnboardingUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const existing = await getUserProfile(fbUser.uid);
        if (existing) {
          setUserProfile(existing);
          setPendingOnboardingUser(null);
          setTheme(existing.theme || 'light');
          setSoundEnabled(existing.soundEnabled !== false);
          setReducedMotion(Boolean(existing.reducedMotion));
          setView((prev) => (prev === 'auth' || prev === 'landing' ? (initialPin ? 'arena' : 'dashboard') : prev));
          await loadWorkspaceData(existing);
        } else {
          // Check if bootstrap admin or pending onboarding
          const email = fbUser.email || '';
          if (email.toLowerCase() === 'gadmoz@gmail.com') {
            const adminProfile = await createUserProfile({
              uid: fbUser.uid,
              displayName: fbUser.displayName || 'EduQuizz Administrator',
              email,
              role: 'admin',
              school: 'EduSmart Systems',
              county: 'Nairobi',
              gradeFocus: 'Grade 7',
            });
            setUserProfile(adminProfile);
            setPendingOnboardingUser(null);
            setView('dashboard');
            await loadWorkspaceData(adminProfile);
          } else {
            setPendingOnboardingUser({
              uid: fbUser.uid,
              email,
              displayName: fbUser.displayName || email.split('@')[0] || 'EduQuizz User',
            });
            setView('auth');
          }
        }
      } catch (err) {
        console.error('[EduQuizz Auth Bootstrap]', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [initialPin, loadWorkspaceData]);

  const handleCompleteOnboarding = async (data: {
    displayName: string;
    role: UserRole;
    school: string;
    county: string;
    gradeFocus: string;
  }) => {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Authentication session expired. Please sign in again.');

    const created = await createUserProfile({
      uid: fbUser.uid,
      email: fbUser.email || '',
      displayName: data.displayName,
      role: data.role,
      school: data.school,
      county: data.county,
      gradeFocus: data.gradeFocus,
    });
    setUserProfile(created);
    setPendingOnboardingUser(null);
    setView(initialPin ? 'arena' : 'dashboard');
    await loadWorkspaceData(created);
  };

  const handleToggleTheme = () => {
    const next: 'light' | 'dark' = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (userProfile) {
      setUserProfile({ ...userProfile, theme: next });
      void updateUserPreferences(userProfile.uid, { theme: next }).catch(() => {});
    }
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (userProfile) {
      setUserProfile({ ...userProfile, soundEnabled: next });
      void updateUserPreferences(userProfile.uid, { soundEnabled: next }).catch(() => {});
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUserProfile(null);
    setPendingOnboardingUser(null);
    setMobileMenuOpen(false);
    setView('landing');
  };

  const handleJoinPin = (pin: string) => {
    setInitialPin(pin.replace(/\D/g, '').slice(0, 6));
    setHostQuizForArena(null);
    setView('arena');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#171226] dark:text-white">
        <EduQuizzMark size={40} />
        <p className="text-sm font-medium text-[#5C5375] dark:text-[#A99FC4]">
          Loading EduQuizz by EduSmart Systems...
        </p>
      </div>
    );
  }

  // Suspended account guard
  if (userProfile && userProfile.status === 'suspended') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAF9FC] dark:bg-[#0D0B14]">
        <Card className="max-w-md w-full text-center">
          <EduQuizzMark size={36} />
          <h1 className="mt-4 text-xl font-bold font-display text-[#171226] dark:text-white">
            Account Suspended
          </h1>
          <p className="mt-2 text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Your EduQuizz account is currently suspended by a platform administrator. Contact your school coordinator or EduSmart Systems support for assistance.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="outline" onClick={() => void handleSignOut()}>
              Sign Out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Public Landing Page
  if (view === 'landing') {
    return (
      <LandingPage
        userProfile={userProfile}
        promoMedia={promoMedia}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenAuth={() => setView('auth')}
        onJoinPin={handleJoinPin}
        onEnterWorkspace={() => setView('dashboard')}
      />
    );
  }

  // Auth / Onboarding Page
  if (view === 'auth' || (!userProfile && view !== 'arena')) {
    return (
      <AuthPage
        onBack={() => setView('landing')}
        onJoinAsGuest={handleJoinPin}
        pendingOnboardingUser={pendingOnboardingUser}
        onCompleteOnboarding={handleCompleteOnboarding}
      />
    );
  }

  // Guest Live Arena (unauthenticated PIN participant — isolated from workspace)
  if (!userProfile && view === 'arena') {
    return (
      <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] px-4 py-6 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <LiveArenaView
            user={null}
            quizzes={[]}
            initialPin={initialPin}
            reducedMotion={reducedMotion}
            onLeaveGuestArena={() => {
              setInitialPin('');
              setView('landing');
            }}
          />
        </div>
      </div>
    );
  }

  // Authenticated Workspace Shell
  const activeUser = userProfile!;
  const isTeacherOrAdmin = activeUser.role === 'teacher' || activeUser.role === 'admin' || activeUser.role === 'reviewer';
  const canAccessAdmin = activeUser.role === 'admin' || activeUser.role === 'reviewer';

  const navItems: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'classes', label: activeUser.role === 'student' ? 'My Classes' : 'Classes', icon: Users },
    ...(isTeacherOrAdmin
      ? [
          { id: 'library' as AppView, label: 'Quiz Library', icon: BookOpen },
          { id: 'creator' as AppView, label: 'Quiz Studio', icon: PlusCircle },
        ]
      : []),
    { id: 'arena', label: 'Live Arena', icon: Radio },
    { id: 'assignments', label: 'Assignments', icon: ClipboardCheck },
    { id: 'reports', label: 'Reports & XP', icon: BarChart3 },
    ...(canAccessAdmin ? [{ id: 'admin' as AppView, label: 'Admin', icon: Shield }] : []),
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const allHostableQuizzes = [...privateQuizzes, ...sharedQuizzes];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#171226] dark:text-[#F5F3FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[#E9E4F2] dark:border-[#241D3A] bg-white dark:bg-[#130F21] p-4 no-print">
        <button
          type="button"
          onClick={() => setView('dashboard')}
          className="flex items-center gap-2.5 px-2 py-1.5 text-left cursor-pointer"
        >
          <EduQuizzMark size={30} />
          <div className="min-w-0">
            <span className="block text-base font-bold font-display tracking-tight text-[#171226] dark:text-white">
              EduQuizz
            </span>
            <span className="block text-[11px] text-[#6B6285] dark:text-[#988EB5] truncate">
              by EduSmart Systems
            </span>
          </div>
        </button>

        <nav className="mt-6 flex-1 space-y-1" aria-label="Main workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'creator') setEditingQuiz(null);
                  setView(item.id);
                }}
                className={`w-full min-h-[42px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#F3EFFB] dark:bg-[#241D3A] text-[#6D28D9] dark:text-[#DDD6FE]'
                    : 'text-[#52496B] dark:text-[#ADA3C9] hover:bg-[#FAF9FC] dark:hover:bg-[#1C1630]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[#EFEAF8] dark:border-[#241D3A] space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle color theme"
              className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F3EFFB] dark:bg-[#241D3A] text-xs font-medium text-[#4C1D95] dark:text-[#DDD6FE] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label="Toggle sound effects"
              className="min-h-[38px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#F3EFFB] dark:bg-[#241D3A] text-[#4C1D95] dark:text-[#DDD6FE] cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#171226] dark:text-white truncate">
                {activeUser.displayName}
              </p>
              <p className="text-[11px] text-[#6B6285] dark:text-[#988EB5] capitalize truncate">
                {activeUser.role} · Lvl {activeUser.level}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#5C5375] dark:text-[#A99FC4] hover:bg-[#FEF2F2] hover:text-[#DC2626] dark:hover:bg-[#3B1220] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header (strictly <= 56px height) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-white/95 dark:bg-[#130F21]/95 backdrop-blur-sm border-b border-[#E9E4F2] dark:border-[#241D3A] no-print">
        <button
          type="button"
          onClick={() => setView('dashboard')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <EduQuizzMark size={26} />
          <span className="font-bold font-display text-base text-[#171226] dark:text-white">EduQuizz</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Toggle theme"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#52496B] dark:text-[#CFC7E6]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#171226] dark:text-white"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-down Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-14 bottom-0 z-40 bg-white dark:bg-[#130F21] p-4 overflow-y-auto no-print">
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'creator') setEditingQuiz(null);
                    setView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[46px] flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium ${
                    active
                      ? 'bg-[#F3EFFB] dark:bg-[#241D3A] text-[#6D28D9] dark:text-[#DDD6FE]'
                      : 'text-[#52496B] dark:text-[#ADA3C9]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 pt-4 border-t border-[#EFEAF8] dark:border-[#241D3A] flex items-center justify-between">
            <button
              type="button"
              onClick={handleToggleSound}
              className="min-h-[44px] px-4 rounded-xl bg-[#F3EFFB] dark:bg-[#241D3A] text-sm font-medium inline-flex items-center gap-2"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {soundEnabled ? 'Sound On' : 'Muted'}
            </button>
            <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
              <LogOut className="w-4 h-4" />
              Sign Out
            </Button>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
        {view === 'dashboard' && (
          <DashboardView
            user={activeUser}
            classes={classes}
            privateQuizzes={privateQuizzes}
            assignments={assignments}
            attempts={attempts}
            badges={badges}
            liveRecords={liveRecords}
            aiQuota={aiQuota}
            promoMedia={promoMedia}
            onNavigate={setView}
            onStartNewQuiz={() => {
              setEditingQuiz(null);
              setView('creator');
            }}
            onHostQuiz={(quiz) => {
              setHostQuizForArena(quiz);
              setView('arena');
            }}
          />
        )}

        {view === 'classes' && (
          <ClassesView
            user={activeUser}
            classes={classes}
            memberships={memberships}
            onRefresh={() => loadWorkspaceData(activeUser)}
          />
        )}

        {view === 'library' && (
          <QuizLibraryView
            user={activeUser}
            privateQuizzes={privateQuizzes}
            sharedQuizzes={sharedQuizzes}
            onEditQuiz={(quiz) => {
              setEditingQuiz(quiz);
              setView('creator');
            }}
            onCreateNew={() => {
              setEditingQuiz(null);
              setView('creator');
            }}
            onHostLive={(quiz) => {
              setHostQuizForArena(quiz);
              setView('arena');
            }}
            onAssignQuiz={(quiz) => {
              setPreselectedAssignmentQuiz(quiz);
              setView('assignments');
            }}
            onRefresh={() => loadWorkspaceData(activeUser)}
          />
        )}

        {view === 'creator' && (
          <QuizCreatorView
            user={activeUser}
            editingQuiz={editingQuiz}
            curriculumNodes={curriculumNodes}
            aiQuota={aiQuota}
            onSaved={async () => {
              setEditingQuiz(null);
              await loadWorkspaceData(activeUser);
              setView('library');
            }}
            onQuotaUpdated={setAiQuota}
          />
        )}

        {view === 'arena' && (
          <LiveArenaView
            user={activeUser}
            quizzes={allHostableQuizzes}
            initialPin={initialPin}
            initialHostQuiz={hostQuizForArena}
            reducedMotion={reducedMotion}
          />
        )}

        {view === 'assignments' && (
          <AssignmentsView
            user={activeUser}
            classes={classes}
            memberships={memberships}
            quizzes={allHostableQuizzes}
            assignments={assignments}
            attempts={attempts}
            preselectedQuiz={preselectedAssignmentQuiz}
            onRefresh={() => loadWorkspaceData(activeUser)}
          />
        )}

        {view === 'reports' && (
          <ReportsView
            user={activeUser}
            classes={classes}
            memberships={memberships}
            assignments={assignments}
            attempts={attempts}
            badges={badges}
            liveRecords={liveRecords}
          />
        )}

        {view === 'admin' && (
          <AdminConsoleView
            user={activeUser}
            classes={classes}
            curriculumNodes={curriculumNodes}
            liveRecords={liveRecords}
            onRefreshGlobal={() => loadWorkspaceData(activeUser)}
          />
        )}

        {view === 'profile' && (
          <ProfileSettingsView
            user={activeUser}
            attempts={attempts}
            badges={badges}
            onProfileUpdated={(updated) => {
              setUserProfile(updated);
              setTheme(updated.theme);
              setSoundEnabled(updated.soundEnabled);
              setReducedMotion(updated.reducedMotion);
            }}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EduQuizzAppShell />
    </ErrorBoundary>
  );
}
