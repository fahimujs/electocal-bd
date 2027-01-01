import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  HelpCircle,
  Lightbulb,
} from 'lucide-react';
import { PageId } from '../types/electrical';
import { CALCULATOR_STUDY_GUIDES } from '../data/studyGuides';
import { usePlatformPrefs } from '../utils/platformContext';
import { MathFormula } from './MathFormula';

interface StudyModePanelProps {
  pageId: PageId;
}

export function StudyModePanel({ pageId }: StudyModePanelProps) {
  const { studyMode, toggleStudyMode } = usePlatformPrefs();
  const [openViva, setOpenViva] = useState<number | null>(0);
  const guide = CALCULATOR_STUDY_GUIDES[pageId];

  if (!studyMode || !guide) return null;

  return (
    <section
      aria-label="Study and Learning Mode Guide"
      data-testid="study-mode-panel"
      className="no-print rounded-2xl bg-indigo-50/75 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-indigo-200/80 dark:border-indigo-800/60">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-700 dark:bg-indigo-500 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Study Mode
            </p>
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mt-0.5">
              {guide.titleEn}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleStudyMode}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-xs font-semibold text-indigo-800 dark:text-indigo-200 cursor-pointer"
        >
          Hide Study Mode
        </button>
      </div>

      {/* 1. Formula Explanation & Symbol Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/60 p-4 space-y-2.5">
          <h3 className="text-xs font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
            <BookOpenCheck className="w-4 h-4" />
            <span>Formula Explanation</span>
          </h3>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 overflow-x-auto">
            <MathFormula
              expression={guide.formulaExpr}
              className="text-xs text-[#0B1F3A] dark:text-amber-300"
            />
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {guide.formulaExplainEn}
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/60 p-4 space-y-2">
          <h3 className="text-xs font-bold text-indigo-900 dark:text-indigo-300">
            Symbol Reference
          </h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {guide.symbols.map((s) => (
              <li key={s.symbol} className="py-1.5 flex items-baseline gap-2.5">
                <span className="font-mono-num font-extrabold text-[#0B1F3A] dark:text-amber-300 min-w-[68px]">
                  {s.symbol}
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  {s.meaningEn}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 2. Step-by-Step Solution & Practical Bangladesh Example */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/60 p-4 space-y-2">
          <h3 className="text-xs font-bold text-indigo-900 dark:text-indigo-300">
            Step-by-Step Method
          </h3>
          <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            {guide.workedSteps.map((step, i) => (
              <li key={i} className="leading-relaxed">
                {step}
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/60 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 mb-1">
              <Lightbulb className="w-4 h-4" />
              <span>Worked Example</span>
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {guide.practicalExampleEn}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 mb-1">
              <AlertCircle className="w-4 h-4" />
              <span>Common Mistakes</span>
            </h3>
            <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
              {guide.commonMistakes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 3. Viva Questions & Model Answers */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/60 p-4 space-y-2">
        <h3 className="text-xs font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
          <HelpCircle className="w-4 h-4" />
          <span>Viva Questions</span>
        </h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {guide.vivaQuestions.map((vq, idx) => {
            const expanded = openViva === idx;
            return (
              <div key={idx} className="py-2 first:pt-1 last:pb-0">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenViva(expanded ? null : idx)}
                  className="w-full flex items-center justify-between gap-2 text-left text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <span>Q{idx + 1}. {vq.q}</span>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                  )}
                </button>
                {expanded && (
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-lg leading-relaxed">
                    <strong>Answer:</strong> {vq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
