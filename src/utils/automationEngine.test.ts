import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAnalogScaling,
  calculateControlTransformer,
  calculateModbusScada,
  calculatePidTuning,
  calculatePlcSystem,
  calculateVfdQuickStart,
  calculateVfdSizing,
  evaluateLadderLogic,
  evaluateLogicGate,
  pt100OhmToTemp,
  pt100TempToOhm,
} from './automationEngine';

test('PLC system sizing computes spare I/O, modules, 24V SMPS, and scan time accurately', () => {
  const res = calculatePlcSystem({
    diCount: 24,
    doCount: 16,
    aiCount: 6,
    aoCount: 2,
    sparePercent: 20,
    diPerModule: 16,
    doPerModule: 16,
    aiPerModule: 8,
    aoPerModule: 4,
    cpuCurrentMa: 500,
    fieldLoadCurrentMa: 1500,
    programSteps: 4000,
    scanUsPerStep: 0.5,
    upsBackupMinutes: 30,
  });

  assert.equal(res.requiredDi, 29);
  assert.equal(res.requiredDo, 20);
  assert.equal(res.requiredAi, 8);
  assert.equal(res.requiredAo, 3);
  assert.equal(res.diModules, 2);
  assert.equal(res.doModules, 2);
  assert.equal(res.aiModules, 1);
  assert.equal(res.aoModules, 1);
  assert.equal(res.totalExpansionModules, 6);
  assert.ok(res.recommendedSmpsA >= 5);
  assert.ok(res.estimatedScanTimeMs > 2 && res.estimatedScanTimeMs < 5);
});

test('Real Ladder Logic simulator enforces DOL latching, FWD/REV mutual interlock, and Star-Delta timer', () => {
  const idle = {
    mainCoil: false,
    auxCoil1: false,
    auxCoil2: false,
    faultLight: false,
    timerDone: false,
    statusText: '',
  };

  // DOL Start press energizes Q0.0, releasing Start keeps Q0.0 latched
  const started = evaluateLadderLogic(
    'dol_latch',
    {
      startPb: true,
      startRevPb: false,
      stopPbNc: true,
      eStopNc: true,
      overloadNc: true,
      lowSensor: false,
      highSensor: false,
      timerElapsedSec: 0,
      timerPresetSec: 5,
    },
    idle
  );
  assert.equal(started.mainCoil, true);

  const latched = evaluateLadderLogic(
    'dol_latch',
    {
      startPb: false,
      startRevPb: false,
      stopPbNc: true,
      eStopNc: true,
      overloadNc: true,
      lowSensor: false,
      highSensor: false,
      timerElapsedSec: 0,
      timerPresetSec: 5,
    },
    started
  );
  assert.equal(latched.mainCoil, true);

  // FWD/REV interlock blocks REV while FWD is running
  const revBlocked = evaluateLadderLogic(
    'fwd_rev',
    {
      startPb: false,
      startRevPb: true,
      stopPbNc: true,
      eStopNc: true,
      overloadNc: true,
      lowSensor: false,
      highSensor: false,
      timerElapsedSec: 0,
      timerPresetSec: 5,
    },
    started
  );
  assert.equal(revBlocked.auxCoil1, false);

  // Star-Delta switches from Star (Q0.1) to Delta (Q0.2) when TON timer reaches preset
  const inStar = evaluateLadderLogic(
    'star_delta',
    {
      startPb: true,
      startRevPb: false,
      stopPbNc: true,
      eStopNc: true,
      overloadNc: true,
      lowSensor: false,
      highSensor: false,
      timerElapsedSec: 2,
      timerPresetSec: 5,
    },
    idle
  );
  assert.equal(inStar.mainCoil, true);
  assert.equal(inStar.auxCoil1, true);
  assert.equal(inStar.auxCoil2, false);

  const inDelta = evaluateLadderLogic(
    'star_delta',
    {
      startPb: false,
      startRevPb: false,
      stopPbNc: true,
      eStopNc: true,
      overloadNc: true,
      lowSensor: false,
      highSensor: false,
      timerElapsedSec: 5,
      timerPresetSec: 5,
    },
    inStar
  );
  assert.equal(inDelta.auxCoil1, false);
  assert.equal(inDelta.auxCoil2, true);
});

test('VFD sizing calculates cube-law energy savings at 40Hz (51.2% power -> 48.8% savings)', () => {
  const res = calculateVfdSizing({
    motorPowerKw: 15,
    voltageV: 415,
    ratedFreqHz: 50,
    operatingFreqHz: 40,
    poles: 4,
    slipPercent: 3,
    efficiencyPercent: 90,
    powerFactor: 0.85,
    torqueType: 'variable',
    dutyClass: 'normal_110',
    ambientTempC: 40,
    carrierFreqKhz: 4,
    brakingDutyPercent: 10,
  });

  assert.equal(res.syncSpeedRpm, 1500);
  assert.ok(Math.abs(res.operatingPowerKw - 15 * 0.512) < 0.01);
  assert.ok(Math.abs(res.energySavingsPercent - 48.8) < 0.05);
  assert.equal(res.recommendedVfdKw, 18.5);
  assert.equal(res.lineReactorNeeded, true);
});

