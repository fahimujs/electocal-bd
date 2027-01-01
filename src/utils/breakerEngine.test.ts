import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CABLE_COORD_CONFIG,
  DEFAULT_RCCB_CONFIG,
  DEFAULT_SHORT_CIRCUIT_CONFIG,
  PRESET_AC_UNITS_TEST_E,
  PRESET_GENERAL_10_LOADS,
  PRESET_MAIN_DB_TEST_F,
  PRESET_MOTORS_MULTI_TEST_C,
  PRESET_MOTOR_TEST_D,
  calculateProspectiveFaultKA,
  computeSingleItemElectricals,
  evaluateAcBreakerSchedule,
  evaluateGeneralBreaker,
  evaluateMainDbSchedule,
  evaluateMotorBreakerSchedule,
  exportLoadsToCsv,
  parseCsvRows,
} from './breakerEngine';
import {
  buildAcExportPayload,
  buildGeneralExportPayload,
  buildMainDbExportPayload,
  buildMotorExportPayload,
} from './breakerExport';

// ============================================================
// TEST A: 500 A input, 1-Phase, 230V, PF 0.85, 25% margin
// Design Current = 625 A. Must NEVER recommend 125 A! Must select 630A/800A MCCB.
// ============================================================
test('Test A: 500A 1-Phase 230V PF 0.85 + 25% margin -> 625A design current -> 630A/800A MCCB (NEVER 125A)', () => {
  const res = evaluateGeneralBreaker({
    entryMode: 'single',
    singleValue: 500,
    singleUnit: 'A',
    phase: '1-phase',
    voltageV: 230,
    pf: 0.85,
    category: 'general_distribution',
    marginPercent: 25,
    loads: [],
    overallDiversityFactor: 1,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 25 },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });

  // Current input must NEVER be recalculated from PF!
  assert.equal(res.report.loadCurrentIB, 500);
  assert.equal(res.report.designCurrentA, 625);
  assert.equal(res.report.breakerType, 'MCCB');
  assert.ok(res.report.frameRatingA >= 630, `Expected >= 630A frame, got ${res.report.frameRatingA}`);
  assert.notEqual(res.report.frameRatingA, 125);
  assert.ok(res.report.tripSettingIrA >= 625);
  // 500A on 1-Phase 230V triggers high single-phase load advisory & review
  assert.equal(res.report.verificationStatus, 'ENGINEERING REVIEW REQUIRED');
  assert.ok(res.report.warnings.some((w) => w.includes('HIGH SINGLE-PHASE LOAD ADVISORY')));
});

// ============================================================
// TEST B: 10 kW resistive load, 230V, 1-Phase, PF 1.0
// IB = 10000 / (230 * 1.0) = 43.48 A -> Type B MCB (63 A with 25% margin = 54.35 A)
// ============================================================
test('Test B: 10kW resistive load, 230V 1-Phase PF 1.0 -> IB 43.48A, Type B MCB', () => {
  const res = evaluateGeneralBreaker({
    entryMode: 'single',
    singleValue: 10,
    singleUnit: 'kW',
    phase: '1-phase',
    voltageV: 230,
    pf: 1.0,
    category: 'water_heater',
    marginPercent: 25,
    loads: [],
    overallDiversityFactor: 1,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 6 },
    rccbConfig: { ...DEFAULT_RCCB_CONFIG, protectionMode: 'rcbo', purpose: 'shock_30mA' },
  });

  assert.equal(res.report.loadCurrentIB, 43.48);
  assert.equal(res.report.designCurrentA, 54.35);
  assert.equal(res.report.breakerType, 'MCB');
  assert.equal(res.report.ratedCurrentInA, 63);
  assert.equal(res.report.tripCurve, 'B');
  assert.equal(res.report.verificationStatus, 'PASS');
});

// ============================================================
// TEST C: 15 kW, 400V, 3-Phase, PF 0.85
// IB = 15000 / (sqrt(3) * 400 * 0.85) = 25.47 A -> 32 A 4P MCB
// ============================================================
test('Test C: 15kW 400V 3-Phase PF 0.85 -> IB 25.47A, 32A 4P MCB', () => {
  const res = evaluateGeneralBreaker({
    entryMode: 'single',
    singleValue: 15,
    singleUnit: 'kW',
    phase: '3-phase',
    voltageV: 400,
    pf: 0.85,
    category: 'general_distribution',
    marginPercent: 25,
    loads: [],
    overallDiversityFactor: 1,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 10 },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });

  assert.equal(res.report.loadCurrentIB, 25.47);
  assert.equal(res.report.designCurrentA, 31.84);
  assert.equal(res.report.breakerType, 'MCB');
  assert.equal(res.report.ratedCurrentInA, 32);
  assert.equal(res.report.poles, '4-Pole (4P / TPN)');
  assert.equal(res.report.verificationStatus, 'PASS');
});

