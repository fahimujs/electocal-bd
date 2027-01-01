import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateElectricityBillAudit,
  calculateProgressiveSlabs,
  createDefaultBillInput,
  createDemoResidentialSlabs,
  getDemoTariffPreset,
  BillUtilityId,
  ConsumerCategory,
} from './electricityBillEngine';

test('Section 9 Regression Test — Exact 513 kWh Demo Home Case', () => {
  const input = createDefaultBillInput();
  const report = calculateElectricityBillAudit(input);

  assert.equal(report.isValid, true);
  assert.equal(report.tariffMetadata.isDemoTariff, true);

  // Verify individual appliance units: 324 + 86.4 + 16.2 + 86.4 = 513 kWh
  assert.equal(report.appliances[0].monthlyUnits, 324);
  assert.equal(report.appliances[1].monthlyUnits, 86.4);
  assert.equal(report.appliances[2].monthlyUnits, 16.2);
  assert.equal(report.appliances[3].monthlyUnits, 86.4);
  assert.equal(report.totalMonthlyUnits, 513);

  // Verify progressive slab breakdown
  assert.equal(report.slabBreakdown.length, 5);
  assert.equal(report.slabBreakdown[0].unitsInSlab, 75);
  assert.equal(report.slabBreakdown[0].amountBdt, 394.5);
  assert.equal(report.slabBreakdown[1].unitsInSlab, 125);
  assert.equal(report.slabBreakdown[1].amountBdt, 900);
  assert.equal(report.slabBreakdown[2].unitsInSlab, 100);
  assert.equal(report.slabBreakdown[2].amountBdt, 759);
  assert.equal(report.slabBreakdown[3].unitsInSlab, 100);
  assert.equal(report.slabBreakdown[3].amountBdt, 802);
  assert.equal(report.slabBreakdown[4].unitsInSlab, 113);
  assert.equal(report.slabBreakdown[4].amountBdt, 1431.71);

  // Exact monetary totals
  assert.equal(report.energyChargeBdt, 4287.21);
  assert.equal(report.demandChargeBdt, 126);
  assert.equal(report.vatBdt, 220.66);
  assert.equal(report.meterRentAndOtherChargesBdt, 0);
  assert.equal(report.estimatedMonthlyBillBdt, 4633.87);
  assert.equal(report.averageCostPerUnitBdt, 9.03);
});

test('Progressive slab calculation handles boundary & 601+ units correctly', () => {
  const slabs = createDemoResidentialSlabs();

  // Exact 75 units -> only Slab 1
  const s75 = calculateProgressiveSlabs(75, slabs);
  assert.equal(s75.breakdown.length, 1);
  assert.equal(Number(s75.energyChargeExact.toFixed(2)), 394.5);

  // 650 units -> all 6 slabs (50 units in 601+ slab @ 14.61)
  const s650 = calculateProgressiveSlabs(650, slabs);
  assert.equal(s650.breakdown.length, 6);
  assert.equal(s650.breakdown[5].unitsInSlab, 50);
  const expected650 =
    75 * 5.26 + 125 * 7.2 + 100 * 7.59 + 100 * 8.02 + 200 * 12.67 + 50 * 14.61;
  assert.equal(Number(s650.energyChargeExact.toFixed(2)), Number(expected650.toFixed(2)));
});

test('Appliance duty cycle reduces refrigerator & inverter AC consumption realistically', () => {
  const input = createDefaultBillInput();
  input.appliances = [
    {
      id: 'fridge',
      name: 'Refrigerator',
      watts: 150,
      qty: 1,
      hoursPerDay: 24,
      daysPerMonth: 30,
      dutyCyclePercent: 50,
    },
  ];
  const report = calculateElectricityBillAudit(input);
  assert.equal(report.isValid, true);
  // 150 * 1 * 24 * 30 * 0.5 / 1000 = 54 kWh
  assert.equal(report.totalMonthlyUnits, 54);
});

test('Direct Meter Reading validates lower current reading and supports explicit meter rollover', () => {
  const input = createDefaultBillInput();
  input.calcMode = 'direct_units';
  input.directSubMode = 'meter_reading';
  input.previousMeterReading = 99800;
  input.currentMeterReading = 150;
  input.allowMeterRollover = false;

  const invalidReport = calculateElectricityBillAudit(input);
  assert.equal(invalidReport.isValid, false);
  assert.ok(
    invalidReport.validationErrors.some((e) => e.includes('cannot be lower than previous reading'))
  );

  // Enable explicit meter rollover (5-digit dial = 100000)
  input.allowMeterRollover = true;
  input.meterMaxReading = 100000;
  const rolloverReport = calculateElectricityBillAudit(input);
  assert.equal(rolloverReport.isValid, true);
  assert.equal(rolloverReport.meterRolloverApplied, true);
  assert.equal(rolloverReport.totalMonthlyUnits, 350);
});

