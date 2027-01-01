import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CABLE_INPUT,
  designCable,
  formatCableSizeBd,
} from './cableEngine';

test('Case 1: 200 kW, PF 0.85, 230 V Single-Phase — exact current, critical warning, phase preserved, parallel runs separated, never fake PASS', () => {
  const report = designCable({
    ...DEFAULT_CABLE_INPUT,
    inputMode: 'kW',
    loadValue: 200,
    phase: '1-phase',
    voltageV: 230,
    pf: 0.85,
    oneWayLengthM: 30,
    prospectiveFaultKA: 15,
    earthFaultKA: 15,
    disconnectionTimeS: 0.2,
    siteDataConfirmed: true,
  });

  // I = (200 * 1000) / (230 * 0.85) = 1023.02 A
  assert.ok(Math.abs(report.loadCurrentA - 1023.02) < 0.05);
  // NEVER automatically change user's phase selection
  assert.equal(report.input.phase, '1-phase');
  assert.equal(report.input.voltageV, 230);
  // Must trigger critical single-phase warning
  assert.ok(report.singlePhaseOverloadWarning !== null);
  assert.match(report.singlePhaseOverloadWarning!, /CRITICAL SINGLE-PHASE/i);
  // Breaker IB <= Ir <= Iz (1250A ACB Frame, Ir >= 1023.02 A)
  assert.equal(report.breaker.deviceFamily, 'ACB');
  assert.ok(report.loadCurrentA <= report.breaker.tripSettingIrA);
  assert.ok(report.breaker.tripSettingIrA <= report.cable.totalDeratedAmpacityA);
  // Parallel runs > 1, individual cable size clearly separated from total area
  assert.ok(report.cable.parallelRuns >= 2);
  assert.equal(
    report.cable.totalConductorAreaMm2,
    report.cable.sizeMm2PerRun * report.cable.parallelRuns
  );
  assert.ok(Math.abs(report.cable.currentPerRunA - report.loadCurrentA / report.cable.parallelRuns) < 0.1);
  // Total circuit length = 2 × one-way for 1-phase
  assert.equal(report.voltageDrop.oneWayLengthM, 30);
  assert.equal(report.voltageDrop.totalCircuitLengthM, 60);
  // Must NOT display PASS when critical single-phase impracticality warning is active
  assert.notEqual(report.verificationStatus, 'PASS');
  assert.equal(report.verificationStatus, 'PRELIMINARY');
  // rm + mm² format displayed
  assert.match(report.cable.sizeDisplayPerRun, /rm \(\d+ mm²\)/);
});

