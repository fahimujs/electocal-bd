import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcApparentPowerKva,
  calcReactivePowerKvar,
  calcSinglePhaseCurrent,
  calcThreePhaseCurrent,
  deriveOverallVerificationStatus,
  round2,
  safeDivide,
  selectNextStandardRating,
  STANDARD_MCB_MCCB_RATINGS,
} from './electricalCore';
import {
  calculateCeilingFanRecommendation,
  calculateIlluminationAudit,
  createDefaultIlluminationInput,
} from './illuminationEngine';

test('electricalCore: safeDivide prevents NaN/Infinity and current formulas match 230V / 400V / 415V', () => {
  assert.equal(safeDivide(100, 0), 0);
  // Single phase: 2.3 kW at 230V, PF 1.0 = 10 A
  assert.equal(round2(calcSinglePhaseCurrent(2.3, 230, 1.0)), 10);
  // Three phase: 100 kW at 400V, PF 0.85 = 169.81 A
  assert.equal(round2(calcThreePhaseCurrent(100, 400, 0.85)), 169.81);
  // Three phase: 100 kW at 415V, PF 0.85 = 163.67 A (distinct from 400V!)
  assert.equal(round2(calcThreePhaseCurrent(100, 415, 0.85)), 163.67);
  assert.equal(round2(calcApparentPowerKva(85, 0.85)), 100);
  assert.equal(round2(calcReactivePowerKvar(100, 0.8)), 75);
  assert.equal(selectNextStandardRating(27, STANDARD_MCB_MCCB_RATINGS), 32);
});

test('electricalCore: deriveOverallVerificationStatus never approves PASS if data missing or engineer review needed', () => {
  assert.equal(
    deriveOverallVerificationStatus([
      { id: '1', label: 'A', status: 'PASS', detail: 'ok', layer: 'Standard Requirement' },
      { id: '2', label: 'B', status: 'DATA REQUIRED', detail: 'missing', layer: 'Standard Requirement' },
    ]),
    'DATA REQUIRED'
  );
  assert.equal(
    deriveOverallVerificationStatus([
      { id: '1', label: 'A', status: 'PASS', detail: 'ok', layer: 'Standard Requirement' },
      {
        id: '2',
        label: 'B',
        status: 'REQUIRES ENGINEER VERIFICATION',
        detail: 'verify',
        layer: 'Standard Requirement',
      },
    ]),
    'REQUIRES ENGINEER VERIFICATION'
  );
});

test('illuminationEngine: exact Lumen Method N = (E × A) / (F × UF × MF) verification', () => {
  const input = createDefaultIlluminationInput();
  // 8m x 6m = 48 m², E = 400 Lux, F = 3600 lm, UF = 0.65, MF = 0.80
  // Exact N = (400 * 48) / (3600 * 0.65 * 0.80) = 19200 / 1872 = 10.2564 -> 10.26
  const report = calculateIlluminationAudit(input);

  assert.equal(report.isValid, true);
  assert.equal(report.areaM2, 48);
  assert.equal(report.mountingHeightAboveWorkPlaneM, 2.4); // 3.2 - 0.8
  assert.equal(report.exactFixturesRequired, 10.26);
  assert.ok(report.recommendedFixtures >= 11);
  assert.equal(report.recommendedFixtures, report.gridRows * report.gridCols);
  assert.equal(report.totalLightingWatts, report.recommendedFixtures * 36);
  assert.equal(report.powerDensityWPerM2, round2(report.totalLightingWatts / 48));
  assert.equal(report.fixtures.length, report.recommendedFixtures);
  assert.equal(report.preliminaryLuxGrid.length, 24);
  // Must NOT claim overall PASS since photometric uniformity requires simulation
  assert.notEqual(report.verification.overallStatus, 'PASS');
  assert.equal(report.verification.overallStatus, 'REQUIRES ENGINEER VERIFICATION');
});

test('illuminationEngine: feet conversion, manual row/col override, and invalid input guard', () => {
  const input = createDefaultIlluminationInput();
  input.dimUnit = 'ft';
  input.lengthVal = 20; // 6.10 m
  input.widthVal = 15; // 4.57 m
  input.ceilingHeightVal = 10; // 3.05 m
  input.workingPlaneHeightVal = 2.6; // 0.79 m
  input.overrideRows = 3;
  input.overrideCols = 4;

  const report = calculateIlluminationAudit(input);
  assert.equal(report.isValid, true);
  assert.equal(report.gridRows, 3);
  assert.equal(report.gridCols, 4);
  assert.equal(report.recommendedFixtures, 12);

  // Invalid negative dimensions must fail validation
  const bad = createDefaultIlluminationInput();
  bad.lengthVal = 0;
  bad.targetLux = -100;
  const badReport = calculateIlluminationAudit(bad);
  assert.equal(badReport.isValid, false);
  assert.ok(badReport.validationErrors.length >= 2);
});

test('illuminationEngine: separate ceiling fan sizing responds to room size, usage & clearance', () => {
  const bedroomFan = calculateCeilingFanRecommendation({
    lengthM: 3.6,
    widthM: 3.0,
    ceilingHeightM: 3.0,
    usage: 'Residential',
    preferBldc: true,
  });
  assert.equal(bedroomFan.recommendedCount, 1);
  assert.equal(bedroomFan.clearanceStatus, 'PASS');
  assert.ok(bedroomFan.estimatedFanWattsEach <= 35); // BLDC

  const hallFans = calculateCeilingFanRecommendation({
    lengthM: 12,
    widthM: 8,
    ceilingHeightM: 3.6,
    usage: 'Mosque / Hall',
    preferBldc: false,
  });
  assert.equal(hallFans.recommendedSweepInch, 56);
  assert.ok(hallFans.recommendedCount >= 6);
  assert.ok(hallFans.disclaimerNote.includes('not a fixed sq.ft/fan code rule'));
});
