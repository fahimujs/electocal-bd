import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  FileText,
  Info,
  Power,
  Printer,
  Share2,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { SavedCalculation } from '../types/electrical';
import {
  PfiAuditReport,
  PfiVerificationStatus,
} from '../utils/pfiEngine';
import { buildPfiPlainTextSummary, exportPfiToPdf } from '../utils/pfiExport';
import { MathFormula } from './MathFormula';

interface PfiReportViewProps {
  report: PfiAuditReport;
  onSaveProject: (entry: SavedCalculation) => void;
  onSimulationLoadPctChange: (pct: number) => void;
  onToggleManualStep: (stepIndex: number) => void;
  onResetManualSteps: () => void;
}

function getStatusClasses(status: PfiVerificationStatus): string {
  switch (status) {
    case 'PASS':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700';
    case 'WARNING':
      return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700';
    case 'DATA REQUIRED':
      return 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700';
    case 'REQUIRES ENGINEER VERIFICATION':
    default:
      return 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600';
  }
}

function StatusBadge({ status }: { status: PfiVerificationStatus }) {
  const Icon =
    status === 'PASS'
      ? CheckCircle2
      : status === 'WARNING'
      ? AlertTriangle
      : status === 'DATA REQUIRED'
      ? Info
      : ShieldAlert;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold tracking-wide whitespace-nowrap ${getStatusClasses(
        status
      )}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

const DETAIL_SECTIONS = [
  {
    id: 'formulas',
    num: '1',
    title: 'Formulas, Reactive Power & Before/After Comparison',
  },
  {
    id: 'capacitor_reactor',
    num: '2',
    title: 'Capacitor Voltage Rating, Detuned Reactor & Harmonic Compatibility',
  },
  {
    id: 'protection',
    num: '3',
    title: 'Electrical Protection & Safety Checks (Preliminary vs Verified)',
  },
  {
    id: 'relay_ct',
    num: '4',
    title: 'APFC Relay, CT Ratio, Location, Polarity & Generator Mode',
  },
  {
    id: 'low_load',
    num: '5',
    title: 'Low-Load Switching & Overcompensation Analysis (100% → 10%)',
  },
] as const;

type DetailSectionId = (typeof DETAIL_SECTIONS)[number]['id'];

export function PfiReportView({
  report,
  onSaveProject,
  onSimulationLoadPctChange,
  onToggleManualStep,
  onResetManualSteps,
}: PfiReportViewProps) {
  const [expanded, setExpanded] = useState<Record<DetailSectionId, boolean>>({
    formulas: false,
    capacitor_reactor: false,
    protection: false,
    relay_ct: false,
    low_load: false,
  });
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);

  const {
    input,
    core,
    bank,
    capacitorReactor,
    protection,
    relayCt,
    warnings,
    missingDataList,
  } = report;

  const allExpanded = DETAIL_SECTIONS.every((s) => expanded[s.id]);
  const toggleAll = () => {
    const nextVal = !allExpanded;
    setExpanded({
      formulas: nextVal,
      capacitor_reactor: nextVal,
      protection: nextVal,
      relay_ct: nextVal,
      low_load: nextVal,
    });
  };

  const toggleSection = (id: DetailSectionId) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPfiPlainTextSummary(report));
    } catch {
      // Fallback visual confirmation
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    const text = buildPfiPlainTextSummary(report);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ElectroCalc BD: ${input.projectName}`,
          text,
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
    window.setTimeout(() => setShared(false), 2200);
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      saveName.trim() ||
      `${input.projectName || 'PFI Panel'} (${bank.selectedBankKVAR} kVAr)`;
    onSaveProject({
      id: `pfi_${Date.now()}`,
      name: label,
      calculatorId: 'pfi',
      calculatorTitle: 'PFI / APFC Capacitor Bank',
      createdAt: new Date().toISOString(),
      summary: `PF ${core.existingPF}→${core.targetPF} · Req ${core.requiredKVAR} kVAr · Bank ${bank.selectedBankKVAR} kVAr (${bank.stepsLabel}) · ${core.currentReductionDisplay}`,
      primaryAnswer: `${bank.selectedBankKVAR} kVAr (${report.verificationStatus})`,
      inputs: {
        projectName: input.projectName,
        loadKW: core.loadKW,
        existingPF: core.existingPF,
        targetPF: core.targetPF,
        voltageV: core.voltageV,
        phase: core.phase,
        detunedReactorPct: input.detunedReactorPct,
        capacitorVoltageRatingV: input.capacitorVoltageRatingV,
      },
      resultSnapshot: {
        formulaUsed: report.formulaUsed,
        steps: report.formulaSteps,
        metrics: [
          { label: 'Required Capacitor kVAr', value: `${core.requiredKVAR} kVAr` },
          { label: 'Selected APFC Bank', value: `${bank.selectedBankKVAR} kVAr` },
          { label: 'Current Reduction', value: core.currentReductionDisplay },
          { label: 'Verification Status', value: report.verificationStatus },
        ],
        recommendationEn: report.recommendationEn,
        recommendationBn: report.recommendationBn,
      },
    });
    setSaveOpen(false);
    setSaveName('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const getSectionStatus = (id: DetailSectionId): PfiVerificationStatus => {
    switch (id) {
      case 'formulas':
        return report.isValid ? 'PASS' : 'WARNING';
      case 'capacitor_reactor':
        return capacitorReactor.status;
      case 'protection':
        return protection.status;
      case 'relay_ct':
        return relayCt.status;
      case 'low_load':
        return bank.lowLoadCheck.some((r) => r.overcompensated)
          ? 'WARNING'
          : 'PASS';
    }
  };

  const getSectionSummary = (id: DetailSectionId): string => {
    switch (id) {
      case 'formulas':
        return `Q: ${core.qBeforeKVAR} → ${core.qAfterKVAR} kVAr · S: ${core.sBeforeKVA} → ${core.sAfterKVA} kVA · I: ${core.currentBeforeA} → ${core.currentAfterA} A`;
      case 'capacitor_reactor':
        return `${capacitorReactor.capacitorVoltageRatingV} V Cap · ${capacitorReactor.detunedReactorPct}% Detuned (${capacitorReactor.tuningFrequencyHz ? `${capacitorReactor.tuningFrequencyHz} Hz` : 'None'}) · V_cap = ${capacitorReactor.operatingVoltageAcrossCapV} V`;
      case 'protection':
        return `Prelim. Main ${protection.mainMccbSpec} · Individual Branch Fuse/MCCB & AC-6b Contactors`;
      case 'relay_ct':
        return `CT ${relayCt.ctRatioLabel} (${relayCt.ctLocationOk ? 'Upstream OK' : 'WRONG LOCATION'}) · ${relayCt.relayStages}-Stage Relay · C/k = ${relayCt.activeCKSensitivity}`;
      case 'low_load':
        return bank.lowLoadCheck.some((r) => r.overcompensated)
          ? 'Warning: Overcompensation detected at low load'
          : 'Verified non-leading PF across 100%, 50%, 25% & 10% load steps';
    }
  };

  const sc = bank.switchingControl;

  return (
    <div className="space-y-5">
      {/* Top Result Header & Action Toolbar (Copy, Share, Save Project, PDF, Print) */}
      <div className="rounded-2xl bg-[#0B1F3A] text-white p-5 shadow-md space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight">
                {input.projectName || 'PFI / APFC Capacitor Bank'}
              </h2>
              <StatusBadge status={report.verificationStatus} />
            </div>
            <p className="text-xs text-slate-300 font-mono-num">
              {core.loadKW} kW · PF {core.existingPF} → {core.targetPF} · {core.voltageV} V ({core.phase}, {input.frequencyHz} Hz) · {bank.bankModeLabel}
            </p>
            <p className="text-xs text-amber-200/95">{report.verificationReason}</p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{shared ? 'Shared' : 'Share'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSaveOpen((o) => !o)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save Project</span>
            </button>
            <button
              type="button"
              onClick={() => exportPfiToPdf(report)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Report</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {saveOpen && (
          <form
            onSubmit={handleConfirmSave}
            className="no-print flex flex-col sm:flex-row gap-2 pt-3 border-t border-white/15"
          >
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder={`Save as "${input.projectName} (${bank.selectedBankKVAR} kVAr)"`}
              className="flex-1 h-10 px-3 rounded-xl bg-white/10 border border-white/20 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              Confirm Save
            </button>
          </form>
        )}

        {savedNotice && (
          <div className="no-print flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <Check className="w-4 h-4" />
            <span>Saved to Projects Workspace!</span>
          </div>
        )}
      </div>

      {/* SIMPLIFIED TOP 8-CARD RESULT SUMMARY (Section 8) */}
      <div
        data-testid="pfi-top-summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
      >
        {/* 1. Required Capacitor kVAr */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            1. Required Capacitor kVAr
          </div>
          <div className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {core.requiredKVAR} kVAr
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            Q: {core.qBeforeKVAR} → {core.qAfterKVAR} kVAr
          </div>
        </div>

        {/* 2. Selected APFC Bank */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            2. Selected APFC Bank
          </div>
          <div className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {bank.selectedBankKVAR} kVAr
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            Bank I: {bank.totalBankCurrentA} A · {bank.stepsKVAR.length} Steps
          </div>
        </div>

        {/* 3. Existing PF -> Target PF */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            3. Existing PF → Target PF
          </div>
          <div className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {core.existingPF} → {core.targetPF}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            tan φ: {core.tanPhi1} → {core.tanPhi2}
          </div>
        </div>

        {/* 4. Before / After Current */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            4. Before / After Current
          </div>
          <div className="text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {core.currentBeforeA} A → {core.currentAfterA} A
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            Saved {core.currentReductionA} A @ {core.voltageV} V
          </div>
        </div>

        {/* 5. kVA Saved */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            5. kVA Saved
          </div>
          <div className="text-xl font-extrabold font-mono-num text-emerald-700 dark:text-emerald-300 mt-1">
            {core.kvaSaved} kVA
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            {core.sBeforeKVA} → {core.sAfterKVA} kVA
          </div>
        </div>

        {/* 6. Current Reduction (ALWAYS POSITIVE!) */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            6. Current Reduction
          </div>
          <div
            data-testid="pfi-current-reduction"
            className="text-xl font-extrabold font-mono-num text-emerald-700 dark:text-emerald-300 mt-1"
          >
            {core.currentReductionDisplay}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            Lower I²R feeder &amp; transformer losses
          </div>
        </div>

        {/* 7. Capacitor Step Configuration */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            7. Capacitor Step Configuration
          </div>
          <div className="text-[13px] font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1.5 leading-snug">
            {bank.stepsKVAR.length > 0
              ? `${bank.stepsKVAR.join(' + ')}\u00A0kVAr`
              : 'No Bank Required'}
          </div>
          <div
            className={`text-xs font-mono-num mt-1 ${
              bank.stepsSumMatchesBank
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-700 dark:text-rose-300 font-bold'
            }`}
          >
            Sum: {bank.stepsSumKVAR} kVAr {bank.stepsSumMatchesBank ? '(Exact Match)' : '≠ Bank!'}
          </div>
        </div>

        {/* 8. Verification Status */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col justify-between">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            8. Verification Status
          </div>
          <div className="mt-1.5">
            <StatusBadge status={report.verificationStatus} />
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
            {warnings.length} warning(s) · {missingDataList.length} pending check(s)
          </div>
        </div>
      </div>

      {/* Interactive Automatic Step Switching & Low-Load Simulator (Section 3) */}
      <div
        data-testid="pfi-step-simulator"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#0B1F3A] dark:text-amber-400" />
              <h3 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                Automatic APFC Step Switching &amp; Low-Load Protection Simulator
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Steps switch dynamically with load — never continuously ON. Slide load down to test low-load leading-PF prevention, or click any step to test manual ON/OFF override.
            </p>
          </div>

          <div className="no-print flex items-center gap-3 shrink-0">
            <label
              htmlFor="pfi-sim-load"
              className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              Operating Load: <span className="font-mono-num text-[#0B1F3A] dark:text-amber-300">{sc.simulationLoadPct}% ({sc.simulatedLoadKW} kW)</span>
            </label>
            <input
              id="pfi-sim-load"
              type="range"
              min={10}
              max={100}
              step={5}
              value={sc.simulationLoadPct}
              onChange={(e) => onSimulationLoadPctChange(Number(e.target.value))}
              className="w-32 sm:w-40 accent-[#0B1F3A] dark:accent-amber-500 cursor-pointer"
            />
            {input.manualStepOverrides && (
              <button
                type="button"
                onClick={onResetManualSteps}
                className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[11px] font-bold cursor-pointer"
              >
                Auto Mode
              </button>
            )}
          </div>
        </div>

        {/* Step Tiles (ON / OFF Status) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {bank.stepItems.map((step, idx) => (
            <button
              key={step.stepNumber}
              type="button"
              data-testid={`apfc-step-${step.stepNumber}`}
              onClick={() => onToggleManualStep(idx)}
              className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                step.isOn
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-amber-500/20 dark:border-amber-400'
                  : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase opacity-80">
                  Step {step.stepNumber}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                    step.isOn
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Power className="w-2.5 h-2.5" />
                  {step.isOn ? 'ON' : 'OFF'}
                </span>
              </div>
              <div className="text-base font-extrabold font-mono-num mt-1">
                {step.ratedKVAR} kVAr
              </div>
              <div className="text-[10px] font-mono-num opacity-80">
                {step.ratedCurrentA} A
              </div>
            </button>
          ))}
        </div>

        {/* Live Switching Status Strip */}
        <div
          className={`rounded-xl p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 border ${
            sc.isLeadingPF
              ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
              : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800 text-slate-800 dark:text-slate-200'
          }`}
        >
          <div>
            <span className="font-bold">Live Switching State: </span>
            <span>{sc.controlNote}</span>
          </div>
          <div className="font-mono-num font-bold whitespace-nowrap">
            Active: {sc.switchedOnKVAR} kVAr ({sc.switchedOnStepsCount}/{bank.stepsKVAR.length}) · PF:{' '}
            <span className={sc.isLeadingPF ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}>
              {sc.resultingPF} {sc.pfNature}
            </span>
          </div>
        </div>
      </div>

      {/* Warnings & Missing Data Compact Banner */}
      {(warnings.length > 0 || missingDataList.length > 0) && (
        <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Audit Notices: {warnings.length} Warning(s) &amp; {missingDataList.length} Verification Item(s) Pending
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAlerts((v) => !v)}
              className="no-print text-xs font-bold text-amber-900 dark:text-amber-200 underline cursor-pointer"
            >
              {showAlerts ? 'Hide Notices' : 'View Warnings & Missing Data'}
            </button>
          </div>
          {showAlerts && (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {warnings.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-rose-800 dark:text-rose-300">
                    Warnings ({warnings.length})
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-800 dark:text-slate-200">
                    {warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              {missingDataList.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-sky-900 dark:text-sky-300">
                    Pending Verification Data ({missingDataList.length})
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-800 dark:text-slate-200">
                    {missingDataList.map((m, idx) => (
                      <li key={idx}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* COLLAPSIBLE "View Detailed Engineering Calculation" SECTIONS (Section 8) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
            Detailed Engineering Calculations &amp; Equipment Audit
          </h3>
          <button
            type="button"
            onClick={toggleAll}
            className="no-print min-h-[34px] px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            {allExpanded ? (
              <>
                <ChevronsDownUp className="w-3.5 h-3.5" />
                <span>Collapse All</span>
              </>
            ) : (
              <>
                <ChevronsUpDown className="w-3.5 h-3.5" />
                <span>Expand All Details</span>
              </>
            )}
          </button>
        </div>

        {DETAIL_SECTIONS.map((sec) => {
          const isOpen = expanded[sec.id];
          const secStatus = getSectionStatus(sec.id);
          return (
            <div
              key={sec.id}
              data-testid={`pfi-detail-${sec.id}`}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
            >
              <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-[11px] font-extrabold font-mono-num shrink-0">
                      {sec.num}
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {sec.title}
                    </h4>
                    <StatusBadge status={secStatus} />
                  </div>
                  <p className="text-xs font-mono-num text-slate-600 dark:text-slate-300">
                    {getSectionSummary(sec.id)}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid={`pfi-toggle-${sec.id}`}
                  onClick={() => toggleSection(sec.id)}
                  aria-expanded={isOpen}
                  className="no-print min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-[#0B1F3A] dark:text-amber-300 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>
                    {isOpen
                      ? 'Hide Engineering Calculation'
                      : 'View Detailed Engineering Calculation'}
                  </span>
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {isOpen && (
                <div className="border-t border-slate-200 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-950/30 space-y-4 text-xs">
                  {sec.id === 'formulas' && (
                    <>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto bg-white dark:bg-slate-900">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                            <tr>
                              <th className="px-3 py-2">Electrical Parameter</th>
                              <th className="px-3 py-2 text-right">Before (PF {core.existingPF})</th>
                              <th className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-300">
                                After (PF {core.targetPF})
                              </th>
                              <th className="px-3 py-2 text-right">Improvement / Saved</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono-num">
                            <tr>
                              <td className="px-3 py-2 font-sans font-semibold">Apparent Power (S)</td>
                              <td className="px-3 py-2 text-right">{core.sBeforeKVA} kVA</td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-700 dark:text-emerald-300">
                                {core.sAfterKVA} kVA
                              </td>
                              <td className="px-3 py-2 text-right font-bold">{core.kvaSaved} kVA Saved</td>
                            </tr>
                            <tr>
                              <td className="px-3 py-2 font-sans font-semibold">Reactive Power (Q)</td>
                              <td className="px-3 py-2 text-right">{core.qBeforeKVAR} kVAr</td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-700 dark:text-emerald-300">
                                {core.qAfterKVAR} kVAr
                              </td>
                              <td className="px-3 py-2 text-right font-bold">{core.requiredKVAR} kVAr Compensated</td>
                            </tr>
                            <tr>
                              <td className="px-3 py-2 font-sans font-semibold">Line Current ({core.voltageV} V)</td>
                              <td className="px-3 py-2 text-right">{core.currentBeforeA} A</td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-700 dark:text-emerald-300">
                                {core.currentAfterA} A
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-700 dark:text-emerald-300">
                                {core.currentReductionDisplay} ({core.currentReductionA} A)
                              </td>
                            </tr>
                            <tr>
                              <td className="px-3 py-2 font-sans font-semibold">Phase Angle φ / tan(φ)</td>
                              <td className="px-3 py-2 text-right">{core.phi1Deg}° ({core.tanPhi1})</td>
                              <td className="px-3 py-2 text-right">{core.phi2Deg}° ({core.tanPhi2})</td>
                              <td className="px-3 py-2 text-right">Δtan φ = {(core.tanPhi1 - core.tanPhi2).toFixed(3)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="rounded-xl bg-slate-900 dark:bg-slate-950 text-slate-100 border border-slate-700 p-3.5 space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Full-Precision Formulas &amp; Calculation Steps
                        </div>
                        <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-3 py-2.5 text-amber-200 overflow-x-auto">
                          <MathFormula expression={report.formulaUsed} compact />
                        </div>
                        <ol className="space-y-1 text-xs font-mono-num text-slate-200 list-decimal pl-4">
                          {report.formulaSteps.map((st, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {st}
                            </li>
                          ))}
                        </ol>
                      </div>
                    </>
                  )}

                  {sec.id === 'capacitor_reactor' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">Capacitor Rated Voltage</div>
                          <div className="text-base font-extrabold font-mono-num">{capacitorReactor.capacitorVoltageRatingV} V</div>
                          <div className="text-[10px] text-slate-500">User-configured (not auto-assumed)</div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">Operating V Across Cap</div>
                          <div className="text-base font-extrabold font-mono-num">{capacitorReactor.operatingVoltageAcrossCapV} V</div>
                          <div className="text-[10px] text-slate-500">V_sys / (1 − p)</div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">Detuned Reactor &amp; Tuning</div>
                          <div className="text-base font-extrabold font-mono-num">
                            {capacitorReactor.detunedReactorPct}% {capacitorReactor.tuningFrequencyHz ? `(${capacitorReactor.tuningFrequencyHz} Hz)` : '(None)'}
                          </div>
                          <div className="text-[10px] text-slate-500">{capacitorReactor.harmonicBlockedLabel}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">Effective Output @ {core.voltageV}V</div>
                          <div className="text-base font-extrabold font-mono-num">{capacitorReactor.effectiveBankOutputAtSupplyKVAR} kVAr</div>
                          <div className="text-[10px] text-slate-500">Nameplate {bank.selectedBankKVAR} kVAr @ {capacitorReactor.capacitorVoltageRatingV}V</div>
                        </div>
                      </div>
                      <div
                        className={`rounded-xl p-3 border ${
                          capacitorReactor.voltageCompatibilityOk
                            ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                            : 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 font-semibold'
                        }`}
                      >
                        <strong>Voltage &amp; Reactor Compatibility:</strong> {capacitorReactor.voltageCompatibilityNote}
                      </div>
                      <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                        <strong>Harmonic Distortion Check:</strong> {capacitorReactor.harmonicStudyWarning}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        {capacitorReactor.datasheetVerificationNote}
                      </p>
                    </div>
                  )}

                  {sec.id === 'protection' && (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto bg-white dark:bg-slate-900">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                            <tr>
                              <th className="px-3 py-2">Protection / Safety Device</th>
                              <th className="px-3 py-2">Engineering Basis</th>
                              <th className="px-3 py-2">Preliminary Recommendation</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {protection.items.map((item, i) => (
                              <tr key={i}>
                                <td className="px-3 py-2.5 font-bold">
                                  <div>{item.component}</div>
                                  <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                    {item.verificationCategory}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 font-mono-num text-[11px]">{item.calculatedBasis}</td>
                                <td className="px-3 py-2.5">
                                  <div className="font-semibold">{item.preliminaryRecommendation}</div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {item.engineeringNote}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5">
                                  <StatusBadge status={item.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Step-by-Step Contactor & Branch Fuse Table */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto bg-white dark:bg-slate-900">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                            <tr>
                              <th className="px-3 py-2">Step</th>
                              <th className="px-3 py-2">Rated kVAr</th>
                              <th className="px-3 py-2">Rated Current</th>
                              <th className="px-3 py-2">Preliminary Contactor</th>
                              <th className="px-3 py-2">Preliminary Branch Protection</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono-num">
                            {bank.stepItems.map((st) => (
                              <tr key={st.stepNumber}>
                                <td className="px-3 py-2 font-bold">Step {st.stepNumber}</td>
                                <td className="px-3 py-2">{st.ratedKVAR} kVAr</td>
                                <td className="px-3 py-2">{st.ratedCurrentA} A</td>
                                <td className="px-3 py-2 font-sans">{st.preliminaryContactorSpec}</td>
                                <td className="px-3 py-2 font-sans">{st.preliminaryBranchProtectionSpec}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {sec.id === 'relay_ct' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">CT Ratio</div>
                          <div className="text-base font-extrabold font-mono-num">{relayCt.ctRatioLabel}</div>
                          <div className="text-[10px] text-slate-500">Auto Rec: ≥ {relayCt.recommendedCtPrimaryA}/5 A</div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">Relay Stages &amp; C/k</div>
                          <div className="text-base font-extrabold font-mono-num">
                            {relayCt.relayStages}-Stage · C/k {relayCt.activeCKSensitivity}
                          </div>
                          <div className="text-[10px] text-slate-500">{relayCt.requiredStages} steps configured</div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">Timing &amp; Hysteresis</div>
                          <div className="text-base font-extrabold font-mono-num">
                            {sc.minSwitchingDelaySec}s / {sc.dischargeTimeSec}s
                          </div>
                          <div className="text-[10px] text-slate-500">Delay / Discharge · Hyst {sc.switchingHysteresisPct}%</div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <div className="text-[10px] font-semibold uppercase text-slate-500">Operating Mode</div>
                          <div className="text-base font-extrabold capitalize">
                            {relayCt.operatingMode} (PF {relayCt.targetPfSetting})
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Polarity: {relayCt.ctPolarityConfirmed ? 'Confirmed' : 'Pending Site Check'}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`rounded-xl p-3 border ${
                          relayCt.ctLocationOk
                            ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                            : 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 font-semibold'
                        }`}
                      >
                        <strong>CT Placement &amp; Polarity Rule ({relayCt.ctLocationLabel}):</strong>{' '}
                        {relayCt.ctPlacementExplanation}
                      </div>
                      <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                        <strong>Mode Behavior:</strong> {relayCt.operatingModeNote}
                      </div>
                    </div>
                  )}

                  {sec.id === 'low_load' && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto bg-white dark:bg-slate-900">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                          <tr>
                            <th className="px-3 py-2">Load %</th>
                            <th className="px-3 py-2">Active Load</th>
                            <th className="px-3 py-2">Q Demand</th>
                            <th className="px-3 py-2">Req Qc</th>
                            <th className="px-3 py-2">Steps Switched ON</th>
                            <th className="px-3 py-2">Achieved PF</th>
                            <th className="px-3 py-2">Status &amp; Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono-num">
                          {bank.lowLoadCheck.map((row) => (
                            <tr key={row.loadPercent}>
                              <td className="px-3 py-2 font-bold">{row.loadPercent}%</td>
                              <td className="px-3 py-2">{row.activeLoadKW} kW</td>
                              <td className="px-3 py-2">{row.reactiveDemandKVAR} kVAr</td>
                              <td className="px-3 py-2">{row.requiredCompensationKVAR} kVAr</td>
                              <td className="px-3 py-2 font-bold">
                                {row.switchedOnKVAR} kVAr ({row.activeStepsCount} steps)
                              </td>
                              <td className="px-3 py-2 font-bold">
                                {row.resultingPF} {row.pfNature}
                              </td>
                              <td className="px-3 py-2 font-sans">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <StatusBadge status={row.status} />
                                  <span className="text-[11px] text-slate-600 dark:text-slate-300">
                                    {row.note}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Practical Recommendation */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 text-xs">
        <div className="font-extrabold text-[#0B1F3A] dark:text-amber-300">
          Engineering Summary &amp; Guidance
        </div>
        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
          {report.recommendationEn}
        </p>
      </div>
    </div>
  );
}
