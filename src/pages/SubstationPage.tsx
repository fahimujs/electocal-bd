import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Download,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { STANDARD_TRANSFORMER_KVA } from '../data/bnbcData';
import {
  BuildingType,
  ConductorType,
  LoadCalculationResult,
  PageId,
  SavedCalculation,
} from '../types/electrical';
import {
  BangladeshUtility,
  BusbarArrangement,
  BusbarVentilation,
  CableCoreType,
  CableInstallMethod,
  CableInsulation,
  DEFAULT_SUBSTATION_INPUT,
  EquipmentManufacturerMeta,
  GenMotorStarter,
  GenRatingMode,
  ProjectDesignMargin,
  RmuTransformerFeederType,
  RmuWays,
  SubstationDesignInput,
  designSubstation,
} from '../utils/substationEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { DecimalInput } from '../components/DecimalInput';
import { SubstationReportView } from '../components/SubstationReportView';

interface SubstationPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
  lastLoadResult: LoadCalculationResult | null;
}

type ConfigTab =
  | 'transformer'
  | 'ht_acb'
  | 'apfc_gen'
  | 'cable_earth'
  | 'manufacturers';

const UTILITIES: BangladeshUtility[] = [
  'DESCO',
  'DPDC',
  'NESCO',
  'BREB',
  'WZPDCL',
  'BPDB',
];

const BUILDING_TYPES: BuildingType[] = [
  'Commercial',
  'Residential',
  'Office',
  'Industrial',
  'Hospital',
  'Educational',
];

function createCleanSubstationInput(): SubstationDesignInput {
  return {
    ...DEFAULT_SUBSTATION_INPUT,
    projectName: '',
    preparedBy: '',
    revisionNumber: 'Rev 1',
    isDemoData: false,
    connectedLoadKW: 0,
    maxDemandKW: 0,
    initialPF: 0,
    targetPF: 0,
    ltVoltageV: 415,
    transformerPfBasis: 'before_pfi',
    genStandbyKVA: 0,
    genPrimeKVA: 0,
    genEssentialLoadKW: 0,
    manufacturers: { ...DEFAULT_SUBSTATION_INPUT.manufacturers },
  };
}

