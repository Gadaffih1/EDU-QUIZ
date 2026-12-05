import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Edit3,
  Megaphone,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Upload,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AuditLogEntry,
  CmsPost,
  ContactEnquiry,
  ContentCategory,
  CurriculumNode,
  GradeBand,
  LiveSessionSummary,
  MediaUploadItem,
  PlatformConfig,
  PromoMediaItem,
  Quiz,
  SiteSectionItem,
  SuperadminCapabilities,
  TeacherClass,
  UserProfile,
  UserRole,
} from '../types/eduquizz.ts';
import { KENYAN_CBC_GRADES, KENYAN_LEARNING_AREAS } from '../data/sampleData.ts';
import {
  adminCreateUser,
  adminDeleteUser,
  adminEditUser,
  adminUpdateUserRoleOrStatus,
  deletePromoMediaItem,
  getAuthHeaders,
  getPlatformConfig,
  getSuperadminCapabilities,
  listAllUsersForAdmin,
  listAuditLogs,
  listCmsPosts,
  listContactEnquiriesForAdmin,
  listContentCategories,
  listMediaUploads,
  listPendingReviewQuizzes,
  listPromoMedia,
  listSiteSections,
  moderateSharedQuiz,
  saveCurriculumNode,
  savePlatformConfig,
  savePromoMediaItem,
} from '../lib/firestoreService.ts';
import {
  Button,
  Card,
  EmptyState,
  NoticeBanner,
  SegmentedControl,
  StatMetric,
} from '../components/ui/DesignSystem.tsx';
import { EduSmartPromoSection } from '../components/EduSmartPromoSection.tsx';
import {
  AdminMediaUploadsPanel,
  AdminPostsCategoriesPanel,
  AdminSectionsPanel,
} from '../components/AdminCmsTabs.tsx';
import { AdminNotificationsPanel } from '../components/AdminNotificationsPanel.tsx';

type AdminTab =
  | 'overview'
  | 'notifications'
  | 'sections'
  | 'cms'
  | 'uploads'
  | 'users'
  | 'moderation'
  | 'curriculum'
  | 'quotas'
  | 'promo'
  | 'audit';

interface ActiveLiveMonitorRow {
  pin: string;
  quizTitle: string;
  hostName: string;
  mode: string;
  phase: string;
  participantCount: number;
  createdAt: number;
}

