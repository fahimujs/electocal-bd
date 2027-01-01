import React, { useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { BNBC_CABLE_TABLE } from '../data/bnbcData';
import { ConductorType, PageId, PhaseType, SavedCalculation } from '../types/electrical';
import { BasicCalcMode, BasicCalcOutput, calculateBasic } from '../utils/calculations';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';
import { FractionEquationCard, MathFormula } from '../components/MathFormula';

interface BasicCalcPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
  onNavigate?: (page: PageId) => void;
}

interface SubToolMeta {
  id: BasicCalcMode;
  title: string;
  val1Label: string;
  val2Label?: string;
  val3Label?: string;
  defaultPhase: PhaseType;
  example: { v1: string; v2?: string; v3?: string; phase: PhaseType; voltage: string; pf: string };
}

const BASIC_TOOLS: SubToolMeta[] = [
  {
    id: 'watt_to_amp',
    title: 'Watt to Amp',
    val1Label: 'Power in Watts (W)',
    defaultPhase: '1-phase',
    example: { v1: '1800', phase: '1-phase', voltage: '230', pf: '0.85' },
  },
  {
    id: 'amp_to_watt',
    title: 'Amp to Watt',
    val1Label: 'Current in Amps (A)',
    defaultPhase: '1-phase',
    example: { v1: '15', phase: '1-phase', voltage: '230', pf: '0.85' },
  },
  {
    id: 'kw_to_hp',
    title: 'kW to HP',
    val1Label: 'Power in kW',
    defaultPhase: '3-phase',
    example: { v1: '7.5', phase: '3-phase', voltage: '415', pf: '0.85' },
  },
  {
    id: 'hp_to_amp',
    title: 'HP to Amp',
    val1Label: 'Motor Rating (HP)',
    val2Label: 'Motor Efficiency η (0.5–0.98)',
    defaultPhase: '3-phase',
    example: { v1: '10', v2: '0.88', phase: '3-phase', voltage: '415', pf: '0.85' },
  },
  {
    id: 'kva_to_kw',
    title: 'kVA to kW',
    val1Label: 'Apparent Power (kVA)',
    defaultPhase: '3-phase',
    example: { v1: '250', phase: '3-phase', voltage: '415', pf: '0.85' },
  },
  {
    id: 'kw_to_kva',
    title: 'kW to kVA',
    val1Label: 'Active Power (kW)',
    defaultPhase: '3-phase',
    example: { v1: '85', phase: '3-phase', voltage: '415', pf: '0.85' },
  },
  {
    id: 'kva_to_amp',
    title: 'kVA to Amp',
    val1Label: 'Apparent Power (kVA)',
    defaultPhase: '3-phase',
    example: { v1: '100', phase: '3-phase', voltage: '415', pf: '0.85' },
  },
  {
    id: 'ohms_law',
    title: "Ohm's Law",
    val1Label: 'Input 1',
    val2Label: 'Input 2',
    defaultPhase: '1-phase',
    example: { v1: '230', v2: '23', phase: '1-phase', voltage: '230', pf: '1.0' },
  },
  {
    id: 'single_phase_power',
    title: '1-Phase Power',
    val1Label: 'Load Current I (A)',
    defaultPhase: '1-phase',
    example: { v1: '12', phase: '1-phase', voltage: '230', pf: '0.85' },
  },
  {
    id: 'three_phase_power',
    title: '3-Phase Power',
    val1Label: 'Line Current IL (A)',
    defaultPhase: '3-phase',
    example: { v1: '45', phase: '3-phase', voltage: '415', pf: '0.85' },
  },
  {
    id: 'kwh_unit',
    title: 'kWh / Unit',
    val1Label: 'Load Power (Watts)',
    val2Label: 'Hours per Day',
    val3Label: 'Number of Days',
    defaultPhase: '1-phase',
    example: { v1: '1800', v2: '8', v3: '30', phase: '1-phase', voltage: '230', pf: '0.85' },
  },
  {
    id: 'voltage_drop',
    title: 'Voltage Drop',
    val1Label: 'Load Current (A)',
    val2Label: 'One-Way Length (Meters)',
    val3Label: 'Cable Size (sq.mm)',
    defaultPhase: '1-phase',
    example: { v1: '20', v2: '35', v3: '4', phase: '1-phase', voltage: '230', pf: '0.85' },
  },
  {
    id: 'wire_resistance',
    title: 'Wire Resistance',
    val1Label: 'Wire Length (Meters)',
    val2Label: 'Cross-Section Area (sq.mm)',
    val3Label: 'Temperature (°C)',
    defaultPhase: '1-phase',
    example: { v1: '100', v2: '2.5', v3: '35', phase: '1-phase', voltage: '230', pf: '0.85' },
  },
];

