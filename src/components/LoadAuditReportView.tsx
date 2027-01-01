import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Fuel,
  Info,
  Printer,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { PageId, RoomEntry } from '../types/electrical';
import { LoadAuditResult, RedistributionMove } from '../utils/loadAuditEngine';
import { exportLoadAuditToExcel, exportLoadAuditToPdf } from '../utils/loadReportExport';
import { FractionEquationCard, MathFormula } from './MathFormula';

interface LoadAuditReportViewProps {
  audit: LoadAuditResult;
  rooms: RoomEntry[];
  onSaveCurrentProject: (customName?: string) => void;
  onApplyBalanceMoves: (moves: RedistributionMove[]) => void;
  onNavigate: (page: PageId) => void;
}

export function LoadAuditReportView({
  audit,
  rooms,
  onSaveCurrentProject,
  onApplyBalanceMoves,
  onNavigate,
}: LoadAuditReportViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveNameDraft, setSaveNameDraft] = useState(audit.baseResult.projectName);
  const [showSaveBar, setShowSaveBar] = useState(false);

  // Expandable detailed sections (collapsed by default so Main Result stays super clean!)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    dbSchedule: true,
    breakdown: false,
    phase: false,
    breakerCable: false,
    formulas: false,
    warningsGen: false,
  });

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const bc = audit.breakerCableAudit;
  const pb = audit.phaseBalanceAudit;

  const statusBadgeStyle =
    audit.verificationStatus === 'VERIFIED ENGINEERING SELECTION'
      ? 'bg-emerald-600 text-white'
      : audit.verificationStatus === 'DATA REQUIRED'
      ? 'bg-amber-500 text-slate-950'
      : audit.verificationStatus === 'ENGINEERING REVIEW REQUIRED'
      ? 'bg-red-600 text-white'
      : 'bg-[#0B1F3A] text-amber-300';

  const criticalWarningsCount = audit.warnings.filter((w) => w.severity === 'critical').length;

  return (
    <section className="space-y-4">
      {/* SIMPLIFIED MAIN RESULT CARD (Section 10: Only the 8 core engineering metrics) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-500/50 dark:border-emerald-600/40 shadow-md overflow-hidden">
        {/* Top Green Executive Header */}
        <div className="bg-emerald-50/90 dark:bg-emerald-950/35 border-b border-emerald-200/80 dark:border-emerald-800/50 px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold tracking-wide ${statusBadgeStyle}`}>
                {audit.verificationStatus}
              </span>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {audit.baseResult.projectName} · {audit.baseResult.buildingType}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Supply: 3Φ {audit.threePhaseV}V / 1Φ {audit.singlePhaseV}V, 50Hz · Safety Factor ×{audit.safetyFactor} (applied after MD) · MD Current: 3Φ {audit.mdCurrent3PhaseA} A → Design: 3Φ {audit.designCurrent3PhaseA} A
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={() => {
                setSaveNameDraft(audit.baseResult.projectName);
                setShowSaveBar((v) => !v);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer"
            >
              {savedNotice ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
              <span>{savedNotice ? 'Saved!' : 'Save Project'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportLoadAuditToPdf(audit, rooms)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>PDF Report</span>
            </button>
            <button
              type="button"
              onClick={() => exportLoadAuditToExcel(audit, rooms)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Inline Save Project Bar */}
        {showSaveBar && (
          <div className="no-print px-5 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={saveNameDraft}
              onChange={(e) => setSaveNameDraft(e.target.value)}
              placeholder="Project name to save..."
              aria-label="Project name to save"
              className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                onSaveCurrentProject(saveNameDraft.trim() || audit.baseResult.projectName);
                setSavedNotice(true);
                setShowSaveBar(false);
                setTimeout(() => setSavedNotice(false), 2500);
              }}
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              Confirm Save
            </button>
            <button
              type="button"
              onClick={() => setShowSaveBar(false)}
              className="h-9 px-3 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}

        {/* THE 8 CLEAN CORE METRIC TILES */}
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              1. Total Connected Load
            </p>
            <p className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
              {audit.totalConnectedKW} kW
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
              {audit.totalConnectedW.toLocaleString()} W
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              2. Maximum Demand
            </p>
            <p className="text-xl font-extrabold font-mono-num text-emerald-900 dark:text-emerald-200 mt-1">
              {audit.maxDemandKW} kW
            </p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-num mt-0.5">
              {audit.maxDemandKVA} kVA · Eff DF {audit.effectiveDF}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              3. Overall Vector PF
            </p>
            <p className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
              {audit.overallVectorPF}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
              Q = {audit.maxDemandKVAR} kVAr (Vector)
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              4. Final Design Load (×{audit.safetyFactor})
            </p>
            <p className="text-xl font-extrabold font-mono-num text-emerald-900 dark:text-emerald-200 mt-1">
              {audit.finalDesignKW} kW
            </p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-num mt-0.5">
              3Φ: {audit.designCurrent3PhaseA} A | 1Φ: {audit.designCurrent1PhaseA} A
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900 dark:text-amber-300">
              5. Required kVA (Final)
            </p>
            <p className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-amber-200 mt-1">
              {audit.finalDesignKVA} kVA
            </p>
            <p className="text-[11px] text-amber-800 dark:text-amber-400 font-mono-num mt-0.5">
              MD: {audit.maxDemandKVA} kVA (3Φ {audit.mdCurrent3PhaseA} A)
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              6. Main Breaker
            </p>
            <p className="text-sm font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1 leading-snug">
              {bc.breakerSpec}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
              Margin: {bc.thermalMarginPercent}% · {bc.coordinationPass ? 'IB ≤ In ≤ Iz PASS' : 'CHECK'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              7. Main Cable & ECC
            </p>
            <p className="text-xs sm:text-sm font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1 leading-snug">
              {bc.cableSpec}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
              ECC: {bc.eccAudit.selectedEccSizeMm2} mm² {bc.eccAudit.eccMaterial} ({bc.eccAudit.status})
            </p>
          </div>

          <div
            className={`p-3.5 rounded-xl border ${
              pb.status === 'BALANCED'
                ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                : pb.status === 'MODERATE'
                ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/60'
                : 'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-800/60'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              8. Phase Imbalance (R-Y-B)
            </p>
            <p className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
              {pb.maxDeviationPercent}%
            </p>
            <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400 mt-0.5">
              R:{pb.R.demandCurrentA}A · Y:{pb.Y.demandCurrentA}A · B:{pb.B.demandCurrentA}A ({pb.status})
            </p>
          </div>
        </div>

        {/* Critical Alert Strip if DATA REQUIRED or 63A MCB Warning */}
        {(bc.status === 'DATA REQUIRED' || bc.breaker63AWarning || criticalWarningsCount > 0) && (
          <div className="mx-5 mb-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 space-y-1">
            {bc.status === 'DATA REQUIRED' && (
              <p className="font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>DATA REQUIRED:</strong> Main cable & ECC selection cannot be finalized until{' '}
                  {bc.missingParameters.join(', ')} are entered in the Cable/Fault Audit panel above.
                </span>
              </p>
            )}
            {bc.breaker63AWarning && (
              <p className="font-semibold flex items-start gap-2 text-red-800 dark:text-red-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bc.breaker63AWarning}</span>
              </p>
            )}
          </div>
        )}

        {/* Quick Navigation Strip to Downstream Engineering Tools */}
        <div className="no-print px-5 pb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-slate-600 dark:text-slate-400">
            Expand any section below for detailed engineering audit tables, formulas, and phase redistribution.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {audit.maxDemandKW <= 50 ? (
              <span
                data-testid="no-substation-badge"
                className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 font-semibold"
              >
                No substation required (MD {audit.maxDemandKW} kW ≤ 50 kW — confirm with distribution company)
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('substation')}
                className="px-3 py-1.5 rounded-xl bg-[#0B1F3A]/10 dark:bg-amber-500/15 text-[#0B1F3A] dark:text-amber-300 font-bold flex items-center gap-1 hover:opacity-90 cursor-pointer"
              >
                <span>Design Substation</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('generator')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold flex items-center gap-1 hover:opacity-90 cursor-pointer"
            >
              <Fuel className="w-3.5 h-3.5" />
              <span>
                Size Generator (
                {audit.generatorPreview.preliminaryGensetKVA > 0
                  ? `${audit.generatorPreview.preliminaryGensetKVA} kVA est. for ${audit.generatorPreview.essentialRunningKW} kW essential`
                  : 'Enter essential loads'}
                )
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* EXPANDABLE SECTION 0: BUILDING DB / CB SCHEDULE (Per-Flat, Floor DB & Main Board) */}
      {audit.dbSchedule && audit.dbSchedule.flatDbs.length > 0 && (
        <div
          data-testid="building-db-schedule"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
        >
          <button
            type="button"
            onClick={() => toggleSection('dbSchedule')}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
          >
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                Building DB / CB Schedule (Per-Flat DBs, Floor Incomers, Main MCCB &amp; Feeder VD Check)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {audit.dbSchedule.flatDbs.length} Flat/Room DB(s) · {audit.dbSchedule.floorDbs.length} Floor DB(s) · Main Incomer:{' '}
                {audit.dbSchedule.mainBoard.mainBreakerA}A {bc.breakerType}
              </p>
            </div>
            {openSections.dbSchedule ? (
              <ChevronUp className="w-5 h-5 text-slate-500" />
            ) : (
              <ChevronDown className="w-5 h-5 text-slate-500" />
            )}
          </button>

          {openSections.dbSchedule && (
            <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-5 text-xs">
              <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                {audit.dbSchedule.practiceNote}
              </p>

              {/* Main Building Distribution Board & Floor DB Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-900 dark:text-emerald-300">
                    Main Building DB (MDB)
                  </p>
                  <p className="font-mono-num font-extrabold text-sm text-[#0B1F3A] dark:text-white">
                    Main Breaker: {audit.dbSchedule.mainBoard.mainBreakerA}A ({audit.dbSchedule.mainBoard.mainBreakerSpec})
                  </p>
                  <p className="font-mono-num text-slate-700 dark:text-slate-300">
                    Feeder: {audit.dbSchedule.mainBoard.mainFeederCableSpec} ({audit.dbSchedule.mainBoard.feederLengthM} m) · ΔV ={' '}
                    {audit.dbSchedule.mainBoard.feederVdV} V ({audit.dbSchedule.mainBoard.feederVdPercent}% —{' '}
                    <span className={audit.dbSchedule.mainBoard.feederVdPass ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-red-600 font-bold'}>
                      {audit.dbSchedule.mainBoard.feederVdPass ? 'PASS' : 'FAIL'}
                    </span>
                    )
                  </p>
                  <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400 break-words">
                    {audit.dbSchedule.mainBoard.formula}
                  </p>
                </div>

                {/* Phase Balance Quick Table */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    3-Phase Balance Summary ({pb.status} — {pb.maxDeviationPercent}% Imbalance)
                  </p>
                  <div className="grid grid-cols-3 gap-2 font-mono-num text-center">
                    {(['R', 'Y', 'B'] as const).map((ph) => (
                      <div
                        key={ph}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <p className="font-bold text-slate-700 dark:text-slate-200">Phase {ph}</p>
                        <p className="font-extrabold text-[#0B1F3A] dark:text-amber-300">
                          {pb[ph].demandCurrentA} A
                        </p>
                        <p className="text-[10px] text-slate-500">{pb[ph].demandKW} kW</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Floor DB Incomers Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Floor DB Incomers &amp; Riser Feeder Schedule
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-left">
                        <th className="py-2 pr-2">Floor DB</th>
                        <th className="py-2 px-2 text-right">MD (kVA)</th>
                        <th className="py-2 px-2 text-right">I_design (A)</th>
                        <th className="py-2 px-2">Floor Incomer</th>
                        <th className="py-2 px-2">Feeder Cable</th>
                        <th className="py-2 pl-2 text-right">VD Check ({audit.dbSchedule.floorDbs[0]?.feederLengthM ?? 15}m)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                      {audit.dbSchedule.floorDbs.map((fl) => (
                        <tr key={fl.floorName}>
                          <td className="py-2 pr-2 font-sans font-semibold text-slate-900 dark:text-slate-100">
                            {fl.floorName} ({fl.flatCount})
                          </td>
                          <td className="py-2 px-2 text-right">{fl.demandKVA}</td>
                          <td className="py-2 px-2 text-right">{fl.designCurrentA} A</td>
                          <td className="py-2 px-2 font-bold text-[#0B1F3A] dark:text-amber-300">{fl.incomerSpec}</td>
                          <td className="py-2 px-2">{fl.feederCableSpec}</td>
                          <td className={`py-2 pl-2 text-right font-bold ${fl.feederVdPass ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                            {fl.feederVdV} V ({fl.feederVdPercent}%) {fl.feederVdPass ? 'PASS' : 'FAIL'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Per-Flat / Room DB Schedules */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Per-Flat / Room Distribution Board Schedules (Branch MCBs, 30mA RCCB &amp; Spare Ways)
                </h4>
                <div className="space-y-3">
                  {audit.dbSchedule.flatDbs.map((flat) => (
                    <div
                      key={flat.roomId}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {flat.flatName} — {flat.floorName} (Phase {flat.assignedPhase})
                          </span>
                          <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400 mt-0.5">
                            {flat.incomerFormula}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950 font-bold">
                            Incomer: {flat.incomerSpec}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 font-bold">
                            {flat.rccbSpec}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold">
                            Spare Ways: {flat.spareWays} ({flat.totalWays}-Way DB)
                          </span>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-left">
                              <th className="py-1.5 pr-2">Ckt</th>
                              <th className="py-1.5 px-2">Branch Circuit</th>
                              <th className="py-1.5 px-2 text-right">Load (W)</th>
                              <th className="py-1.5 px-2 text-right">Ib (A)</th>
                              <th className="py-1.5 px-2">MCB Size</th>
                              <th className="py-1.5 px-2">Cable Size</th>
                              <th className="py-1.5 pl-2">RCCB</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/60 font-mono-num">
                            {flat.branchCircuits.map((br) => (
                              <tr key={br.circuitCode}>
                                <td className="py-1.5 pr-2 font-bold">{br.circuitCode}</td>
                                <td className="py-1.5 px-2 font-sans">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">{br.circuitType}:</span>{' '}
                                  <span className="text-slate-600 dark:text-slate-400">{br.description}</span>
                                  <div className="text-[10px] font-mono-num text-slate-500">{br.formula}</div>
                                </td>
                                <td className="py-1.5 px-2 text-right">{br.connectedW}</td>
                                <td className="py-1.5 px-2 text-right font-bold">{br.loadCurrentIbA} A</td>
                                <td className="py-1.5 px-2 font-bold text-[#0B1F3A] dark:text-amber-300">{br.mcbSpec}</td>
                                <td className="py-1.5 px-2">{br.cableSpec}</td>
                                <td className="py-1.5 pl-2 text-emerald-700 dark:text-emerald-400">{br.rccbLabel}</td>
                              </tr>
                            ))}
                            <tr className="bg-slate-100/70 dark:bg-slate-800/70">
                              <td className="py-1.5 pr-2 font-bold">SP</td>
                              <td colSpan={6} className="py-1.5 px-2 font-sans text-slate-600 dark:text-slate-300">
                                <strong>{flat.spareWays} Spare Way(s)</strong> (1 per 5 circuits) · Sub-main Feeder:{' '}
                                <span className="font-mono-num">{flat.feederCableSpec} ({flat.feederLengthM}m)</span> — ΔV ={' '}
                                <span className="font-mono-num font-bold">
                                  {flat.feederVdV} V ({flat.feederVdPercent}% {flat.feederVdPass ? 'PASS' : 'FAIL'})
                                </span>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* EXPANDABLE SECTION 1: FLOOR, ROOM & CATEGORY BREAKDOWN */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('breakdown')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              Floor-Wise, Room-Wise & Category-Wise Demand Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {audit.floorBreakdown.length} Floor(s) · {audit.roomBreakdown.length} Room(s) ·{' '}
              {audit.categoryBreakdown.length} Active Categories (Vector P, Q, S & PF)
            </p>
          </div>
          {openSections.breakdown ? (
            <ChevronUp className="w-5 h-5 text-slate-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500" />
          )}
        </button>

        {openSections.breakdown && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-5">
            {/* Floor Breakdown */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Floor-Wise Summary
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-left">
                      <th className="py-2 pr-3">Floor</th>
                      <th className="py-2 px-2 text-right">Rooms</th>
                      <th className="py-2 px-2 text-right">Connected (kW)</th>
                      <th className="py-2 px-2 text-right">Demand (kW)</th>
                      <th className="py-2 px-2 text-right">Reactive (kVAr)</th>
                      <th className="py-2 pl-2 text-right">Apparent (kVA)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                    {audit.floorBreakdown.map((f) => (
                      <tr key={f.floorName}>
                        <td className="py-2 pr-3 font-sans font-semibold text-slate-900 dark:text-slate-100">
                          {f.floorName}
                        </td>
                        <td className="py-2 px-2 text-right">{f.roomCount}</td>
                        <td className="py-2 px-2 text-right">{f.connectedKW}</td>
                        <td className="py-2 px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {f.demandKW}
                        </td>
                        <td className="py-2 px-2 text-right">{f.demandKVAR}</td>
                        <td className="py-2 pl-2 text-right">{f.demandKVA}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Category Breakdown */}
            {audit.categoryBreakdown.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Category-Wise Demand Factors & Standard Basis
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-left">
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 px-2 text-right">Connected (W)</th>
                        <th className="py-2 px-2 text-right">DF</th>
                        <th className="py-2 px-2 text-right">Demand (kW)</th>
                        <th className="py-2 px-2 text-right">Q (kVAr)</th>
                        <th className="py-2 px-2 text-right">Vector PF</th>
                        <th className="py-2 pl-2">Basis</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                      {audit.categoryBreakdown.map((c) => (
                        <tr key={c.category}>
                          <td className="py-2 pr-3 font-sans font-semibold text-slate-900 dark:text-slate-100">
                            {c.category}
                          </td>
                          <td className="py-2 px-2 text-right">{c.connectedW.toLocaleString()}</td>
                          <td className="py-2 px-2 text-right font-bold text-amber-700 dark:text-amber-400">
                            {c.demandFactor}
                          </td>
                          <td className="py-2 px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                            {c.demandKW}
                          </td>
                          <td className="py-2 px-2 text-right">{c.demandKVAR}</td>
                          <td className="py-2 px-2 text-right">{c.effectivePF}</td>
                          <td className="py-2 pl-2 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {c.standardBasis}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* EXPANDABLE SECTION 2: THREE-PHASE R-Y-B BALANCING (Independent Phase PF + Opt-In Apply) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('phase')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                Three-Phase R-Y-B Load Balancing (Independent Phase Vector PF)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                R: {pb.R.demandCurrentA}A (PF {pb.R.vectorPF}) · Y: {pb.Y.demandCurrentA}A (PF {pb.Y.vectorPF}) · B:{' '}
                {pb.B.demandCurrentA}A (PF {pb.B.vectorPF}) · Imbalance: {pb.maxDeviationPercent}%
              </p>
            </div>
          </div>
          {openSections.phase ? (
            <ChevronUp className="w-5 h-5 text-slate-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500" />
          )}
        </button>

        {openSections.phase && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[pb.R, pb.Y, pb.B].map((p) => {
                const colorClass =
                  p.phase === 'R'
                    ? 'border-red-300 dark:border-red-800 bg-red-50/60 dark:bg-red-950/20'
                    : p.phase === 'Y'
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20'
                    : 'border-blue-300 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/20';
                return (
                  <div key={p.phase} className={`rounded-xl border p-3.5 space-y-1.5 ${colorClass}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Phase {p.phase} ({p.voltageV}V L-N)
                      </span>
                      <span className="text-xs font-mono-num font-bold text-slate-700 dark:text-slate-200">
                        PF {p.vectorPF}
                      </span>
                    </div>
                    <p className="text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">
                      {p.demandCurrentA} A{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        (Design: {p.designCurrentA} A)
                      </span>
                    </p>
                    <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                      CL: {p.connectedKW} kW · MD: {p.demandKW} kW · Q: {p.demandKVAR} kVAr · S: {p.demandKVA} kVA
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#0B1F3A] dark:text-white">
                  Recommended Load Redistribution (Opt-In Only — Never Auto-Modifies Your Circuits)
                </p>
                <span className="font-mono-num text-slate-600 dark:text-slate-300">
                  Avg Current: {pb.averageDemandCurrentA} A · Current Imbalance: {pb.maxDeviationPercent}%
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{pb.redistributionPlan.note}</p>

              {pb.redistributionPlan.moves.length > 0 && (
                <div className="space-y-2 pt-1">
                  <ul className="space-y-1 font-mono-num text-[11px] text-slate-700 dark:text-slate-200">
                    {pb.redistributionPlan.moves.map((m) => (
                      <li key={`${m.roomId}_${m.toPhase}`}>
                        • {m.floor} / {m.roomName}: Phase {m.fromPhase} → Phase {m.toPhase} ({m.demandKW} kW)
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                      Projected: R {pb.redistributionPlan.projectedCurrentsA.R}A · Y{' '}
                      {pb.redistributionPlan.projectedCurrentsA.Y}A · B{' '}
                      {pb.redistributionPlan.projectedCurrentsA.B}A (Imbalance:{' '}
                      {pb.redistributionPlan.projectedImbalancePercent}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplyBalanceMoves(pb.redistributionPlan.moves)}
                      className="no-print px-3.5 py-1.5 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      Apply Recommended Balance
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* EXPANDABLE SECTION 3: MAIN BREAKER, CABLE & IEC 60364-5-54 ECC AUDIT */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('breakerCable')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                Main Breaker, Cable Coordination (IB ≤ In ≤ Iz) & IEC 60364-5-54 ECC Audit
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                Status: {bc.status} · {bc.coordinationSummary}
              </p>
            </div>
          </div>
          {openSections.breakerCable ? (
            <ChevronUp className="w-5 h-5 text-slate-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500" />
          )}
        </button>

        {openSections.breakerCable && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Breaker Details */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                <h4 className="font-bold text-[#0B1F3A] dark:text-white">Main Protective Device Audit</h4>
                <dl className="space-y-1 font-mono-num">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">MD / Final Design Current:</dt>
                    <dd className="font-bold text-slate-900 dark:text-white">
                      {bc.maxDemandCurrentA} A / {bc.finalDesignCurrentA} A
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Selected Breaker:</dt>
                    <dd className="font-bold text-emerald-700 dark:text-emerald-400 text-right">
                      {bc.breakerSpec}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Frame / Poles:</dt>
                    <dd className="text-slate-900 dark:text-slate-100">
                      {bc.breakerFrameA} AF · {bc.breakerPoles}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Trip Setting (Ir):</dt>
                    <dd className="text-slate-900 dark:text-slate-100 text-right">
                      {bc.breakerTripSettingIrA}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Breaking Capacity (Icu/Ics):</dt>
                    <dd className="text-slate-900 dark:text-slate-100">
                      {bc.breakerIcuKA ? `${bc.breakerIcuKA} kA / ${bc.breakerIcsKA} kA` : 'DATA REQUIRED (Enter Ik)'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Cable Details */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                <h4 className="font-bold text-[#0B1F3A] dark:text-white">Main Feeder Cable & Derating</h4>
                <dl className="space-y-1 font-mono-num">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Cable Spec (BD rm/re):</dt>
                    <dd className="font-bold text-emerald-700 dark:text-emerald-400 text-right">
                      {bc.cableSpec}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Derating (kt × kg × ki):</dt>
                    <dd className="text-slate-900 dark:text-slate-100">
                      {bc.ktFactor} × {bc.kgFactor} × {bc.kiFactor} = {bc.totalDeratingFactor}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Derated Ampacity (Iz):</dt>
                    <dd className="font-bold text-slate-900 dark:text-white">
                      {bc.cableDeratedIzA} A (Base {bc.cableBaseAmpacityA} A × {bc.parallelRuns} run)
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Coordination Check:</dt>
                    <dd className={bc.coordinationPass ? 'font-bold text-emerald-600' : 'font-bold text-red-600'}>
                      {bc.coordinationSummary}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Voltage Drop:</dt>
                    <dd className="text-slate-900 dark:text-slate-100">
                      {bc.voltageDropPercent !== null
                        ? `${bc.voltageDropV} V (${bc.voltageDropPercent}% — ${bc.voltageDropPass ? 'PASS' : 'FAIL'})`
                        : 'DATA REQUIRED (Enter Length)'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* IEC 60364-5-54 ECC / PE Verification Box */}
            <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-[#0B1F3A] dark:text-white">
                  Protective Conductor (ECC / PE) — IEC 60364-5-54 Dual Verification
                </h4>
                <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono-num text-[11px] font-bold">
                  {bc.eccAudit.status}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 font-mono-num">
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <p className="text-[10px] text-slate-500 font-sans">Method A: Table 54.2</p>
                  <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {bc.eccAudit.table54_2SizeMm2} mm² {bc.eccAudit.eccMaterial}
                  </p>
                  <p className="text-[10px] text-slate-500">Raw: {bc.eccAudit.table54_2RawMm2} mm²</p>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <p className="text-[10px] text-slate-500 font-sans">
                    Method B: Adiabatic (k={bc.eccAudit.kFactor})
                  </p>
                  <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {bc.eccAudit.adiabaticSizeMm2 !== null
                      ? `${bc.eccAudit.adiabaticSizeMm2} mm² ${bc.eccAudit.eccMaterial}`
                      : 'DATA REQUIRED'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {bc.eccAudit.adiabaticRawMm2 !== null
                      ? `S_PE = Ik·√t/k = ${bc.eccAudit.adiabaticRawMm2} mm²`
                      : 'Enter Ik (kA) & t (s)'}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-100/80 dark:bg-emerald-900/35 border border-emerald-300 dark:border-emerald-700">
                  <p className="text-[10px] text-emerald-900 dark:text-emerald-300 font-sans font-semibold">
                    Selected Governing ECC
                  </p>
                  <p className="font-extrabold text-emerald-900 dark:text-emerald-200 mt-0.5">
                    {bc.eccAudit.selectedEccSpec}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-700 dark:text-slate-300">
                <strong>Basis:</strong> {bc.eccAudit.governingBasis} · <em>{bc.eccAudit.kFactorNote}</em>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* EXPANDABLE SECTION 4: FORMULAS USED & STEP-BY-STEP AUDIT */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('formulas')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              Formulas Used & Step-by-Step Calculation Audit
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stacked textbook equations for Vector PF, 3Φ Design Current & IEC 60364-5-54 ECC
            </p>
          </div>
          {openSections.formulas ? (
            <ChevronUp className="w-5 h-5 text-slate-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500" />
          )}
        </button>

        {openSections.formulas && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <FractionEquationCard
                title="Overall Vector Power Factor"
                lhs="PF_vector"
                numerator="MD_kW"
                denominator="√(MD_kW² + Q_kVAr²)"
                substitutedNum={`${audit.maxDemandKW}`}
                substitutedDen={`√(${audit.maxDemandKW}² + ${audit.maxDemandKVAR}²)`}
                resultText={`${audit.overallVectorPF}`}
              />
              <FractionEquationCard
                title={`3-Phase ${audit.threePhaseV}V Final Design Current`}
                lhs="I_design"
                numerator="Design_kVA × 1000"
                denominator="√3 × V_L"
                substitutedNum={`${audit.finalDesignKVA} × 1000`}
                substitutedDen={`1.732 × ${audit.threePhaseV}`}
                resultText={`${audit.designCurrent3PhaseA} A`}
              />
            </div>

            <div className="rounded-xl bg-[#0B1F3A] text-amber-300 dark:bg-slate-950 p-4 border border-slate-700/60">
              <MathFormula expression={audit.formulaLines.join('\n')} />
            </div>

            <ol className="space-y-1.5 text-xs font-mono-num text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl">
              {audit.auditSteps.map((st, idx) => (
                <li key={idx}>{st}</li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {/* EXPANDABLE SECTION 5: ENGINEERING WARNINGS & GENERATOR REQUIREMENT */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('warningsGen')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              Engineering Warnings ({audit.warnings.length}) & Preliminary Generator Requirement
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audit flags, standard verification boundaries, and standby DG estimate
            </p>
          </div>
          {openSections.warningsGen ? (
            <ChevronUp className="w-5 h-5 text-slate-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500" />
          )}
        </button>

        {openSections.warningsGen && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
            {/* Generator Preview */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-[#0B1F3A] dark:text-white">
                  Preliminary Standby Generator Estimate: {audit.generatorPreview.preliminaryGensetKVA} kVA
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  Essential Running: {audit.generatorPreview.essentialRunningKW} kW (
                  {audit.generatorPreview.essentialRunningKVA} kVA) · Largest Motor/Lift:{' '}
                  {audit.generatorPreview.largestMotorOrLiftKW} kW
                </p>
                <p className="font-mono-num text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                  {audit.generatorPreview.formula}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {audit.generatorPreview.note}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('generator')}
                className="no-print shrink-0 px-3.5 py-2 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer"
              >
                Open Full Generator Calculator
              </button>
            </div>

            {/* Warnings List */}
            {audit.warnings.length === 0 ? (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>No active warnings under current inputs.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {audit.warnings.map((w, idx) => (
                  <div
                    key={`${w.code}_${idx}`}
                    className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                      w.severity === 'critical'
                        ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
                        : w.severity === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {w.severity === 'critical' ? (
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : w.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold">{w.title}</p>
                      <p className="mt-0.5">{w.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <strong>Engineering Verification Notice:</strong> Educational & preliminary calculations must be verified against original BNBC 2020 Part 8 Ch. 1, IEC 60364, and manufacturer datasheets (BRB / BBS / Paradise / Schneider / ABB) before final construction issue.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
