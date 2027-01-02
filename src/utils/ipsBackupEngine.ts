// ============================================================================
// SECTION 3 — IPS & Inverter Backup Calculator (Bangladesh Home/Office)
// Pure TypeScript — zero DOM/React dependencies (safe for node:test).
// ============================================================================

import { nextStandardRating, round2, round3 } from './calculations';

export type IpsCalcMode = 'backup_hours' | 'desired_hours';

export interface IpsLoadItem {
  id: string;
  name: string;
  bnName: string;
  watts: number;
  qty: number;
  hasSurge: boolean;
  isAcLoad?: boolean;
}

export interface IpsLoadPreset {
  key: string;
  name: string;
  bnName: string;
  defaultWatts: number;
  defaultQty: number;
  hasSurge: boolean;
  isAcLoad?: boolean;
  noteEn: string;
  noteBn: string;
}

export interface IpsBackupInput {
  calcMode: IpsCalcMode;
  loads: IpsLoadItem[];
  batteryAh: number; // Per battery string Ah (e.g., 200 Ah)
  batteryParallelStrings: number; // Usually 1 (total Ah = batteryAh * parallelStrings)
  systemVoltageV: 12 | 24 | 48;
  dod: number; // Default 0.50 (Tubular) / 0.80 (LiFePO4)
  efficiency: number; // Default 0.85
  inverterPF: number; // Default 0.80
  sizingMargin: number; // Default 1.25
  desiredBackupHours: number; // Used for battery sizing in desired_hours mode (always shown)
  chargingCurrentA: number; // Typical IPS charger 10–20A (default 15A)
  chargeLossFactor: number; // Typical 1.20 (editable)
}