// ============================================================
// TEST D: 5.5 kW, 415V, 3-Phase induction motor with DOL starting
// FLC = 5500 / (sqrt(3) * 415 * 0.85 * 0.88) = 10.23 A
// ============================================================
test('Test D: 5.5kW 415V 3-Phase DOL motor -> FLC ~10.23A, MPCB, OLR, Contactor, Cable', () => {
  const res = evaluateMotorBreakerSchedule({
    motors: PRESET_MOTOR_TEST_D,
    feederPhase: '3-phase',
    feederVoltageV: 415,
    groupDiversityFactor: 1.0,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 10 },
    rccbConfig: { ...DEFAULT_RCCB_CONFIG, protectionMode: 'none' },
  });

  assert.equal(res.rows.length, 1);
  assert.ok(Math.abs(res.rows[0].flcAmps - 10.23) <= 0.05, `Expected ~10.23A, got ${res.rows[0].flcAmps}`);
  assert.ok(res.rows[0].shortCircuitDevice.includes('MPCB'));
  assert.ok(res.rows[0].overloadRelayRange.includes('OLR'));
  assert.ok(res.rows[0].contactorRating.includes('AC-3'));
  assert.ok(res.rows[0].feederCable.includes('mm²'));
  assert.equal(res.primaryReport.poles, '3-Pole (3P)');
  // Must NOT blindly force Type D when DOL start multiplier is 6.5x & 5s
  assert.equal(res.primaryReport.tripCurve, 'C');
});

// ============================================================
// TEST E: Three AC units with different rated currents
// Individual AC breakers + group feeder breaker + cable
// ============================================================
test('Test E: Three AC units with different rated currents -> individual breakers + group feeder', () => {
  const res = evaluateAcBreakerSchedule({
    units: PRESET_AC_UNITS_TEST_E,
    feederPhase: '3-phase',
    feederVoltageV: 400,
    groupDiversityFactor: 0.85,
    marginPercent: 25,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 10 },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });

  assert.equal(res.rows.length, 3);
  assert.equal(res.rows[0].runningCurrentPerUnitA, 7.4);
  assert.equal(res.rows[1].runningCurrentPerUnitA, 12.2);
  assert.equal(res.rows[2].runningCurrentPerUnitA, 8.6);
  // Each AC gets its own breaker, RCD & cable
  for (const row of res.rows) {
    assert.ok(row.individualBreaker.includes('MCB') || row.individualBreaker.includes('MCCB'));
    assert.ok(row.individualCable.includes('mm²'));
  }
  assert.ok(res.groupFeederReport.recommendedBreaker.length > 5);
  assert.equal(res.groupFeederReport.verificationStatus, 'PASS');
});

// ============================================================
// TEST F: Main DB with 10 outgoing circuits (mixed 1-phase & 3-phase)
// Real R/Y/B phase currents, imbalance detection, automatic phase balancing
// ============================================================
test('Test F: Main DB with 10 mixed circuits -> real R/Y/B currents & auto phase balancing', () => {
  const res = evaluateMainDbSchedule({
    panelName: 'Main Commercial DB-01',
    supplyPhase: '3-phase',
    lineVoltageV: 400,
    overallDiversityFactor: 0.8,
    marginPercent: 25,
    preferAcbAbove800A: true,
    circuits: PRESET_MAIN_DB_TEST_F,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 25 },
    rccbConfig: { ...DEFAULT_RCCB_CONFIG, purpose: 'fire_300mA' },
  });

  assert.equal(res.rows.length, 10);
  // Preset intentionally overloads R phase -> imbalance > 10%
  assert.ok(res.phaseCurrentsA.R > res.phaseCurrentsA.B);
  assert.ok(res.phaseCurrentsA.imbalancePercent > 10);
  assert.equal(res.phaseCurrentsA.isBalanced, false);
  // Automatic balancing must suggest moves and substantially reduce imbalance
  assert.ok(res.balancing.suggestions.length >= 1);
  assert.ok(res.balancing.projectedImbalancePercent < res.phaseCurrentsA.imbalancePercent);
  // Main incomer should be MCCB (peak phase > 63A)
  assert.equal(res.incomerReport.breakerType, 'MCCB');
  assert.ok(res.busbarDesignCurrentA >= res.incomerReport.frameRatingA);
});

