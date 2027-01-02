import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateApplianceMonthlyUnits,
  calculateBillCheck,
  createDefaultBillCheckInput,
  validateBillCheckInput,
  METER_RENT_DEFAULTS,
} from './billCheckEngine';

import {
  calculatePrepaidRecharge,
  createDefaultPrepaidInput,
  getDefaultMeterRentForPrepaid,
  validatePrepaidInput,
} from './prepaidRechargeEngine';

import {
  calculateIpsBackup,
  createDefaultIpsInput,
  validateIpsInput,
} from './ipsBackupEngine';

// ============================================================================
// SECTION 1 — Bill Check: "Why is my bill so high?" Golden & Edge Tests
// ============================================================================

test('S1 Golden 1: AC 1500W × 8h × 30d (duty 1.0) = 360 units', () => {
  const units = calculateApplianceMonthlyUnits({
    watts: 1500,
    qty: 1,
    hoursPerDay: 8,
    daysPerMonth: 30,
    dutyCycle: 1.0,
  });
  assert.equal(units, 360);
});

test('S1 Golden 2: Fridge 150W × 24h × 30d × duty 0.5 = 54 units', () => {
  const units = calculateApplianceMonthlyUnits({
    watts: 150,
    qty: 1,
    hoursPerDay: 24,
    daysPerMonth: 30,
    dutyCycle: 0.5,
  });
  assert.equal(units, 54);
});

test('S1 Golden 3: 250 units, sanctioned 2 kW, rent 0 = 2095.80 taka (BERC June 2026)', () => {
  const input = {
    ...createDefaultBillCheckInput(),
    inputMode: 'direct_units' as const,
    directUnits: 250,
    sanctionedLoadKW: 2,
    meterOwnership: 'customer_owned' as const,
    meterRentBdt: 0,
  };
  const res = calculateBillCheck(input);
  assert.equal(res.totalUnits, 250);
  assert.equal(res.lifelineApplied, false);
  // 75*5.26 = 394.50, 125*8.50 = 1062.50, 50*9.10 = 455.00 => Energy = 1912.00
  assert.equal(res.energyChargeBdt, 1912.0);
  assert.equal(res.demandChargeBdt, 84.0);
  assert.equal(res.vatBdt, 99.8);
  assert.equal(res.expectedTotalBillBdt, 2095.8);
  assert.ok(res.slabJumpWarning !== null);
  assert.equal(res.slabJumpWarning?.crossedThresholdUnits, 200);
  assert.equal(res.slabJumpWarning?.unitsAboveThreshold, 50);
  // Saving for cutting 50u at 9.10 + 5% VAT = 455 * 1.05 = 477.75
  assert.equal(res.slabJumpWarning?.potentialMonthlySavingBdt, 477.75);
});

test('S1 Lifeline boundary: 40u & 50u apply lifeline 4.63; 51u uses regular slab 5.26', () => {
  const base = {
    ...createDefaultBillCheckInput(),
    inputMode: 'direct_units' as const,
    sanctionedLoadKW: 2,
    meterRentBdt: 0,
  };
  const r40 = calculateBillCheck({ ...base, directUnits: 40 });
  assert.equal(r40.lifelineApplied, true);
  assert.equal(r40.energyChargeBdt, 185.2);
  assert.equal(r40.expectedTotalBillBdt, 282.66);

  const r50 = calculateBillCheck({ ...base, directUnits: 50 });
  assert.equal(r50.lifelineApplied, true);
  assert.equal(r50.energyChargeBdt, 231.5);
  assert.equal(r50.expectedTotalBillBdt, 331.28);

  const r51 = calculateBillCheck({ ...base, directUnits: 51 });
  assert.equal(r51.lifelineApplied, false);
  assert.equal(r51.energyChargeBdt, 268.26);
  assert.equal(r51.expectedTotalBillBdt, 369.87);
  assert.ok(r51.slabJumpWarning !== null);
  assert.equal(r51.slabJumpWarning?.crossedThresholdUnits, 50);
});

test('S1 Appliances ranking, actual bill difference & 6-item Bangla checklist', () => {
  const input = {
    ...createDefaultBillCheckInput(),
    actualBillBdt: 9500,
  };
  const res = calculateBillCheck(input);
  assert.equal(res.rankedAppliances[0].name, 'AC 1.5 Ton');
  assert.equal(res.rankedAppliances[0].monthlyUnits, 360);
  const fridgeRow = res.rankedAppliances.find((a) => a.id === 'app_fridge');
  assert.ok(fridgeRow);
  assert.equal(fridgeRow?.monthlyUnits, 54);
  assert.ok(res.differenceAnalysis !== null);
  assert.equal(res.differenceAnalysis?.verdict, 'actual_higher');
  assert.equal(res.checklist.length, 6);
  assert.equal(METER_RENT_DEFAULTS.company_1ph, 40);
  assert.equal(METER_RENT_DEFAULTS.company_3ph, 250);
  assert.equal(METER_RENT_DEFAULTS.customer_owned, 0);
});

