// ============================================================================
// SECTION 2 — Prepaid Meter Recharge Breakdown (Bangladesh Utilities)
// Pure TypeScript — zero DOM/React dependencies (safe for node:test).
// ============================================================================

import { round2, round3 } from './calculations';
import {
  BERC_JUNE_2026_SLABS,
  BERC_JUNE_2026_TARIFF_SOURCE,
  BillCheckTariffSlab,
} from './billCheckEngine';

export type PrepaidPhase = '1-phase' | '3-phase';
export type PrepaidMeterOwnership = 'company' | 'customer';

export interface PrepaidRechargeInput {
  rechargeAmountBdt: number;
  sanctionedLoadKW: number;
  phase: PrepaidPhase;
  monthsSinceLastRecharge: number; // 0 = same month repeat recharge, 1 = 1 current month, >1 = 1 current + (m-1) arrears
  meterOwnership: PrepaidMeterOwnership;
  meterRentPerMonthBdt: number;
  demandChargePerKw: number;
  vatPercent: number;
  lifelineEnabled: boolean;
  lifelineMaxUnits: number;
  lifelineRateBdt: number;
  slabs: BillCheckTariffSlab[];
}

export interface PrepaidDeductionLine {
  id: string;
  labelEn: string;
  labelBn: string;
  formula: string;
  amountBdt: number;
}

export interface PrepaidRechargeResult {
  rechargeAmountBdt: number;
  vatBdt: number;
  demandCurrentBdt: number;
  demandArrearsBdt: number;
  demandArrearsMonths: number;
  meterRentCurrentBdt: number;
  meterRentArrearsBdt: number;
  totalMeterRentBdt: number;
  totalDeductionsBdt: number;
  remainingEnergyCreditBdt: number;
  insufficientRecharge: boolean;
  shortfallBdt: number;
  estimatedUnitsProgressive: number;
  estimatedUnitsAtSlab1: number;
  estimatedUnitsAtSlab2: number;
  minimumBreakEvenRechargeBdt: number;
  recommendedMinimumRechargeBdt: number;
  deductionLines: PrepaidDeductionLine[];
  banglaExplanation: string;
  englishExplanation: string;
  friendlyHourNoteEn: string;
  friendlyHourNoteBn: string;
  formulaUsed: string;
  steps: string[];
  tariffSourceLabel: string;
}

export interface PrepaidValidationOutcome {
  valid: boolean;
  errorField?: string;
  errorMessage?: string;
}

export function getDefaultMeterRentForPrepaid(
  phase: PrepaidPhase,
  ownership: PrepaidMeterOwnership
): number {
  if (ownership === 'customer') return 0;
  return phase === '3-phase' ? 250 : 40;
}

export function createDefaultPrepaidInput(): PrepaidRechargeInput {
  return {
    rechargeAmountBdt: 500,
    sanctionedLoadKW: 2,
    phase: '1-phase',
    monthsSinceLastRecharge: 1,
    meterOwnership: 'company',
    meterRentPerMonthBdt: 40,
    demandChargePerKw: 42,
    vatPercent: 5,
    lifelineEnabled: true,
    lifelineMaxUnits: 50,
    lifelineRateBdt: 4.63,
    slabs: BERC_JUNE_2026_SLABS.map((s) => ({ ...s })),
  };
}

