// ============================================================================
// SECTION 1 — Bill Check: "Why is my bill so high?" (Bangladesh BERC LT-A)
// Pure TypeScript — zero DOM/React dependencies (safe for node:test).
// ============================================================================

import { round2, round3 } from './calculations';

export type BillCheckInputMode = 'appliances' | 'direct_units' | 'meter_reading';

export type MeterOwnershipMode = 'customer_owned' | 'company_1ph' | 'company_3ph';

export interface BillCheckTariffSlab {
  id: string;
  label: string;
  minUnit: number;
  maxUnit: number | null;
  rateBdt: number;
}

export interface BillCheckApplianceItem {
  id: string;
  name: string;
  bnName: string;
  watts: number;
  qty: number;
  hoursPerDay: number;
  daysPerMonth: number;
  dutyCycle: number; // 0.05 to 1.0 (e.g., 0.5 for fridge compressor, 1.0 for continuous)
}

export interface BillCheckAppliancePreset {
  key: string;
  name: string;
  bnName: string;
  defaultWatts: number;
  defaultQty: number;
  defaultHoursPerDay: number;
  defaultDaysPerMonth: number;
  defaultDutyCycle: number;
  noteEn: string;
  noteBn: string;
}

export interface BillCheckInput {
  inputMode: BillCheckInputMode;
  directUnits: number;
  previousReading: number;
  currentReading: number;
  sanctionedLoadKW: number;
  meterOwnership: MeterOwnershipMode;
  meterRentBdt: number;
  demandChargePerKw: number;
  vatPercent: number;
  lifelineEnabled: boolean;
  lifelineMaxUnits: number;
  lifelineRateBdt: number;
  slabs: BillCheckTariffSlab[];
  appliances: BillCheckApplianceItem[];
  actualBillBdt: number | null;
}

export interface BillCheckSlabRow {
  id: string;
  label: string;
  unitsInSlab: number;
  rateBdt: number;
  amountBdt: number;
}

export interface BillCheckApplianceRow extends BillCheckApplianceItem {
  monthlyUnits: number;
  sharePercent: number;
  estimatedTakaWithVat: number;
  formulaText: string;
}

export interface SlabJumpWarning {
  crossedThresholdUnits: number;
  currentSlabRate: number;
  previousSlabRate: number;
  unitsAboveThreshold: number;
  potentialMonthlySavingBdt: number;
  messageEn: string;
  messageBn: string;
}

export interface BillDifferenceAnalysis {
  actualBillBdt: number;
  calculatedBillBdt: number;
  differenceBdt: number; // actual - calculated
  differencePercent: number;
  verdict: 'match' | 'actual_higher' | 'actual_lower';
  summaryEn: string;
  summaryBn: string;
}

export interface BillCheckChecklistItem {
  id: string;
  titleEn: string;
  titleBn: string;
  detailEn: string;
  detailBn: string;
  flagged: boolean;
}

export interface BillCheckResult {
  totalUnits: number;
  lifelineApplied: boolean;
  slabBreakdown: BillCheckSlabRow[];
  energyChargeBdt: number;
  demandChargeBdt: number;
  vatBaseBdt: number;
  vatBdt: number;
  meterRentBdt: number;
  expectedTotalBillBdt: number;
  effectiveRatePerUnitBdt: number;
  rankedAppliances: BillCheckApplianceRow[];
  slabJumpWarning: SlabJumpWarning | null;
  differenceAnalysis: BillDifferenceAnalysis | null;
  checklist: BillCheckChecklistItem[];
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
  tariffSourceLabel: string;
}

export interface ValidationOutcome {
  valid: boolean;
  errorField?: string;
  errorMessage?: string;
}

export const BERC_JUNE_2026_TARIFF_SOURCE =
  'BERC Residential LT-A Tariff (Effective June 2026 billing month — all rates user-editable)';

export const BERC_JUNE_2026_SLABS: BillCheckTariffSlab[] = [
  { id: 's1', label: '0 – 75 Units', minUnit: 0, maxUnit: 75, rateBdt: 5.26 },
  { id: 's2', label: '76 – 200 Units', minUnit: 75, maxUnit: 200, rateBdt: 8.50 },
  { id: 's3', label: '201 – 300 Units', minUnit: 200, maxUnit: 300, rateBdt: 9.10 },
  { id: 's4', label: '301 – 400 Units', minUnit: 300, maxUnit: 400, rateBdt: 9.62 },
  { id: 's5', label: '401 – 600 Units', minUnit: 400, maxUnit: 600, rateBdt: 15.01 },
  { id: 's6', label: 'Above 600 Units', minUnit: 600, maxUnit: null, rateBdt: 17.35 },
];

export const METER_RENT_DEFAULTS: Record<MeterOwnershipMode, number> = {
  customer_owned: 0,
  company_1ph: 40,
  company_3ph: 250,
};

