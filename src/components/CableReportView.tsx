import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  CableAuditReport,
  CableVerificationStatus,
  formatCableSizeBd,
} from '../utils/cableEngine';

interface CableReportViewProps {
  report: CableAuditReport;
}

function VerificationBadge({ status }: { status: CableVerificationStatus | string }) {
  const map: Record<string, string> = {
    PASS: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
    PRELIMINARY:
      'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
    'DATA REQUIRED':
      'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-700',
    FAIL: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap ${
        map[status] || map['PRELIMINARY']
      }`}
    >
      {status}
    </span>
  );
}

function CheckLine({
  label,
  pass,
  detail,
}: {
  label: string;
  pass: boolean | null;
  detail: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-xs">
      <div className="flex items-start gap-2">
        {pass === true ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        ) : pass === false ? (
          <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
        ) : (
          <ShieldAlert className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        )}
        <div>
          <p className="font-bold text-slate-900 dark:text-slate-100">{label}</p>
          <p className="text-slate-600 dark:text-slate-300 font-mono-num">{detail}</p>
        </div>
      </div>
      <VerificationBadge
        status={pass === true ? 'PASS' : pass === false ? 'FAIL' : 'DATA REQUIRED'}
      />
    </div>
  );
}

export function CableReportView({ report }: CableReportViewProps) {
  const {
    input,
    verificationStatus,
    statusReasons,
    warnings,
    phaseSystemLabel,
    loadCurrentA,
    singlePhaseOverloadWarning,
    breaker,
    cable,
    ecc,
    voltageDrop,
    shortCircuit,
  } = report;

  const scSummaryText =
    shortCircuit.cableScPass === null || shortCircuit.breakerScPass === null
      ? 'DATA REQUIRED (Enter fault kA)'
      : shortCircuit.cableScPass && shortCircuit.breakerScPass
      ? `PASS (Cable max ${shortCircuit.maxCableFaultWithstandKA} kA ≥ ${shortCircuit.prospectiveFaultKA} kA)`
      : `FAIL (Check ${shortCircuit.prospectiveFaultKA} kA duty)`;

  return (
    <div className="space-y-4">
      {report.checkMode === 'manual_check' && (
        <div
          className={`rounded-xl border p-3.5 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2 ${
            voltageDrop.pass && breaker.overloadCoordinationPass
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-100'
          }`}
        >
          <span>
            Manual Size Check: <strong>{cable.sizeDisplayPerRun} {input.conductor} {input.insulation}</strong> ({cable.parallelRuns} run{cable.parallelRuns > 1 ? 's' : ''}) — ΔV = {voltageDrop.dropV} V ({voltageDrop.dropPercent}% vs ≤ {voltageDrop.limitPercent}%) · Iz = {cable.totalDeratedAmpacityA} A · Ib ≤ In ≤ Iz: {breaker.overloadCoordinationPass ? 'PASS' : 'FAIL'}
          </span>
          <VerificationBadge status={voltageDrop.pass && breaker.overloadCoordinationPass ? 'PASS' : 'FAIL'} />
        </div>
      )}

      {/* Critical Single-Phase Warning Banner (Phase NEVER Auto-Changed) */}
      {singlePhaseOverloadWarning && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-400 dark:border-rose-700 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-rose-950 dark:text-rose-100 space-y-1">
            <p className="font-extrabold">Single-Phase System Overload Warning</p>
            <p className="leading-relaxed">{singlePhaseOverloadWarning}</p>
          </div>
        </div>
      )}

      {/* Additional Engineering Warnings */}
      {warnings.filter((w) => w !== singlePhaseOverloadWarning).length > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3.5 space-y-1.5 text-xs text-amber-950 dark:text-amber-200">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Engineering Warnings</span>
          </p>
          <ul className="list-disc pl-5 space-y-1">
            {warnings
              .filter((w) => w !== singlePhaseOverloadWarning)
              .map((w, i) => (
                <li key={i}>{w}</li>
              ))}
          </ul>
        </div>
      )}

      {/* Complete Audited Results Table (All 11 Required Outputs) */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-amber-400" />
              <span>Audited Cable &amp; Protection Summary — {phaseSystemLabel}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Conductor sizes displayed in Bangladesh standard <strong>rm / re</strong> notation with <strong>mm²</strong> cross-section
            </p>
          </div>
          <VerificationBadge status={verificationStatus} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {[
            ['Load Current (IB)', `${loadCurrentA} A (${report.loadPowerKW} kW @ ${input.voltageV} V, PF ${input.pf})`],
            [
              'Breaker Rating',
              `${breaker.frameRatingA} A Frame ${breaker.poles} ${breaker.deviceFamily} (Icu ${breaker.breakingCapacityIcuKA} kA / Ics ${breaker.breakingCapacityIcsKA} kA)`,
            ],
            ['Breaker Trip Setting (In / Ir)', `${breaker.tripSettingIrA} A (${breaker.tripMultiplierNote})`],
            ['Cable Size per Run', `${cable.sizeDisplayPerRun} ${input.conductor} ${input.insulation}`],
            [
              'Number of Parallel Runs',
              `${cable.parallelRuns} run${cable.parallelRuns > 1 ? 's' : ''}/phase (${cable.currentPerRunA} A/run · Total area ${cable.totalConductorAreaMm2} mm²)`,
            ],
            [
              'Total Derated Ampacity (Iz)',
              `${cable.totalDeratedAmpacityA} A (Base ${cable.baseAmpacityPerRunA} A/run → Derated ${cable.deratedAmpacityPerRunA} A/run)`,
            ],
            [
              'ECC / PE Size per Run',
              `${ecc.selectedSizePerRunDisplay} ${ecc.material} · Total: ${ecc.totalArrangementDisplay}`,
            ],
            [
              'Voltage Drop (V)',
              `${voltageDrop.dropV} V (One-way ${voltageDrop.oneWayLengthM} m · Circuit length ${voltageDrop.totalCircuitLengthM} m)`,
            ],
            [
              'Voltage Drop (%)',
              `${voltageDrop.dropPercent}% (Limit ≤ ${voltageDrop.limitPercent}% → ${voltageDrop.pass ? 'PASS' : 'FAIL'})`,
            ],
            ['Short-Circuit Withstand', scSummaryText],
            ['Verification Status', `${verificationStatus} — ${statusReasons[0]}`],
          ].map(([k, v], idx) => (
            <div
              key={idx}
              className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-2.5"
            >
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {k}
              </span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100 break-words">
                {v}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Engineering Audit Breakdown: 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Breaker & Protection Coordination (IB <= In <= Iz) */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs">
          <h4 className="font-bold text-sm text-[#0B1F3A] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
            Breaker Coordination &amp; Short-Circuit Audit
          </h4>
          <CheckLine
            label="Overload Protection (IB ≤ In/Ir ≤ Iz)"
            pass={breaker.overloadCoordinationPass}
            detail={`IB ${loadCurrentA} A ≤ Ir ${breaker.tripSettingIrA} A ≤ Iz ${cable.totalDeratedAmpacityA} A`}
          />
          <CheckLine
            label="Breaker Breaking Capacity (Icu ≥ Ik)"
            pass={shortCircuit.breakerScPass}
            detail={
              shortCircuit.prospectiveFaultKA !== null
                ? `Icu ${breaker.breakingCapacityIcuKA} kA (Ics ${breaker.breakingCapacityIcsKA} kA) vs Ik ${shortCircuit.prospectiveFaultKA} kA`
                : `Icu ${breaker.breakingCapacityIcuKA} kA — prospective fault current (kA) missing`
            }
          />
          <CheckLine
            label="Cable Short-Circuit Thermal Withstand (S ≥ I√t / k)"
            pass={shortCircuit.cableScPass}
            detail={
              shortCircuit.minPhaseAreaScMm2 !== null
                ? `Installed ${shortCircuit.installedPhaseAreaMm2} mm² vs Min ${shortCircuit.minPhaseAreaScMm2} mm² (k=${shortCircuit.cableKFactor}, t=${shortCircuit.disconnectionTimeS}s · Max ${shortCircuit.maxCableFaultWithstandKA} kA)`
                : `Installed ${shortCircuit.installedPhaseAreaMm2} mm² (k=${shortCircuit.cableKFactor}) — enter fault kA to verify`
            }
          />
          <p className="text-slate-600 dark:text-slate-300 pt-1">
            <strong>Selection Reason:</strong> {breaker.selectionReason}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            <strong>Disconnection &amp; Coordination:</strong> {shortCircuit.coordinationNote}
          </p>
        </div>

        {/* 2. Ampacity Derating, Parallel Runs, ECC & Voltage Drop Audit */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs">
          <h4 className="font-bold text-sm text-[#0B1F3A] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
            Ampacity Derating, ECC (IEC 60364-5-54) &amp; Voltage Drop Audit
          </h4>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5 space-y-1 font-mono-num">
            <p className="text-slate-800 dark:text-slate-200">
              <strong>Base Ampacity / Run:</strong> {cable.baseAmpacityPerRunA} A ({input.conductor} {input.insulation} @ {cable.maxConductorTempC}°C)
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              <strong>Derating Factors:</strong> k_t ({cable.tempDeratingKt}) × k_inst ({cable.installDeratingKinst}) × k_type ({cable.cableTypeDeratingKtype}) × k_g ({cable.groupingDeratingKg}) × k_par ({cable.parallelGroupingFactorKp}) = <strong>{cable.totalDeratingFactor}</strong>
            </p>
            <p className="text-emerald-800 dark:text-emerald-300 font-bold">
              Derated / Run: {cable.deratedAmpacityPerRunA} A × {cable.parallelRuns} run{cable.parallelRuns > 1 ? 's' : ''} = Total Iz {cable.totalDeratedAmpacityA} A
            </p>
          </div>

          <CheckLine
            label="ECC / PE Earth Conductor (IEC 60364-5-54)"
            pass={ecc.adiabaticVerified === null ? true : ecc.adiabaticVerified}
            detail={
              ecc.adiabaticMinTotalAreaMm2 !== null && shortCircuit.earthFaultKA !== null
                ? `Adiabatic (If=${shortCircuit.earthFaultKA} kA, t=${shortCircuit.disconnectionTimeS}s, k=${ecc.kFactor}): Selected ${ecc.totalArrangementDisplay} (${ecc.totalEccAreaMm2} mm² vs min ${ecc.adiabaticMinTotalAreaMm2} mm² · Table 54.2 ref: ${formatCableSizeBd(ecc.table54_2SizePerRunMm2, input.construction)}/run)`
                : `IEC Table 54.2: ${ecc.totalArrangementDisplay} (fault current not entered; enter If & t for adiabatic S = I√t/k)`
            }
          />

          <CheckLine
            label={`Voltage Drop (${voltageDrop.tempBasis === 'cold_20c' ? 'Cold 20°C' : `Hot ${voltageDrop.conductorOperatingTempC}°C`})`}
            pass={voltageDrop.pass}
            detail={`${voltageDrop.tempBasisLabel} · R=${voltageDrop.rOperatingOhmPerKm} Ω/km, X=${voltageDrop.xOhmPerKm} Ω/km · ΔV=${voltageDrop.dropV} V (${voltageDrop.dropPercent}% vs ≤${voltageDrop.limitPercent}%)`}
          />

          <p className="text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-2">
            <strong>Safety Note:</strong> Cross-sectional area alone never proves cable safety. Ampacity must always be verified against actual installation method, ambient temperature, grouping, protective-device trip curve, and manufacturer (BRB/BBS/Paradise) datasheet.
          </p>
        </div>
      </div>

      {/* Substituted Formulas for Hand Verification */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-xs">
        <h4 className="font-bold text-[#0B1F3A] dark:text-white">
          Step-by-Step Formulas with Substituted Values (Verify by Hand)
        </h4>
        <ul className="space-y-1.5 font-mono-num text-slate-700 dark:text-slate-300">
          <li><strong>1. Load Current:</strong> {report.formulas.loadCurrent}</li>
          <li><strong>2. Derated Ampacity:</strong> {report.formulas.derating}</li>
          <li><strong>3. Protection Coordination:</strong> {report.formulas.coordination}</li>
          <li><strong>4. Voltage Drop:</strong> {report.formulas.voltageDrop}</li>
          <li><strong>5. ECC / PE Sizing:</strong> {report.formulas.ecc}</li>
          <li><strong>6. Short-Circuit:</strong> {report.formulas.shortCircuit}</li>
        </ul>
      </div>

      {/* Parallel Cable Verification Requirements (shown whenever runs >= 2) */}
      {cable.parallelRuns > 1 && (
        <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-4 space-y-2 text-xs text-blue-950 dark:text-blue-100">
          <p className="font-bold">
            Parallel Cable Installation Requirements ({cable.parallelRuns} × {cable.sizeDisplayPerRun} per Phase — {cable.currentPerRunA} A/run)
          </p>
          <ul className="list-disc pl-5 space-y-1">
            {cable.parallelChecklist.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
