import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateBasic,
  calculateCableSizing,
  calculateEarthing,
  calculateEnergyBill,
  calculateMotor,
  calculatePFI,
  calculateSolar,
} from './calculations';
import { DEFAULT_CABLE_INPUT, designCable } from './cableEngine';
import {
  calculateElectricityBillAudit,
  createDefaultBillInput,
} from './electricityBillEngine';
import { DEFAULT_SUBSTATION_INPUT, designSubstation } from './substationEngine';
import { calculateAuditedLoad } from './loadAuditEngine';
import {
  calculateIlluminationAudit,
  createDefaultIlluminationInput,
} from './illuminationEngine';
import { calculateMultiLoadGenerator } from './generatorEngine';
import { computeProjectOverviewMetrics } from './projectReportExport';
import { RoomEntry, SavedCalculation } from '../types/electrical';

function approx(actual: number, expected: number, tol = 0.05, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} (±${tol}), got ${actual}`
  );
}

// ============================================================================
// RULES — NON-REGRESSION GOLDEN TESTS
// ============================================================================

test('RULES: Watt -> Amp 2000W at 230V 1Φ PF 0.85 = 10.23A and 400V 3Φ PF 0.85 = 3.40A', () => {
  const r1 = calculateBasic('watt_to_amp', {
    phase: '1-phase',
    voltage: 230,
    pf: 0.85,
    value1: 2000,
    value2: 1,
    value3: 1,
  });
  assert.equal(r1.primaryAnswer, '10.23 A');

  const r3 = calculateBasic('watt_to_amp', {
    phase: '3-phase',
    voltage: 400,
    pf: 0.85,
    value1: 2000,
    value2: 1,
    value3: 1,
  });
  assert.equal(r3.primaryAnswer, '3.4 A');
});

test('RULES: PFI 100kW PF 0.75 -> 0.95 = 55.32 kVAR', () => {
  const res = calculatePFI({
    loadKW: 100,
    existingPF: 0.75,
    targetPF: 0.95,
    voltage: 400,
    phase: '3-phase',
  });
  approx(res.requiredKVAR, 55.32, 0.02, 'PFI required kVAR');
});

test('RULES: Motor 7.5kW FLA = 14.47A (400V 3Φ, PF 0.85, η 0.88)', () => {
  const res = calculateMotor({
    unit: 'kW',
    rating: 7.5,
    phase: '3-phase',
    voltage: 400,
    pf: 0.85,
    efficiency: 0.88,
  });
  approx(res.flcAmps, 14.47, 0.02, 'Motor 7.5kW FLA');
});

test('RULES: Substation 315kVA HT 16.53A, LT 438.23A @ 415V', () => {
  const res = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    maxDemandKW: 200,
    connectedLoadKW: 250,
    manualTransformerKVA: 315,
    htVoltageKV: 11,
    ltVoltageV: 415,
  });
  approx(res.transformer.htFullLoadCurrentA, 16.53, 0.02, '315kVA HT FLA');
  approx(res.transformer.ltFullLoadCurrentA, 438.23, 0.05, '315kVA LT FLA');
});

test('RULES & P1 #12: 6-flat building 20.22kW, MD 16.176kW, 19.166kVA, PF 0.844, main 40A + DB Schedule', () => {
  const makeFlat = (idx: number): RoomEntry => ({
    id: `flat_${idx}`,
    floor: idx <= 2 ? '1st Floor' : idx <= 4 ? '2nd Floor' : '3rd Floor',
    name: `Flat ${idx}`,
    items: [
      { id: `l_${idx}`, presetId: 'led', name: 'LED Light', category: 'Lighting', watts: 20, qty: 10, pf: 0.9 },
      { id: `f_${idx}`, presetId: 'fan', name: 'Ceiling Fan', category: 'Fans', watts: 75, qty: 4, pf: 0.8 },
      { id: `s_${idx}`, presetId: 'sock', name: '13A Socket', category: 'Sockets', watts: 175, qty: 6, pf: 0.85 },
      { id: `ac_${idx}`, presetId: 'ac', name: '1.5 Ton AC', category: 'HVAC', watts: 1500, qty: 1, pf: 0.85 },
      { id: `fr_${idx}`, presetId: 'fr', name: 'Refrigerator', category: 'Appliances', watts: 320, qty: 1, pf: 0.8 },
    ],
  });
  const rooms = [1, 2, 3, 4, 5, 6].map(makeFlat);
  const res = calculateAuditedLoad({
    projectName: '6-Flat Residential Building',
    buildingType: 'Residential',
    mode: 'detailed',
    rooms,
    dfMode: 'manual',
    categoryDFs: {},
    manualDemandFactor: 0.8,
    manualPowerFactor: 0.85,
    safetyFactor: 1.25,
    singlePhaseV: 230,
    threePhaseV: 400,
  });

  approx(res.totalConnectedKW, 20.22, 0.01, '6-flat connected kW');
  approx(res.maxDemandKW, 16.176, 0.01, '6-flat MD kW');
  approx(res.maxDemandKVA, 19.166, 0.02, '6-flat MD kVA');
  approx(res.overallVectorPF, 0.844, 0.005, '6-flat vector PF');
  assert.equal(res.breakerCableAudit.breakerRatingInA, 40, '6-flat main MCCB should be 40A');

  // P1 #12 Per-flat DB schedule golden checks
  assert.ok(res.dbSchedule, 'dbSchedule must exist');
  assert.equal(res.dbSchedule.flatDbs.length, 6, 'Should have 6 flat DBs');
  const flat1 = res.dbSchedule.flatDbs[0];
  const acCircuit = flat1.branchCircuits.find((c) => c.circuitType === 'AC / HVAC');
  assert.ok(acCircuit, 'Flat DB must include dedicated AC branch circuit');
  approx(acCircuit!.loadCurrentIbA, 7.67, 0.02, 'AC branch current Ib');
  assert.equal(acCircuit!.mcbRatingA, 10, 'AC branch MCB should be 10A');
  assert.equal(flat1.incomerMcbA, 20, 'Flat incomer should be 20A');
  assert.ok(flat1.rccbSpec.includes('30mA'), 'Flat DB must include 30mA RCCB');
  assert.ok(flat1.spareWays >= 1, 'Flat DB must include spare ways (1 per 5 circuits)');
  assert.equal(res.dbSchedule.mainBoard.mainBreakerA, 40, 'Building main MCCB stays 40A');
});

// ============================================================================
// P0 #1 & P1 #8 — CABLE DERATING & MANUAL SIZE CHECK
// ============================================================================

test('P0 #1: Cable derating reduces ampacity (It=54A, Kt=0.957 -> Iz=51.68A < 54A)', () => {
  const report = designCable({
    ...DEFAULT_CABLE_INPUT,
    checkMode: 'manual_check',
    manualCheckSizeMm2: 6,
    inputMode: 'A',
    loadValue: 40,
    phase: '3-phase',
    voltageV: 400,
    pf: 0.85,
    oneWayLengthM: 20,
    conductor: 'Cu',
    insulation: 'XLPE',
    cableType: 'single_core',
    installMethod: 'tray_perforated', // 6mm² Cu XLPE base It = 54 A
    ambientTempC: 35,
    groupingFactor: 1.0,
    parallelRuns: 1,
    maxVDropPercent: 5.0,
  });
  assert.equal(report.cable.baseAmpacityPerRunA, 54, '6mm² Cu XLPE base It should be 54A');
  assert.ok(report.cable.tempDeratingKt <= 1.0, `Kt must be <= 1.0 at 35°C, got ${report.cable.tempDeratingKt}`);
  assert.ok(
    report.cable.totalDeratingFactor <= 1.0,
    `Combined derating must be <= 1.0, got ${report.cable.totalDeratingFactor}`
  );
  assert.ok(
    report.cable.totalDeratedAmpacityA < report.cable.baseAmpacityPerRunA,
    `Derated Iz (${report.cable.totalDeratedAmpacityA}A) must be < base It (${report.cable.baseAmpacityPerRunA}A)`
  );
  // Exact golden check: It = 54A, Kt = 0.957 (35°C XLPE) -> Iz = 51.68A
  approx(report.cable.tempDeratingKt, 0.957, 0.005, '35°C XLPE Kt');
  approx(report.cable.totalDeratedAmpacityA, 51.68, 0.2, 'Iz = 54 × 0.957 = 51.68A');
});

test('P1 #8: Cable manual check 20A, 30m, 2.5mm² Cu, 230V, PF 1.0 (cold rho 0.0175) -> VD 8.40V = 3.65% FAIL at 2.5%', () => {
  const report = designCable({
    ...DEFAULT_CABLE_INPUT,
    checkMode: 'manual_check',
    manualCheckSizeMm2: 2.5,
    vdTempBasis: 'cold_20c',
    inputMode: 'A',
    loadValue: 20,
    phase: '1-phase',
    voltageV: 230,
    pf: 1.0,
    oneWayLengthM: 30,
    conductor: 'Cu',
    insulation: 'PVC',
    cableType: 'single_core',
    installMethod: 'conduit_wall',
    ambientTempC: 30,
    groupingFactor: 1.0,
    parallelRuns: 1,
    maxVDropPercent: 2.5,
  });
  approx(report.voltageDrop.dropV, 8.4, 0.02, 'Manual Cable VD Volts');
  approx(report.voltageDrop.dropPercent, 3.65, 0.02, 'Manual Cable VD %');
  assert.equal(report.voltageDrop.pass, false, 'Must FAIL at 2.5% limit');

  // Auto-select must try every standard size in order (4mm² before 6mm²)
  const autoReport = designCable({
    ...DEFAULT_CABLE_INPUT,
    checkMode: 'auto',
    vdTempBasis: 'cold_20c',
    inputMode: 'A',
    loadValue: 20,
    phase: '1-phase',
    voltageV: 230,
    pf: 1.0,
    oneWayLengthM: 30,
    conductor: 'Cu',
    insulation: 'PVC',
    cableType: 'single_core',
    installMethod: 'clipped_direct',
    ambientTempC: 30,
    groupingFactor: 1.0,
    parallelRuns: 0,
    maxVDropPercent: 2.5,
  });
  // For 20A, 30m, 230V, PF 1.0, cold rho 0.0175: 4mm² -> 5.25V = 2.28% <= 2.5% PASS! Must select 4mm², NOT skip to 6mm²!
  assert.equal(autoReport.cable.sizeMm2PerRun, 4, 'Auto-select must pick 4mm² and not skip to 6mm²');
});

test('P1 #9: Basic Voltage Drop transparency (cold 20°C vs hot 70°C PVC)', () => {
  const cold = calculateBasic('voltage_drop', {
    phase: '1-phase',
    voltage: 230,
    pf: 1.0,
    value1: 20,
    value2: 30,
    value3: 2.5,
    conductor: 'Cu',
    vdLimitPercent: 2.5,
    vdTempBasis: 'cold_20c',
  });
  assert.ok(cold.primaryAnswer.includes('8.4 V'), `Expected 8.4 V in ${cold.primaryAnswer}`);
  assert.ok(cold.primaryAnswer.includes('3.65%'), `Expected 3.65% in ${cold.primaryAnswer}`);
  assert.ok(cold.primaryAnswer.includes('FAIL'), `Expected FAIL at 2.5% in ${cold.primaryAnswer}`);
});

// ============================================================================
// P0 #2 — BERC JUNE 2026 ELECTRICITY BILL & LIFELINE (ALL 9 GOLDEN TESTS)
// ============================================================================

test('P0 #2: BERC June 2026 LT-A Residential Bill — all 9 golden tests (2kW sanctioned, meter rent 0)', () => {
  const base = createDefaultBillInput();
  const cases: [number, number, boolean][] = [
    [40, 282.66, true],
    [50, 331.28, true],
    [51, 369.87, false],
    [100, 725.55, false],
    [200, 1618.05, false],
    [250, 2095.80, false],
    [300, 2573.55, false],
    [450, 4371.68, false],
    [700, 8557.50, false],
  ];

  for (const [units, expectedTotal, expectedLifeline] of cases) {
    const r = calculateElectricityBillAudit({
      ...base,
      calcMode: 'direct_units',
      directSubMode: 'total_units',
      directTotalUnits: units,
      sanctionedLoadKW: 2,
      meterRentBdt: 0,
    });
    assert.equal(
      r.lifelineApplied,
      expectedLifeline,
      `Lifeline flag mismatch for ${units}u`
    );
    approx(
      r.estimatedMonthlyBillBdt,
      expectedTotal,
      0.01,
      `BERC June 2026 Bill for ${units}u`
    );
  }
});

// ============================================================================
// P0 #3 — SOLAR BATTERY & ARRAY SIZING (NO HIDDEN FACTORS)
// ============================================================================

test('P0 #3: Solar battery 1000Wh DoD 0.5 η 0.85 12V -> 196Ah; Solar 5kWh/day PSH 4.5 PR 0.75 -> 1.48kWp', () => {
  const res = calculateSolar({
    inputMode: 'daily_kwh',
    energyValue: 5,
    peakLoadW: 1000,
    backupLoadW: 1000,
    panelWatt: 550,
    sunHours: 4.5,
    performanceRatio: 0.75,
    systemVoltage: 12,
    autonomyHours: 1,
    batteryDoD: 0.5,
    batteryEfficiency: 0.85,
  });
  assert.equal(res.batteryBankAh, 196, 'Battery Ah must be 196Ah');
  approx(res.requiredSolarKWp, 1.48, 0.01, 'Required Solar kWp');
});

// ============================================================================
// P0 #4, P1 #10 & P1 #11 — SUBSTATION THRESHOLD, GENERATOR DEFAULT & FAULT Isc
// ============================================================================

test('P0 #4: Substation generator is NOT stuck at 500kVA when unconfigured', () => {
  const res = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    maxDemandKW: 70,
    connectedLoadKW: 90,
    genEssentialLoadKW: 0,
    genLargestMotorKW: 0,
    genStandbyKVA: 0,
    genPrimeKVA: 0,
  });
  assert.equal(res.generator.notConfigured, true, 'Generator should be marked notConfigured');
  assert.equal(res.generator.standbyKVA, 0, 'Unconfigured generator standbyKVA must be 0, not 500');
  assert.equal(res.generator.primeKVA, 0, 'Unconfigured generator primeKVA must be 0, not 500');
});

test('P1 #10: Substation 50kW threshold (50.0kW LT notice vs 50.1kW substation required)', () => {
  const at50 = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    maxDemandKW: 50.0,
    connectedLoadKW: 62.5,
  });
  assert.equal(at50.substationRequired, false, '50.0kW must NOT require substation');
  assert.ok(
    at50.ltSupplyNotice && /LT supply/i.test(at50.ltSupplyNotice),
    '50.0kW notice must indicate LT supply'
  );

  const above50 = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    maxDemandKW: 50.1,
    connectedLoadKW: 62.6,
  });
  assert.equal(above50.substationRequired, true, '50.1kW must require substation');
  assert.ok(above50.utilityApprovalChecklist.length >= 6, '50.1kW must include utility approval checklist');
});

test('P1 #11: Substation 400kVA %Z=4.5 @ 415V -> FLA 556.5A, Isc = 12.37kA', () => {
  const res = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    maxDemandKW: 260,
    connectedLoadKW: 325,
    manualTransformerKVA: 400,
    transformerImpedancePct: 4.5,
    ltVoltageV: 415,
  });
  approx(res.transformer.ltFullLoadCurrentA, 556.48, 0.1, '400kVA LT FLA @ 415V');
  approx(res.shortCircuit.simpleTransformerIscKA, 12.37, 0.02, '400kVA %Z=4.5 ideal Isc');
});

// ============================================================================
// P0 #5 — EARTHING TARGET FAIL STATUS
// ============================================================================

test('P0 #5: Earthing returns FAIL when resistance exceeds target', () => {
  const res = calculateEarthing({
    soilResistivity: 500,
    rodLengthM: 2.0,
    rodDiameterMm: 16,
    targetResistance: 1.0,
  });
  assert.equal(res.targetMet, false, 'High soil resistivity rods must FAIL 1.0 ohm target');
  assert.ok(res.achievedResistance > 1.0);
  assert.ok(res.redesignSuggestions.length >= 3, 'Must suggest redesign alternatives');
});

// ============================================================================
// P1 #14 — DASHBOARD kW vs kVA LABEL PARSING
// ============================================================================

test('P1 #14: Dashboard parses designLoadKw and designLoadKva separately without mislabelling kW as kVA', () => {
  const sample: SavedCalculation[] = [
    {
      id: 'p1',
      name: '6-Flat Building',
      calculatorId: 'load',
      calculatorTitle: 'Load Audit',
      createdAt: new Date().toISOString(),
      summary: 'Connected 20.22 kW · MD 16.176 kW',
      primaryAnswer: '20.22 kW (23.96 kVA)',
      inputs: {},
      resultSnapshot: {
        formulaUsed: 'MD × 1.25',
        steps: [],
        metrics: [
          { label: 'Total Connected Load', value: '20.22 kW' },
          { label: 'Maximum Demand', value: '16.176 kW / 19.166 kVA' },
          { label: 'Design Load (×1.25)', value: '20.22 kW / 23.96 kVA' },
        ],
        recommendationEn: '',
        recommendationBn: '',
      },
    },
  ];
  const m = computeProjectOverviewMetrics(sample, null);
  approx(m.designLoadKw ?? 0, 20.22, 0.01, 'Dashboard designLoadKw');
  approx(m.designLoadKva ?? 0, 23.96, 0.02, 'Dashboard designLoadKva');
});

// ============================================================================
// P1 #15 — LUX FIXTURE CHOICE (4×3m, 300lx, UF 0.6, MF 0.8, 3600lm -> 7500lm, 3 fixtures)
// ============================================================================

test('P1 #15: Illumination 4×3m, 300lx, UF 0.6, MF 0.8, 3600lm -> 7500lm, 3 fixtures default + optional 4-fixture grid', () => {
  const base = createDefaultIlluminationInput();
  const exactReport = calculateIlluminationAudit({
    ...base,
    dimUnit: 'm',
    lengthVal: 4,
    widthVal: 3,
    ceilingHeightVal: 3,
    workingPlaneHeightVal: 0.8,
    suspensionDropVal: 0,
    targetLux: 300,
    lumensPerFixture: 3600,
    lampWattageW: 36,
    utilizationFactor: 0.6,
    maintenanceFactor: 0.8,
    layoutMode: 'exact_min',
    overrideRows: null,
    overrideCols: null,
  });
  approx(exactReport.totalLumensRequired, 7500, 1, 'Required Lumens');
  approx(exactReport.exactFixturesRequired, 2.08, 0.02, 'Exact Fixtures');
  assert.equal(exactReport.minFixturesRequired, 3, 'Min Fixtures');
  assert.equal(exactReport.recommendedFixtures, 3, 'Default exact_min mode must choose 3 fixtures');
  approx(exactReport.estimatedAverageLux, 432, 1, 'Achieved Lux for 3 fixtures');

  // Optional symmetrical grid
  assert.equal(exactReport.symmetricalOption.fixtureCount, 4, 'Symmetrical option offers 4 fixtures');
  approx(exactReport.symmetricalOption.achievedLux, 576, 1, 'Achieved Lux for 4-fixture symmetrical grid');
});

// ============================================================================
// P1 #16 — GENERATOR INTERMEDIATE SIZES (62.5 kVA -> 63 kVA, not jumping to 80 kVA)
// ============================================================================

test('P1 #16: Generator selects 63 kVA when 62.5 kVA is required instead of jumping straight to 80 kVA', () => {
  const res = calculateMultiLoadGenerator({
    projectName: 'Intermediate Size Test',
    systemVoltageV: 400,
    genRatedPF: 0.8,
    maxContinuousLoadingPct: 80,
    maxAllowedVoltageDipPct: 20,
    alternatorXdpp: 0.14,
    ambientDeratingFactor: 1.0,
    includeNonEssential: false,
    loads: [
      {
        id: 'l1',
        name: 'Essential Lighting & General',
        powerValue: 40, // 40kW @ 0.8PF = 50kVA; / 0.80 max loading = 62.5 kVA required!
        powerUnit: 'kW',
        pf: 0.8,
        qty: 1,
        startingMethod: 'Non-Motor',
        lockedRotorMultiplier: 1.0,
        startingPF: 0.8,
        priority: 'Essential',
        loadStep: 1,
        demandFactor: 1.0,
      },
    ],
  });
  approx(res.requiredKvaByContinuousKW, 62.5, 0.1, 'Required continuous kVA');
  assert.equal(res.standardGeneratorKVA, 63, 'Must select 63 kVA intermediate size instead of jumping to 80 kVA');
});

test('P0 Regression: Legacy calculateEnergyBill applies BERC June 2026 Lifeline (40u = 282.66) & calculateCableSizing enforces Iz <= It', () => {
  const bill40 = calculateEnergyBill({
    provider: 'DESCO',
    totalUnits: 40,
    sanctionedLoadKW: 2,
    demandChargePerKw: 42,
    vatPercent: 5,
    meterRentBdt: 0,
    slabs: [
      { id: 's1', label: '0 – 75 Units', minUnit: 0, maxUnit: 75, rateBdt: 5.26 },
      { id: 's2', label: '76 – 200 Units', minUnit: 75, maxUnit: 200, rateBdt: 8.5 },
    ],
  });
  approx(bill40.totalBillBdt, 282.66, 0.01, 'Legacy calculateEnergyBill 40u lifeline');

  const cableRes = calculateCableSizing({
    inputMode: 'A',
    loadValue: 20,
    phase: '3-phase',
    voltage: 400,
    pf: 0.85,
    lengthMeters: 25,
    conductor: 'Cu',
    tempDerating: 0.87,
    groupingDerating: 0.8,
    maxVDropPercent: 3,
  });
  assert.ok(cableRes.deratingTotal <= 1.0, 'Legacy cable combined derating must be <= 1.0');
  assert.ok(
    cableRes.steps.some((s) => /Ib \(.*\) ≤ In \(.*\) ≤ Iz \(.*\) → PASS/.test(s)),
    'Legacy cable steps must include substituted Ib ≤ In ≤ Iz → PASS check'
  );

  const subRes = designSubstation({
    ...DEFAULT_SUBSTATION_INPUT,
    maxDemandKW: 200,
    connectedLoadKW: 250,
    manualTransformerKVA: 315,
    cableAmbientC: 40,
  });
  assert.ok(
    subRes.cable.totalDeratedAmpacityA <= subRes.cable.perRunBaseAmpacityA * subRes.cable.parallelRuns,
    'Substation LT cable Iz must never exceed base It'
  );
  assert.ok(subRes.cable.totalDerating <= 1.0, 'Substation cable totalDerating must be <= 1.0');
  assert.equal(subRes.cable.ampacityPass, true, 'Substation cable Ib <= In <= Iz must PASS');
});