// ============================================================
// TEST G: Cable ampacity below selected breaker rating -> FAIL + exact warning
// ============================================================
test('Test G: Undersized manual cable (Iz < In) -> FAIL + exact cable unsuitable warning', () => {
  const res = evaluateGeneralBreaker({
    entryMode: 'single',
    singleValue: 80,
    singleUnit: 'A',
    phase: '3-phase',
    voltageV: 400,
    pf: 0.85,
    category: 'general_distribution',
    marginPercent: 25, // design = 100A -> 100A MCCB
    loads: [],
    overallDiversityFactor: 1,
    cableConfig: {
      ...DEFAULT_CABLE_COORD_CONFIG,
      mode: 'manual',
      manualSizeMm2: 10, // way too small for 100A breaker!
      manualParallelRuns: 1,
    },
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 10 },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });

  assert.equal(res.report.cable.ampacityPass, false);
  assert.equal(res.report.verificationStatus, 'FAIL');
  assert.ok(
    res.report.cable.failureWarning?.includes('WARNING: SELECTED CABLE IS NOT SUITABLE FOR THIS BREAKER.')
  );
  assert.ok(res.report.cable.recommendedAlternativeDisplay !== null);
});

// ============================================================
// TEST H: RCCB-only protection without upstream OCPD -> explicit warning & NEVER PASS
// ============================================================
test('Test H: RCCB-only without upstream OCPD -> critical warning & FAIL (never PASS)', () => {
  const res = evaluateGeneralBreaker({
    entryMode: 'single',
    singleValue: 20,
    singleUnit: 'A',
    phase: '1-phase',
    voltageV: 230,
    pf: 0.9,
    category: 'sockets_general',
    marginPercent: 25,
    loads: [],
    overallDiversityFactor: 1,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 6 },
    rccbConfig: {
      protectionMode: 'rccb_only',
      rcdType: 'A',
      purpose: 'shock_30mA',
      manualSensitivityMA: 30,
    },
  });

  assert.equal(res.report.rccb.upstreamOcpdVerified, false);
  assert.notEqual(res.report.verificationStatus, 'PASS');
  assert.equal(res.report.verificationStatus, 'FAIL');
  assert.ok(res.report.rccb.warning?.includes('NO overload or short-circuit protection'));
});

// ============================================================
// TEST I: Fault current exceeds breaker breaking capacity -> FAIL
// ============================================================
test('Test I: Prospective fault current (25 kA) > Breaker Icu (10 kA) -> FAIL', () => {
  const res = evaluateGeneralBreaker({
    entryMode: 'single',
    singleValue: 32,
    singleUnit: 'A',
    phase: '3-phase',
    voltageV: 400,
    pf: 0.85,
    category: 'general_distribution',
    marginPercent: 25,
    loads: [],
    overallDiversityFactor: 1,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: {
      ...DEFAULT_SHORT_CIRCUIT_CONFIG,
      mode: 'direct',
      directFaultKA: 25,
      manualBreakerIcuKA: 10,
    },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });

  assert.equal(res.report.shortCircuit.pass, false);
  assert.equal(res.report.verificationStatus, 'FAIL');
  assert.ok(res.report.warnings.some((w) => w.includes('SHORT-CIRCUIT BREAKING CAPACITY FAIL')));
});

