// Industrial Automation Engineering & Real Logic Engine
// Pure deterministic calculations and ladder/relay logic evaluators

export type AutomationSubModule = 'plc' | 'vfd_quickstart' | 'vfd' | 'scada' | 'relay' | 'pid';

// ============================================================================
// 1. PLC I/O, POWER SUPPLY & SCAN TIME SIZING + REAL LADDER LOGIC SIMULATOR
// ============================================================================

export interface PlcSizingInputs {
  diCount: number;
  doCount: number;
  aiCount: number;
  aoCount: number;
  sparePercent: number;
  diPerModule: number;
  doPerModule: number;
  aiPerModule: number;
  aoPerModule: number;
  cpuCurrentMa: number;
  fieldLoadCurrentMa: number;
  programSteps: number;
  scanUsPerStep: number;
  upsBackupMinutes: number;
}

export interface PlcSizingResult {
  requiredDi: number;
  requiredDo: number;
  requiredAi: number;
  requiredAo: number;
  totalIoWithSpare: number;
  diModules: number;
  doModules: number;
  aiModules: number;
  aoModules: number;
  totalExpansionModules: number;
  total24vCurrentA: number;
  total24vPowerW: number;
  recommendedSmpsA: number;
  estimatedScanTimeMs: number;
  upsBatteryAh24v: number;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
}

const STANDARD_24V_SMPS_AMPS = [1.25, 2.5, 5, 10, 20, 40, 60];

export function calculatePlcSystem(inputs: PlcSizingInputs): PlcSizingResult {
  const spareFactor = 1 + Math.max(0, inputs.sparePercent) / 100;
  const requiredDi = Math.ceil(Math.max(0, inputs.diCount) * spareFactor);
  const requiredDo = Math.ceil(Math.max(0, inputs.doCount) * spareFactor);
  const requiredAi = Math.ceil(Math.max(0, inputs.aiCount) * spareFactor);
  const requiredAo = Math.ceil(Math.max(0, inputs.aoCount) * spareFactor);
  const totalIoWithSpare = requiredDi + requiredDo + requiredAi + requiredAo;

  const diModules = requiredDi > 0 ? Math.ceil(requiredDi / Math.max(1, inputs.diPerModule)) : 0;
  const doModules = requiredDo > 0 ? Math.ceil(requiredDo / Math.max(1, inputs.doPerModule)) : 0;
  const aiModules = requiredAi > 0 ? Math.ceil(requiredAi / Math.max(1, inputs.aiPerModule)) : 0;
  const aoModules = requiredAo > 0 ? Math.ceil(requiredAo / Math.max(1, inputs.aoPerModule)) : 0;
  const totalExpansionModules = diModules + doModules + aiModules + aoModules;

  // Typical PLC module 24V DC loop consumption: DI ~8mA, DO ~15mA + field load, AI ~25mA, AO ~30mA
  const ioLoopMa =
    requiredDi * 8 + requiredDo * 15 + requiredAi * 25 + requiredAo * 30 + totalExpansionModules * 60;
  const totalMa = Math.max(0, inputs.cpuCurrentMa) + Math.max(0, inputs.fieldLoadCurrentMa) + ioLoopMa;
  const total24vCurrentA = totalMa / 1000;
  const total24vPowerW = total24vCurrentA * 24;

  // Apply 1.25x continuous PSU headroom
  const designSmpsA = total24vCurrentA * 1.25;
  const recommendedSmpsA =
    STANDARD_24V_SMPS_AMPS.find((a) => a >= designSmpsA) ?? Math.ceil(designSmpsA / 10) * 10;

  // Scan time = logic execution + I/O refresh overhead (0.15ms per module + 0.5ms house-keeping)
  const logicMs = (Math.max(0, inputs.programSteps) * Math.max(0.05, inputs.scanUsPerStep)) / 1000;
  const ioRefreshMs = totalExpansionModules * 0.15 + 0.5;
  const estimatedScanTimeMs = logicMs + ioRefreshMs;

  // 24V DC UPS Battery sizing with 80% DoD and 0.85 inverter/charger efficiency
  const backupHours = Math.max(0, inputs.upsBackupMinutes) / 60;
  const upsBatteryAh24v = backupHours > 0 ? (total24vCurrentA * backupHours) / (0.8 * 0.85) : 0;

  return {
    requiredDi,
    requiredDo,
    requiredAi,
    requiredAo,
    totalIoWithSpare,
    diModules,
    doModules,
    aiModules,
    aoModules,
    totalExpansionModules,
    total24vCurrentA,
    total24vPowerW,
    recommendedSmpsA,
    estimatedScanTimeMs,
    upsBatteryAh24v,
    formulaUsed:
      'I/O_design = ceil(I/O_actual × (1 + Spare%)); I_SMPS ≥ 1.25 × I_total_24V; T_scan = (Steps × µs/step)/1000 + T_IO',
    steps: [
      `Design I/O (+${inputs.sparePercent}% spare): DI=${requiredDi}, DO=${requiredDo}, AI=${requiredAi}, AO=${requiredAo} (Total ${totalIoWithSpare} pts)`,
      `Modules Required: ${diModules}×DI (${inputs.diPerModule}-ch), ${doModules}×DO (${inputs.doPerModule}-ch), ${aiModules}×AI (${inputs.aiPerModule}-ch), ${aoModules}×AO (${inputs.aoPerModule}-ch)`,
      `24V DC Load: CPU ${inputs.cpuCurrentMa}mA + Field ${inputs.fieldLoadCurrentMa}mA + I/O Loops ${ioLoopMa}mA = ${total24vCurrentA.toFixed(2)} A (${total24vPowerW.toFixed(1)} W)`,
      `Recommended 24V DC SMPS (≥125% load): ${recommendedSmpsA} A (${(recommendedSmpsA * 24).toFixed(0)} W)`,
      `Estimated PLC Scan Cycle: ${logicMs.toFixed(2)} ms logic + ${ioRefreshMs.toFixed(2)} ms I/O = ${estimatedScanTimeMs.toFixed(2)} ms`,
    ],
    recommendationEn:
      estimatedScanTimeMs > 20
        ? `Use a ${recommendedSmpsA}A 24V DC SMPS (${totalExpansionModules} I/O modules). Scan time (${estimatedScanTimeMs.toFixed(1)} ms) exceeds 20 ms—consider hardware interrupts for high-speed inputs.`
        : `Select a PLC rack supporting ${totalExpansionModules} expansion modules with a ${recommendedSmpsA}A 24V DC SMPS and separate MCBs for PLC CPU vs field actuators.`,
  };
}

export type LadderPresetId = 'dol_latch' | 'fwd_rev' | 'star_delta' | 'tank_level';

export interface LadderInputsState {
  startPb: boolean;
  startRevPb: boolean;
  stopPbNc: boolean; // true = healthy/closed (NC)
  eStopNc: boolean; // true = healthy/closed (NC)
  overloadNc: boolean; // true = healthy/closed (NC)
  lowSensor: boolean; // true = water below low level (or present)
  highSensor: boolean; // true = water reached high level
  timerElapsedSec: number;
  timerPresetSec: number;
}

export interface LadderOutputsState {
  mainCoil: boolean; // Q0.0
  auxCoil1: boolean; // Q0.1 (REV or STAR)
  auxCoil2: boolean; // Q0.2 (DELTA or ALARM)
  faultLight: boolean; // Q0.3
  timerDone: boolean;
  statusText: string;
}