export const BILL_CHECK_APPLIANCE_PRESETS: BillCheckAppliancePreset[] = [
  {
    key: 'ac_1_5t',
    name: 'AC 1.5 Ton',
    bnName: 'এসি ১.৫ টন',
    defaultWatts: 1500,
    defaultQty: 1,
    defaultHoursPerDay: 8,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 1.0,
    noteEn: 'Set duty 0.65–0.80 for inverter AC or 1.0 for full-load check',
    noteBn: 'ইনভার্টার এসিতে ডিউটি সাইকেল ০.৬৫–০.৮০, ফুল লোডে ১.০ দিন',
  },
  {
    key: 'ac_1t',
    name: 'AC 1.0 Ton',
    bnName: 'এসি ১.০ টন',
    defaultWatts: 1000,
    defaultQty: 1,
    defaultHoursPerDay: 8,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 0.75,
    noteEn: 'Typical 1.0 Ton split AC compressor load',
    noteBn: 'সাধারণ ১ টন স্প্লিট এসি',
  },
  {
    key: 'ac_2t',
    name: 'AC 2.0 Ton',
    bnName: 'এসি ২.০ টন',
    defaultWatts: 2000,
    defaultQty: 1,
    defaultHoursPerDay: 6,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 0.75,
    noteEn: 'Large room 2.0 Ton split AC',
    noteBn: 'বড় রুমের ২ টন এসি',
  },
  {
    key: 'fridge',
    name: 'Refrigerator (Fridge)',
    bnName: 'ফ্রিজ / রেফ্রিজারেটর',
    defaultWatts: 150,
    defaultQty: 1,
    defaultHoursPerDay: 24,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 0.5,
    noteEn: 'Plugged in 24h; compressor typically runs ~50% duty cycle',
    noteBn: '২৪ ঘণ্টা চালু থাকলেও কম্প্রেসার সাধারণত ৫০% (০.৫) সময় চলে',
  },
  {
    key: 'fan',
    name: 'Ceiling Fan',
    bnName: 'সিলিং ফ্যান',
    defaultWatts: 75,
    defaultQty: 3,
    defaultHoursPerDay: 12,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 1.0,
    noteEn: 'Standard AC fan ~75W (BLDC fan ~30W)',
    noteBn: 'সাধারণ ফ্যান ৭৫ ওয়াট (BLDC হলে ৩০ ওয়াট)',
  },
  {
    key: 'light',
    name: 'LED Light / Tube',
    bnName: 'এলইডি লাইট / টিউব',
    defaultWatts: 18,
    defaultQty: 6,
    defaultHoursPerDay: 6,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 1.0,
    noteEn: 'LED bulb or tube light',
    noteBn: 'বাসার এলইডি বাল্ব বা টিউব লাইট',
  },
  {
    key: 'geyser',
    name: 'Water Heater / Geyser',
    bnName: 'গিজার / ওয়াটার হিটার',
    defaultWatts: 2000,
    defaultQty: 1,
    defaultHoursPerDay: 1,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 1.0,
    noteEn: 'High wattage resistive heating load',
    noteBn: 'বেশি ওয়াটের হিটিং লোড',
  },
  {
    key: 'pump',
    name: 'Water Pump (1 HP)',
    bnName: 'পানির পাম্প (১ এইচপি)',
    defaultWatts: 750,
    defaultQty: 1,
    defaultHoursPerDay: 1,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 1.0,
    noteEn: 'Rooftop tank water lifting pump',
    noteBn: 'ছাদের ট্যাংকে পানি তোলার পাম্প',
  },
  {
    key: 'iron',
    name: 'Electric Iron',
    bnName: 'ইলেকট্রিক ইস্ত্রি',
    defaultWatts: 1000,
    defaultQty: 1,
    defaultHoursPerDay: 0.5,
    defaultDaysPerMonth: 20,
    defaultDutyCycle: 0.7,
    noteEn: 'Thermostat cycles on/off (~0.7 duty)',
    noteBn: 'থার্মোস্ট্যাট অন/অফ হয়ে চলে (ডিউটি ~০.৭)',
  },
  {
    key: 'tv',
    name: 'LED / Smart TV',
    bnName: 'এলইডি / স্মার্ট টিভি',
    defaultWatts: 100,
    defaultQty: 1,
    defaultHoursPerDay: 5,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 1.0,
    noteEn: '32–55 inch LED/Smart TV',
    noteBn: 'সাধারণ এলইডি বা স্মার্ট টিভি',
  },
  {
    key: 'router',
    name: 'Wi-Fi Router & ONU',
    bnName: 'ওয়াই-ফাই রাউটার ও ওএনইউ',
    defaultWatts: 12,
    defaultQty: 1,
    defaultHoursPerDay: 24,
    defaultDaysPerMonth: 30,
    defaultDutyCycle: 1.0,
    noteEn: 'Runs 24 hours continuously',
    noteBn: '২৪ ঘণ্টা একটানা চলে',
  },
];

