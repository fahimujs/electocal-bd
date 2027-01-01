import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Cable,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Info,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { SavedCalculation } from '../types/electrical';
import {
  BreakerSelectionReport,
  MainDbResult,
  VerificationStatus,
} from '../utils/breakerEngine';
import {
  BreakerScheduleExportPayload,
  exportBreakerScheduleExcel,
  exportBreakerSchedulePdf,
} from '../utils/breakerExport';
import { MathFormula } from './MathFormula';

interface BreakerReportViewProps {
  report: BreakerSelectionReport;
  sectionTitle: string;
  totalLoadDisplay: string;
  totalLoadSub: string;
  projectName: string;
  onProjectNameChange: (name: string) => void;
  defaultProjectName: string;
  inputsRecord: Record<string, string | number | boolean>;
  onSaveProject: (entry: SavedCalculation) => void;
  exportPayload: BreakerScheduleExportPayload;
  mainDbResult?: MainDbResult | null;
  onApplyPhaseBalance?: () => void;
}

function getStatusBadgeStyle(status: VerificationStatus): {
  bg: string;
  border: string;
  text: string;
  bannerBg: string;
  tileTone: 'emerald' | 'red' | 'amber' | 'neutral';
} {
  switch (status) {
    case 'PASS':
      return {
        bg: 'bg-emerald-600 text-white',
        border: 'border-emerald-300 dark:border-emerald-700',
        text: 'text-emerald-800 dark:text-emerald-200',
        bannerBg:
          'from-emerald-50 to-teal-50/70 dark:from-emerald-950/40 dark:to-slate-900',
        tileTone: 'emerald',
      };
    case 'FAIL':
      return {
        bg: 'bg-red-600 text-white',
        border: 'border-red-300 dark:border-red-800',
        text: 'text-red-800 dark:text-red-200',
        bannerBg:
          'from-red-50 to-orange-50/50 dark:from-red-950/40 dark:to-slate-900',
        tileTone: 'red',
      };
    case 'DATA REQUIRED':
      return {
        bg: 'bg-amber-500 text-slate-950',
        border: 'border-amber-300 dark:border-amber-700',
        text: 'text-amber-900 dark:text-amber-200',
        bannerBg:
          'from-amber-50 to-yellow-50/50 dark:from-amber-950/30 dark:to-slate-900',
        tileTone: 'amber',
      };
    case 'ENGINEERING REVIEW REQUIRED':
    case 'PRELIMINARY':
      return {
        bg: 'bg-indigo-600 text-white',
        border: 'border-indigo-300 dark:border-indigo-700',
        text: 'text-indigo-900 dark:text-indigo-200',
        bannerBg:
          'from-indigo-50 to-sky-50/50 dark:from-indigo-950/30 dark:to-slate-900',
        tileTone: 'amber',
      };
  }
}