export function evaluateLadderLogic(
  preset: LadderPresetId,
  inputs: LadderInputsState,
  prevOutputs: LadderOutputsState
): LadderOutputsState {
  const safetyHealthy = inputs.eStopNc && inputs.overloadNc;
  const faultLight = !safetyHealthy;

  if (preset === 'dol_latch') {
    const mainCoil =
      (inputs.startPb || prevOutputs.mainCoil) && inputs.stopPbNc && safetyHealthy;
    return {
      mainCoil,
      auxCoil1: false,
      auxCoil2: false,
      faultLight,
      timerDone: false,
      statusText: faultLight
        ? 'TRIPPED — E-Stop or Overload Relay open'
        : mainCoil
        ? 'RUNNING — Motor Latched via Q0.0 Seal-In Contact'
        : 'STOPPED — Press Start PB (I0.0) to energize Q0.0',
    };
  }

  if (preset === 'fwd_rev') {
    // Hard electrical + software mutual interlock prevents FWD + REV short circuit
    let fwd =
      (inputs.startPb || prevOutputs.mainCoil) &&
      !prevOutputs.auxCoil1 &&
      !inputs.startRevPb &&
      inputs.stopPbNc &&
      safetyHealthy;
    let rev =
      (inputs.startRevPb || prevOutputs.auxCoil1) &&
      !prevOutputs.mainCoil &&
      !inputs.startPb &&
      inputs.stopPbNc &&
      safetyHealthy;

    if (fwd && rev) {
      fwd = false;
      rev = false;
    }

    return {
      mainCoil: fwd,
      auxCoil1: rev,
      auxCoil2: false,
      faultLight,
      timerDone: false,
      statusText: faultLight
        ? 'TRIPPED — Safety interlock open'
        : fwd
        ? 'FORWARD RUNNING — Q0.0 energized (REV Q0.1 interlocked)'
        : rev
        ? 'REVERSE RUNNING — Q0.1 energized (FWD Q0.0 interlocked)'
        : 'STOPPED — Mutual interlock active (press Stop before reversing)',
    };
  }

  if (preset === 'star_delta') {
    const mainCoil =
      (inputs.startPb || prevOutputs.mainCoil) && inputs.stopPbNc && safetyHealthy;
    const timerDone = mainCoil && inputs.timerElapsedSec >= Math.max(1, inputs.timerPresetSec);
    const starCoil = mainCoil && !timerDone;
    const deltaCoil = mainCoil && timerDone;

    return {
      mainCoil,
      auxCoil1: starCoil,
      auxCoil2: deltaCoil,
      faultLight,
      timerDone,
      statusText: faultLight
        ? 'TRIPPED — Safety / OLR Fault'
        : !mainCoil
        ? 'STOPPED — Ready for Star-Delta Start'
        : starCoil
        ? `STARTING IN STAR (Y) — TON Timer ${inputs.timerElapsedSec.toFixed(1)}s / ${inputs.timerPresetSec}s`
        : 'RUNNING IN DELTA (Δ) — Main (Q0.0) + Delta (Q0.2) energized',
    };
  }

  // Tank Level Auto Pump Control (Hysteresis Latch)
  // lowSensor = true means water dropped below LOW mark -> start pump
  // highSensor = true means water reached HIGH mark -> stop pump
  const pumpCoil =
    (inputs.lowSensor || prevOutputs.mainCoil) && !inputs.highSensor && inputs.stopPbNc && safetyHealthy;

  return {
    mainCoil: pumpCoil,
    auxCoil1: inputs.highSensor,
    auxCoil2: inputs.lowSensor && !pumpCoil,
    faultLight,
    timerDone: false,
    statusText: faultLight
      ? 'PUMP TRIPPED — Check Overload / E-Stop'
      : inputs.highSensor
      ? 'TANK FULL — High Float (I0.4) stopped Pump Q0.0'
      : pumpCoil
      ? 'FILLING TANK — Pump Q0.0 latched ON until High Float'
      : 'STANDBY — Waiting for Low Float (I0.3) trigger',
  };
}

// ============================================================================
// 2. VFD (VARIABLE FREQUENCY DRIVE) SIZING & AFFINITY LAWS
// ============================================================================

export interface VfdInputs {
  motorPowerKw: number;
  voltageV: number;
  ratedFreqHz: number;
  operatingFreqHz: number;
  poles: 2 | 4 | 6 | 8;
  slipPercent: number;
  efficiencyPercent: number;
  powerFactor: number;
  torqueType: 'variable' | 'constant';
  dutyClass: 'normal_110' | 'heavy_150';
  ambientTempC: number;
  carrierFreqKhz: number;
  brakingDutyPercent: number;
}

export interface VfdResult {
  syncSpeedRpm: number;
  ratedSpeedRpm: number;
  operatingSpeedRpm: number;
  vfRatio: number;
  outputVoltageV: number;
  ratedTorqueNm: number;
  operatingPowerKw: number;
  energySavingsPercent: number;
  motorFlcA: number;
  deratingFactor: number;
  requiredVfdCurrentA: number;
  recommendedVfdKw: number;
  dcBusVoltageV: number;
  brakingResistorMinOhm: number;
  brakingResistorWatts: number;
  recommendedMccbA: number;
  lineReactorNeeded: boolean;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
}

const STANDARD_VFD_KW = [
  0.75, 1.5, 2.2, 3.7, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200, 250,
  315,
];
const STANDARD_MCCB_A = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 630, 800];

