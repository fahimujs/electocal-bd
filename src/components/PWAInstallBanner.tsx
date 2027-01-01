import React, { useEffect, useState } from 'react';
import { Check, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const DISMISS_SESSION_KEY = 'electrocalc_pwa_banner_dismissed';

export function PWAInstallBanner() {
  const { isInstallable, isInstalled, isIOS, triggerInstall, markAsInstalled } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (isInstalled) {
      setVisible(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(DISMISS_SESSION_KEY) === '1') {
        return;
      }
    } catch {
      // Ignore storage errors
    }

    // Show smoothly after the initial 5s welcome popup finishes
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 5200);

    return () => window.clearTimeout(timer);
  }, [isInstalled]);

  if (isInstalled || !visible) return null;

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await triggerInstall();
      if (outcome === 'accepted') {
        setVisible(false);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <div
        role="region"
        aria-label="Install ElectroCalc BD App"
        className="no-print fixed left-3 right-18 bottom-[72px] md:left-6 md:right-auto md:bottom-6 md:max-w-sm z-40 rounded-2xl bg-[#0B1F3A] text-white border border-amber-400/40 shadow-xl px-3.5 py-3 flex items-center gap-3"
      >
        <span className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
          <Smartphone className="w-4.5 h-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold leading-snug truncate">Install ElectroCalc BD</p>
          <p className="text-[11px] text-slate-300 leading-tight truncate">
            Add to Home Screen for offline access
          </p>
        </div>
        <button
          type="button"
          onClick={handleInstallClick}
          className="min-h-[34px] px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Add</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="banner-pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1F3A] px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </span>
                <div>
                  <h2 id="banner-pwa-guide-title" className="text-sm font-bold text-white">
                    Add to Home Screen
                  </h2>
                  <p className="text-[11px] text-slate-300">Works offline like a native app</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              {isIOS ? (
                <ol className="space-y-2.5 list-decimal pl-4 leading-relaxed">
                  <li>
                    Open in <strong>Safari</strong> on your iPhone or iPad.
                  </li>
                  <li>
                    Tap{' '}
                    <Share className="w-3.5 h-3.5 inline align-text-bottom mx-0.5 text-sky-600" />{' '}
                    <strong>Share</strong> at the bottom of Safari.
                  </li>
                  <li>
                    Tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 list-decimal pl-4 leading-relaxed">
                  <li>
                    Open this page in <strong>Chrome</strong> or <strong>Edge</strong>.
                  </li>
                  <li>
                    Tap the menu icon (<strong>⋮</strong>) in the browser corner.
                  </li>
                  <li>
                    Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                  </li>
                </ol>
              )}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    markAsInstalled();
                    setGuideOpen(false);
                    setVisible(false);
                  }}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>I Already Added It</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="w-full min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
