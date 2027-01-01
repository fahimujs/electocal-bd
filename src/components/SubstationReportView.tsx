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
  FileSpreadsheet,
  FileText,
  Info,
  Printer,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { SavedCalculation } from '../types/electrical';
import {
  CalculationBlock,
  EngineeringStatus,
  RequirementClassification,
  SectionSummaryHeader,
  SubstationDesignReport,
} from '../utils/substationEngine';
import {
  exportSubstationToExcel,
  exportSubstationToPdf,
} from '../utils/substationExport';
import { MathFormula } from './MathFormula';

interface SubstationReportViewProps {
  report: SubstationDesignReport;
  onSaveProject: (entry: SavedCalculation) => void;
}

function getStatusBadgeClasses(status: EngineeringStatus): string {
  switch (status) {
    case 'PASS':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700';
    case 'WARNING':
      return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700';
    case 'DATA REQUIRED':
      return 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700';
    case 'FAIL':
      return 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700';
    case 'REQUIRES ENGINEER VERIFICATION':
    default:
      return 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600';
  }
}

function StatusIcon({ status }: { status: EngineeringStatus }) {
  switch (status) {
    case 'PASS':
      return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />;
    case 'FAIL':
      return <XCircle className="w-3.5 h-3.5 shrink-0" />;
    case 'WARNING':
      return <AlertTriangle className="w-3.5 h-3.5 shrink-0" />;
    case 'DATA REQUIRED':
      return <Info className="w-3.5 h-3.5 shrink-0" />;
    case 'REQUIRES ENGINEER VERIFICATION':
    default:
      return <ShieldAlert className="w-3.5 h-3.5 shrink-0" />;
  }
}

function StatusBadge({ status }: { status: EngineeringStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold tracking-wide whitespace-nowrap ${getStatusBadgeClasses(
        status
      )}`}
    >
      <StatusIcon status={status} />
      <span>{status}</span>
    </span>
  );
}

function ClassificationTag({
  classification,
}: {
  classification: RequirementClassification;
}) {
  const tone =
    classification === 'Mandatory Standard Requirement'
      ? 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-200 dark:border-indigo-800'
      : classification === 'Engineering Assumption'
      ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800'
      : classification === 'Requires Site / Manufacturer Verification'
      ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800'
      : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${tone}`}
    >
      {classification}
    </span>
  );
}

function FormulaBox({ block }: { block: CalculationBlock }) {
  return (
    <div className="rounded-xl bg-slate-900 dark:bg-slate-950 text-slate-100 border border-slate-700/80 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
          Engineering Formula &amp; Step-by-Step Verification
        </span>
        <span className="text-[11px] font-mono-num text-emerald-300 font-semibold">
          {block.finalResult}
        </span>
      </div>
      <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-3 py-2.5 text-amber-200 overflow-x-auto">
        <MathFormula expression={block.formula} compact />
      </div>
      <div className="text-[11px] text-slate-300 font-mono-num">
        <span className="font-semibold text-slate-400">Inputs: </span>
        {block.inputValues}
      </div>
      <ol className="space-y-1 text-xs text-slate-200 font-mono-num list-decimal pl-4">
        {block.steps.map((step, i) => (
          <li key={i} className="leading-relaxed">
            {step}
          </li>
        ))}
      </ol>
      {block.engineeringNotes && (
        <p className="text-[11px] text-amber-200/90 border-t border-slate-800 pt-2">
          Note: {block.engineeringNotes}
        </p>
      )}
    </div>
  );
}

