import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareQuote,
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
import {
  fetchCurrentUser,
  logoutAccount,
  onSessionTokenChange,
} from './lib/authSession.ts';
import { setSoundMuted } from './lib/soundEngine.ts';
import {
  getOrInitMonthlyAiQuota,
  getPlatformConfig,
  getUnreadContactEnquiriesCount,
  getUserProfile,
  listApprovedSharedQuizzes,
  listAssignments,
  listAttempts,
  listClassMemberships,
  listCmsPosts,
  listCurriculumNodes,
  listLiveSessionRecords,
  listPrivateQuizzes,
  listPromoMedia,
  listPublicMediaShowcase,
  listSiteSections,
  listStudentBadges,
  listTeacherClasses,
  lookupAnonymousQaByCode,
  lookupSharedAssignmentByPin,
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
  CmsPost,
  CurriculumNode,
  LiveSessionSummary,
  MediaUploadItem,
  PromoMediaItem,
  Quiz,
  SiteSectionItem,
  TeacherClass,
  UserProfile,
} from './types/eduquizz.ts';
import { Button, Card, EduQuizzMark, ErrorBoundary } from './components/ui/DesignSystem.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardView } from './pages/DashboardView.tsx';
import { ClassesView } from './pages/ClassesView.tsx';
import { QuizLibraryView } from './pages/QuizLibraryView.tsx';
import { QuizCreatorView } from './pages/QuizCreatorView.tsx';
import { LiveArenaView } from './pages/LiveArenaView.tsx';
import { AnonymousQaView } from './pages/AnonymousQaView.tsx';
import { AssignmentsView } from './pages/AssignmentsView.tsx';
import { ReportsView } from './pages/ReportsView.tsx';
import { AdminConsoleView } from './pages/AdminConsoleView.tsx';
import { ProfileSettingsView } from './pages/ProfileSettingsView.tsx';
import { SharedAssignmentRunner } from './components/SharedAssignmentRunner.tsx';
import {
  PWAInstallButton,
  PWAInstallInvitation,
  PWASystemBanners,
} from './components/PWAExperience.tsx';

function getInitialPinFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('pin') || '').replace(/\D/g, '').slice(0, 6);
}

function getInitialAssignPinFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('assignPin') || '').replace(/\D/g, '').slice(0, 6);
}

function getInitialAnonCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('anonCode') || '').replace(/\D/g, '').slice(0, 6);
}

