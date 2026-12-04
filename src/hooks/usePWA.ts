import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'eduquiz_pwa_invite_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Module-level store so deferredPrompt persists across React view transitions
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedListenersBound = false;
const promptSubscribers = new Set<() => void>();

function notifyPromptSubscribers() {
  promptSubscribers.forEach((cb) => cb());
}

function bindGlobalInstallListeners() {
  if (sharedListenersBound || typeof window === 'undefined') return;
  sharedListenersBound = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptSubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    notifyPromptSubscribers();
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectPlatform() {
  if (typeof window === 'undefined') {
    return { isIOS: false, isIOSSafari: false, isAndroid: false, isDesktop: true };
  }
  const ua = window.navigator.userAgent || '';
  const platform = window.navigator.platform || '';
  const maxTouch = window.navigator.maxTouchPoints || 0;

  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouch > 1);
  const isIOSSafari = isIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isDesktop = !isIOS && !isAndroid;

  return { isIOS, isIOSSafari, isAndroid, isDesktop };
}

function readDismissedRecently(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function usePWAInstall() {
  const [, forceTick] = useState(0);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [dismissedAutoInvite, setDismissedAutoInvite] = useState<boolean>(() => readDismissedRecently());
  const [{ isIOS, isIOSSafari, isAndroid, isDesktop }] = useState(() => detectPlatform());

  useEffect(() => {
    bindGlobalInstallListeners();

    const syncState = () => {
      setIsInstalled(detectStandalone());
      forceTick((n) => n + 1);
    };

    promptSubscribers.add(syncState);

    const mql = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => setIsInstalled(detectStandalone());
    mql.addEventListener?.('change', onDisplayChange);

    const onInstalled = () => setIsInstalled(true);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      promptSubscribers.delete(syncState);
      mql.removeEventListener?.('change', onDisplayChange);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismissAutoInvite = useCallback(() => {
    setDismissedAutoInvite(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!sharedDeferredPrompt) return 'unavailable';
    try {
      await sharedDeferredPrompt.prompt();
      const { outcome } = await sharedDeferredPrompt.userChoice;
      sharedDeferredPrompt = null;
      notifyPromptSubscribers();
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      dismissAutoInvite();
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [dismissAutoInvite]);

  const canPromptInstall = Boolean(sharedDeferredPrompt) && !isInstalled;

  return {
    canPromptInstall,
    isInstalled,
    isIOS,
    isIOSSafari,
    isAndroid,
    isDesktop,
    dismissedAutoInvite,
    dismissAutoInvite,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    let reconnectTimer: number | null = null;

    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => setJustReconnected(false), 4500);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
    };
  }, []);

  return { isOnline, justReconnected };
}

let swRegisteredOnce = false;
let sharedUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let sharedNeedRefresh = false;
const swListeners = new Set<() => void>();

function notifySwListeners() {
  swListeners.forEach((cb) => cb());
}

export function usePWAUpdate() {
  const [, setTick] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const sync = () => setTick((n) => n + 1);
    swListeners.add(sync);

    if (!swRegisteredOnce && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      swRegisteredOnce = true;
      try {
        sharedUpdateFn = registerSW({
          immediate: true,
          onNeedRefresh() {
            sharedNeedRefresh = true;
            notifySwListeners();
          },
          onRegisteredSW(_swUrl, registration) {
            if (registration) {
              // Check for service worker updates every 60 minutes without disrupting active work
              window.setInterval(() => {
                void registration.update().catch(() => {});
              }, 60 * 60 * 1000);
            }
          },
        });
      } catch {
        // Ignore service worker registration errors in restricted contexts
      }
    }

    return () => {
      swListeners.delete(sync);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    if (sharedUpdateFn) {
      sharedNeedRefresh = false;
      notifySwListeners();
      await sharedUpdateFn(true);
    } else {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  return {
    needRefresh: sharedNeedRefresh && !dismissed,
    applyUpdate,
    dismissUpdate,
  };
}