export function SubstationReportView({
  report,
  onSaveProject,
}: SubstationReportViewProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showAlerts, setShowAlerts] = useState(false);
  const [showSaveBar, setShowSaveBar] = useState(false);
  const [saveLabel, setSaveLabel] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const {
    input,
    transformer,
    htSystem,
    rmu,
    metering,
    acb,
    shortCircuit,
    apfc,
    busbar,
    generator,
    cable,
    earthing,
    standardsMatrix,
    sectionHeaders,
    calculationBlocks,
    warnings,
    missingDataList,
  } = report;

  const findBlock = (id: string) => calculationBlocks.find((b) => b.id === id);

  const toggleSection = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allExpanded = sectionHeaders.every((s) => Boolean(expandedIds[s.id]));
  const toggleAllSections = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      sectionHeaders.forEach((s) => {
        next[s.id] = true;
      });
      setExpandedIds(next);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      saveLabel.trim() || `${input.projectName} (${transformer.selectedKVA} kVA)`;
    onSaveProject({
      id: `sub_${Date.now()}`,
      name: label,
      calculatorId: 'substation',
      calculatorTitle: `Substation Design (${input.htVoltageKV}kV/${input.ltVoltageV}V)`,
      createdAt: new Date().toISOString(),
      summary: `Tx ${transformer.selectedKVA} kVA (${transformer.actualLoadingPct}%) · ACB ${acb.frameRatingA}A (Ir ${acb.longTimeSettingIrA}A) · IEC 60909 ${shortCircuit.terminalIscKA} kA · APFC ${apfc.selectedBankKVAR} kVAr · Gen Prime ${generator.primeLoadingDeratedPct}% / Standby ${generator.standbyLoadingDeratedPct}%`,
      primaryAnswer: `${transformer.selectedKVA} kVA (${report.overallStatus})`,
      inputs: {
        projectName: input.projectName,
        maxDemandKW: input.maxDemandKW,
        initialPF: input.initialPF,
        targetPF: input.targetPF,
        htVoltageKV: input.htVoltageKV,
        ltVoltageV: input.ltVoltageV,
        transformerLoadingLimitPct: input.transformerLoadingLimitPct,
        projectDesignMargin: input.projectDesignMargin,
        utilityName: input.utilityName,
      },
      resultSnapshot: {
        formulaUsed: report.summaryFormula,
        steps: report.summarySteps,
        metrics: [
          {
            label: 'Transformer',
            value: `${transformer.selectedKVA} kVA (${transformer.actualLoadingPct}%)`,
          },
          {
            label: `HT / LT FLC`,
            value: `${transformer.htFullLoadCurrentA} A / ${transformer.ltFullLoadCurrentA} A`,
          },
          {
            label: 'IEC 60909 Fault / ACB',
            value: `${shortCircuit.terminalIscKA} kA · ${acb.frameRatingA}A (Ir ${acb.longTimeSettingIrA}A)`,
          },
          {
            label: 'Overall Status',
            value: report.overallStatus,
          },
        ],
        recommendationEn: report.recommendationEn,
        recommendationBn: report.recommendationBn,
      },
    });
    setSaveLabel('');
    setShowSaveBar(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const renderSectionDetail = (header: SectionSummaryHeader) => {
    switch (header.id) {
      case 'transformer': {
        const block = findBlock('calc_tx');
        return (
          <div className="space-y-4">
            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 p-3 text-xs text-sky-950 dark:text-sky-200 space-y-1">
              <div><strong>PF Basis Disclosure:</strong> {transformer.pfBasisDisclosure}</div>
              <div className="font-mono-num text-[11px]">{transformer.substitutedKvaFormula}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Apparent Demand (kVA)</div>
                <div className="text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-0.5">
                  {transformer.apparentPowerKVA} kVA
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {transformer.maxDemandKW} kW ÷ PF {transformer.pfUsedForSizing} ({transformer.pfBasis === 'before_pfi' ? 'Before PFI' : 'After PFI'})
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">
                  At {transformer.loadingLimitPct}% Loading Limit
                </div>
                <div className="text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-0.5">
                  {transformer.requiredAtLoadingLimitKVA} kVA
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Configurable design limit
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">
                  Actual Loading &amp; Spare
                </div>
                <div className="text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-0.5">
                  {transformer.actualLoadingPct}% / {transformer.spareCapacityKVA} kVA
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Spare {transformer.spareCapacityKW} kW ({transformer.spareCapacityPct}%)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">
                  Vector / Cooling / %Z
                </div>
                <div className="text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-0.5">
                  {transformer.vectorGroup} · {transformer.impedancePct}%
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {transformer.cooling} · Inrush {transformer.inrushCurrentHtRangeA}
                </div>
              </div>
            </div>

            {/* Separate 80% loading vs optional project design margins */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Sizing Criterion (Kept Strictly Separate)</th>
                    <th className="px-3 py-2">Required kVA</th>
                    <th className="px-3 py-2">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono-num">
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold">
                      Configurable {transformer.loadingLimitPct}% Loading Limit
                    </td>
                    <td className="px-3 py-2 font-bold">{transformer.requiredAtLoadingLimitKVA} kVA</td>
                    <td className="px-3 py-2 font-sans text-slate-600 dark:text-slate-300">
                      {transformer.loadingCriterionSource}
                    </td>
                  </tr>
                  {transformer.marginComparison.map((m) => (
                    <tr
                      key={m.margin}
                      className={
                        transformer.projectDesignMargin === m.margin
                          ? 'bg-amber-50/70 dark:bg-amber-950/20'
                          : ''
                      }
                    >
                      <td className="px-3 py-2 font-sans">
                        Optional Project Design Margin ({m.margin.toFixed(2)}×)
                        {transformer.projectDesignMargin === m.margin && (
                          <span className="ml-2 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            [ACTIVE]
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-bold">{m.requiredKVA} kVA</td>
                      <td className="px-3 py-2 font-sans text-slate-600 dark:text-slate-300">
                        Engineering Assumption (Optional future growth — NOT mandatory BNBC)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {block && <FormulaBox block={block} />}
          </div>
        );
      }

      case 'ht_switchgear':
        return (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">HT Equipment</th>
                    <th className="px-3 py-2">Calculated</th>
                    <th className="px-3 py-2">Selected Specification</th>
                    <th className="px-3 py-2">Status &amp; Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {htSystem.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2.5 font-bold text-slate-900 dark:text-slate-100">
                        {item.equipment}
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-slate-700 dark:text-slate-300">
                        {item.calculatedValue}
                      </td>
                      <td className="px-3 py-2.5 space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.selectedRating}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.selectionReason}
                        </div>
                        <div className="text-[10px] text-amber-700 dark:text-amber-300">
                          Needs: {item.additionalDataRequired}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={item.status} />
                          <ClassificationTag classification={item.classification} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'rmu_metering':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-[#0B1F3A] dark:text-amber-300">
                  {rmu.ways}-Way RMU Architecture ({rmu.ratedVoltageKV} kV, {rmu.ratedCurrentA} A)
                </h4>
                <StatusBadge status={rmu.status} />
              </div>
              <p>
                <span className="font-semibold">Ring Feeders (LBS):</span> {rmu.incomingFeederConfig}
              </p>
              <p>
                <span className="font-semibold">Transformer Tee-Off:</span> {rmu.transformerFeederConfig}
              </p>
              <p>
                <span className="font-semibold">Short-Time Withstand:</span> {rmu.shortTimeWithstand}
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
                <strong>VCB vs LBS Distinction:</strong> {rmu.lbsBreakingNote}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                <strong>Utility Data Required:</strong> {rmu.utilityDataRequired}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-[#0B1F3A] dark:text-amber-300">
                  Independent HT vs LT Metering Specification
                </h4>
                <StatusBadge status={metering.status} />
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono-num">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <div className="text-[10px] font-sans text-slate-500">HT Metering CT (11 kV)</div>
                  <div className="font-bold text-slate-900 dark:text-white">{metering.htCtRatio}</div>
                  <div className="text-[10px] text-slate-500">{metering.htCtAccuracyAndBurden}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <div className="text-[10px] font-sans text-slate-500">HT Metering PT</div>
                  <div className="font-bold text-slate-900 dark:text-white">{metering.htPtRatio}</div>
                  <div className="text-[10px] text-slate-500">{metering.htPtAccuracyAndBurden}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <div className="text-[10px] font-sans text-slate-500">LT Panel CT ({input.ltVoltageV} V)</div>
                  <div className="font-bold text-slate-900 dark:text-white">{metering.ltCtRatio}</div>
                  <div className="text-[10px] text-slate-500">{metering.ltCtAccuracyAndBurden}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <div className="text-[10px] font-sans text-slate-500">Metering Class</div>
                  <div className="font-bold text-slate-900 dark:text-white">{metering.meterAccuracyClass}</div>
                  <div className="text-[10px] text-slate-500">{metering.meteringConnection}</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {metering.ratioDistinctionNote}
              </p>
            </div>
          </div>
        );

      case 'lt_acb':
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Frame Rating (In)</div>
                <div className="text-base font-extrabold font-mono-num">{acb.frameRatingA} A</div>
                <div className="text-[10px] text-slate-500">{acb.poles} · {acb.mountingType}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Long-Time Trip (Ir)</div>
                <div className="text-base font-extrabold font-mono-num">{acb.longTimeSettingIrA} A</div>
                <div className="text-[10px] text-slate-500">
                  {acb.longTimeMultiplierOfFrame}× In ({acb.isManualTripIr ? 'Manual Override' : 'Coordinated Auto'})
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Breaking Capacity</div>
                <div className="text-base font-extrabold font-mono-num">{acb.breakingCapacityKA} kA</div>
                <div className="text-[10px] text-slate-500">
                  vs IEC 60909 {shortCircuit.terminalIscKA} kA ({acb.breakingCapacityPass ? 'Adequate' : 'UNDERSIZED'})
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Downstream Selectivity</div>
                <div className="text-base font-extrabold font-mono-num">{acb.selectivityRatio}:1</div>
                <div className="text-[10px] text-slate-500">
                  vs {acb.downstreamMccbA} A largest MCCB
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5">
              <div><strong>Short-Time (Isd):</strong> <span className="font-mono-num">{acb.shortTimeSettingRange}</span></div>
              <div><strong>Instantaneous (Ii):</strong> <span className="font-mono-num">{acb.instantaneousSettingNote}</span></div>
              <div><strong>Earth-Fault (Ig):</strong> <span className="font-mono-num">{acb.earthFaultSettingRange}</span></div>
              <div className="pt-1 text-slate-600 dark:text-slate-300">{acb.suitabilityAudit}</div>
              <div className="text-slate-600 dark:text-slate-300">{acb.coordinationNote}</div>
              {(acb.exceedsCableCapacity || acb.exceedsBusbarCapacity) && (
                <div className="mt-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 font-semibold">
                  FAIL: {acb.exceedsCableCapacity ? 'ACB Long-Time trip Ir exceeds LT feeder cable Iz. ' : ''}
                  {acb.exceedsBusbarCapacity ? 'ACB trip Ir exceeds busbar continuous derated ampacity.' : ''}
                </div>
              )}
            </div>
          </div>
        );

      case 'short_circuit': {
        const block = findBlock('calc_sc');
        return (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 p-3 space-y-1 text-sky-950 dark:text-sky-200">
              <div className="font-bold">Simple Transformer Fault Formula (Infinite Bus Hand Check):</div>
              <div className="font-mono-num text-[11px] font-semibold">{shortCircuit.simpleTransformerIscFormula}</div>
              <div className="text-[11px]">{shortCircuit.iecVsSimpleDifferenceNote}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800">
                <div className="text-[10px] font-semibold text-sky-700 dark:text-sky-300 uppercase">Simple Tx Isc (FLA/%Z)</div>
                <div className="text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-white">{shortCircuit.simpleTransformerIscKA} kA</div>
                <div className="text-[10px] text-slate-500">{transformer.ltFullLoadCurrentA}A ÷ {shortCircuit.transformerImpedancePct}%</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">IEC 60909 Terminal I''k3</div>
                <div className="text-base font-extrabold font-mono-num">{shortCircuit.terminalIscKA} kA</div>
                <div className="text-[10px] text-slate-500">Incl. {shortCircuit.motorContributionKA} kA motor</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Panel-End Fault I''k3</div>
                <div className="text-base font-extrabold font-mono-num">{shortCircuit.panelEndIscKA} kA</div>
                <div className="text-[10px] text-slate-500">After {cable.lengthM}m cable Z</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Peak Asymmetric ip</div>
                <div className="text-base font-extrabold font-mono-num">{shortCircuit.peakFaultTerminalKA} kA</div>
                <div className="text-[10px] text-slate-500">κ = {shortCircuit.kappaTerminal} (R/X = {shortCircuit.rxRatioTerminal})</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">IEC 60909 Factors</div>
                <div className="text-base font-extrabold font-mono-num">
                  c={shortCircuit.cMaxFactor} · K_T={shortCircuit.kTFactor}
                </div>
                <div className="text-[10px] text-slate-500">
                  Upstream: {shortCircuit.upstreamFaultMVA > 0 ? `${shortCircuit.upstreamFaultMVA} MVA` : 'MISSING'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Equipment</th>
                    <th className="px-3 py-2">IEC 60909 Fault Duty</th>
                    <th className="px-3 py-2">Proposed Rating</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {shortCircuit.equipmentChecks.map((eq, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-bold">{eq.equipment}</td>
                      <td className="px-3 py-2 font-mono-num">{eq.faultDuty}</td>
                      <td className="px-3 py-2 font-mono-num">
                        <div>{eq.proposedRating}</div>
                        <div className="text-[10px] font-sans text-slate-500">{eq.note}</div>
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={eq.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {block && <FormulaBox block={block} />}
          </div>
        );
      }

      case 'apfc': {
        const block = findBlock('calc_apfc');
        return (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Required / Selected</div>
                <div className="text-base font-extrabold font-mono-num">
                  {apfc.requiredKVAR} → {apfc.selectedBankKVAR} kVAr
                </div>
                <div className="text-[10px] text-slate-500">{apfc.stepsDisplay}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Capacitor Rating</div>
                <div className="text-base font-extrabold font-mono-num">
                  {apfc.capacitorVoltageRatingV} V · {apfc.capacitorCurrentA} A
                </div>
                <div className="text-[10px] text-slate-500">Min req: {apfc.minRequiredCapVoltageV} V</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">kVA Before → After</div>
                <div className="text-base font-extrabold font-mono-num">
                  {apfc.kvaBefore} → {apfc.kvaAfter} kVA
                </div>
                <div className="text-[10px] text-slate-500">PF {apfc.initialPF} → {apfc.targetPF}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">LT Current Saved</div>
                <div className="text-base font-extrabold font-mono-num text-emerald-700 dark:text-emerald-300">
                  −{apfc.currentReductionA} A (−{apfc.currentReductionPct}%)
                </div>
                <div className="text-[10px] text-slate-500">
                  {apfc.ltCurrentBeforeA} A → {apfc.ltCurrentAfterA} A
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-amber-900 dark:text-amber-200">
              <strong>Detuning &amp; Harmonics:</strong> {apfc.detunedReactorSpec}. {apfc.harmonicAnalysisNote}
            </div>
            {block && <FormulaBox block={block} />}
          </div>
        );
      }

      case 'busbar':
        return (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Comparison Metric</th>
                    <th className="px-3 py-2">Copper (Cu) {input.busbarMaterial === 'Cu' ? '(Active)' : ''}</th>
                    <th className="px-3 py-2">Aluminium (Al) {input.busbarMaterial === 'Al' ? '(Active)' : ''}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono-num">
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold">Bar Configuration</td>
                    <td className="px-3 py-2 font-bold">{busbar.copperAudit.configuration}</td>
                    <td className="px-3 py-2 font-bold">{busbar.aluminiumAudit.configuration}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold">Cross-Sectional Area (mm²) — Separate from Ampacity</td>
                    <td className="px-3 py-2">{busbar.copperAudit.areaPerPhaseMm2} mm²</td>
                    <td className="px-3 py-2">{busbar.aluminiumAudit.areaPerPhaseMm2} mm²</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold">Derated Continuous Ampacity (A)</td>
                    <td className="px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300">
                      {busbar.copperAudit.verifiedContinuousAmpacityA} A
                    </td>
                    <td className="px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300">
                      {busbar.aluminiumAudit.verifiedContinuousAmpacityA} A
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold">Derating Factors (Temp / Orient / Vent / Parallel)</td>
                    <td className="px-3 py-2">
                      {busbar.copperAudit.tempFactor} / {busbar.copperAudit.orientationFactor} / {busbar.copperAudit.ventilationFactor} / {busbar.copperAudit.parallelFactor}
                    </td>
                    <td className="px-3 py-2">
                      {busbar.aluminiumAudit.tempFactor} / {busbar.aluminiumAudit.orientationFactor} / {busbar.aluminiumAudit.ventilationFactor} / {busbar.aluminiumAudit.parallelFactor}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold">SC Thermal Min Area / Electrodynamic Force</td>
                    <td className="px-3 py-2">
                      ≥ {busbar.copperAudit.minThermalScAreaMm2} mm² · {busbar.copperAudit.electrodynamicForceNPerM} N/m
                    </td>
                    <td className="px-3 py-2">
                      ≥ {busbar.aluminiumAudit.minThermalScAreaMm2} mm² · {busbar.aluminiumAudit.electrodynamicForceNPerM} N/m
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans font-semibold">Neutral &amp; Earth Busbar</td>
                    <td className="px-3 py-2 font-sans">{busbar.copperAudit.neutralBusbarSpec} | {busbar.copperAudit.earthBusbarSpec}</td>
                    <td className="px-3 py-2 font-sans">{busbar.aluminiumAudit.neutralBusbarSpec} | {busbar.aluminiumAudit.earthBusbarSpec}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {busbar.selected.selectionReason}
            </p>
          </div>
        );

      case 'generator': {
        const block = findBlock('calc_gen');
        if (generator.notConfigured) {
          return (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 p-4 text-sky-950 dark:text-sky-200">
                <div className="font-bold">Generator Not Yet Configured</div>
                <p className="mt-1">{generator.suitabilitySummary}</p>
              </div>
              {block && <FormulaBox block={block} />}
            </div>
          );
        }
        return (
          <div className="space-y-4 text-xs">
            {/* CRITICAL FIX: Standby vs Prime side-by-side */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div
                className={`rounded-xl border p-4 space-y-1.5 ${
                  generator.suitableForEmergencyStandby
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0B1F3A] dark:text-white">
                    EMERGENCY STANDBY RATING ({generator.standbyKVA} kVA)
                  </span>
                  <StatusBadge status={generator.suitableForEmergencyStandby ? 'PASS' : 'FAIL'} />
                </div>
                <div className="font-mono-num space-y-1 text-slate-800 dark:text-slate-200">
                  <div>Nameplate Rated Power: <strong>{generator.standbyRatedKW} kW</strong> ({generator.standbyKVA} × PF {generator.genPF})</div>
                  <div>After {generator.deratingPct}% Site Derating: <strong>{generator.standbyDeratedKW} kW</strong></div>
                  <div>Essential Load ({generator.essentialLoadKW} kW) Loading: <strong className="text-sm">{generator.standbyLoadingDeratedPct}%</strong> (Nameplate {generator.standbyLoadingNameplatePct}%)</div>
                  <div>Standby Rated Current ({generator.generatorVoltageV} V): {generator.standbyCurrentA} A</div>
                </div>
                <div className="text-[11px] font-bold pt-1">
                  Verdict: {generator.suitableForEmergencyStandby ? 'SUITABLE for Emergency Standby Only' : 'UNSUITABLE — Overloaded even on Standby'}
                </div>
              </div>

              <div
                className={`rounded-xl border p-4 space-y-1.5 ${
                  generator.suitableForContinuousPrime
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0B1F3A] dark:text-white">
                    CONTINUOUS PRIME RATING ({generator.primeKVA} kVA)
                  </span>
                  <StatusBadge
                    status={
                      generator.primeLoadingDeratedPct > 100
                        ? 'FAIL'
                        : generator.suitableForContinuousPrime
                        ? 'PASS'
                        : 'WARNING'
                    }
                  />
                </div>
                <div className="font-mono-num space-y-1 text-slate-800 dark:text-slate-200">
                  <div>Nameplate Rated Power: <strong>{generator.primeRatedKW} kW</strong> ({generator.primeKVA} × PF {generator.genPF})</div>
                  <div>After {generator.deratingPct}% Site Derating: <strong>{generator.primeDeratedKW} kW</strong></div>
                  <div>Essential Load ({generator.essentialLoadKW} kW) Loading: <strong className="text-sm">{generator.primeLoadingDeratedPct}%</strong> (Nameplate {generator.primeLoadingNameplatePct}%)</div>
                  <div>Prime Rated Current ({generator.generatorVoltageV} V): {generator.primeCurrentA} A</div>
                </div>
                <div className="text-[11px] font-bold pt-1">
                  Verdict: {generator.suitableForContinuousPrime ? 'SUITABLE for Continuous Prime' : 'UNSUITABLE for Continuous Prime (Exceeds 85% continuous margin)'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5">
              <div><strong>Largest Motor Starting:</strong> {generator.largestMotorKW} kW ({generator.motorStarterLabel}) → <span className="font-mono-num">{generator.motorStartingCurrentA} A ({generator.motorStartingKVA} kVA)</span> · Transient Dip (Xd''={generator.xdDoublePrime}): <span className="font-mono-num font-bold">{generator.estimatedVDropOnPrimePct}% (Prime) / {generator.estimatedVDropOnStandbyPct}% (Standby)</span></div>
              <div><strong>First Load Step Pickup:</strong> <span className="font-mono-num">{generator.firstStepLoadKW} kW ({generator.firstStepPctOfPrime}% of derated Prime)</span> — {generator.firstStepAcceptable ? 'Acceptable (≤65% ISO 8528 guideline)' : 'High (>65%) — split ATS load pickup into multiple timed steps'}</div>
              <div><strong>Generator Protection &amp; ATS:</strong> {generator.generatorAcbSpec} | {generator.atsRatingSpec}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">{generator.decrementCurveNote}</div>
            </div>

            {block && <FormulaBox block={block} />}
          </div>
        );
      }

      case 'cable': {
        const block = findBlock('calc_cable');
        return (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Selected Phase Cable</div>
                <div className="text-sm font-extrabold font-mono-num mt-0.5">
                  {cable.parallelRuns} × {cable.sizeMm2PerRun} sq.mm
                </div>
                <div className="text-[10px] text-slate-500">{cable.material} {cable.insulation} ({cable.installMethodLabel})</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Exact Derated Iz</div>
                <div className="text-base font-extrabold font-mono-num mt-0.5">
                  {cable.totalDeratedAmpacityA} A
                </div>
                <div className="text-[10px] text-slate-500">
                  Ib {cable.ibCurrentA} ≤ Ir {cable.designCurrentA} ≤ Iz ({cable.ampacityPass ? 'PASS' : 'FAIL'})
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Voltage Drop ({cable.lengthM}m)</div>
                <div className="text-base font-extrabold font-mono-num mt-0.5">
                  {cable.voltageDropAtFlcPct}% (FLC)
                </div>
                <div className="text-[10px] text-slate-500">
                  {cable.voltageDropAtActualPct}% at actual load ({cable.voltageDropAtFlcV} V)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Thermal SC &amp; ECC</div>
                <div className="text-base font-extrabold font-mono-num mt-0.5">
                  ECC {cable.eccSelectedMm2} mm² Cu
                </div>
                <div className="text-[10px] text-slate-500">
                  SC Min {cable.minScAreaMm2} mm² ({cable.shortCircuitWithstandPass ? 'PASS' : 'FAIL'})
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 px-3 py-2 font-mono-num text-[11px] space-y-1">
                <div>
                  <strong>Derating Breakdown (I_z = I_t × K_t × K_i × K_g × K_o × runs):</strong>{' '}
                  It = {cable.perRunBaseAmpacityA} A/run × Kt ({cable.tempDerating}) × Ki ({cable.installDerating}) × Kg ({cable.groupingDerating}) × Ko ({cable.otherDerating}) = Product <strong>{cable.totalDerating}</strong> → Iz = <strong>{cable.totalDeratedAmpacityA} A</strong>
                </div>
                <div className={cable.ampacityPass ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-red-700 dark:text-red-400 font-bold'}>
                  Coordination Check: Ib ({cable.ibCurrentA} A) ≤ In/Ir ({cable.designCurrentA} A) ≤ Iz ({cable.totalDeratedAmpacityA} A) → {cable.ampacityPass ? 'PASS' : 'FAIL'}
                </div>
              </div>
              <div><strong>Reference Table:</strong> {cable.referenceTableSource}</div>
              <div><strong>Neutral Conductor ({cable.harmonicNeutralPct}%):</strong> {cable.neutralConductorSpec}</div>
              <div><strong>Protective Earth (ECC / PE):</strong> {cable.earthConductorSpec}</div>
              <div className="pt-1">
                <strong>Parallel Run Compliance Checklist:</strong>
                <ul className="list-disc pl-5 mt-1 space-y-0.5 text-slate-600 dark:text-slate-300">
                  {cable.parallelComplianceChecklist.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>

            {block && <FormulaBox block={block} />}
          </div>
        );
      }

      case 'earthing': {
        const block = findBlock('calc_earth');
        return (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Single Rod R₁</div>
                <div className="text-base font-extrabold font-mono-num">{earthing.singleRodResistanceOhm} Ω</div>
                <div className="text-[10px] text-slate-500">ρ={earthing.soilResistivityOhmM} Ω·m, L={earthing.rodLengthM}m</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Rods Only (Mutual F)</div>
                <div className="text-base font-extrabold font-mono-num">{earthing.estimatedRodsOnlyOhm} Ω</div>
                <div className="text-[10px] text-slate-500">{earthing.rodCount} rods, F={earthing.mutualCouplingFactor}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Grid + Rods (Sverak Est.)</div>
                <div className="text-base font-extrabold font-mono-num">{earthing.estimatedGridPlusRodsOhm} Ω</div>
                <div className="text-[10px] text-slate-500">{earthing.gridAreaSqM} m² mesh (Estimate Only)</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Site Earth Tester</div>
                <div className="text-base font-extrabold font-mono-num">
                  {earthing.measuredResistanceOhm !== null
                    ? `${earthing.measuredResistanceOhm} Ω`
                    : 'Not Measured'}
                </div>
                <div className="text-[10px] text-slate-500">Target ≤ {earthing.targetOhm} Ω</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Dedicated Earthing Subsystem</th>
                    <th className="px-3 py-2">Specification</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {earthing.subsystems.map((sub, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-bold">{sub.subsystem}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{sub.specification}</td>
                      <td className="px-3 py-2"><StatusBadge status={sub.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 space-y-1 text-amber-900 dark:text-amber-200">
              <p><strong>Pit Guarantee Warning:</strong> {earthing.pitGuaranteeDisclaimer}</p>
              <p><strong>Step &amp; Touch Voltage:</strong> {earthing.stepAndTouchNote}</p>
            </div>

            {block && <FormulaBox block={block} />}
          </div>
        );
      }

      case 'standards':
        return (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Compliance Topic</th>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2">Classification</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {standardsMatrix.items.map((item, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2.5 font-bold">
                        <div>{item.topic}</div>
                        <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.details}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-[11px]">{item.standardRef}</td>
                      <td className="px-3 py-2.5">
                        <ClassificationTag classification={item.classification} />
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={item.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-5">
      {/* Report Header & Export / Save Toolbar */}
      <div className="rounded-2xl bg-[#0B1F3A] text-white p-5 shadow-md space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight">
                {input.projectName || 'Substation Engineering Design'}
              </h2>
              <StatusBadge status={report.overallStatus} />
            </div>
            <p className="text-xs text-slate-300">
              {input.buildingType} · {input.revisionNumber} · Prepared by {input.preparedBy || 'Engineer'} · Utility: {input.utilityName} · {input.htVoltageKV}kV / {input.ltVoltageV}V 3-Phase {input.frequencyHz}Hz
            </p>
            <p className="text-xs text-amber-200/95">{report.overallStatusReason}</p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSaveBar((s) => !s)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save Project</span>
            </button>
            <button
              type="button"
              onClick={() => exportSubstationToPdf(report)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-amber-300" />
              <span>PDF Report</span>
            </button>
            <button
              type="button"
              onClick={() => exportSubstationToExcel(report)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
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

        {showSaveBar && (
          <form
            onSubmit={handleSave}
            className="no-print flex flex-col sm:flex-row gap-2 pt-3 border-t border-white/15"
          >
            <input
              type="text"
              value={saveLabel}
              onChange={(e) => setSaveLabel(e.target.value)}
              placeholder={`Save as "${input.projectName} (${transformer.selectedKVA} kVA)"`}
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

      {/* 50 kW SUBSTATION THRESHOLD NOTICE OR UTILITY APPROVAL CHECKLIST */}
      {report.ltSupplyNotice ? (
        <div
          data-testid="lt-supply-threshold-notice"
          className="rounded-2xl bg-sky-50 dark:bg-sky-950/35 border-2 border-sky-400 dark:border-sky-700 p-4 sm:p-5 space-y-2 text-xs text-sky-950 dark:text-sky-100"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-sky-900 dark:text-sky-200">
            <Info className="w-4 h-4 shrink-0" />
            <span>LT Supply Threshold Notice (MD = {transformer.maxDemandKW} kW ≤ 50 kW)</span>
          </div>
          <p className="leading-relaxed font-semibold">{report.ltSupplyNotice}</p>
        </div>
      ) : report.utilityApprovalChecklist.length > 0 ? (
        <div
          data-testid="utility-approval-checklist"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
              Substation Required (MD = {transformer.maxDemandKW} kW &gt; 50 kW) — {input.utilityName} Utility Approval Checklist
            </h3>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200">
              Typical practice — verify from BNBC 2020 / {input.utilityName} circular
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {report.utilityApprovalChecklist.map((chk, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
              >
                <div className="font-bold text-[#0B1F3A] dark:text-amber-300">{idx + 1}. {chk.item}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{chk.details}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* CLEAN 8-CARD TOP RESULT SUMMARY (Section 13) */}
      <div
        data-testid="substation-top-summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
      >
        {/* 1. Selected Transformer */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            1. Selected Transformer
          </div>
          <div className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {transformer.selectedKVA} kVA
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            {transformer.actualLoadingPct}% Loaded · Spare {transformer.spareCapacityKVA} kVA
          </div>
        </div>

        {/* 2. HT Current */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            2. HT Current ({transformer.primaryVoltageKV} kV)
          </div>
          <div className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {transformer.htFullLoadCurrentA} A{' '}
            <span className="text-xs font-semibold text-slate-500">FLC</span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            Actual Operating: {transformer.htActualLoadCurrentA} A
          </div>
        </div>

        {/* 3. LT Current */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            3. LT Current ({transformer.secondaryVoltageV} V)
          </div>
          <div className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {transformer.ltFullLoadCurrentA} A{' '}
            <span className="text-xs font-semibold text-slate-500">FLC</span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            Actual Operating: {transformer.ltActualLoadCurrentA} A
          </div>
        </div>

        {/* 4. Selected VCB / ACB */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            4. Selected VCB / ACB
          </div>
          <div className="text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            630A VCB · {acb.frameRatingA}A ACB
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            Ir = {acb.longTimeSettingIrA} A · Icu {acb.breakingCapacityKA} kA{' '}
            <span className="whitespace-nowrap">(Isc {shortCircuit.terminalIscKA} kA)</span>
          </div>
        </div>

        {/* 5. APFC Rating */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            5. APFC / PFI Rating
          </div>
          <div className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {apfc.selectedBankKVAR} kVAr
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            {apfc.capacitorCurrentA} A · {apfc.capacitorVoltageRatingV} V · {apfc.detunedPct}% Detuned
          </div>
        </div>

        {/* 6. Generator Rating (Standby & Prime both shown!) */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            6. Generator (Standby / Prime)
          </div>
          {generator.notConfigured ? (
            <>
              <div className="text-base font-extrabold text-slate-500 dark:text-slate-400 mt-1">
                Not Configured
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Enter Essential Load (kW) to size
              </div>
            </>
          ) : (
            <>
              <div className="text-base font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
                {generator.standbyKVA} kVA ({generator.standbyLoadingDeratedPct}%)
              </div>
              <div
                className={`text-xs font-mono-num font-bold mt-1 ${
                  generator.suitableForContinuousPrime
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                Prime {generator.primeKVA} kVA: {generator.primeLoadingDeratedPct}%
              </div>
            </>
          )}
        </div>

        {/* 7. Main Cable Size */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            7. Main LT Cable Size
          </div>
          <div className="text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
            {cable.parallelRuns} × {cable.sizeMm2PerRun} sq.mm
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num mt-1">
            Iz = {cable.totalDeratedAmpacityA} A · ΔV = {cable.voltageDropAtFlcPct}%
          </div>
        </div>

        {/* 8. Overall Verification Status */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col justify-between">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            8. Overall Verification Status
          </div>
          <div className="mt-1.5">
            <StatusBadge status={report.overallStatus} />
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
            {warnings.length} warning(s) · {missingDataList.length} pending item(s)
          </div>
        </div>
      </div>

      {/* Compact Warnings & Pending Site Verification Bar */}
      {(warnings.length > 0 || missingDataList.length > 0) && (
        <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Engineering Audit Notices: {warnings.length} Warning(s) &amp;{' '}
                {missingDataList.length} Verification Data Item(s) Pending
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAlerts((v) => !v)}
              className="no-print text-xs font-bold text-amber-900 dark:text-amber-200 underline cursor-pointer"
            >
              {showAlerts ? 'Hide List' : 'View All Warnings & Missing Data'}
            </button>
          </div>
          {showAlerts && (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {warnings.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-rose-800 dark:text-rose-300">
                    Engineering Warnings ({warnings.length})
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
                    Data / Site Verification Required ({missingDataList.length})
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

      {/* COLLAPSIBLE ENGINEERING SECTION CARDS (Section 13) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0B1F3A] dark:text-amber-400" />
            <h3 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
              Audited Engineering Sections ({sectionHeaders.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={toggleAllSections}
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
                <span>Expand All Calculations</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-3">
          {sectionHeaders.map((sec) => {
            const isOpen = Boolean(expandedIds[sec.id]);
            return (
              <div
                key={sec.id}
                data-testid={`section-card-${sec.id}`}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-[11px] font-extrabold font-mono-num shrink-0">
                        {sec.num}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {sec.title}
                      </h4>
                      <StatusBadge status={sec.status} />
                      <ClassificationTag classification={sec.classification} />
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                      <span className="font-bold font-mono-num text-[#0B1F3A] dark:text-amber-300">
                        {sec.mainResult}
                      </span>
                      <span className="font-mono-num text-slate-600 dark:text-slate-300">
                        {sec.importantRating}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {sec.oneLineReason}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid={`toggle-detail-${sec.id}`}
                    onClick={() => toggleSection(sec.id)}
                    aria-expanded={isOpen}
                    className="no-print min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-[#0B1F3A] dark:text-amber-300 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{isOpen ? 'Hide Detailed Calculation' : 'View Detailed Calculation'}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-200 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-slate-950/30">
                    {renderSectionDetail(sec)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Equipment Manufacturer Schedule & Engineering Disclaimer */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs">
        <h4 className="font-extrabold text-[#0B1F3A] dark:text-white">
          Equipment Manufacturer &amp; Model Schedule (Editable)
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {[
            ['Transformer', input.manufacturers.transformerMakeModel],
            ['HT Switchgear / RMU', input.manufacturers.htSwitchgearMakeModel],
            ['LT Main ACB', input.manufacturers.ltAcbMakeModel],
            ['LT Main Cable', input.manufacturers.cableMakeModel],
            ['Diesel Generator', input.manufacturers.generatorMakeModel],
            ['APFC / PFI Bank', input.manufacturers.apfcMakeModel],
          ].map(([label, val]) => (
            <div
              key={label}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
            >
              <div className="text-[10px] font-bold uppercase text-slate-500">{label}</div>
              <div className="text-slate-800 dark:text-slate-200 mt-0.5">{val}</div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2.5 leading-relaxed">
          <strong>Engineering Disclaimer:</strong> Calculations are preliminary engineering estimates based on IEC 60909-0, IEC 60364-5-52, IEC 60364-5-54, IEEE 80, and BNBC 2020 reference principles. Final procurement, switchgear approval ({input.utilityName}), and construction require verified utility fault letters, manufacturer type-test certificates, site soil resistivity / earth-tester logs, harmonic measurements, and sign-off by a licensed electrical design engineer.
        </p>
      </div>
    </div>
  );
}