export function SubstationPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
  lastLoadResult,
}: SubstationPageProps) {
  const [form, setForm] = useState<SubstationDesignInput>(() => createCleanSubstationInput());
  const [activeTab, setActiveTab] = useState<ConfigTab>('transformer');
  const [importedBanner, setImportedBanner] = useState<string | null>(null);
  const [historyToast, setHistoryToast] = useState(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const hasRequiredInputs =
    form.maxDemandKW > 0 && form.initialPF > 0 && form.targetPF > 0;

  // Unified reactive calculation engine: changing ANY input updates ALL dependent outputs live
  const report = useMemo(() => designSubstation(form), [form]);

  const updateField = <K extends keyof SubstationDesignInput>(
    key: K,
    value: SubstationDesignInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateManufacturer = <K extends keyof EquipmentManufacturerMeta>(
    key: K,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      manufacturers: { ...prev.manufacturers, [key]: value },
    }));
  };

  const getImportedPF = (load: LoadCalculationResult): number => {
    const legacy = load as LoadCalculationResult & { powerFactor?: number };
    return load.overallPowerFactor ?? legacy.powerFactor ?? 0.85;
  };

  const scrollToResult = () => {
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleLogToHistory = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `${form.projectName || 'Substation Project'} (${report.transformer.selectedKVA} kVA)`,
      calculatorId: 'substation',
      calculatorTitle: `Substation Design (${form.htVoltageKV}kV/${form.ltVoltageV}V)`,
      createdAt: new Date().toISOString(),
      summary: `Tx ${report.transformer.selectedKVA} kVA (${report.transformer.actualLoadingPct}%) · ACB ${report.acb.frameRatingA}A (Ir ${report.acb.longTimeSettingIrA}A) · IEC 60909 ${report.shortCircuit.terminalIscKA} kA · APFC ${report.apfc.selectedBankKVAR} kVAr`,
      primaryAnswer: `${report.transformer.selectedKVA} kVA (${report.overallStatus})`,
      inputs: {
        projectName: form.projectName,
        maxDemandKW: form.maxDemandKW,
        initialPF: form.initialPF,
        targetPF: form.targetPF,
        htVoltageKV: form.htVoltageKV,
        ltVoltageV: form.ltVoltageV,
        transformerLoadingLimitPct: form.transformerLoadingLimitPct,
        projectDesignMargin: form.projectDesignMargin,
      },
      resultSnapshot: {
        formulaUsed: report.summaryFormula,
        steps: report.summarySteps,
        metrics: [
          {
            label: 'Transformer',
            value: `${report.transformer.selectedKVA} kVA (${report.transformer.actualLoadingPct}%)`,
          },
          {
            label: `HT / LT FLC`,
            value: `${report.transformer.htFullLoadCurrentA} A / ${report.transformer.ltFullLoadCurrentA} A`,
          },
          {
            label: 'IEC 60909 Fault / APFC',
            value: `${report.shortCircuit.terminalIscKA} kA · ${report.apfc.selectedBankKVAR} kVAr`,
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
    setHistoryToast(true);
    window.setTimeout(() => setHistoryToast(false), 2400);
    scrollToResult();
  };

  const handleImportLoad = () => {
    if (!lastLoadResult) return;
    const importedPF = getImportedPF(lastLoadResult);
    setForm((prev) => ({
      ...prev,
      isDemoData: false,
      projectName: `${lastLoadResult.projectName} — Substation`,
      buildingType: lastLoadResult.buildingType,
      connectedLoadKW: lastLoadResult.totalConnectedKW,
      demandFactor:
        lastLoadResult.totalConnectedKW > 0
          ? Number(
              (lastLoadResult.maxDemandKW / lastLoadResult.totalConnectedKW).toFixed(2)
            )
          : prev.demandFactor,
      maxDemandKW: lastLoadResult.maxDemandKW,
      initialPF: Math.min(0.98, Math.max(0.5, importedPF)),
      genEssentialLoadKW: lastLoadResult.maxDemandKW,
    }));
    setImportedBanner(
      `Imported "${lastLoadResult.projectName}": Connected ${lastLoadResult.totalConnectedKW} kW · Max Demand ${lastLoadResult.maxDemandKW} kW (PF ${importedPF})`
    );
    scrollToResult();
  };

  const handleReset = () => {
    setForm(createCleanSubstationInput());
    setImportedBanner(null);
  };

  const handleApplyConnectedDf = () => {
    const computed = Number((form.connectedLoadKW * form.demandFactor).toFixed(2));
    if (computed > 0) {
      updateField('maxDemandKW', computed);
    }
  };

  const inputCls =
    'w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
  const selectCls =
    'w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
  const labelCls =
    'block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1';

  return (
    <CalculatorShell
      pageId="substation"
      iconName="Factory"
      title={`Substation Design (${form.htVoltageKV}kV / ${form.ltVoltageV}V Bangladesh)`}
      description="Transformer sizing, HT switchgear, LT ACB, IEC 60909 short-circuit check, APFC, Cu/Al busbars, generator, LT cables, and earthing."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={
        hasRequiredInputs
          ? report.validationIssues.find((v) => v.severity === 'error')?.message ?? null
          : null
      }
      headerAction={
        lastLoadResult ? (
          <button
            type="button"
            onClick={handleImportLoad}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>Import Last Load Result</span>
          </button>
        ) : undefined
      }
    >
      {importedBanner && (
        <div className="no-print rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700 px-4 py-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          {importedBanner}
        </div>
      )}

      {/* Unified Editable Input Panel */}
      <form
        onSubmit={handleLogToHistory}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
      >
        {/* Top Row: Core Project & Unified Voltage */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="sub-title" className={labelCls}>
              Project Name
            </label>
            <input
              id="sub-title"
              type="text"
              value={form.projectName}
              onChange={(e) => updateField('projectName', e.target.value)}
              placeholder="e.g. Banani 12-Story Commercial Tower Substation"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label htmlFor="sub-kw" className={labelCls}>
              Maximum Demand Load (kW)
            </label>
            <input
              id="sub-kw"
              type="number"
              step="any"
              value={form.maxDemandKW || ''}
              onChange={(e) =>
                updateField('maxDemandKW', parseFloat(e.target.value) || 0)
              }
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className={labelCls}>Unified LT Voltage (Strictly Consistent)</label>
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {([415, 400] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  data-testid={`lt-voltage-${v}`}
                  onClick={() => updateField('ltVoltageV', v)}
                  className={`min-h-[38px] rounded-lg text-xs font-bold font-mono-num cursor-pointer transition-colors ${
                    form.ltVoltageV === v
                      ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {v} V (3Φ)
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="sub-pf1" className={labelCls}>
              Initial Power Factor (PF₁)
            </label>
            <DecimalInput
              id="sub-pf1"
              value={form.initialPF}
              min={0.3}
              max={1}
              fallback={0}
              emptyWhenZero
              placeholder="e.g. 0.85"
              onChange={(val) => updateField('initialPF', val)}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="sub-pf2" className={labelCls}>
              Target PF for APFC (PF₂)
            </label>
            <DecimalInput
              id="sub-pf2"
              value={form.targetPF}
              min={0.5}
              max={1}
              fallback={0}
              emptyWhenZero
              placeholder="e.g. 0.95"
              onChange={(val) => updateField('targetPF', val)}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="sub-load-limit" className={labelCls}>
              Tx Loading Limit (%) — Configurable
            </label>
            <input
              id="sub-load-limit"
              type="number"
              step="1"
              min="50"
              max="100"
              value={form.transformerLoadingLimitPct}
              onChange={(e) =>
                updateField(
                  'transformerLoadingLimitPct',
                  parseFloat(e.target.value) || 80
                )
              }
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="sub-utility" className={labelCls}>
              Bangladesh Utility Authority
            </label>
            <select
              id="sub-utility"
              value={form.utilityName}
              onChange={(e) =>
                updateField('utilityName', e.target.value as BangladeshUtility)
              }
              className={selectCls}
            >
              {UTILITIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 5 Configurable Engineering Parameter Tabs */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 p-3.5 sm:p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] dark:text-amber-300">
              <SlidersHorizontal className="w-4 h-4" />
              <span>Detailed Engineering Parameters (Live Auto-Update)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['transformer', 'Project & Tx'],
                  ['ht_acb', 'HT, RMU & ACB'],
                  ['apfc_gen', 'APFC, Busbar & Gen'],
                  ['cable_earth', 'Cable, Earth & Fault'],
                  ['manufacturers', 'Manufacturers'],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    activeTab === tabId
                      ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'transformer' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>Building Type</label>
                <select
                  value={form.buildingType}
                  onChange={(e) =>
                    updateField('buildingType', e.target.value as BuildingType)
                  }
                  className={selectCls}
                >
                  {BUILDING_TYPES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Revision Number</label>
                <input
                  type="text"
                  value={form.revisionNumber}
                  onChange={(e) => updateField('revisionNumber', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Prepared By (Engineer / Student)</label>
                <input
                  type="text"
                  value={form.preparedBy}
                  onChange={(e) => updateField('preparedBy', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Connected Load (kW) &amp; DF</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="any"
                    value={form.connectedLoadKW || ''}
                    onChange={(e) =>
                      updateField('connectedLoadKW', parseFloat(e.target.value) || 0)
                    }
                    placeholder="kW"
                    className={inputCls}
                  />
                  <DecimalInput
                    value={form.demandFactor}
                    min={0.1}
                    max={1}
                    fallback={0.8}
                    onChange={(val) => updateField('demandFactor', val)}
                    className="w-20 h-11 px-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={handleApplyConnectedDf}
                    title="Set Max Demand = Connected × DF"
                    className="px-2.5 h-11 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Set
                  </button>
                </div>
              </div>
              <div>
                <label className={labelCls}>Transformer PF Sizing Basis</label>
                <select
                  value={form.transformerPfBasis ?? 'before_pfi'}
                  onChange={(e) =>
                    updateField(
                      'transformerPfBasis',
                      e.target.value as 'before_pfi' | 'after_pfi'
                    )
                  }
                  className={selectCls}
                >
                  <option value="before_pfi">Before PFI (PF₁ — Conservative)</option>
                  <option value="after_pfi">After PFI (PF₂ — With APFC Active)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Optional Project Design Margin</label>
                <select
                  value={form.projectDesignMargin}
                  onChange={(e) =>
                    updateField(
                      'projectDesignMargin',
                      Number(e.target.value) as ProjectDesignMargin
                    )
                  }
                  className={selectCls}
                >
                  <option value={1}>1.00× (Use Loading Limit Only)</option>
                  <option value={1.2}>1.20× (+20% Optional Growth Margin)</option>
                  <option value={1.25}>1.25× (+25% Optional Growth Margin)</option>
                  <option value={1.3}>1.30× (+30% Optional Growth Margin)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Transformer Rating Selection</label>
                <select
                  value={form.manualTransformerKVA ?? 'auto'}
                  onChange={(e) =>
                    updateField(
                      'manualTransformerKVA',
                      e.target.value === 'auto' ? null : Number(e.target.value)
                    )
                  }
                  className={selectCls}
                >
                  <option value="auto">Auto Select Standard kVA</option>
                  {STANDARD_TRANSFORMER_KVA.map((kva) => (
                    <option key={kva} value={kva}>
                      Manual: {kva} kVA
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>HT Voltage (kV) &amp; %Z Impedance</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <DecimalInput
                    value={form.htVoltageKV}
                    min={1}
                    max={132}
                    fallback={11}
                    onChange={(val) => updateField('htVoltageKV', val)}
                    className={inputCls}
                  />
                  <DecimalInput
                    value={form.transformerImpedancePct}
                    min={1.5}
                    max={15}
                    fallback={6}
                    onChange={(val) => updateField('transformerImpedancePct', val)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Cooling &amp; Vector Group</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.transformerCooling}
                    onChange={(e) =>
                      updateField(
                        'transformerCooling',
                        e.target.value as 'ONAN' | 'AN (Dry-Type)'
                      )
                    }
                    className={selectCls}
                  >
                    <option value="ONAN">ONAN Oil</option>
                    <option value="AN (Dry-Type)">Dry-Type</option>
                  </select>
                  <select
                    value={form.vectorGroup}
                    onChange={(e) =>
                      updateField(
                        'vectorGroup',
                        e.target.value as 'Dyn11' | 'Dyn5' | 'Yyn0'
                      )
                    }
                    className={selectCls}
                  >
                    <option value="Dyn11">Dyn11</option>
                    <option value="Dyn5">Dyn5</option>
                    <option value="Yyn0">Yyn0</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ht_acb' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>HT VCB Breaking Capacity (kA)</label>
                <select
                  value={form.htVcbBreakingKA}
                  onChange={(e) =>
                    updateField('htVcbBreakingKA', Number(e.target.value))
                  }
                  className={selectCls}
                >
                  <option value={20}>20 kA (12 kV)</option>
                  <option value={25}>25 kA (12 kV — Standard)</option>
                  <option value={31.5}>31.5 kA (12 kV — High Fault)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>RMU Configuration</label>
                <div className="grid grid-cols-3 gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-300 dark:border-slate-700">
                  {([2, 3, 4] as RmuWays[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => updateField('rmuWays', w)}
                      className={`min-h-[34px] rounded-lg text-xs font-bold cursor-pointer ${
                        form.rmuWays === w
                          ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {w}-Way
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelCls}>RMU Transformer Tee-Off</label>
                <select
                  value={form.rmuTransformerFeederType}
                  onChange={(e) =>
                    updateField(
                      'rmuTransformerFeederType',
                      e.target.value as RmuTransformerFeederType
                    )
                  }
                  className={selectCls}
                >
                  <option value="VCB">VCB + Relay (Recommended ≥500kVA)</option>
                  <option value="LBS_FUSE">LBS + HRC Fuse (Smaller Tx)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>LT Main ACB Breaking Icu (kA)</label>
                <select
                  value={form.acbBreakingKA}
                  onChange={(e) =>
                    updateField('acbBreakingKA', Number(e.target.value))
                  }
                  className={selectCls}
                >
                  <option value={0}>Auto Propose (50 / 65 kA)</option>
                  <option value={36}>36 kA</option>
                  <option value={50}>50 kA (Standard)</option>
                  <option value={65}>65 kA (High Fault)</option>
                  <option value={85}>85 kA</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>
                  Manual ACB Trip Ir Override (A, blank = Auto)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.acbManualTripIrA ?? ''}
                  placeholder={`Auto (${report.acb.longTimeSettingIrA} A)`}
                  onChange={(e) =>
                    updateField(
                      'acbManualTripIrA',
                      e.target.value ? parseFloat(e.target.value) : null
                    )
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Largest Downstream Feeder MCCB (A)</label>
                <input
                  type="number"
                  value={form.largestDownstreamMccbA}
                  onChange={(e) =>
                    updateField(
                      'largestDownstreamMccbA',
                      parseFloat(e.target.value) || 250
                    )
                  }
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {activeTab === 'apfc_gen' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>APFC Detuned Reactor (%)</label>
                <select
                  value={form.apfcDetunedPct}
                  onChange={(e) =>
                    updateField(
                      'apfcDetunedPct',
                      Number(e.target.value) as 0 | 7 | 14
                    )
                  }
                  className={selectCls}
                >
                  <option value={7}>7% Detuned (5th Harmonic)</option>
                  <option value={14}>14% Detuned (3rd Harmonic Heavy)</option>
                  <option value={0}>0% Non-Detuned (Linear Only)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Site Measured THD-V % (Blank = Pending)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.siteThdVoltagePct ?? ''}
                  placeholder="Pending Study"
                  onChange={(e) =>
                    updateField(
                      'siteThdVoltagePct',
                      e.target.value ? parseFloat(e.target.value) : null
                    )
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Busbar Material &amp; Orientation</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.busbarMaterial}
                    onChange={(e) =>
                      updateField('busbarMaterial', e.target.value as ConductorType)
                    }
                    className={selectCls}
                  >
                    <option value="Cu">Copper (Cu)</option>
                    <option value="Al">Aluminium (Al)</option>
                  </select>
                  <select
                    value={form.busbarArrangement}
                    onChange={(e) =>
                      updateField(
                        'busbarArrangement',
                        e.target.value as BusbarArrangement
                      )
                    }
                    className={selectCls}
                  >
                    <option value="vertical_edgewise">Vertical</option>
                    <option value="horizontal_flat">Horizontal</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Busbar Ventilation &amp; Temp Rise (°C)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.busbarVentilation}
                    onChange={(e) =>
                      updateField(
                        'busbarVentilation',
                        e.target.value as BusbarVentilation
                      )
                    }
                    className={selectCls}
                  >
                    <option value="naturally_ventilated">Ventilated</option>
                    <option value="sealed_ip54">Sealed IP54</option>
                  </select>
                  <input
                    type="number"
                    value={form.busbarTempRiseC}
                    onChange={(e) =>
                      updateField(
                        'busbarTempRiseC',
                        parseFloat(e.target.value) || 45
                      )
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Generator Standby / Prime (kVA · 0=Auto)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <DecimalInput
                    value={form.genStandbyKVA}
                    min={0}
                    fallback={0}
                    emptyWhenZero
                    placeholder="Auto"
                    onChange={(val) => updateField('genStandbyKVA', val)}
                    className={inputCls}
                  />
                  <DecimalInput
                    value={form.genPrimeKVA}
                    min={0}
                    fallback={0}
                    emptyWhenZero
                    placeholder="Auto"
                    onChange={(val) => updateField('genPrimeKVA', val)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Intended Gen Duty &amp; PF</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.genRatingMode}
                    onChange={(e) =>
                      updateField('genRatingMode', e.target.value as GenRatingMode)
                    }
                    className={selectCls}
                  >
                    <option value="standby">Emergency Standby</option>
                    <option value="prime">Continuous Prime</option>
                  </select>
                  <DecimalInput
                    value={form.genPF}
                    min={0.5}
                    max={1}
                    fallback={0.8}
                    onChange={(val) => updateField('genPF', val)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Essential Load (kW) &amp; Derating (%)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <DecimalInput
                    value={form.genEssentialLoadKW}
                    min={0}
                    fallback={0}
                    emptyWhenZero
                    placeholder="Enter kW"
                    onChange={(val) => updateField('genEssentialLoadKW', val)}
                    className={inputCls}
                  />
                  <DecimalInput
                    value={form.genDeratingPct}
                    min={0}
                    max={40}
                    fallback={5}
                    onChange={(val) => updateField('genDeratingPct', val)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Largest Motor (kW) &amp; Starter</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={form.genLargestMotorKW}
                    onChange={(e) =>
                      updateField(
                        'genLargestMotorKW',
                        parseFloat(e.target.value) || 0
                      )
                    }
                    className={inputCls}
                  />
                  <select
                    value={form.genMotorStarter}
                    onChange={(e) =>
                      updateField(
                        'genMotorStarter',
                        e.target.value as GenMotorStarter
                      )
                    }
                    className={selectCls}
                  >
                    <option value="star_delta">Star-Delta</option>
                    <option value="soft_starter">Soft Starter</option>
                    <option value="vfd">VFD</option>
                    <option value="dol">DOL</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'cable_earth' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>Cable Material &amp; Insulation</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.cableMaterial}
                    onChange={(e) =>
                      updateField('cableMaterial', e.target.value as ConductorType)
                    }
                    className={selectCls}
                  >
                    <option value="Cu">Cu</option>
                    <option value="Al">Al</option>
                  </select>
                  <select
                    value={form.cableInsulation}
                    onChange={(e) =>
                      updateField(
                        'cableInsulation',
                        e.target.value as CableInsulation
                      )
                    }
                    className={selectCls}
                  >
                    <option value="XLPE">XLPE</option>
                    <option value="PVC">PVC</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Core &amp; Installation Method</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.cableCore}
                    onChange={(e) =>
                      updateField('cableCore', e.target.value as CableCoreType)
                    }
                    className={selectCls}
                  >
                    <option value="single_core">1-Core</option>
                    <option value="multi_core">Multi-Core</option>
                  </select>
                  <select
                    value={form.cableInstallMethod}
                    onChange={(e) =>
                      updateField(
                        'cableInstallMethod',
                        e.target.value as CableInstallMethod
                      )
                    }
                    className={selectCls}
                  >
                    <option value="tray_air">Tray / Air</option>
                    <option value="trefoil_trench">Trench</option>
                    <option value="conduit_duct">Duct</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>One-Way Length (m) &amp; Runs (0=Auto)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={form.cableLengthM}
                    onChange={(e) =>
                      updateField('cableLengthM', parseFloat(e.target.value) || 0)
                    }
                    className={inputCls}
                  />
                  <input
                    type="number"
                    min={0}
                    max={6}
                    value={form.cableParallelRuns}
                    onChange={(e) =>
                      updateField(
                        'cableParallelRuns',
                        parseInt(e.target.value, 10) || 0
                      )
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Ambient (°C) &amp; Grouping k_g</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={form.cableAmbientC}
                    onChange={(e) =>
                      updateField('cableAmbientC', parseFloat(e.target.value) || 40)
                    }
                    className={inputCls}
                  />
                  <DecimalInput
                    value={form.cableGroupingFactor}
                    min={0.35}
                    max={1}
                    fallback={0.85}
                    onChange={(val) => updateField('cableGroupingFactor', val)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Soil Resistivity ρ (Ω·m) &amp; Target (Ω)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <DecimalInput
                    value={form.soilResistivityOhmM}
                    min={1}
                    fallback={35}
                    onChange={(val) => updateField('soilResistivityOhmM', val)}
                    className={inputCls}
                  />
                  <DecimalInput
                    value={form.earthTargetOhm}
                    min={0.1}
                    fallback={1}
                    onChange={(val) => updateField('earthTargetOhm', val)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>
                  Measured Earth Ω (Blank = Earth Tester Pending)
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={form.earthMeasuredOhm ?? ''}
                  placeholder="Pending Earth Tester"
                  onChange={(e) =>
                    updateField(
                      'earthMeasuredOhm',
                      e.target.value ? parseFloat(e.target.value) : null
                    )
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Upstream 11kV Fault MVA (0=Missing)</label>
                <input
                  type="number"
                  value={form.upstreamFaultMVA}
                  onChange={(e) =>
                    updateField(
                      'upstreamFaultMVA',
                      parseFloat(e.target.value) || 0
                    )
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Motor Fault Load (kW) &amp; Clear Time (s)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={form.motorContributionTotalKW}
                    onChange={(e) =>
                      updateField(
                        'motorContributionTotalKW',
                        parseFloat(e.target.value) || 0
                      )
                    }
                    className={inputCls}
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={form.faultClearingTimeS}
                    onChange={(e) =>
                      updateField(
                        'faultClearingTimeS',
                        parseFloat(e.target.value) || 1
                      )
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.faultDataConfirmed}
                    onChange={(e) =>
                      updateField('faultDataConfirmed', e.target.checked)
                    }
                    className="w-4 h-4 rounded accent-[#0B1F3A]"
                  />
                  <span>
                    Utility 11 kV Fault MVA Confirmed in Official {form.utilityName} Letter
                  </span>
                </label>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Neutral Sizing:
                  </span>
                  <select
                    value={form.cableHarmonicNeutralPct}
                    onChange={(e) =>
                      updateField(
                        'cableHarmonicNeutralPct',
                        Number(e.target.value) as 100 | 130
                      )
                    }
                    className="h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    <option value={100}>100% Full Neutral</option>
                    <option value={130}>130% Oversized (High 3rd Harmonics)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'manufacturers' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {(
                [
                  ['transformerMakeModel', 'Transformer Manufacturer & Model'],
                  ['htSwitchgearMakeModel', 'HT Switchgear / RMU Make & Model'],
                  ['ltAcbMakeModel', 'LT Main ACB Make & Model'],
                  ['cableMakeModel', 'LT Main Feeder Cable Make & Type'],
                  ['generatorMakeModel', 'Diesel Generator Make & Model'],
                  ['apfcMakeModel', 'APFC Capacitor & Reactor Make'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className={labelCls}>{label}</label>
                  <input
                    type="text"
                    value={form.manufacturers[field]}
                    onChange={(e) => updateManufacturer(field, e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action Strip */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={!hasRequiredInputs}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f57] disabled:opacity-50 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <BookmarkCheck className="w-4 h-4" />
            <span>Log Calculation to History</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>

          {historyToast && (
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              Logged to History!
            </span>
          )}
        </div>
      </form>

      {/* Live Audited Engineering Report (8-Card Top Summary + 11 Collapsible Sections) */}
      <div ref={resultRef}>
        {hasRequiredInputs ? (
          <SubstationReportView report={report} onSaveProject={onSaveProject} />
        ) : (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              Enter Maximum Demand (kW), Initial PF (PF₁), and your Target PF (PF₂) above to generate the Substation Design Report
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All transformer, HT switchgear, LT ACB, IEC 60909 short-circuit, APFC, busbar, generator, cable, and earthing calculations update live based on your entered values.
            </p>
          </div>
        )}
      </div>
    </CalculatorShell>
  );
}