test('S1 Validation rejects empty/zero/negative/absurd values and names the field', () => {
  const bad1 = validateBillCheckInput({
    ...createDefaultBillCheckInput(),
    inputMode: 'direct_units',
    directUnits: 0,
  });
  assert.equal(bad1.valid, false);
  assert.match(bad1.errorMessage ?? '', /Monthly Units/i);

  const bad2 = validateBillCheckInput({
    ...createDefaultBillCheckInput(),
    sanctionedLoadKW: -2,
  });
  assert.equal(bad2.valid, false);
  assert.match(bad2.errorMessage ?? '', /Sanctioned Load/i);

  const bad3 = validateBillCheckInput({
    ...createDefaultBillCheckInput(),
    inputMode: 'meter_reading',
    previousReading: 500,
    currentReading: 450,
  });
  assert.equal(bad3.valid, false);
  assert.match(bad3.errorMessage ?? '', /Current Meter Reading/i);

  assert.throws(() =>
    calculateBillCheck({
      ...createDefaultBillCheckInput(),
      appliances: [],
    })
  );
});

// ============================================================================
// SECTION 2 — Prepaid Recharge Breakdown Golden & Edge Tests
// ============================================================================

test('S2 Golden 1: 500 taka, 2kW, 1 month, company 1-phase -> VAT 25, Demand 84, Rent 40, Credit 351', () => {
  const res = calculatePrepaidRecharge(createDefaultPrepaidInput());
  assert.equal(res.vatBdt, 25);
  assert.equal(res.demandCurrentBdt, 84);
  assert.equal(res.demandArrearsBdt, 0);
  assert.equal(res.meterRentCurrentBdt, 40);
  assert.equal(res.totalMeterRentBdt, 40);
  assert.equal(res.totalDeductionsBdt, 149);
  assert.equal(res.remainingEnergyCreditBdt, 351);
  assert.equal(res.insufficientRecharge, false);
  assert.ok(res.estimatedUnitsProgressive > 60);
});

test('S2 Multi-month arrears separates current month vs arrears demand & rent lines', () => {
  const res = calculatePrepaidRecharge({
    ...createDefaultPrepaidInput(),
    rechargeAmountBdt: 1000,
    sanctionedLoadKW: 2,
    monthsSinceLastRecharge: 3, // 1 current + 2 arrears
    phase: '1-phase',
    meterOwnership: 'company',
    meterRentPerMonthBdt: 40,
  });
  assert.equal(res.vatBdt, 50);
  assert.equal(res.demandCurrentBdt, 84);
  assert.equal(res.demandArrearsBdt, 168);
  assert.equal(res.demandArrearsMonths, 2);
  assert.equal(res.meterRentCurrentBdt, 40);
  assert.equal(res.meterRentArrearsBdt, 80);
  assert.equal(res.totalMeterRentBdt, 120);
  // 50 + 84 + 168 + 120 = 422 -> credit 578
  assert.equal(res.totalDeductionsBdt, 422);
  assert.equal(res.remainingEnergyCreditBdt, 578);
});

test('S2 Customer-owned meter rent is 0, company 3-phase rent is 250, insufficient recharge flags shortfall', () => {
  assert.equal(getDefaultMeterRentForPrepaid('1-phase', 'company'), 40);
  assert.equal(getDefaultMeterRentForPrepaid('3-phase', 'company'), 250);
  assert.equal(getDefaultMeterRentForPrepaid('3-phase', 'customer'), 0);

  const cust = calculatePrepaidRecharge({
    ...createDefaultPrepaidInput(),
    meterOwnership: 'customer',
    meterRentPerMonthBdt: 40, // ignored when customer-owned
  });
  assert.equal(cust.totalMeterRentBdt, 0);
  assert.equal(cust.remainingEnergyCreditBdt, 391);

  const insuff = calculatePrepaidRecharge({
    ...createDefaultPrepaidInput(),
    rechargeAmountBdt: 200,
    sanctionedLoadKW: 5,
    monthsSinceLastRecharge: 2,
    phase: '3-phase',
    meterOwnership: 'company',
    meterRentPerMonthBdt: 250,
  });
  assert.equal(insuff.insufficientRecharge, true);
  assert.equal(insuff.remainingEnergyCreditBdt, 0);
  assert.ok(insuff.shortfallBdt > 0);
  assert.ok(insuff.recommendedMinimumRechargeBdt > insuff.minimumBreakEvenRechargeBdt);
});