test('Case 2: 200 kW, PF 0.85, 400 V Three-Phase — exact current, IB <= In <= Iz, adiabatic ECC (not blind 150 mm²), temp-corrected V-drop, PASS when all confirmed', () => {
  const report = designCable({
    ...DEFAULT_CABLE_INPUT,
    inputMode: 'kW',
    loadValue: 200,
    phase: '3-phase',
    voltageV: 400,
    pf: 0.85,
    oneWayLengthM: 30,
    conductor: 'Cu',
    insulation: 'XLPE',
    installMethod: 'tray_perforated',
    ambientTempC: 35,
    groupingFactor: 1.0,
    parallelRuns: 0,
    prospectiveFaultKA: 15,
    earthFaultKA: 15,
    disconnectionTimeS: 0.2,
    siteDataConfirmed: true,
  });

  // I = (200 * 1000) / (sqrt(3) * 400 * 0.85) = 339.62 A
  assert.ok(Math.abs(report.loadCurrentA - 339.62) < 0.05);
  assert.equal(report.singlePhaseOverloadWarning, null);

  // Breaker: 400 A Frame MCCB, Trip Ir = 360 A (IB 339.62 <= Ir 360 <= Iz) — NOT blind 1.25x (500A)!
  assert.equal(report.breaker.deviceFamily, 'MCCB');
  assert.equal(report.breaker.frameRatingA, 400);
  assert.equal(report.breaker.tripSettingIrA, 360);
  assert.equal(report.breaker.overloadCoordinationPass, true);
  assert.ok(report.cable.totalDeratedAmpacityA >= 360);
  assert.ok(report.cable.baseAmpacityPerRunA > report.cable.deratedAmpacityPerRunA);

  // Cable: 1 run × 150 rm or 185 rm Cu XLPE (150 rm base 406 × 0.957 = 388.5A >= 360A!)
  assert.equal(report.cable.parallelRuns, 1);
  assert.equal(report.cable.sizeMm2PerRun, 150);
  assert.equal(report.cable.sizeDisplayPerRun, '150 rm (150 mm²)');

  // ECC Adiabatic: S = (15000 * sqrt(0.2)) / 143 = 46.91 mm² -> 50 rm (50 mm²), NEVER blindly 150 mm²!
  assert.ok(report.ecc.adiabaticMinTotalAreaMm2 !== null);
  assert.ok(Math.abs(report.ecc.adiabaticMinTotalAreaMm2! - 46.91) < 0.2);
  assert.equal(report.ecc.selectedSizePerRunMm2, 50);
  assert.notEqual(report.ecc.selectedSizePerRunMm2, 150);
  assert.equal(report.ecc.adiabaticVerified, true);

  // Voltage Drop: Temp-corrected R90 + X at 400V 3-phase
  assert.ok(report.voltageDrop.rOperatingOhmPerKm > report.voltageDrop.r20OhmPerKm);
  assert.equal(report.voltageDrop.pass, true);
  assert.ok(report.voltageDrop.dropPercent < 1.5);

  // Short-Circuit Thermal & Breaker Breaking Capacity
  assert.equal(report.shortCircuit.cableScPass, true);
  assert.equal(report.shortCircuit.breakerScPass, true);

  // All checks & fault data confirmed -> PASS
  assert.equal(report.verificationStatus, 'PASS');
});

test('415 V Three-Phase clearly distinct from 400 V Three-Phase, and rm/re formatting works accurately', () => {
  const r415 = designCable({
    ...DEFAULT_CABLE_INPUT,
    loadValue: 200,
    phase: '3-phase',
    voltageV: 415,
    pf: 0.85,
  });
  // I = 200000 / (sqrt(3) * 415 * 0.85) = 327.34 A
  assert.ok(Math.abs(r415.loadCurrentA - 327.34) < 0.05);
  assert.match(r415.phaseSystemLabel, /415 V/);

  // BD rm/re + mm² formatting
  assert.equal(formatCableSizeBd(1.5, 'auto'), '1.5 re (1.5 mm²)');
  assert.equal(formatCableSizeBd(2.5, 'auto'), '2.5 re (2.5 mm²)');
  assert.equal(formatCableSizeBd(4, 'auto'), '4 rm (4 mm²)');
  assert.equal(formatCableSizeBd(240, 'auto'), '240 rm (240 mm²)');
  assert.equal(formatCableSizeBd(2.5, 'rm'), '2.5 rm (2.5 mm²)');
});

test('Verification Status Discipline: missing fault current -> DATA REQUIRED (never PASS); failed voltage drop -> FAIL', () => {
  const missingFault = designCable({
    ...DEFAULT_CABLE_INPUT,
    prospectiveFaultKA: null,
    earthFaultKA: null,
    siteDataConfirmed: true,
  });
  assert.equal(missingFault.verificationStatus, 'DATA REQUIRED');
  assert.equal(missingFault.shortCircuit.cableScPass, null);
  assert.equal(missingFault.ecc.adiabaticVerified, null);

  const vdropFail = designCable({
    ...DEFAULT_CABLE_INPUT,
    loadValue: 200,
    phase: '3-phase',
    voltageV: 400,
    oneWayLengthM: 500, // Extreme length
    parallelRuns: 1, // Force single run so 300 mm² still exceeds 3% V-drop
    maxVDropPercent: 3.0,
    prospectiveFaultKA: 15,
    earthFaultKA: 15,
    siteDataConfirmed: true,
  });
  assert.equal(vdropFail.voltageDrop.pass, false);
  assert.equal(vdropFail.verificationStatus, 'FAIL');
});
