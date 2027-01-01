import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  GitBranch,
  Play,
  Radio,
  RotateCcw,
  Sliders,
  Thermometer,
  Zap,
} from 'lucide-react';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';
import { LogicGateLadderModule } from '../components/LogicGateLadderModule';
import { RelayLogicSimulatorModule } from '../components/RelayLogicSimulatorModule';
import { VfdQuickStartModule } from '../components/VfdQuickStartModule';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  AnalogSignalType,
  AutomationSubModule,
  calculateAnalogScaling,
  calculateModbusScada,
  calculatePidTuning,
  calculatePlcSystem,
  calculateVfdSizing,
  evaluateLadderLogic,
  LadderInputsState,
  LadderOutputsState,
  LadderPresetId,
  PidControllerMode,
  PlcRawRangeId,
  pt100OhmToTemp,
  pt100TempToOhm,
} from '../utils/automationEngine';

interface IndustrialAutomationPageProps {
  activeSubModule: AutomationSubModule;
  onSelectSubModule: (sub: AutomationSubModule) => void;
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

export const AUTOMATION_SUB_MODULES: {
  id: AutomationSubModule;
  label: string;
  shortLabel: string;
  desc: string;
  iconName: string;
}[] = [
  {
    id: 'plc',
    label: 'PLC & Ladder Logic',
    shortLabel: 'PLC & Ladder',
    desc: 'I/O & 24V SMPS sizing, scan time & live ladder simulator',
    iconName: 'Cpu',
  },
  {
    id: 'vfd_quickstart',
    label: 'VFD Quick Start',
    shortLabel: 'VFD Quick Start',
    desc: 'Load-profile commissioning: V/f curve, ramp times & parameters',
    iconName: 'Zap',
  },
  {
    id: 'vfd',
    label: 'VFD Drive Sizing',
    shortLabel: 'VFD Drive',
    desc: 'Affinity cube-law savings, derating, DC bus & braking resistor',
    iconName: 'Sliders',
  },
  {
    id: 'scada',
    label: 'SCADA & 4–20 mA',
    shortLabel: 'SCADA / 4-20mA',
    desc: 'Analog scaling, loop power budget, Modbus RTU & historian',
    iconName: 'Radio',
  },
  {
    id: 'relay',
    label: 'Relay Control Logic',
    shortLabel: 'Relay Logic',
    desc: 'IEC ladder simulations with PB latching, traffic light, ATS & logic gates',
    iconName: 'GitBranch',
  },
  {
    id: 'pid',
    label: 'PID & Sensors',
    shortLabel: 'PID & PT100',
    desc: 'Ziegler-Nichols PID tuning & IEC 60751 RTD PT100 converter',
    iconName: 'Activity',
  },
];

const INITIAL_LADDER_INPUTS: LadderInputsState = {
  startPb: false,
  startRevPb: false,
  stopPbNc: true,
  eStopNc: true,
  overloadNc: true,
  lowSensor: false,
  highSensor: false,
  timerElapsedSec: 0,
  timerPresetSec: 5,
};

const INITIAL_LADDER_OUTPUTS: LadderOutputsState = {
  mainCoil: false,
  auxCoil1: false,
  auxCoil2: false,
  faultLight: false,
  timerDone: false,
  statusText: 'STOPPED — Press Start PB (I0.0) to energize Q0.0',
};

const inputCls =
  'w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
const labelCls = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5';

function RungContact({
  tag,
  label,
  nc = false,
  active,
}: {
  tag: string;
  label: string;
  nc?: boolean;
  active: boolean;
}) {
  return (
    <div className="flex flex-col items-center shrink-0">
      <span className="text-[10px] font-mono-num font-bold text-slate-400">{tag}</span>
      <span
        className={`px-2 py-1 rounded-md font-mono-num text-xs font-extrabold border transition-colors ${
          active
            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
            : 'bg-slate-800 border-slate-600 text-slate-400'
        }`}
      >
        {nc ? '|/|' : '| |'}
      </span>
      <span className="text-[10px] text-slate-300 mt-0.5 whitespace-nowrap">{label}</span>
    </div>
  );
}

function RungCoil({ tag, label, active, fault = false }: { tag: string; label: string; active: boolean; fault?: boolean }) {
  return (
    <div className="flex flex-col items-center shrink-0 ml-auto">
      <span className="text-[10px] font-mono-num font-bold text-slate-400">{tag}</span>
      <span
        className={`px-2.5 py-1 rounded-md font-mono-num text-xs font-extrabold border transition-colors ${
          active
            ? fault
              ? 'bg-red-500/25 border-red-400 text-red-300'
              : 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.35)]'
            : 'bg-slate-800 border-slate-600 text-slate-400'
        }`}
      >
        ( {active ? 'ON' : '  '} )
      </span>
      <span className="text-[10px] text-slate-300 mt-0.5 whitespace-nowrap">{label}</span>
    </div>
  );
}

export function IndustrialAutomationPage({
  activeSubModule,
  onSelectSubModule,
  isFavourite,
  onToggleFavourite,
  onSaveProject,
}: IndustrialAutomationPageProps) {
  // ---------------- 1. PLC & LADDER LOGIC STATE ----------------
  const [plcDi, setPlcDi] = useState(24);
  const [plcDo, setPlcDo] = useState(16);
  const [plcAi, setPlcAi] = useState(6);
  const [plcAo, setPlcAo] = useState(2);
  const [plcSpare, setPlcSpare] = useState(20);
  const [diPerMod, setDiPerMod] = useState(16);
  const [doPerMod, setDoPerMod] = useState(16);
  const [aiPerMod, setAiPerMod] = useState(4);
  const [aoPerMod, setAoPerMod] = useState(4);
  const [cpuMa, setCpuMa] = useState(450);
  const [fieldMa, setFieldMa] = useState(1800);
  const [programSteps, setProgramSteps] = useState(4500);
  const [scanUsPerStep, setScanUsPerStep] = useState(0.4);
  const [upsMinutes, setUpsMinutes] = useState(30);

  const [ladderPreset, setLadderPreset] = useState<LadderPresetId>('dol_latch');
  const [ladderInputs, setLadderInputs] = useState<LadderInputsState>(INITIAL_LADDER_INPUTS);
  const [ladderOutputs, setLadderOutputs] = useState<LadderOutputsState>(INITIAL_LADDER_OUTPUTS);

  // Run ladder scan cycle whenever inputs or preset change
  const runLadderScan = (nextInputs: LadderInputsState, presetOverride?: LadderPresetId) => {
    const p = presetOverride ?? ladderPreset;
    setLadderInputs(nextInputs);
    setLadderOutputs((prev) => evaluateLadderLogic(p, nextInputs, prev));
  };

  const handleSelectLadderPreset = (preset: LadderPresetId) => {
    setLadderPreset(preset);
    const resetIn: LadderInputsState = { ...INITIAL_LADDER_INPUTS, timerPresetSec: ladderInputs.timerPresetSec };
    setLadderInputs(resetIn);
    setLadderOutputs(evaluateLadderLogic(preset, resetIn, INITIAL_LADDER_OUTPUTS));
  };

  // Momentary push-button pulse (latches coil cleanly like a real field PB)
  const triggerMomentaryButton = (field: 'startPb' | 'startRevPb') => {
    const pressed: LadderInputsState = { ...ladderInputs, [field]: true };
    const afterPress = evaluateLadderLogic(ladderPreset, pressed, ladderOutputs);
    const released: LadderInputsState = { ...pressed, [field]: false };
    const afterRelease = evaluateLadderLogic(ladderPreset, released, afterPress);
    setLadderInputs(released);
    setLadderOutputs(afterRelease);
  };

  // Real-time Star-Delta TON timer tick (200 ms step)
  useEffect(() => {
    if (ladderPreset !== 'star_delta' || !ladderOutputs.mainCoil || ladderOutputs.timerDone) {
      return;
    }
    const timer = window.setInterval(() => {
      setLadderInputs((prevIn) => {
        const nextElapsed = Math.min(prevIn.timerPresetSec, +(prevIn.timerElapsedSec + 0.2).toFixed(1));
        const nextIn = { ...prevIn, timerElapsedSec: nextElapsed };
        setLadderOutputs((prevOut) => evaluateLadderLogic('star_delta', nextIn, prevOut));
        return nextIn;
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [ladderPreset, ladderOutputs.mainCoil, ladderOutputs.timerDone]);

  // Reset Star-Delta elapsed time when motor stops
  useEffect(() => {
    if (ladderPreset === 'star_delta' && !ladderOutputs.mainCoil && ladderInputs.timerElapsedSec > 0) {
      setLadderInputs((prev) => ({ ...prev, timerElapsedSec: 0 }));
    }
  }, [ladderPreset, ladderOutputs.mainCoil, ladderInputs.timerElapsedSec]);

  const plcResult = useMemo(
    () =>
      calculatePlcSystem({
        diCount: plcDi,
        doCount: plcDo,
        aiCount: plcAi,
        aoCount: plcAo,
        sparePercent: plcSpare,
        diPerModule: diPerMod,
        doPerModule: doPerMod,
        aiPerModule: aiPerMod,
        aoPerModule: aoPerMod,
        cpuCurrentMa: cpuMa,
        fieldLoadCurrentMa: fieldMa,
        programSteps,
        scanUsPerStep,
        upsBackupMinutes: upsMinutes,
      }),
    [plcDi, plcDo, plcAi, plcAo, plcSpare, diPerMod, doPerMod, aiPerMod, aoPerMod, cpuMa, fieldMa, programSteps, scanUsPerStep, upsMinutes]
  );

  // ---------------- 2. VFD DRIVE SIZING STATE ----------------
  const [vfdKw, setVfdKw] = useState(15);
  const [vfdVoltage, setVfdVoltage] = useState(415);
  const [vfdRatedHz, setVfdRatedHz] = useState(50);
  const [vfdOpHz, setVfdOpHz] = useState(40);
  const [vfdPoles, setVfdPoles] = useState<2 | 4 | 6 | 8>(4);
  const [vfdSlip, setVfdSlip] = useState(3);
  const [vfdEff, setVfdEff] = useState(91);
  const [vfdPf, setVfdPf] = useState(0.85);
  const [vfdTorque, setVfdTorque] = useState<'variable' | 'constant'>('variable');
  const [vfdDuty, setVfdDuty] = useState<'normal_110' | 'heavy_150'>('normal_110');
  const [vfdTempC, setVfdTempC] = useState(40);
  const [vfdCarrierKhz, setVfdCarrierKhz] = useState(4);
  const [vfdBrakeDuty, setVfdBrakeDuty] = useState(10);

  const vfdResult = useMemo(
    () =>
      calculateVfdSizing({
        motorPowerKw: vfdKw,
        voltageV: vfdVoltage,
        ratedFreqHz: vfdRatedHz,
        operatingFreqHz: vfdOpHz,
        poles: vfdPoles,
        slipPercent: vfdSlip,
        efficiencyPercent: vfdEff,
        powerFactor: vfdPf,
        torqueType: vfdTorque,
        dutyClass: vfdDuty,
        ambientTempC: vfdTempC,
        carrierFreqKhz: vfdCarrierKhz,
        brakingDutyPercent: vfdBrakeDuty,
      }),
    [vfdKw, vfdVoltage, vfdRatedHz, vfdOpHz, vfdPoles, vfdSlip, vfdEff, vfdPf, vfdTorque, vfdDuty, vfdTempC, vfdCarrierKhz, vfdBrakeDuty]
  );

  // ---------------- 3. SCADA & 4-20mA STATE ----------------
  const [sigType, setSigType] = useState<AnalogSignalType>('4_20ma');
  const [measuredSig, setMeasuredSig] = useState(12);
  const [engMin, setEngMin] = useState(0);
  const [engMax, setEngMax] = useState(10);
  const [engUnit, setEngUnit] = useState('bar');
  const [plcRange, setPlcRange] = useState<PlcRawRangeId>('siemens_27648');
  const [loopSupplyV, setLoopSupplyV] = useState(24);
  const [txMinV, setTxMinV] = useState(12);
  const [plcInputOhm, setPlcInputOhm] = useState(250);
  const [cableLoopOhm, setCableLoopOhm] = useState(45);

  const [baudRate, setBaudRate] = useState<9600 | 19200 | 38400 | 57600 | 115200>(9600);
  const [slaveCount, setSlaveCount] = useState(16);
  const [regsPerSlave, setRegsPerSlave] = useState(20);
  const [turnaroundMs, setTurnaroundMs] = useState(20);
  const [scadaTags, setScadaTags] = useState(500);
  const [logIntervalSec, setLogIntervalSec] = useState(5);
  const [retentionDays, setRetentionDays] = useState(365);

  const analogResult = useMemo(
    () =>
      calculateAnalogScaling({
        signalType: sigType,
        measuredSignal: measuredSig,
        engMin,
        engMax,
        engUnit: engUnit.trim() || 'units',
        plcRange,
        loopSupplyV,
        transmitterMinV: txMinV,
        plcInputOhm,
        cableLoopOhm,
      }),
    [sigType, measuredSig, engMin, engMax, engUnit, plcRange, loopSupplyV, txMinV, plcInputOhm, cableLoopOhm]
  );

  const modbusResult = useMemo(
    () =>
      calculateModbusScada({
        baudRate,
        slaveCount,
        registersPerSlave: regsPerSlave,
        turnaroundMs,
        scadaTags,
        logIntervalSec,
        retentionDays,
      }),
    [baudRate, slaveCount, regsPerSlave, turnaroundMs, scadaTags, logIntervalSec, retentionDays]
  );

  // ---------------- 4. PID TUNING & RTD PT100 STATE ----------------
  const [pidMode, setPidMode] = useState<PidControllerMode>('PID');
  const [pidK, setPidK] = useState(1.8);
  const [pidL, setPidL] = useState(4);
  const [pidT, setPidT] = useState(25);

  const [pt100Mode, setPt100Mode] = useState<'temp_to_ohm' | 'ohm_to_temp'>('temp_to_ohm');
  const [pt100TempInput, setPt100TempInput] = useState(100);
  const [pt100OhmInput, setPt100OhmInput] = useState(138.51);
  const [pt100LeadOhm, setPt100LeadOhm] = useState(0.5);

  const pidResult = useMemo(
    () =>
      calculatePidTuning({
        processGainK: pidK,
        deadTimeSecL: pidL,
        timeConstantSecT: pidT,
        mode: pidMode,
      }),
    [pidK, pidL, pidT, pidMode]
  );

  const pt100ConvertedOhm = useMemo(() => pt100TempToOhm(pt100TempInput), [pt100TempInput]);
  const pt100ConvertedTemp = useMemo(() => pt100OhmToTemp(pt100OhmInput), [pt100OhmInput]);
  const twoWireTempErrorC = useMemo(() => {
    // 2-wire adds 2 * leadOhm to sensor resistance (~0.385 ohm/°C near 0-100°C)
    const baseOhm = pt100Mode === 'temp_to_ohm' ? pt100ConvertedOhm : pt100OhmInput;
    const baseTemp = pt100Mode === 'temp_to_ohm' ? pt100TempInput : pt100ConvertedTemp;
    return pt100OhmToTemp(baseOhm + pt100LeadOhm * 2) - baseTemp;
  }, [pt100Mode, pt100ConvertedOhm, pt100OhmInput, pt100TempInput, pt100ConvertedTemp, pt100LeadOhm]);

  const signalBoundsMap: Record<AnalogSignalType, { min: number; max: number; step: number; unit: string }> = {
    '4_20ma': { min: 0, max: 22, step: 0.1, unit: 'mA' },
    '0_20ma': { min: 0, max: 22, step: 0.1, unit: 'mA' },
    '0_10v': { min: 0, max: 11, step: 0.1, unit: 'V' },
    '1_5v': { min: 0, max: 6, step: 0.05, unit: 'V' },
  };

  const sigBounds = signalBoundsMap[sigType];

  const handleSigTypeChange = (next: AnalogSignalType) => {
    setSigType(next);
    if (next === '4_20ma') setMeasuredSig(12);
    else if (next === '0_20ma') setMeasuredSig(10);
    else if (next === '0_10v') setMeasuredSig(5);
    else setMeasuredSig(3);
  };

  return (
    <CalculatorShell
      pageId="automation"
      iconName="Cpu"
      title="Industrial Automation & Real Control Logic"
      description="PLC I/O & live ladder logic simulator, VFD quick start commissioning by load profile, VFD drive sizing, SCADA 4–20 mA & Modbus RTU, relay control logic, and PID / RTD PT100 tools."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      showUnitConverter={false}
    >
      {/* Sub-Menu Module Navigation Bar */}
      <div
        role="tablist"
        aria-label="Industrial Automation Sub-Modules"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {AUTOMATION_SUB_MODULES.map((tab) => {
          const active = activeSubModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectSubModule(tab.id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                active
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400/70'
              }`}
            >
              {tab.id === 'plc' && <Cpu className="w-4 h-4 shrink-0" />}
              {tab.id === 'vfd_quickstart' && <Zap className="w-4 h-4 shrink-0" />}
              {tab.id === 'vfd' && <Sliders className="w-4 h-4 shrink-0" />}
              {tab.id === 'scada' && <Radio className="w-4 h-4 shrink-0" />}
              {tab.id === 'relay' && <GitBranch className="w-4 h-4 shrink-0" />}
              {tab.id === 'pid' && <Activity className="w-4 h-4 shrink-0" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* SUB-MODULE: VFD QUICK START (MOTOR LOAD PROFILE COMMISSIONING)       */}
      {/* ==================================================================== */}
      {activeSubModule === 'vfd_quickstart' && (
        <VfdQuickStartModule onSaveProject={onSaveProject} />
      )}

      {/* ==================================================================== */}
      {/* SUB-MODULE 1: PLC & REAL LADDER LOGIC SIMULATOR                      */}
      {/* ==================================================================== */}
      {activeSubModule === 'plc' && (
        <div className="space-y-6">
          {/* Interactive Real Ladder Logic Simulator */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
                  <Play className="w-4 h-4 text-amber-500" />
                  <span>Live PLC Ladder Logic Simulator (IEC 61131-3)</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Test real industrial control circuits with seal-in latching, mutual interlocks, live TON timer, and safety NC loops.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectLadderPreset(ladderPreset)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 self-start cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset PLC</span>
              </button>
            </div>

            {/* Circuit Preset Selector */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {(
                [
                  { id: 'dol_latch', label: 'DOL Start/Stop Latch' },
                  { id: 'fwd_rev', label: 'Forward / Reverse Interlock' },
                  { id: 'star_delta', label: 'Star-Delta + TON Timer' },
                  { id: 'tank_level', label: 'Auto Tank Level Pump' },
                ] as { id: LadderPresetId; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectLadderPreset(p.id)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold text-left transition-colors cursor-pointer border ${
                    ladderPreset === p.id
                      ? 'bg-[#0B1F3A] text-amber-300 border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Visual Ladder Diagram Canvas */}
            <div className="rounded-xl bg-[#0B1F3A] text-slate-100 p-4 sm:p-5 space-y-4 overflow-x-auto border border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                <span className="text-[11px] font-mono-num uppercase tracking-wider text-amber-300 font-bold">
                  CPU RUN · OB1 MAIN LADDER
                </span>
                <span
                  data-testid="ladder-status-text"
                  className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                    ladderOutputs.faultLight
                      ? 'bg-red-500/20 text-red-300'
                      : ladderOutputs.mainCoil || ladderOutputs.auxCoil1
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {ladderOutputs.statusText}
                </span>
              </div>

              {/* Rung 1 */}
              <div className="min-w-[520px] space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono-num text-slate-400 w-10 shrink-0">NW1</span>
                  <div className="w-1 h-12 rounded-full bg-emerald-400 shrink-0" />
                  <div className="flex-1 flex items-center gap-2 border-t-2 border-slate-600 pt-2">
                    {ladderPreset === 'tank_level' ? (
                      <>
                        <RungContact tag="I0.3" label="Low Float" active={ladderInputs.lowSensor || ladderOutputs.mainCoil} />
                        <span className="text-slate-500 font-mono-num">──</span>
                        <RungContact tag="I0.4" label="High Float" nc active={!ladderInputs.highSensor} />
                      </>
                    ) : (
                      <>
                        <RungContact
                          tag="I0.0 / Q0.0"
                          label={ladderPreset === 'fwd_rev' ? 'FWD / Latch' : 'Start / Latch'}
                          active={ladderInputs.startPb || ladderOutputs.mainCoil}
                        />
                        <span className="text-slate-500 font-mono-num">──</span>
                        <RungContact tag="I0.2" label="Stop NC" nc active={ladderInputs.stopPbNc} />
                      </>
                    )}
                    <span className="text-slate-500 font-mono-num">──</span>
                    <RungContact tag="I0.5" label="E-Stop NC" nc active={ladderInputs.eStopNc} />
                    <span className="text-slate-500 font-mono-num">──</span>
                    <RungContact tag="I0.6" label="OLR NC" nc active={ladderInputs.overloadNc} />
                    {ladderPreset === 'fwd_rev' && (
                      <>
                        <span className="text-slate-500 font-mono-num">──</span>
                        <RungContact tag="Q0.1" label="REV Intlk" nc active={!ladderOutputs.auxCoil1} />
                      </>
                    )}
                    <span className="flex-1 border-t-2 border-dashed border-slate-600 mx-1" />
                    <RungCoil
                      tag="Q0.0"
                      label={
                        ladderPreset === 'fwd_rev'
                          ? 'FWD Cont.'
                          : ladderPreset === 'tank_level'
                          ? 'Pump Motor'
                          : 'Main Cont.'
                      }
                      active={ladderOutputs.mainCoil}
                    />
                  </div>
                  <div className="w-1 h-12 rounded-full bg-slate-500 shrink-0" />
                </div>

                {/* Rung 2 for Forward/Reverse */}
                {ladderPreset === 'fwd_rev' && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono-num text-slate-400 w-10 shrink-0">NW2</span>
                    <div className="w-1 h-12 rounded-full bg-emerald-400 shrink-0" />
                    <div className="flex-1 flex items-center gap-2 border-t-2 border-slate-600 pt-2">
                      <RungContact tag="I0.1 / Q0.1" label="REV / Latch" active={ladderInputs.startRevPb || ladderOutputs.auxCoil1} />
                      <span className="text-slate-500 font-mono-num">──</span>
                      <RungContact tag="I0.2" label="Stop NC" nc active={ladderInputs.stopPbNc} />
                      <span className="text-slate-500 font-mono-num">──</span>
                      <RungContact tag="I0.5" label="E-Stop NC" nc active={ladderInputs.eStopNc} />
                      <span className="text-slate-500 font-mono-num">──</span>
                      <RungContact tag="Q0.0" label="FWD Intlk" nc active={!ladderOutputs.mainCoil} />
                      <span className="flex-1 border-t-2 border-dashed border-slate-600 mx-1" />
                      <RungCoil tag="Q0.1" label="REV Cont." active={ladderOutputs.auxCoil1} />
                    </div>
                    <div className="w-1 h-12 rounded-full bg-slate-500 shrink-0" />
                  </div>
                )}

                {/* Rung 2 & 3 for Star-Delta TON Timer */}
                {ladderPreset === 'star_delta' && (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono-num text-slate-400 w-10 shrink-0">NW2</span>
                      <div className="w-1 h-12 rounded-full bg-emerald-400 shrink-0" />
                      <div className="flex-1 flex items-center gap-2 border-t-2 border-slate-600 pt-2">
                        <RungContact tag="Q0.0" label="Main Aux" active={ladderOutputs.mainCoil} />
                        <span className="text-slate-500 font-mono-num">──</span>
                        <div className="px-3 py-1.5 rounded-lg bg-slate-800 border border-amber-400/50 text-[11px] font-mono-num text-amber-300">
                          TON T1: {ladderInputs.timerElapsedSec.toFixed(1)}s / {ladderInputs.timerPresetSec}s
                        </div>
                        <span className="text-slate-500 font-mono-num">──</span>
                        <RungContact tag="T1.DN" label="Timer NC" nc active={!ladderOutputs.timerDone} />
                        <span className="flex-1 border-t-2 border-dashed border-slate-600 mx-1" />
                        <RungCoil tag="Q0.1" label="STAR (Y)" active={ladderOutputs.auxCoil1} />
                      </div>
                      <div className="w-1 h-12 rounded-full bg-slate-500 shrink-0" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono-num text-slate-400 w-10 shrink-0">NW3</span>
                      <div className="w-1 h-12 rounded-full bg-emerald-400 shrink-0" />
                      <div className="flex-1 flex items-center gap-2 border-t-2 border-slate-600 pt-2">
                        <RungContact tag="Q0.0" label="Main Aux" active={ladderOutputs.mainCoil} />
                        <span className="text-slate-500 font-mono-num">──</span>
                        <RungContact tag="T1.DN" label="Timer NO" active={ladderOutputs.timerDone} />
                        <span className="text-slate-500 font-mono-num">──</span>
                        <RungContact tag="Q0.1" label="Star Intlk" nc active={!ladderOutputs.auxCoil1} />
                        <span className="flex-1 border-t-2 border-dashed border-slate-600 mx-1" />
                        <RungCoil tag="Q0.2" label="DELTA (Δ)" active={ladderOutputs.auxCoil2} />
                      </div>
                      <div className="w-1 h-12 rounded-full bg-slate-500 shrink-0" />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Interactive Operator Field Controls & Live Output Indicators */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Field Inputs Panel */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Field Pushbuttons &amp; Sensors (Click to Operate)
                </h3>
                <div className="flex flex-wrap gap-2">
                  {ladderPreset !== 'tank_level' ? (
                    <>
                      <button
                        type="button"
                        data-testid="ladder-start-btn"
                        onClick={() => triggerMomentaryButton('startPb')}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                      >
                        {ladderPreset === 'fwd_rev' ? 'Start FWD (I0.0)' : 'Start PB (I0.0)'}
                      </button>

                      {ladderPreset === 'fwd_rev' && (
                        <button
                          type="button"
                          onClick={() => triggerMomentaryButton('startRevPb')}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                        >
                          Start REV (I0.1)
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const stopped = { ...ladderInputs, stopPbNc: false, timerElapsedSec: 0 };
                          const afterStop = evaluateLadderLogic(ladderPreset, stopped, ladderOutputs);
                          const released = { ...stopped, stopPbNc: true };
                          setLadderInputs(released);
                          setLadderOutputs(evaluateLadderLogic(ladderPreset, released, afterStop));
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                      >
                        Stop PB (I0.2)
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          runLadderScan({
                            ...ladderInputs,
                            lowSensor: !ladderInputs.lowSensor,
                            highSensor: !ladderInputs.lowSensor ? false : ladderInputs.highSensor,
                          })
                        }
                        className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                          ladderInputs.lowSensor
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        Low Level Float (I0.3): {ladderInputs.lowSensor ? 'LOW' : 'OK'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runLadderScan({
                            ...ladderInputs,
                            highSensor: !ladderInputs.highSensor,
                            lowSensor: !ladderInputs.highSensor ? false : ladderInputs.lowSensor,
                          })
                        }
                        className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                          ladderInputs.highSensor
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        High Level Float (I0.4): {ladderInputs.highSensor ? 'FULL' : 'BELOW'}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => runLadderScan({ ...ladderInputs, eStopNc: !ladderInputs.eStopNc })}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                      ladderInputs.eStopNc
                        ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                        : 'bg-red-600 text-white border-red-700'
                    }`}
                  >
                    E-Stop (I0.5): {ladderInputs.eStopNc ? 'Healthy (NC)' : 'PRESSED'}
                  </button>

                  <button
                    type="button"
                    onClick={() => runLadderScan({ ...ladderInputs, overloadNc: !ladderInputs.overloadNc })}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                      ladderInputs.overloadNc
                        ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                        : 'bg-amber-600 text-white border-amber-700'
                    }`}
                  >
                    OLR Trip (I0.6): {ladderInputs.overloadNc ? 'Normal' : 'TRIPPED'}
                  </button>
                </div>

                {ladderPreset === 'star_delta' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                    <label htmlFor="sd-timer" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Star-to-Delta TON Preset (sec):
                    </label>
                    <input
                      id="sd-timer"
                      type="number"
                      min={2}
                      max={15}
                      value={ladderInputs.timerPresetSec}
                      onChange={(e) =>
                        runLadderScan({
                          ...ladderInputs,
                          timerPresetSec: Math.max(2, Math.min(15, Number(e.target.value) || 5)),
                        })
                      }
                      className="w-20 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-mono-num"
                    />
                  </div>
                )}
              </div>

              {/* PLC Digital Output Status LEDs */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Live PLC Output Coils (24V DC / Relay)
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    {
                      tag: 'Q0.0',
                      label:
                        ladderPreset === 'fwd_rev'
                          ? 'Forward Contactor'
                          : ladderPreset === 'tank_level'
                          ? 'Water Pump'
                          : 'Main Contactor',
                      on: ladderOutputs.mainCoil,
                      danger: false,
                    },
                    {
                      tag: 'Q0.1',
                      label:
                        ladderPreset === 'fwd_rev'
                          ? 'Reverse Contactor'
                          : ladderPreset === 'star_delta'
                          ? 'Star (Y) Contactor'
                          : ladderPreset === 'tank_level'
                          ? 'Tank Full Indicator'
                          : 'Aux Output 1',
                      on: ladderOutputs.auxCoil1,
                      danger: false,
                    },
                    {
                      tag: 'Q0.2',
                      label: ladderPreset === 'star_delta' ? 'Delta (Δ) Contactor' : 'Aux Output 2',
                      on: ladderOutputs.auxCoil2,
                      danger: false,
                    },
                    {
                      tag: 'Q0.3',
                      label: 'Trip / Fault Beacon',
                      on: ladderOutputs.faultLight,
                      danger: true,
                    },
                  ].map((coil) => (
                    <div
                      key={coil.tag}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                        coil.on
                          ? coil.danger
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono-num font-bold text-slate-500 dark:text-slate-400">
                          {coil.tag}
                        </p>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {coil.label}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono-num font-extrabold shrink-0 ${
                          coil.on
                            ? coil.danger
                              ? 'bg-red-600 text-white'
                              : 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {coil.on ? 'ON' : 'OFF'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* PLC Hardware I/O, 24V SMPS & Scan Time Sizing */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              PLC Hardware I/O, 24V DC SMPS &amp; Scan Time Calculator
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div>
                <label className={labelCls}>Digital Inputs (DI)</label>
                <input type="number" min={0} value={plcDi} onChange={(e) => setPlcDi(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Digital Outputs (DO)</label>
                <input type="number" min={0} value={plcDo} onChange={(e) => setPlcDo(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Analog Inputs (AI)</label>
                <input type="number" min={0} value={plcAi} onChange={(e) => setPlcAi(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Analog Outputs (AO)</label>
                <input type="number" min={0} value={plcAo} onChange={(e) => setPlcAo(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Spare Capacity (%)</label>
                <input type="number" min={0} max={100} value={plcSpare} onChange={(e) => setPlcSpare(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>DI / Module (ch)</label>
                <select value={diPerMod} onChange={(e) => setDiPerMod(Number(e.target.value))} className={inputCls}>
                  <option value={8}>8-ch</option>
                  <option value={16}>16-ch</option>
                  <option value={32}>32-ch</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>DO / Module (ch)</label>
                <select value={doPerMod} onChange={(e) => setDoPerMod(Number(e.target.value))} className={inputCls}>
                  <option value={8}>8-ch</option>
                  <option value={16}>16-ch</option>
                  <option value={32}>32-ch</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>AI / Module (ch)</label>
                <select value={aiPerMod} onChange={(e) => setAiPerMod(Number(e.target.value))} className={inputCls}>
                  <option value={4}>4-ch</option>
                  <option value={8}>8-ch</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>AO / Module (ch)</label>
                <select value={aoPerMod} onChange={(e) => setAoPerMod(Number(e.target.value))} className={inputCls}>
                  <option value={2}>2-ch</option>
                  <option value={4}>4-ch</option>
                  <option value={8}>8-ch</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>CPU Load (mA @ 24V)</label>
                <input type="number" min={50} value={cpuMa} onChange={(e) => setCpuMa(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Field Relays/Sensors (mA)</label>
                <input type="number" min={0} value={fieldMa} onChange={(e) => setFieldMa(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Program Size (Steps)</label>
                <input type="number" min={100} value={programSteps} onChange={(e) => setProgramSteps(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>CPU Speed (µs/step)</label>
                <input type="number" step="0.05" min={0.05} value={scanUsPerStep} onChange={(e) => setScanUsPerStep(Math.max(0.05, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>24V UPS Backup (min)</label>
                <input type="number" min={0} value={upsMinutes} onChange={(e) => setUpsMinutes(Math.max(0, Number(e.target.value)))} className={inputCls} />
              </div>
            </div>
          </section>

          <ResultCard
            calculatorId="automation"
            calculatorTitle="PLC System & 24V DC SMPS Sizing"
            defaultProjectName={`PLC Panel (${plcResult.totalIoWithSpare} I/O)`}
            primaryLabel="Recommended 24V DC SMPS & Expansion Rack"
            primaryAnswer={`${plcResult.recommendedSmpsA} A SMPS (${plcResult.recommendedSmpsA * 24} W) · ${plcResult.totalExpansionModules} Modules`}
            statusBadge={{
              text: plcResult.estimatedScanTimeMs <= 20 ? 'FAST SCAN OK' : 'CHECK SCAN TIME',
              variant: plcResult.estimatedScanTimeMs <= 20 ? 'pass' : 'warn',
            }}
            metrics={[
              { label: 'Design I/O (+Spare)', value: `${plcResult.totalIoWithSpare} pts (${plcResult.requiredDi}DI/${plcResult.requiredDo}DO/${plcResult.requiredAi}AI/${plcResult.requiredAo}AO)` },
              { label: '24V DC Total Load', value: `${plcResult.total24vCurrentA.toFixed(2)} A (${plcResult.total24vPowerW.toFixed(1)} W)` },
              { label: 'Estimated Scan Time', value: `${plcResult.estimatedScanTimeMs.toFixed(2)} ms` },
              { label: '24V UPS Battery', value: `${plcResult.upsBatteryAh24v.toFixed(1)} Ah (${upsMinutes} min)` },
            ]}
            formulaUsed={plcResult.formulaUsed}
            steps={plcResult.steps}
            recommendationEn={plcResult.recommendationEn}
            recommendationBn=""
            inputsRecord={{ plcDi, plcDo, plcAi, plcAo, plcSpare, cpuMa, fieldMa, programSteps, upsMinutes }}
            onSaveProject={onSaveProject}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-MODULE 2: VFD DRIVE SIZING & AFFINITY LAW ENERGY SAVINGS         */}
      {/* ==================================================================== */}
      {activeSubModule === 'vfd' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
            <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white">
              VFD (Variable Frequency Drive) Sizing &amp; Speed Control
            </h2>

            {/* Interactive Frequency Slider */}
            <div className="rounded-xl bg-[#0B1F3A] text-white p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="vfd-freq-slider" className="text-xs font-bold text-amber-300">
                  Operating Frequency (Live Speed &amp; Cube-Law Power)
                </label>
                <span className="text-lg font-mono-num font-extrabold text-white">
                  {vfdOpHz} Hz · {vfdResult.operatingSpeedRpm.toFixed(0)} RPM
                </span>
              </div>
              <input
                id="vfd-freq-slider"
                type="range"
                min={5}
                max={65}
                step={1}
                value={vfdOpHz}
                onChange={(e) => setVfdOpHz(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                <div className="rounded-lg bg-white/10 p-2.5">
                  <p className="text-slate-300 text-[11px]">V/f Output Voltage</p>
                  <p className="font-mono-num font-bold text-sm mt-0.5">{vfdResult.outputVoltageV.toFixed(1)} V</p>
                </div>
                <div className="rounded-lg bg-white/10 p-2.5">
                  <p className="text-slate-300 text-[11px]">Running Shaft Power</p>
                  <p className="font-mono-num font-bold text-sm mt-0.5">{vfdResult.operatingPowerKw.toFixed(2)} kW</p>
                </div>
                <div className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 p-2.5">
                  <p className="text-emerald-200 text-[11px]">Energy Savings</p>
                  <p className="font-mono-num font-bold text-sm text-emerald-300 mt-0.5">
                    {vfdResult.energySavingsPercent.toFixed(1)}%
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              <div>
                <label className={labelCls}>Motor Power (kW)</label>
                <input type="number" step="0.1" min={0.1} value={vfdKw} onChange={(e) => setVfdKw(Math.max(0.1, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Supply Voltage (3Φ V)</label>
                <input type="number" min={200} value={vfdVoltage} onChange={(e) => setVfdVoltage(Math.max(200, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Base Frequency (Hz)</label>
                <select value={vfdRatedHz} onChange={(e) => setVfdRatedHz(Number(e.target.value))} className={inputCls}>
                  <option value={50}>50 Hz (Bangladesh / IEC)</option>
                  <option value={60}>60 Hz</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Motor Poles</label>
                <select value={vfdPoles} onChange={(e) => setVfdPoles(Number(e.target.value) as 2 | 4 | 6 | 8)} className={inputCls}>
                  <option value={2}>2-Pole (3000 RPM)</option>
                  <option value={4}>4-Pole (1500 RPM)</option>
                  <option value={6}>6-Pole (1000 RPM)</option>
                  <option value={8}>8-Pole (750 RPM)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Load Torque Profile</label>
                <select value={vfdTorque} onChange={(e) => setVfdTorque(e.target.value as 'variable' | 'constant')} className={inputCls}>
                  <option value="variable">Variable Torque (Pump / Fan)</option>
                  <option value="constant">Constant Torque (Conveyor / Crane)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>VFD Duty Class</label>
                <select value={vfdDuty} onChange={(e) => setVfdDuty(e.target.value as 'normal_110' | 'heavy_150')} className={inputCls}>
                  <option value="normal_110">Normal Duty (110% / 60s)</option>
                  <option value="heavy_150">Heavy Duty (150% / 60s)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Motor Efficiency (%)</label>
                <input type="number" min={50} max={99} value={vfdEff} onChange={(e) => setVfdEff(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Motor Power Factor</label>
                <input type="number" step="0.01" min={0.5} max={0.99} value={vfdPf} onChange={(e) => setVfdPf(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Motor Slip (%)</label>
                <input type="number" step="0.5" min={0} max={10} value={vfdSlip} onChange={(e) => setVfdSlip(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Panel Ambient (°C)</label>
                <input type="number" min={10} max={60} value={vfdTempC} onChange={(e) => setVfdTempC(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Carrier Frequency (kHz)</label>
                <select value={vfdCarrierKhz} onChange={(e) => setVfdCarrierKhz(Number(e.target.value))} className={inputCls}>
                  <option value={2}>2 kHz (Max Efficiency)</option>
                  <option value={4}>4 kHz (Standard)</option>
                  <option value={8}>8 kHz (Low Noise)</option>
                  <option value={12}>12 kHz (Silent, Derated)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Braking Duty Cycle (%)</label>
                <input type="number" min={5} max={50} value={vfdBrakeDuty} onChange={(e) => setVfdBrakeDuty(Number(e.target.value))} className={inputCls} />
              </div>
            </div>
          </section>

          <ResultCard
            calculatorId="automation"
            calculatorTitle="VFD Drive Sizing & Braking Resistor"
            defaultProjectName={`VFD ${vfdResult.recommendedVfdKw}kW (${vfdKw}kW Motor)`}
            primaryLabel="Recommended Standard VFD Rating"
            primaryAnswer={`${vfdResult.recommendedVfdKw} kW VFD · ${vfdResult.recommendedMccbA}A Input MCCB`}
            statusBadge={{
              text: vfdResult.lineReactorNeeded ? 'ADD 3-5% AC LINE REACTOR' : 'STANDARD HARMONIC PROFILE',
              variant: vfdResult.lineReactorNeeded ? 'warn' : 'pass',
            }}
            metrics={[
              { label: 'Motor FLC / Req. VFD A', value: `${vfdResult.motorFlcA.toFixed(1)} A / ${vfdResult.requiredVfdCurrentA.toFixed(1)} A` },
              { label: 'DC Bus Voltage', value: `${vfdResult.dcBusVoltageV.toFixed(0)} V DC` },
              { label: 'Braking Resistor', value: `≥ ${vfdResult.brakingResistorMinOhm.toFixed(1)} Ω · ${Math.ceil(vfdResult.brakingResistorWatts)} W` },
              { label: 'Rated Torque / Derate', value: `${vfdResult.ratedTorqueNm.toFixed(1)} N·m · ×${vfdResult.deratingFactor.toFixed(2)}` },
            ]}
            formulaUsed={vfdResult.formulaUsed}
            steps={vfdResult.steps}
            recommendationEn={vfdResult.recommendationEn}
            recommendationBn=""
            inputsRecord={{ vfdKw, vfdVoltage, vfdOpHz, vfdPoles, vfdTorque, vfdDuty, vfdTempC, vfdCarrierKhz }}
            onSaveProject={onSaveProject}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-MODULE 3: SCADA 4-20mA SCALING & MODBUS RTU BANDWIDTH            */}
      {/* ==================================================================== */}
      {activeSubModule === 'scada' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white">
                4–20 mA / 0–10 V Analog Scaling &amp; 24V Loop Power Budget
              </h2>
              <span
                className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  analogResult.signalStatus === 'NORMAL'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {analogResult.signalStatus === 'NORMAL' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                {analogResult.signalStatus === 'NORMAL'
                  ? 'Signal Healthy (NAMUR NE43 OK)'
                  : analogResult.signalStatus === 'UNDER_RANGE_WIRE_BREAK'
                  ? 'FAULT: Wire Break / Under-Range'
                  : 'FAULT: Over-Range / Sensor Saturation'}
              </span>
            </div>

            {/* Interactive Live Transmitter Signal Slider */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="scada-sig-slider" className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                  Live Field Signal ({sigBounds.unit})
                </label>
                <span className="font-mono-num text-sm font-extrabold text-amber-600 dark:text-amber-400">
                  {measuredSig.toFixed(2)} {sigBounds.unit} → {analogResult.engineeringValue.toFixed(2)} {engUnit} ({analogResult.percentScale.toFixed(1)}%)
                </span>
              </div>
              <input
                id="scada-sig-slider"
                type="range"
                min={sigBounds.min}
                max={sigBounds.max}
                step={sigBounds.step}
                value={measuredSig}
                onChange={(e) => setMeasuredSig(Number(e.target.value))}
                className="w-full accent-[#0B1F3A] dark:accent-amber-400 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div>
                <label className={labelCls}>Signal Standard</label>
                <select value={sigType} onChange={(e) => handleSigTypeChange(e.target.value as AnalogSignalType)} className={inputCls}>
                  <option value="4_20ma">4 – 20 mA (Live Zero)</option>
                  <option value="0_20ma">0 – 20 mA</option>
                  <option value="0_10v">0 – 10 V DC</option>
                  <option value="1_5v">1 – 5 V DC</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Measured Signal ({sigBounds.unit})</label>
                <input type="number" step="0.1" value={measuredSig} onChange={(e) => setMeasuredSig(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Eng. Min (LRV)</label>
                <input type="number" value={engMin} onChange={(e) => setEngMin(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Eng. Max (URV)</label>
                <input type="number" value={engMax} onChange={(e) => setEngMax(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Unit (bar, °C, RPM)</label>
                <input type="text" value={engUnit} onChange={(e) => setEngUnit(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>PLC Raw Count Scale</label>
                <select value={plcRange} onChange={(e) => setPlcRange(e.target.value as PlcRawRangeId)} className={inputCls}>
                  <option value="siemens_27648">Siemens S7 (0–27648)</option>
                  <option value="ab_32767">Allen-Bradley (0–32767)</option>
                  <option value="mitsubishi_4000">Mitsubishi FX/Q (0–4000)</option>
                  <option value="12bit_4095">12-bit ADC (0–4095)</option>
                  <option value="16bit_65535">16-bit Unsigned (0–65535)</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Loop Supply (V DC)</label>
                <input type="number" min={12} max={36} value={loopSupplyV} onChange={(e) => setLoopSupplyV(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Transmitter Min (V)</label>
                <input type="number" min={5} max={24} value={txMinV} onChange={(e) => setTxMinV(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>PLC AI Shunt (Ω)</label>
                <input type="number" min={0} value={plcInputOhm} onChange={(e) => setPlcInputOhm(Number(e.target.value))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Cable Loop Resistance (Ω)</label>
                <input type="number" min={0} value={cableLoopOhm} onChange={(e) => setCableLoopOhm(Number(e.target.value))} className={inputCls} />
              </div>
            </div>
          </section>

          <ResultCard
            calculatorId="automation"
            calculatorTitle="SCADA Analog Scaling & 4-20mA Loop Check"
            defaultProjectName={`Analog Scaling (${engMin}-${engMax} ${engUnit})`}
            primaryLabel="Scaled Engineering Value & PLC Raw Count"
            primaryAnswer={`${analogResult.engineeringValue.toFixed(2)} ${engUnit} · Raw ${analogResult.plcRawCount}`}
            statusBadge={{
              text: analogResult.loopStatus === 'PASS' ? '24V LOOP BUDGET PASS' : 'LOOP RESISTANCE FAIL',
              variant: analogResult.loopStatus === 'PASS' ? 'pass' : 'fail',
            }}
            metrics={[
              { label: 'Normalized % Scale', value: `${analogResult.percentScale.toFixed(2)} %` },
              { label: 'PLC Raw / Max Count', value: `${analogResult.plcRawCount} / ${analogResult.maxRawCount}` },
              { label: 'Max Allowable Loop Ω', value: `${analogResult.maxAllowableLoopOhm.toFixed(0)} Ω` },
              { label: 'Actual Loop / Margin', value: `${analogResult.actualLoopOhm.toFixed(0)} Ω (${analogResult.loopHeadroomOhm >= 0 ? '+' : ''}${analogResult.loopHeadroomOhm.toFixed(0)} Ω)` },
            ]}
            formulaUsed={analogResult.formulaUsed}
            steps={analogResult.steps}
            recommendationEn={
              analogResult.loopStatus === 'PASS'
                ? 'Loop power budget passes with sufficient headroom at 20 mA. Use shielded twisted-pair instrument cable grounded at the PLC panel end only.'
                : 'Actual loop resistance exceeds maximum allowable ohms at 20 mA. Increase loop supply voltage, use thicker cable, or remove extra series indicators.'
            }
            recommendationBn=""
            inputsRecord={{ sigType, measuredSig, engMin, engMax, engUnit, plcRange, loopSupplyV, plcInputOhm, cableLoopOhm }}
            onSaveProject={onSaveProject}
          />

          {/* Modbus RTU RS-485 & SCADA Historian Sizing */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              Modbus RTU (RS-485) Polling Cycle &amp; SCADA Historian Storage
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              <div>
                <label className={labelCls}>Baud Rate</label>
                <select value={baudRate} onChange={(e) => setBaudRate(Number(e.target.value) as 9600 | 19200 | 38400 | 57600 | 115200)} className={inputCls}>
                  <option value={9600}>9600 bps</option>
                  <option value={19200}>19200 bps</option>
                  <option value={38400}>38400 bps</option>
                  <option value={57600}>57600 bps</option>
                  <option value={115200}>115200 bps</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>RS-485 Slaves</label>
                <input type="number" min={1} max={247} value={slaveCount} onChange={(e) => setSlaveCount(Math.max(1, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Regs / Slave</label>
                <input type="number" min={1} max={125} value={regsPerSlave} onChange={(e) => setRegsPerSlave(Math.max(1, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Turnaround (ms)</label>
                <input type="number" min={2} value={turnaroundMs} onChange={(e) => setTurnaroundMs(Math.max(2, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>SCADA Tags</label>
                <input type="number" min={1} value={scadaTags} onChange={(e) => setScadaTags(Math.max(1, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Log Interval (s)</label>
                <input type="number" min={1} value={logIntervalSec} onChange={(e) => setLogIntervalSec(Math.max(1, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Retention (Days)</label>
                <input type="number" min={1} value={retentionDays} onChange={(e) => setRetentionDays(Math.max(1, Number(e.target.value)))} className={inputCls} />
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Time per Slave</p>
                <p className="text-lg font-mono-num font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                  {modbusResult.msPerSlave.toFixed(1)} ms
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Full Bus Poll Cycle</p>
                <p className="text-lg font-mono-num font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                  {modbusResult.totalPollCycleMs.toFixed(0)} ms ({modbusResult.scansPerSecond.toFixed(2)} Hz)
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Daily Historian Growth</p>
                <p className="text-lg font-mono-num font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                  {modbusResult.dailyHistorianMb.toFixed(1)} MB/day
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Retention ({retentionDays}d)</p>
                <p className="text-lg font-mono-num font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {modbusResult.totalRetentionGb.toFixed(2)} GB
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-MODULE 4: RELAY CONTROL LADDER & LIVE LOGIC GATE SIMULATIONS     */}
      {/* ==================================================================== */}
      {activeSubModule === 'relay' && (
        <div className="space-y-6">
          {/* Interactive Relay Ladder & Control Simulation Lab (Interlock, Traffic Light, Cascade, ATS) */}
          <RelayLogicSimulatorModule />

          {/* Live IEC Relay Ladder Simulation for Logic Gates (AND, OR, NAND, NOR, XOR, XNOR) */}
          <LogicGateLadderModule />
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-MODULE 5: PID TUNING & RTD PT100 (IEC 60751)                     */}
      {/* ==================================================================== */}
      {activeSubModule === 'pid' && (
        <div className="space-y-6">
          {/* Ziegler-Nichols PID Tuning */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
            <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white">
              PID Controller Tuning (Ziegler-Nichols Open-Loop FOPDT)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className={labelCls}>Controller Mode</label>
                <select value={pidMode} onChange={(e) => setPidMode(e.target.value as PidControllerMode)} className={inputCls}>
                  <option value="P">P Only</option>
                  <option value="PI">PI Controller</option>
                  <option value="PID">PID Controller</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Process Gain (K)</label>
                <input type="number" step="0.1" min={0.05} value={pidK} onChange={(e) => setPidK(Math.max(0.05, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Dead Time L (sec)</label>
                <input type="number" step="0.5" min={0.1} value={pidL} onChange={(e) => setPidL(Math.max(0.1, Number(e.target.value)))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Time Constant T (sec)</label>
                <input type="number" step="0.5" min={0.1} value={pidT} onChange={(e) => setPidT(Math.max(0.1, Number(e.target.value)))} className={inputCls} />
              </div>
            </div>
          </section>

          <ResultCard
            calculatorId="automation"
            calculatorTitle={`Ziegler-Nichols ${pidMode} Controller Tuning`}
            defaultProjectName={`PID Loop (${pidMode}, L=${pidL}s, T=${pidT}s)`}
            primaryLabel={`Recommended ${pidMode} Tuning Parameters`}
            primaryAnswer={
              pidMode === 'PID'
                ? `Kp = ${pidResult.kp.toFixed(2)} · Ti = ${pidResult.tiSec.toFixed(1)}s · Td = ${pidResult.tdSec.toFixed(1)}s`
                : pidMode === 'PI'
                ? `Kp = ${pidResult.kp.toFixed(2)} · Ti = ${pidResult.tiSec.toFixed(1)}s`
                : `Kp = ${pidResult.kp.toFixed(2)}`
            }
            statusBadge={{
              text:
                pidResult.deadTimeRatio < 0.2
                  ? 'HIGH CONTROLLABILITY'
                  : pidResult.deadTimeRatio <= 1.0
                  ? 'MODERATE DEAD TIME'
                  : 'DEAD-TIME DOMINANT',
              variant: pidResult.deadTimeRatio <= 0.2 ? 'pass' : pidResult.deadTimeRatio <= 1.0 ? 'warn' : 'fail',
            }}
            metrics={[
              { label: 'Proportional Gain (Kp)', value: pidResult.kp.toFixed(3) },
              { label: 'Integral Gain (Ki)', value: `${pidResult.kiPerSec.toFixed(4)} s⁻¹` },
              { label: 'Derivative Gain (Kd)', value: `${pidResult.kdSec.toFixed(3)} s` },
              { label: 'Controllability (L / T)', value: pidResult.deadTimeRatio.toFixed(2) },
            ]}
            formulaUsed={pidResult.formulaUsed}
            steps={pidResult.steps}
            recommendationEn={pidResult.controllabilityNote}
            recommendationBn=""
            inputsRecord={{ pidMode, pidK, pidL, pidT }}
            onSaveProject={onSaveProject}
          />

          {/* Bidirectional RTD PT100 IEC 60751 Converter */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
                <Thermometer className="w-4 h-4 text-amber-500" />
                <span>RTD PT100 (IEC 60751, α = 0.00385) Converter</span>
              </h2>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPt100Mode('temp_to_ohm')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    pt100Mode === 'temp_to_ohm'
                      ? 'bg-[#0B1F3A] text-amber-300 dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  °C → Ω
                </button>
                <button
                  type="button"
                  onClick={() => setPt100Mode('ohm_to_temp')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    pt100Mode === 'ohm_to_temp'
                      ? 'bg-[#0B1F3A] text-amber-300 dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Ω → °C
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              {pt100Mode === 'temp_to_ohm' ? (
                <div>
                  <label className={labelCls}>Temperature (°C, -200 to +850)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={-200}
                    max={850}
                    value={pt100TempInput}
                    onChange={(e) => setPt100TempInput(Number(e.target.value))}
                    className={inputCls}
                  />
                </div>
              ) : (
                <div>
                  <label className={labelCls}>Measured Resistance (Ω, 18.5 to 390)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={18.5}
                    max={390.5}
                    value={pt100OhmInput}
                    onChange={(e) => setPt100OhmInput(Number(e.target.value))}
                    className={inputCls}
                  />
                </div>
              )}

              <div>
                <label className={labelCls}>Single-Wire Cable Lead (Ω)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={10}
                  value={pt100LeadOhm}
                  onChange={(e) => setPt100LeadOhm(Math.max(0, Number(e.target.value)))}
                  className={inputCls}
                />
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  {pt100Mode === 'temp_to_ohm' ? 'Exact PT100 Resistance' : 'Exact Temperature'}
                </p>
                <p className="text-xl font-mono-num font-extrabold text-[#0B1F3A] dark:text-emerald-100">
                  {pt100Mode === 'temp_to_ohm'
                    ? `${pt100ConvertedOhm.toFixed(2)} Ω`
                    : `${pt100ConvertedTemp.toFixed(2)} °C`}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              2-Wire Lead Resistance Error ({pt100LeadOhm} Ω × 2 wires = {(pt100LeadOhm * 2).toFixed(2)} Ω):{' '}
              <span className="font-mono-num font-bold text-amber-700 dark:text-amber-400">
                +{twoWireTempErrorC.toFixed(2)} °C offset
              </span>
              . Always use a 3-wire or 4-wire PT100 connection in industrial PLC/transmitter panels to cancel cable resistance.
            </p>
          </section>
        </div>
      )}
    </CalculatorShell>
  );
}