// ============================================================
// EXTRA CHECKS: kVA mode, Transformer Fault Calculator, Missing Fault -> DATA REQUIRED, CSV roundtrip
// ============================================================
test('Extra: kVA mode does not divide by PF, transformer fault math & DATA REQUIRED when fault missing', () => {
  // 1-phase 10 kVA at 230V -> 43.48 A regardless of PF=0.8
  const kva1p = computeSingleItemElectricals({
    value: 10,
    unit: 'kVA',
    phase: '1-phase',
    voltageV: 230,
    pf: 0.8,
  });
  assert.equal(kva1p.unitCurrentA, 43.48);

  // 3-phase 100 kVA at 400V -> 144.34 A regardless of PF=0.85
  const kva3p = computeSingleItemElectricals({
    value: 100,
    unit: 'kVA',
    phase: '3-phase',
    voltageV: 400,
    pf: 0.85,
  });
  assert.equal(kva3p.unitCurrentA, 144.34);

  // Transformer 500 kVA, 5% Z, 250 MVA upstream at 400V -> ~14-15 kA
  const txSc = calculateProspectiveFaultKA({
    sc: {
      ...DEFAULT_SHORT_CIRCUIT_CONFIG,
      mode: 'transformer',
      transformerKVA: 500,
      transformerImpedancePercent: 5,
      upstreamFaultMVA: 250,
      includeCableImpedance: false,
    },
    voltageV: 400,
    phase: '3-phase',
  });
  assert.ok(txSc.faultKA !== null && txSc.faultKA > 13 && txSc.faultKA < 16.5, `Got ${txSc.faultKA} kA`);

  // Missing fault current => DATA REQUIRED (never PASS)
  const missingFault = evaluateGeneralBreaker({
    entryMode: 'single',
    singleValue: 20,
    singleUnit: 'A',
    phase: '1-phase',
    voltageV: 230,
    pf: 0.9,
    category: 'sockets_general',
    marginPercent: 25,
    loads: [],
    overallDiversityFactor: 1,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, mode: 'direct', directFaultKA: null },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });
  assert.equal(missingFault.report.verificationStatus, 'DATA REQUIRED');

  // CSV export/import roundtrip
  const csv = exportLoadsToCsv([
    { name: 'AC-01, Room', value: 2, unit: 'kW' },
    { name: 'Light-01', value: 1500, unit: 'W' },
  ]);
  const parsed = parseCsvRows(csv);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'AC-01, Room');
  assert.equal(parsed[1].unit, 'W');
});

// ============================================================
// SECTION 10A: General MCB/MCCB with 10 diverse loads + Export Payload
// ============================================================
test('Section 10A: 10 General loads (lighting, sockets, heaters, oven, fans, fridge, appliances, custom) + export payload', () => {
  const res = evaluateGeneralBreaker({
    entryMode: 'multi',
    singleValue: 0,
    singleUnit: 'kW',
    phase: '3-phase',
    voltageV: 400,
    pf: 0.85,
    category: 'general_distribution',
    marginPercent: 25,
    loads: PRESET_GENERAL_10_LOADS,
    overallDiversityFactor: 0.85,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 10 },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });

  assert.equal(res.rows.length, 10);
  assert.ok(res.totalConnectedKW > 25);
  assert.ok(res.diversifiedDemandKW > 15 && res.diversifiedDemandKW < res.totalConnectedKW);
  assert.equal(res.report.verificationStatus, 'PASS');
  // Every row has individual breaker AND real calculated cable size
  for (const row of res.rows) {
    assert.ok(row.individualBreakerLabel.includes('MCB') || row.individualBreakerLabel.includes('MCCB'));
    assert.ok(row.individualCableLabel.includes('mm²'));
  }

  const payload = buildGeneralExportPayload('Mirpur Office General Panel', res);
  assert.equal(payload.rows.length, 10);
  assert.equal(payload.projectName, 'Mirpur Office General Panel');
  assert.ok(payload.rows.every((r) => r.cableSize.includes('mm²')));
});

