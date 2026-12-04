import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Moon, Play, Sun } from 'lucide-react';
import type { PromoMediaItem, UserProfile } from '../types/eduquizz.ts';
import { EDUQUIZZ_IMAGES } from '../data/sampleData.ts';
import { Button, Card, EduQuizzMark, SafeImage } from '../components/ui/DesignSystem.tsx';
import { EduSmartPromoSection } from '../components/EduSmartPromoSection.tsx';

export function LandingPage({
  userProfile,
  promoMedia,
  theme,
  onToggleTheme,
  onOpenAuth,
  onJoinPin,
  onEnterWorkspace,
}: {
  userProfile: UserProfile | null;
  promoMedia: PromoMediaItem[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onJoinPin: (pin: string) => void;
  onEnterWorkspace: () => void;
}) {
  const [quickPin, setQuickPin] = useState('');

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickPin.replace(/\D/g, '').slice(0, 6);
    onJoinPin(cleaned);
  };

  return (
    <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#171226] dark:text-[#F5F3FA]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FAF9FC]/90 dark:bg-[#0D0B14]/90 backdrop-blur-md border-b border-[#E9E4F2] dark:border-[#241D3A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-xl font-bold font-display tracking-tight text-[#171226] dark:text-white whitespace-nowrap shrink-0"
          >
            <EduQuizzMark size={30} />
            <span>EduQuizz</span>
          </a>

          {/* Zone 2: 4 Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52496B] dark:text-[#BDB4D6]">
            <a href="#capabilities" className="hover:text-[#6D28D9] dark:hover:text-[#C084FC] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#curriculum" className="hover:text-[#6D28D9] dark:hover:text-[#C084FC] transition-colors whitespace-nowrap shrink-0">
              CBC Grades 1–12
            </a>
            <a href="#arena-preview" className="hover:text-[#6D28D9] dark:hover:text-[#C084FC] transition-colors whitespace-nowrap shrink-0">
              Live Arena
            </a>
            <a href="#edusmart" className="hover:text-[#6D28D9] dark:hover:text-[#C084FC] transition-colors whitespace-nowrap shrink-0">
              EduSmart
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {userProfile ? (
              <Button size="sm" onClick={onEnterWorkspace}>
                Open Dashboard
              </Button>
            ) : (
              <Button size="sm" onClick={onOpenAuth}>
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
              <h1 className="mt-3 font-display font-extrabold tracking-tight text-[#171226] dark:text-white leading-[1.08] [font-size:clamp(2.25rem,4.2vw,3.75rem)] [text-wrap:balance]">
                Play. Learn. Compete. Excel.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#52496B] dark:text-[#B4ABC9] max-w-xl leading-relaxed">
                Run live multiplayer classroom quizzes for up to 50 learners, author CBC-aligned assessments across 8 question types, and track strand mastery in real time.
              </p>

              {/* Primary Hero Actions */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button size="lg" tint="lavender" onClick={userProfile ? onEnterWorkspace : onOpenAuth}>
                  {userProfile ? 'Enter EduQuizz Workspace' : 'Start Free Account'}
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
                  placeholder="Enter 6-digit Live Session PIN"
                  aria-label="Live Session PIN"
                  className="flex-1 min-h-[44px] px-4 rounded-2xl bg-white dark:bg-[#0D0B14] text-sm font-mono tabular-nums tracking-wider text-[#171226] dark:text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-[#7A7194] focus:outline-none"
                />
                <Button type="submit" tint="mint">
                  <Play className="w-4 h-4" />
                  Join Live Quiz
                </Button>
              </form>
              <p className="mt-2.5 text-xs text-[#6B6285] dark:text-[#988EB5]">
                PIN-based guests join live quizzes directly without accessing private assignments or student records.
              </p>
            </div>

            {/* Dominant Hero Visual */}
            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] sm:min-h-[380px] rounded-3xl overflow-hidden border border-[#CFC0FA] dark:border-[#342B54] border-b-[4px] border-b-[#A78BFA] dark:border-b-[#0A0714] shadow-[0_14px_28px_-14px_rgba(76,29,149,0.28)]">
                <SafeImage
                  src={EDUQUIZZ_IMAGES.heroClassroom}
                  alt="Kenyan secondary learners participating in an EduQuizz live session on tablets"
                  fallbackTitle="EduQuizz Classroom Experience"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D0B14]/75 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <p className="text-xs text-[#F5D0FE]">Live Multiplayer · Individual & Team Modes</p>
                  <p className="mt-1 text-base sm:text-lg font-bold font-display">
                    Built for Android phones, tablets, and classroom projectors
                  </p>
                </div>
              </div>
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
                metric: '50 Learners',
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
                    Server-authoritative multiplayer quizzes for up to 50 learners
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
                  stage: 'Junior Secondary',
                  areas: 'Integrated Science · Mathematics · Pre-Technical Studies · Kiswahili · Social Studies',
                  cardStyle:
                    'bg-[#E8FBF3] hover:bg-[#D7F7E9] dark:bg-[#0F2D25] dark:hover:bg-[#143D32] border-[#9FE8CA] dark:border-[#1E6352] border-b-[#10B981] dark:border-b-[#071A15] shadow-[0_10px_24px_-12px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]',
                  bandText: 'text-[#047857] dark:text-[#6EE7B7]',
                  titleText: 'text-[#064E3B] dark:text-white',
                  bodyText: 'text-[#115E48] dark:text-[#D1FAE5]',
                },
                {
                  band: 'Grades 10–12',
                  stage: 'Senior Secondary',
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
                    EduQuizz Live Arena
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
                    alt="School assembly hall participating in an EduQuizz live competition"
                    fallbackTitle="EduQuizz Live Arena"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* EduSmart Systems Promotional Section */}
        <EduSmartPromoSection promoItems={promoMedia} />
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E9E4F2] dark:border-[#241D3A] py-10 bg-white dark:bg-[#120E1D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <EduQuizzMark size={24} />
            <span className="font-display font-bold text-base">EduQuizz</span>
            <span className="text-xs text-[#6B6285] dark:text-[#988EB5]">
              · A product of EduSmart Systems · eduquizz.edusmart.co.ke
            </span>
          </div>
          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
            Play. Learn. Compete. Excel. · Kenyan CBC Grades 1–12
          </p>
        </div>
      </footer>
    </div>
  );
}