export function calculateVfdSizing(inputs: VfdInputs): VfdResult {
  const P = Math.max(0.1, inputs.motorPowerKw);
  const V = Math.max(200, inputs.voltageV);
  const fRated = Math.max(10, inputs.ratedFreqHz);
  const fOp = Math.max(1, inputs.operatingFreqHz);
  const eff = Math.min(0.99, Math.max(0.5, inputs.efficiencyPercent / 100));
  const pf = Math.min(0.99, Math.max(0.5, inputs.powerFactor));

  const syncSpeedRpm = (120 * fRated) / inputs.poles;
  const slip = Math.min(0.15, Math.max(0, inputs.slipPercent / 100));
  const ratedSpeedRpm = syncSpeedRpm * (1 - slip);
  const freqRatio = fOp / fRated;
  const operatingSpeedRpm = ratedSpeedRpm * freqRatio;

  const vfRatio = V / fRated;
  const outputVoltageV = fOp <= fRated ? vfRatio * fOp : V; // Field weakening above base freq
  const ratedTorqueNm = (9550 * P) / Math.max(1, ratedSpeedRpm);

  // Affinity law for variable torque (centrifugal pumps/fans): P2 = P1 * (f2/f1)^3
  // Constant torque (conveyors/cranes/compressors): P2 = P1 * (f2/f1)
  const operatingPowerKw =
    inputs.torqueType === 'variable' ? P * Math.pow(freqRatio, 3) : P * freqRatio;
  const energySavingsPercent =
    fOp < fRated ? Math.max(0, (1 - operatingPowerKw / P) * 100) : 0;

  const motorFlcA = (P * 1000) / (Math.sqrt(3) * V * eff * pf);

  // Ambient temp derating above 40C (~1.5% per °C) & carrier frequency derating above 4kHz (~2% per kHz)
  const tempDerate =
    inputs.ambientTempC > 40 ? Math.max(0.65, 1 - (inputs.ambientTempC - 40) * 0.015) : 1.0;
  const carrierDerate =
    inputs.carrierFreqKhz > 4 ? Math.max(0.75, 1 - (inputs.carrierFreqKhz - 4) * 0.02) : 1.0;
  const deratingFactor = tempDerate * carrierDerate;

  // Heavy duty (150% overload for 60s) typically steps up 1 VFD frame size (1.25x nominal)
  const dutyMultiplier = inputs.dutyClass === 'heavy_150' ? 1.25 : 1.05;
  const requiredVfdCurrentA = (motorFlcA * dutyMultiplier) / deratingFactor;
  const requiredVfdKwRaw = (P * dutyMultiplier) / deratingFactor;
  const recommendedVfdKw =
    STANDARD_VFD_KW.find((kw) => kw >= requiredVfdKwRaw) ?? Math.ceil(requiredVfdKwRaw / 50) * 50;

  const dcBusVoltageV = V * Math.sqrt(2) * 0.955; // ~1.35 * VLL rectified DC bus
  const brakeThresholdV = dcBusVoltageV * 1.18; // Chopper activates ~660-700V DC for 415V AC
  const peakBrakeKw = P * (inputs.dutyClass === 'heavy_150' ? 1.0 : 0.6);
  const brakingResistorMinOhm = (brakeThresholdV * brakeThresholdV) / (peakBrakeKw * 1000);
  const brakingResistorWatts =
    peakBrakeKw * 1000 * (Math.min(50, Math.max(5, inputs.brakingDutyPercent)) / 100);

  const mccbTargetA = requiredVfdCurrentA * 1.25;
  const recommendedMccbA =
    STANDARD_MCCB_A.find((a) => a >= mccbTargetA) ?? Math.ceil(mccbTargetA / 100) * 100;
  const lineReactorNeeded = P >= 15;

  return {
    syncSpeedRpm,
    ratedSpeedRpm,
    operatingSpeedRpm,
    vfRatio,
    outputVoltageV,
    ratedTorqueNm,
    operatingPowerKw,
    energySavingsPercent,
    motorFlcA,
    deratingFactor,
    requiredVfdCurrentA,
    recommendedVfdKw,
    dcBusVoltageV,
    brakingResistorMinOhm,
    brakingResistorWatts,
    recommendedMccbA,
    lineReactorNeeded,
    formulaUsed:
      inputs.torqueType === 'variable'
        ? 'N_s = 120f/P; P_op = P_rated × (f_op/f_rated)³; I_FLC = (P×1000)/(√3×V×η×PF); R_brake = V_chopper²/P_brake'
        : 'N_s = 120f/P; P_op = P_rated × (f_op/f_rated); I_FLC = (P×1000)/(√3×V×η×PF); R_brake = V_chopper²/P_brake',
    steps: [
      `Motor Speed: N_s = ${syncSpeedRpm.toFixed(0)} RPM, Rated N_r = ${ratedSpeedRpm.toFixed(0)} RPM, Speed at ${fOp} Hz = ${operatingSpeedRpm.toFixed(0)} RPM`,
      `V/f Ratio: ${vfRatio.toFixed(2)} V/Hz -> Output Voltage at ${fOp} Hz = ${outputVoltageV.toFixed(1)} V, Rated Torque = ${ratedTorqueNm.toFixed(1)} N·m`,
      `Motor FLC: ${motorFlcA.toFixed(2)} A; Derating Factor = ${deratingFactor.toFixed(3)} (Temp ${inputs.ambientTempC}°C, Carrier ${inputs.carrierFreqKhz} kHz)`,
      `VFD Sizing (${inputs.dutyClass === 'heavy_150' ? 'Heavy Duty 150%' : 'Normal Duty 110%'}): Required ${requiredVfdCurrentA.toFixed(1)} A -> Standard ${recommendedVfdKw} kW VFD`,
      `DC Bus ≈ ${dcBusVoltageV.toFixed(0)} V DC; Dynamic Braking Resistor ≥ ${brakingResistorMinOhm.toFixed(1)} Ω, ${Math.ceil(brakingResistorWatts)} W (${inputs.brakingDutyPercent}% duty)`,
    ],
    recommendationEn: `Select a ${recommendedVfdKw} kW (${V}V 3Φ) VFD with ${recommendedMccbA}A input MCCB, shielded VFD motor cable grounded 360° at both ends${
      lineReactorNeeded ? ', and a 3–5% AC input line reactor to limit harmonics (IEEE 519)' : ''
    }.`,
  };
}

// ============================================================================
// 3. SCADA ANALOG SCALING (4-20mA / 0-10V) & MODBUS RTU BANDWIDTH
// ============================================================================

export type AnalogSignalType = '4_20ma' | '0_20ma' | '0_10v' | '1_5v';
export type PlcRawRangeId = 'siemens_27648' | 'ab_32767' | 'mitsubishi_4000' | '12bit_4095' | '16bit_65535';

export interface AnalogScalingInputs {
  signalType: AnalogSignalType;
  measuredSignal: number;
  engMin: number;
  engMax: number;
  engUnit: string;
  plcRange: PlcRawRangeId;
  loopSupplyV: number;
  transmitterMinV: number;
  plcInputOhm: number;
  cableLoopOhm: number;
}

export interface AnalogScalingResult {
  percentScale: number;
  engineeringValue: number;
  plcRawCount: number;
  maxRawCount: number;
  signalStatus: 'NORMAL' | 'UNDER_RANGE_WIRE_BREAK' | 'OVER_RANGE_FAULT';
  maxAllowableLoopOhm: number;
  actualLoopOhm: number;
  loopHeadroomOhm: number;
  loopStatus: 'PASS' | 'FAIL';
  formulaUsed: string;
  steps: string[];
}

const PLC_RAW_MAX: Record<PlcRawRangeId, number> = {
  siemens_27648: 27648,
  ab_32767: 32767,
  mitsubishi_4000: 4000,
  '12bit_4095': 4095,
  '16bit_65535': 65535,
};

const SIGNAL_BOUNDS: Record<AnalogSignalType, { min: number; max: number; unit: string }> = {
  '4_20ma': { min: 4, max: 20, unit: 'mA' },
  '0_20ma': { min: 0, max: 20, unit: 'mA' },
  '0_10v': { min: 0, max: 10, unit: 'V' },
  '1_5v': { min: 1, max: 5, unit: 'V' },
};

export function calculateAnalogScaling(inputs: AnalogScalingInputs): AnalogScalingResult {
  const bounds = SIGNAL_BOUNDS[inputs.signalType];
  const span = bounds.max - bounds.min;
  const fraction = (inputs.measuredSignal - bounds.min) / span;
  const percentScale = fraction * 100;
  const engineeringValue = inputs.engMin + fraction * (inputs.engMax - inputs.engMin);

  const maxRawCount = PLC_RAW_MAX[inputs.plcRange];
  const plcRawCount = Math.round(fraction * maxRawCount);

  let signalStatus: AnalogScalingResult['signalStatus'] = 'NORMAL';
  if (inputs.signalType === '4_20ma' && inputs.measuredSignal < 3.6) {
    signalStatus = 'UNDER_RANGE_WIRE_BREAK';
  } else if (inputs.measuredSignal < bounds.min - span * 0.025) {
    signalStatus = 'UNDER_RANGE_WIRE_BREAK';
  } else if (inputs.measuredSignal > bounds.max + span * 0.035) {
    signalStatus = 'OVER_RANGE_FAULT';
  }

  // 4-20mA Loop Power Budget: R_max = (V_supply - V_tx_min) / 0.020 A
  const maxAllowableLoopOhm = Math.max(0, (inputs.loopSupplyV - inputs.transmitterMinV) / 0.02);
  const actualLoopOhm = Math.max(0, inputs.plcInputOhm) + Math.max(0, inputs.cableLoopOhm);
  const loopHeadroomOhm = maxAllowableLoopOhm - actualLoopOhm;
  const loopStatus: 'PASS' | 'FAIL' = loopHeadroomOhm >= 0 ? 'PASS' : 'FAIL';

  return {
    percentScale,
    engineeringValue,
    plcRawCount,
    maxRawCount,
    signalStatus,
    maxAllowableLoopOhm,
    actualLoopOhm,
    loopHeadroomOhm,
    loopStatus,
    formulaUsed:
      'Eng = Eng_min + ((Sig - Sig_min)/(Sig_max - Sig_min)) × (Eng_max - Eng_min); R_max = (V_sup - V_tx_min)/0.02A',
    steps: [
      `Normalized Scale: (${inputs.measuredSignal} - ${bounds.min}) / ${span} = ${percentScale.toFixed(2)}%`,
      `Engineering Value: ${inputs.engMin} + (${(fraction).toFixed(4)} × ${(inputs.engMax - inputs.engMin).toFixed(2)}) = ${engineeringValue.toFixed(2)} ${inputs.engUnit}`,
      `PLC Raw Analog Count: ${plcRawCount} (out of 0–${maxRawCount})`,
      `24V Loop Resistance Check: Max ${maxAllowableLoopOhm.toFixed(0)} Ω vs Actual ${actualLoopOhm.toFixed(0)} Ω (Margin ${loopHeadroomOhm.toFixed(0)} Ω -> ${loopStatus})`,
    ],
  };
}

