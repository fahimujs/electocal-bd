import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Send, X, Zap } from 'lucide-react';

const TELEGRAM_USERNAME = 'Shorif_331';
const AUTO_CLOSE_MS = 5000;

export function WelcomePopup() {
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(AUTO_CLOSE_MS);
  const lastTickRef = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVisible(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible]);

  useEffect(() => {
    if (!visible || paused) {
      lastTickRef.current = null;
      return;
    }

    lastTickRef.current = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsed = lastTickRef.current ? now - lastTickRef.current : 100;
      lastTickRef.current = now;
      setRemainingMs((prev) => {
        const next = prev - elapsed;
        if (next <= 0) {
          setVisible(false);
          return 0;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [visible, paused]);

  if (!visible) return null;

  const secondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));
  const telegramUrl = `https://t.me/${TELEGRAM_USERNAME}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-popup-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-md animate-welcome-backdrop"
      onClick={() => setVisible(false)}
    >
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[392px] rounded-[28px] overflow-hidden bg-white/92 dark:bg-[#0B1324]/92 backdrop-blur-2xl border border-slate-200/80 dark:border-white/12 shadow-[0_28px_80px_-16px_rgba(2,6,23,0.45)] dark:shadow-[0_28px_80px_-16px_rgba(0,0,0,0.75)] animate-welcome-card"
      >
        {/* Subtle luminous top-edge specular highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/75 to-transparent"
        />

        {/* Soft ambient radial light wash (GPU-lightweight gradient, no stacked blur thrashing) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -left-16 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.22)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(251,191,36,0.16)_0%,transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-16 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(14,165,233,0.18)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(56,189,248,0.16)_0%,transparent_70%)]"
        />

        <div className="relative p-6 space-y-5">
          {/* Top Row: Brand Identity + Prominent Modern Red Close Button */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-[#0B1F3A] dark:bg-amber-400/15 border border-slate-900/10 dark:border-amber-400/25 text-amber-400 flex items-center justify-center shrink-0 shadow-[0_8px_20px_-6px_rgba(11,31,58,0.45)]">
                <Zap className="w-5 h-5 fill-current" />
              </span>
              <div className="min-w-0">
                <h2
                  id="welcome-popup-title"
                  className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white leading-snug truncate"
                >
                  ElectroCalc BD
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  By <span className="text-slate-800 dark:text-amber-300 font-semibold">Mohammad Shoriful Islam</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVisible(false)}
              aria-label="Close popup"
              title="Close"
              className="w-9 h-9 rounded-full bg-red-500 hover:bg-red-600 active:scale-95 text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_-4px_rgba(239,68,68,0.6)] ring-1 ring-red-400/50 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1324]"
            >
              <X className="w-4 h-4 stroke-[2.75]" />
            </button>
          </div>

          {/* Hairline Divider */}
          <div className="h-px w-full bg-gradient-to-r from-slate-200/80 via-slate-200/50 to-transparent dark:from-white/10 dark:via-white/5 dark:to-transparent" />

          {/* Clean Editorial Message */}
          <div className="space-y-2">
            <p className="font-bangla text-[14.5px] font-medium text-slate-800 dark:text-slate-100 leading-[1.65]">
              কোনো হিসাব বা সাইটে কোনো ভুল নজরে পড়লে অনুগ্রহ করে টেলিগ্রামে জানাবেন, দ্রুত ঠিক করে দেওয়া হবে।
            </p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Spotted an error or calculation issue? Message on Telegram for a quick fix.
            </p>
          </div>

          {/* Sleek Modern Telegram CTA */}
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group w-full min-h-[46px] px-4 py-3 rounded-2xl bg-gradient-to-r from-[#0B1F3A] via-[#0F2A4D] to-[#17467A] dark:from-[#229ED9] dark:via-[#1E92CA] dark:to-[#1880B5] hover:brightness-110 active:scale-[0.985] text-white text-sm font-semibold flex items-center justify-between gap-3 shadow-[0_12px_28px_-8px_rgba(11,31,58,0.45)] dark:shadow-[0_12px_28px_-8px_rgba(34,158,217,0.45)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1324]"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-[#229ED9] dark:bg-white/20 text-white flex items-center justify-center shrink-0">
                <Send className="w-3.5 h-3.5" />
              </span>
              <span className="truncate">Telegram @{TELEGRAM_USERNAME}</span>
            </span>
            <ArrowUpRight className="w-4 h-4 shrink-0 text-white/75 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-150" />
          </a>

          {/* Minimal Footer Row */}
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-0.5">
            <span className="font-mono-num tabular-nums">
              {paused ? 'Paused while reading' : `Closes in ${secondsLeft}s`}
            </span>
            <button
              type="button"
              onClick={() => setVisible(false)}
              className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium transition-colors cursor-pointer"
            >
              Continue
            </button>
          </div>
        </div>

        {/* Silky Smooth 5-Second Bottom Countdown Bar */}
        <div className="h-[3px] w-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full w-full bg-gradient-to-r from-amber-500 via-amber-400 to-sky-500 animate-welcome-countdown"
            style={{ animationPlayState: paused ? 'paused' : 'running' }}
          />
        </div>
      </div>
    </div>
  );
}