export function createDefaultBillCheckInput(): BillCheckInput {
  return {
    inputMode: 'appliances',
    directUnits: 250,
    previousReading: 12400,
    currentReading: 12650,
    sanctionedLoadKW: 2,
    meterOwnership: 'customer_owned',
    meterRentBdt: 0,
    demandChargePerKw: 42,
    vatPercent: 5,
    lifelineEnabled: true,
    lifelineMaxUnits: 50,
    lifelineRateBdt: 4.63,
    slabs: BERC_JUNE_2026_SLABS.map((s) => ({ ...s })),
    appliances: [
      {
        id: 'app_ac',
        name: 'AC 1.5 Ton',
        bnName: 'এসি ১.৫ টন',
        watts: 1500,
        qty: 1,
        hoursPerDay: 8,
        daysPerMonth: 30,
        dutyCycle: 1.0,
      },
      {
        id: 'app_fridge',
        name: 'Refrigerator (Fridge)',
        bnName: 'ফ্রিজ / রেফ্রিজারেটর',
        watts: 150,
        qty: 1,
        hoursPerDay: 24,
        daysPerMonth: 30,
        dutyCycle: 0.5,
      },
      {
        id: 'app_fan',
        name: 'Ceiling Fan',
        bnName: 'সিলিং ফ্যান',
        watts: 75,
        qty: 3,
        hoursPerDay: 10,
        daysPerMonth: 30,
        dutyCycle: 1.0,
      },
      {
        id: 'app_light',
        name: 'LED Light / Tube',
        bnName: 'এলইডি লাইট / টিউব',
        watts: 18,
        qty: 5,
        hoursPerDay: 6,
        daysPerMonth: 30,
        dutyCycle: 1.0,
      },
    ],
    actualBillBdt: null,
  };
}

export function calculateApplianceMonthlyUnits(item: Pick<BillCheckApplianceItem, 'watts' | 'qty' | 'hoursPerDay' | 'daysPerMonth' | 'dutyCycle'>): number {
  const raw = (item.watts * item.qty * item.hoursPerDay * item.daysPerMonth * item.dutyCycle) / 1000;
  return round2(raw);
}

export function computeProgressiveBillForUnits(params: {
  units: number;
  sanctionedLoadKW: number;
  demandChargePerKw: number;
  meterRentBdt: number;
  vatPercent: number;
  lifelineEnabled: boolean;
  lifelineMaxUnits: number;
  lifelineRateBdt: number;
  slabs: BillCheckTariffSlab[];
}): {
  lifelineApplied: boolean;
  slabBreakdown: BillCheckSlabRow[];
  energyChargeBdt: number;
  demandChargeBdt: number;
  vatBaseBdt: number;
  vatBdt: number;
  totalBillBdt: number;
} {
  const u = Math.max(0, round2(params.units));
  const slabBreakdown: BillCheckSlabRow[] = [];
  let energyExact = 0;
  let lifelineApplied = false;

  if (params.lifelineEnabled && u > 0 && u <= params.lifelineMaxUnits) {
    lifelineApplied = true;
    const amt = u * params.lifelineRateBdt;
    energyExact = amt;
    slabBreakdown.push({
      id: 'lifeline',
      label: `Lifeline (0 – ${params.lifelineMaxUnits} Units)`,
      unitsInSlab: u,
      rateBdt: params.lifelineRateBdt,
      amountBdt: round2(amt),
    });
  } else if (u > 0) {
    const sorted = [...params.slabs].sort((a, b) => a.minUnit - b.minUnit);
    for (const slab of sorted) {
      if (u <= slab.minUnit) continue;
      const upper = slab.maxUnit === null ? u : Math.min(u, slab.maxUnit);
      const slabUnits = round2(Math.max(0, upper - slab.minUnit));
      if (slabUnits <= 0) continue;
      const amt = slabUnits * slab.rateBdt;
      energyExact += amt;
      slabBreakdown.push({
        id: slab.id,
        label: slab.label,
        unitsInSlab: slabUnits,
        rateBdt: slab.rateBdt,
        amountBdt: round2(amt),
      });
    }
  }

  const energyChargeBdt = round2(energyExact);
  const demandChargeBdt = round2(params.sanctionedLoadKW * params.demandChargePerKw);
  const vatBaseBdt = round2(energyChargeBdt + demandChargeBdt);
  const vatBdt = round2(vatBaseBdt * (params.vatPercent / 100));
  const totalBillBdt = round2(vatBaseBdt + vatBdt + params.meterRentBdt);

  return {
    lifelineApplied,
    slabBreakdown,
    energyChargeBdt,
    demandChargeBdt,
    vatBaseBdt,
    vatBdt,
    totalBillBdt,
  };
}