export interface ModbusScadaInputs {
  baudRate: 9600 | 19200 | 38400 | 57600 | 115200;
  slaveCount: number;
  registersPerSlave: number;
  turnaroundMs: number;
  scadaTags: number;
  logIntervalSec: number;
  retentionDays: number;
}

export interface ModbusScadaResult {
  msPerSlave: number;
  totalPollCycleMs: number;
  scansPerSecond: number;
  dailyHistorianMb: number;
  totalRetentionGb: number;
}

export function calculateModbusScada(inputs: ModbusScadaInputs): ModbusScadaResult {
  // Modbus RTU: 11 bits/byte (1 start, 8 data, 1 parity, 1 stop)
  // Request frame = 8 bytes; Response = 5 + (2 * registers) bytes; silent interval ~3.5 char times
  const byteTimeMs = (11 / inputs.baudRate) * 1000;
  const silent35Ms = Math.max(1.75, 3.5 * byteTimeMs);
  const reqBytes = 8;
  const respBytes = 5 + 2 * Math.max(1, inputs.registersPerSlave);
  const msPerSlave =
    (reqBytes + respBytes) * byteTimeMs + 2 * silent35Ms + Math.max(1, inputs.turnaroundMs);
  const totalPollCycleMs = msPerSlave * Math.max(1, inputs.slaveCount);
  const scansPerSecond = totalPollCycleMs > 0 ? 1000 / totalPollCycleMs : 0;

  // Typical SCADA historian record: ~24 bytes per tag sample (timestamp + value + quality + index overhead)
  const samplesPerDay = 86400 / Math.max(1, inputs.logIntervalSec);
  const dailyBytes = Math.max(1, inputs.scadaTags) * samplesPerDay * 24;
  const dailyHistorianMb = dailyBytes / (1024 * 1024);
  const totalRetentionGb = (dailyHistorianMb * Math.max(1, inputs.retentionDays)) / 1024;

  return {
    msPerSlave,
    totalPollCycleMs,
    scansPerSecond,
    dailyHistorianMb,
    totalRetentionGb,
  };
}

// ============================================================================
// 4. RELAY CONTROL PANEL TRANSFORMER & DIGITAL LOGIC GATE LAB
// ============================================================================

export interface ControlTransformerInputs {
  contactorHoldingVa: number;
  contactorCountSimultaneous: number;
  maxContactorInrushVa: number;
  relayAndPilotVa: number;
  secondaryVoltageV: 24 | 110 | 230;
  safetyFactor: number;
}

export interface ControlTransformerResult {
  totalSealedVa: number;
  inrushTotalVa: number;
  requiredTransformerVa: number;
  recommendedTransformerVa: number;
  secondaryFullLoadA: number;
  recommendedSecondaryMcbA: number;
  formulaUsed: string;
  steps: string[];
}

const STANDARD_CTRL_TX_VA = [50, 100, 160, 250, 400, 630, 1000, 1600, 2500];
const STANDARD_CTRL_MCB = [2, 4, 6, 10, 16, 20, 25, 32];

export function calculateControlTransformer(
  inputs: ControlTransformerInputs
): ControlTransformerResult {
  const totalSealedVa =
    Math.max(0, inputs.contactorHoldingVa) * Math.max(0, inputs.contactorCountSimultaneous) +
    Math.max(0, inputs.relayAndPilotVa);
  // NEMA / IEC control transformer inrush sizing: Sealed VA + 0.25 × Max Inrush VA (for 85% min pickup voltage)
  const inrushContributionVa = Math.max(0, inputs.maxContactorInrushVa) * 0.25;
  const inrushTotalVa = totalSealedVa + Math.max(0, inputs.maxContactorInrushVa);
  const requiredTransformerVa = (totalSealedVa + inrushContributionVa) * Math.max(1, inputs.safetyFactor);

  const recommendedTransformerVa =
    STANDARD_CTRL_TX_VA.find((va) => va >= requiredTransformerVa) ??
    Math.ceil(requiredTransformerVa / 500) * 500;

  const secondaryFullLoadA = recommendedTransformerVa / inputs.secondaryVoltageV;
  const recommendedSecondaryMcbA =
    STANDARD_CTRL_MCB.find((a) => a >= secondaryFullLoadA * 1.15) ??
    Math.ceil(secondaryFullLoadA * 1.25);

  return {
    totalSealedVa,
    inrushTotalVa,
    requiredTransformerVa,
    recommendedTransformerVa,
    secondaryFullLoadA,
    recommendedSecondaryMcbA,
    formulaUsed:
      'VA_req = (VA_sealed + 0.25 × VA_inrush_max) × SF; I_sec = VA_tx / V_sec',
    steps: [
      `Continuous Sealed Burden: (${inputs.contactorCountSimultaneous} × ${inputs.contactorHoldingVa} VA) + ${inputs.relayAndPilotVa} VA = ${totalSealedVa.toFixed(1)} VA`,
      `Peak Momentary Inrush Load: ${inrushTotalVa.toFixed(1)} VA (25% regulation factor = ${inrushContributionVa.toFixed(1)} VA)`,
      `Required Control Transformer (×${inputs.safetyFactor} SF): ${requiredTransformerVa.toFixed(1)} VA -> Standard ${recommendedTransformerVa} VA`,
      `Secondary Current at ${inputs.secondaryVoltageV}V: ${secondaryFullLoadA.toFixed(2)} A -> Select ${recommendedSecondaryMcbA}A Type-C MCB`,
    ],
  };
}

export type LogicGateType = 'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR' | 'XNOR';

export interface LogicGateEvalResult {
  output: boolean;
  expression: string;
  relayEquivalent: string;
  truthTable: { a: boolean; b: boolean; out: boolean }[];
}

