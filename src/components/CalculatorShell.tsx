import React from 'react';
import { AlertTriangle, GraduationCap, Pin, PinOff } from 'lucide-react';
import { PageId } from '../types/electrical';
import { usePlatformPrefs } from '../utils/platformContext';
import { CalcIcon } from './IconMap';
import { SeoGuideSection } from './SeoGuideSection';
import { StudyModePanel } from './StudyModePanel';
import { UnitConverterBar } from './UnitConverterBar';

interface CalculatorShellProps {
  pageId: PageId;
  iconName: string;
  title: string;
  bnTitle?: string;
  description: string;
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  errorMsg?: string | null;
  showUnitConverter?: boolean;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export function CalculatorShell({
  pageId,
  iconName,
  title,
  bnTitle,
  description,
  isFavourite,
  onToggleFavourite,
  errorMsg,
  showUnitConverter = true,
  headerAction,
  children,
}: CalculatorShellProps) {
  const { studyMode, toggleStudyMode } = usePlatformPrefs();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0B1F3A] dark:bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <CalcIcon name={iconName} className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A] dark:text-white tracking-tight text-balance">
                {title}
              </h1>
              {bnTitle && (
                <p className="font-bangla text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                  {bnTitle}
                </p>
              )}
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                {description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            {headerAction}
            <button
              type="button"
              onClick={toggleStudyMode}
              aria-pressed={studyMode}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                studyMode
                  ? 'bg-[#0B1F3A] border-[#0B1F3A] text-amber-300 dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>{studyMode ? 'Hide Study Guide' : 'Study Mode'}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleFavourite(pageId)}
              aria-label={isFavourite ? `Unpin ${title}` : `Pin ${title}`}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isFavourite
                  ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/40 dark:text-amber-300'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {isFavourite ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
              <span>{isFavourite ? 'Pinned' : 'Pin'}</span>
            </button>
          </div>
        </div>

        {showUnitConverter && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <UnitConverterBar />
          </div>
        )}
      </div>

      {/* Optional Study & Learning Mode Panel */}
      <StudyModePanel pageId={pageId} />

      {/* Validation Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-800 dark:text-red-200">
              {errorMsg}
            </p>
            <p className="text-xs text-red-600 dark:text-red-300/90 mt-0.5">
              Check the highlighted fields and enter valid positive numbers.
            </p>
          </div>
        </div>
      )}

      {children}

      {/* SEO Internal Links, Answer-First Bangla Guide & FAQ */}
      <SeoGuideSection pageId={pageId} />
    </div>
  );
}
