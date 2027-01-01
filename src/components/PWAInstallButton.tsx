import React, { useState } from 'react';
import { Check, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer';
  onAfterClick?: () => void;
}

export function PWAInstallButton({ variant = 'header', onAfterClick }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, triggerInstall, markAsInstalled } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Completely hide once added to Home Screen / installed
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await triggerInstall();
      if (outcome === 'accepted') {
        onAfterClick?.();
      }
      return;
    }
    setGuideOpen(true);
  };

  const handleConfirmAdded = () => {
    markAsInstalled();
    setGuideOpen(false);
    onAfterClick?.();
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Add ElectroCalc BD to Home Screen"
          title="Add to Home Screen"
          className="min-h-[38px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Add to Home Screen</span>
        </button>
      )}

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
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
                  <h2 id="pwa-install-guide-title" className="text-sm font-bold text-white">
                    Add to Home Screen
                  </h2>
                  <p className="text-[11px] text-slate-300">Install ElectroCalc BD on your device</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              {isIOS ? (
                <ol className="space-y-2.5 list-decimal pl-4 leading-relaxed">
                  <li>
                    Open this site in <strong>Safari</strong> on your iPhone or iPad.
                  </li>
                  <li>
                    Tap the{' '}
                    <Share className="w-3.5 h-3.5 inline align-text-bottom mx-0.5 text-sky-600" />{' '}
                    <strong>Share</strong> button at the bottom bar.
                  </li>
                  <li>
                    Tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 list-decimal pl-4 leading-relaxed">
                  <li>
                    Open this site in <strong>Chrome</strong> or <strong>Edge</strong> on your phone
                    or PC.
                  </li>
                  <li>
                    Tap the browser menu (<strong>⋮</strong>) in the top-right corner.
                  </li>
                  <li>
                    Select <strong>Add to Home screen</strong> or <strong>Install app</strong>, then
                    confirm <strong>Add</strong>.
                  </li>
                </ol>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmAdded}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