export function evaluateLogicGate(gate: LogicGateType, a: boolean, b: boolean): LogicGateEvalResult {
  const compute = (x: boolean, y: boolean): boolean => {
    switch (gate) {
      case 'AND':
        return x && y;
      case 'OR':
        return x || y;
      case 'NAND':
        return !(x && y);
      case 'NOR':
        return !(x || y);
      case 'XOR':
        return x !== y;
      case 'XNOR':
        return x === y;
    }
  };

  const meta: Record<LogicGateType, { expression: string; relayEquivalent: string }> = {
    AND: {
      expression: 'Y = A · B',
      relayEquivalent: 'Two NO contacts wired in SERIES (Interlock / Permissive)',
    },
    OR: {
      expression: 'Y = A + B',
      relayEquivalent: 'Two NO contacts wired in PARALLEL (Dual Start / Seal-in)',
    },
    NAND: {
      expression: 'Y = (A · B)̅',
      relayEquivalent: 'Two NC contacts in PARALLEL (De-energize only when both active)',
    },
    NOR: {
      expression: 'Y = (A + B)̅',
      relayEquivalent: 'Two NC contacts in SERIES (Emergency Stop / Safety Chain)',
    },
    XOR: {
      expression: 'Y = A ⊕ B',
      relayEquivalent: 'Staircase / Changeover DPDT contacts (Output ON when inputs differ)',
    },
    XNOR: {
      expression: 'Y = (A ⊕ B)̅',
      relayEquivalent: 'Coincidence check (Output ON when both inputs match)',
    },
  };

  const pairs: [boolean, boolean][] = [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ];

  return {
    output: compute(a, b),
    expression: meta[gate].expression,
    relayEquivalent: meta[gate].relayEquivalent,
    truthTable: pairs.map(([x, y]) => ({ a: x, b: y, out: compute(x, y) })),
  };
}

// ============================================================================
// 5. PID CONTROLLER TUNING (ZIEGLER-NICHOLS) & RTD PT100 (IEC 60751)
// ============================================================================

export type PidControllerMode = 'P' | 'PI' | 'PID';

export interface PidTuningInputs {
  processGainK: number;
  deadTimeSecL: number;
  timeConstantSecT: number;
  mode: PidControllerMode;
}

export interface PidTuningResult {
  kp: number;
  tiSec: number;
  tdSec: number;
  kiPerSec: number;
  kdSec: number;
  deadTimeRatio: number;
  controllabilityNote: string;
  formulaUsed: string;
  steps: string[];
}

export function calculatePidTuning(inputs: PidTuningInputs): PidTuningResult {
  const K = Math.max(0.01, inputs.processGainK);
  const L = Math.max(0.1, inputs.deadTimeSecL);
  const T = Math.max(0.1, inputs.timeConstantSecT);
  const ratio = T / (K * L);
  const deadTimeRatio = L / T;

  let kp = ratio;
  let tiSec = 0;
  let tdSec = 0;

  if (inputs.mode === 'P') {
    kp = 1.0 * ratio;
    tiSec = 0;
    tdSec = 0;
  } else if (inputs.mode === 'PI') {
    kp = 0.9 * ratio;
    tiSec = 3.33 * L;
    tdSec = 0;
  } else {
    kp = 1.2 * ratio;
    tiSec = 2.0 * L;
    tdSec = 0.5 * L;
  }

  const kiPerSec = tiSec > 0 ? kp / tiSec : 0;
  const kdSec = kp * tdSec;

  const controllabilityNote =
    deadTimeRatio < 0.2
      ? 'Easy to control (L/T < 0.2): Standard PI/PID gives fast, stable response.'
      : deadTimeRatio <= 1.0
      ? 'Moderate dead time (0.2 ≤ L/T ≤ 1.0): PID tuning effective; consider gentle detuning (0.7×Kp) to reduce overshoot.'
      : 'Dead-time dominant process (L/T > 1.0): Standard PID may oscillate; use PI with conservative gain or Smith Predictor.';

  return {
    kp,
    tiSec,
    tdSec,
    kiPerSec,
    kdSec,
    deadTimeRatio,
    controllabilityNote,
    formulaUsed:
      inputs.mode === 'PID'
        ? 'Ziegler-Nichols FOPDT: Kp = 1.2·T/(K·L), Ti = 2·L, Td = 0.5·L'
        : inputs.mode === 'PI'
        ? 'Ziegler-Nichols FOPDT: Kp = 0.9·T/(K·L), Ti = 3.33·L'
        : 'Ziegler-Nichols FOPDT: Kp = T/(K·L)',
    steps: [
      `Process Parameters: Gain K = ${K}, Dead Time L = ${L} s, Time Constant T = ${T} s (L/T = ${deadTimeRatio.toFixed(2)})`,
      `Proportional Gain Kp = ${kp.toFixed(3)}`,
      tiSec > 0
        ? `Integral Time Ti = ${tiSec.toFixed(2)} s (Ki = Kp/Ti = ${kiPerSec.toFixed(4)} s⁻¹)`
        : 'Integral Action: Disabled (P-only mode)',
      tdSec > 0
        ? `Derivative Time Td = ${tdSec.toFixed(2)} s (Kd = Kp×Td = ${kdSec.toFixed(3)} s)`
        : 'Derivative Action: Disabled',
    ],
  };
}

// IEC 60751 Callendar-Van Dusen constants for PT100 (alpha = 0.00385)
const PT100_R0 = 100;
const PT100_A = 3.9083e-3;
const PT100_B = -5.775e-7;
const PT100_C = -4.183e-12;

export function pt100TempToOhm(tempC: number): number {
  const t = Math.max(-200, Math.min(850, tempC));
  if (t >= 0) {
    return PT100_R0 * (1 + PT100_A * t + PT100_B * t * t);
  }
  return PT100_R0 * (1 + PT100_A * t + PT100_B * t * t + PT100_C * (t - 100) * t * t * t);
}

export function pt100OhmToTemp(ohm: number): number {
  // Binary search over IEC 60751 monotonic range [-200°C, 850°C] for high precision (<0.001°C)
  let low = -200;
  let high = 850;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (pt100TempToOhm(mid) < ohm) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return (low + high) / 2;
}

// ============================================================================
// 6. VFD QUICK START COMMISSIONING ENGINE (BY MOTOR LOAD PROFILE)
// ============================================================================

export type VfdLoadProfileId =
  | 'centrifugal_pump'
  | 'hvac_fan'
  | 'conveyor'
  | 'compressor'
  | 'mixer_extruder'
  | 'crane_hoist';

export type VfdInertiaLevel = 'low' | 'medium' | 'high';
export type VfdCommandSource = 'keypad' | 'two_wire' | 'three_wire' | 'modbus_485';
export type VfdSpeedRefSource = 'keypad' | 'analog_4_20ma' | 'analog_0_10v' | 'modbus_485';

export interface VfdLoadProfileMeta {
  id: VfdLoadProfileId;
  name: string;
  torqueCategory: 'Variable Torque' | 'Constant Torque' | 'Regenerative / High Torque';
  shortNote: string;
  dutyClass: 'Normal Duty (110%)' | 'Heavy Duty (150%)';
  dutyMultiplier: number;
  vfCurveType: 'Quadratic (VT)' | 'Linear (CT)' | 'Sensorless Vector (SVC)';
  controlMode: string;
  defaultMinFreqHz: number;
  defaultMaxFreqHz: number;
  baseAccelSec: number;
  baseDecelSec: number;
  stopMode: string;
  torqueBoostPercent: number;
  currentLimitPercent: number;
  carrierFreqKhz: number;
  flyingStart: boolean;
  slipCompensation: boolean;
  energyOptimization: boolean;
  brakingResistorRequired: boolean;
  commissioningNote: string;
}