export function BreakerReportView({
  report,
  sectionTitle,
  totalLoadDisplay,
  totalLoadSub,
  projectName,
  onProjectNameChange,
  defaultProjectName,
  inputsRecord,
  onSaveProject,
  exportPayload,
  mainDbResult,
  onApplyPhaseBalance,
}: BreakerReportViewProps) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Reset collapsed state cleanly when switching sections
  useEffect(() => {
    setExportNotice(null);
  }, [sectionTitle]);

  const badge = getStatusBadgeStyle(report.verificationStatus);

  const handleCopy = async () => {
    const lines = [
      `ElectroCalc BD — ${projectName || defaultProjectName} (${sectionTitle})`,
      `Protection Status: ${report.verificationStatus}`,
      `Total Load: ${totalLoadDisplay} (${totalLoadSub})`,
      `Design Current: IB ${report.loadCurrentIB} A → I_design ${report.designCurrentA} A (+${report.marginPercentApplied}%)`,
      `Recommended Breaker: ${report.recommendedBreaker}`,
      `Breaker Rating: Frame ${report.frameRatingA} A | In ${report.ratedCurrentInA} A | Ir ${report.tripSettingIrA} A | Icu ${report.shortCircuit.breakerIcuKA} kA`,
      `Cable Size: ${report.cable.arrangementSummary} (Iz = ${report.cable.totalDeratedAmpacityA} A, ΔV = ${report.cable.vDropPercent}%)`,
      `RCCB / RCBO: ${report.rccb.deviceLabel}`,
      ...report.warnings.map((w) => `WARNING: ${w}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  const handleSave = () => {
    onSaveProject({
      id: `brk_${Date.now()}`,
      name: projectName.trim() || defaultProjectName,
      calculatorId: 'breaker',
      calculatorTitle: `Circuit Breaker — ${sectionTitle}`,
      createdAt: new Date().toISOString(),
      summary: `${report.verificationStatus} · ${totalLoadDisplay} · IB ${report.loadCurrentIB}A → ${report.recommendedBreaker}`,
      primaryAnswer: report.recommendedBreaker,
      inputs: inputsRecord,
      resultSnapshot: {
        formulaUsed: report.formulaUsed,
        steps: report.steps,
        metrics: [
          { label: 'Total Load', value: totalLoadDisplay },
          { label: 'Design Current', value: `${report.loadCurrentIB} A → ${report.designCurrentA} A` },
          { label: 'Recommended Breaker', value: report.recommendedBreaker },
          { label: 'Breaker Rating', value: `In ${report.ratedCurrentInA} A / Ir ${report.tripSettingIrA} A (Icu ${report.shortCircuit.breakerIcuKA} kA)` },
          { label: 'Cable Size', value: `${report.cable.parallelRuns} × ${report.cable.sizeDisplayPerRun} (Iz ${report.cable.totalDeratedAmpacityA} A)` },
          { label: 'Protection Status', value: report.verificationStatus },
        ],
        recommendationEn: report.recommendationEn,
        recommendationBn: report.recommendationBn,
      },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleExportPdf = () => {
    exportBreakerSchedulePdf(exportPayload, report);
    setExportNotice('PDF Load Schedule downloaded.');
    setTimeout(() => setExportNotice(null), 2800);
  };

  const handleExportExcel = () => {
    exportBreakerScheduleExcel(exportPayload, report);
    setExportNotice('Excel (.xlsx) Load Schedule downloaded.');
    setTimeout(() => setExportNotice(null), 2800);
  };

  return (
    <div className="space-y-4">
      {/* ============================================================
          1. SIMPLIFIED MAIN RESULT CARD (6 Core Engineering Tiles)
         ============================================================ */}
      <div
        className={`rounded-2xl border-2 ${badge.border} bg-gradient-to-br ${badge.bannerBg} p-5 sm:p-6 shadow-sm space-y-5`}
      >
        {/* Header + Export / Save Actions */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-extrabold tracking-wide ${badge.bg}`}
              >
                {report.verificationStatus === 'PASS' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : report.verificationStatus === 'FAIL' ? (
                  <ShieldAlert className="w-3.5 h-3.5" />
                ) : (
                  <FileWarning className="w-3.5 h-3.5" />
                )}
                <span>{report.verificationStatus}</span>
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {sectionTitle}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0B1F3A] dark:text-white tracking-tight break-words">
              {report.recommendedBreaker}
            </h2>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {saved ? <Check className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
              <span>{saved ? 'Saved!' : 'Save Project'}</span>
            </button>
          </div>
        </div>

        {/* Project Name Bar (feeds directly into PDF, Excel & Saved Projects) */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700">
          <label
            htmlFor="breaker-project-name"
            className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0 px-1"
          >
            Project Name:
          </label>
          <input
            id="breaker-project-name"
            type="text"
            value={projectName}
            onChange={(e) => onProjectNameChange(e.target.value)}
            placeholder={defaultProjectName}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
          />
          {exportNotice && (
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 px-2 shrink-0">
              {exportNotice}
            </span>
          )}
        </div>

        {/* Critical Warnings Banner (never hidden when FAIL / PRELIMINARY warnings exist) */}
        {report.warnings.length > 0 && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-red-800 dark:text-red-200 uppercase tracking-wide">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Protection & Engineering Alerts ({report.warnings.length})</span>
            </div>
            <ul className="space-y-1 text-xs text-red-900 dark:text-red-100 list-disc pl-4">
              {report.warnings.map((w, idx) => (
                <li key={idx} className="leading-relaxed font-medium">
                  {w}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Section 8 Simplified 6-Tile Main Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <MetricTile
            label="Total Load"
            value={totalLoadDisplay}
            sub={totalLoadSub}
          />
          <MetricTile
            label="Design Current"
            value={`${report.designCurrentA} A`}
            sub={`Load Current IB = ${report.loadCurrentIB} A (+${report.marginPercentApplied}% margin)`}
          />
          <MetricTile
            label="Recommended Breaker"
            value={`${report.breakerType} · ${report.poles}`}
            sub={`Curve / Trip: ${report.tripCurve}`}
          />
          <MetricTile
            label="Breaker Rating"
            value={`In = ${report.ratedCurrentInA} A (Ir = ${report.tripSettingIrA} A)`}
            sub={`Frame ${report.frameRatingA} A · Icu ${report.shortCircuit.breakerIcuKA} kA`}
            tone={report.shortCircuit.pass === false ? 'red' : 'neutral'}
          />
          <MetricTile
            label="Cable Size"
            value={`${report.cable.parallelRuns} × ${report.cable.sizeDisplayPerRun}`}
            sub={`Iz = ${report.cable.totalDeratedAmpacityA} A · ΔV = ${report.cable.vDropPercent}% (${report.cable.ampacityPass ? 'IB ≤ Ir ≤ Iz OK' : 'Iz < Ir FAIL'})`}
            tone={report.cable.ampacityPass ? 'emerald' : 'red'}
          />
          <MetricTile
            label="Protection Status"
            value={report.verificationStatus}
            sub={
              report.rccb.required
                ? `RCCB/RCBO: ${report.rccb.sensitivityMA ?? '—'} mA Type ${report.rccb.rcdType}`
                : 'Overcurrent Protection Only'
            }
            tone={badge.tileTone}
          />
        </div>

        {/* Collapsible "View Detailed Calculation" Toggle Button */}
        <div className="no-print pt-1">
          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            aria-expanded={detailsOpen}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-[#0B1F3A] dark:hover:border-amber-400 text-xs sm:text-sm font-extrabold text-[#0B1F3A] dark:text-amber-300 flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" />
              <span>
                {detailsOpen
                  ? 'Hide Detailed Calculation (Formula, Step-by-Step, Cable & Fault Audit)'
                  : 'View Detailed Calculation (Formula, Step-by-Step, Cable & Fault Audit)'}
              </span>
            </span>
            {detailsOpen ? (
              <ChevronDown className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>
      </div>

      {/* ============================================================
          2. MAIN DB PHASE DISTRIBUTION & AUTO BALANCING (Main DB Tab)
         ============================================================ */}
      {mainDbResult && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#0B1F3A] dark:text-amber-400" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Three-Phase Load Distribution (L1 / L2 / L3) & Automatic Phase Balancing
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Actual per-phase currents after diversity · Busbar Rating: {mainDbResult.busbarDesignCurrentA} A
                </p>
              </div>
            </div>
            {onApplyPhaseBalance && mainDbResult.balancing.suggestions.length > 0 && (
              <button
                type="button"
                onClick={onApplyPhaseBalance}
                className="no-print min-h-[38px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Apply Auto Phase Balance ({mainDbResult.phaseCurrentsA.imbalancePercent}% → {mainDbResult.balancing.projectedImbalancePercent}%)
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            {[
              { label: 'L1 (Phase R)', val: mainDbResult.phaseCurrentsA.R, color: 'bg-red-500' },
              { label: 'L2 (Phase Y)', val: mainDbResult.phaseCurrentsA.Y, color: 'bg-amber-500' },
              { label: 'L3 (Phase B)', val: mainDbResult.phaseCurrentsA.B, color: 'bg-blue-600' },
            ].map((ph) => {
              const pct =
                mainDbResult.phaseCurrentsA.max > 0
                  ? Math.min(100, Math.round((ph.val / mainDbResult.phaseCurrentsA.max) * 100))
                  : 0;
              return (
                <div
                  key={ph.label}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                    <span>{ph.label}</span>
                    <span className="font-mono-num">{ph.val} A</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div className={`h-full rounded-full ${ph.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}

            <div
              className={`p-3 rounded-xl border space-y-1 ${
                mainDbResult.phaseCurrentsA.isBalanced
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800'
              }`}
            >
              <div className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                Phase Imbalance
              </div>
              <div className="text-lg font-mono-num font-extrabold text-slate-900 dark:text-white">
                {mainDbResult.phaseCurrentsA.imbalancePercent}%
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                {mainDbResult.phaseCurrentsA.isBalanced
                  ? 'Balanced (≤ 10%)'
                  : `Target ≤ 10% (Auto: ${mainDbResult.balancing.projectedImbalancePercent}%)`}
              </div>
            </div>
          </div>

          {mainDbResult.balancing.suggestions.length > 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3.5 space-y-1.5">
              <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                Automatic Phase Balancing Suggestions ({mainDbResult.balancing.suggestions.length} moves):
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs text-amber-950 dark:text-amber-100">
                {mainDbResult.balancing.suggestions.map((s) => (
                  <div
                    key={s.circuitId}
                    className="flex items-center justify-between gap-2 bg-white/70 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg"
                  >
                    <span className="font-semibold truncate">{s.circuitName}</span>
                    <span className="font-mono-num shrink-0 font-bold">
                      {s.fromPhase === 'R' ? 'L1' : s.fromPhase === 'Y' ? 'L2' : 'L3'} →{' '}
                      {s.toPhase === 'R' ? 'L1' : s.toPhase === 'Y' ? 'L2' : 'L3'} ({s.currentA} A)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <div>
              <span className="font-bold text-slate-900 dark:text-white">Busbar Design Current:</span>{' '}
              <span className="font-mono-num font-bold">{mainDbResult.busbarDesignCurrentA} A</span> Copper Busbar System
            </div>
            <div>
              <span className="font-bold text-slate-900 dark:text-white">Neutral Current & Harmonics:</span>{' '}
              {mainDbResult.neutralCurrentNote}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          3. COLLAPSIBLE DETAILED CALCULATION SECTION (Section 8)
         ============================================================ */}
      {detailsOpen && (
        <div className="space-y-4">
          {/* Formula Used (Stacked Scientific-Calculator Fractions) & Step-by-Step */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F3A] dark:text-amber-400 flex items-center gap-1.5">
                <Info className="w-4 h-4" />
                <span>Formula Used</span>
              </h3>
              <div className="p-3.5 rounded-xl bg-[#0B1F3A] dark:bg-slate-950 text-amber-300 border border-slate-700/60 overflow-x-auto">
                <MathFormula expression={report.formulaUsed} />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F3A] dark:text-amber-400">
                Step-by-Step Calculation
              </h3>
              <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-5">
                {report.steps.map((s, i) => (
                  <li key={i} className="leading-relaxed">
                    <MathFormula expression={s} compact />
                  </li>
                ))}
              </ol>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
              <div className="font-extrabold text-[#0B1F3A] dark:text-amber-300">
                Breaker Selection Reason & Trip Curve Justification
              </div>
              <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                {report.selectionExplanation}
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong>Trip Setting:</strong> {report.tripSettingDetail} · <strong>Curve:</strong> {report.tripCurveReason}
              </p>
            </div>
          </div>

          {/* 3-Column Technical Coordination Breakdown: Cable + RCCB/RCBO + Short-Circuit */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Cable Coordination */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#0B1F3A] dark:text-amber-400">
                <Cable className="w-4 h-4" />
                <span>Cable Coordination (IB ≤ In ≤ Iz)</span>
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {report.cable.arrangementSummary}
              </p>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div>
                  Base Ampacity (It): <strong className="font-mono-num">{report.cable.baseAmpacityPerRunA} A/run</strong> · Total Derating:{' '}
                  <strong className="font-mono-num">{report.cable.totalDeratingFactor}</strong>
                </div>
                <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  Kt={report.cable.deratingBreakdown.kT} × Ki={report.cable.deratingBreakdown.kInstall} × Ktype={report.cable.deratingBreakdown.kType} × Kg={report.cable.deratingBreakdown.kG}
                  {report.cable.parallelRuns > 1 ? ` × Kp=${report.cable.deratingBreakdown.kP}` : ''}
                </div>
                <div className="text-[11px] font-mono-num bg-slate-50 dark:bg-slate-800 px-2 py-1 rounded text-slate-700 dark:text-slate-200">
                  {report.cable.deratingBreakdown.formula}
                </div>
                <div>
                  Total Derated Iz: <strong className="font-mono-num">{report.cable.totalDeratedAmpacityA} A</strong> vs Breaker Ir:{' '}
                  <strong className="font-mono-num">{report.tripSettingIrA} A</strong>
                </div>
                <div>
                  Voltage Drop: <strong className="font-mono-num">{report.cable.vDropPercent}% ({report.cable.vDropV} V)</strong>
                </div>
                <div>
                  Rule Check:{' '}
                  <strong
                    className={
                      report.cable.ampacityPass
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }
                  >
                    IB ({report.loadCurrentIB}A) ≤ In/Ir ({report.tripSettingIrA}A) ≤ Iz ({report.cable.totalDeratedAmpacityA}A) →{' '}
                    {report.cable.ampacityPass ? 'PASS' : 'FAIL'}
                  </strong>
                </div>
              </div>
              {report.cable.recommendedAlternativeDisplay && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100">
                  <strong>Recommended Compliant Cable:</strong> {report.cable.recommendedAlternativeDisplay}
                </div>
              )}
            </div>

            {/* RCCB / RCBO Coordination */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#0B1F3A] dark:text-amber-400">
                <ShieldCheck className="w-4 h-4" />
                <span>RCCB / RCD / RCBO Protection</span>
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {report.rccb.deviceLabel}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {report.rccb.explanation}
              </p>
              {!report.rccb.upstreamOcpdVerified && (
                <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11px] font-bold text-red-700 dark:text-red-200">
                  UNSAFE: Add upstream MCB/MCCB or switch to RCBO.
                </div>
              )}
            </div>

            {/* Short-Circuit Verification */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#0B1F3A] dark:text-amber-400">
                <Zap className="w-4 h-4" />
                <span>Short-Circuit & Breaking Capacity</span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div>
                  Method: <strong className="text-slate-900 dark:text-white">{report.shortCircuit.methodDescription}</strong>
                </div>
                <div>
                  Breaker Rating:{' '}
                  <strong className="font-mono-num text-slate-900 dark:text-white">
                    Icu = {report.shortCircuit.breakerIcuKA} kA, Ics = {report.shortCircuit.breakerIcsKA} kA
                    {report.shortCircuit.breakerIcwKA ? `, Icw = ${report.shortCircuit.breakerIcwKA} kA (1s)` : ''}
                  </strong>
                </div>
                <div>
                  Verification:{' '}
                  <strong
                    className={
                      report.shortCircuit.pass === true
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : report.shortCircuit.pass === false
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }
                  >
                    {report.shortCircuit.pass === true
                      ? `PASS (Icu ${report.shortCircuit.breakerIcuKA} kA ≥ Ik ${report.shortCircuit.prospectiveFaultKA} kA)`
                      : report.shortCircuit.pass === false
                      ? `FAIL (Ik ${report.shortCircuit.prospectiveFaultKA} kA > Icu ${report.shortCircuit.breakerIcuKA} kA)`
                      : 'DATA REQUIRED — Enter Fault Level'}
                  </strong>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto">
                <MathFormula expression={report.shortCircuit.formulaUsed} compact />
              </div>
            </div>
          </div>

          {/* Explicit Assumptions & Practical Recommendation */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
              <div className="font-bold text-slate-800 dark:text-slate-200">
                Engineering Assumptions & Standards Scope
              </div>
              <ul className="list-disc pl-4 space-y-0.5">
                {report.assumptions.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ul>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 text-xs">
              <div className="font-bold text-emerald-900 dark:text-emerald-200">{report.recommendationEn}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricTile({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  sub: string;
  tone?: 'neutral' | 'emerald' | 'red' | 'amber';
}) {
  const toneClasses =
    tone === 'emerald'
      ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
      : tone === 'red'
      ? 'bg-red-50/90 dark:bg-red-950/40 border-red-300 dark:border-red-800'
      : tone === 'amber'
      ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
      : 'bg-white/90 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700';

  return (
    <div className={`p-3.5 rounded-xl border ${toneClasses} space-y-1 min-w-0`}>
      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
        {label}
      </div>
      <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-900 dark:text-white break-words">
        {value}
      </div>
      <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug break-words">
        {sub}
      </div>
    </div>
  );
}