export function validatePrepaidInput(input: PrepaidRechargeInput): PrepaidValidationOutcome {
  if (!Number.isFinite(input.rechargeAmountBdt) || input.rechargeAmountBdt <= 0 || input.rechargeAmountBdt > 500000) {
    return {
      valid: false,
      errorField: 'Recharge Amount (BDT)',
      errorMessage: 'Recharge Amount (BDT) must be greater than 0 and at most 500,000 BDT.',
    };
  }
  if (!Number.isFinite(input.sanctionedLoadKW) || input.sanctionedLoadKW <= 0 || input.sanctionedLoadKW > 500) {
    return {
      valid: false,
      errorField: 'Sanctioned Load (kW)',
      errorMessage: 'Sanctioned Load (kW) must be greater than 0 and at most 500 kW.',
    };
  }
  if (
    !Number.isFinite(input.monthsSinceLastRecharge) ||
    input.monthsSinceLastRecharge < 0 ||
    input.monthsSinceLastRecharge > 36 ||
    !Number.isInteger(input.monthsSinceLastRecharge)
  ) {
    return {
      valid: false,
      errorField: 'Months Since Last Recharge',
      errorMessage: 'Months Since Last Recharge must be a whole number between 0 and 36.',
    };
  }
  if (!Number.isFinite(input.meterRentPerMonthBdt) || input.meterRentPerMonthBdt < 0 || input.meterRentPerMonthBdt > 5000) {
    return {
      valid: false,
      errorField: 'Meter Rent (BDT/month)',
      errorMessage: 'Meter Rent (BDT/month) must be between 0 and 5,000 BDT.',
    };
  }
  if (!Number.isFinite(input.demandChargePerKw) || input.demandChargePerKw < 0 || input.demandChargePerKw > 1000) {
    return {
      valid: false,
      errorField: 'Demand Charge (BDT/kW)',
      errorMessage: 'Demand Charge (BDT/kW) must be between 0 and 1,000 BDT.',
    };
  }
  if (!Number.isFinite(input.vatPercent) || input.vatPercent < 0 || input.vatPercent >= 50) {
    return {
      valid: false,
      errorField: 'VAT (%)',
      errorMessage: 'VAT (%) must be between 0% and 49%.',
    };
  }
  return { valid: true };
}

/**
 * Estimates units purchasable from energy credit under progressive BERC LT-A slabs
 * starting from 0 monthly consumption.
 */
function estimateUnitsFromEnergyCredit(
  creditBdt: number,
  slabs: BillCheckTariffSlab[],
  lifelineEnabled: boolean,
  lifelineMaxUnits: number,
  lifelineRateBdt: number
): number {
  if (creditBdt <= 0) return 0;

  if (lifelineEnabled && lifelineRateBdt > 0) {
    const maxLifelineCost = lifelineMaxUnits * lifelineRateBdt;
    if (creditBdt <= maxLifelineCost) {
      return round2(creditBdt / lifelineRateBdt);
    }
  }

  let remainingBdt = creditBdt;
  let totalUnits = 0;
  const sorted = [...slabs].sort((a, b) => a.minUnit - b.minUnit);

  for (const slab of sorted) {
    if (remainingBdt <= 0 || slab.rateBdt <= 0) break;
    if (slab.maxUnit === null) {
      totalUnits += remainingBdt / slab.rateBdt;
      remainingBdt = 0;
    } else {
      const span = Math.max(0, slab.maxUnit - slab.minUnit);
      const maxSpanCost = span * slab.rateBdt;
      if (remainingBdt >= maxSpanCost) {
        totalUnits += span;
        remainingBdt -= maxSpanCost;
      } else {
        totalUnits += remainingBdt / slab.rateBdt;
        remainingBdt = 0;
      }
    }
  }

  return round2(totalUnits);
}