export function validateBillCheckInput(input: BillCheckInput): ValidationOutcome {
  if (!Number.isFinite(input.sanctionedLoadKW) || input.sanctionedLoadKW <= 0 || input.sanctionedLoadKW > 500) {
    return {
      valid: false,
      errorField: 'Sanctioned Load (kW)',
      errorMessage: 'Sanctioned Load (kW) must be greater than 0 and at most 500 kW.',
    };
  }
  if (!Number.isFinite(input.demandChargePerKw) || input.demandChargePerKw < 0 || input.demandChargePerKw > 1000) {
    return {
      valid: false,
      errorField: 'Demand Charge (BDT/kW)',
      errorMessage: 'Demand Charge (BDT/kW) must be between 0 and 1,000 BDT.',
    };
  }
  if (!Number.isFinite(input.meterRentBdt) || input.meterRentBdt < 0 || input.meterRentBdt > 5000) {
    return {
      valid: false,
      errorField: 'Meter Rent (BDT)',
      errorMessage: 'Meter Rent (BDT) must be between 0 and 5,000 BDT.',
    };
  }
  if (!Number.isFinite(input.vatPercent) || input.vatPercent < 0 || input.vatPercent > 50) {
    return {
      valid: false,
      errorField: 'VAT (%)',
      errorMessage: 'VAT (%) must be between 0% and 50%.',
    };
  }

  if (input.inputMode === 'direct_units') {
    if (!Number.isFinite(input.directUnits) || input.directUnits <= 0 || input.directUnits > 100000) {
      return {
        valid: false,
        errorField: 'Monthly Units (kWh)',
        errorMessage: 'Monthly Units (kWh) must be greater than 0 and at most 100,000 units.',
      };
    }
  } else if (input.inputMode === 'meter_reading') {
    if (!Number.isFinite(input.previousReading) || input.previousReading < 0) {
      return {
        valid: false,
        errorField: 'Previous Meter Reading',
        errorMessage: 'Previous Meter Reading must be a valid non-negative number.',
      };
    }
    if (!Number.isFinite(input.currentReading) || input.currentReading <= input.previousReading) {
      return {
        valid: false,
        errorField: 'Current Meter Reading',
        errorMessage: 'Current Meter Reading must be strictly greater than Previous Meter Reading.',
      };
    }
    if (input.currentReading - input.previousReading > 100000) {
      return {
        valid: false,
        errorField: 'Current Meter Reading',
        errorMessage: 'Calculated monthly consumption exceeds 100,000 units — check meter readings.',
      };
    }
  } else {
    if (!input.appliances || input.appliances.length === 0) {
      return {
        valid: false,
        errorField: 'Appliances List',
        errorMessage: 'Add at least one appliance to calculate your bill breakdown.',
      };
    }
    for (const app of input.appliances) {
      const label = app.name.trim() || 'Appliance';
      if (!Number.isFinite(app.watts) || app.watts <= 0 || app.watts > 50000) {
        return {
          valid: false,
          errorField: `${label} — Watts`,
          errorMessage: `${label}: Watts must be greater than 0 and at most 50,000 W.`,
        };
      }
      if (!Number.isFinite(app.qty) || app.qty <= 0 || app.qty > 500) {
        return {
          valid: false,
          errorField: `${label} — Quantity`,
          errorMessage: `${label}: Quantity must be greater than 0 and at most 500.`,
        };
      }
      if (!Number.isFinite(app.hoursPerDay) || app.hoursPerDay <= 0 || app.hoursPerDay > 24) {
        return {
          valid: false,
          errorField: `${label} — Hours/Day`,
          errorMessage: `${label}: Hours/Day must be greater than 0 and at most 24.`,
        };
      }
      if (!Number.isFinite(app.daysPerMonth) || app.daysPerMonth <= 0 || app.daysPerMonth > 31) {
        return {
          valid: false,
          errorField: `${label} — Days/Month`,
          errorMessage: `${label}: Days/Month must be greater than 0 and at most 31.`,
        };
      }
      if (!Number.isFinite(app.dutyCycle) || app.dutyCycle <= 0 || app.dutyCycle > 1) {
        return {
          valid: false,
          errorField: `${label} — Duty Cycle`,
          errorMessage: `${label}: Duty Cycle must be between 0.05 and 1.00.`,
        };
      }
    }
  }

  if (input.actualBillBdt !== null) {
    if (!Number.isFinite(input.actualBillBdt) || input.actualBillBdt <= 0 || input.actualBillBdt > 5000000) {
      return {
        valid: false,
        errorField: 'Actual Utility Bill (BDT)',
        errorMessage: 'Actual Utility Bill (BDT) must be greater than 0 (or leave blank to skip comparison).',
      };
    }
  }

  return { valid: true };
}