test('Configurable VAT bases and additional charges calculate accurately', () => {
  const base = createDefaultBillInput();
  base.calcMode = 'direct_units';
  base.directSubMode = 'total_units';
  base.directTotalUnits = 100; // 75*5.26 + 25*7.20 = 394.50 + 180 = 574.50
  base.sanctionedLoadKW = 2; // 2*42 = 84
  base.meterRentBdt = 40;
  base.fixedChargeBdt = 20;
  base.serviceChargeBdt = 10;
  base.otherChargesBdt = 30;
  base.latePaymentFeeBdt = 50;
  base.vatPercent = 5;

  // 1. Energy only: 5% of 574.50 = 28.73
  base.vatBaseMode = 'energy_only';
  const r1 = calculateElectricityBillAudit(base);
  assert.equal(r1.vatBdt, 28.73);

  // 2. Energy + Demand: 5% of (574.50 + 84 = 658.50) = 32.93
  base.vatBaseMode = 'energy_plus_demand';
  const r2 = calculateElectricityBillAudit(base);
  assert.equal(r2.vatBdt, 32.93);

  // 3. Energy + Demand + Meter + Fixed + Service: 5% of (658.50 + 70 = 728.50) = 36.43
  base.vatBaseMode = 'energy_demand_meter_fixed';
  const r3 = calculateElectricityBillAudit(base);
  assert.equal(r3.vatBdt, 36.43);

  // 4. All before late fee: 5% of (728.50 + 30 = 758.50) = 37.93
  base.vatBaseMode = 'all_before_late_fee';
  const r4 = calculateElectricityBillAudit(base);
  assert.equal(r4.vatBdt, 37.93);
  assert.equal(r4.meterRentAndOtherChargesBdt, 150);
  assert.equal(r4.estimatedMonthlyBillBdt, Number((574.5 + 84 + 37.93 + 150).toFixed(2)));
});

test('Prepaid mode computes deductions, net recharge credit, usable balance, and covered units', () => {
  const input = createDefaultBillInput();
  input.billingType = 'prepaid';
  input.sanctionedLoadKW = 3; // Demand 126
  input.meterRentBdt = 40;
  input.vatPercent = 5;
  input.prepaid = {
    rechargeAmountBdt: 2100,
    previousBalanceBdt: 300,
    deductDemandCharge: true,
    deductMeterRent: true,
    deductFixedAndService: true,
    vatMethod: 'tax_inclusive_recharge',
  };

  const report = calculateElectricityBillAudit(input);
  assert.equal(report.isValid, true);
  assert.ok(report.prepaidResult);
  // Tax-inclusive 5% of 2100 = 2100 - (2100/1.05) = 100.00
  assert.equal(report.prepaidResult.vatDeductionBdt, 100);
  assert.equal(report.prepaidResult.demandDeductionBdt, 126);
  assert.equal(report.prepaidResult.meterRentDeductionBdt, 40);
  assert.equal(report.prepaidResult.totalDeductionsBdt, 266);
  assert.equal(report.prepaidResult.netRechargeCreditBdt, 1834);
  assert.equal(report.prepaidResult.estimatedUsableBalanceBdt, 2134);
  assert.ok(report.prepaidResult.estimatedUnitsCoveredByBalance > 200);
});

test('All 6 BD utilities and 6 consumer categories initialize cleanly with DEMO flag', () => {
  const utilities: BillUtilityId[] = ['DESCO', 'DPDC', 'NESCO', 'BREB', 'BPDB', 'WZPDCL'];
  const categories: ConsumerCategory[] = [
    'Residential',
    'Commercial',
    'Industrial',
    'Educational',
    'Religious',
    'Other',
  ];

  for (const utility of utilities) {
    for (const category of categories) {
      const preset = getDemoTariffPreset(utility, category);
      assert.equal(preset.metadata.isDemoTariff, true);
      assert.ok(preset.slabs.length >= 1);
    }
  }
});

test('Monthly comparison computes unit & bill differences and percentages accurately', () => {
  const input = createDefaultBillInput();
  input.comparison = {
    enabled: true,
    previousMonthUnits: 400,
    previousMonthBillBdt: 4000,
  };
  const report = calculateElectricityBillAudit(input);
  assert.ok(report.comparisonResult?.enabled);
  assert.equal(report.comparisonResult.unitDiff, 113);
  assert.equal(report.comparisonResult.unitDiffPercent, 28.25);
  assert.equal(report.comparisonResult.billDiffBdt, 633.87);
  assert.equal(report.comparisonResult.billDiffPercent, 15.85);
});