export function AdminConsoleView({
  user,
  classes,
  curriculumNodes,
  liveRecords,
  initialTab,
  onUnreadEnquiriesChange,
  onRefreshGlobal,
}: {
  user: UserProfile;
  classes: TeacherClass[];
  curriculumNodes: CurriculumNode[];
  liveRecords: LiveSessionSummary[];
  initialTab?: 'overview' | 'notifications';
  onUnreadEnquiriesChange?: (count: number) => void;
  onRefreshGlobal: () => Promise<void>;
}) {
  const isFullAdmin = user.role === 'admin';
  const isReviewer = user.role === 'reviewer';

  const [tab, setTab] = useState<AdminTab>(
    isFullAdmin ? initialTab || 'overview' : 'moderation'
  );
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [pendingQuizzes, setPendingQuizzes] = useState<Quiz[]>([]);
  const [promoItems, setPromoItems] = useState<PromoMediaItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [activeLiveSessions, setActiveLiveSessions] = useState<ActiveLiveMonitorRow[]>([]);
  const [siteSections, setSiteSections] = useState<SiteSectionItem[]>([]);
  const [categories, setCategories] = useState<ContentCategory[]>([]);
  const [cmsPosts, setCmsPosts] = useState<CmsPost[]>([]);
  const [mediaUploads, setMediaUploads] = useState<MediaUploadItem[]>([]);
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [unreadEnquiriesCount, setUnreadEnquiriesCount] = useState(0);
  const [enquiriesError, setEnquiriesError] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<SuperadminCapabilities | null>(null);
  const [config, setConfig] = useState<PlatformConfig>({
    defaultMonthlyAiLimit: 20,
    maxStudentsPerTeacher: 200,
    maxLiveParticipants: 200,
    maintenanceMode: false,
  });

  const [loading, setLoading] = useState(false);
  const [exportingSql, setExportingSql] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'error'; message: string } | null>(null);

  // Moderation notes map
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});

  // User search filter & Add/Edit form state
  const [userQuery, setUserQuery] = useState('');
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUserUid, setEditingUserUid] = useState<string | null>(null);
  const [userFormName, setUserFormName] = useState('');
  const [userFormEmail, setUserFormEmail] = useState('');
  const [userFormPassword, setUserFormPassword] = useState('');
  const [userFormRole, setUserFormRole] = useState<UserRole>('teacher');
  const [userFormStatus, setUserFormStatus] = useState<'active' | 'suspended'>('active');
  const [userFormSchool, setUserFormSchool] = useState('');
  const [userFormCounty, setUserFormCounty] = useState('Nairobi');
  const [userFormGrade, setUserFormGrade] = useState('Grade 7');

  // Curriculum editor & bulk importer state
  const [cbcGrade, setCbcGrade] = useState('Grade 7');
  const [cbcArea, setCbcArea] = useState('Integrated Science');
  const [cbcStrand, setCbcStrand] = useState('');
  const [cbcSubStrand, setCbcSubStrand] = useState('');
  const [cbcOutcome, setCbcOutcome] = useState('');
  const [cbcStatus, setCbcStatus] = useState<'verified' | 'draft'>('verified');
  const [cbcSourceNote, setCbcSourceNote] = useState('KICD CBC Curriculum Design');
  const [bulkJson, setBulkJson] = useState('');

  // Promo editor state
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoType, setPromoType] = useState<PromoMediaItem['type']>('slide');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoSubtitle, setPromoSubtitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoMediaUrl, setPromoMediaUrl] = useState('');
  const [promoDestUrl, setPromoDestUrl] = useState('https://edusmart.co.ke');
  const [promoCta, setPromoCta] = useState('Learn More');
  const [promoOrder, setPromoOrder] = useState(1);
  const [promoStart, setPromoStart] = useState('');
  const [promoEnd, setPromoEnd] = useState('');
  const [showPromoPreview, setShowPromoPreview] = useState(false);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const pending = await listPendingReviewQuizzes();
      setPendingQuizzes(pending);

      if (isFullAdmin) {
        const [
          allUsers,
          promos,
          logs,
          cfg,
          sectionsData,
          catsData,
          postsData,
          uploadsData,
          capsData,
          enquiriesData,
        ] = await Promise.all([
          listAllUsersForAdmin(),
          listPromoMedia(true),
          listAuditLogs().catch(() => [] as AuditLogEntry[]),
          getPlatformConfig(),
          listSiteSections(true).catch(() => [] as SiteSectionItem[]),
          listContentCategories(true).catch(() => [] as ContentCategory[]),
          listCmsPosts(true).catch(() => [] as CmsPost[]),
          listMediaUploads().catch(() => [] as MediaUploadItem[]),
          getSuperadminCapabilities().catch(() => null),
          listContactEnquiriesForAdmin().then(
            (data) => ({ data, error: null }),
            (error: unknown) => ({
              data: null,
              error: error instanceof Error ? error.message : 'Unable to load enquiry notifications.',
            })
          ),
        ]);
        setUsersList(allUsers);
        setPromoItems(promos);
        setAuditLogs(logs);
        setConfig(cfg);
        setSiteSections(sectionsData);
        setCategories(catsData);
        setCmsPosts(postsData);
        setMediaUploads(uploadsData);
        setCapabilities(capsData);
        setEnquiriesError(enquiriesData.error);
        if (enquiriesData.data) {
          setEnquiries(enquiriesData.data.enquiries);
          setUnreadEnquiriesCount(enquiriesData.data.unreadCount);
          onUnreadEnquiriesChange?.(enquiriesData.data.unreadCount);
        }

        // Fetch live arena monitor from Express server
        try {
          const headers = await getAuthHeaders();
          const res = await fetch('/api/live/admin/active', { headers });
          if (res.ok) {
            const data = await res.json();
            setActiveLiveSessions(Array.isArray(data.sessions) ? data.sessions : []);
          }
        } catch {
          // Non-blocking monitor refresh
        }
      }
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to load administrative records.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullAdmin]);

  useEffect(() => {
    if (isFullAdmin && initialTab) {
      setTab(initialTab);
    }
  }, [isFullAdmin, initialTab]);

  useEffect(() => {
    if (!isFullAdmin || tab !== 'notifications') return;
    let active = true;
    const refresh = () => {
      void listContactEnquiriesForAdmin().then((data) => {
        if (!active) return;
        setEnquiries(data.enquiries);
        setUnreadEnquiriesCount(data.unreadCount);
        onUnreadEnquiriesChange?.(data.unreadCount);
        setEnquiriesError(null);
      }).catch((error: unknown) => {
        if (active) setEnquiriesError(error instanceof Error ? error.message : 'Unable to load enquiry notifications.');
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [isFullAdmin, tab, onUnreadEnquiriesChange]);

  if (!isFullAdmin && !isReviewer) {
    return (
      <Card>
        <EmptyState
          title="Administrator Access Required"
          description="Only authorized EduQuiz Platform Administrators and Content Reviewers may access system moderation and configuration controls."
        />
      </Card>
    );
  }

  const teacherCount = usersList.filter((u) => u.role === 'teacher').length;
  const studentCount = usersList.filter((u) => u.role === 'student').length;
  const activeClassCount = classes.filter((c) => !c.archived).length;

  const handleModerate = async (
    quizId: string,
    decision: 'approved' | 'rejected' | 'changes_requested'
  ) => {
    const notes = reviewNotesMap[quizId] || (decision === 'approved' ? 'Verified for CBC shared library.' : 'Please align question clarity with CBC learning outcome.');
    setLoading(true);
    try {
      await moderateSharedQuiz(user, quizId, decision, notes);
      setNotice({ tone: 'success', message: `Quiz moderation updated to ${decision.replace('_', ' ')}.` });
      await loadAdminData();
      await onRefreshGlobal();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Moderation failed.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateUser = async (
    target: UserProfile,
    updates: { role?: UserRole; status?: 'active' | 'suspended' }
  ) => {
    setLoading(true);
    try {
      await adminUpdateUserRoleOrStatus(user, target.uid, target.email, updates);
      setNotice({ tone: 'success', message: `Updated account ${target.email}.` });
      await loadAdminData();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'User update failed.' });
    } finally {
      setLoading(false);
    }
  };

  const resetUserForm = () => {
    setShowUserForm(false);
    setEditingUserUid(null);
    setUserFormName('');
    setUserFormEmail('');
    setUserFormPassword('');
    setUserFormRole('teacher');
    setUserFormStatus('active');
    setUserFormSchool('');
    setUserFormCounty('Nairobi');
    setUserFormGrade('Grade 7');
  };

  const openEditUser = (target: UserProfile) => {
    setEditingUserUid(target.uid);
    setUserFormName(target.displayName);
    setUserFormEmail(target.email);
    setUserFormPassword('');
    setUserFormRole(target.role);
    setUserFormStatus(target.status);
    setUserFormSchool(target.school || '');
    setUserFormCounty(target.county || 'Nairobi');
    setUserFormGrade(target.gradeFocus || 'Grade 7');
    setShowUserForm(true);
  };

  const handleSaveUserForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userFormName.trim() || !userFormEmail.trim()) {
      setNotice({ tone: 'error', message: 'Full name and email address are required.' });
      return;
    }
    if (!editingUserUid && userFormPassword.length < 8) {
      setNotice({ tone: 'error', message: 'Initial password must be at least 8 characters.' });
      return;
    }
    setLoading(true);
    try {
      if (editingUserUid) {
        await adminEditUser(editingUserUid, {
          displayName: userFormName.trim(),
          email: userFormEmail.trim(),
          role: userFormRole,
          status: userFormStatus,
          school: userFormSchool.trim(),
          county: userFormCounty.trim(),
          gradeFocus: userFormGrade.trim(),
          password: userFormPassword.trim() ? userFormPassword : undefined,
        });
        setNotice({ tone: 'success', message: `Saved changes for ${userFormEmail.trim()}.` });
      } else {
        await adminCreateUser({
          displayName: userFormName.trim(),
          email: userFormEmail.trim(),
          password: userFormPassword,
          role: userFormRole,
          status: userFormStatus,
          school: userFormSchool.trim(),
          county: userFormCounty.trim(),
          gradeFocus: userFormGrade.trim(),
        });
        setNotice({ tone: 'success', message: `Created account for ${userFormEmail.trim()}.` });
      }
      resetUserForm();
      await loadAdminData();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Unable to save user.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (target: UserProfile) => {
    setLoading(true);
    try {
      await adminDeleteUser(target.uid);
      if (editingUserUid === target.uid) resetUserForm();
      setNotice({ tone: 'info', message: `Removed user ${target.email}.` });
      await loadAdminData();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Unable to delete user.' });
    } finally {
      setLoading(false);
    }
  };

  const handleAddCurriculumNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cbcStrand.trim() || !cbcSubStrand.trim() || !cbcOutcome.trim()) {
      setNotice({ tone: 'error', message: 'Complete strand, sub-strand, and learning outcome fields.' });
      return;
    }
    const bandMatch = KENYAN_CBC_GRADES.find((g) => g.grade === cbcGrade);
    setLoading(true);
    try {
      await saveCurriculumNode(user, {
        grade: cbcGrade,
        gradeBand: (bandMatch?.band || 'Grades 7-9') as GradeBand,
        learningArea: cbcArea,
        strand: cbcStrand.trim(),
        subStrand: cbcSubStrand.trim(),
        learningOutcome: cbcOutcome.trim(),
        verificationStatus: cbcStatus,
        sourceNote: cbcSourceNote.trim(),
      });
      setCbcStrand('');
      setCbcSubStrand('');
      setCbcOutcome('');
      setNotice({ tone: 'success', message: 'CBC curriculum record saved and logged.' });
      await onRefreshGlobal();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to save CBC record.' });
    } finally {
      setLoading(false);
    }
  };

  const handleBulkImportCbc = async () => {
    if (!bulkJson.trim()) return;
    setLoading(true);
    try {
      const parsed = JSON.parse(bulkJson);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('Provide a non-empty JSON array of CBC curriculum records.');
      }
      let imported = 0;
      for (const row of parsed.slice(0, 50)) {
        if (!row.grade || !row.learningArea || !row.strand || !row.subStrand || !row.learningOutcome) {
          continue;
        }
        const bandMatch = KENYAN_CBC_GRADES.find((g) => g.grade === row.grade);
        await saveCurriculumNode(user, {
          grade: String(row.grade),
          gradeBand: (bandMatch?.band || row.gradeBand || 'Grades 7-9') as GradeBand,
          learningArea: String(row.learningArea),
          strand: String(row.strand),
          subStrand: String(row.subStrand),
          learningOutcome: String(row.learningOutcome),
          verificationStatus: row.verificationStatus === 'draft' ? 'draft' : 'verified',
          sourceNote: String(row.sourceNote || 'Admin Verified Import'),
        });
        imported += 1;
      }
      setBulkJson('');
      setNotice({ tone: 'success', message: `Imported ${imported} verified CBC curriculum record(s).` });
      await onRefreshGlobal();
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Invalid JSON format for bulk curriculum import.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await savePlatformConfig(user, config);
      const headers = await getAuthHeaders();
      await fetch('/api/admin/quota-config', {
        method: 'POST',
        headers,
        body: JSON.stringify({ defaultMonthlyAiLimit: config.defaultMonthlyAiLimit }),
      });
      setNotice({ tone: 'success', message: 'Platform limits and monthly AI quota updated.' });
      await loadAdminData();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to update platform configuration.' });
    } finally {
      setLoading(false);
    }
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoTitle.trim() || !promoDesc.trim()) {
      setNotice({ tone: 'error', message: 'Title and description are required for promotional items.' });
      return;
    }
    setLoading(true);
    try {
      await savePromoMediaItem(user, {
        id: editingPromoId || undefined,
        type: promoType,
        title: promoTitle.trim(),
        subtitle: promoSubtitle.trim(),
        description: promoDesc.trim(),
        mediaUrl: promoMediaUrl.trim() || undefined,
        destinationUrl: promoDestUrl.trim() || undefined,
        ctaLabel: promoCta.trim() || 'Learn More',
        order: Number(promoOrder) || 1,
        active: true,
        startDate: promoStart || undefined,
        endDate: promoEnd || undefined,
      });
      setEditingPromoId(null);
      setPromoTitle('');
      setPromoSubtitle('');
      setPromoDesc('');
      setPromoMediaUrl('');
      setNotice({ tone: 'success', message: editingPromoId ? 'Promotional item updated.' : 'EduSmart Systems promotional item saved.' });
      await loadAdminData();
      await onRefreshGlobal();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to save promo item.' });
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePromo = async (item: PromoMediaItem) => {
    setLoading(true);
    try {
      await savePromoMediaItem(user, { ...item, active: !item.active });
      await loadAdminData();
      await onRefreshGlobal();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to update promo status.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePromo = async (id: string) => {
    setLoading(true);
    try {
      await deletePromoMediaItem(user, id);
      setNotice({ tone: 'info', message: 'Promotional item removed.' });
      await loadAdminData();
      await onRefreshGlobal();
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to remove promo item.' });
    } finally {
      setLoading(false);
    }
  };

  const handleExportMysql = async () => {
    setExportingSql(true);
    setNotice(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/data/admin/export-mysql', { headers });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(typeof errData?.error === 'string' ? errData.error : 'Unable to export MySQL database.');
      }
      const sqlText = await res.text();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/i);
      const filename = match?.[1] || `eduquiz_talksasa_export_${new Date().toISOString().slice(0, 10)}.sql`;

      const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setNotice({
        tone: 'success',
        message: `Downloaded ${filename} ready for TalkSasa cPanel → phpMyAdmin import.`,
      });
      await loadAdminData();
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to export MySQL dump.',
      });
    } finally {
      setExportingSql(false);
    }
  };

  const filteredUsers = usersList.filter((u) => {
    if (!userQuery.trim()) return true;
    const q = userQuery.toLowerCase();
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const availableTabs: Array<{ value: AdminTab; label: string }> = isFullAdmin
    ? [
        { value: 'overview', label: 'Overview & Rights' },
        {
          value: 'notifications',
          label:
            unreadEnquiriesCount > 0
              ? `Notifications (${unreadEnquiriesCount} New)`
              : `Notifications (${enquiries.length})`,
        },
        { value: 'sections', label: `Parts & Sections (${siteSections.length})` },
        { value: 'cms', label: `Posts & Categories (${cmsPosts.length})` },
        { value: 'uploads', label: `Media & Uploads (${mediaUploads.length})` },
        { value: 'users', label: `Users (${usersList.length})` },
        { value: 'moderation', label: `Moderation (${pendingQuizzes.length})` },
        { value: 'curriculum', label: 'CBC Curriculum' },
        { value: 'quotas', label: 'AI Quota & Limits' },
        { value: 'promo', label: 'EduSmart Promo' },
        { value: 'audit', label: 'Audit Logs' },
      ]
    : [
        { value: 'moderation', label: `Moderation Queue (${pendingQuizzes.length})` },
        { value: 'curriculum', label: 'CBC Reference' },
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-[#171226] dark:text-white">
            {isFullAdmin ? 'Super Administration Console' : 'Content Moderation Workspace'}
          </h1>
          <p className="mt-1 text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Backend-enforced platform governance, shared quiz review, CBC verification, AI quotas, and EduSmart campaigns.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isFullAdmin && (
            <Button
              variant="secondary"
              tint="mint"
              size="sm"
              onClick={() => void handleExportMysql()}
              disabled={exportingSql}
            >
              <Download className="w-4 h-4" />
              {exportingSql ? 'Exporting SQL...' : 'Export MySQL (.sql)'}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => void loadAdminData()} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {notice && (
        <NoticeBanner tone={notice.tone} message={notice.message} onDismiss={() => setNotice(null)} />
      )}
      {enquiriesError && isFullAdmin && (
        <NoticeBanner tone="error" message={`Unable to load enquiry notifications: ${enquiriesError}`} />
      )}

      <SegmentedControl value={tab} onChange={setTab} options={availableTabs} />

      {/* 1. OVERVIEW & LIVE MONITOR */}
      {tab === 'overview' && isFullAdmin && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatMetric label="Registered Teachers" value={teacherCount} subtext="Free classroom accounts" accent="violet" />
            <StatMetric label="Registered Students" value={studentCount} subtext="Persistent learner profiles" accent="emerald" />
            <StatMetric label="Active Classes" value={activeClassCount} subtext="Max 200 active learners/teacher" accent="pink" />
            <StatMetric
              label="Unread Enquiries"
              value={enquiriesError ? '—' : unreadEnquiriesCount}
              subtext={enquiriesError ? 'Notification count unavailable' : `${enquiries.length} total Gadsa Systems inquiries`}
              accent="amber"
            />
          </div>

          <Card tint={unreadEnquiriesCount > 0 ? 'peach' : 'lavender'}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/85 dark:bg-black/25 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5 text-[#6D28D9] dark:text-[#DDD6FE]" />
                </div>
                <div>
                  <h2 className="text-base font-bold font-display">
                    Superadmin Enquiry Notifications {enquiriesError ? '(unavailable)' : `(${unreadEnquiriesCount} unread)`}
                  </h2>
                  <p className="text-xs opacity-85 mt-0.5">
                    {enquiriesError ? 'Unable to load notifications. Use Refresh to retry.' : unreadEnquiriesCount > 0
                      ? `You have ${unreadEnquiriesCount} new communication(s) submitted through the Contact Gadsa Systems modal waiting for review.`
                      : `All ${enquiries.length} enquiry notification(s) from Contact Gadsa Systems have been reviewed.`}
                  </p>
                </div>
              </div>
              <Button size="sm" tint="lavender" onClick={() => setTab('notifications')}>
                <Bell className="w-4 h-4" />
                Open Notifications Inbox
              </Button>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                  Active Live Arena Sessions
                </h2>
                <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  Real-time server monitor of ongoing multiplayer sessions (max 200 participants each).
                </p>
              </div>
              <Activity className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
            </div>

            {activeLiveSessions.length === 0 ? (
              <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                No active multiplayer rooms are currently open on the WebSocket server.
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeLiveSessions.map((s) => (
                  <div
                    key={s.pin}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]"
                  >
                    <div>
                      <p className="font-semibold text-sm text-[#171226] dark:text-white">{s.quizTitle}</p>
                      <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                        Host: {s.hostName} · Mode: {s.mode} · Phase: {s.phase}
                      </p>
                    </div>
                    <div className="font-mono text-sm text-[#6D28D9] dark:text-[#C084FC]">
                      PIN {s.pin} · {s.participantCount}/200 players
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                  Superadmin Full Control Rights
                </h2>
                <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  Seeded and enforced on the server for adding, editing, and removing parts, sections, users, posts, categories, images, videos, and file uploads.
                </p>
              </div>
              <Shield className="w-5 h-5 text-[#059669] dark:text-[#34D399]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Parts & Sections', count: siteSections.length, target: 'sections' as AdminTab },
                { label: 'Posts & Categories', count: cmsPosts.length + categories.length, target: 'cms' as AdminTab },
                { label: 'Images, Videos & Uploads', count: mediaUploads.length, target: 'uploads' as AdminTab },
                { label: 'Users & Permissions', count: usersList.length, target: 'users' as AdminTab },
              ].map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => setTab(card.target)}
                  className="text-left p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] hover:border-[#6D28D9]/40 transition"
                >
                  <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">Add · Edit · Remove</p>
                  <p className="mt-1 font-bold text-sm text-[#171226] dark:text-white">{card.label}</p>
                  <p className="mt-0.5 text-xs text-[#5C5375] dark:text-[#A99FC4]">{card.count} managed items</p>
                </button>
              ))}
            </div>
            {capabilities && capabilities.permissions.length > 0 && (
              <p className="mt-3 text-[11px] font-mono text-[#5C5375] dark:text-[#A99FC4]">
                Active Superadmin Grants ({capabilities.permissions.length}): {capabilities.permissions.join(', ')}
              </p>
            )}
          </Card>
        </div>
      )}

      {/* 1B. SUPERADMIN NOTIFICATIONS & ENQUIRIES INBOX */}
      {tab === 'notifications' && isFullAdmin && !enquiriesError && (
        <AdminNotificationsPanel
          enquiries={enquiries}
          unreadCount={unreadEnquiriesCount}
          onEnquiriesChanged={(nextEnquiries, nextUnreadCount) => {
            setEnquiries(nextEnquiries);
            setUnreadEnquiriesCount(nextUnreadCount);
            onUnreadEnquiriesChange?.(nextUnreadCount);
          }}
          onNotify={(tone, message) => setNotice({ tone, message })}
        />
      )}

      {/* 1B. PARTS & SECTIONS */}
      {tab === 'sections' && isFullAdmin && (
        <AdminSectionsPanel
          sections={siteSections}
          uploads={mediaUploads}
          onReload={async () => {
            await loadAdminData();
            await onRefreshGlobal();
          }}
          onNotify={(n) => setNotice(n)}
        />
      )}

      {/* 1C. POSTS & CATEGORIES */}
      {tab === 'cms' && isFullAdmin && (
        <AdminPostsCategoriesPanel
          categories={categories}
          posts={cmsPosts}
          uploads={mediaUploads}
          onReload={async () => {
            await loadAdminData();
            await onRefreshGlobal();
          }}
          onNotify={(n) => setNotice(n)}
        />
      )}

      {/* 1D. IMAGES, VIDEOS & FILE UPLOADS */}
      {tab === 'uploads' && isFullAdmin && (
        <AdminMediaUploadsPanel
          uploads={mediaUploads}
          categories={categories}
          onReload={async () => {
            await loadAdminData();
            await onRefreshGlobal();
          }}
          onNotify={(n) => setNotice(n)}
        />
      )}

      {/* 2. SHARED QUIZ MODERATION */}
      {tab === 'moderation' && (
        <div className="space-y-4">
          {pendingQuizzes.length === 0 ? (
            <EmptyState
              title="Moderation queue is clear"
              description="Quizzes submitted by teachers for the Shared CBC Library will appear here for verification before becoming publicly reusable."
            />
          ) : (
            pendingQuizzes.map((quiz) => (
              <Card key={quiz.id}>
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
                      {quiz.grade} · {quiz.learningArea} · {quiz.language} · v{quiz.version}
                    </p>
                    <h3 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                      {quiz.title}
                    </h3>
                    <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                      Submitted by {quiz.ownerName} · {quiz.questionCount} questions · {quiz.difficulty}
                    </p>
                    {quiz.learningOutcome && (
                      <p className="text-xs text-[#463D5E] dark:text-[#CFC7E6]">
                        Outcome: {quiz.learningOutcome}
                      </p>
                    )}
                  </div>
                  <div className="w-full lg:w-96 space-y-2.5">
                    <textarea
                      rows={2}
                      placeholder="Reviewer notes or requested corrections..."
                      value={reviewNotesMap[quiz.id] || ''}
                      onChange={(e) =>
                        setReviewNotesMap((prev) => ({ ...prev, [quiz.id]: e.target.value }))
                      }
                      className="w-full rounded-xl px-3 py-2 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-white"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => void handleModerate(quiz.id, 'approved')} disabled={loading}>
                        <CheckCircle2 className="w-4 h-4" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleModerate(quiz.id, 'changes_requested')}
                        disabled={loading}
                      >
                        Request Changes
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void handleModerate(quiz.id, 'rejected')}
                        disabled={loading}
                      >
                        <XCircle className="w-4 h-4" />
                        Reject
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* 3. USERS & ROLES */}
      {tab === 'users' && isFullAdmin && (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
                <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                  User Accounts & Permissions ({usersList.length})
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  placeholder="Filter by name, email, or role..."
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  className="min-h-[40px] w-full sm:w-64 rounded-xl px-3.5 py-2 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-white"
                />
                <Button
                  size="sm"
                  onClick={() => {
                    if (showUserForm && !editingUserUid) {
                      resetUserForm();
                    } else {
                      resetUserForm();
                      setShowUserForm(true);
                    }
                  }}
                >
                  <UserPlus className="w-4 h-4" />
                  Add User
                </Button>
              </div>
            </div>

            {showUserForm && (
              <form
                onSubmit={handleSaveUserForm}
                className="mb-5 p-4 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#171226] dark:text-white">
                    {editingUserUid ? 'Edit User Account' : 'Create New User Account'}
                  </h3>
                  <Button type="button" size="sm" variant="ghost" onClick={resetUserForm}>
                    Cancel
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={userFormName}
                    onChange={(e) => setUserFormName(e.target.value)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                  <input
                    type="email"
                    placeholder="Email Address"
                    value={userFormEmail}
                    onChange={(e) => setUserFormEmail(e.target.value)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                  <input
                    type="password"
                    placeholder={editingUserUid ? 'New Password (optional)' : 'Initial Password (min 8 chars)'}
                    value={userFormPassword}
                    onChange={(e) => setUserFormPassword(e.target.value)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <select
                    value={userFormRole}
                    onChange={(e) => setUserFormRole(e.target.value as UserRole)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  >
                    <option value="student">Student</option>
                    <option value="teacher">Teacher</option>
                    <option value="reviewer">Reviewer</option>
                    <option value="admin">Superadmin / Admin</option>
                  </select>
                  <select
                    value={userFormStatus}
                    onChange={(e) => setUserFormStatus(e.target.value as 'active' | 'suspended')}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                  <input
                    type="text"
                    placeholder="School / Institution"
                    value={userFormSchool}
                    onChange={(e) => setUserFormSchool(e.target.value)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                  <input
                    type="text"
                    placeholder="County (e.g. Nairobi)"
                    value={userFormCounty}
                    onChange={(e) => setUserFormCounty(e.target.value)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select
                    value={userFormGrade}
                    onChange={(e) => setUserFormGrade(e.target.value)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-white dark:bg-[#151026] border border-[#DED7EC] dark:border-[#342B4F]"
                  >
                    {KENYAN_CBC_GRADES.map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.grade}
                      </option>
                    ))}
                  </select>
                  <Button type="submit" size="sm" disabled={loading}>
                    {editingUserUid ? 'Save User Changes' : 'Create User'}
                  </Button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFEAF8] dark:border-[#2A2340] text-xs text-[#5C5375] dark:text-[#A99FC4]">
                    <th className="py-2.5 pr-4">Name & Email</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Active Learners</th>
                    <th className="py-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EFFB] dark:divide-[#241D3A]">
                  {filteredUsers.map((u) => {
                    const isSelf = u.uid === user.uid;
                    const isRoot = u.email.toLowerCase() === 'admin@edusmart.co.ke';
                    return (
                      <tr key={u.uid}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-[#171226] dark:text-white">{u.displayName}</p>
                          <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                            {u.email}
                            {u.school ? ` · ${u.school}` : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <select
                            aria-label={`Role for ${u.email}`}
                            value={u.role}
                            disabled={isSelf || isRoot || loading}
                            onChange={(e) =>
                              void handleUpdateUser(u, { role: e.target.value as UserRole })
                            }
                            className="rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                          >
                            <option value="student">student</option>
                            <option value="teacher">teacher</option>
                            <option value="reviewer">reviewer</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs">
                          <span
                            className={
                              u.status === 'active'
                                ? 'text-[#059669] dark:text-[#34D399]'
                                : 'text-[#DC2626] dark:text-[#F87171]'
                            }
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-xs">
                          {u.role === 'teacher' ? `${u.activeStudentCount}/200` : '—'}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={loading}
                              onClick={() => openEditUser(u)}
                              aria-label={`Edit ${u.email}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </Button>
                            {!isSelf && !isRoot && (
                              <>
                                <Button
                                  size="sm"
                                  variant={u.status === 'active' ? 'outline' : 'secondary'}
                                  disabled={loading}
                                  onClick={() =>
                                    void handleUpdateUser(u, {
                                      status: u.status === 'active' ? 'suspended' : 'active',
                                    })
                                  }
                                >
                                  {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={loading}
                                  onClick={() => void handleDeleteUser(u)}
                                  aria-label={`Remove ${u.email}`}
                                >
                                  <Trash2 className="w-4 h-4 text-[#DC2626]" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* 4. CBC CURRICULUM MANAGEMENT & VERIFIED IMPORT */}
      {tab === 'curriculum' && (
        <div className="space-y-6">
          {isFullAdmin && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <div className="flex items-center gap-2 mb-4">
                  <BookOpenCheck className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
                  <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                    Add Verified CBC Record
                  </h2>
                </div>
                <form onSubmit={handleAddCurriculumNode} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">Grade</label>
                      <select
                        value={cbcGrade}
                        onChange={(e) => setCbcGrade(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                      >
                        {KENYAN_CBC_GRADES.map((g) => (
                          <option key={g.grade} value={g.grade}>
                            {g.grade} ({g.band})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">Learning Area</label>
                      <select
                        value={cbcArea}
                        onChange={(e) => setCbcArea(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                      >
                        {KENYAN_LEARNING_AREAS.map((area) => (
                          <option key={area} value={area}>
                            {area}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Strand (e.g. Living Things)"
                      value={cbcStrand}
                      onChange={(e) => setCbcStrand(e.target.value)}
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                    />
                    <input
                      type="text"
                      placeholder="Sub-strand (e.g. Plant Nutrition)"
                      value={cbcSubStrand}
                      onChange={(e) => setCbcSubStrand(e.target.value)}
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Official verified Learning Outcome statement..."
                    value={cbcOutcome}
                    onChange={(e) => setCbcOutcome(e.target.value)}
                    className="w-full rounded-xl p-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Source citation / KICD reference"
                      value={cbcSourceNote}
                      onChange={(e) => setCbcSourceNote(e.target.value)}
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                    />
                    <select
                      value={cbcStatus}
                      onChange={(e) => setCbcStatus(e.target.value as 'verified' | 'draft')}
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                    >
                      <option value="verified">Verified</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>
                  <Button type="submit" disabled={loading}>
                    <Plus className="w-4 h-4" />
                    Save CBC Outcome
                  </Button>
                </form>
              </Card>

              <Card>
                <div className="flex items-center gap-2 mb-3">
                  <Upload className="w-5 h-5 text-[#DB2777] dark:text-[#F472B6]" />
                  <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                    Bulk Verified Curriculum Import (JSON)
                  </h2>
                </div>
                <p className="text-xs text-[#5C5375] dark:text-[#A99FC4] mb-3">
                  Paste verified CBC entries (up to 50 per batch) with keys: grade, learningArea, strand, subStrand, learningOutcome, sourceNote.
                </p>
                <textarea
                  rows={7}
                  value={bulkJson}
                  onChange={(e) => setBulkJson(e.target.value)}
                  placeholder={`[\n  {\n    "grade": "Grade 7",\n    "learningArea": "Integrated Science",\n    "strand": "Mixtures, Elements and Compounds",\n    "subStrand": "Acids, Bases and Indicators",\n    "learningOutcome": "Enter official verified outcome here",\n    "sourceNote": "KICD Grade 7 Design"\n  }\n]`}
                  className="w-full font-mono text-xs rounded-xl p-3 bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
                <div className="mt-3">
                  <Button variant="secondary" onClick={() => void handleBulkImportCbc()} disabled={loading || !bulkJson.trim()}>
                    <Upload className="w-4 h-4" />
                    Import Verified Batch
                  </Button>
                </div>
              </Card>
            </div>
          )}

          <Card>
            <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white mb-4">
              Active CBC Curriculum Registry ({curriculumNodes.length})
            </h2>
            <div className="space-y-2.5">
              {curriculumNodes.map((n) => (
                <div
                  key={n.id}
                  className="p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]"
                >
                  <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
                    {n.grade} · {n.learningArea} · {n.strand} › {n.subStrand} · {n.verificationStatus}
                  </p>
                  <p className="mt-1 text-sm text-[#171226] dark:text-white">{n.learningOutcome}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 5. AI QUOTA & PLATFORM LIMITS */}
      {tab === 'quotas' && isFullAdmin && (
        <Card className="max-w-2xl">
          <div className="flex items-center gap-2 mb-4">
            <Sliders className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
            <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
              AI Quota & Platform Capacity Controls
            </h2>
          </div>
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-[#171226] dark:text-white">
                Default Monthly AI Quiz Generations per Teacher
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={config.defaultMonthlyAiLimit}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, defaultMonthlyAiLimit: Number(e.target.value) }))
                }
                className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
              />
              <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                Manual quiz creation, duplication, shared quiz reuse, and failed AI calls never consume teacher credits.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-[#171226] dark:text-white">
                  Max Active Students / Teacher (Hard Cap 200)
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={config.maxStudentsPerTeacher}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, maxStudentsPerTeacher: Math.min(200, Number(e.target.value)) }))
                  }
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-[#171226] dark:text-white">
                  Max Live Participants / Session (Hard Cap 200)
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={config.maxLiveParticipants}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, maxLiveParticipants: Math.min(200, Number(e.target.value)) }))
                  }
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
              </div>
            </div>

            <Button type="submit" disabled={loading}>
              Save Platform Configuration
            </Button>
          </form>
        </Card>
      )}

      {/* 6. EDUSMART PROMOTIONAL CAMPAIGN MANAGER */}
      {tab === 'promo' && isFullAdmin && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#DB2777] dark:text-[#F472B6]" />
              <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                EduSmart Systems Campaigns
              </h2>
            </div>
            <Button variant="outline" size="sm" onClick={() => setShowPromoPreview((p) => !p)}>
              {showPromoPreview ? 'Hide Preview' : 'Preview Promo Area'}
            </Button>
          </div>

          {showPromoPreview && <EduSmartPromoSection promoItems={promoItems} />}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-base font-bold font-display text-[#171226] dark:text-white">
                  {editingPromoId ? 'Edit Promotional Item' : 'Add Promotional Banner, Slide, Video, or Product'}
                </h3>
                {editingPromoId && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingPromoId(null);
                      setPromoTitle('');
                      setPromoSubtitle('');
                      setPromoDesc('');
                      setPromoMediaUrl('');
                    }}
                  >
                    Cancel Edit
                  </Button>
                )}
              </div>
              <form onSubmit={handleSavePromo} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as PromoMediaItem['type'])}
                    className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  >
                    <option value="slide">Carousel Slide</option>
                    <option value="video">Promotional Video</option>
                    <option value="banner">Announcement Banner</option>
                    <option value="product">EduSmart Product Card</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    placeholder="Display Order"
                    value={promoOrder}
                    onChange={(e) => setPromoOrder(Number(e.target.value))}
                    className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Campaign Title"
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
                <input
                  type="text"
                  placeholder="Subtitle (optional)"
                  value={promoSubtitle}
                  onChange={(e) => setPromoSubtitle(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
                <textarea
                  rows={2}
                  placeholder="Description"
                  value={promoDesc}
                  onChange={(e) => setPromoDesc(e.target.value)}
                  className="w-full rounded-xl p-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
                <input
                  type="text"
                  placeholder="Image or Video URL (/api/media/... or https://...)"
                  value={promoMediaUrl}
                  onChange={(e) => setPromoMediaUrl(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                />
                {mediaUploads.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => e.target.value && setPromoMediaUrl(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl px-3 text-xs bg-white dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  >
                    <option value="">Or pick uploaded image / video...</option>
                    {mediaUploads
                      .filter((m) => m.mediaType !== 'document')
                      .map((m) => (
                        <option key={m.id} value={m.storageUrl}>
                          [{m.mediaType.toUpperCase()}] {m.title}
                        </option>
                      ))}
                  </select>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Destination URL"
                    value={promoDestUrl}
                    onChange={(e) => setPromoDestUrl(e.target.value)}
                    className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                  <input
                    type="text"
                    placeholder="CTA Label"
                    value={promoCta}
                    onChange={(e) => setPromoCta(e.target.value)}
                    className="min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#5C5375] dark:text-[#A99FC4] mb-1">Start Date</label>
                    <input
                      type="date"
                      value={promoStart}
                      onChange={(e) => setPromoStart(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5C5375] dark:text-[#A99FC4] mb-1">End Date</label>
                    <input
                      type="date"
                      value={promoEnd}
                      onChange={(e) => setPromoEnd(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={loading}>
                  <Plus className="w-4 h-4" />
                  {editingPromoId ? 'Save Campaign Changes' : 'Publish Campaign Item'}
                </Button>
              </form>
            </Card>

            <Card>
              <h3 className="text-base font-bold font-display text-[#171226] dark:text-white mb-4">
                Managed Campaigns ({promoItems.length})
              </h3>
              {promoItems.length === 0 ? (
                <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                  No custom TalkSasa database campaigns saved yet. Default EduSmart Systems showcase assets are active until you publish custom campaigns.
                </p>
              ) : (
                <div className="space-y-3">
                  {promoItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
                          #{item.order} · {item.type} · {item.active ? 'Active' : 'Paused'}
                        </p>
                        <p className="font-semibold text-sm text-[#171226] dark:text-white truncate">{item.title}</p>
                        <p className="text-xs text-[#5C5375] dark:text-[#A99FC4] line-clamp-2">{item.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingPromoId(item.id);
                            setPromoType(item.type);
                            setPromoTitle(item.title);
                            setPromoSubtitle(item.subtitle || '');
                            setPromoDesc(item.description);
                            setPromoMediaUrl(item.mediaUrl || '');
                            setPromoDestUrl(item.destinationUrl || 'https://edusmart.co.ke');
                            setPromoCta(item.ctaLabel || 'Learn More');
                            setPromoOrder(item.order);
                            setPromoStart(item.startDate || '');
                            setPromoEnd(item.endDate || '');
                          }}
                          aria-label={`Edit ${item.title}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void handleTogglePromo(item)}>
                          {item.active ? 'Pause' : 'Activate'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => void handleDeletePromo(item.id)} aria-label="Delete promo">
                          <Trash2 className="w-4 h-4 text-[#DC2626]" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* 7. AUDIT LOGS */}
      {tab === 'audit' && isFullAdmin && (
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
            <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
              Administrative Audit Trail
            </h2>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
              Administrative changes (role updates, quiz moderation, curriculum imports, quota changes) will be recorded here automatically.
            </p>
          ) : (
            <div className="space-y-2.5">
              {auditLogs.slice(0, 40).map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                      {entry.action}
                    </span>
                    <span className="text-xs text-[#5C5375] dark:text-[#A99FC4]">{entry.actorEmail}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#171226] dark:text-white">{entry.summary}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
