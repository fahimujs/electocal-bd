import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALLED_STORAGE_KEY = 'electrocalc_pwa_installed';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream
  );
}

function readPersistedInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedInstalled(val: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (val) {
      window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(INSTALLED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

// Module-level shared PWA install state so early beforeinstallprompt events
// are never missed and all install buttons/banners hide synchronously on install.
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled: boolean = detectStandalone() || readPersistedInstalled();
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  if (detectStandalone()) {
    sharedIsInstalled = true;
    writePersistedInstalled(true);
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    // If the browser fires beforeinstallprompt, the app is currently NOT installed
    if (!detectStandalone()) {
      sharedIsInstalled = false;
      writePersistedInstalled(false);
    }
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    sharedIsInstalled = true;
    writePersistedInstalled(true);
    notifyListeners();
  });

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  mediaQuery.addEventListener?.('change', (e: MediaQueryListEvent) => {
    if (e.matches) {
      sharedDeferredPrompt = null;
      sharedIsInstalled = true;
      writePersistedInstalled(true);
      notifyListeners();
    }
  });
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS] = useState<boolean>(() => detectIOS());

  useEffect(() => {
    const sync = () => setTick((t) => t + 1);
    listeners.add(sync);
    // Check installed related apps API when available on Chromium mobile
    const nav = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ platform?: string }>>;
    };
    if (typeof nav.getInstalledRelatedApps === 'function') {
      nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (apps && apps.length > 0 && !sharedIsInstalled) {
            sharedIsInstalled = true;
            sharedDeferredPrompt = null;
            writePersistedInstalled(true);
            notifyListeners();
          }
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'manual'> => {
    if (!sharedDeferredPrompt) return 'manual';
    const promptEvent = sharedDeferredPrompt;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    sharedDeferredPrompt = null;
    if (outcome === 'accepted') {
      sharedIsInstalled = true;
      writePersistedInstalled(true);
    }
    notifyListeners();
    return outcome;
  }, []);

  const markAsInstalled = useCallback(() => {
    sharedDeferredPrompt = null;
    sharedIsInstalled = true;
    writePersistedInstalled(true);
    notifyListeners();
  }, []);

  return {
    isInstallable: Boolean(sharedDeferredPrompt),
    isInstalled: sharedIsInstalled,
    isIOS,
    triggerInstall,
    markAsInstalled,
  };
}