test('SCADA 4-20mA scaling converts 12mA -> 50% -> 13824 Siemens raw count and detects wire break', () => {
  const res = calculateAnalogScaling({
    signalType: '4_20ma',
    measuredSignal: 12,
    engMin: 0,
    engMax: 10,
    engUnit: 'bar',
    plcRange: 'siemens_27648',
    loopSupplyV: 24,
    transmitterMinV: 12,
    plcInputOhm: 250,
    cableLoopOhm: 40,
  });

  assert.equal(res.percentScale, 50);
  assert.equal(res.engineeringValue, 5);
  assert.equal(res.plcRawCount, 13824);
  assert.equal(res.signalStatus, 'NORMAL');
  assert.equal(res.maxAllowableLoopOhm, 600);
  assert.equal(res.loopStatus, 'PASS');

  const broken = calculateAnalogScaling({
    signalType: '4_20ma',
    measuredSignal: 2.1,
    engMin: 0,
    engMax: 100,
    engUnit: '°C',
    plcRange: 'siemens_27648',
    loopSupplyV: 24,
    transmitterMinV: 12,
    plcInputOhm: 250,
    cableLoopOhm: 40,
  });
  assert.equal(broken.signalStatus, 'UNDER_RANGE_WIRE_BREAK');
});

test('Modbus RTU polling, Control Transformer VA, Logic Gates, PID Ziegler-Nichols, and PT100 IEC 60751', () => {
  const modbus = calculateModbusScada({
    baudRate: 9600,
    slaveCount: 10,
    registersPerSlave: 10,
    turnaroundMs: 20,
    scadaTags: 500,
    logIntervalSec: 5,
    retentionDays: 30,
  });
  assert.ok(modbus.totalPollCycleMs > 500 && modbus.scansPerSecond > 0.5);

  const tx = calculateControlTransformer({
    contactorHoldingVa: 15,
    contactorCountSimultaneous: 6,
    maxContactorInrushVa: 180,
    relayAndPilotVa: 35,
    secondaryVoltageV: 24,
    safetyFactor: 1.25,
  });
  assert.equal(tx.recommendedTransformerVa, 250);

  const xor = evaluateLogicGate('XOR', true, false);
  assert.equal(xor.output, true);
  assert.equal(xor.truthTable.length, 4);

  const pid = calculatePidTuning({
    processGainK: 2,
    deadTimeSecL: 4,
    timeConstantSecT: 20,
    mode: 'PID',
  });
  assert.ok(Math.abs(pid.kp - 3.0) < 0.001);
  assert.equal(pid.tiSec, 8);
  assert.equal(pid.tdSec, 2);

  // IEC 60751 PT100 standard checkpoints: 0°C = 100.00Ω, 100°C = 138.51Ω
  assert.ok(Math.abs(pt100TempToOhm(0) - 100) < 0.001);
  assert.ok(Math.abs(pt100TempToOhm(100) - 138.5055) < 0.01);
  assert.ok(Math.abs(pt100OhmToTemp(138.5055) - 100) < 0.01);
});

test('VFD Quick Start selects quadratic V/f for centrifugal pumps and scales ramps with inertia', () => {
  const lowInertia = calculateVfdQuickStart({
    loadProfile: 'centrifugal_pump',
    motorPowerKw: 15,
    ratedVoltageV: 415,
    ratedFreqHz: 50,
    ratedRpm: 1455,
    loadInertia: 'low',
    commandSource: 'two_wire',
    speedRefSource: 'analog_4_20ma',
  });

  const highInertia = calculateVfdQuickStart({
    loadProfile: 'centrifugal_pump',
    motorPowerKw: 15,
    ratedVoltageV: 415,
    ratedFreqHz: 50,
    ratedRpm: 1455,
    loadInertia: 'high',
    commandSource: 'two_wire',
    speedRefSource: 'analog_4_20ma',
  });

  assert.equal(lowInertia.profile.vfCurveType, 'Quadratic (VT)');
  assert.equal(lowInertia.profile.flyingStart, true);
  assert.equal(lowInertia.poles, 4);
  assert.equal(lowInertia.flcSource, 'calculated');
  assert.equal(lowInertia.recommendedVfdKw, 18.5);
  assert.ok(highInertia.accelTimeSec > lowInertia.accelTimeSec);
  assert.ok(highInertia.decelTimeSec > lowInertia.decelTimeSec);
  // At 25 Hz (50% speed), quadratic V/f outputs significantly less than 50% voltage (207.5V)
  const midPoint = lowInertia.vfCurvePoints.find((pt) => pt.freqHz === 25);
  assert.ok(midPoint && midPoint.voltageV < 150);
  assert.ok(lowInertia.parameters.length >= 15);
});

test('VFD Quick Start enforces heavy-duty braking resistor & safety rules for Crane/Hoist and Compressor min speed', () => {
  const hoist = calculateVfdQuickStart({
    loadProfile: 'crane_hoist',
    motorPowerKw: 11,
    ratedVoltageV: 415,
    ratedFreqHz: 50,
    ratedRpm: 1450,
    nameplateFlcA: 21.4,
    loadInertia: 'medium',
    commandSource: 'three_wire',
    speedRefSource: 'analog_0_10v',
  });

  assert.equal(hoist.flcSource, 'nameplate');
  assert.equal(hoist.effectiveMotorFlcA, 21.4);
  assert.equal(hoist.profile.brakingResistorRequired, true);
  assert.equal(hoist.profile.flyingStart, false);
  assert.equal(hoist.recommendedVfdKw, 15);
  assert.ok(hoist.currentLimitPercent >= 160);
  assert.ok(hoist.warnings.some((w) => w.includes('Vertical Hoist Safety')));

  const compressor = calculateVfdQuickStart({
    loadProfile: 'compressor',
    motorPowerKw: 22,
    ratedVoltageV: 415,
    ratedFreqHz: 50,
    ratedRpm: 2920,
    loadInertia: 'medium',
    commandSource: 'modbus_485',
    speedRefSource: 'modbus_485',
  });

  assert.equal(compressor.poles, 2);
  assert.ok(compressor.minFreqHz >= 25);
  assert.equal(compressor.profile.vfCurveType, 'Sensorless Vector (SVC)');
});
