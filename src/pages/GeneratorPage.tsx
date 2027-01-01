import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { LoadCalculationResult, PageId, SavedCalculation } from '../types/electrical';
import {
  calculateMultiLoadGenerator,
  DEFAULT_FUEL_CURVE,
  GeneratorFuelCurveConfig,
  GeneratorLoadItem,
  GeneratorLoadPriority,
  MotorStartingMethod,
  STARTER_DEFAULTS,
} from '../utils/generatorEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { DecimalInput } from '../components/DecimalInput';
import { MathFormula } from '../components/MathFormula';
import { STANDARD_GENERATOR_KVA } from '../data/bnbcData';

interface GeneratorPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
  lastLoadResult?: LoadCalculationResult | null;
}

const STARTER_OPTIONS: MotorStartingMethod[] = [
  'Non-Motor',
  'DOL',
  'Star-Delta',
  'Soft Starter',
  'VFD',
];

function createBlankGeneratorLoad(): GeneratorLoadItem {
  return {
    id: `gl_${Date.now()}`,
    name: 'Load 1',
    powerValue: 0,
    powerUnit: 'kW',
    pf: 0.85,
    qty: 1,
    startingMethod: 'Non-Motor',
    lockedRotorMultiplier: 1.0,
    startingPF: 0.85,
    priority: 'Essential',
    loadStep: 1,
    demandFactor: 1.0,
  };
}