test('S2 Validation rejects invalid prepaid inputs with named field', () => {
  const badAmt = validatePrepaidInput({ ...createDefaultPrepaidInput(), rechargeAmountBdt: 0 });
  assert.equal(badAmt.valid, false);
  assert.match(badAmt.errorMessage ?? '', /Recharge Amount/i);

  const badMonths = validatePrepaidInput({ ...createDefaultPrepaidInput(), monthsSinceLastRecharge: 40 });
  assert.equal(badMonths.valid, false);
  assert.match(badMonths.errorMessage ?? '', /Months Since Last Recharge/i);
});

// ============================================================================
// SECTION 3 — IPS Backup Calculator Golden & Edge Tests
// ============================================================================

test('S3 Golden 1 & 2: 300W, 200Ah 12V, DoD 0.5, eff 0.85 -> 3.4 hours; PF 0.8, margin 1.25 -> 468.75 VA -> 600 VA', () => {
  const input = createDefaultIpsInput(); // default is 3×75W fan (225W) + 5×15W LED (75W) = 300W, 200Ah 12V, DoD 0.5, eff 0.85, PF 0.8, margin 1.25
  const res = calculateIpsBackup(input);
  assert.equal(res.totalLoadW, 300);
  assert.equal(res.grossBatteryWh, 2400);
  assert.equal(res.usableBatteryWh, 1020);
  assert.equal(res.backupHours, 3.4);
  assert.equal(res.backupHoursFormatted, '3h 24m');
  assert.equal(res.rawRequiredVA, 468.75);
  assert.equal(Math.round(res.rawRequiredVA), 469);
  assert.equal(res.recommendedIpsVA, 600);
  assert.equal(res.hasSurgeLoads, false);
  assert.equal(res.surgeWarningEn, null);
});

test('S3 Desired hours inverse battery sizing, charging time & fridge/AC surge warnings', () => {
  const res = calculateIpsBackup({
    ...createDefaultIpsInput(),
    desiredBackupHours: 3.4,
    chargingCurrentA: 15,
    loads: [
      { id: 'f1', name: 'Ceiling Fan', bnName: 'সিলিং ফ্যান', watts: 75, qty: 2, hasSurge: false },
      { id: 'fr1', name: 'Refrigerator (Fridge — Surge Load)', bnName: 'ফ্রিজ', watts: 150, qty: 1, hasSurge: true },
    ],
  });
  assert.equal(res.totalLoadW, 300);
  assert.equal(res.requiredBatteryAhForDesiredHours, 200);
  assert.equal(res.recommendedStandardBatteryAh, 200);
  // Charging time: (200 * 0.5 * 1.2) / 15 = 8 hours
  assert.equal(res.chargingTimeHours, 8);
  assert.equal(res.hasSurgeLoads, true);
  assert.equal(res.hasAcLoad, false);
  assert.ok(res.surgeWarningEn && res.surgeWarningEn.includes('Pure Sine Wave'));
  assert.ok(res.surgeWarningBn && res.surgeWarningBn.includes('পিওর সাইন ওয়েভ'));

  const acRes = calculateIpsBackup({
    ...createDefaultIpsInput(),
    loads: [
      { id: 'ac1', name: 'AC 1.0 Ton (Heavy Surge Load)', bnName: 'এসি', watts: 1000, qty: 1, hasSurge: true, isAcLoad: true },
    ],
  });
  assert.equal(acRes.hasAcLoad, true);
  assert.ok(acRes.surgeWarningEn && acRes.surgeWarningEn.includes('AC WARNING'));
});

test('S3 Validation rejects invalid IPS inputs with named field', () => {
  const badBatt = validateIpsInput({ ...createDefaultIpsInput(), batteryAh: -100 });
  assert.equal(badBatt.valid, false);
  assert.match(badBatt.errorMessage ?? '', /Battery Capacity/i);

  const badDod = validateIpsInput({ ...createDefaultIpsInput(), dod: 1.2 });
  assert.equal(badDod.valid, false);
  assert.match(badDod.errorMessage ?? '', /Depth of Discharge/i);

  const noLoads = validateIpsInput({ ...createDefaultIpsInput(), loads: [] });
  assert.equal(noLoads.valid, false);
  assert.match(noLoads.errorMessage ?? '', /Backup Load/i);
});
