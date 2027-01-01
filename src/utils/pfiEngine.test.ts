import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PFI_AUDIT_INPUT,
  PfiAuditInput,
  buildExactCapacitorSteps,
  calculatePfiAudit,
} from './pfiEngine';

test('Demo Case (150 kW, PF 0.78 -> 0.98, 400V 3-Phase): Exact Full-Precision Verification', () => {
  const r = calculatePfiAudit(DEFAULT_PFI_AUDIT_INPUT);

  assert.equal(r.isValid, true);
  assert.equal(r.core.requiredKVAR, 89.88);
  assert.equal(r.core.sBeforeKVA, 192.31);
  assert.equal(r.core.sAfterKVA, 153.06);
  assert.equal(r.core.kvaSaved, 39.25);
  assert.equal(r.core.currentBeforeA, 277.57);
  assert.equal(r.core.currentAfterA, 220.92);
  assert.equal(r.core.currentReductionPct, 20.41);
  // Positive reduction display, NEVER negative "-20.41%"
  assert.equal(r.core.currentReductionDisplay, '20.41% Reduction');
  assert.ok(!r.core.currentReductionDisplay.includes('-'));

  // Reactive power before and after
  assert.equal(r.core.qBeforeKVAR, 120.34);
  assert.equal(r.core.qAfterKVAR, 30.46);

  // Automatic standard bank = 100 kVAr, exact steps sum = 100
  assert.equal(r.bank.autoStandardBankKVAR, 100);
  assert.equal(r.bank.selectedBankKVAR, 100);
  assert.deepEqual(r.bank.stepsKVAR, [5, 10, 10, 25, 25, 25]);
  assert.equal(r.bank.stepsSumKVAR, 100);
  assert.equal(r.bank.stepsSumMatchesBank, true);

  // Honest verification status: NEVER fake green PASS when datasheet/THD/fault/CT unconfirmed
  assert.notEqual(r.verificationStatus, 'PASS');
});

test('Low-Load Overcompensation Protection: Does NOT produce Leading PF at 10%, 25%, 50% load', () => {
  const r = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    simulationLoadPct: 15,
    leadingPfProtectionEnabled: true,
  });

  // At 15% load (22.5 kW, Q_before ~ 18.05 kVAr), controller must NOT turn on all 100 kVAr
  assert.ok(r.bank.switchingControl.switchedOnKVAR < 20);
  assert.equal(r.bank.switchingControl.isLeadingPF, false);
  assert.equal(r.bank.switchingControl.pfNature, 'Lagging');

  // Every low-load check row (100%, 50%, 25%, 10%) stays non-leading
  for (const row of r.bank.lowLoadCheck) {
    assert.equal(row.overcompensated, false, `Unexpected leading PF at ${row.loadPercent}% load`);
    assert.notEqual(row.pfNature, 'Leading');
  }
});

test('Forced Manual Overcompensation triggers Leading PF WARNING', () => {
  const r = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    simulationLoadPct: 20, // Q_before ~ 24.07 kVAr
    manualStepOverrides: { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true }, // Force all 100 kVAr ON
  });

  assert.equal(r.bank.switchingControl.switchedOnKVAR, 100);
  assert.equal(r.bank.switchingControl.isLeadingPF, true);
  assert.equal(r.bank.switchingControl.pfNature, 'Leading');
  assert.equal(r.verificationStatus, 'WARNING');
});

test('Capacitor & Detuned Reactor Voltage Compatibility and Harmonic Warnings', () => {
  // 415V supply + 7% reactor -> operating voltage across capacitor = 415 / 0.93 = 446.24V > 440V rated -> INCOMPATIBLE WARNING
  const incompat = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    voltageV: 415,
    detunedReactorPct: 7,
    capacitorVoltageRatingV: 440,
  });
  assert.equal(incompat.capacitorReactor.voltageCompatibilityOk, false);
  assert.equal(incompat.capacitorReactor.tuningFrequencyHz, 188.98);
  assert.equal(incompat.capacitorReactor.status, 'WARNING');

  // High THD-V (6.5%) with 0% non-detuned reactor -> harmonic WARNING
  const highThd = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    detunedReactorPct: 0,
    siteThdVoltagePct: 6.5,
  });
  assert.equal(highThd.capacitorReactor.status, 'WARNING');
  assert.ok(highThd.warnings.some((w) => w.includes('HARMONIC')));
});