export function BasicCalcPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
  onNavigate,
}: BasicCalcPageProps) {
  const [activeMode, setActiveMode] = useState<BasicCalcMode>('watt_to_amp');
  const [phase, setPhase] = useState<PhaseType>('1-phase');
  const [voltagePreset, setVoltagePreset] = useState<'230' | '400' | '415' | 'custom'>('230');
  const [voltage, setVoltage] = useState<string>('230');
  const [pf, setPf] = useState<string>('0.85');
  const [val1, setVal1] = useState<string>('');
  const [val2, setVal2] = useState<string>('0.88');
  const [val3, setVal3] = useState<string>('30');
  const [conductor, setConductor] = useState<ConductorType>('Cu');
  const [ohmSolveFor, setOhmSolveFor] = useState<'V' | 'I' | 'R'>('I');
  const [vdLimitPercent, setVdLimitPercent] = useState<number>(2.5);
  const [vdTempBasis, setVdTempBasis] = useState<'cold_20c' | 'hot_70c_pvc' | 'hot_90c_xlpe'>('cold_20c');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<BasicCalcOutput | null>(null);

  const currentTool = BASIC_TOOLS.find((t) => t.id === activeMode) ?? BASIC_TOOLS[0];
  const hideSupplyControls =
    activeMode === 'kwh_unit' || activeMode === 'ohms_law' || activeMode === 'wire_resistance';

  const ohmLabel1 =
    ohmSolveFor === 'V' ? 'Current I (Amps)' : 'Voltage V (Volts)';
  const ohmLabel2 =
    ohmSolveFor === 'R' ? 'Current I (Amps)' : 'Resistance R (Ohms Ω)';

  const selectTool = (tool: SubToolMeta) => {
    setActiveMode(tool.id);
    setPhase(tool.defaultPhase);
    const defaultV = tool.defaultPhase === '3-phase' ? '400' : '230';
    setVoltagePreset(defaultV);
    setVoltage(defaultV);
    setPf(tool.id === 'voltage_drop' ? '1.0' : '0.85');
    setVal1('');
    setVal2(tool.example.v2 ?? '');
    setVal3(tool.example.v3 ?? '');
    setResult(null);
    setErrorMsg(null);
  };

  const handlePhaseChange = (nextPhase: PhaseType) => {
    setPhase(nextPhase);
    if (voltagePreset !== 'custom') {
      const nextV = nextPhase === '3-phase' ? '400' : '230';
      setVoltagePreset(nextV);
      setVoltage(nextV);
    }
  };

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const vNum = hideSupplyControls ? 230 : parseFloat(voltage);
    const pfNum = hideSupplyControls ? 0.85 : parseFloat(pf);
    const n1 = parseFloat(val1);
    const n2 = currentTool.val2Label ? parseFloat(val2) : 1;
    const n3 = currentTool.val3Label ? parseFloat(val3) : 1;
    const label1 = activeMode === 'ohms_law' ? ohmLabel1 : currentTool.val1Label;
    const label2 = activeMode === 'ohms_law' ? ohmLabel2 : currentTool.val2Label;

    if (!hideSupplyControls && (isNaN(vNum) || vNum <= 0)) {
      setResult(null);
      setErrorMsg('Enter a valid supply voltage (e.g. 230V 1Φ, 400V 3Φ nominal, or 415V transformer secondary).');
      return;
    }
    if (!hideSupplyControls && (isNaN(pfNum) || pfNum <= 0 || pfNum > 1)) {
      setResult(null);
      setErrorMsg('Power factor (PF) must be between 0.01 and 1.00.');
      return;
    }
    if (isNaN(n1) || n1 <= 0) {
      setResult(null);
      setErrorMsg(`Enter a valid positive value for "${label1}".`);
      return;
    }
    if (label2 && (isNaN(n2) || n2 <= 0)) {
      setResult(null);
      setErrorMsg(`Enter a valid positive value for "${label2}".`);
      return;
    }
    if (currentTool.val3Label && (isNaN(n3) || n3 <= 0)) {
      setResult(null);
      setErrorMsg(`Enter a valid positive value for "${currentTool.val3Label}".`);
      return;
    }

    setErrorMsg(null);
    const out = calculateBasic(activeMode, {
      phase:
        activeMode === 'single_phase_power'
          ? '1-phase'
          : activeMode === 'three_phase_power'
          ? '3-phase'
          : phase,
      voltage: vNum,
      pf: pfNum,
      value1: n1,
      value2: n2,
      value3: n3,
      conductor,
      ohmSolveFor,
      vdLimitPercent,
      vdTempBasis,
    });
    setResult(out);

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `${currentTool.title} (${out.primaryAnswer})`,
      calculatorId: 'basic',
      calculatorTitle: `Basic: ${currentTool.title}`,
      createdAt: new Date().toISOString(),
      summary: hideSupplyControls ? `${currentTool.title}` : `${phase} · ${vNum}V · PF ${pfNum}`,
      primaryAnswer: out.primaryAnswer,
      inputs: { mode: activeMode, phase, voltage: vNum, pf: pfNum, val1: n1, val2: n2, val3: n3, vdLimitPercent, vdTempBasis },
      resultSnapshot: {
        formulaUsed: out.formulaUsed,
        steps: out.steps,
        metrics: out.secondaryMetrics,
        recommendationEn: out.recommendationEn,
        recommendationBn: out.recommendationBn,
      },
    });
  };

  const handleReset = () => {
    const defaultPhase = currentTool.defaultPhase;
    const defaultV = defaultPhase === '3-phase' ? '400' : '230';
    setPhase(defaultPhase);
    setVoltagePreset(defaultV);
    setVoltage(defaultV);
    setPf(activeMode === 'voltage_drop' ? '1.0' : '0.85');
    setVal1('');
    setVal2(activeMode === 'hp_to_amp' ? '0.88' : '');
    setVal3(activeMode === 'wire_resistance' ? '30' : activeMode === 'voltage_drop' ? '4' : '');
    setConductor('Cu');
    setVdLimitPercent(2.5);
    setVdTempBasis('cold_20c');
    setResult(null);
    setErrorMsg(null);
  };

  // Live stacked scientific-calculator fraction display (updates as user types!)
  const liveEquation = (() => {
    const vText = voltage.trim() || 'V';
    const pfText = pf.trim() || 'PF';
    const v1Text = val1.trim() || 'Value';
    const v2Text = val2.trim() || 'Value 2';
    const v3Text = val3.trim() || 'Value 3';
    const is3P = phase === '3-phase';

    switch (activeMode) {
      case 'watt_to_amp':
        return {
          type: 'fraction' as const,
          lhs: 'I',
          numerator: 'P',
          denominator: is3P ? '√3 × VL × PF' : 'V × PF',
          substitutedNum: val1.trim() ? `${v1Text} W` : undefined,
          substitutedDen: val1.trim()
            ? is3P
              ? `1.732 × ${vText} × ${pfText}`
              : `${vText} × ${pfText}`
            : undefined,
        };
      case 'kw_to_hp':
        return {
          type: 'fraction' as const,
          lhs: 'HP',
          numerator: 'P (kW)',
          denominator: '0.7457',
          substitutedNum: val1.trim() ? `${v1Text}` : undefined,
          substitutedDen: val1.trim() ? '0.7457' : undefined,
        };
      case 'hp_to_amp':
        return {
          type: 'fraction' as const,
          lhs: 'I',
          numerator: 'HP × 745.7',
          denominator: is3P ? '√3 × VL × PF × η' : 'V × PF × η',
          substitutedNum: val1.trim() ? `${v1Text} × 745.7` : undefined,
          substitutedDen: val1.trim()
            ? is3P
              ? `1.732 × ${vText} × ${pfText} × ${v2Text}`
              : `${vText} × ${pfText} × ${v2Text}`
            : undefined,
        };
      case 'kw_to_kva':
        return {
          type: 'fraction' as const,
          lhs: 'S (kVA)',
          numerator: 'P (kW)',
          denominator: 'PF',
          substitutedNum: val1.trim() ? `${v1Text}` : undefined,
          substitutedDen: val1.trim() ? `${pfText}` : undefined,
        };
      case 'kva_to_amp':
        return {
          type: 'fraction' as const,
          lhs: 'I',
          numerator: 'kVA × 1000',
          denominator: is3P ? '√3 × VL' : 'V',
          substitutedNum: val1.trim() ? `${v1Text} × 1000` : undefined,
          substitutedDen: val1.trim() ? (is3P ? `1.732 × ${vText}` : `${vText}`) : undefined,
        };
      case 'ohms_law':
        if (ohmSolveFor === 'I') {
          return {
            type: 'fraction' as const,
            lhs: 'I',
            numerator: 'V',
            denominator: 'R',
            substitutedNum: val1.trim() && val2.trim() ? `${v1Text} V` : undefined,
            substitutedDen: val1.trim() && val2.trim() ? `${v2Text} Ω` : undefined,
          };
        }
        if (ohmSolveFor === 'R') {
          return {
            type: 'fraction' as const,
            lhs: 'R',
            numerator: 'V',
            denominator: 'I',
            substitutedNum: val1.trim() && val2.trim() ? `${v1Text} V` : undefined,
            substitutedDen: val1.trim() && val2.trim() ? `${v2Text} A` : undefined,
          };
        }
        return {
          type: 'inline' as const,
          expr:
            val1.trim() && val2.trim()
              ? `V = I × R = ${v1Text} × ${v2Text}`
              : 'V = I × R',
        };
      case 'kwh_unit':
        return {
          type: 'fraction' as const,
          lhs: 'Energy (kWh)',
          numerator: 'Power (W) × Hours × Days',
          denominator: '1000',
          substitutedNum: val1.trim() ? `${v1Text} × ${v2Text} × ${v3Text}` : undefined,
          substitutedDen: val1.trim() ? '1000' : undefined,
        };
      case 'voltage_drop':
        return {
          type: 'fraction' as const,
          lhs: 'ΔV',
          numerator: is3P ? '√3 × I × L × (R cosφ + X sinφ)' : '2 × I × L × (R cosφ + X sinφ)',
          denominator: '1000',
          substitutedNum: val1.trim()
            ? `${is3P ? '1.732' : '2'} × ${v1Text} × ${v2Text} m × Z_eff`
            : undefined,
          substitutedDen: val1.trim() ? '1000' : undefined,
        };
      case 'wire_resistance':
        return {
          type: 'fraction' as const,
          lhs: 'R₂₀',
          numerator: 'ρ × L',
          denominator: 'A (mm²)',
          substitutedNum: val1.trim()
            ? `${conductor === 'Cu' ? '0.0172' : '0.0282'} × ${v1Text} m`
            : undefined,
          substitutedDen: val1.trim() && val2.trim() ? `${v2Text} mm²` : undefined,
        };
      case 'amp_to_watt':
        return {
          type: 'inline' as const,
          expr: is3P
            ? val1.trim()
              ? `P = √3 × VL × I × PF = 1.732 × ${vText} × ${v1Text} × ${pfText}`
              : 'P = √3 × VL × I × PF'
            : val1.trim()
            ? `P = V × I × PF = ${vText} × ${v1Text} × ${pfText}`
            : 'P = V × I × PF',
        };
      case 'kva_to_kw':
        return {
          type: 'inline' as const,
          expr: val1.trim() ? `P (kW) = S × PF = ${v1Text} × ${pfText}` : 'P (kW) = S (kVA) × PF',
        };
      case 'single_phase_power':
        return {
          type: 'inline' as const,
          expr: val1.trim() ? `P = V × I × PF = ${vText} × ${v1Text} × ${pfText}` : 'P = V × I × PF',
        };
      case 'three_phase_power':
        return {
          type: 'inline' as const,
          expr: val1.trim()
            ? `P = √3 × VL × IL × PF = 1.732 × ${vText} × ${v1Text} × ${pfText}`
            : 'P = √3 × VL × IL × PF',
        };
    }
  })();

  return (
    <CalculatorShell
      pageId="basic"
      iconName="Zap"
      title="Basic Electrical Calculators"
      description="13 focused calculators covering power, current, Ohm's law, voltage drop, and wire resistance."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
    >
      {/* 13 Separate Calculator Selector Grid */}
      <div className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
          Choose Calculator:
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
          {BASIC_TOOLS.map((tool) => {
            const active = tool.id === activeMode;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => selectTool(tool)}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-amber-400'
                }`}
              >
                <p className="text-xs font-bold leading-tight truncate">{tool.title}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-Calculator Input Form */}
      <form
        onSubmit={handleCalculate}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h2 className="text-lg font-bold text-[#0B1F3A] dark:text-white">
            {currentTool.title} Calculator
          </h2>
        </div>

        {/* Live Scientific-Calculator Stacked Fraction Formula Display */}
        {liveEquation.type === 'fraction' ? (
          <FractionEquationCard
            title="Live Formula Display"
            lhs={liveEquation.lhs}
            numerator={liveEquation.numerator}
            denominator={liveEquation.denominator}
            substitutedNum={liveEquation.substitutedNum}
            substitutedDen={liveEquation.substitutedDen}
            resultText={result?.primaryAnswer}
          />
        ) : (
          <div className="rounded-xl bg-[#0B1F3A] text-amber-300 dark:bg-slate-950 border border-slate-700/60 px-4 py-3 space-y-1 overflow-x-auto">
            <div className="text-[10px] font-sans font-bold uppercase tracking-wider text-slate-300">
              Live Formula Display
            </div>
            <MathFormula expression={liveEquation.expr} />
          </div>
        )}

        {/* Standard Bangladesh Supply Controls (Hidden on modes where Phase/Voltage/PF do not apply) */}
        {!hideSupplyControls && (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Phase
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  {(['1-phase', '3-phase'] as PhaseType[]).map((ph) => (
                    <button
                      key={ph}
                      type="button"
                      onClick={() => handlePhaseChange(ph)}
                      className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        phase === ph
                          ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {ph === '1-phase' ? '1-Phase (230V)' : '3-Phase (400V)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="basic-voltage"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Voltage (V) — 230 / 400 / 415 / Custom
                </label>
                <div className="flex gap-1.5">
                  <select
                    aria-label="Voltage preset"
                    value={voltagePreset}
                    onChange={(e) => {
                      const val = e.target.value as '230' | '400' | '415' | 'custom';
                      setVoltagePreset(val);
                      if (val !== 'custom') setVoltage(val);
                    }}
                    className="h-11 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    <option value="230">230V (1Φ)</option>
                    <option value="400">400V (3Φ Nom.)</option>
                    <option value="415">415V (Tx Sec.)</option>
                    <option value="custom">Custom</option>
                  </select>
                  <input
                    id="basic-voltage"
                    type="number"
                    value={voltage}
                    onChange={(e) => {
                      setVoltagePreset('custom');
                      setVoltage(e.target.value);
                    }}
                    className="flex-1 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="basic-pf"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Power Factor (PF)
                </label>
                <input
                  id="basic-pf"
                  type="number"
                  step="any"
                  min="0.1"
                  max="1"
                  value={pf}
                  onChange={(e) => setPf(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Bangladesh Nominal Supply Basis: 230V 1Φ / 400V 3Φ nominal · 415V transformer secondary, 50Hz.
            </p>
          </div>
        )}

        {/* Mode-specific controls */}
        {activeMode === 'ohms_law' && (
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Solve For
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'I', label: 'Find Current (I = V/R)' },
                  { id: 'V', label: 'Find Voltage (V = I×R)' },
                  { id: 'R', label: 'Find Resistance (R = V/I)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOhmSolveFor(opt.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                    ohmSolveFor === opt.id
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="basic-val1"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {activeMode === 'ohms_law' ? ohmLabel1 : currentTool.val1Label}
            </label>
            <input
              id="basic-val1"
              type="number"
              step="any"
              value={val1}
              onChange={(e) => setVal1(e.target.value)}
              placeholder={`e.g. ${currentTool.example.v1}`}
              className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {currentTool.val2Label && (
            <div>
              <label
                htmlFor="basic-val2"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {activeMode === 'ohms_law' ? ohmLabel2 : currentTool.val2Label}
              </label>
              <input
                id="basic-val2"
                type="number"
                step="any"
                value={val2}
                onChange={(e) => setVal2(e.target.value)}
                placeholder={`e.g. ${currentTool.example.v2 ?? ''}`}
                className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          )}

          {currentTool.val3Label && (
            <div>
              <label
                htmlFor="basic-val3"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {currentTool.val3Label}
              </label>
              {activeMode === 'voltage_drop' ? (
                <select
                  id="basic-val3"
                  value={val3 || '4'}
                  onChange={(e) => setVal3(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                >
                  {BNBC_CABLE_TABLE.map((c) => (
                    <option key={c.sizeMm2} value={c.sizeMm2}>
                      {c.sizeMm2} sq.mm
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="basic-val3"
                  type="number"
                  step="any"
                  value={val3}
                  onChange={(e) => setVal3(e.target.value)}
                  placeholder={`e.g. ${currentTool.example.v3 ?? ''}`}
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              )}
            </div>
          )}

          {(activeMode === 'voltage_drop' || activeMode === 'wire_resistance') && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Conductor Material
              </label>
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {(['Cu', 'Al'] as ConductorType[]).map((mat) => (
                  <button
                    key={mat}
                    type="button"
                    onClick={() => setConductor(mat)}
                    className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                      conductor === mat
                        ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mat === 'Cu' ? 'Copper (Cu)' : 'Aluminium (Al)'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeMode === 'voltage_drop' && (
            <>
              <div>
                <label
                  htmlFor="basic-vd-limit"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Voltage Drop Limit (%)
                </label>
                <select
                  id="basic-vd-limit"
                  value={vdLimitPercent}
                  onChange={(e) => setVdLimitPercent(parseFloat(e.target.value) || 2.5)}
                  className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100"
                >
                  <option value={2.5}>2.5% — Strict / Typical Practice (verify BNBC 2020)</option>
                  <option value={3}>3.0% — IEC 60364 Lighting / NEC Branch</option>
                  <option value={5}>5.0% — IEC 60364 Power / NEC Feeder+Branch</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="basic-vd-temp"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Conductor Resistance / Temperature Basis
                </label>
                <select
                  id="basic-vd-temp"
                  value={vdTempBasis}
                  onChange={(e) =>
                    setVdTempBasis(
                      e.target.value as 'cold_20c' | 'hot_70c_pvc' | 'hot_90c_xlpe'
                    )
                  }
                  className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100"
                >
                  <option value="cold_20c">Cold 20°C (Cu ρ = 0.0175 Ω·mm²/m)</option>
                  <option value="hot_70c_pvc">Operating Hot 70°C PVC (IEC Table)</option>
                  <option value="hot_90c_xlpe">Operating Hot 90°C XLPE</option>
                </select>
              </div>
            </>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Calculator className="w-5 h-5" />
            <span>Calculate</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
          {activeMode === 'kwh_unit' && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('bill')}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <span>Open Electricity Bill Calculator (BERC Slabs)</span>
            </button>
          )}
        </div>
      </form>

      {result && (
        <ResultCard
          calculatorId="basic"
          calculatorTitle={`Basic Calculator — ${currentTool.title}`}
          defaultProjectName={`${currentTool.title} (${result.primaryAnswer})`}
          primaryLabel={currentTool.title}
          primaryAnswer={result.primaryAnswer}
          metrics={result.secondaryMetrics}
          formulaUsed={result.formulaUsed}
          steps={result.steps}
          recommendationEn={result.recommendationEn}
          recommendationBn={result.recommendationBn}
          inputsRecord={{ mode: activeMode, phase, voltage, pf, val1, val2, val3 }}
          onSaveProject={onSaveProject}
        />
      )}
    </CalculatorShell>
  );
}