// ============================================================
// SECTION 10B: AC Priority (Rated A -> Rated Input W -> BTU/Ton PRELIMINARY)
// ============================================================
test('Section 10B: AC prioritizes Rated Current -> Rated Input Power (W) -> BTU/Ton flagged PRELIMINARY', () => {
  const mixedAcRes = evaluateAcBreakerSchedule({
    units: [
      {
        ...PRESET_AC_UNITS_TEST_E[0],
        id: 'ac_p1',
        ratedCurrentOverrideA: 7.4,
        ratedInputPowerW: 1520,
      },
      {
        ...PRESET_AC_UNITS_TEST_E[1],
        id: 'ac_p2',
        ratedCurrentOverrideA: null,
        ratedInputPowerW: 2300, // Priority 2: Input W -> I = 2300 / (230 * 0.85) = 11.76 A
      },
      {
        ...PRESET_AC_UNITS_TEST_E[2],
        id: 'ac_p3',
        ratedCurrentOverrideA: null,
        ratedInputPowerW: null, // Priority 3: BTU/Ton only -> PRELIMINARY!
      },
    ],
    feederPhase: '3-phase',
    feederVoltageV: 400,
    groupDiversityFactor: 0.85,
    marginPercent: 25,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 10 },
    rccbConfig: DEFAULT_RCCB_CONFIG,
  });

  assert.equal(mixedAcRes.rows[0].currentSource, 'Manufacturer Rated Current');
  assert.equal(mixedAcRes.rows[0].runningCurrentPerUnitA, 7.4);
  assert.equal(mixedAcRes.rows[1].currentSource, 'Rated Input kW');
  assert.ok(Math.abs(mixedAcRes.rows[1].runningCurrentPerUnitA - 11.76) <= 0.05);
  assert.equal(mixedAcRes.rows[2].currentSource, 'Estimated from BTU/Ton & COP');
  // Must downgrade PASS -> PRELIMINARY when any AC relies on BTU/Ton estimate alone
  assert.equal(mixedAcRes.groupFeederReport.verificationStatus, 'PRELIMINARY');

  const payload = buildAcExportPayload('Uttara AC Schedule', mixedAcRes);
  assert.equal(payload.rows.length, 3);
  assert.equal(payload.rows[2].protectionStatus, 'PRELIMINARY');
});

// ============================================================
// SECTION 10C: Multi-Motor Schedule (DOL + Star-Delta + VFD) + Export Payload
// ============================================================
test('Section 10C: Multi-Motor Schedule (DOL + Star-Delta + VFD) -> distinct protection & MCC feeder', () => {
  const res = evaluateMotorBreakerSchedule({
    motors: PRESET_MOTORS_MULTI_TEST_C,
    feederPhase: '3-phase',
    feederVoltageV: 415,
    groupDiversityFactor: 0.85,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 25 },
    rccbConfig: { ...DEFAULT_RCCB_CONFIG, protectionMode: 'none' },
  });

  assert.equal(res.rows.length, 3);
  assert.equal(res.rows[0].motor.starterType, 'DOL');
  assert.equal(res.rows[1].motor.starterType, 'Star-Delta');
  assert.equal(res.rows[2].motor.starterType, 'VFD');
  // Star-Delta has dual main/delta + star contactors
  assert.ok(res.rows[1].contactorRating.includes('Main & Delta'));
  // VFD uses built-in electronic overload and does not force Type D
  assert.ok(res.rows[2].overloadRelayRange.includes('VFD'));
  assert.ok(res.rows[2].curveAndStarterNote.includes('Type D is NOT required'));
  // Group MCC feeder breaker must cover largest motor + diversified others
  assert.ok(res.groupFeederCurrentA > res.rows[1].flcAmps);
  assert.equal(res.primaryReport.verificationStatus, 'PASS');

  const payload = buildMotorExportPayload('Pump Room MCC-01', res);
  assert.equal(payload.rows.length, 3);
  assert.ok(payload.totalConnectedLoad.includes('kW shaft'));
});

// ============================================================
// SECTION 10D: Main DB Export Payload with L1/L2/L3 phase labels
// ============================================================
test('Section 10D: Main DB 10-circuit export payload contains L1/L2/L3 currents and real totals', () => {
  const res = evaluateMainDbSchedule({
    panelName: 'Banani Commercial MDB-01',
    supplyPhase: '3-phase',
    lineVoltageV: 400,
    overallDiversityFactor: 0.8,
    marginPercent: 25,
    preferAcbAbove800A: true,
    circuits: PRESET_MAIN_DB_TEST_F,
    cableConfig: DEFAULT_CABLE_COORD_CONFIG,
    scConfig: { ...DEFAULT_SHORT_CIRCUIT_CONFIG, directFaultKA: 25 },
    rccbConfig: { ...DEFAULT_RCCB_CONFIG, purpose: 'fire_300mA' },
  });

  const payload = buildMainDbExportPayload('Banani Commercial MDB-01', res);
  assert.equal(payload.rows.length, 10);
  assert.ok(payload.rows.some((r) => r.phase.includes('L1 (R)')));
  assert.ok(payload.mainDesignCurrent.includes('L1='));
  assert.ok(payload.mainRecommendedBreaker.includes('Busbar'));
});

