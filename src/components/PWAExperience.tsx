import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall, usePWAUpdate } from '../hooks/usePWA.ts';
import { Button, Card, EduQuizzMark, Modal } from './ui/DesignSystem.tsx';

function IOSInstallGuideModal({
  open,
  onClose,
  isIOSSafari,
}: {
  open: boolean;
  onClose: () => void;
  isIOSSafari: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Install EduQuiz on iPhone & iPad" maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#F3EEFF] dark:bg-[#22193D] border border-[#CFC0FA] dark:border-[#493482]">
          <EduQuizzMark size={36} />
          <div>
            <p className="text-sm font-bold font-display text-[#2E1065] dark:text-white">
              EduQuiz by EduSmart Systems
            </p>
            <p className="text-xs text-[#5B21B6] dark:text-[#DDD6FE]">
              iOS requires your confirmation via Safari&apos;s Add to Home Screen menu.
            </p>
          </div>
        </div>

        {!isIOSSafari && (
          <div className="p-3 rounded-2xl bg-[#FEF9C3] dark:bg-[#3A3010] border border-[#FDE047] dark:border-[#7A641D] text-xs text-[#5C4104] dark:text-[#FEFCE8]">
            Tip: For the smoothest home-screen installation on iPhone or iPad, open{' '}
            <strong>eduquizz.edusmart.co.ke</strong> in <strong>Safari</strong>.
          </div>
        )}

        <ol className="space-y-3 text-sm text-[#362E4E] dark:text-[#DDD6FE]">
          <li className="flex items-start gap-3 p-3 rounded-2xl bg-[#EAF6FF] dark:bg-[#122840] border border-[#B3DCFC] dark:border-[#275685]">
            <span className="w-7 h-7 rounded-xl bg-white dark:bg-[#19142B] text-[#0369A1] dark:text-[#7DD3FC] font-bold text-xs flex items-center justify-center shrink-0">
              1
            </span>
            <div className="flex-1">
              <p className="font-semibold text-[#0C3559] dark:text-white flex items-center gap-1.5">
                Tap the Share button <Share className="w-4 h-4 text-[#0284C7] inline" />
              </p>
              <p className="text-xs text-[#0C4A6E] dark:text-[#BAE6FD] mt-0.5">
                Look at the bottom toolbar in Safari (or the top-right toolbar on iPad).
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 p-3 rounded-2xl bg-[#E8FBF3] dark:bg-[#0F2D25] border border-[#9FE8CA] dark:border-[#1E6352]">
            <span className="w-7 h-7 rounded-xl bg-white dark:bg-[#19142B] text-[#047857] dark:text-[#6EE7B7] font-bold text-xs flex items-center justify-center shrink-0">
              2
            </span>
            <div className="flex-1">
              <p className="font-semibold text-[#064E3B] dark:text-white flex items-center gap-1.5">
                Select Add to Home Screen <PlusSquare className="w-4 h-4 text-[#059669] inline" />
              </p>
              <p className="text-xs text-[#065F46] dark:text-[#A7F3D0] mt-0.5">
                Scroll down the Share sheet until you see &ldquo;Add to Home Screen&rdquo;.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 p-3 rounded-2xl bg-[#FFF3E6] dark:bg-[#332013] border border-[#FBD2A5] dark:border-[#784821]">
            <span className="w-7 h-7 rounded-xl bg-white dark:bg-[#19142B] text-[#B45309] dark:text-[#FCD34D] font-bold text-xs flex items-center justify-center shrink-0">
              3
            </span>
            <div className="flex-1">
              <p className="font-semibold text-[#5C2505] dark:text-white">
                Tap &ldquo;Add&rdquo; to confirm
              </p>
              <p className="text-xs text-[#7C2D12] dark:text-[#FEF3C7] mt-0.5">
                EduQuiz will appear on your home screen and open full-screen with your saved account.
              </p>
            </div>
          </li>
        </ol>

        <div className="flex justify-end pt-1">
          <Button tint="lavender" onClick={onClose}>
            Got It
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Persistent on-demand Install EduQuiz button for headers, sidebars, drawers, and Profile Settings.
 * Automatically suppresses itself when EduQuiz is already running in standalone installed mode.
 */
export function PWAInstallButton({
  compact = false,
  className = '',
  showStatusCard = false,
}: {
  compact?: boolean;
  className?: string;
  showStatusCard?: boolean;
}) {
  const { canPromptInstall, isInstalled, isIOS, isIOSSafari, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (showStatusCard) {
    return (
      <>
        <Card tint={isInstalled ? 'mint' : 'lavender'} className={className}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/85 dark:bg-[#19142B] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
              </div>
              <div>
                <h3 className="text-base font-bold font-display">
                  {isInstalled ? 'EduQuiz App Installed' : 'Install EduQuiz App'}
                </h3>
                <p className="mt-1 text-xs sm:text-sm opacity-90">
                  {isInstalled
                    ? 'You are running EduQuiz in standalone app mode with your synced account and live arena support.'
                    : canPromptInstall
                      ? 'Install EduQuiz directly on your device for instant home-screen launch and standalone full-screen experience.'
                      : isIOS
                        ? 'Add EduQuiz to your iPhone or iPad Home Screen via Safari Share → Add to Home Screen.'
                        : 'On supported browsers (Chrome, Edge, Android), use the browser install icon in the address bar or menu to install EduQuiz.'}
                </p>
              </div>
            </div>

            {!isInstalled && canPromptInstall && (
              <Button
                tint="mint"
                disabled={installing}
                onClick={async () => {
                  setInstalling(true);
                  await install();
                  setInstalling(false);
                }}
              >
                <Download className="w-4 h-4" />
                {installing ? 'Opening Prompt...' : 'Install EduQuiz'}
              </Button>
            )}

            {!isInstalled && !canPromptInstall && isIOS && (
              <Button tint="sky" onClick={() => setShowIOSGuide(true)}>
                <Share className="w-4 h-4" />
                iOS Install Guide
              </Button>
            )}
          </div>
        </Card>
        <IOSInstallGuideModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          isIOSSafari={isIOSSafari}
        />
      </>
    );
  }

  // Already installed: suppress install buttons cleanly
  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android / Desktop install prompt
  if (canPromptInstall) {
    return (
      <Button
        type="button"
        size={compact ? 'sm' : 'md'}
        tint="mint"
        disabled={installing}
        onClick={async () => {
          setInstalling(true);
          await install();
          setInstalling(false);
        }}
        className={className}
      >
        <Download className="w-4 h-4" />
        <span>{compact ? 'Install App' : 'Install EduQuiz'}</span>
      </Button>
    );
  }

  // iOS Safari guided installation
  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          size={compact ? 'sm' : 'md'}
          tint="sky"
          onClick={() => setShowIOSGuide(true)}
          className={className}
        >
          <Share className="w-4 h-4" />
          <span>{compact ? 'Install iOS' : 'Install on iOS'}</span>
        </Button>
        <IOSInstallGuideModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          isIOSSafari={isIOSSafari}
        />
      </>
    );
  }

  return null;
}

/**
 * Automatic non-intrusive EduQuiz installation invitation card.
 * Never appears while installed, while dismissed recently, or during an active live quiz.
 */
export function PWAInstallInvitation({ suppress = false }: { suppress?: boolean }) {
  const {
    canPromptInstall,
    isInstalled,
    isIOS,
    isIOSSafari,
    dismissedAutoInvite,
    dismissAutoInvite,
    install,
  } = usePWAInstall();

  const [readyToShow, setReadyToShow] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (isInstalled || dismissedAutoInvite || suppress) return;
    if (!canPromptInstall && !isIOS) return;

    const timer = window.setTimeout(() => {
      setReadyToShow(true);
    }, 3500);

    return () => window.clearTimeout(timer);
  }, [canPromptInstall, isIOS, isInstalled, dismissedAutoInvite, suppress]);

  const shouldRender =
    readyToShow && !suppress && !isInstalled && !dismissedAutoInvite && (canPromptInstall || isIOS);

  if (!shouldRender && !showIOSGuide) {
    return null;
  }

  return (
    <>
      {shouldRender && (
        <aside
          role="dialog"
          aria-label="Install EduQuiz application"
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[400px] z-40 no-print animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="rounded-3xl p-5 bg-[#FAF5FF] dark:bg-[#1E1636] border border-[#C4B5FD] dark:border-[#533D94] border-b-[5px] border-b-[#8B5CF6] dark:border-b-[#0D081D] shadow-[0_20px_40px_-14px_rgba(76,29,149,0.42),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <EduQuizzMark size={40} />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#FDE047]">
                    EduSmart Systems · Installable App
                  </p>
                  <h2 className="text-base font-extrabold font-display text-[#171226] dark:text-white leading-tight">
                    GET THE FULL EDUQUIZ EXPERIENCE!
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissAutoInvite}
                aria-label="Continue on website"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-xl text-[#5C5375] dark:text-[#BDB4D6] hover:bg-[#EAE0FF] dark:hover:bg-[#2F2354] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-3 text-xs sm:text-sm text-[#433A5E] dark:text-[#DDD6FE] leading-relaxed">
              Install EduQuiz on your device for quick access to live quizzes, assignments, competitions and your learning progress.
            </p>

            {isIOS && !canPromptInstall && (
              <p className="mt-2 text-[11px] font-medium text-[#6D28D9] dark:text-[#FDE047]">
                On iPhone &amp; iPad, tap below for the quick Safari Share → Add to Home Screen steps.
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {canPromptInstall ? (
                <Button
                  type="button"
                  size="sm"
                  tint="mint"
                  disabled={installing}
                  onClick={async () => {
                    setInstalling(true);
                    await install();
                    setInstalling(false);
                  }}
                  className="flex-1"
                >
                  <Download className="w-4 h-4" />
                  <span>{installing ? 'INSTALLING...' : 'INSTALL NOW'}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  tint="sky"
                  onClick={() => {
                    setShowIOSGuide(true);
                    dismissAutoInvite();
                  }}
                  className="flex-1"
                >
                  <Share className="w-4 h-4" />
                  <span>HOW TO INSTALL</span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                tint="butter"
                onClick={dismissAutoInvite}
              >
                CONTINUE ON WEBSITE
              </Button>
            </div>
          </div>
        </aside>
      )}

      <IOSInstallGuideModal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        isIOSSafari={isIOSSafari}
      />
    </>
  );
}

/**
 * Reliable service worker update prompt + transparent offline connectivity indicator.
 * Suppresses update prompt during active Live Arena sessions so live quizzes are never interrupted.
 */
export function PWASystemBanners({ isLiveArenaActive = false }: { isLiveArenaActive?: boolean }) {
  const { isOnline, justReconnected } = useOnlineStatus();
  const { needRefresh, applyUpdate, dismissUpdate } = usePWAUpdate();

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:right-auto z-40 flex flex-col gap-2.5 max-w-md pointer-events-none no-print">
      {/* Honest Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto rounded-2xl p-3.5 bg-[#FFF1E0] dark:bg-[#3D2414] border border-[#FDBA74] dark:border-[#7D4722] border-b-[4px] border-b-[#F59E0B] text-[#7C2D12] dark:text-[#FFF7ED] shadow-lg flex items-start gap-3"
        >
          <WifiOff className="w-5 h-5 shrink-0 mt-0.5 text-[#D97706] dark:text-[#FBBF24]" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold">You are offline</p>
            <p className="mt-0.5 opacity-90">
              Cached screens remain viewable. Live multiplayer quizzes, sign-in, assignment submission, and database updates require an internet connection.
            </p>
          </div>
        </div>
      )}

      {/* Brief Reconnection Notice */}
      {isOnline && justReconnected && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto rounded-2xl px-4 py-3 bg-[#DCFCE7] dark:bg-[#113D31] border border-[#86EFAC] dark:border-[#1E6B56] border-b-[4px] border-b-[#10B981] text-[#064E3B] dark:text-[#ECFDF5] shadow-lg flex items-center gap-2.5 text-xs font-semibold"
        >
          <Wifi className="w-4 h-4 shrink-0 text-[#059669] dark:text-[#34D399]" />
          <span>Back online — EduQuiz live quizzes and cloud sync are ready.</span>
        </div>
      )}

      {/* New App Version Ready Banner (deferred if user is inside Live Arena) */}
      {needRefresh && !isLiveArenaActive && (
        <div
          role="alert"
          className="pointer-events-auto rounded-2xl p-4 bg-[#EAE0FF] dark:bg-[#281A4B] border border-[#C4B5FD] dark:border-[#5B3CA6] border-b-[4px] border-b-[#8B5CF6] text-[#2E1065] dark:text-[#F5F3FF] shadow-xl flex flex-col gap-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-[#6D28D9] dark:text-[#FDE047] mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-sm font-display">New EduQuiz update available</p>
              <p className="mt-0.5 opacity-90">
                Refresh now to load the latest improvements safely without losing your saved account.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" tint="mint" onClick={() => void applyUpdate()}>
              <RefreshCw className="w-3.5 h-3.5" />
              Update &amp; Refresh
            </Button>
            <Button type="button" size="sm" tint="butter" onClick={dismissUpdate}>
              Later
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
