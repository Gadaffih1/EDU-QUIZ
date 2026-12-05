import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Moon, Play, Sun } from 'lucide-react';
import type { CmsPost, MediaUploadItem, PromoMediaItem, SiteSectionItem, UserProfile } from '../types/eduquizz.ts';
import { EDUQUIZZ_IMAGES } from '../data/sampleData.ts';
import { Button, Card, Modal, SafeImage } from '../components/ui/DesignSystem.tsx';
import { EduSmartPromoSection, PromoSlideCarousel } from '../components/EduSmartPromoSection.tsx';
import { PWAInstallButton } from '../components/PWAExperience.tsx';

export function LandingPage({
  userProfile,
  promoMedia,
  uploadedMedia = [],
  siteSections = [],
  cmsPosts = [],
  theme,
  onToggleTheme,
  onOpenAuth,
  onJoinPin,
  onEnterWorkspace,
}: {
  userProfile: UserProfile | null;
  promoMedia: PromoMediaItem[];
  uploadedMedia?: MediaUploadItem[];
  siteSections?: SiteSectionItem[];
  cmsPosts?: CmsPost[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onJoinPin: (pin: string) => void;
  onEnterWorkspace: () => void;
}) {
  const [quickPin, setQuickPin] = useState('');
  const [readingPost, setReadingPost] = useState<CmsPost | null>(null);

  const landingSections = siteSections.filter((s) => s.visible && s.pageKey === 'landing');
  const publishedPosts = cmsPosts.filter((p) => p.status === 'published');

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickPin.replace(/\D/g, '').slice(0, 6);
    onJoinPin(cleaned);
  };

  return (
    <div className="min-h-screen eduquiz-canvas-bg text-[#171226] dark:text-[#F5F3FA]">
      {/* Purple Top Bar Matching Bottom Footer & Brand Lockup */}
      <header className="sticky top-0 z-30 bg-[#5B21B6] dark:bg-[#3B0764] border-b border-[#7C3AED] dark:border-[#6D28D9] text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Logo + Name Lockup */}
          <a
            href="#top"
            aria-label="EduQuiz — A product of Gadsa Systems"
            className="inline-flex items-center gap-3 whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/eduquiz_logo_b1d591b5.jpeg"
              alt="EduQuiz — Gamify. Learn. Compete. Excel. By Gadsa Systems"
              className="h-10 w-auto object-contain rounded-xl bg-white px-2 py-0.5 border border-white/30 shadow-xs shrink-0"
            />
            <span className="leading-tight text-left">
              <span className="block font-display font-extrabold text-base sm:text-lg tracking-wide footer-text-3d">
                EduQuiz
              </span>
              <span className="block text-[11px] sm:text-xs font-semibold tracking-wide footer-text-3d">
                A product of Gadsa Systems
              </span>
            </span>
          </a>

          {/* Zone 2: 4 Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-white/90">
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#curriculum" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              CBC Grades 1–12
            </a>
            <a href="#arena-preview" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Live Arena
            </a>
            <a href="#edusmart" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              EduSmart
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {userProfile ? (
              <Button size="sm" tint="mint" onClick={onEnterWorkspace}>
                Open Dashboard
              </Button>
            ) : (
              <Button size="sm" tint="mint" onClick={onOpenAuth}>
                Get Started
              </Button>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section — Balanced 2-Column Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                EduSmart Systems · Kenyan CBC Grades 1–12 · Free for Teachers & Students
              </p>
              <h1 className="mt-3 font-display font-black uppercase leading-[1.1] [font-size:clamp(2.15rem,4vw,3.55rem)] slogan-3d-raised">
                <span className="block">GAMIFY. LEARN.</span>
                <span className="block">COMPETE. EXCEL</span>
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#52496B] dark:text-[#B4ABC9] max-w-xl leading-relaxed">
                Run live multiplayer classroom quizzes for up to 200 learners, author CBC-aligned assessments across 8 question types, and track strand mastery in real time.
              </p>

              {/* Primary Hero Actions */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button size="lg" tint="lavender" onClick={userProfile ? onEnterWorkspace : onOpenAuth}>
                  {userProfile ? 'Enter EduQuiz Workspace' : 'Start Free Account'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  size="lg"
                  tint="butter"
                  onClick={onToggleTheme}
                  aria-label="Switch color theme"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </Button>
                <PWAInstallButton />
              </div>

              {/* Instant PIN-Based Live Quiz Join Bar */}
              <form
                onSubmit={handlePinSubmit}
                className="mt-8 p-2 rounded-3xl bg-[#F3EEFF] dark:bg-[#19142B] border border-[#CFC0FA] dark:border-[#342B54] border-b-[4px] border-b-[#A78BFA] dark:border-b-[#0A0714] shadow-[0_10px_22px_-12px_rgba(109,40,217,0.25),inset_0_1px_0_rgba(255,255,255,0.85)] flex flex-col sm:flex-row gap-2 max-w-lg"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={quickPin}
                  onChange={(e) => setQuickPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit Live, Quiz, or Anonymous Q&A code"
                  aria-label="Live Arena, Assigned Quiz, or Anonymous Q&A Code"
                  className="flex-1 min-h-[44px] px-4 rounded-2xl bg-white dark:bg-[#0D0B14] text-sm font-mono tabular-nums tracking-wider text-[#171226] dark:text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-[#7A7194] focus:outline-none"
                />
                <Button type="submit" tint="mint">
                  <Play className="w-4 h-4" />
                  Join with Code
                </Button>
              </form>
              <p className="mt-2.5 text-xs text-[#6B6285] dark:text-[#988EB5]">
                Enter a live classroom PIN or a teacher&apos;s synced assigned quiz PIN to join directly.
              </p>
            </div>

            {/* Dominant Hero Visual — 5-Second Sliding Admin Media & Promo Carousel */}
            <div className="lg:col-span-6">
              <PromoSlideCarousel
                promoItems={promoMedia}
                uploadedMedia={uploadedMedia}
                className="h-full"
              />
            </div>
          </div>

          {/* Full-Width Quantitative Proof Strip Below Hero Split */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                metric: 'Grades 1–12',
                detail: 'Structured Kenyan CBC hierarchy',
                tint: 'lavender' as const,
                metricColor: 'text-[#3B0764] dark:text-[#E9D5FF]',
                detailColor: 'text-[#4C1D95] dark:text-[#DDD6FE]',
              },
              {
                metric: '200 Learners',
                detail: 'Concurrent live arena & teacher cap',
                tint: 'sky' as const,
                metricColor: 'text-[#0C4A6E] dark:text-[#BAE6FD]',
                detailColor: 'text-[#075985] dark:text-[#E0F2FE]',
              },
              {
                metric: '8 Types',
                detail: 'MCQ, multi-select, match, order & diagrams',
                tint: 'mint' as const,
                metricColor: 'text-[#064E3B] dark:text-[#A7F3D0]',
                detailColor: 'text-[#065F46] dark:text-[#D1FAE5]',
              },
              {
                metric: '100% Free',
                detail: 'Teacher & student accounts included',
                tint: 'peach' as const,
                metricColor: 'text-[#7C2D12] dark:text-[#FDE68A]',
                detailColor: 'text-[#9A3412] dark:text-[#FEF3C7]',
              },
            ].map((item) => (
              <Card key={item.metric} padding="p-5" tint={item.tint} interactive>
                <p className={`text-xl sm:text-2xl font-bold font-display tabular-nums ${item.metricColor}`}>
                  {item.metric}
                </p>
                <p className={`mt-1 text-xs sm:text-sm ${item.detailColor}`}>{item.detail}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Core Capabilities — Asymmetric Bento Grid */}
        <section id="capabilities" className="py-16 sm:py-20 border-t border-[#E9E4F2] dark:border-[#241D3A]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold text-[#DB2777] dark:text-[#F472B6]">
                Platform Capabilities
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold font-display tracking-tight [text-wrap:balance]">
                One focused platform from lesson creation to competency mastery
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card tint="lavender" interactive className="lg:col-span-7 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#5B21B6] dark:text-[#DDD6FE]">
                    01. Live Quiz Arena · WebSocket Engine
                  </p>
                  <h3 className="mt-2 text-2xl font-bold font-display text-[#2E1065] dark:text-white">
                    Server-authoritative multiplayer quizzes for up to 200 learners
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-[#432B78] dark:text-[#DDD6FE] leading-relaxed">
                    Launch a live game with a unique 6-digit PIN and scannable QR code. Synchronized server timers, automatic reconnection for dropped mobile connections, individual or team play, and animated top-three podium celebrations keep every learner engaged without distractions.
                  </p>
                </div>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#3B0764] dark:text-[#EDE9FE]">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0" />
                    <span>Zero browser score manipulation</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0" />
                    <span>Answers revealed only after closure</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0" />
                    <span>Pause, resume & participant approval</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0" />
                    <span>Sound effects with instant mute toggle</span>
                  </div>
                </div>
              </Card>

              <Card tint="rose" interactive className="lg:col-span-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#9D174D] dark:text-[#FBCFE8]">
                    02. AI Question Studio · Configurable Quotas
                  </p>
                  <h3 className="mt-2 text-xl font-bold font-display text-[#70113B] dark:text-white">
                    Draft CBC questions faster — keep manual control always
                  </h3>
                  <p className="mt-3 text-sm text-[#831843] dark:text-[#FCE7F3] leading-relaxed">
                    Generate editable English or Kiswahili question drafts aligned to Grade, Learning Area, Strand, and Sub-strand within configurable monthly quotas (default 20 drafts/month). Manual quiz authoring, duplication, and reuse never spend AI credits.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[#F9A8D4]/60 dark:border-[#7A2957] text-xs font-medium text-[#831843] dark:text-[#FBCFE8]">
                  Private Library · Moderated Shared Library · Version Preservation
                </div>
              </Card>

              <Card tint="sky" interactive className="lg:col-span-5">
                <p className="text-xs font-semibold text-[#075985] dark:text-[#BAE6FD]">
                  03. Assignments & Sealed Assessments
                </p>
                <h3 className="mt-2 text-xl font-bold font-display text-[#0C3559] dark:text-white">
                  Homework, revision & scheduled tests with server-sealed keys
                </h3>
                <p className="mt-3 text-sm text-[#1E4E78] dark:text-[#E0F2FE] leading-relaxed">
                  Assign quizzes to whole classes or selected learners with opening/closing dates, time limits, question shuffling, automatic marking across 6 structured types, and teacher review for short-answer explanations.
                </p>
              </Card>

              <Card tint="mint" interactive className="lg:col-span-7">
                <p className="text-xs font-semibold text-[#065F46] dark:text-[#A7F3D0]">
                  04. Balanced Gamification & Competency Analytics
                </p>
                <h3 className="mt-2 text-xl font-bold font-display text-[#064E3B] dark:text-white">
                  Reward accuracy, improvement, and consistency — not speed alone
                </h3>
                <p className="mt-3 text-sm text-[#145E4A] dark:text-[#D1FAE5] leading-relaxed">
                  Server-validated XP, streaks, learner levels, subject mastery indicators, and teacher-controlled leaderboards motivate consistent study while giving educators printable strand-level gap reports and CSV exports.
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* Kenyan CBC Curriculum Bands — Clickable 3D Cards Linking to cbe.edusmart.co.ke */}
        <section id="curriculum" className="py-16 sm:py-20 border-t border-[#E9E4F2] dark:border-[#241D3A]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                  Kenyan CBC Alignment · Grades 1 to 12
                </p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold font-display tracking-tight">
                  Grade → Learning Area → Strand → Sub-strand → Learning Outcome
                </h2>
              </div>
              <p className="text-xs text-[#6B6285] dark:text-[#988EB5] max-w-sm">
                Select any grade band below to explore CBE resources at cbe.edusmart.co.ke.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  band: 'Grades 1–3',
                  stage: 'Lower Primary',
                  areas: 'Mathematics · English · Kiswahili · Environmental Activities · Creative Arts',
                  cardStyle:
                    'bg-[#FFEBF3] hover:bg-[#FFE0EC] dark:bg-[#361528] dark:hover:bg-[#451B34] border-[#FAB8D3] dark:border-[#7A2957] border-b-[#F472B6] dark:border-b-[#1E0A16] shadow-[0_10px_24px_-12px_rgba(236,72,153,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]',
                  bandText: 'text-[#9D174D] dark:text-[#F9A8D4]',
                  titleText: 'text-[#590D2E] dark:text-white',
                  bodyText: 'text-[#7A1842] dark:text-[#FCE7F3]',
                },
                {
                  band: 'Grades 4–6',
                  stage: 'Upper Primary',
                  areas: 'Mathematics · Science & Technology · Social Studies · Agriculture & Nutrition',
                  cardStyle:
                    'bg-[#EAF6FF] hover:bg-[#DCEFFF] dark:bg-[#122840] dark:hover:bg-[#173454] border-[#B3DCFC] dark:border-[#275685] border-b-[#38BDF8] dark:border-b-[#081626] shadow-[0_10px_24px_-12px_rgba(14,165,233,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]',
                  bandText: 'text-[#0369A1] dark:text-[#7DD3FC]',
                  titleText: 'text-[#082F49] dark:text-white',
                  bodyText: 'text-[#0C4A6E] dark:text-[#E0F2FE]',
                },
                {
                  band: 'Grades 7–9',
                  stage: 'Junior School',
                  areas: 'Integrated Science · Mathematics · Pre-Technical Studies · Kiswahili · Social Studies',
                  cardStyle:
                    'bg-[#E8FBF3] hover:bg-[#D7F7E9] dark:bg-[#0F2D25] dark:hover:bg-[#143D32] border-[#9FE8CA] dark:border-[#1E6352] border-b-[#10B981] dark:border-b-[#071A15] shadow-[0_10px_24px_-12px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]',
                  bandText: 'text-[#047857] dark:text-[#6EE7B7]',
                  titleText: 'text-[#064E3B] dark:text-white',
                  bodyText: 'text-[#115E48] dark:text-[#D1FAE5]',
                },
                {
                  band: 'Grades 10–12',
                  stage: 'Senior School',
                  areas: 'STEM Pathways (Biology, Chemistry, Physics, Computer Studies) · Languages · Humanities',
                  cardStyle:
                    'bg-[#FFF3E6] hover:bg-[#FFE8CE] dark:bg-[#332013] dark:hover:bg-[#422A19] border-[#FBD2A5] dark:border-[#784821] border-b-[#F59E0B] dark:border-b-[#1C1008] shadow-[0_10px_24px_-12px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]',
                  bandText: 'text-[#B45309] dark:text-[#FCD34D]',
                  titleText: 'text-[#5C2505] dark:text-white',
                  bodyText: 'text-[#7C2D12] dark:text-[#FEF3C7]',
                },
              ].map((b) => (
                <a
                  key={b.band}
                  href="https://cbe.edusmart.co.ke"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${b.band} ${b.stage} — Open cbe.edusmart.co.ke`}
                  className={`group flex flex-col justify-between rounded-3xl p-5 sm:p-6 border border-b-[4px] transition-all duration-150 hover:-translate-y-1 active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9] cursor-pointer ${b.cardStyle}`}
                >
                  <div>
                    <p className={`text-xs font-mono font-bold ${b.bandText}`}>{b.band}</p>
                    <h3 className={`mt-1.5 text-lg font-bold font-display ${b.titleText}`}>{b.stage}</h3>
                    <p className={`mt-2.5 text-sm leading-relaxed ${b.bodyText}`}>{b.areas}</p>
                  </div>
                  <span className={`mt-4 inline-flex items-center gap-1.5 text-xs font-semibold ${b.bandText} group-hover:underline`}>
                    <span>Open cbe.edusmart.co.ke</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Live Arena Spotlight */}
        <section id="arena-preview" className="py-16 sm:py-20 border-t border-[#E9E4F2] dark:border-[#241D3A]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <Card padding="p-0" tint="lavender" className="overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
                  <p className="text-xs font-semibold text-[#5B21B6] dark:text-[#DDD6FE]">
                    EduQuiz Live Arena
                  </p>
                  <h2 className="mt-2 text-2xl sm:text-3xl font-bold font-display tracking-tight text-[#2E1065] dark:text-white [text-wrap:balance]">
                    Bring every learner into the room — zero app downloads needed
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-[#432B78] dark:text-[#DDD6FE] leading-relaxed">
                    Teachers project the host dashboard while learners respond on phones or tablets with large 44px+ touch targets, live streak feedback, and clear question typography that never distracts from learning.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button tint="mint" onClick={() => onJoinPin('')}>Open Live Arena</Button>
                    <Button tint="sky" onClick={userProfile ? onEnterWorkspace : onOpenAuth}>
                      Host a Session
                    </Button>
                  </div>
                </div>
                <div className="lg:col-span-6 min-h-[260px]">
                  <SafeImage
                    src={EDUQUIZZ_IMAGES.liveArena}
                    alt="School assembly hall participating in an EduQuiz live competition"
                    fallbackTitle="EduQuiz Live Arena"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* Superadmin-Managed Parts & Sections */}
        {landingSections.length > 0 && (
          <section className="py-16 sm:py-20 border-t border-[#E9E4F2] dark:border-[#241D3A]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                  Platform Highlights & Notices
                </p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold font-display tracking-tight">
                  Featured School Updates & Classroom Programs
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {landingSections.map((sec, idx) => (
                  <Card
                    key={sec.id}
                    tint={idx % 2 === 0 ? 'lavender' : 'mint'}
                    className="flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      {sec.subtitle && (
                        <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                          {sec.subtitle}
                        </p>
                      )}
                      <h3 className="text-xl font-bold font-display text-[#171226] dark:text-white">
                        {sec.title}
                      </h3>
                      <p className="text-sm text-[#463D5E] dark:text-[#CFC7E6] leading-relaxed">
                        {sec.body}
                      </p>
                      {sec.mediaUrl && sec.mediaType === 'image' && (
                        <div className="pt-2">
                          <img
                            src={sec.mediaUrl}
                            alt={sec.title}
                            className="w-full h-48 object-cover rounded-2xl border border-[#DED7EC] dark:border-[#342B4F]"
                          />
                        </div>
                      )}
                      {sec.mediaUrl && sec.mediaType === 'video' && (
                        <div className="pt-2">
                          <video
                            src={sec.mediaUrl}
                            controls
                            className="w-full h-48 object-cover rounded-2xl border border-[#DED7EC] dark:border-[#342B4F]"
                          />
                        </div>
                      )}
                    </div>
                    {sec.ctaLabel && sec.ctaUrl && (
                      <div>
                        <a
                          href={sec.ctaUrl}
                          target={sec.ctaUrl.startsWith('http') ? '_blank' : undefined}
                          rel={sec.ctaUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC] hover:underline"
                        >
                          <span>{sec.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Superadmin-Managed Posts & Resources */}
        {publishedPosts.length > 0 && (
          <section className="py-16 sm:py-20 border-t border-[#E9E4F2] dark:border-[#241D3A]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#DB2777] dark:text-[#F472B6]">
                  EduQuiz News & CBC Guides
                </p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold font-display tracking-tight">
                  Latest Posts for Kenyan Educators & Learners
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {publishedPosts.slice(0, 6).map((post) => (
                  <Card key={post.id} padding="p-0" className="overflow-hidden flex flex-col">
                    {post.coverImageUrl && (
                      <img
                        src={post.coverImageUrl}
                        alt={post.title}
                        className="w-full h-44 object-cover border-b border-[#EFEAF8] dark:border-[#241D3A]"
                      />
                    )}
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                          {post.categoryName || 'EduQuiz Update'}
                          {post.featured ? ' · Featured' : ''}
                        </p>
                        <h3 className="mt-1.5 text-lg font-bold font-display text-[#171226] dark:text-white">
                          {post.title}
                        </h3>
                        <p className="mt-2 text-sm text-[#52496B] dark:text-[#BDB4D6] line-clamp-3">
                          {post.excerpt || post.body}
                        </p>
                      </div>
                      <div>
                        <Button size="sm" variant="outline" onClick={() => setReadingPost(post)}>
                          Read Post
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* EduSmart Systems Promotional Section */}
        <EduSmartPromoSection
          promoItems={promoMedia}
          uploadedMedia={uploadedMedia}
          showClassroomInPrimarySlot
        />
      </main>

      {/* Post Reader Modal */}
      <Modal
        open={Boolean(readingPost)}
        onClose={() => setReadingPost(null)}
        title={readingPost?.title || 'Post'}
      >
        {readingPost && (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
              {readingPost.categoryName || 'EduQuiz Update'} · By {readingPost.authorName}
            </p>
            {readingPost.coverImageUrl && (
              <img
                src={readingPost.coverImageUrl}
                alt={readingPost.title}
                className="w-full max-h-60 object-cover rounded-xl border border-[#EFEAF8] dark:border-[#2A2340]"
              />
            )}
            {readingPost.videoUrl && (
              <video
                src={readingPost.videoUrl}
                controls
                className="w-full max-h-60 rounded-xl border border-[#EFEAF8] dark:border-[#2A2340]"
              />
            )}
            <p className="text-sm text-[#171226] dark:text-[#F5F3FA] whitespace-pre-line leading-relaxed">
              {readingPost.body}
            </p>
          </div>
        )}
      </Modal>

      {/* Compact Purple Footer with 3D Raised Text & Bottom-Right WhatsApp Contact */}
      <footer className="relative border-t border-[#7C3AED] dark:border-[#6D28D9] py-3.5 bg-[#5B21B6] dark:bg-[#3B0764] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 items-center gap-3">
          <div className="md:col-span-5 flex items-center gap-3">
            <img
              src="/assets/aistudio/eduquiz_logo_b1d591b5.jpeg"
              alt="EduQuiz — Gamify. Learn. Compete. Excel. By Gadsa Systems"
              className="h-10 w-auto object-contain rounded-lg bg-white px-1.5 py-0.5 border border-white/30 shadow-xs shrink-0"
            />
            <div className="leading-tight">
              <p className="font-display font-extrabold text-sm sm:text-base tracking-wide footer-text-3d">
                EduQuiz
              </p>
              <p className="text-xs font-semibold tracking-wide footer-text-3d">
                A product of Gadsa Systems
              </p>
            </div>
          </div>

          <p className="md:col-span-4 text-xs sm:text-sm font-bold tracking-wide md:text-center footer-text-3d">
            GAMIFY. LEARN. COMPETE. EXCEL · Kenyan CBC Grades 1–12
          </p>

          <div className="md:col-span-3 flex justify-end items-end self-end">
            <a
              href="https://wa.me/254729620384"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Contact on WhatsApp +254729620384"
              className="no-print inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold tracking-tight border border-[#4ADE80]/60 border-b-[3px] border-b-[#166534] shadow-[0_8px_18px_-6px_rgba(15,23,42,0.5)] transition-all duration-150 hover:-translate-y-0.5 active:translate-y-[1px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4ADE80] focus-visible:ring-offset-2 focus-visible:ring-offset-[#5B21B6]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="w-4 h-4 fill-current shrink-0"
              >
                <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.85 11.85 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.84 9.84 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.91-9.89 2.65 0 5.13 1.03 7 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
              </svg>
              <span>Contact</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
