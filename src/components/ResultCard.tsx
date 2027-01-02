import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSpreadsheet,
  FileText,
  Printer,
  Share2,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import type { VerificationSummary } from '../utils/electricalCore';
import { EngineeringVerificationPanel } from './EngineeringVerificationPanel';
import { MathFormula } from './MathFormula';
import { getCanonicalShareUrl } from '../utils/seoMeta';

interface ResultCardProps {
  calculatorId: PageId;
  calculatorTitle: string;
  defaultProjectName: string;
  primaryLabel: string;
  primaryAnswer: string;
  statusBadge?: { text: string; variant: 'pass' | 'warn' | 'fail' };
  metrics: { label: string; value: string }[];
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
  inputsRecord: Record<string, unknown>;
  onSaveProject: (entry: SavedCalculation) => void;
  verification?: VerificationSummary;
  extraExportSections?: {
    title: string;
    headers: string[];
    rows: (string | number)[][];
  }[];
  extraContent?: React.ReactNode;
}

export function ResultCard({
  calculatorId,
  calculatorTitle,
  defaultProjectName,
  primaryLabel,
  primaryAnswer,
  statusBadge,
  metrics,
  formulaUsed,
  steps,
  recommendationEn,
  recommendationBn,
  inputsRecord,
  onSaveProject,
  verification,
  extraExportSections,
  extraContent,
}: ResultCardProps) {
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [projectName, setProjectName] = useState(defaultProjectName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'excel' | null>(null);

  const shareUrl = getCanonicalShareUrl(calculatorId);

  const buildPlainTextSummary = () => {
    const metricLines = metrics.map((m) => `• ${m.label}: ${m.value}`).join('\n');
    const verLine = verification ? `\nVerification: ${verification.overallStatus}` : '';
    return `ElectroCalc BD — ${calculatorTitle}\nResult (${primaryLabel}): ${primaryAnswer}${verLine}\n\nKey Values:\n${metricLines}\n\nRecommendation: ${recommendationEn}\n\nLink: ${shareUrl}`;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextSummary());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    const text = buildPlainTextSummary();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ElectroCalc BD: ${calculatorTitle}`,
          text,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore
    }
    setShared(true);
    setTimeout(() => setShared(false), 2200);
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: SavedCalculation = {
      id: `proj_${Date.now()}`,
      name: projectName.trim() || defaultProjectName,
      calculatorId,
      calculatorTitle,
      createdAt: new Date().toISOString(),
      verificationStatus: verification?.overallStatus ?? statusBadge?.text,
      summary: metrics
        .slice(0, 3)
        .map((m) => `${m.label}: ${m.value}`)
        .join(' · '),
      primaryAnswer,
      inputs: inputsRecord,
      resultSnapshot: {
        formulaUsed,
        steps,
        metrics,
        recommendationEn,
        recommendationBn,
      },
    };
    onSaveProject(entry);
    setSaveOpen(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const { exportStandardCalculationPdf } = await import('../utils/standardReportExport');
      exportStandardCalculationPdf({
        calculatorTitle,
        projectName: projectName.trim() || defaultProjectName,
        primaryLabel,
        primaryAnswer,
        statusText: statusBadge?.text,
        metrics,
        inputsRecord,
        formulaUsed,
        steps,
        recommendationEn,
        recommendationBn,
        verification,
        extraSections: extraExportSections,
      });
    } finally {
      setExporting(null);
    }
  };

  const handleExportExcel = async () => {
    setExporting('excel');
    try {
      const { exportStandardCalculationExcel } = await import('../utils/standardReportExport');
      exportStandardCalculationExcel({
        calculatorTitle,
        projectName: projectName.trim() || defaultProjectName,
        primaryLabel,
        primaryAnswer,
        statusText: statusBadge?.text,
        metrics,
        inputsRecord,
        formulaUsed,
        steps,
        recommendationEn,
        recommendationBn,
        verification,
        extraSections: extraExportSections,
      });
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const isFail =
    statusBadge?.variant === 'fail' ||
    (!statusBadge && verification?.overallStatus === 'FAIL');

  return (
    <section
      aria-label="Calculation Result"
      className={
        isFail
          ? 'rounded-2xl bg-rose-50/85 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-800/70 p-5 sm:p-6 shadow-sm space-y-5'
          : 'rounded-2xl bg-emerald-50/85 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 p-5 sm:p-6 shadow-sm space-y-5'
      }
    >
      {/* Top Primary Answer & Status */}
      <div
        className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b ${
          isFail
            ? 'border-rose-200/80 dark:border-rose-800/60'
            : 'border-emerald-200/80 dark:border-emerald-800/60'
        }`}
      >
        <div>
          <div
            className={`flex flex-wrap items-center gap-2 text-xs font-semibold ${
              isFail
                ? 'text-rose-800 dark:text-rose-300'
                : 'text-emerald-800 dark:text-emerald-300'
            }`}
          >
            {isFail ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{primaryLabel}</span>
            {statusBadge && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    statusBadge.variant === 'fail'
                      ? 'text-red-700 dark:text-red-400 font-bold'
                      : statusBadge.variant === 'warn'
                      ? 'text-amber-700 dark:text-amber-400 font-bold'
                      : 'text-emerald-700 dark:text-emerald-300 font-bold'
                  }
                >
                  {statusBadge.text}
                </span>
              </>
            )}
            {verification && !statusBadge && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    verification.overallStatus === 'FAIL'
                      ? 'text-red-700 dark:text-red-400 font-bold'
                      : verification.overallStatus === 'PASS'
                      ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                      : 'text-amber-700 dark:text-amber-400 font-bold'
                  }
                >
                  {verification.overallStatus}
                </span>
              </>
            )}
          </div>
          <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-emerald-100 tracking-tight">
            {primaryAnswer}
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{shared ? 'Copied' : 'Share'}</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExportPdf()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 disabled:opacity-60 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            <span>{exporting === 'pdf' ? 'PDF...' : 'PDF'}</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExportExcel()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 disabled:opacity-60 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>{exporting === 'excel' ? 'Excel...' : 'Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProjectName(defaultProjectName);
              setSaveOpen((prev) => !prev);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-[#132f55] dark:hover:bg-amber-400 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Project</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            aria-label="Print result"
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Save Project Form */}
      {saveOpen && (
        <form
          onSubmit={handleConfirmSave}
          className="no-print p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="save-project-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Project / Calculation Name
            </label>
            <input
              id="save-project-name"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Uttara Sector 10 Residential Building"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              Confirm Save
            </button>
            <button
              type="button"
              onClick={() => setSaveOpen(false)}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {savedNotice && (
        <div className="no-print text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/50 px-3.5 py-2 rounded-lg">
          Saved to My Projects.
        </div>
      )}

      {/* Key Metrics Grid */}
      {metrics.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {metrics.map((m, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200/70 dark:border-emerald-800/50"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{m.label}</p>
              <p className="mt-1 text-base font-bold font-mono-num text-slate-900 dark:text-slate-100">
                {m.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {extraContent}

      {/* Practical Recommendation */}
      {recommendationEn && (
        <div className="p-4 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200/70 dark:border-emerald-800/50 space-y-1.5">
          <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
            Recommendation
          </h3>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {recommendationEn}
          </p>
        </div>
      )}

      {/* Optional Engineering Verification Panel (Section 6) */}
      {verification && <EngineeringVerificationPanel summary={verification} />}

      {/* Collapsible Detailed Calculation (Formula + Step-by-Step) */}
      {(formulaUsed || steps.length > 0) && (
        <div className="rounded-xl bg-white/95 dark:bg-slate-900/90 border border-emerald-200/80 dark:border-emerald-800/60 overflow-hidden">
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
          >
            <div>
              <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                Detailed Calculation
              </span>
              <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                {steps.length} step{steps.length === 1 ? '' : 's'} · Formula &amp; substitutions
              </span>
            </div>
            {detailsOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {detailsOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              {formulaUsed && (
                <div className="rounded-xl bg-[#0B1F3A] text-amber-300 dark:bg-slate-950 p-3.5 overflow-x-auto">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    Formula Used
                  </p>
                  <MathFormula expression={formulaUsed} />
                </div>
              )}

              {steps.length > 0 && (
                <ol className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  {steps.map((step, idx) => (
                    <li
                      key={idx}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60"
                    >
                      <MathFormula expression={step} compact />
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