function EduQuizzAppShell({
  onShellStateChange,
}: {
  onShellStateChange: (state: { isLiveArena: boolean; suppressInstallInvite: boolean }) => void;
}) {
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [view, setView] = useState<AppView>(() => (getInitialPinFromUrl() ? 'arena' : 'landing'));
  const [initialPin, setInitialPin] = useState<string>(() => getInitialPinFromUrl());
  const [sharedAssignPin, setSharedAssignPin] = useState<string>(() => getInitialAssignPinFromUrl());
  const [anonJoinCode, setAnonJoinCode] = useState<string>(() => getInitialAnonCodeFromUrl());
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Domain datasets synced with TalkSasa database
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
  const [uploadedMedia, setUploadedMedia] = useState<MediaUploadItem[]>([]);
  const [siteSections, setSiteSections] = useState<SiteSectionItem[]>([]);
  const [cmsPosts, setCmsPosts] = useState<CmsPost[]>([]);

  // Cross-view handoff states
  const [editingQuiz, setEditingQuiz] = useState<Quiz | null>(null);
  const [hostQuizForArena, setHostQuizForArena] = useState<Quiz | null>(null);
  const [preselectedAssignmentQuiz, setPreselectedAssignmentQuiz] = useState<Quiz | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<'overview' | 'notifications'>('overview');
  const [unreadEnquiriesCount, setUnreadEnquiriesCount] = useState(0);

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

  useEffect(() => {
    onShellStateChange({
      isLiveArena: view === 'arena',
      suppressInstallInvite: !authReady || view === 'arena' || view === 'auth',
    });
  }, [authReady, view, onShellStateChange]);

  // Load public promotional campaigns, curriculum, sections, and posts on startup
  useEffect(() => {
    void listPromoMedia(false)
      .then((items) => {
        if (items.length > 0) setPromoMedia(items);
      })
      .catch(() => {
        // Default EduSmart showcase remains active
      });
    void listCurriculumNodes()
      .then((nodes) => {
        if (nodes.length > 0) setCurriculumNodes(nodes);
      })
      .catch(() => {});
    void listSiteSections(false)
      .then((sections) => setSiteSections(sections))
      .catch(() => {});
    void listCmsPosts(false)
      .then((posts) => setCmsPosts(posts))
      .catch(() => {});
    void listPublicMediaShowcase()
      .then((media) => setUploadedMedia(media))
      .catch(() => {});
  }, []);

  // Keep Superadmin unread enquiry notification badge updated automatically
  useEffect(() => {
    if (userProfile?.role !== 'admin') return;
    const refreshCount = () => {
      void getUnreadContactEnquiriesCount()
        .then((count) => setUnreadEnquiriesCount(count))
        .catch((error: unknown) => console.error('[Notifications] Unable to refresh unread count:', error));
    };
    const intervalId = window.setInterval(refreshCount, 30_000);
    return () => window.clearInterval(intervalId);
  }, [userProfile?.role]);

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
      loadedUploadedMedia,
      loadedSections,
      loadedPosts,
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
      listPublicMediaShowcase().catch(() => []),
      listSiteSections(false).catch(() => []),
      listCmsPosts(false).catch(() => []),
      getPlatformConfig().catch(() => ({
        defaultMonthlyAiLimit: 20,
        maxStudentsPerTeacher: 200,
        maxLiveParticipants: 200,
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
    setUploadedMedia(loadedUploadedMedia);
    setSiteSections(loadedSections);
    setCmsPosts(loadedPosts);

    if (isTeacherLike) {
      const quota = await getOrInitMonthlyAiQuota(profile.uid, cfg.defaultMonthlyAiLimit).catch(() => null);
      setAiQuota(quota);
    }

    if (isAdmin) {
      try {
        setUnreadEnquiriesCount(await getUnreadContactEnquiriesCount());
      } catch (error) {
        console.error('[Notifications] Unable to load unread count:', error);
      }
    } else {
      setUnreadEnquiriesCount(0);
    }

    // Refresh user profile record for latest XP / activeStudentCount
    const freshProfile = await getUserProfile(profile.uid).catch(() => null);
    if (freshProfile) {
      setUserProfile(freshProfile);
    }
  }, []);

  // Initialize TalkSasa in-memory auth session listener
  useEffect(() => {
    let active = true;
    void fetchCurrentUser()
      .then(async (user) => {
        if (!active) return;
        if (user) {
          setUserProfile(user);
          setTheme(user.theme || 'light');
          setSoundEnabled(user.soundEnabled !== false);
          setReducedMotion(Boolean(user.reducedMotion));
          await loadWorkspaceData(user);
        }
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    const unsubscribe = onSessionTokenChange((token) => {
      if (!token) {
        setUserProfile(null);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadWorkspaceData]);

  const handleAuthenticated = useCallback(
    async (user: UserProfile) => {
      setUserProfile(user);
      setTheme(user.theme || 'light');
      setSoundEnabled(user.soundEnabled !== false);
      setReducedMotion(Boolean(user.reducedMotion));
      setView(initialPin ? 'arena' : 'dashboard');
      await loadWorkspaceData(user);
    },
    [initialPin, loadWorkspaceData]
  );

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
    await logoutAccount();
    setUserProfile(null);
    setMobileMenuOpen(false);
    setView('landing');
  };

  const handleJoinPin = async (pin: string) => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    if (clean.length >= 4) {
      try {
        await lookupAnonymousQaByCode(clean);
        setAnonJoinCode(clean);
        return;
      } catch {
        // Not an anonymous Q&A code — check shared assigned quiz next
      }
      try {
        await lookupSharedAssignmentByPin(clean);
        setSharedAssignPin(clean);
        return;
      } catch {
        // Not a shared assigned quiz PIN — route to Live Arena instead
      }
    }
    setInitialPin(clean);
    setHostQuizForArena(null);
    setView('arena');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen eduquiz-canvas-bg flex flex-col items-center justify-center gap-3 text-[#171226] dark:text-white">
        <EduQuizzMark size={40} />
        <p className="text-sm font-medium text-[#5C5375] dark:text-[#A99FC4]">
          Loading EduQuiz by EduSmart Systems...
        </p>
      </div>
    );
  }

  // Suspended account guard
  if (userProfile && userProfile.status === 'suspended') {
    return (
      <div className="min-h-screen eduquiz-canvas-bg flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center">
          <EduQuizzMark size={36} />
          <h1 className="mt-4 text-xl font-bold font-display text-[#171226] dark:text-white">
            Account Suspended
          </h1>
          <p className="mt-2 text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Your EduQuiz account is currently suspended by a platform administrator. Contact your school coordinator or EduSmart Systems support for assistance.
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

  // Direct Zero-Name Anonymous Q&A Runner (via ?anonCode= link, QR scan, or 6-digit code)
  if (anonJoinCode) {
    return (
      <AnonymousQaView
        user={userProfile}
        initialCode={anonJoinCode}
        standalone
        onExitStandalone={() => {
          setAnonJoinCode('');
          if (typeof window !== 'undefined' && window.location.search.includes('anonCode=')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('anonCode');
            window.history.replaceState({}, '', url.pathname + url.search);
          }
          setView(userProfile ? 'anonymous_qa' : 'landing');
        }}
      />
    );
  }

  // Direct Shared Assigned Quiz Runner (via ?assignPin= link or synced 6-digit PIN)
  if (sharedAssignPin) {
    return (
      <SharedAssignmentRunner
        initialPin={sharedAssignPin}
        user={userProfile}
        onSubmitted={userProfile ? () => loadWorkspaceData(userProfile) : undefined}
        onExit={() => {
          setSharedAssignPin('');
          if (typeof window !== 'undefined' && window.location.search.includes('assignPin=')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('assignPin');
            window.history.replaceState({}, '', url.pathname + url.search);
          }
          setView(userProfile ? 'assignments' : 'landing');
        }}
      />
    );
  }

  // Public Landing Page
  if (view === 'landing') {
    return (
      <LandingPage
        userProfile={userProfile}
        promoMedia={promoMedia}
        uploadedMedia={uploadedMedia}
        siteSections={siteSections}
        cmsPosts={cmsPosts}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenAuth={() => setView('auth')}
        onJoinPin={(pin) => {
          void handleJoinPin(pin);
        }}
        onEnterWorkspace={() => setView('dashboard')}
      />
    );
  }

  // Auth Page
  if (view === 'auth' || (!userProfile && view !== 'arena')) {
    return (
      <AuthPage
        onBack={() => setView('landing')}
        onJoinAsGuest={handleJoinPin}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  // Guest Live Arena (unauthenticated PIN participant — isolated from workspace)
  if (!userProfile && view === 'arena') {
    return (
      <div className="min-h-screen eduquiz-canvas-bg px-4 py-6 sm:px-6 lg:px-8">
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
    { id: 'anonymous_qa', label: 'Anonymous Q&A', icon: MessageSquareQuote },
    { id: 'assignments', label: 'Assignments', icon: ClipboardCheck },
    { id: 'reports', label: 'Reports & XP', icon: BarChart3 },
    ...(canAccessAdmin ? [{ id: 'admin' as AppView, label: 'Admin', icon: Shield }] : []),
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const allHostableQuizzes = [...privateQuizzes, ...sharedQuizzes];

  return (
    <div className="min-h-screen eduquiz-canvas-bg flex flex-col lg:flex-row text-[#171226] dark:text-[#F5F3FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[#DDD4F2] dark:border-[#342B54] bg-white/85 dark:bg-[#19122E]/90 backdrop-blur-md p-4 no-print">
        <button
          type="button"
          onClick={() => setView('dashboard')}
          aria-label="EduQuiz — A product of Gadsa Systems"
          className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#5B21B6] dark:bg-[#3B0764] border border-[#7C3AED] dark:border-[#6D28D9] text-left cursor-pointer shadow-xs"
        >
          <img
            src="/assets/aistudio/eduquiz_logo_b1d591b5.jpeg"
            alt="EduQuiz — Gamify. Learn. Compete. Excel. By Gadsa Systems"
            className="h-10 w-auto object-contain rounded-xl bg-white px-1.5 py-0.5 border border-white/30 shrink-0"
          />
          <div className="min-w-0 leading-tight">
            <span className="block text-sm font-extrabold font-display tracking-wide footer-text-3d truncate">
              EduQuiz
            </span>
            <span className="block text-[10px] font-semibold tracking-wide footer-text-3d truncate">
              A product of Gadsa Systems
            </span>
          </div>
        </button>

        {activeUser.role === 'admin' && (
          <button
            type="button"
            onClick={() => {
              setAdminInitialTab('notifications');
              setView('admin');
            }}
            className={`mt-4 w-full min-h-[42px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold border border-b-[3px] transition-all duration-150 cursor-pointer hover:-translate-y-0.5 active:translate-y-[1px] ${
              unreadEnquiriesCount > 0
                ? 'bg-[#FFF1E0] text-[#7C2D12] border-[#FDBA74] border-b-[#F59E0B] dark:bg-[#3D2414] dark:text-[#FFF7ED] dark:border-[#7D4722]'
                : 'bg-[#F3EEFF] text-[#4C1D95] border-[#C4B5FD] border-b-[#8B5CF6] dark:bg-[#231942] dark:text-[#EDE9FE] dark:border-[#4C1D95]'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Bell className="w-4 h-4 shrink-0" />
              <span className="truncate">Notifications</span>
            </span>
            <span
              className={`inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-full text-xs font-bold tabular-nums ${
                unreadEnquiriesCount > 0
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-white/80 dark:bg-black/30 text-[#5B21B6] dark:text-[#DDD6FE]'
              }`}
            >
              {unreadEnquiriesCount}
            </span>
          </button>
        )}

        <nav className="mt-4 flex-1 space-y-2" aria-label="Main workspace navigation">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = view === item.id;
            const activeTints = [
              'bg-[#EAE0FF] text-[#3B0764] border-[#C4B5FD] border-b-[#8B5CF6] dark:bg-[#3B2173] dark:text-[#F5F3FF] dark:border-[#6D28D9]',
              'bg-[#E0F2FE] text-[#0C4A6E] border-[#7DD3FC] border-b-[#0EA5E9] dark:bg-[#12334F] dark:text-[#F0F9FF] dark:border-[#245C8A]',
              'bg-[#DCFCE7] text-[#064E3B] border-[#86EFAC] border-b-[#10B981] dark:bg-[#113D31] dark:text-[#ECFDF5] dark:border-[#1E6B56]',
              'bg-[#FFF1E0] text-[#7C2D12] border-[#FDBA74] border-b-[#F59E0B] dark:bg-[#3D2414] dark:text-[#FFF7ED] dark:border-[#7D4722]',
              'bg-[#FFE4EE] text-[#831843] border-[#F9A8D4] border-b-[#EC4899] dark:bg-[#47162A] dark:text-[#FFF1F2] dark:border-[#8C2D55]',
            ];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'creator') setEditingQuiz(null);
                  if (item.id === 'admin') setAdminInitialTab('overview');
                  setView(item.id);
                }}
                className={`w-full min-h-[42px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold border border-b-[3px] transition-all duration-150 whitespace-nowrap hover:-translate-y-0.5 active:translate-y-[1px] cursor-pointer ${
                  active
                    ? `${activeTints[idx % activeTints.length]} shadow-[0_6px_14px_-8px_rgba(76,29,149,0.3)]`
                    : 'bg-[#FAF8FF] dark:bg-[#1A152C] border-[#E6DDF7] dark:border-[#2C2447] border-b-[#D4C7EF] dark:border-b-[#0B0816] text-[#3C3357] dark:text-[#CFC7E6] hover:bg-[#F3EEFF] dark:hover:bg-[#231B3C]'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'admin' && activeUser.role === 'admin' && unreadEnquiriesCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#DC2626] text-white text-[11px] font-bold tabular-nums">
                    {unreadEnquiriesCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[#EFEAF8] dark:border-[#241D3A] space-y-3">
          <PWAInstallButton compact className="w-full" />
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle color theme"
              className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#FEF9C3] hover:bg-[#FEF08A] text-[#5C4104] dark:bg-[#3A3010] dark:text-[#FEFCE8] border border-[#FDE047] dark:border-[#7A641D] border-b-[3px] border-b-[#EAB308] text-xs font-semibold transition-all duration-150 hover:-translate-y-0.5 active:translate-y-[1px] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label="Toggle sound effects"
              className="min-h-[38px] min-w-[42px] inline-flex items-center justify-center rounded-2xl bg-[#E0F2FE] hover:bg-[#CBE9FD] text-[#0C4A6E] dark:bg-[#12334F] dark:text-[#F0F9FF] border border-[#7DD3FC] dark:border-[#245C8A] border-b-[3px] border-b-[#0EA5E9] transition-all duration-150 hover:-translate-y-0.5 active:translate-y-[1px] cursor-pointer"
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
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl bg-[#FFE4EE] hover:bg-[#FFD0E2] text-[#831843] dark:bg-[#47162A] dark:text-[#FFF1F2] border border-[#F9A8D4] dark:border-[#8C2D55] border-b-[3px] border-b-[#EC4899] transition-all duration-150 hover:-translate-y-0.5 active:translate-y-[1px] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Purple Header (strictly <= 56px height) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-[#5B21B6] dark:bg-[#3B0764] border-b border-[#7C3AED] dark:border-[#6D28D9] text-white no-print">
        <button
          type="button"
          onClick={() => setView('dashboard')}
          aria-label="EduQuiz — A product of Gadsa Systems"
          className="flex items-center gap-2.5 cursor-pointer min-w-0"
        >
          <img
            src="/assets/aistudio/eduquiz_logo_b1d591b5.jpeg"
            alt="EduQuiz — Gamify. Learn. Compete. Excel. By Gadsa Systems"
            className="h-9 w-auto object-contain rounded-lg bg-white px-1.5 py-0.5 border border-white/30 shrink-0"
          />
          <span className="leading-tight text-left min-w-0">
            <span className="block font-display font-extrabold text-sm tracking-wide footer-text-3d truncate">
              EduQuiz
            </span>
            <span className="block text-[10px] font-semibold tracking-wide footer-text-3d truncate">
              A product of Gadsa Systems
            </span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeUser.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                setAdminInitialTab('notifications');
                setView('admin');
                setMobileMenuOpen(false);
              }}
              aria-label={`Superadmin notifications (${unreadEnquiriesCount} unread)`}
              className="relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-white/95 hover:text-white cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadEnquiriesCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadEnquiriesCount > 99 ? '99+' : unreadEnquiriesCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Toggle theme"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-white/90 hover:text-white"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-white"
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

          <div className="mt-6 pt-4 border-t border-[#EFEAF8] dark:border-[#241D3A] space-y-3">
            <PWAInstallButton compact className="w-full" />
            <div className="flex items-center justify-between">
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
            uploadedMedia={uploadedMedia}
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

        {view === 'anonymous_qa' && (
          <AnonymousQaView user={activeUser} />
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
            initialTab={adminInitialTab}
            onUnreadEnquiriesChange={setUnreadEnquiriesCount}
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
  const [shellState, setShellState] = useState({
    isLiveArena: false,
    suppressInstallInvite: true,
  });

  const handleShellStateChange = useCallback(
    (next: { isLiveArena: boolean; suppressInstallInvite: boolean }) => {
      setShellState((prev) =>
        prev.isLiveArena === next.isLiveArena &&
        prev.suppressInstallInvite === next.suppressInstallInvite
          ? prev
          : next
      );
    },
    []
  );

  return (
    <ErrorBoundary>
      <EduQuizzAppShell onShellStateChange={handleShellStateChange} />
      <PWAInstallInvitation suppress={shellState.suppressInstallInvite} />
      <PWASystemBanners isLiveArenaActive={shellState.isLiveArena} />
    </ErrorBoundary>
  );
}