export const VFD_LOAD_PROFILES: VfdLoadProfileMeta[] = [
  {
    id: 'centrifugal_pump',
    name: 'Centrifugal Pump',
    torqueCategory: 'Variable Torque',
    shortNote: 'Quadratic torque (T ∝ N²), cube-law energy saving, prevents water hammer',
    dutyClass: 'Normal Duty (110%)',
    dutyMultiplier: 1.05,
    vfCurveType: 'Quadratic (VT)',
    controlMode: 'Quadratic V/f (Variable Torque)',
    defaultMinFreqHz: 20,
    defaultMaxFreqHz: 50,
    baseAccelSec: 10,
    baseDecelSec: 15,
    stopMode: 'Ramp-to-Stop (Anti-Water Hammer)',
    torqueBoostPercent: 1.0,
    currentLimitPercent: 115,
    carrierFreqKhz: 4,
    flyingStart: true,
    slipCompensation: false,
    energyOptimization: true,
    brakingResistorRequired: false,
    commissioningNote:
      'Set Min Frequency ≥ 20 Hz to maintain discharge head and avoid pump dead-heading. Use smooth deceleration ramp to eliminate pipe water hammer.',
  },
  {
    id: 'hvac_fan',
    name: 'HVAC Fan / Blower',
    torqueCategory: 'Variable Torque',
    shortNote: 'High windmilling inertia, quiet airflow, flying start catch-on-the-fly',
    dutyClass: 'Normal Duty (110%)',
    dutyMultiplier: 1.05,
    vfCurveType: 'Quadratic (VT)',
    controlMode: 'Quadratic V/f + Flying Start',
    defaultMinFreqHz: 15,
    defaultMaxFreqHz: 50,
    baseAccelSec: 18,
    baseDecelSec: 30,
    stopMode: 'Coast-to-Stop (Avoid DC Overvoltage)',
    torqueBoostPercent: 0.5,
    currentLimitPercent: 115,
    carrierFreqKhz: 6,
    flyingStart: true,
    slipCompensation: false,
    energyOptimization: true,
    brakingResistorRequired: false,
    commissioningNote:
      'Enable Flying Start (Speed Search) to safely catch a windmilling fan without overcurrent trip. Use Coast-to-Stop or long deceleration for high-inertia impellers.',
  },
  {
    id: 'conveyor',
    name: 'Belt / Roller Conveyor',
    torqueCategory: 'Constant Torque',
    shortNote: 'Loaded start breakaway torque, controlled stopping & slip compensation',
    dutyClass: 'Heavy Duty (150%)',
    dutyMultiplier: 1.25,
    vfCurveType: 'Linear (CT)',
    controlMode: 'Linear V/f + Slip Compensation',
    defaultMinFreqHz: 5,
    defaultMaxFreqHz: 50,
    baseAccelSec: 6,
    baseDecelSec: 6,
    stopMode: 'Ramp + DC Injection Brake (0.8s)',
    torqueBoostPercent: 3.5,
    currentLimitPercent: 150,
    carrierFreqKhz: 4,
    flyingStart: false,
    slipCompensation: true,
    energyOptimization: false,
    brakingResistorRequired: false,
    commissioningNote:
      'Enable S-curve smoothing (0.5–1.0 s) on accel/decel to prevent product tipping on loaded conveyors, and verify heavy-duty 150% overload rating.',
  },
  {
    id: 'compressor',
    name: 'Air / Chiller Compressor',
    torqueCategory: 'Constant Torque',
    shortNote: 'High breakaway torque, strict minimum speed floor for oil lubrication',
    dutyClass: 'Heavy Duty (150%)',
    dutyMultiplier: 1.25,
    vfCurveType: 'Sensorless Vector (SVC)',
    controlMode: 'Open-Loop Sensorless Vector (SVC)',
    defaultMinFreqHz: 25,
    defaultMaxFreqHz: 50,
    baseAccelSec: 8,
    baseDecelSec: 10,
    stopMode: 'Ramp-to-Stop (Unloaded)',
    torqueBoostPercent: 4.5,
    currentLimitPercent: 150,
    carrierFreqKhz: 4,
    flyingStart: false,
    slipCompensation: true,
    energyOptimization: false,
    brakingResistorRequired: false,
    commissioningNote:
      'Maintain Min Frequency ≥ 25 Hz (or manufacturer spec) to protect compressor oil lubrication and shaft cooling. Perform static/rotating motor auto-tune before first run.',
  },
  {
    id: 'mixer_extruder',
    name: 'Mixer / Agitator / Extruder',
    torqueCategory: 'Constant Torque',
    shortNote: 'High viscous starting torque, steady low-speed regulation under heavy load',
    dutyClass: 'Heavy Duty (150%)',
    dutyMultiplier: 1.25,
    vfCurveType: 'Sensorless Vector (SVC)',
    controlMode: 'Open-Loop Sensorless Vector (SVC)',
    defaultMinFreqHz: 10,
    defaultMaxFreqHz: 50,
    baseAccelSec: 10,
    baseDecelSec: 12,
    stopMode: 'Ramp-to-Stop',
    torqueBoostPercent: 5.0,
    currentLimitPercent: 150,
    carrierFreqKhz: 4,
    flyingStart: false,
    slipCompensation: true,
    energyOptimization: false,
    brakingResistorRequired: false,
    commissioningNote:
      'Run motor ID auto-tune for accurate low-speed torque control. If running continuously below 25 Hz at full torque, add an external forced-cooling motor blower.',
  },
  {
    id: 'crane_hoist',
    name: 'Crane / Hoist / Vertical Lift',
    torqueCategory: 'Regenerative / High Torque',
    shortNote: 'Overhauling load, mechanical brake relay interlock & dynamic braking resistor',
    dutyClass: 'Heavy Duty (150%)',
    dutyMultiplier: 1.35,
    vfCurveType: 'Sensorless Vector (SVC)',
    controlMode: 'Flux Vector + Mechanical Brake Logic',
    defaultMinFreqHz: 2,
    defaultMaxFreqHz: 50,
    baseAccelSec: 4,
    baseDecelSec: 4,
    stopMode: 'Ramp + Mechanical Brake Control',
    torqueBoostPercent: 6.0,
    currentLimitPercent: 165,
    carrierFreqKhz: 4,
    flyingStart: false,
    slipCompensation: true,
    energyOptimization: false,
    brakingResistorRequired: true,
    commissioningNote:
      'MANDATORY: Install an external dynamic braking resistor and configure a dedicated VFD relay output for mechanical brake open/close torque proving. Never enable Coast-to-Stop or Flying Start on vertical hoists.',
  },
];

export interface VfdQuickStartInputs {
  loadProfile: VfdLoadProfileId;
  motorPowerKw: number;
  ratedVoltageV: number;
  ratedFreqHz: number;
  ratedRpm: number;
  nameplateFlcA?: number | null;
  loadInertia: VfdInertiaLevel;
  commandSource: VfdCommandSource;
  speedRefSource: VfdSpeedRefSource;
  overrideMinFreqHz?: number | null;
  overrideMaxFreqHz?: number | null;
  overrideAccelSec?: number | null;
  overrideDecelSec?: number | null;
}

export interface VfdQuickStartParamRow {
  group: 'Motor Nameplate' | 'Speed & Ramps' | 'Control & Torque' | 'I/O & Protection';
  parameter: string;
  recommendedValue: string;
  rationale: string;
}

export interface VfdQuickStartResult {
  profile: VfdLoadProfileMeta;
  effectiveMotorFlcA: number;
  flcSource: 'nameplate' | 'calculated';
  poles: number;
  syncSpeedRpm: number;
  slipPercent: number;
  recommendedVfdKw: number;
  thermalOverloadA: number;
  currentLimitA: number;
  currentLimitPercent: number;
  minFreqHz: number;
  maxFreqHz: number;
  baseFreqHz: number;
  accelTimeSec: number;
  decelTimeSec: number;
  vfRatio: number;
  commandSourceLabel: string;
  speedRefLabel: string;
  vfCurvePoints: { freqHz: number; voltageV: number }[];
  warnings: string[];
  parameters: VfdQuickStartParamRow[];
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
}

