import React, { useRef, useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import {
  BD_CABLE_COLOUR_CODES,
  GROUPING_DERATING_TABLE,
} from '../data/bnbcData';
import {
  ConductorType,
  PageId,
  PhaseType,
  SavedCalculation,
} from '../types/electrical';
import { CableCircuitPurpose } from '../utils/calculations';
import {
  CableAuditReport,
  CableCheckMode,
  CableConstructionCode,
  CableDesignInput,
  CableDutyType,
  CableInstallMethodCode,
  CableInsulationType,
  CableTypeMode,
  IEC_CABLE_REFERENCE_TABLE,
  STANDARD_CABLE_SIZES_MM2,
  VoltageDropTempBasis,
  designCable,
  formatCableSizeBd,
} from '../utils/cableEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';
import { CableReportView } from '../components/CableReportView';

interface CableSizingPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

export function CableSizingPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: CableSizingPageProps) {
  const [checkMode, setCheckMode] = useState<CableCheckMode>('auto');
  const [manualCheckSizeMm2, setManualCheckSizeMm2] = useState<string>('2.5');
  const [vdTempBasis, setVdTempBasis] = useState<VoltageDropTempBasis>('operating_hot');
  const [circuitPurpose, setCircuitPurpose] = useState<CableCircuitPurpose>('general');
  const [inputMode, setInputMode] = useState<'W' | 'kW' | 'A'>('kW');
  const [loadValue, setLoadValue] = useState<string>('');
  const [phase, setPhase] = useState<PhaseType>('3-phase');
  const [voltage, setVoltage] = useState<string>('400');
  const [pf, setPf] = useState<string>('0.85');
  const [lengthValue, setLengthValue] = useState<string>('30');
  const [lengthUnit, setLengthUnit] = useState<'m' | 'ft'>('m');
  const [conductor, setConductor] = useState<ConductorType>('Cu');
  const [insulation, setInsulation] = useState<CableInsulationType>('XLPE');
  const [cableType, setCableType] = useState<CableTypeMode>('single_core');
  const [construction, setConstruction] = useState<CableConstructionCode>('auto');
  const [installMethod, setInstallMethod] =
    useState<CableInstallMethodCode>('tray_perforated');
  const [ambientTempC, setAmbientTempC] = useState<string>('35');
  const [groupingDerating, setGroupingDerating] = useState<string>('1.00');
  const [parallelRuns, setParallelRuns] = useState<string>('0');
  const [maxVDrop, setMaxVDrop] = useState<string>('5.0');
  const [dutyType, setDutyType] = useState<CableDutyType>('continuous');
  const [prospectiveFaultKA, setProspectiveFaultKA] = useState<string>('');
  const [earthFaultKA, setEarthFaultKA] = useState<string>('');
  const [disconnectionTimeS, setDisconnectionTimeS] = useState<string>('0.4');
  const [eccMaterial, setEccMaterial] = useState<ConductorType>('Cu');
  const [siteDataConfirmed, setSiteDataConfirmed] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<CableAuditReport | null>(null);

  const resultRef = useRef<HTMLDivElement | null>(null);

  const scrollToResult = () => {
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const runDesign = (
    cfg: CableDesignInput,
    recordHistory: boolean
  ): CableAuditReport => {
    const calc = designCable(cfg);
    setReport(calc);

    if (recordHistory) {
      onRecordHistory({
        id: `hist_${Date.now()}`,
        name: `Cable ${calc.cable.parallelRuns}×${calc.cable.sizeDisplayPerRun} ${cfg.conductor} (${calc.loadCurrentA}A)`,
        calculatorId: 'cable',
        calculatorTitle: 'Cable & Wire Sizing (Audited)',
        createdAt: new Date().toISOString(),
        summary: `${calc.loadCurrentA}A · Brk ${calc.breaker.frameRatingA}A (Ir ${calc.breaker.tripSettingIrA}A) · ΔV ${calc.voltageDrop.dropPercent}% · ${calc.verificationStatus}`,
        primaryAnswer: `${calc.cable.parallelRuns} × ${calc.cable.sizeDisplayPerRun} ${cfg.conductor} ${cfg.insulation}`,
        inputs: {
          inputMode: cfg.inputMode,
          loadValue: cfg.loadValue,
          phase: cfg.phase,
          voltageV: cfg.voltageV,
          pf: cfg.pf,
          oneWayLengthM: cfg.oneWayLengthM,
          conductor: cfg.conductor,
          insulation: cfg.insulation,
        },
        resultSnapshot: {
          formulaUsed: '',
          steps: [],
          metrics: [
            { label: 'Load Current (IB)', value: `${calc.loadCurrentA} A` },
            {
              label: 'Breaker (Frame / Ir)',
              value: `${calc.breaker.frameRatingA}A / Ir ${calc.breaker.tripSettingIrA}A`,
            },
            {
              label: 'Cable / Run',
              value: `${calc.cable.sizeDisplayPerRun} × ${calc.cable.parallelRuns} run(s)`,
            },
            {
              label: 'Status',
              value: `${calc.verificationStatus} (ΔV ${calc.voltageDrop.dropPercent}%)`,
            },
          ],
          recommendationEn: calc.recommendationEn,
          recommendationBn: calc.recommendationBn,
        },
      });
    }

    return calc;
  };

  const applyQuickPreset = (preset: CableCircuitPurpose) => {
    setCircuitPurpose(preset);
    setErrorMsg(null);
    if (preset === 'lighting') {
      setInputMode('W');
      setLoadValue('800');
      setPhase('1-phase');
      setVoltage('230');
      setPf('0.90');
      setLengthValue('20');
      setLengthUnit('m');
      setConductor('Cu');
      setInsulation('PVC');
      setCableType('single_core');
      setInstallMethod('conduit_wall');
      setMaxVDrop('3.0');
      setDutyType('continuous');
      setParallelRuns('0');
      setProspectiveFaultKA('6');
      setEarthFaultKA('6');
      setDisconnectionTimeS('0.4');
    } else if (preset === 'socket_13a') {
      setInputMode('A');
      setLoadValue('13');
      setPhase('1-phase');
      setVoltage('230');
      setPf('0.85');
      setLengthValue('20');
      setLengthUnit('m');
      setConductor('Cu');
      setInsulation('PVC');
      setCableType('single_core');
      setInstallMethod('conduit_wall');
      setMaxVDrop('5.0');
      setDutyType('non_continuous');
      setParallelRuns('0');
      setProspectiveFaultKA('6');
      setEarthFaultKA('6');
      setDisconnectionTimeS('0.4');
    } else if (preset === 'socket_15a') {
      setInputMode('A');
      setLoadValue('15');
      setPhase('1-phase');
      setVoltage('230');
      setPf('0.85');
      setLengthValue('35');
      setLengthUnit('m');
      setConductor('Cu');
      setInsulation('PVC');
      setCableType('single_core');
      setInstallMethod('conduit_wall');
      setMaxVDrop('5.0');
      setDutyType('non_continuous');
      setParallelRuns('0');
      setProspectiveFaultKA('6');
      setEarthFaultKA('6');
      setDisconnectionTimeS('0.4');
    } else if (preset === 'ac') {
      setInputMode('W');
      setLoadValue('1800');
      setPhase('1-phase');
      setVoltage('230');
      setPf('0.85');
      setLengthValue('20');
      setLengthUnit('m');
      setConductor('Cu');
      setInsulation('PVC');
      setCableType('single_core');
      setInstallMethod('conduit_wall');
      setMaxVDrop('5.0');
      setDutyType('continuous');
      setParallelRuns('0');
      setProspectiveFaultKA('6');
      setEarthFaultKA('6');
      setDisconnectionTimeS('0.4');
    } else if (preset === 'motor') {
      setInputMode('kW');
      setLoadValue('7.5');
      setPhase('3-phase');
      setVoltage('415');
      setPf('0.85');
      setLengthValue('35');
      setLengthUnit('m');
      setConductor('Cu');
      setInsulation('XLPE');
      setCableType('multi_core');
      setInstallMethod('tray_perforated');
      setMaxVDrop('5.0');
      setDutyType('motor');
      setParallelRuns('0');
      setProspectiveFaultKA('10');
      setEarthFaultKA('10');
      setDisconnectionTimeS('0.2');
    } else if (preset === 'pump') {
      setInputMode('W');
      setLoadValue('1492');
      setPhase('1-phase');
      setVoltage('230');
      setPf('0.82');
      setLengthValue('40');
      setLengthUnit('m');
      setConductor('Cu');
      setInsulation('PVC');
      setCableType('multi_core');
      setInstallMethod('conduit_wall');
      setMaxVDrop('5.0');
      setDutyType('motor');
      setParallelRuns('0');
      setProspectiveFaultKA('6');
      setEarthFaultKA('6');
      setDisconnectionTimeS('0.4');
    } else {
      setInputMode('kW');
      setLoadValue('200');
      setPhase('3-phase');
      setVoltage('415');
      setPf('0.85');
      setLengthValue('30');
      setLengthUnit('m');
      setConductor('Cu');
      setInsulation('XLPE');
      setCableType('single_core');
      setInstallMethod('tray_perforated');
      setMaxVDrop('5.0');
      setDutyType('continuous');
      setParallelRuns('0');
      setProspectiveFaultKA('15');
      setEarthFaultKA('15');
      setDisconnectionTimeS('0.2');
    }
  };

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const lv = parseFloat(loadValue);
    const v = parseFloat(voltage);
    const p = parseFloat(pf);
    const len = parseFloat(lengthValue);
    const amb = parseFloat(ambientTempC);
    const kg = parseFloat(groupingDerating);
    const mv = parseFloat(maxVDrop);
    const runs = parseInt(parallelRuns, 10) || 0;
    const ik = prospectiveFaultKA.trim() === '' ? null : parseFloat(prospectiveFaultKA);
    const ifault = earthFaultKA.trim() === '' ? null : parseFloat(earthFaultKA);
    const tdisc = parseFloat(disconnectionTimeS);

    if (isNaN(lv) || lv <= 0) {
      setResultOrClearError('Enter a valid load value (W, kW, or Amp).');
      return;
    }
    if (isNaN(v) || v <= 0) {
      setResultOrClearError('Enter a valid supply voltage (e.g. 230V, 400V, or 415V).');
      return;
    }
    if (isNaN(p) || p <= 0 || p > 1) {
      setResultOrClearError('Power factor must be between 0.1 and 1.0.');
      return;
    }
    if (isNaN(len) || len <= 0) {
      setResultOrClearError('Enter a valid one-way cable length.');
      return;
    }
    if (isNaN(amb) || amb < 5 || amb >= (insulation === 'XLPE' ? 90 : 70)) {
      setResultOrClearError('Ambient temperature must be below the cable insulation rating.');
      return;
    }
    if (isNaN(tdisc) || tdisc <= 0 || tdisc > 5) {
      setResultOrClearError('Disconnection time must be between 0.01 s and 5.0 s.');
      return;
    }

    const oneWayLengthM =
      Math.round((lengthUnit === 'ft' ? len * 0.3048 : len) * 100) / 100;
    setErrorMsg(null);

    runDesign(
      {
        checkMode,
        manualCheckSizeMm2: parseFloat(manualCheckSizeMm2) || 2.5,
        vdTempBasis,
        inputMode,
        loadValue: lv,
        phase,
        voltageV: v,
        pf: p,
        oneWayLengthM,
        conductor,
        insulation,
        cableType,
        construction,
        installMethod,
        ambientTempC: amb,
        groupingFactor: isNaN(kg) ? 1.0 : kg,
        parallelRuns: runs,
        maxVDropPercent: isNaN(mv) ? 5.0 : mv,
        dutyType,
        circuitPurpose,
        prospectiveFaultKA: ik !== null && !isNaN(ik) && ik > 0 ? ik : null,
        earthFaultKA: ifault !== null && !isNaN(ifault) && ifault > 0 ? ifault : null,
        disconnectionTimeS: tdisc,
        eccMaterial,
        eccMechanicallyProtected: true,
        siteDataConfirmed,
      },
      true
    );
    scrollToResult();
  };

  const setResultOrClearError = (msg: string) => {
    setErrorMsg(msg);
    setReport(null);
  };

  const handleReset = () => {
    setCheckMode('auto');
    setManualCheckSizeMm2('2.5');
    setVdTempBasis('operating_hot');
    setCircuitPurpose('general');
    setInputMode('kW');
    setLoadValue('');
    setPhase('3-phase');
    setVoltage('400');
    setPf('0.85');
    setLengthValue('30');
    setLengthUnit('m');
    setConductor('Cu');
    setInsulation('XLPE');
    setCableType('single_core');
    setConstruction('auto');
    setInstallMethod('tray_perforated');
    setAmbientTempC('35');
    setGroupingDerating('1.00');
    setParallelRuns('0');
    setMaxVDrop('5.0');
    setDutyType('continuous');
    setProspectiveFaultKA('');
    setEarthFaultKA('');
    setDisconnectionTimeS('0.4');
    setEccMaterial('Cu');
    setSiteDataConfirmed(false);
    setReport(null);
    setErrorMsg(null);
  };

  const statusVariant = (status: CableAuditReport['verificationStatus']): 'pass' | 'warn' | 'fail' => {
    if (status === 'PASS') return 'pass';
    if (status === 'FAIL') return 'fail';
    return 'warn';
  };

  return (
    <CalculatorShell
      pageId="cable"
      iconName="Cable"
      title="Cable & Wire Sizing Calculator (rm / re & mm²)"
      description="IEC 60364 / Bangladesh-aligned Cu & Al cable sizing with breaker coordination, parallel runs, adiabatic ECC, voltage drop, and short-circuit checks."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
    >
      {/* Calculation Mode: Auto-Select vs Check This Cable Size */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setCheckMode('auto');
            setErrorMsg(null);
          }}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            checkMode === 'auto'
              ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
          }`}
        >
          1. Auto-Select Cable Size
        </button>
        <button
          type="button"
          onClick={() => {
            setCheckMode('manual_check');
            setErrorMsg(null);
          }}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            checkMode === 'manual_check'
              ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
          }`}
        >
          2. Check This Cable Size
        </button>
      </div>

      {/* Circuit Purpose & Minimum Size Presets */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Circuit Purpose:
        </span>
        {(
          [
            { id: 'general', label: 'Main / Sub-Main Feeder' },
            { id: 'lighting', label: 'Lighting (min 1.5 re)' },
            { id: 'socket_13a', label: '13A Socket (min 2.5 re)' },
            { id: 'socket_15a', label: '15A Socket (4 / 6 rm)' },
            { id: 'ac', label: 'AC (1.5 Ton)' },
            { id: 'motor', label: 'Motor (10 HP)' },
            { id: 'pump', label: 'Pump (2 HP)' },
          ] as { id: CableCircuitPurpose; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => applyQuickPreset(tab.id)}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
              circuitPurpose === tab.id
                ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Input Card */}
      <form
        onSubmit={handleCalculate}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
      >
        {checkMode === 'manual_check' && (
          <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label
                htmlFor="cable-manual-size"
                className="block text-xs font-bold text-amber-950 dark:text-amber-200 mb-1.5"
              >
                Cable Size to Check (mm²)
              </label>
              <select
                id="cable-manual-size"
                value={manualCheckSizeMm2}
                onChange={(e) => setManualCheckSizeMm2(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-400 dark:border-amber-600 text-sm font-mono-num font-bold text-slate-900 dark:text-slate-100"
              >
                {STANDARD_CABLE_SIZES_MM2.map((sz) => (
                  <option key={sz} value={String(sz)}>
                    {formatCableSizeBd(sz, construction)}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              Checks exact Voltage Drop (V &amp; %), derated ampacity (I_z), and I_b ≤ I_n ≤ I_z coordination for your chosen cable size.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Load Input + Unit Toggle */}
          <div>
            <label
              htmlFor="cable-load"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Load Value
            </label>
            <div className="flex gap-1.5">
              <input
                id="cable-load"
                type="number"
                step="any"
                value={loadValue}
                onChange={(e) => setLoadValue(e.target.value)}
                placeholder="e.g. 200"
                className="flex-1 min-w-0 h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <select
                aria-label="Load input unit"
                value={inputMode}
                onChange={(e) => setInputMode(e.target.value as 'W' | 'kW' | 'A')}
                className="h-12 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100 shrink-0"
              >
                <option value="W">W</option>
                <option value="kW">kW</option>
                <option value="A">Amp (A)</option>
              </select>
            </div>
          </div>

          {/* Phase & System Voltage Quick Selector (230V 1Φ / 400V 3Φ / 415V 3Φ) */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Phase &amp; Nominal System
            </label>
            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {(
                [
                  { label: '1Φ 230V', ph: '1-phase' as PhaseType, v: '230' },
                  { label: '3Φ 415V', ph: '3-phase' as PhaseType, v: '415' },
                  { label: '3Φ 400V', ph: '3-phase' as PhaseType, v: '400' },
                ] as const
              ).map((opt) => {
                const active = phase === opt.ph && voltage === opt.v;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setPhase(opt.ph);
                      setVoltage(opt.v);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-bold font-mono-num cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conductor Material & Insulation */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Conductor &amp; Insulation
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Conductor material"
                value={conductor}
                onChange={(e) => setConductor(e.target.value as ConductorType)}
                className="min-w-0 w-full h-12 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="Cu">Copper (Cu)</option>
                <option value="Al">Aluminium (Al)</option>
              </select>
              <select
                aria-label="Insulation type"
                value={insulation}
                onChange={(e) => setInsulation(e.target.value as CableInsulationType)}
                className="min-w-0 w-full h-12 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="XLPE">XLPE (90°C)</option>
                <option value="PVC">PVC (70°C)</option>
              </select>
            </div>
          </div>

          {/* Supply Voltage (Editable) */}
          <div className="min-w-0">
            <label
              htmlFor="cable-voltage"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Supply Voltage (V) — {phase === '1-phase' ? 'Single-Phase' : 'Three-Phase'}
            </label>
            <input
              id="cable-voltage"
              type="number"
              value={voltage}
              onChange={(e) => setVoltage(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* One-Way Cable Length + m/ft */}
          <div className="min-w-0">
            <label
              htmlFor="cable-length"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              One-Way Cable Length
            </label>
            <div className="flex gap-1.5">
              <input
                id="cable-length"
                type="number"
                step="any"
                value={lengthValue}
                onChange={(e) => setLengthValue(e.target.value)}
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
              <select
                aria-label="Length unit"
                value={lengthUnit}
                onChange={(e) => setLengthUnit(e.target.value as 'm' | 'ft')}
                className="h-11 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100 shrink-0"
              >
                <option value="m">Meters (m)</option>
                <option value="ft">Feet (ft)</option>
              </select>
            </div>
          </div>

          {/* Power Factor */}
          <div>
            <label
              htmlFor="cable-pf"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Power Factor (PF)
            </label>
            <input
              id="cable-pf"
              type="number"
              step="0.01"
              min="0.1"
              max="1"
              value={pf}
              onChange={(e) => setPf(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Cable Type & rm/re Construction */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Cable Type &amp; Stranding (re / rm)
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Cable type"
                value={cableType}
                onChange={(e) => setCableType(e.target.value as CableTypeMode)}
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="single_core">Single-Core (1C)</option>
                <option value="multi_core">Multi-Core (MC)</option>
              </select>
              <select
                aria-label="Conductor stranding notation"
                value={construction}
                onChange={(e) =>
                  setConstruction(e.target.value as CableConstructionCode)
                }
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                <option value="auto">Auto (re / rm)</option>
                <option value="rm">rm (Stranded)</option>
                <option value="re">re (Solid ≤10)</option>
              </select>
            </div>
          </div>

          {/* Installation Method */}
          <div className="min-w-0">
            <label
              htmlFor="cable-install"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Installation Method
            </label>
            <select
              id="cable-install"
              value={installMethod}
              onChange={(e) =>
                setInstallMethod(e.target.value as CableInstallMethodCode)
              }
              className="min-w-0 w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="tray_perforated">Perforated Tray / Free Air (Method E/F)</option>
              <option value="clipped_direct">Clipped Direct to Wall (Method C)</option>
              <option value="conduit_wall">Enclosed Conduit / Pipe (Method B)</option>
              <option value="buried_ground">Direct Buried / Trench (Method D)</option>
            </select>
          </div>

          {/* Ambient Temp & Grouping Factor */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Ambient Temp (°C) &amp; Grouping (k_g)
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Ambient temperature"
                value={ambientTempC}
                onChange={(e) => setAmbientTempC(e.target.value)}
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              >
                {[25, 30, 35, 40, 45, 50].map((t) => (
                  <option key={t} value={String(t)}>
                    {t}°C Ambient
                  </option>
                ))}
              </select>
              <select
                aria-label="Circuit grouping factor"
                value={groupingDerating}
                onChange={(e) => setGroupingDerating(e.target.value)}
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              >
                {GROUPING_DERATING_TABLE.map((g) => (
                  <option key={g.circuits} value={g.factor.toFixed(2)}>
                    {g.circuits} Ckt (k_g={g.factor.toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Parallel Runs & Load Duty */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Parallel Runs &amp; Breaker Duty
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Parallel cable runs"
                value={parallelRuns}
                onChange={(e) => setParallelRuns(e.target.value)}
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              >
                <option value="0">Auto Runs</option>
                {[1, 2, 3, 4, 5, 6].map((r) => (
                  <option key={r} value={String(r)}>
                    {r} Run{r > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
              <select
                aria-label="Load duty type"
                value={dutyType}
                onChange={(e) => setDutyType(e.target.value as CableDutyType)}
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="continuous">Continuous (1.05×)</option>
                <option value="non_continuous">Non-Cont. (1.00×)</option>
                <option value="motor">Motor Duty (1.25×)</option>
              </select>
            </div>
          </div>

          {/* Voltage Drop Limit & Resistance Temp Basis */}
          <div className="min-w-0">
            <label
              htmlFor="cable-vdrop"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Max Voltage Drop (%) &amp; Resistance Basis
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                id="cable-vdrop"
                value={maxVDrop}
                onChange={(e) => setMaxVDrop(e.target.value)}
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              >
                <option value="2.5">2.5% (Strict)</option>
                <option value="3.0">3.0% (Lighting)</option>
                <option value="5.0">5.0% (Power)</option>
              </select>
              <select
                aria-label="Voltage drop temperature resistance basis"
                value={vdTempBasis}
                onChange={(e) => setVdTempBasis(e.target.value as VoltageDropTempBasis)}
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="operating_hot">Hot (70/90°C)</option>
                <option value="cold_20c">Cold 20°C (ρ=0.0175)</option>
              </select>
            </div>
          </div>

          {/* Short-Circuit & ECC Fault Parameters */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Fault Current Ik / If (kA) &amp; Clearing t (s)
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              <input
                aria-label="Prospective short-circuit fault current kA"
                type="number"
                step="any"
                value={prospectiveFaultKA}
                onChange={(e) => setProspectiveFaultKA(e.target.value)}
                placeholder="Ik kA"
                title="Prospective 3-phase / line fault current (kA). Leave empty if unknown."
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
              <input
                aria-label="Earth fault current kA"
                type="number"
                step="any"
                value={earthFaultKA}
                onChange={(e) => setEarthFaultKA(e.target.value)}
                placeholder="If kA"
                title="Prospective earth-fault current (kA) for ECC adiabatic S = I√t/k."
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
              <input
                aria-label="Protective device disconnection time seconds"
                type="number"
                step="0.05"
                value={disconnectionTimeS}
                onChange={(e) => setDisconnectionTimeS(e.target.value)}
                placeholder="t (s)"
                title="Protective device disconnection time in seconds (e.g. 0.2s or 0.4s)"
                className="min-w-0 w-full h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* ECC Material & Site Confirmation Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              ECC / PE Conductor:
            </span>
            <select
              aria-label="ECC conductor material"
              value={eccMaterial}
              onChange={(e) => setEccMaterial(e.target.value as ConductorType)}
              className="h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100"
            >
              <option value="Cu">Copper (Cu)</option>
              <option value="Al">Aluminium (Al)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={siteDataConfirmed}
              onChange={(e) => setSiteDataConfirmed(e.target.checked)}
              className="w-4 h-4 rounded accent-[#0B1F3A] dark:accent-amber-500"
            />
            <span className="font-medium">
              Site fault level &amp; manufacturer datasheet confirmed (uncheck for PRELIMINARY status)
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Calculator className="w-5 h-5" />
            <span>{checkMode === 'manual_check' ? 'Check This Cable Size' : 'Calculate Cable Size'}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {report && (
        <div ref={resultRef}>
          <ResultCard
            calculatorId="cable"
            calculatorTitle={`Audited Cable & Wire Sizing (${report.phaseSystemLabel})`}
            defaultProjectName={`Cable ${report.cable.parallelRuns}×${report.cable.sizeDisplayPerRun} ${report.input.conductor} (${report.loadCurrentA}A)`}
            primaryLabel={`Recommended Cable Arrangement (${report.cable.parallelRuns} Run${report.cable.parallelRuns > 1 ? 's' : ''}/Phase · ${report.input.conductor} ${report.input.insulation})`}
            primaryAnswer={`${report.cable.parallelRuns} × ${report.cable.sizeDisplayPerRun} ${report.input.conductor} ${report.input.insulation}`}
            statusBadge={{
              text: `${report.verificationStatus} · ΔV ${report.voltageDrop.dropPercent}%`,
              variant: statusVariant(report.verificationStatus),
            }}
            metrics={[
              { label: 'Load Current (IB)', value: `${report.loadCurrentA} A` },
              {
                label: 'Breaker Frame / Trip Ir',
                value: `${report.breaker.frameRatingA} A / Ir ${report.breaker.tripSettingIrA} A`,
              },
              {
                label: 'Total Derated Ampacity (Iz)',
                value: `${report.cable.totalDeratedAmpacityA} A`,
              },
              {
                label: 'ECC / PE per Run',
                value: `${report.ecc.selectedSizePerRunDisplay} ${report.ecc.material}`,
              },
            ]}
            formulaUsed=""
            steps={[]}
            recommendationEn={report.recommendationEn}
            recommendationBn={report.recommendationBn}
            inputsRecord={{
              circuitPurpose,
              inputMode,
              loadValue,
              phase,
              voltage,
              pf,
              lengthValue,
              lengthUnit,
              conductor,
              insulation,
              cableType,
              installMethod,
              ambientTempC,
              groupingDerating,
              parallelRuns,
              prospectiveFaultKA,
              earthFaultKA,
              disconnectionTimeS,
            }}
            onSaveProject={onSaveProject}
            extraContent={<CableReportView report={report} />}
          />
        </div>
      )}

      {/* Bangladesh Standard Cable Colour Code Strip */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
        <div>
          <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
            Bangladesh Standard Cable Colour Code
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Standard phase, neutral &amp; earth identification used across Bangladesh installations.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {BD_CABLE_COLOUR_CODES.map((c) => (
            <div
              key={c.role}
              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
            >
              <span
                className="w-4 h-4 rounded-full shrink-0 border border-slate-300 dark:border-slate-600"
                style={{ backgroundColor: c.hex }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                  {c.role}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {c.colour}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Standard Cable Reference Table with rm / re & mm² */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white mb-1">
          IEC / BD Cable Reference Table — rm / re &amp; mm² (30°C Base, Perforated Tray)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
          <strong>re</strong> = Solid round conductor · <strong>rm</strong> = Stranded round conductor. Base capacities shown before ambient, installation &amp; grouping derating; verify exact values from <strong>BRB, BBS, Paradise</strong> datasheets.
        </p>
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-semibold">Cable Size (rm/re · mm²)</th>
                <th className="py-2 px-2 font-semibold text-right">Cu XLPE (A)</th>
                <th className="py-2 px-2 font-semibold text-right">Cu PVC (A)</th>
                <th className="py-2 px-2 font-semibold text-right">Al XLPE (A)</th>
                <th className="py-2 px-2 font-semibold text-right">Al PVC (A)</th>
                <th className="py-2 pl-2 font-semibold text-right">Cu R₂₀ (Ω/km)</th>
              </tr>
            </thead>
            <tbody>
              {IEC_CABLE_REFERENCE_TABLE.map((row) => {
                const isSelected = report?.cable.sizeMm2PerRun === row.sizeMm2;
                return (
                  <tr
                    key={row.sizeMm2}
                    className={`border-b border-slate-100 dark:border-slate-800 font-mono-num ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 font-bold text-emerald-900 dark:text-emerald-200'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {formatCableSizeBd(row.sizeMm2, construction)}
                    </td>
                    <td className="py-2 px-2 text-right">{row.cuXlpeA} A</td>
                    <td className="py-2 px-2 text-right">{row.cuPvcA} A</td>
                    <td className="py-2 px-2 text-right">{row.alXlpeA} A</td>
                    <td className="py-2 px-2 text-right">{row.alPvcA} A</td>
                    <td className="py-2 pl-2 text-right">{row.cuR20OhmPerKm}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </CalculatorShell>
  );
}