test('Different Loads, Voltages (415V & 230V 1-Phase), Custom Banks & Step Sum Validation', () => {
  // Small 10 kW load -> 5 kVAr standard bank support
  const small = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    loadKW: 10,
    existingPF: 0.8,
    targetPF: 0.95,
    voltageV: 400,
  });
  // Qc = 10 * (0.75 - 0.3287) = 4.21 kVAr -> Standard 5 kVAr bank!
  assert.equal(small.core.requiredKVAR, 4.21);
  assert.equal(small.bank.autoStandardBankKVAR, 5);
  assert.deepEqual(small.bank.stepsKVAR, [2.5, 2.5]);

  // 415V lowers line current compared to 400V
  const r415 = calculatePfiAudit({ ...DEFAULT_PFI_AUDIT_INPUT, voltageV: 415 });
  assert.ok(r415.core.currentBeforeA < 277.57);
  assert.equal(r415.core.currentReductionPct, 20.41);

  // Single-phase 230V uses V instead of sqrt(3)*V
  const r1ph = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    loadKW: 8,
    existingPF: 0.75,
    targetPF: 0.95,
    phase: '1-phase',
    voltageV: 230,
  });
  // S_before = 8/0.75 = 10.6667 kVA -> I_before = 10666.67 / 230 = 46.38 A
  assert.equal(r1ph.core.currentBeforeA, 46.38);

  // Custom bank with mismatched custom steps triggers warning
  const badSteps = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    bankMode: 'custom',
    manualBankKVAR: 120,
    customStepsKVAR: [10, 25, 25, 50], // sums to 110 != 120
  });
  assert.equal(badSteps.bank.stepsSumMatchesBank, false);
  assert.equal(badSteps.verificationStatus, 'WARNING');

  // Exact step builder always sums to bank size for all standard ratings
  for (const bank of [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300]) {
    const steps = buildExactCapacitorSteps(bank);
    const sum = steps.reduce((a, b) => a + b, 0);
    assert.equal(sum, bank, `Steps for ${bank} kVAr must sum exactly to ${bank}`);
  }
});

test('CT Location, Polarity, Generator Mode & Genuine Verified PASS Condition', () => {
  // Wrong CT location triggers WARNING
  const wrongCt = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    ctLocation: 'load_only_downstream',
  });
  assert.equal(wrongCt.relayCt.ctLocationOk, false);
  assert.equal(wrongCt.relayCt.status, 'WARNING');

  // Generator mode caps target PF at 0.95
  const genMode = calculatePfiAudit({
    ...DEFAULT_PFI_AUDIT_INPUT,
    operatingMode: 'generator',
  });
  assert.equal(genMode.relayCt.targetPfSetting, 0.95);

  // Genuine PASS only when ALL site & datasheet confirmations are supplied on a non-demo project
  const fullVerified: PfiAuditInput = {
    ...DEFAULT_PFI_AUDIT_INPUT,
    isDemoData: false,
    projectName: 'Verified Factory APFC',
    capacitorVoltageRatingV: 480,
    detunedReactorPct: 7,
    siteThdVoltagePct: 3.2,
    siteThdCurrentPct: 8.5,
    datasheetVerified: true,
    faultLevelKA: 25,
    ctLocation: 'main_incoming_upstream',
    ctPolarityConfirmed: true,
    relayStages: 6,
  };
  const verified = calculatePfiAudit(fullVerified);
  assert.equal(verified.verificationStatus, 'PASS');
});