const COMMAND_SOURCE_LABELS: Record<VfdCommandSource, string> = {
  keypad: 'Local VFD Keypad (RUN / STOP)',
  two_wire: '2-Wire Terminal Control (DI1 FWD / DI2 REV)',
  three_wire: '3-Wire Pushbutton Control (DI1 Start NO / DI2 Stop NC)',
  modbus_485: 'Modbus RTU (RS-485 PLC Control Word)',
};

const SPEED_REF_LABELS: Record<VfdSpeedRefSource, string> = {
  keypad: 'Local Keypad Digital Frequency',
  analog_4_20ma: 'Analog Input AI1 (4–20 mA Current Loop)',
  analog_0_10v: 'Analog Input AI1 (0–10 V DC / External Potentiometer)',
  modbus_485: 'Modbus RTU (RS-485 Frequency Register)',
};

export function calculateVfdQuickStart(inputs: VfdQuickStartInputs): VfdQuickStartResult {
  const profile =
    VFD_LOAD_PROFILES.find((p) => p.id === inputs.loadProfile) ?? VFD_LOAD_PROFILES[0];

  const P = Math.max(0.25, inputs.motorPowerKw || 0.25);
  const V = Math.max(200, inputs.ratedVoltageV || 415);
  const fBase = Math.max(25, Math.min(120, inputs.ratedFreqHz || 50));
  const rpm = Math.max(300, Math.min(3600, inputs.ratedRpm || 1450));

  // Estimate pole count from rated RPM & base frequency (closest even pole count 2, 4, 6, 8)
  const rawPoles = (120 * fBase) / rpm;
  const standardPoles = [2, 4, 6, 8, 10, 12];
  const poles = standardPoles.reduce((best, curr) =>
    Math.abs(curr - rawPoles) < Math.abs(best - rawPoles) ? curr : best
  );
  const syncSpeedRpm = (120 * fBase) / poles;
  const slipPercent = Math.max(0, Math.min(12, ((syncSpeedRpm - rpm) / syncSpeedRpm) * 100));

  // Motor FLC: use nameplate if provided (> 0), otherwise calculate from 3-phase power (eff 0.90, PF 0.85)
  const hasNameplateFlc =
    typeof inputs.nameplateFlcA === 'number' &&
    Number.isFinite(inputs.nameplateFlcA) &&
    inputs.nameplateFlcA > 0;
  const calculatedFlc = (P * 1000) / (Math.sqrt(3) * V * 0.9 * 0.85);
  const effectiveMotorFlcA = hasNameplateFlc ? inputs.nameplateFlcA! : calculatedFlc;
  const flcSource: 'nameplate' | 'calculated' = hasNameplateFlc ? 'nameplate' : 'calculated';

  // Recommended standard VFD kW rating based on profile duty multiplier
  const requiredKwRaw = P * profile.dutyMultiplier;
  const recommendedVfdKw =
    STANDARD_VFD_KW.find((kw) => kw >= requiredKwRaw) ?? Math.ceil(requiredKwRaw / 50) * 50;

  // Power-size factor & inertia multiplier for realistic accel/decel ramp times
  const powerRampFactor = P <= 5.5 ? 0.8 : P <= 22 ? 1.0 : P <= 75 ? 1.35 : 1.75;
  const inertiaFactor =
    inputs.loadInertia === 'low' ? 0.75 : inputs.loadInertia === 'high' ? 1.6 : 1.0;

  const autoAccel = Math.max(1.5, Math.round(profile.baseAccelSec * powerRampFactor * inertiaFactor * 2) / 2);
  const autoDecel = Math.max(1.5, Math.round(profile.baseDecelSec * powerRampFactor * inertiaFactor * 2) / 2);

  const defaultMaxHz = fBase;
  const defaultMinHz = Math.min(profile.defaultMinFreqHz, fBase * 0.7);

  const minFreqHz =
    typeof inputs.overrideMinFreqHz === 'number' && Number.isFinite(inputs.overrideMinFreqHz)
      ? Math.max(0, Math.min(fBase, inputs.overrideMinFreqHz))
      : defaultMinHz;
  const maxFreqHz =
    typeof inputs.overrideMaxFreqHz === 'number' && Number.isFinite(inputs.overrideMaxFreqHz)
      ? Math.max(Math.max(5, minFreqHz), Math.min(120, inputs.overrideMaxFreqHz))
      : defaultMaxHz;
  const accelTimeSec =
    typeof inputs.overrideAccelSec === 'number' && Number.isFinite(inputs.overrideAccelSec)
      ? Math.max(0.5, inputs.overrideAccelSec)
      : autoAccel;
  const decelTimeSec =
    typeof inputs.overrideDecelSec === 'number' && Number.isFinite(inputs.overrideDecelSec)
      ? Math.max(0.5, inputs.overrideDecelSec)
      : autoDecel;

  const thermalOverloadA = effectiveMotorFlcA * 1.05;
  const currentLimitPercent = profile.currentLimitPercent;
  const currentLimitA = effectiveMotorFlcA * (currentLimitPercent / 100);
  const vfRatio = V / fBase;

  // Build V/f Characteristic Curve Points (0 Hz to max(fBase, maxFreqHz))
  const curveMaxHz = Math.max(fBase, maxFreqHz);
  const boostV = V * (profile.torqueBoostPercent / 100);
  const vfCurvePoints: { freqHz: number; voltageV: number }[] = [];
  const sampleCount = 10;
  for (let i = 0; i <= sampleCount; i += 1) {
    const f = (curveMaxHz * i) / sampleCount;
    let vOut = V;
    if (f < fBase) {
      const ratio = f / fBase;
      if (profile.vfCurveType === 'Quadratic (VT)') {
        // Quadratic variable-torque voltage reduction for flux & core-loss savings
        vOut = boostV + (V - boostV) * Math.pow(ratio, 1.75);
      } else {
        // Linear V/f or SVC base flux profile with low-frequency IR boost
        vOut = boostV + (V - boostV) * ratio;
      }
    }
    vfCurvePoints.push({
      freqHz: Number(f.toFixed(1)),
      voltageV: Number(Math.min(V, vOut).toFixed(1)),
    });
  }

  const commandSourceLabel = COMMAND_SOURCE_LABELS[inputs.commandSource];
  const speedRefLabel = SPEED_REF_LABELS[inputs.speedRefSource];

  const warnings: string[] = [];
  if (profile.brakingResistorRequired || (inputs.loadInertia === 'high' && decelTimeSec < 12 && profile.id !== 'hvac_fan')) {
    warnings.push(
      'External dynamic braking resistor recommended/required to absorb regenerative energy and prevent DC bus Overvoltage (OV) faults during deceleration.'
    );
  }
  if (profile.id === 'crane_hoist') {
    warnings.push(
      'Vertical Hoist Safety: Configure VFD relay output for mechanical brake release with torque proving; keep Flying Start OFF and Coast-to-Stop DISABLED.'
    );
  }
  if (profile.id === 'compressor' && minFreqHz < 20) {
    warnings.push(
      'Compressor Lubrication Alert: Minimum frequency below 20 Hz may starve oil circulation—verify compressor OEM minimum speed.'
    );
  }
  if (maxFreqHz > fBase) {
    warnings.push(
      `Field Weakening Active (${maxFreqHz} Hz > ${fBase} Hz base): Motor torque drops inversely with speed above base frequency.`
    );
  }
  if (minFreqHz < 20 && profile.torqueCategory !== 'Variable Torque') {
    warnings.push(
      'Continuous low-speed operation (< 20 Hz) at full torque reduces shaft-mounted fan cooling—verify motor thermal class or add an external blower.'
    );
  }

  const parameters: VfdQuickStartParamRow[] = [
    {
      group: 'Motor Nameplate',
      parameter: 'Motor Rated Power',
      recommendedValue: `${P.toFixed(2)} kW`,
      rationale: `Standard VFD Frame: ${recommendedVfdKw} kW (${profile.dutyClass})`,
    },
    {
      group: 'Motor Nameplate',
      parameter: 'Motor Rated Voltage',
      recommendedValue: `${V} V (3Φ)`,
      rationale: `Matches motor nameplate winding voltage (${vfRatio.toFixed(2)} V/Hz base)`,
    },
    {
      group: 'Motor Nameplate',
      parameter: 'Motor Base Frequency',
      recommendedValue: `${fBase} Hz`,
      rationale: 'Transition point from constant flux to field-weakening region',
    },
    {
      group: 'Motor Nameplate',
      parameter: 'Motor Rated Speed (RPM)',
      recommendedValue: `${rpm} RPM (${poles}-Pole)`,
      rationale: `Sync speed ${syncSpeedRpm.toFixed(0)} RPM · Rated slip ${slipPercent.toFixed(1)}%`,
    },
    {
      group: 'Motor Nameplate',
      parameter: 'Motor Rated Current (FLA)',
      recommendedValue: `${effectiveMotorFlcA.toFixed(2)} A`,
      rationale:
        flcSource === 'nameplate'
          ? 'Entered directly from motor nameplate'
          : 'Estimated at 90% eff, 0.85 PF — verify exact motor nameplate',
    },
    {
      group: 'Speed & Ramps',
      parameter: 'Minimum Frequency (f_min)',
      recommendedValue: `${minFreqHz.toFixed(1)} Hz`,
      rationale:
        profile.id === 'centrifugal_pump'
          ? 'Maintains minimum head & prevents pump dead-heading'
          : profile.id === 'compressor'
          ? 'Protects compressor lubrication oil pressure'
          : 'Safe low-speed operating floor for this load',
    },
    {
      group: 'Speed & Ramps',
      parameter: 'Maximum Frequency (f_max)',
      recommendedValue: `${maxFreqHz.toFixed(1)} Hz`,
      rationale:
        maxFreqHz > fBase
          ? 'Overspeed operation (constant power / reduced torque above base Hz)'
          : 'Matches rated nameplate synchronous ceiling',
    },
    {
      group: 'Speed & Ramps',
      parameter: 'Acceleration Time (T_acc)',
      recommendedValue: `${accelTimeSec.toFixed(1)} s`,
      rationale: `Scaled for ${P} kW motor & ${inputs.loadInertia} load inertia to avoid OC trip`,
    },
    {
      group: 'Speed & Ramps',
      parameter: 'Deceleration Time (T_dec)',
      recommendedValue: `${decelTimeSec.toFixed(1)} s`,
      rationale: `Controlled deceleration for ${profile.name.toLowerCase()} inertia`,
    },
    {
      group: 'Control & Torque',
      parameter: 'Control Mode / V/f Pattern',
      recommendedValue: profile.controlMode,
      rationale: `Curve: ${profile.vfCurveType} · Slip Comp: ${profile.slipCompensation ? 'ON' : 'OFF'}`,
    },
    {
      group: 'Control & Torque',
      parameter: 'Stop Method',
      recommendedValue: profile.stopMode,
      rationale: profile.brakingResistorRequired
        ? 'Requires external braking chopper & resistor'
        : 'Prevents mechanical shock and DC bus overvoltage',
    },
    {
      group: 'Control & Torque',
      parameter: 'Low-Speed Torque Boost',
      recommendedValue: `${profile.torqueBoostPercent.toFixed(1)} %`,
      rationale: 'Compensates stator IR voltage drop during breakaway start',
    },
    {
      group: 'Control & Torque',
      parameter: 'Flying Start & Energy Opt.',
      recommendedValue: `Flying: ${profile.flyingStart ? 'ON' : 'OFF'} · Eco: ${profile.energyOptimization ? 'ON' : 'OFF'}`,
      rationale: profile.flyingStart
        ? 'Catches spinning rotor smoothly without tripping'
        : 'Disabled for safe loaded or vertical starts',
    },
    {
      group: 'I/O & Protection',
      parameter: 'Run / Stop Command Source',
      recommendedValue: commandSourceLabel,
      rationale: 'Primary start/stop control channel during commissioning',
    },
    {
      group: 'I/O & Protection',
      parameter: 'Speed Reference Source',
      recommendedValue: speedRefLabel,
      rationale: 'Frequency setpoint channel (scaled from f_min to f_max)',
    },
    {
      group: 'I/O & Protection',
      parameter: 'Motor Thermal Overload (I²t)',
      recommendedValue: `${thermalOverloadA.toFixed(2)} A (105% FLA)`,
      rationale: 'Electronic motor thermal protection trips before winding overheat',
    },
    {
      group: 'I/O & Protection',
      parameter: 'Current Limit & Carrier Freq.',
      recommendedValue: `${currentLimitA.toFixed(1)} A (${currentLimitPercent}%) · ${profile.carrierFreqKhz} kHz`,
      rationale: 'Limits peak torque current while balancing IGBT heat & audible noise',
    },
  ];

  return {
    profile,
    effectiveMotorFlcA,
    flcSource,
    poles,
    syncSpeedRpm,
    slipPercent,
    recommendedVfdKw,
    thermalOverloadA,
    currentLimitA,
    currentLimitPercent,
    minFreqHz,
    maxFreqHz,
    baseFreqHz: fBase,
    accelTimeSec,
    decelTimeSec,
    vfRatio,
    commandSourceLabel,
    speedRefLabel,
    vfCurvePoints,
    warnings,
    parameters,
    formulaUsed:
      'I_FLC = (P×1000)/(√3×V×η×PF); I_OL = 1.05 × I_FLC; I_lim = (Limit%/100) × I_FLC; V/f = V_rated / f_base',
    steps: [
      `Selected Load Profile: ${profile.name} (${profile.torqueCategory}, ${profile.dutyClass})`,
      `Motor Electrical Data: ${P} kW, ${V} V 3Φ, ${fBase} Hz, ${rpm} RPM (${poles}-pole, slip ${slipPercent.toFixed(1)}%), FLA = ${effectiveMotorFlcA.toFixed(2)} A (${flcSource})`,
      `Drive Selection: ${P} kW × ${profile.dutyMultiplier} duty multiplier = ${requiredKwRaw.toFixed(2)} kW -> Standard ${recommendedVfdKw} kW VFD`,
      `Commissioning Ramps (${inputs.loadInertia} inertia): Accel = ${accelTimeSec.toFixed(1)} s, Decel = ${decelTimeSec.toFixed(1)} s, Limits = ${minFreqHz.toFixed(1)}–${maxFreqHz.toFixed(1)} Hz`,
      `Protection Settings: Thermal Overload = ${thermalOverloadA.toFixed(2)} A, Current Limit = ${currentLimitA.toFixed(1)} A (${currentLimitPercent}%), Carrier = ${profile.carrierFreqKhz} kHz`,
    ],
    recommendationEn: `${profile.commissioningNote} Verify motor rotation direction at low speed (5–10 Hz) before coupling to full load.`,
  };
}