export function GeneratorPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
  lastLoadResult,
}: GeneratorPageProps) {
  const [projectName, setProjectName] = useState('');
  const [loads, setLoads] = useState<GeneratorLoadItem[]>(() => [createBlankGeneratorLoad()]);
  const [includeNonEssential, setIncludeNonEssential] = useState(false);

  const [systemVoltageV, setSystemVoltageV] = useState('415');
  const [genRatedPF, setGenRatedPF] = useState('0.80');
  const [maxContinuousLoadingPct, setMaxContinuousLoadingPct] = useState('80');
  const [maxAllowedVoltageDipPct, setMaxAllowedVoltageDipPct] = useState('20');
  const [alternatorXdpp, setAlternatorXdpp] = useState('0.14');
  const [ambientDeratingFactor, setAmbientDeratingFactor] = useState('1.00');

  const [fuelCurve, setFuelCurve] = useState<GeneratorFuelCurveConfig>(DEFAULT_FUEL_CURVE);
  const [showFuelConfig, setShowFuelConfig] = useState(false);
  const [standardSizesText, setStandardSizesText] = useState(() =>
    STANDARD_GENERATOR_KVA.join(', ')
  );

  const parsedStandardSizes = useMemo(() => {
    const nums = standardSizesText
      .split(/[,\s]+/)
      .map((s) => parseFloat(s))
      .filter((n) => Number.isFinite(n) && n > 0);
    return nums.length > 0 ? nums : [...STANDARD_GENERATOR_KVA];
  }, [standardSizesText]);

  // Expandable detail sections
  const [openDetails, setOpenDetails] = useState<Record<string, boolean>>({
    steps: false,
    fuel: false,
    formulas: false,
  });

  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live dynamic calculation (never hardcoded, never solely Peak kW * 1.25)
  const result = useMemo(() => {
    const activeCount = loads.filter((l) => l.qty > 0 && l.powerValue > 0).length;
    if (activeCount === 0) return null;
    return calculateMultiLoadGenerator({
      projectName,
      loads,
      includeNonEssential,
      systemVoltageV: parseFloat(systemVoltageV) || 415,
      genRatedPF: parseFloat(genRatedPF) || 0.8,
      maxContinuousLoadingPct: parseFloat(maxContinuousLoadingPct) || 80,
      maxAllowedVoltageDipPct: parseFloat(maxAllowedVoltageDipPct) || 20,
      alternatorXdpp: parseFloat(alternatorXdpp) || 0.14,
      ambientDeratingFactor: parseFloat(ambientDeratingFactor) || 1.0,
      fuelCurve,
      standardSizesKva: parsedStandardSizes,
    });
  }, [
    projectName,
    loads,
    includeNonEssential,
    systemVoltageV,
    genRatedPF,
    maxContinuousLoadingPct,
    maxAllowedVoltageDipPct,
    alternatorXdpp,
    ambientDeratingFactor,
    fuelCurve,
    parsedStandardSizes,
  ]);

  const handleAddLoad = () => {
    setLoads((prev) => [
      ...prev,
      {
        id: `gl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: `New Load / Motor ${prev.length + 1}`,
        powerValue: 5.5,
        powerUnit: 'kW',
        pf: 0.85,
        qty: 1,
        startingMethod: 'DOL',
        lockedRotorMultiplier: STARTER_DEFAULTS.DOL.lrcMultiplier,
        startingPF: STARTER_DEFAULTS.DOL.startingPF,
        priority: 'Essential',
        loadStep: prev.length + 1,
        demandFactor: 1.0,
      },
    ]);
  };

  const handleUpdateLoad = (id: string, patch: Partial<GeneratorLoadItem>) => {
    setLoads((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        if (patch.startingMethod && patch.startingMethod !== item.startingMethod) {
          const def = STARTER_DEFAULTS[patch.startingMethod];
          next.lockedRotorMultiplier = def.lrcMultiplier;
          next.startingPF = patch.startingMethod === 'Non-Motor' ? next.pf : def.startingPF;
        }
        return next;
      })
    );
  };

  const handleDuplicateLoad = (id: string) => {
    const src = loads.find((l) => l.id === id);
    if (!src) return;
    setLoads((prev) => [
      ...prev,
      {
        ...src,
        id: `gl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: `${src.name} (Copy)`,
      },
    ]);
  };

  const handleDeleteLoad = (id: string) => {
    if (loads.length <= 1) return;
    setLoads((prev) => prev.filter((l) => l.id !== id));
  };

  const handleImportFromLoadCalc = () => {
    if (!lastLoadResult) return;
    const imported: GeneratorLoadItem[] = [];
    let step = 1;

    for (const cat of lastLoadResult.categoryBreakdown) {
      if (cat.demandKW <= 0) continue;
      const isEssential =
        cat.category === 'Emergency / Fire' ||
        cat.category === 'Lift' ||
        cat.category === 'Motor / Pump' ||
        cat.category === 'Lighting' ||
        cat.category === 'Fans';

      const starter: MotorStartingMethod =
        cat.category === 'Lift'
          ? 'VFD'
          : cat.category === 'Emergency / Fire'
          ? 'Star-Delta'
          : cat.category === 'Motor / Pump'
          ? 'DOL'
          : 'Non-Motor';

      imported.push({
        id: `imp_${Date.now()}_${step}`,
        name: `${cat.category} (${lastLoadResult.projectName})`,
        powerValue: Math.round(cat.demandKW * 100) / 100,
        powerUnit: 'kW',
        pf: cat.effectivePF || 0.85,
        qty: 1,
        startingMethod: starter,
        lockedRotorMultiplier: STARTER_DEFAULTS[starter].lrcMultiplier,
        startingPF: starter === 'Non-Motor' ? cat.effectivePF || 0.85 : STARTER_DEFAULTS[starter].startingPF,
        priority: isEssential ? 'Essential' : 'Non-Essential',
        loadStep: step++,
        demandFactor: 1.0,
      });
    }

    if (imported.length === 0) {
      imported.push({
        id: `imp_${Date.now()}`,
        name: `${lastLoadResult.projectName} Demand Load`,
        powerValue: lastLoadResult.maxDemandKW,
        powerUnit: 'kW',
        pf: lastLoadResult.overallPowerFactor || 0.85,
        qty: 1,
        startingMethod: 'Non-Motor',
        lockedRotorMultiplier: 1.0,
        startingPF: lastLoadResult.overallPowerFactor || 0.85,
        priority: 'Essential',
        loadStep: 1,
        demandFactor: 1.0,
      });
    }

    setProjectName(`${lastLoadResult.projectName} — Standby DG`);
    setLoads(imported);
    setErrorMsg(null);
  };

  const handleSave = () => {
    if (!result) return;
    const entry: SavedCalculation = {
      id: `proj_${Date.now()}`,
      name: `${projectName} (${result.standardGeneratorKVA} kVA)`,
      calculatorId: 'generator',
      calculatorTitle: 'Generator Sizing (Multi-Load & Motor)',
      createdAt: new Date().toISOString(),
      summary: `Running: ${result.totalRunningKW} kW (${result.totalRunningKVA} kVA) · Peak Start: ${result.peakStartingRequirementKVA} kVA · Dip: ${result.worstStepVoltageDipPercent}% · ATS: ${result.recommendedAtsAmps}A`,
      primaryAnswer: `${result.standardGeneratorKVA} kVA (${result.generatorRatedKW} kW) + ${result.recommendedAtsAmps}A ATS`,
      inputs: { loadsCount: loads.length, includeNonEssential, systemVoltageV, genRatedPF },
      resultSnapshot: {
        formulaUsed: result.formulaUsed,
        steps: result.steps,
        metrics: [
          { label: 'Recommended Generator', value: `${result.standardGeneratorKVA} kVA (${result.generatorRatedKW} kW)` },
          { label: 'Continuous Loading', value: `${result.continuousLoadingPercent}%` },
          { label: 'Worst Step Voltage Dip', value: `${result.worstStepVoltageDipPercent}% (Limit ${result.voltageDipLimitPercent}%)` },
          { label: 'Interlocked ATS', value: result.recommendedAtsSpec },
        ],
        recommendationEn: result.recommendationEn,
        recommendationBn: result.recommendationBn,
      },
    };
    onSaveProject(entry);
    onRecordHistory({ ...entry, id: `hist_${Date.now()}` });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <CalculatorShell
      pageId="generator"
      iconName="Fuel"
      title="Diesel Generator Sizing & Motor Starting Analysis"
      description="Standby and prime generator sizing with motor starting kVA, voltage dip, load-step sequencing, ATS rating, and fuel estimation."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
      headerAction={
        lastLoadResult ? (
          <button
            type="button"
            onClick={handleImportFromLoadCalc}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Import from Load Calc ({lastLoadResult.maxDemandKW} kW)</span>
          </button>
        ) : undefined
      }
    >
      {/* Generator Design Parameters & Load Schedule */}
      <section className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="sm:col-span-2">
            <label htmlFor="dg-proj" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Project / Generator Name
            </label>
            <input
              id="dg-proj"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="dg-basis" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Backup Coverage Scope
            </label>
            <select
              id="dg-basis"
              value={includeNonEssential ? 'all' : 'essential'}
              onChange={(e) => setIncludeNonEssential(e.target.value === 'all')}
              className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="essential">Essential Loads Only (Standard Standby)</option>
              <option value="all">Full Backup (Essential + Non-Essential)</option>
            </select>
          </div>

          <div>
            <label htmlFor="dg-volt" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              3-Phase Voltage (V) / Gen PF
            </label>
            <div className="flex gap-1.5">
              <select
                id="dg-volt"
                value={systemVoltageV}
                onChange={(e) => setSystemVoltageV(e.target.value)}
                className="flex-1 h-10 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
              >
                <option value="415">415 V</option>
                <option value="400">400 V</option>
              </select>
              <input
                type="number"
                step="0.01"
                min="0.7"
                max="1.0"
                value={genRatedPF}
                onChange={(e) => setGenRatedPF(e.target.value)}
                aria-label="Generator rated PF"
                className="w-20 h-10 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-center"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dg-maxload" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Max Continuous Loading (%)
            </label>
            <input
              id="dg-maxload"
              type="number"
              min="50"
              max="100"
              value={maxContinuousLoadingPct}
              onChange={(e) => setMaxContinuousLoadingPct(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="dg-dip" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Max Allowed Voltage Dip (%)
            </label>
            <select
              id="dg-dip"
              value={maxAllowedVoltageDipPct}
              onChange={(e) => setMaxAllowedVoltageDipPct(e.target.value)}
              className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num"
            >
              <option value="15">15% (Hospital / IT Sensitive)</option>
              <option value="20">20% (Standard Commercial / Apt)</option>
              <option value="25">25% (Industrial Motors)</option>
            </select>
          </div>

          <div>
            <label htmlFor="dg-xdpp" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Alternator Xd'' (p.u.)
            </label>
            <input
              id="dg-xdpp"
              type="number"
              step="0.01"
              min="0.08"
              max="0.30"
              value={alternatorXdpp}
              onChange={(e) => setAlternatorXdpp(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="dg-amb" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Site Ambient Derating (k_amb)
            </label>
            <input
              id="dg-amb"
              type="number"
              step="0.01"
              min="0.75"
              max="1.0"
              value={ambientDeratingFactor}
              onChange={(e) => setAmbientDeratingFactor(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>
        </div>

        {/* Multi-Load & Motor Schedule Table */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                Essential & Non-Essential Loads / Motor Starting Schedule ({loads.length} Loads)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assign load step numbers (Step 1, 2, 3...) to stagger heavy motors and reduce alternator transient voltage dip.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddLoad}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Load / Motor</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                  <th className="py-2 px-2.5">Load / Motor Name</th>
                  <th className="py-2 px-1.5">Power</th>
                  <th className="py-2 px-1.5">PF</th>
                  <th className="py-2 px-1.5">Qty</th>
                  <th className="py-2 px-1.5">DF</th>
                  <th className="py-2 px-1.5">Starting Method</th>
                  <th className="py-2 px-1.5">LRC ×</th>
                  <th className="py-2 px-1.5">Priority</th>
                  <th className="py-2 px-1.5">Step</th>
                  <th className="py-2 px-2 text-right">Start kVA</th>
                  <th className="py-2 px-2 text-right">Act</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {loads.map((item) => {
                  const evalRow = result?.evaluatedLoads.find((e) => e.id === item.id);
                  return (
                    <tr
                      key={item.id}
                      className={
                        !includeNonEssential && item.priority === 'Non-Essential'
                          ? 'opacity-55 bg-slate-50/70 dark:bg-slate-800/30'
                          : ''
                      }
                    >
                      <td className="py-1.5 px-2 min-w-[160px]">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleUpdateLoad(item.id, { name: e.target.value })}
                          aria-label="Generator load name"
                          className="w-full h-8 px-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
                        />
                      </td>
                      <td className="py-1.5 px-1 min-w-[110px]">
                        <div className="flex gap-1">
                          <DecimalInput
                            value={item.powerValue}
                            min={0}
                            fallback={0}
                            emptyWhenZero
                            placeholder="0"
                            onChange={(val) =>
                              handleUpdateLoad(item.id, { powerValue: val })
                            }
                            aria-label={`${item.name} power`}
                            className="w-16 h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num"
                          />
                          <select
                            value={item.powerUnit}
                            onChange={(e) =>
                              handleUpdateLoad(item.id, { powerUnit: e.target.value as 'kW' | 'kVA' })
                            }
                            aria-label="Power unit"
                            className="h-8 px-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                          >
                            <option value="kW">kW</option>
                            <option value="kVA">kVA</option>
                          </select>
                        </div>
                      </td>
                      <td className="py-1.5 px-1 w-16">
                        <DecimalInput
                          value={item.pf}
                          min={0.2}
                          max={1}
                          fallback={0.85}
                          onChange={(val) => handleUpdateLoad(item.id, { pf: val })}
                          aria-label={`${item.name} PF`}
                          className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-1 w-14">
                        <input
                          type="number"
                          min={0}
                          value={item.qty}
                          onChange={(e) =>
                            handleUpdateLoad(item.id, {
                              qty: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          aria-label={`${item.name} qty`}
                          className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-1 w-16">
                        <DecimalInput
                          value={item.demandFactor}
                          min={0.1}
                          max={1}
                          fallback={1}
                          onChange={(val) =>
                            handleUpdateLoad(item.id, { demandFactor: val })
                          }
                          aria-label={`${item.name} demand factor`}
                          className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-1 min-w-[115px]">
                        <select
                          value={item.startingMethod}
                          onChange={(e) =>
                            handleUpdateLoad(item.id, {
                              startingMethod: e.target.value as MotorStartingMethod,
                            })
                          }
                          aria-label={`${item.name} starting method`}
                          className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                        >
                          {STARTER_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-1 w-16">
                        <DecimalInput
                          value={item.lockedRotorMultiplier}
                          min={1}
                          max={10}
                          fallback={1}
                          onChange={(val) =>
                            handleUpdateLoad(item.id, { lockedRotorMultiplier: val })
                          }
                          aria-label={`${item.name} LRC multiplier`}
                          className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-1 min-w-[105px]">
                        <select
                          value={item.priority}
                          onChange={(e) =>
                            handleUpdateLoad(item.id, {
                              priority: e.target.value as GeneratorLoadPriority,
                            })
                          }
                          aria-label={`${item.name} priority`}
                          className={`w-full h-8 px-1.5 rounded border text-[11px] font-bold ${
                            item.priority === 'Essential'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <option value="Essential">Essential</option>
                          <option value="Non-Essential">Non-Essential</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-1 w-14">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={item.loadStep}
                          onChange={(e) =>
                            handleUpdateLoad(item.id, {
                              loadStep: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          aria-label={`${item.name} load step`}
                          className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-mono-num"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-num font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap">
                        {evalRow ? `${evalRow.singleUnitStartingKVA}` : '-'}
                      </td>
                      <td className="py-1.5 px-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleDuplicateLoad(item.id)}
                            aria-label={`Duplicate ${item.name}`}
                            className="w-7 h-7 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {loads.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLoad(item.id)}
                              aria-label={`Delete ${item.name}`}
                              className="w-7 h-7 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/60 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFuelConfig((v) => !v)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              {showFuelConfig ? 'Hide Fuel Curve Settings' : 'Configure Fuel Curve'}
            </button>
            <button
              type="button"
              onClick={() => {
                setProjectName('');
                setLoads([createBlankGeneratorLoad()]);
                setIncludeNonEssential(false);
                setSystemVoltageV('415');
                setGenRatedPF('0.80');
                setMaxContinuousLoadingPct('80');
                setMaxAllowedVoltageDipPct('20');
                setAlternatorXdpp('0.14');
                setAmbientDeratingFactor('1.00');
                setFuelCurve(DEFAULT_FUEL_CURVE);
                setStandardSizesText(STANDARD_GENERATOR_KVA.join(', '));
                setErrorMsg(null);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Configurable Fuel Curve & Standard kVA Sizes Drawer */}
        {showFuelConfig && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3 text-xs">
            <div className="space-y-1">
              <label htmlFor="dg-sizes" className="block font-bold text-[#0B1F3A] dark:text-white">
                Standard Generator kVA Size List (Editable — includes 63, 75, 160, 225, 315 kVA)
              </label>
              <input
                id="dg-sizes"
                type="text"
                value={standardSizesText}
                onChange={(e) => setStandardSizesText(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <p className="font-bold text-[#0B1F3A] dark:text-white">
                Configurable Diesel Fuel Consumption Curve (L/kWh)
              </p>
              <select
                value={fuelCurve.mode}
                onChange={(e) =>
                  setFuelCurve((f) => ({
                    ...f,
                    mode: e.target.value as GeneratorFuelCurveConfig['mode'],
                  }))
                }
                aria-label="Fuel curve mode"
                className="h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
              >
                <option value="generic_estimate">Generic Estimate (Verify Datasheet)</option>
                <option value="manufacturer_curve">Manufacturer Datasheet Curve</option>
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  ['25% Load (L/kWh)', 'sfcAt25PctLPerKwh'],
                  ['50% Load (L/kWh)', 'sfcAt50PctLPerKwh'],
                  ['75% Load (L/kWh)', 'sfcAt75PctLPerKwh'],
                  ['100% Load (L/kWh)', 'sfcAt100PctLPerKwh'],
                ] as const
              ).map(([lbl, key]) => (
                <label key={key} className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-300 font-semibold">{lbl}</span>
                  <DecimalInput
                    value={fuelCurve[key]}
                    min={0.15}
                    max={0.7}
                    fallback={0.27}
                    onChange={(val) =>
                      setFuelCurve((f) => ({
                        ...f,
                        [key]: val,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Main Generator Result Card + Expandable Engineering Analysis */}
      {result && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-500/50 dark:border-emerald-600/40 shadow-md overflow-hidden">
            <div className="bg-emerald-50/90 dark:bg-emerald-950/35 border-b border-emerald-200/80 dark:border-emerald-800/50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                  Recommended Standard Diesel Generator ({result.sizedBasisLabel})
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-0.5">
                  {result.standardGeneratorKVA} kVA{' '}
                  <span className="text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    ({result.generatorRatedKW} kW @ {genRatedPF} PF)
                  </span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Governing Criterion: <strong>{result.governingCriterion}</strong> · Required:{' '}
                  {result.requiredKvaGoverning} kVA
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={handleSave}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {savedNotice ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
                  <span>{savedNotice ? 'Saved!' : 'Save Project'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Running Load</p>
                <p className="text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-0.5">
                  {result.totalRunningKW} kW
                </p>
                <p className="text-[11px] font-mono-num text-slate-500">
                  {result.totalRunningKVA} kVA · Vector PF {result.overallRunningPF}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Peak Starting kVA</p>
                <p className="text-lg font-extrabold font-mono-num text-amber-800 dark:text-amber-300 mt-0.5">
                  {result.peakStartingRequirementKVA} kVA
                </p>
                <p className="text-[11px] font-mono-num text-slate-500 truncate">
                  Largest Motor: {result.largestMotorStartingKVA} kVA
                </p>
              </div>

              <div
                className={`p-3.5 rounded-xl border ${
                  result.voltageDipPass
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800'
                    : 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800'
                }`}
              >
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                  Loading % & Voltage Dip
                </p>
                <p className="text-lg font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-0.5">
                  {result.continuousLoadingPercent}% · ΔV {result.worstStepVoltageDipPercent}%
                </p>
                <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400">
                  Dip Limit ≤ {result.voltageDipLimitPercent}% ({result.voltageDipPass ? 'PASS' : 'FAIL'})
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Interlocked ATS</p>
                <p className="text-sm font-extrabold font-mono-num text-[#0B1F3A] dark:text-white mt-1">
                  {result.recommendedAtsSpec}
                </p>
                <p className="text-[11px] font-mono-num text-slate-500">
                  Gen FLC: {result.generatorFLCAmps} A @ {systemVoltageV}V
                </p>
              </div>
            </div>

            {/* Substituted Hand-Verification Formulas & Standard Size List */}
            <div className="mx-5 mb-4 p-3.5 rounded-xl bg-slate-900 dark:bg-slate-950 text-slate-100 border border-slate-700/70 space-y-1.5 text-[11px] font-mono-num">
              <div className="text-[10px] font-sans font-bold uppercase tracking-wider text-amber-300">
                Substituted Verification Formulas (Largest Motor Starting &amp; Standard kVA Selection)
              </div>
              <div>• {result.substitutedFormulas.continuousKw}</div>
              <div>• {result.substitutedFormulas.continuousKva}</div>
              <div>• {result.substitutedFormulas.motorStartDip}</div>
              <div>• {result.substitutedFormulas.ats}</div>
              <div className="text-[10px] font-sans text-slate-300 pt-1 border-t border-slate-800">
                Standard kVA list used ({result.availableStandardSizesKva.length} ratings): {result.availableStandardSizesKva.join(', ')} kVA
              </div>
            </div>

            {result.warnings.length > 0 && (
              <div className="mx-5 mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                {result.warnings.map((w, i) => (
                  <p key={i} className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}
          </section>

          {/* Expandable Step Sequence & Transient Dip Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenDetails((p) => ({ ...p, steps: !p.steps }))}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
            >
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  Load Step Pickup Sequence & Transient Voltage Dip Analysis ({result.stepSequence.length} Steps)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Compare Continuous kW ({result.requiredKvaByContinuousKW} kVA), Continuous kVA (
                  {result.requiredKvaByContinuousKVA} kVA) & Starting Dip ({result.requiredKvaByVoltageDip} kVA)
                </p>
              </div>
              {openDetails.steps ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {openDetails.steps && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 text-left">
                        <th className="py-2 pr-2">Step</th>
                        <th className="py-2 px-2">Loads Picked Up</th>
                        <th className="py-2 px-2 text-right">Pre-Load (kVA)</th>
                        <th className="py-2 px-2 text-right">Motor Start (kVA)</th>
                        <th className="py-2 px-2 text-right">Peak Step (kVA)</th>
                        <th className="py-2 pl-2 text-right">Est. Voltage Dip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                      {result.stepSequence.map((s) => (
                        <tr key={s.stepNumber}>
                          <td className="py-2 pr-2 font-bold">Step {s.stepNumber}</td>
                          <td className="py-2 px-2 font-sans text-slate-700 dark:text-slate-300">
                            {s.stepLoads.join(', ')}
                          </td>
                          <td className="py-2 px-2 text-right">{s.preExistingRunningKVA}</td>
                          <td className="py-2 px-2 text-right text-amber-700 dark:text-amber-400 font-semibold">
                            {s.stepMotorStartingKVA}
                          </td>
                          <td className="py-2 px-2 text-right font-bold">{s.peakStepKVA}</td>
                          <td
                            className={`py-2 pl-2 text-right font-bold ${
                              s.voltageDipPass ? 'text-emerald-600' : 'text-red-600'
                            }`}
                          >
                            {s.estimatedVoltageDipPercent}% ({s.voltageDipPass ? 'PASS' : 'FAIL'})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-xl">
                  {result.engineeringNotes.map((n, idx) => (
                    <li key={idx}>• {n}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Expandable Fuel & Formulas */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenDetails((p) => ({ ...p, fuel: !p.fuel }))}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
            >
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  Fuel Consumption Estimate & Calculation Formulas
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Operating: ~{result.fuelAtOperatingLoadLph} L/hr · 75% Load: ~{result.fuelAt75LoadLph} L/hr · ({result.fuelBasisLabel})
                </p>
              </div>
              {openDetails.fuel ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {openDetails.fuel && (
              <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono-num">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <p className="text-[11px] font-sans text-slate-500">At Operating Load ({result.totalRunningKW} kW)</p>
                    <p className="text-base font-extrabold text-[#0B1F3A] dark:text-white mt-0.5">
                      ~{result.fuelAtOperatingLoadLph} L/hr
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <p className="text-[11px] font-sans text-slate-500">At 75% Rated Load</p>
                    <p className="text-base font-extrabold text-[#0B1F3A] dark:text-white mt-0.5">
                      ~{result.fuelAt75LoadLph} L/hr
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <p className="text-[11px] font-sans text-slate-500">At 100% Rated Load</p>
                    <p className="text-base font-extrabold text-[#0B1F3A] dark:text-white mt-0.5">
                      ~{result.fuelAt100LoadLph} L/hr
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  <strong>Fuel Basis:</strong> {result.fuelBasisLabel}
                </p>
                <div className="rounded-xl bg-[#0B1F3A] text-amber-300 dark:bg-slate-950 p-4 border border-slate-700/60">
                  <MathFormula expression={result.formulaUsed} />
                </div>
                <ol className="space-y-1 font-mono-num text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-xl">
                  {result.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </CalculatorShell>
  );
}