export interface IpsBackupResult {
  totalLoadW: number;
  rawRequiredVA: number;
  recommendedIpsVA: number;
  totalBatteryAh: number;
  batteriesInSeries: number;
  total12VBatteries: number;
  grossBatteryWh: number;
  usableBatteryWh: number;
  backupHours: number;
  backupHoursFormatted: string;
  requiredGrossWhForDesiredHours: number;
  requiredBatteryAhForDesiredHours: number;
  recommendedStandardBatteryAh: number;
  chargingTimeHours: number;
  hasSurgeLoads: boolean;
  hasAcLoad: boolean;
  surgeWarningEn: string | null;
  surgeWarningBn: string | null;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export interface IpsValidationOutcome {
  valid: boolean;
  errorField?: string;
  errorMessage?: string;
}

export const STANDARD_IPS_VA_RATINGS = [
  600, 800, 1000, 1200, 1500, 2000, 2500, 3000, 5000, 7500, 10000,
];

export const STANDARD_BATTERY_AH_RATINGS = [
  60, 80, 100, 120, 130, 150, 165, 180, 200, 220, 250, 300, 400, 600,
];

export const IPS_LOAD_PRESETS: IpsLoadPreset[] = [
  {
    key: 'fan',
    name: 'Ceiling Fan',
    bnName: 'সিলিং ফ্যান',
    defaultWatts: 75,
    defaultQty: 3,
    hasSurge: false,
    noteEn: 'Standard AC fan ~75W (BLDC ~30W)',
    noteBn: 'সাধারণ সিলিং ফ্যান ৭৫ ওয়াট (BLDC ৩০ ওয়াট)',
  },
  {
    key: 'light',
    name: 'LED Bulb / Tube',
    bnName: 'এলইডি বাল্ব / টিউব',
    defaultWatts: 15,
    defaultQty: 5,
    hasSurge: false,
    noteEn: 'Low-power LED lighting',
    noteBn: 'কম ওয়াটের এলইডি লাইট',
  },
  {
    key: 'tv',
    name: 'LED / Smart TV',
    bnName: 'এলইডি / স্মার্ট টিভি',
    defaultWatts: 80,
    defaultQty: 1,
    hasSurge: false,
    noteEn: 'Pure-sine IPS recommended for sensitive electronics',
    noteBn: 'টিভি/কম্পিউটারের জন্য পিওর সাইন ওয়েভ আইপিএস নিরাপদ',
  },
  {
    key: 'router',
    name: 'Wi-Fi Router & ONU',
    bnName: 'ওয়াই-ফাই রাউটার',
    defaultWatts: 12,
    defaultQty: 1,
    hasSurge: false,
    noteEn: 'Keep internet running during load-shedding',
    noteBn: 'লোডশেডিংয়ে ইন্টারনেট চালু রাখতে',
  },
  {
    key: 'laptop',
    name: 'Laptop / Desktop PC',
    bnName: 'ল্যাপটপ / কম্পিউটার',
    defaultWatts: 65,
    defaultQty: 1,
    hasSurge: false,
    noteEn: 'Use UPS mode (<10 ms transfer) for desktop PC',
    noteBn: 'ডেস্কটপ পিসির জন্য ইউপিএস মোড ব্যবহার করুন',
  },
  {
    key: 'fridge',
    name: 'Refrigerator (Fridge — Surge Load)',
    bnName: 'ফ্রিজ (হাই সার্জ লোড)',
    defaultWatts: 150,
    defaultQty: 1,
    hasSurge: true,
    noteEn: 'Compressor starting surge is 3–5× running watts; requires Pure Sine Wave IPS',
    noteBn: 'ফ্রিজ চালু হওয়ার সময় ৩–৫ গুণ সার্জ কারেন্ট টানে — পিওর সাইন ওয়েভ আইপিএস লাগবে',
  },
  {
    key: 'ac_1t',
    name: 'AC 1.0 Ton (Heavy Surge Load)',
    bnName: 'এসি ১ টন (হেভি সার্জ লোড)',
    defaultWatts: 1000,
    defaultQty: 1,
    hasSurge: true,
    isAcLoad: true,
    noteEn: 'Standard home IPS cannot run AC; needs heavy-duty Pure Sine Hybrid Inverter (≥2500VA+)',
    noteBn: 'সাধারণ বাসার আইপিএসে এসি চলবে না — হেভি-ডিউটি হাইব্রিড ইনভার্টার প্রয়োজন',
  },
];

export function createDefaultIpsInput(): IpsBackupInput {
  return {
    calcMode: 'backup_hours',
    loads: [
      { id: 'ips_fan', name: 'Ceiling Fan', bnName: 'সিলিং ফ্যান', watts: 75, qty: 3, hasSurge: false },
      { id: 'ips_light', name: 'LED Bulb / Tube', bnName: 'এলইডি বাল্ব / টিউব', watts: 15, qty: 5, hasSurge: false },
    ],
    batteryAh: 200,
    batteryParallelStrings: 1,
    systemVoltageV: 12,
    dod: 0.5,
    efficiency: 0.85,
    inverterPF: 0.8,
    sizingMargin: 1.25,
    desiredBackupHours: 3.0,
    chargingCurrentA: 15,
    chargeLossFactor: 1.2,
  };
}

export function validateIpsInput(input: IpsBackupInput): IpsValidationOutcome {
  if (!input.loads || input.loads.length === 0) {
    return {
      valid: false,
      errorField: 'Backup Load List',
      errorMessage: 'Add at least one appliance to your IPS backup load list.',
    };
  }
  for (const item of input.loads) {
    const label = item.name.trim() || 'Load item';
    if (!Number.isFinite(item.watts) || item.watts <= 0 || item.watts > 20000) {
      return {
        valid: false,
        errorField: `${label} — Watts`,
        errorMessage: `${label}: Watts must be greater than 0 and at most 20,000 W.`,
      };
    }
    if (!Number.isFinite(item.qty) || item.qty <= 0 || item.qty > 200) {
      return {
        valid: false,
        errorField: `${label} — Quantity`,
        errorMessage: `${label}: Quantity must be greater than 0 and at most 200.`,
      };
    }
  }

  if (!Number.isFinite(input.batteryAh) || input.batteryAh <= 0 || input.batteryAh > 5000) {
    return {
      valid: false,
      errorField: 'Battery Capacity (Ah)',
      errorMessage: 'Battery Capacity (Ah) must be greater than 0 and at most 5,000 Ah.',
    };
  }
  if (
    !Number.isFinite(input.batteryParallelStrings) ||
    input.batteryParallelStrings < 1 ||
    input.batteryParallelStrings > 20 ||
    !Number.isInteger(input.batteryParallelStrings)
  ) {
    return {
      valid: false,
      errorField: 'Parallel Battery Strings',
      errorMessage: 'Parallel Battery Strings must be a whole number between 1 and 20.',
    };
  }
  if (!Number.isFinite(input.dod) || input.dod <= 0.1 || input.dod > 0.95) {
    return {
      valid: false,
      errorField: 'Depth of Discharge (DoD)',
      errorMessage: 'Depth of Discharge (DoD) must be between 0.15 and 0.95.',
    };
  }
  if (!Number.isFinite(input.efficiency) || input.efficiency <= 0.4 || input.efficiency > 0.99) {
    return {
      valid: false,
      errorField: 'Inverter Efficiency (η)',
      errorMessage: 'Inverter Efficiency (η) must be between 0.45 and 0.99.',
    };
  }
  if (!Number.isFinite(input.inverterPF) || input.inverterPF <= 0.5 || input.inverterPF > 1.0) {
    return {
      valid: false,
      errorField: 'IPS Power Factor (PF)',
      errorMessage: 'IPS Power Factor (PF) must be between 0.55 and 1.00.',
    };
  }
  if (!Number.isFinite(input.sizingMargin) || input.sizingMargin < 1.0 || input.sizingMargin > 2.0) {
    return {
      valid: false,
      errorField: 'Safety / Headroom Margin',
      errorMessage: 'Safety / Headroom Margin must be between 1.00 and 2.00.',
    };
  }
  if (!Number.isFinite(input.desiredBackupHours) || input.desiredBackupHours <= 0 || input.desiredBackupHours > 72) {
    return {
      valid: false,
      errorField: 'Desired Backup Hours',
      errorMessage: 'Desired Backup Hours must be greater than 0 and at most 72 hours.',
    };
  }
  if (!Number.isFinite(input.chargingCurrentA) || input.chargingCurrentA <= 0 || input.chargingCurrentA > 200) {
    return {
      valid: false,
      errorField: 'Charger Current (A)',
      errorMessage: 'Charger Current (A) must be greater than 0 and at most 200 A.',
    };
  }
  return { valid: true };
}

function formatHoursMinutes(hours: number): string {
  const totalMins = Math.round(hours * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function calculateIpsBackup(input: IpsBackupInput): IpsBackupResult {
  const check = validateIpsInput(input);
  if (!check.valid) {
    throw new Error(check.errorMessage || 'Invalid IPS Backup input.');
  }

  const totalLoadW = round2(input.loads.reduce((sum, item) => sum + item.watts * item.qty, 0));

  // IPS VA sizing: (Total Load W / PF) × Margin → next standard rating (600/800/1000/1200/1500/2000...)
  const rawRequiredVA = round2((totalLoadW / input.inverterPF) * input.sizingMargin);
  const recommendedIpsVA = nextStandardRating(rawRequiredVA, STANDARD_IPS_VA_RATINGS);

  // Backup hours from entered battery bank
  const totalBatteryAh = round2(input.batteryAh * input.batteryParallelStrings);
  const batteriesInSeries = input.systemVoltageV / 12;
  const total12VBatteries = batteriesInSeries * input.batteryParallelStrings;

  const grossBatteryWh = round2(totalBatteryAh * input.systemVoltageV);
  const usableBatteryWh = round2(grossBatteryWh * input.dod * input.efficiency);
  const backupHours = round2(usableBatteryWh / totalLoadW);
  const backupHoursFormatted = formatHoursMinutes(backupHours);

  // Battery Ah required for Desired Backup Hours
  const requiredGrossWhForDesiredHours = round2(
    (totalLoadW * input.desiredBackupHours) / (input.dod * input.efficiency)
  );
  const requiredBatteryAhForDesiredHours = round2(
    requiredGrossWhForDesiredHours / input.systemVoltageV
  );
  const recommendedStandardBatteryAh = nextStandardRating(
    requiredBatteryAhForDesiredHours,
    STANDARD_BATTERY_AH_RATINGS
  );

  // Battery charging time estimate (replenishing DoD × totalAh with typical charge loss factor)
  const chargeLoss = input.chargeLossFactor || 1.2;
  const chargingTimeHours = round2((totalBatteryAh * input.dod * chargeLoss) / input.chargingCurrentA);

  // Surge & Pure Sine Wave checks
  const hasAcLoad = input.loads.some((l) => l.isAcLoad || /\bac\b/i.test(l.name));
  const hasSurgeLoads = hasAcLoad || input.loads.some((l) => l.hasSurge || /fridge|refrigerator|pump|motor/i.test(l.name));

  let surgeWarningEn: string | null = null;
  let surgeWarningBn: string | null = null;
  if (hasAcLoad) {
    surgeWarningEn =
      'HEAVY SURGE / AC WARNING: Air conditioners draw high locked-rotor starting current and continuous load. A standard home IPS CANNOT run an AC safely — use a dedicated Pure Sine Wave Hybrid Inverter (24V/48V, ≥2500–5000 VA) sized for compressor surge and verify with an electrician.';
    surgeWarningBn =
      'এসি ও হাই সার্জ সতর্কতা: এসি চালানোর জন্য সাধারণ বাসার আইপিএস যথেষ্ট নয়। এর জন্য হেভি-ডিউটি পিওর সাইন ওয়েভ হাইব্রিড ইনভার্টার (২৪V/৪৮V, ২৫০০–৫০০০ VA+) এবং আলাদা ব্যাটারি ব্যাংক লাগবে।';
  } else if (hasSurgeLoads) {
    surgeWarningEn =
      'PURE SINE WAVE & SURGE WARNING: Refrigerator/motor compressors draw 3–5× starting surge current for 1–3 seconds. Always choose a Pure Sine Wave IPS (never Square/Modified Wave) and allow extra VA headroom (typically ≥1000–1500 VA for a home fridge + fans).';
    surgeWarningBn =
      'পিওর সাইন ওয়েভ ও সার্জ সতর্কতা: ফ্রিজ বা পাম্পের কম্প্রেসার চালু হওয়ার সময় ৩–৫ গুণ বেশি কারেন্ট টানে। তাই অবশ্যই পিওর সাইন ওয়েভ আইপিএস নিন (স্কয়ার ওয়েভ নয়) এবং সাধারণত কমপক্ষে ১০০০–১৫০০ VA আইপিএস ব্যবহার করুন।';
  }

  const formulaUsed =
    'IPS VA = (Load W / PF) × Margin  |  Usable Wh = Ah × V × DoD × η  |  Backup h = Usable Wh / Load W  |  Req Ah = (Load W × h) / (DoD × η × V)';

  const steps: string[] = [
    `1. Total Backup Load = ${totalLoadW} W (${input.loads.map((l) => `${l.qty}×${l.name} ${round2(l.watts * l.qty)}W`).join(' + ')})`,
    `2. Required IPS VA = (${totalLoadW} W / PF ${input.inverterPF}) × ${input.sizingMargin} margin = ${round2(totalLoadW / input.inverterPF)} × ${input.sizingMargin} = ${rawRequiredVA} VA → Standard IPS: ${recommendedIpsVA} VA`,
    `3. Battery Bank Gross Energy = ${totalBatteryAh} Ah × ${input.systemVoltageV} V = ${grossBatteryWh} Wh (${total12VBatteries} × 12V ${input.batteryAh}Ah battery${total12VBatteries > 1 ? ' bank' : ''})`,
    `4. Usable Energy (DoD ${input.dod} × η ${input.efficiency} = ${round3(input.dod * input.efficiency)}) = ${grossBatteryWh} × ${input.dod} × ${input.efficiency} = ${usableBatteryWh} Wh`,
    `5. Estimated Backup Time = ${usableBatteryWh} Wh / ${totalLoadW} W = ${backupHours} hours (${backupHoursFormatted})`,
    `6. Battery Needed for ${input.desiredBackupHours} h Target = (${totalLoadW} W × ${input.desiredBackupHours} h) / (${input.dod} × ${input.efficiency} × ${input.systemVoltageV} V) = ${requiredBatteryAhForDesiredHours} Ah → Standard ${recommendedStandardBatteryAh} Ah @ ${input.systemVoltageV}V`,
    `7. Est. Recharge Time (Typical practice, ${input.chargingCurrentA}A charger, ×${chargeLoss} loss) = (${totalBatteryAh} × ${input.dod} × ${chargeLoss}) / ${input.chargingCurrentA} = ${chargingTimeHours} hours`,
  ];

  const recommendationEn = `For ${totalLoadW} W total load, select at least a ${recommendedIpsVA} VA Pure Sine Wave IPS (calculated ${rawRequiredVA} VA at PF ${input.inverterPF} with ${input.sizingMargin}× margin). A ${totalBatteryAh} Ah ${input.systemVoltageV}V battery bank gives ~${backupHours} hours (${backupHoursFormatted}) backup and recharges in ~${chargingTimeHours} hours at ${input.chargingCurrentA}A. Typical practice — verify exact battery C10/C20 datasheet and inverter surge rating.`;

  const recommendationBn = `${totalLoadW} ওয়াট লোডের জন্য কমপক্ষে ${recommendedIpsVA} VA পিওর সাইন ওয়েভ আইপিএস নিন (হিসাবে ${rawRequiredVA} VA)। ${totalBatteryAh} Ah (${input.systemVoltageV}V) ব্যাটারিতে প্রায় ${backupHours} ঘণ্টা (${backupHoursFormatted}) ব্যাকআপ পাবেন এবং ${input.chargingCurrentA}A চার্জারে ফুল চার্জ হতে ~${chargingTimeHours} ঘণ্টা লাগবে।`;

  return {
    totalLoadW,
    rawRequiredVA,
    recommendedIpsVA,
    totalBatteryAh,
    batteriesInSeries,
    total12VBatteries,
    grossBatteryWh,
    usableBatteryWh,
    backupHours,
    backupHoursFormatted,
    requiredGrossWhForDesiredHours,
    requiredBatteryAhForDesiredHours,
    recommendedStandardBatteryAh,
    chargingTimeHours,
    hasSurgeLoads,
    hasAcLoad,
    surgeWarningEn,
    surgeWarningBn,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}