export function calculatePrepaidRecharge(input: PrepaidRechargeInput): PrepaidRechargeResult {
  const check = validatePrepaidInput(input);
  if (!check.valid) {
    throw new Error(check.errorMessage || 'Invalid Prepaid Recharge input.');
  }

  const recharge = round2(input.rechargeAmountBdt);
  const vatRate = input.vatPercent / 100;
  const vatBdt = round2(recharge * vatRate);

  const currentMonths = input.monthsSinceLastRecharge >= 1 ? 1 : 0;
  const arrearsMonths = Math.max(0, input.monthsSinceLastRecharge - 1);

  const monthlyDemandBdt = round2(input.sanctionedLoadKW * input.demandChargePerKw);
  const demandCurrentBdt = round2(monthlyDemandBdt * currentMonths);
  const demandArrearsBdt = round2(monthlyDemandBdt * arrearsMonths);

  const effectiveMeterRentPerMonth =
    input.meterOwnership === 'customer' ? 0 : round2(input.meterRentPerMonthBdt);
  const meterRentCurrentBdt = round2(effectiveMeterRentPerMonth * currentMonths);
  const meterRentArrearsBdt = round2(effectiveMeterRentPerMonth * arrearsMonths);
  const totalMeterRentBdt = round2(meterRentCurrentBdt + meterRentArrearsBdt);

  const fixedDeductionsBdt = round2(demandCurrentBdt + demandArrearsBdt + totalMeterRentBdt);
  const totalDeductionsBdt = round2(vatBdt + fixedDeductionsBdt);
  const rawRemaining = round2(recharge - totalDeductionsBdt);
  const insufficientRecharge = rawRemaining <= 0;
  const remainingEnergyCreditBdt = Math.max(0, rawRemaining);
  const shortfallBdt = rawRemaining < 0 ? round2(Math.abs(rawRemaining)) : 0;

  const sortedSlabs = [...input.slabs].sort((a, b) => a.minUnit - b.minUnit);
  const slab1Rate = sortedSlabs[0]?.rateBdt ?? 5.26;
  const slab2Rate = sortedSlabs[1]?.rateBdt ?? 8.50;

  const estimatedUnitsProgressive = estimateUnitsFromEnergyCredit(
    remainingEnergyCreditBdt,
    sortedSlabs,
    input.lifelineEnabled,
    input.lifelineMaxUnits,
    input.lifelineRateBdt
  );
  const estimatedUnitsAtSlab1 =
    remainingEnergyCreditBdt > 0 && slab1Rate > 0 ? round2(remainingEnergyCreditBdt / slab1Rate) : 0;
  const estimatedUnitsAtSlab2 =
    remainingEnergyCreditBdt > 0 && slab2Rate > 0 ? round2(remainingEnergyCreditBdt / slab2Rate) : 0;

  // Minimum recharge to cover fixed deductions + VAT + at least ৳200 usable energy credit
  const netFactor = Math.max(0.01, 1 - vatRate);
  const minimumBreakEvenRechargeBdt = Math.ceil(fixedDeductionsBdt / netFactor);
  const recommendedMinimumRechargeBdt =
    Math.ceil(((fixedDeductionsBdt + 200) / netFactor) / 50) * 50;

  const deductionLines: PrepaidDeductionLine[] = [
    {
      id: 'vat',
      labelEn: `VAT (${input.vatPercent}% on recharge)`,
      labelBn: `ভ্যাট (${input.vatPercent}% রিচার্জের ওপর)`,
      formula: `৳${recharge} × ${input.vatPercent}% = ৳${vatBdt.toFixed(2)}`,
      amountBdt: vatBdt,
    },
    {
      id: 'demand_current',
      labelEn: 'Demand Charge (Current Month)',
      labelBn: 'ডিমান্ড চার্জ (চলতি মাস)',
      formula: `${input.sanctionedLoadKW} kW × ৳${input.demandChargePerKw} × ${currentMonths} mo = ৳${demandCurrentBdt.toFixed(2)}`,
      amountBdt: demandCurrentBdt,
    },
    {
      id: 'demand_arrears',
      labelEn: `Demand Charge Arrears (${arrearsMonths} mo)`,
      labelBn: `বকেয়া ডিমান্ড চার্জ (${arrearsMonths} মাস)`,
      formula: `${input.sanctionedLoadKW} kW × ৳${input.demandChargePerKw} × ${arrearsMonths} mo = ৳${demandArrearsBdt.toFixed(2)}`,
      amountBdt: demandArrearsBdt,
    },
    {
      id: 'meter_rent_current',
      labelEn: `Meter Rent (Current Month · ${input.meterOwnership === 'customer' ? 'Customer-owned' : input.phase === '3-phase' ? 'Company 3Φ' : 'Company 1Φ'})`,
      labelBn: `মিটার ভাড়া (চলতি মাস · ${input.meterOwnership === 'customer' ? 'নিজস্ব মিটার' : input.phase === '3-phase' ? 'কোম্পানি ৩-ফেজ' : 'কোম্পানি ১-ফেজ'})`,
      formula: `৳${effectiveMeterRentPerMonth} × ${currentMonths} mo = ৳${meterRentCurrentBdt.toFixed(2)}`,
      amountBdt: meterRentCurrentBdt,
    },
    ...(arrearsMonths > 0
      ? [
          {
            id: 'meter_rent_arrears',
            labelEn: `Meter Rent Arrears (${arrearsMonths} mo)`,
            labelBn: `বকেয়া মিটার ভাড়া (${arrearsMonths} মাস)`,
            formula: `৳${effectiveMeterRentPerMonth} × ${arrearsMonths} mo = ৳${meterRentArrearsBdt.toFixed(2)}`,
            amountBdt: meterRentArrearsBdt,
          },
        ]
      : []),
  ];

  const banglaExplanation = insufficientRecharge
    ? `৳${recharge} রিচার্জ করলে ভ্যাট (৳${vatBdt}), চলতি ও বকেয়া ডিমান্ড চার্জ (৳${round2(demandCurrentBdt + demandArrearsBdt)}) এবং মিটার ভাড়া (৳${totalMeterRentBdt}) বাবদ মোট ৳${totalDeductionsBdt} কাটা পড়বে — ফলে কোনো এনার্জি ব্যালেন্স থাকবে না (ঘাটতি ৳${shortfallBdt})। কমপক্ষে ৳${recommendedMinimumRechargeBdt} রিচার্জ করুন।`
    : `৳${recharge} রিচার্জে ${input.vatPercent}% ভ্যাট (৳${vatBdt}) + চলতি ডিমান্ড চার্জ (৳${demandCurrentBdt})${demandArrearsBdt > 0 ? ` + বকেয়া ডিমান্ড (৳${demandArrearsBdt})` : ''} + মিটার ভাড়া (৳${totalMeterRentBdt}) = মোট ৳${totalDeductionsBdt} কাটার পর আপনার মিটারে ৳${remainingEnergyCreditBdt} বিদ্যুৎ ব্যালেন্স যোগ হবে (প্রায় ${estimatedUnitsProgressive} ইউনিট, প্রথম স্ল্যাব থেকে শুরু হলে)।`;

  const englishExplanation = insufficientRecharge
    ? `A ৳${recharge} recharge is not enough to cover ৳${totalDeductionsBdt} in VAT, demand charge, and meter rent deductions (shortfall ৳${shortfallBdt}). Recharge at least ৳${recommendedMinimumRechargeBdt} to clear dues and get usable energy credit.`
    : `From ৳${recharge} recharge, total deductions are ৳${totalDeductionsBdt} (VAT ৳${vatBdt} + Demand Current ৳${demandCurrentBdt}${demandArrearsBdt > 0 ? ` + Demand Arrears ৳${demandArrearsBdt}` : ''} + Meter Rent ৳${totalMeterRentBdt}), leaving ৳${remainingEnergyCreditBdt} usable energy credit (~${estimatedUnitsProgressive} kWh from slab start).`;

  const friendlyHourNoteEn =
    'Friendly Hours & Emergency Credit (Verify with your utility — DESCO / DPDC / BPDB / BREB / NESCO / WZPDCL): Most Bangladesh prepaid meters do not disconnect during evening/night friendly hours or Fridays/government holidays, and offer temporary emergency credit that is automatically deducted from your next recharge.';

  const friendlyHourNoteBn =
    'ফ্রেন্ডলি আওয়ার ও ইমার্জেন্সি ব্যালেন্স (আপনার বিদ্যুৎ অফিস — DESCO/DPDC/BPDB/BREB/NESCO/WZPDCL থেকে নিশ্চিত হোন): সাধারণত বিকাল থেকে পরদিন সকাল এবং শুক্রবার/সরকারি ছুটির দিনে প্রিপেইড মিটার বন্ধ হয় না। ইমার্জেন্সি ব্যালেন্স নিলে পরের রিচার্জ থেকে তা কেটে নেওয়া হয়।';

  const steps: string[] = [
    `1. Recharge Amount = ৳${recharge.toFixed(2)} | Sanctioned Load = ${input.sanctionedLoadKW} kW (${input.phase === '3-phase' ? '3-Phase' : '1-Phase'}) | Months Since Last Recharge = ${input.monthsSinceLastRecharge}`,
    `2. VAT (${input.vatPercent}%): ৳${recharge.toFixed(2)} × ${round3(vatRate)} = ৳${vatBdt.toFixed(2)}`,
    `3. Demand Charge (Current Month): ${input.sanctionedLoadKW} kW × ৳${input.demandChargePerKw} × ${currentMonths} = ৳${demandCurrentBdt.toFixed(2)}`,
    `4. Demand Charge (Arrears — ${arrearsMonths} unpaid month${arrearsMonths === 1 ? '' : 's'}): ${input.sanctionedLoadKW} kW × ৳${input.demandChargePerKw} × ${arrearsMonths} = ৳${demandArrearsBdt.toFixed(2)}`,
    `5. Meter Rent (${input.meterOwnership === 'customer' ? 'Customer-owned = ৳0' : `${input.phase === '3-phase' ? 'Company 3Φ' : 'Company 1Φ'} = ৳${effectiveMeterRentPerMonth}/mo`}): Current ৳${meterRentCurrentBdt.toFixed(2)}${arrearsMonths > 0 ? ` + Arrears ৳${meterRentArrearsBdt.toFixed(2)} = ৳${totalMeterRentBdt.toFixed(2)}` : ''}`,
    `6. Total Deductions = ৳${vatBdt.toFixed(2)} + ৳${demandCurrentBdt.toFixed(2)} + ৳${demandArrearsBdt.toFixed(2)} + ৳${totalMeterRentBdt.toFixed(2)} = ৳${totalDeductionsBdt.toFixed(2)}`,
    `7. Remaining Energy Credit = ৳${recharge.toFixed(2)} − ৳${totalDeductionsBdt.toFixed(2)} = ৳${rawRemaining.toFixed(2)}${insufficientRecharge ? ` (INSUFFICIENT — shortfall ৳${shortfallBdt.toFixed(2)})` : ''}`,
    `8. Estimated Energy Units: ~${estimatedUnitsProgressive} kWh (progressive BERC LT-A from 0u) · Slab 1 (৳${slab1Rate}): ${estimatedUnitsAtSlab1} kWh · Slab 2 (৳${slab2Rate}): ${estimatedUnitsAtSlab2} kWh`,
    `9. Minimum Suggested Recharge (Clears fixed dues + ৳200 usable energy after ${input.vatPercent}% VAT): ৳${recommendedMinimumRechargeBdt} (Break-even: ৳${minimumBreakEvenRechargeBdt})`,
  ];

  return {
    rechargeAmountBdt: recharge,
    vatBdt,
    demandCurrentBdt,
    demandArrearsBdt,
    demandArrearsMonths: arrearsMonths,
    meterRentCurrentBdt,
    meterRentArrearsBdt,
    totalMeterRentBdt,
    totalDeductionsBdt,
    remainingEnergyCreditBdt,
    insufficientRecharge,
    shortfallBdt,
    estimatedUnitsProgressive,
    estimatedUnitsAtSlab1,
    estimatedUnitsAtSlab2,
    minimumBreakEvenRechargeBdt,
    recommendedMinimumRechargeBdt,
    deductionLines,
    banglaExplanation,
    englishExplanation,
    friendlyHourNoteEn,
    friendlyHourNoteBn,
    formulaUsed:
      'Credit = Recharge − [VAT (5%) + Demand_Current + Demand_Arrears + Meter_Rent]',
    steps,
    tariffSourceLabel: BERC_JUNE_2026_TARIFF_SOURCE,
  };
}