export function calculateBillCheck(input: BillCheckInput): BillCheckResult {
  const check = validateBillCheckInput(input);
  if (!check.valid) {
    throw new Error(check.errorMessage || 'Invalid Bill Check input.');
  }

  // Step 1: Appliance units (always computed if appliances exist, used directly in 'appliances' mode)
  const rawApplianceRows = input.appliances.map((item) => {
    const monthlyUnits = calculateApplianceMonthlyUnits(item);
    return {
      ...item,
      monthlyUnits,
      formulaText: `(${item.watts}W × ${item.qty} × ${item.hoursPerDay}h × ${item.daysPerMonth}d × ${item.dutyCycle}) / 1000 = ${monthlyUnits} kWh`,
    };
  });

  const applianceTotalUnits = round2(rawApplianceRows.reduce((s, r) => s + r.monthlyUnits, 0));

  const totalUnits =
    input.inputMode === 'direct_units'
      ? round2(input.directUnits)
      : input.inputMode === 'meter_reading'
      ? round2(input.currentReading - input.previousReading)
      : applianceTotalUnits;

  // Step 2: Progressive BERC LT-A June 2026 bill
  const bill = computeProgressiveBillForUnits({
    units: totalUnits,
    sanctionedLoadKW: input.sanctionedLoadKW,
    demandChargePerKw: input.demandChargePerKw,
    meterRentBdt: input.meterRentBdt,
    vatPercent: input.vatPercent,
    lifelineEnabled: input.lifelineEnabled,
    lifelineMaxUnits: input.lifelineMaxUnits,
    lifelineRateBdt: input.lifelineRateBdt,
    slabs: input.slabs,
  });

  const effectiveRatePerUnitBdt = totalUnits > 0 ? round2(bill.totalBillBdt / totalUnits) : 0;

  // Step 3: Rank appliances by monthly units and estimate each appliance's BDT impact (energy + 5% VAT share)
  const energyWithVat = bill.energyChargeBdt * (1 + input.vatPercent / 100);
  const shareDenominator = input.inputMode === 'appliances' ? Math.max(applianceTotalUnits, 0.01) : Math.max(totalUnits, 0.01);

  const rankedAppliances: BillCheckApplianceRow[] = rawApplianceRows
    .map((r) => {
      const shareRatio = r.monthlyUnits / shareDenominator;
      return {
        ...r,
        sharePercent: round2(shareRatio * 100),
        estimatedTakaWithVat: round2(energyWithVat * shareRatio),
      };
    })
    .sort((a, b) => b.monthlyUnits - a.monthlyUnits);

  // Step 4: Slab-Jump Warning & Exact Potential Saving
  let slabJumpWarning: SlabJumpWarning | null = null;
  const sortedSlabs = [...input.slabs].sort((a, b) => a.minUnit - b.minUnit);

  if (input.lifelineEnabled && totalUnits > input.lifelineMaxUnits && totalUnits <= 75) {
    // Just lost lifeline!
    const atThreshold = computeProgressiveBillForUnits({
      units: input.lifelineMaxUnits,
      sanctionedLoadKW: input.sanctionedLoadKW,
      demandChargePerKw: input.demandChargePerKw,
      meterRentBdt: input.meterRentBdt,
      vatPercent: input.vatPercent,
      lifelineEnabled: input.lifelineEnabled,
      lifelineMaxUnits: input.lifelineMaxUnits,
      lifelineRateBdt: input.lifelineRateBdt,
      slabs: input.slabs,
    });
    const unitsOver = round2(totalUnits - input.lifelineMaxUnits);
    const saving = round2(bill.totalBillBdt - atThreshold.totalBillBdt);
    slabJumpWarning = {
      crossedThresholdUnits: input.lifelineMaxUnits,
      currentSlabRate: sortedSlabs[0]?.rateBdt ?? 5.26,
      previousSlabRate: input.lifelineRateBdt,
      unitsAboveThreshold: unitsOver,
      potentialMonthlySavingBdt: saving,
      messageEn: `You crossed the ${input.lifelineMaxUnits}-unit Lifeline limit by ${unitsOver} units, raising ALL units from ৳${input.lifelineRateBdt} to ৳${sortedSlabs[0]?.rateBdt ?? 5.26}/u. Trimming ${unitsOver} units saves ৳${saving.toFixed(2)}/month (incl. ${input.vatPercent}% VAT).`,
      messageBn: `আপনি ৫০ ইউনিটের লাইফলাইন সীমা ${unitsOver} ইউনিট পার করেছেন, ফলে সব ইউনিটেই ৳${input.lifelineRateBdt} এর বদলে ৳${sortedSlabs[0]?.rateBdt ?? 5.26} রেট পড়েছে। মাত্র ${unitsOver} ইউনিট কমালে মাসে ৳${saving.toFixed(2)} বাঁচবে।`,
    };
  } else if (bill.slabBreakdown.length >= 2) {
    const topSlab = bill.slabBreakdown[bill.slabBreakdown.length - 1];
    const prevSlab = bill.slabBreakdown[bill.slabBreakdown.length - 2];
    const matchedSlabDef = sortedSlabs.find((s) => s.id === topSlab.id);
    const threshold = matchedSlabDef?.minUnit ?? 75;
    const atThreshold = computeProgressiveBillForUnits({
      units: threshold,
      sanctionedLoadKW: input.sanctionedLoadKW,
      demandChargePerKw: input.demandChargePerKw,
      meterRentBdt: input.meterRentBdt,
      vatPercent: input.vatPercent,
      lifelineEnabled: input.lifelineEnabled,
      lifelineMaxUnits: input.lifelineMaxUnits,
      lifelineRateBdt: input.lifelineRateBdt,
      slabs: input.slabs,
    });
    const unitsOver = round2(totalUnits - threshold);
    const saving = round2(bill.totalBillBdt - atThreshold.totalBillBdt);
    slabJumpWarning = {
      crossedThresholdUnits: threshold,
      currentSlabRate: topSlab.rateBdt,
      previousSlabRate: prevSlab.rateBdt,
      unitsAboveThreshold: unitsOver,
      potentialMonthlySavingBdt: saving,
      messageEn: `Slab Jump Alert: ${unitsOver} units entered the ${topSlab.label} slab at ৳${topSlab.rateBdt.toFixed(2)}/u (up from ৳${prevSlab.rateBdt.toFixed(2)}/u). Staying within ${threshold} units saves ৳${saving.toFixed(2)}/month (incl. ${input.vatPercent}% VAT).`,
      messageBn: `স্ল্যাব জাম্প সতর্কতা: ${unitsOver} ইউনিট ${topSlab.label} স্ল্যাবে (৳${topSlab.rateBdt.toFixed(2)}/ইউনিট) চলে গেছে (আগের স্ল্যাব ৳${prevSlab.rateBdt.toFixed(2)})। ${threshold} ইউনিটের মধ্যে রাখলে মাসে ৳${saving.toFixed(2)} সাশ্রয় হবে।`,
    };
  }

  // Step 5: Actual Bill vs Calculated Bill comparison
  let differenceAnalysis: BillDifferenceAnalysis | null = null;
  if (input.actualBillBdt !== null && input.actualBillBdt > 0) {
    const diff = round2(input.actualBillBdt - bill.totalBillBdt);
    const diffPct = bill.totalBillBdt > 0 ? round2((diff / bill.totalBillBdt) * 100) : 0;
    const verdict: BillDifferenceAnalysis['verdict'] =
      Math.abs(diff) <= Math.max(15, bill.totalBillBdt * 0.03)
        ? 'match'
        : diff > 0
        ? 'actual_higher'
        : 'actual_lower';
    differenceAnalysis = {
      actualBillBdt: round2(input.actualBillBdt),
      calculatedBillBdt: bill.totalBillBdt,
      differenceBdt: diff,
      differencePercent: diffPct,
      verdict,
      summaryEn:
        verdict === 'match'
          ? `Your utility bill (৳${round2(input.actualBillBdt).toFixed(2)}) closely matches the expected BERC calculation (৳${bill.totalBillBdt.toFixed(2)}, diff ৳${diff.toFixed(2)}).`
          : verdict === 'actual_higher'
          ? `Your actual utility bill is ৳${diff.toFixed(2)} (+${diffPct}%) HIGHER than expected. Check the 6-point Bangla checklist below for arrears, estimated reading, or slab jump.`
          : `Your actual utility bill is ৳${Math.abs(diff).toFixed(2)} (${diffPct}%) LOWER than calculated — your appliances may run fewer hours or lower duty cycle than entered.`,
      summaryBn:
        verdict === 'match'
          ? `আপনার বিলের কপি (৳${round2(input.actualBillBdt).toFixed(2)}) আমাদের হিসাবের (৳${bill.totalBillBdt.toFixed(2)}) সাথে প্রায় মিলে গেছে।`
          : verdict === 'actual_higher'
          ? `আপনার প্রকৃত বিল হিসাবের চেয়ে ৳${diff.toFixed(2)} (+${diffPct}%) বেশি এসেছে! নিচের ৬টি কারণ (বকেয়া, গড় রিডিং, ডিমান্ড চার্জ, লিকেজ) মিলিয়ে দেখুন।`
          : `আপনার প্রকৃত বিল হিসাবের চেয়ে ৳${Math.abs(diff).toFixed(2)} কম এসেছে — যন্ত্রপাতি সম্ভবত কম সময় বা কম ডিউটি সাইকেলে চলেছে।`,
    };
  }

  // Step 6: Bilingual Diagnostic Checklist
  const checklist: BillCheckChecklistItem[] = [
    {
      id: 'chk_slab',
      titleEn: 'Higher Tariff Slab Jump',
      titleBn: 'উচ্চ স্ল্যাবে ইউনিট চলে যাওয়া (Slab Jump)',
      detailEn: slabJumpWarning
        ? `${slabJumpWarning.unitsAboveThreshold} units billed at ৳${slabJumpWarning.currentSlabRate.toFixed(2)}/u after crossing ${slabJumpWarning.crossedThresholdUnits} units.`
        : `Currently within lower slab (${totalUnits} units). Watch 75 / 200 / 300 / 400 / 600 unit jumps.`,
      detailBn: slabJumpWarning
        ? `${slabJumpWarning.crossedThresholdUnits} ইউনিট পার হওয়ায় ${slabJumpWarning.unitsAboveThreshold} ইউনিটে ৳${slabJumpWarning.currentSlabRate.toFixed(2)} রেট পড়েছে।`
        : 'বর্তমানে নিচের স্ল্যাবে আছেন — ৭৫, ২০০, ৩০০, ৪০০ ও ৬০০ ইউনিটের ধাপ খেয়াল রাখুন।',
      flagged: Boolean(slabJumpWarning && slabJumpWarning.currentSlabRate >= 9.1),
    },
    {
      id: 'chk_demand',
      titleEn: 'Demand Charge on Sanctioned Load',
      titleBn: 'অনুমোদিত লোডের ওপর ডিমান্ড চার্জ',
      detailEn: `${input.sanctionedLoadKW} kW × ৳${input.demandChargePerKw}/kW = ৳${bill.demandChargeBdt.toFixed(2)}/month (charged every month even at low usage).`,
      detailBn: `${input.sanctionedLoadKW} কি.ও. × ৳${input.demandChargePerKw} = ৳${bill.demandChargeBdt.toFixed(2)}/মাস (বিদ্যুৎ কম চালালেও প্রতি মাসে কাটে)।`,
      flagged: input.sanctionedLoadKW >= 4,
    },
    {
      id: 'chk_rent',
      titleEn: 'Meter Rent Charge',
      titleBn: 'মিটার ভাড়া (Meter Rent)',
      detailEn:
        input.meterRentBdt > 0
          ? `৳${input.meterRentBdt.toFixed(2)}/month company meter rent included (1Φ: ৳40, 3Φ: ৳250; customer-owned: ৳0).`
          : 'Meter rent set to ৳0 (customer-owned meter). Confirm on your utility bill.',
      detailBn:
        input.meterRentBdt > 0
          ? `কোম্পানি মিটারের ভাড়া মাসে ৳${input.meterRentBdt.toFixed(2)} যোগ হয়েছে (১-ফেজ ৪০ টাকা, ৩-ফেজ ২৫০ টাকা, নিজস্ব মিটার ০ টাকা)।`
          : 'মিটার ভাড়া ৳০ ধরা হয়েছে — বিলের কাগজে মিটার ভাড়া আছে কিনা মিলিয়ে নিন।',
      flagged: input.meterRentBdt > 0,
    },
    {
      id: 'chk_vat',
      titleEn: `${input.vatPercent}% Government VAT`,
      titleBn: `${input.vatPercent}% সরকারি ভ্যাট (VAT)`,
      detailEn: `${input.vatPercent}% VAT on (Energy ৳${bill.energyChargeBdt.toFixed(2)} + Demand ৳${bill.demandChargeBdt.toFixed(2)}) = ৳${bill.vatBdt.toFixed(2)}.`,
      detailBn: `এনার্জি (৳${bill.energyChargeBdt.toFixed(2)}) + ডিমান্ড (৳${bill.demandChargeBdt.toFixed(2)}) এর ওপর ${input.vatPercent}% ভ্যাট = ৳${bill.vatBdt.toFixed(2)}।`,
      flagged: false,
    },
    {
      id: 'chk_arrears',
      titleEn: 'Previous Arrears / Late Payment Surcharge',
      titleBn: 'আগের মাসের বকেয়া বা বিলম্ব মাশুল (Arrears / LPS)',
      detailEn: 'Check the "Arrears / Previous Due" and "LPC / Late Fee" rows on your printed/SMS bill — unpaid dues carry forward.',
      detailBn: 'বিলের কপিতে "বকেয়া (Arrears)" ও "বিলম্ব মাশুল (LPC)" ঘর দেখুন — আগের মাসের টাকা যুক্ত থাকলে বিল বেশি দেখায়।',
      flagged: Boolean(differenceAnalysis && differenceAnalysis.verdict === 'actual_higher'),
    },
    {
      id: 'chk_reading',
      titleEn: 'Estimated Reading or Earth Leakage',
      titleBn: 'গড় রিডিং (Estimated) বা ওয়্যারিং লিকেজ',
      detailEn: 'Compare the "Present Reading" on your bill with your physical meter display. Turn off all switches — if the meter still pulses, call an electrician for leakage.',
      detailBn: 'বিলের "বর্তমান রিডিং" মিটারের সাথে মেলান। বাসার সব সুইচ বন্ধ করেও মিটারের লাইট জ্বলে-নেভে কিনা দেখুন (আর্থ লিকেজ চেক)।',
      flagged: Boolean(differenceAnalysis && differenceAnalysis.verdict === 'actual_higher'),
    },
  ];

  // Step 7: Formula & Step-by-step Derivation with Substituted Values
  const slabFormulaLines = bill.slabBreakdown.map(
    (s) => `   • ${s.label}: ${s.unitsInSlab} u × ৳${s.rateBdt.toFixed(2)} = ৳${s.amountBdt.toFixed(2)}`
  );

  const steps: string[] = [
    input.inputMode === 'appliances'
      ? `1. Appliance Energy: Σ(W × Qty × h × d × Duty / 1000) = ${totalUnits} kWh (${rankedAppliances.length} appliances)`
      : input.inputMode === 'meter_reading'
      ? `1. Meter Consumption: Current (${input.currentReading}) − Previous (${input.previousReading}) = ${totalUnits} kWh`
      : `1. Monthly Energy Consumption Entered: ${totalUnits} kWh`,
    ...(input.inputMode === 'appliances' && rankedAppliances.length > 0
      ? [
          `   Top consumer: ${rankedAppliances[0].name} → ${rankedAppliances[0].formulaText} (${rankedAppliances[0].sharePercent}% of units)`,
        ]
      : []),
    `2. Energy Charge (${bill.lifelineApplied ? `Lifeline ≤ ${input.lifelineMaxUnits} u @ ৳${input.lifelineRateBdt}` : 'BERC LT-A Progressive Slabs, June 2026'}): ৳${bill.energyChargeBdt.toFixed(2)}`,
    ...slabFormulaLines,
    `3. Demand Charge (Sanctioned Load): ${input.sanctionedLoadKW} kW × ৳${input.demandChargePerKw}/kW = ৳${bill.demandChargeBdt.toFixed(2)}`,
    `4. VAT (${input.vatPercent}%): (${bill.energyChargeBdt.toFixed(2)} + ${bill.demandChargeBdt.toFixed(2)}) × ${input.vatPercent}% = ${bill.vatBaseBdt.toFixed(2)} × ${round3(input.vatPercent / 100)} = ৳${bill.vatBdt.toFixed(2)}`,
    `5. Meter Rent: ৳${input.meterRentBdt.toFixed(2)} (${input.meterOwnership === 'customer_owned' ? 'Customer-owned' : input.meterOwnership === 'company_1ph' ? 'Company 1-Phase' : 'Company 3-Phase'})`,
    `6. Total Expected Monthly Bill: ৳${bill.energyChargeBdt.toFixed(2)} + ৳${bill.demandChargeBdt.toFixed(2)} + ৳${bill.vatBdt.toFixed(2)} + ৳${input.meterRentBdt.toFixed(2)} = ৳${bill.totalBillBdt.toFixed(2)} (Avg ৳${effectiveRatePerUnitBdt.toFixed(2)}/unit)`,
  ];

  const topConsumer = rankedAppliances[0];
  const recommendationEn = topConsumer
    ? `Expected bill for ${totalUnits} kWh (${input.sanctionedLoadKW} kW sanctioned) is ৳${bill.totalBillBdt.toFixed(2)}. Your #1 bill driver is ${topConsumer.name} (${topConsumer.monthlyUnits} kWh, ~৳${topConsumer.estimatedTakaWithVat.toFixed(2)}). ${slabJumpWarning ? slabJumpWarning.messageEn : 'Keep total units below the next slab boundary to avoid sudden rate jumps.'}`
    : `Expected bill for ${totalUnits} kWh (${input.sanctionedLoadKW} kW sanctioned) is ৳${bill.totalBillBdt.toFixed(2)} under BERC LT-A June 2026 tariff. ${slabJumpWarning ? slabJumpWarning.messageEn : 'Verify meter reading and utility bill line items.'}`;

  const recommendationBn = topConsumer
    ? `${totalUnits} ইউনিট ও ${input.sanctionedLoadKW} কি.ও. অনুমোদিত লোডে সম্ভাব্য বিল ৳${bill.totalBillBdt.toFixed(2)}। সবচেয়ে বেশি বিদ্যুৎ খাচ্ছে ${topConsumer.bnName} (${topConsumer.monthlyUnits} ইউনিট, ~৳${topConsumer.estimatedTakaWithVat.toFixed(2)})। ${slabJumpWarning ? slabJumpWarning.messageBn : ''}`
    : `${totalUnits} ইউনিট ও ${input.sanctionedLoadKW} কি.ও. অনুমোদিত লোডে BERC জুন ২০২৬ ট্যারিফ অনুযায়ী সম্ভাব্য বিল ৳${bill.totalBillBdt.toFixed(2)}।`;

  return {
    totalUnits,
    lifelineApplied: bill.lifelineApplied,
    slabBreakdown: bill.slabBreakdown,
    energyChargeBdt: bill.energyChargeBdt,
    demandChargeBdt: bill.demandChargeBdt,
    vatBaseBdt: bill.vatBaseBdt,
    vatBdt: bill.vatBdt,
    meterRentBdt: input.meterRentBdt,
    expectedTotalBillBdt: bill.totalBillBdt,
    effectiveRatePerUnitBdt,
    rankedAppliances,
    slabJumpWarning,
    differenceAnalysis,
    checklist,
    formulaUsed:
      'Units = (W × Qty × h × d × Duty) / 1000  |  Total = Energy + (Sanctioned kW × 42) + 5% VAT + Meter Rent',
    steps,
    recommendationEn,
    recommendationBn,
    tariffSourceLabel: BERC_JUNE_2026_TARIFF_SOURCE,
  };
}
