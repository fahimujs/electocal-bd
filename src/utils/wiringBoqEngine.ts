// ============================================================================
// SECTION 6 — House Wiring Cost / BOQ Estimate (Bangladesh Residential)
// Pure TypeScript — zero DOM/React dependencies (safe for node:test).
// ============================================================================

import { round2 } from './calculations';
import type { SavedCalculation } from '../types/electrical';

export type CableLengthMode = 'per_point' | 'manual_lengths';

export interface WiringRoomEntry {
  id: string;
  name: string;
  bnName: string;
  lights: number;
  fans: number;
  sockets: number; // 13A general sockets (10A circuit)
  acs: number; // 1.5–2.0 Ton AC points (20A circuit)
  geysers: number; // Water heater / 15A power sockets (15A circuit)
}

export interface WiringMetresPerPoint {
  lightM: number; // Total phase+neutral run metres per light point (default 14m)
  fanM: number; // Default 14m
  socketM: number; // Default 16m
  acM: number; // Default 22m
  geyserM: number; // Default 20m
  conduitMPerPoint: number; // PVC conduit metres per point (default 6.5m)
}

export interface WiringManualLengths {
  cable1_5mmM: number;
  cable2_5mmM: number;
  cable4_0mmM: number;
  cable6_0mmM: number;
  eccEarthM: number;
  conduitM: number;
}

export interface WiringUnitRates {
  cable1_5mmPerM: number; // BDT / metre
  cable2_5mmPerM: number;
  cable4_0mmPerM: number;
  cable6_0mmPerM: number;
  eccEarthPerM: number;
  pvcConduitPerM: number;
  lightSwitchPointSet: number; // Switch, holder/rose, gang box
  fanSwitchRegulatorSet: number; // Switch, dimmer/regulator, ceiling rose
  socket13ASet: number; // 13A switched shuttered socket + backbox
  powerSocket15ASet: number; // 15A/20A power socket / DP switch for geyser
  acIsolator20ASet: number; // 20A/32A AC DP isolator + MK box
  mcbSpEach: number; // SP MCB (6A/10A/16A/20A/25A)
  rccb30mAEach: number; // 40A 30mA 2P RCCB
  dbEnclosureEach: number; // Metal/PVC Distribution Board enclosure + busbar
  labourPerPoint: number; // Electrician labour per point (light/fan/socket)
  labourPerHeavyPoint: number; // Electrician labour per AC/geyser dedicated circuit + DB
}

export interface WiringBoqInput {
  projectName: string;
  numberOfFlats: number;
  rooms: WiringRoomEntry[];
  cableLengthMode: CableLengthMode;
  metresPerPoint: WiringMetresPerPoint;
  manualLengths: WiringManualLengths;
  rates: WiringUnitRates;
  rateSourceDateLabel: string;
}

export interface WiringBoqLineItem {
  id: string;
  category: 'material' | 'labour';
  rateKey: keyof WiringUnitRates;
  itemEn: string;
  itemBn: string;
  spec: string;
  unit: string;
  qty: number;
  rateBdt: number;
  amountBdt: number;
}

export interface WiringCircuitProtectionRow {
  circuitTypeEn: string;
  circuitTypeBn: string;
  designBandA: number; // 5A, 10A, 15A, 20A
  minCableMm2: number; // 1.5, 2.5, 4, 6
  cableRefAmpacityA: number; // Iz reference (Cu PVC enclosed/conduit)
  selectedMcbA: number; // Always <= cableRefAmpacityA
  eccMm2: number; // IEC 60364-5-54 Table 54.2 (PE = S for S <= 16mm2)
  rccbNote: string;
  coordinationPass: boolean; // selectedMcbA <= cableRefAmpacityA
  circuitCount: number;
}

export interface WiringBoqResult {
  totalFlats: number;
  totalsPerFlat: {
    lights: number;
    fans: number;
    sockets: number;
    acs: number;
    geysers: number;
    standardPoints: number;
    heavyPoints: number;
    allPoints: number;
  };
  totalsAllFlats: {
    lights: number;
    fans: number;
    sockets: number;
    acs: number;
    geysers: number;
    standardPoints: number;
    heavyPoints: number;
    allPoints: number;
  };
  cableLengthsM: {
    cable1_5mmM: number;
    cable2_5mmM: number;
    cable4_0mmM: number;
    cable6_0mmM: number;
    eccEarthM: number;
    conduitM: number;
  };
  circuitSchedule: WiringCircuitProtectionRow[];
  allBreakersSafe: boolean;
  boqItems: WiringBoqLineItem[];
  materialSubtotalBdt: number;
  labourSubtotalBdt: number;
  grandTotalBdt: number;
  estimateLowBdt: number; // -10%
  estimateHighBdt: number; // +10%
  costPerPointBdt: number;
  rateNoticeLabel: string;
  banglaSafetyNote: string;
  englishSafetyNote: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export interface WiringValidationOutcome {
  valid: boolean;
  errorField?: string;
  errorMessage?: string;
}

export const SAMPLE_RATE_LABEL =
  'Sample rate — edit with local market price (Bangladesh 2026 indicative estimate)';

export const DEFAULT_WIRING_METRES_PER_POINT: WiringMetresPerPoint = {
  lightM: 14,
  fanM: 14,
  socketM: 16,
  acM: 22,
  geyserM: 20,
  conduitMPerPoint: 6.5,
};

export const DEFAULT_WIRING_RATES: WiringUnitRates = {
  cable1_5mmPerM: 32,
  cable2_5mmPerM: 52,
  cable4_0mmPerM: 82,
  cable6_0mmPerM: 122,
  eccEarthPerM: 30,
  pvcConduitPerM: 35,
  lightSwitchPointSet: 240,
  fanSwitchRegulatorSet: 480,
  socket13ASet: 380,
  powerSocket15ASet: 650,
  acIsolator20ASet: 950,
  mcbSpEach: 420,
  rccb30mAEach: 2800,
  dbEnclosureEach: 2400,
  labourPerPoint: 320,
  labourPerHeavyPoint: 900,
};

export function createDefaultWiringBoqInput(): WiringBoqInput {
  return {
    projectName: '3-Bedroom Apartment Wiring BOQ',
    numberOfFlats: 1,
    rooms: [
      { id: 'r_bed1', name: 'Master Bedroom', bnName: 'মাস্টার বেডরুম', lights: 3, fans: 1, sockets: 3, acs: 1, geysers: 0 },
      { id: 'r_bed2', name: 'Bedroom 2', bnName: 'বেডরুম ২', lights: 2, fans: 1, sockets: 2, acs: 1, geysers: 0 },
      { id: 'r_living', name: 'Living & Dining', bnName: 'ড্রয়িং ও ডাইনিং', lights: 5, fans: 2, sockets: 4, acs: 1, geysers: 0 },
      { id: 'r_kitchen', name: 'Kitchen & Bath', bnName: 'রান্নাঘর ও বাথরুম', lights: 4, fans: 1, sockets: 3, acs: 0, geysers: 2 },
    ],
    cableLengthMode: 'per_point',
    metresPerPoint: { ...DEFAULT_WIRING_METRES_PER_POINT },
    manualLengths: {
      cable1_5mmM: 280,
      cable2_5mmM: 200,
      cable4_0mmM: 40,
      cable6_0mmM: 70,
      eccEarthM: 180,
      conduitM: 220,
    },
    rates: { ...DEFAULT_WIRING_RATES },
    rateSourceDateLabel: SAMPLE_RATE_LABEL,
  };
}

/**
 * Extracts room-wise Light, Fan, Socket, AC, and Geyser points from a saved Load Calculation project.
 */
export function extractWiringRoomsFromSavedLoad(
  saved: SavedCalculation
): { projectName: string; rooms: WiringRoomEntry[] } | null {
  const payload = saved.projectPayload;
  if (!payload || !Array.isArray(payload.rooms) || payload.rooms.length === 0) {
    return null;
  }

  const mappedRooms: WiringRoomEntry[] = payload.rooms.map((room, idx) => {
    let lights = 0;
    let fans = 0;
    let sockets = 0;
    let acs = 0;
    let geysers = 0;

    for (const item of room.items ?? []) {
      const q = Math.max(0, Math.round(item.qty || 0));
      if (q <= 0) continue;
      const cat = String(item.category || '').toLowerCase();
      const nm = String(item.name || '').toLowerCase();

      if (cat.includes('lighting') || /led|bulb|tube|panel|light/.test(nm)) {
        lights += q;
      } else if (cat.includes('fan') || /fan/.test(nm)) {
        fans += q;
      } else if (cat.includes('hvac') || /\bac\b|air cond/.test(nm)) {
        acs += q;
      } else if (/geyser|water heater|heater/.test(nm)) {
        geysers += q;
      } else if (cat.includes('socket') || /socket|fridge|tv|computer|iron|rice|microwave|kettle|washing/.test(nm)) {
        sockets += q;
      } else {
        sockets += q;
      }
    }

    return {
      id: `imp_r_${idx}_${room.id}`,
      name: room.floor ? `${room.floor} — ${room.name}` : room.name,
      bnName: 'লোড হিসাব থেকে আমদানিকৃত',
      lights,
      fans,
      sockets,
      acs,
      geysers,
    };
  });

  const nonEmpty = mappedRooms.filter(
    (r) => r.lights + r.fans + r.sockets + r.acs + r.geysers > 0
  );
  if (nonEmpty.length === 0) return null;

  return {
    projectName: `${payload.projectName || saved.name} — Wiring BOQ`,
    rooms: nonEmpty,
  };
}

export function validateWiringBoqInput(input: WiringBoqInput): WiringValidationOutcome {
  if (
    !Number.isFinite(input.numberOfFlats) ||
    input.numberOfFlats < 1 ||
    input.numberOfFlats > 200 ||
    !Number.isInteger(input.numberOfFlats)
  ) {
    return {
      valid: false,
      errorField: 'Number of Flats / Units',
      errorMessage: 'Number of Flats / Units must be a whole number between 1 and 200.',
    };
  }

  if (!input.rooms || input.rooms.length === 0) {
    return {
      valid: false,
      errorField: 'Rooms List',
      errorMessage: 'Add at least one room with wiring points to generate the BOQ.',
    };
  }

  let totalPoints = 0;
  for (const r of input.rooms) {
    const label = r.name.trim() || 'Room';
    const fields: [string, number][] = [
      ['Lights', r.lights],
      ['Fans', r.fans],
      ['Sockets', r.sockets],
      ['AC Points', r.acs],
      ['Geyser / 15A Points', r.geysers],
    ];
    for (const [fName, val] of fields) {
      if (!Number.isFinite(val) || val < 0 || val > 500 || !Number.isInteger(val)) {
        return {
          valid: false,
          errorField: `${label} — ${fName}`,
          errorMessage: `${label}: ${fName} must be a whole number between 0 and 500.`,
        };
      }
    }
    totalPoints += r.lights + r.fans + r.sockets + r.acs + r.geysers;
  }

  if (totalPoints <= 0) {
    return {
      valid: false,
      errorField: 'Room Points',
      errorMessage: 'Total wiring points across all rooms must be greater than 0.',
    };
  }

  if (input.cableLengthMode === 'per_point') {
    const mFields: [string, number][] = [
      ['Light Metres/Point', input.metresPerPoint.lightM],
      ['Fan Metres/Point', input.metresPerPoint.fanM],
      ['Socket Metres/Point', input.metresPerPoint.socketM],
      ['AC Metres/Point', input.metresPerPoint.acM],
      ['Geyser Metres/Point', input.metresPerPoint.geyserM],
      ['Conduit Metres/Point', input.metresPerPoint.conduitMPerPoint],
    ];
    for (const [fName, val] of mFields) {
      if (!Number.isFinite(val) || val <= 0 || val > 500) {
        return {
          valid: false,
          errorField: fName,
          errorMessage: `${fName} must be greater than 0 and at most 500 m.`,
        };
      }
    }
  } else {
    const manFields: [string, number][] = [
      ['1.5 mm² Cable Length', input.manualLengths.cable1_5mmM],
      ['2.5 mm² Cable Length', input.manualLengths.cable2_5mmM],
      ['4.0 mm² Cable Length', input.manualLengths.cable4_0mmM],
      ['6.0 mm² Cable Length', input.manualLengths.cable6_0mmM],
      ['Earth (ECC) Length', input.manualLengths.eccEarthM],
      ['PVC Conduit Length', input.manualLengths.conduitM],
    ];
    for (const [fName, val] of manFields) {
      if (!Number.isFinite(val) || val < 0 || val > 100000) {
        return {
          valid: false,
          errorField: fName,
          errorMessage: `${fName} must be between 0 and 100,000 m.`,
        };
      }
    }
  }

  const rateLabels: [keyof WiringUnitRates, string][] = [
    ['cable1_5mmPerM', '1.5 mm² Cable Rate'],
    ['cable2_5mmPerM', '2.5 mm² Cable Rate'],
    ['cable4_0mmPerM', '4.0 mm² Cable Rate'],
    ['cable6_0mmPerM', '6.0 mm² Cable Rate'],
    ['eccEarthPerM', 'Earth Wire (ECC) Rate'],
    ['pvcConduitPerM', 'PVC Conduit Rate'],
    ['lightSwitchPointSet', 'Light Switch & Holder Rate'],
    ['fanSwitchRegulatorSet', 'Fan Switch & Regulator Rate'],
    ['socket13ASet', '13A Socket Rate'],
    ['powerSocket15ASet', '15A Power/Geyser Socket Rate'],
    ['acIsolator20ASet', '20A AC Isolator Rate'],
    ['mcbSpEach', 'SP MCB Breaker Rate'],
    ['rccb30mAEach', '30mA RCCB Rate'],
    ['dbEnclosureEach', 'DB Enclosure Rate'],
    ['labourPerPoint', 'Labour Rate (Standard Point)'],
    ['labourPerHeavyPoint', 'Labour Rate (AC/Geyser Point)'],
  ];

  for (const [key, label] of rateLabels) {
    const val = input.rates[key];
    if (!Number.isFinite(val) || val < 0 || val > 500000) {
      return {
        valid: false,
        errorField: label,
        errorMessage: `${label} must be a valid non-negative number (0 to 500,000 BDT).`,
      };
    }
  }

  return { valid: true };
}

export function calculateWiringBoq(input: WiringBoqInput): WiringBoqResult {
  const check = validateWiringBoqInput(input);
  if (!check.valid) {
    throw new Error(check.errorMessage || 'Invalid Wiring BOQ input.');
  }

  const flats = input.numberOfFlats;
  const perFlatLights = input.rooms.reduce((s, r) => s + r.lights, 0);
  const perFlatFans = input.rooms.reduce((s, r) => s + r.fans, 0);
  const perFlatSockets = input.rooms.reduce((s, r) => s + r.sockets, 0);
  const perFlatAcs = input.rooms.reduce((s, r) => s + r.acs, 0);
  const perFlatGeysers = input.rooms.reduce((s, r) => s + r.geysers, 0);
  const perFlatStd = perFlatLights + perFlatFans + perFlatSockets;
  const perFlatHeavy = perFlatAcs + perFlatGeysers;
  const perFlatAll = perFlatStd + perFlatHeavy;

  const totalLights = perFlatLights * flats;
  const totalFans = perFlatFans * flats;
  const totalSockets = perFlatSockets * flats;
  const totalAcs = perFlatAcs * flats;
  const totalGeysers = perFlatGeysers * flats;
  const totalStd = perFlatStd * flats;
  const totalHeavy = perFlatHeavy * flats;
  const totalAll = perFlatAll * flats;

  // Circuit count per flat (minimum BNBC branch circuit rules: max ~8-10 light/fan pts per 5A circuit, max ~4-6 sockets per 10A circuit, 1 dedicated per geyser/AC)
  const lightFanCircuitsPerFlat = Math.ceil((perFlatLights + perFlatFans) / 8);
  const socketCircuitsPerFlat = perFlatSockets > 0 ? Math.ceil(perFlatSockets / 4) : 0;
  const geyserCircuitsPerFlat = perFlatGeysers;
  const acCircuitsPerFlat = perFlatAcs;

  // BNBC minimum cable & breaker coordination (breaker NEVER exceeds cable Iz!)
  // Reference PVC Cu enclosed conduit ampacities from BNBC_CABLE_TABLE:
  // 1.5mm² -> 15A, 2.5mm² -> 21A, 4.0mm² -> 28A, 6.0mm² -> 36A
  const circuitSchedule: WiringCircuitProtectionRow[] = [
    {
      circuitTypeEn: 'Lighting & Ceiling Fan Branch (5A Circuit)',
      circuitTypeBn: 'লাইট ও ফ্যান সার্কিট (৫A)',
      designBandA: 5,
      minCableMm2: 1.5,
      cableRefAmpacityA: 15,
      selectedMcbA: 6, // 6A <= 15A Iz (never above cable capacity)
      eccMm2: 1.5,
      rccbNote: '30 mA RCCB upstream',
      coordinationPass: 6 <= 15,
      circuitCount: lightFanCircuitsPerFlat * flats,
    },
    {
      circuitTypeEn: 'General 13A Socket Circuit (10A Circuit)',
      circuitTypeBn: 'জেনারেল সকেট সার্কিট (১০A)',
      designBandA: 10,
      minCableMm2: 2.5,
      cableRefAmpacityA: 21,
      selectedMcbA: 16, // 16A <= 21A Iz
      eccMm2: 2.5,
      rccbNote: '30 mA RCCB mandatory',
      coordinationPass: 16 <= 21,
      circuitCount: socketCircuitsPerFlat * flats,
    },
    {
      circuitTypeEn: 'Geyser / 15A Power Socket (15A Circuit)',
      circuitTypeBn: 'গিজার / ১৫A পাওয়ার সকেট (১৫A)',
      designBandA: 15,
      minCableMm2: 4.0,
      cableRefAmpacityA: 28,
      selectedMcbA: 20, // 20A <= 28A Iz
      eccMm2: 4.0,
      rccbNote: '30 mA RCCB mandatory (wet zone)',
      coordinationPass: 20 <= 28,
      circuitCount: geyserCircuitsPerFlat * flats,
    },
    {
      circuitTypeEn: 'Air Conditioner Dedicated Line (20A Circuit)',
      circuitTypeBn: 'এসি ডেডিকেটেড লাইন (২০A)',
      designBandA: 20,
      minCableMm2: 6.0,
      cableRefAmpacityA: 36,
      selectedMcbA: 25, // 25A <= 36A Iz
      eccMm2: 6.0,
      rccbNote: '30 mA RCCB + 20A/32A DP Isolator',
      coordinationPass: 25 <= 36,
      circuitCount: acCircuitsPerFlat * flats,
    },
  ];

  const allBreakersSafe = circuitSchedule.every(
    (c) => c.selectedMcbA <= c.cableRefAmpacityA && c.coordinationPass
  );

  // Cable lengths (Phase + Neutral already included in metres-per-point)
  const cableLengthsM =
    input.cableLengthMode === 'per_point'
      ? {
          cable1_5mmM: round2(
            totalLights * input.metresPerPoint.lightM + totalFans * input.metresPerPoint.fanM
          ),
          cable2_5mmM: round2(totalSockets * input.metresPerPoint.socketM),
          cable4_0mmM: round2(totalGeysers * input.metresPerPoint.geyserM),
          cable6_0mmM: round2(totalAcs * input.metresPerPoint.acM),
          eccEarthM: round2(
            (totalLights * input.metresPerPoint.lightM +
              totalFans * input.metresPerPoint.fanM +
              totalSockets * input.metresPerPoint.socketM +
              totalGeysers * input.metresPerPoint.geyserM +
              totalAcs * input.metresPerPoint.acM) *
              0.5
          ),
          conduitM: round2(totalAll * input.metresPerPoint.conduitMPerPoint),
        }
      : {
          cable1_5mmM: round2(input.manualLengths.cable1_5mmM),
          cable2_5mmM: round2(input.manualLengths.cable2_5mmM),
          cable4_0mmM: round2(input.manualLengths.cable4_0mmM),
          cable6_0mmM: round2(input.manualLengths.cable6_0mmM),
          eccEarthM: round2(input.manualLengths.eccEarthM),
          conduitM: round2(input.manualLengths.conduitM),
        };

  const totalBranchMcbs =
    circuitSchedule.reduce((s, c) => s + c.circuitCount, 0) +
    Math.ceil(circuitSchedule.reduce((s, c) => s + c.circuitCount, 0) / 5); // +20% spare ways (1 per 5 circuits)
  const totalRccbs = flats;
  const totalDbs = flats;

  const r = input.rates;

  const rawItems: Omit<WiringBoqLineItem, 'amountBdt'>[] = [
    {
      id: 'boq_c15',
      category: 'material',
      rateKey: 'cable1_5mmPerM',
      itemEn: '1.5 mm² FR PVC Copper Wire (5A Light/Fan)',
      itemBn: '১.৫ মিমি² কপার তার (লাইট ও ফ্যান)',
      spec: 'BYM/BYA Cu 1.5 mm² (Min for 5A · Iz 15A)',
      unit: 'm',
      qty: cableLengthsM.cable1_5mmM,
      rateBdt: r.cable1_5mmPerM,
    },
    {
      id: 'boq_c25',
      category: 'material',
      rateKey: 'cable2_5mmPerM',
      itemEn: '2.5 mm² FR PVC Copper Wire (10A Socket)',
      itemBn: '২.৫ মিমি² কপার তার (১৩A সকেট)',
      spec: 'BYM/BYA Cu 2.5 mm² (Min for 10A · Iz 21A)',
      unit: 'm',
      qty: cableLengthsM.cable2_5mmM,
      rateBdt: r.cable2_5mmPerM,
    },
    {
      id: 'boq_c40',
      category: 'material',
      rateKey: 'cable4_0mmPerM',
      itemEn: '4.0 mm² FR PVC Copper Wire (15A Geyser/Power)',
      itemBn: '৪.০ মিমি² কপার তার (গিজার / ১৫A পাওয়ার)',
      spec: 'BYM/BYA Cu 4.0 mm² (Min for 15A · Iz 28A)',
      unit: 'm',
      qty: cableLengthsM.cable4_0mmM,
      rateBdt: r.cable4_0mmPerM,
    },
    {
      id: 'boq_c60',
      category: 'material',
      rateKey: 'cable6_0mmPerM',
      itemEn: '6.0 mm² FR PVC Copper Wire (20A AC Line)',
      itemBn: '৬.০ মিমি² কপার তার (এসি লাইন)',
      spec: 'BYM/BYA Cu 6.0 mm² (Min for 20A · Iz 36A)',
      unit: 'm',
      qty: cableLengthsM.cable6_0mmM,
      rateBdt: r.cable6_0mmPerM,
    },
    {
      id: 'boq_ecc',
      category: 'material',
      rateKey: 'eccEarthPerM',
      itemEn: 'Earth Continuity Conductor (Green/Yellow Cu ECC)',
      itemBn: 'আর্থিং তার (সবুজ/হলুদ কপার ECC)',
      spec: 'IEC 60364-5-54 Table 54.2 (PE = Phase ≤16 mm²)',
      unit: 'm',
      qty: cableLengthsM.eccEarthM,
      rateBdt: r.eccEarthPerM,
    },
    {
      id: 'boq_cond',
      category: 'material',
      rateKey: 'pvcConduitPerM',
      itemEn: 'uPVC Conduit Pipe, Bends & Saddles (20/25 mm)',
      itemBn: 'পিভিসি পাইপ, ব্যান্ড ও ক্ল্যাম্প',
      spec: 'Heavy-duty concealed/surface FR uPVC conduit',
      unit: 'm',
      qty: cableLengthsM.conduitM,
      rateBdt: r.pvcConduitPerM,
    },
    {
      id: 'boq_light',
      category: 'material',
      rateKey: 'lightSwitchPointSet',
      itemEn: 'Light Switch, Gang Box & Ceiling Rose / Holder',
      itemBn: 'লাইট সুইচ, গ্যাং বক্স ও হোল্ডার',
      spec: '6A/10A modular switch + MK box + batten/rose',
      unit: 'pt',
      qty: totalLights,
      rateBdt: r.lightSwitchPointSet,
    },
    {
      id: 'boq_fan',
      category: 'material',
      rateKey: 'fanSwitchRegulatorSet',
      itemEn: 'Fan Switch, Step Regulator & Fan Box Accessory',
      itemBn: 'ফ্যান সুইচ ও রেগুলেটর সেট',
      spec: 'Modular switch + hum-free step regulator',
      unit: 'pt',
      qty: totalFans,
      rateBdt: r.fanSwitchRegulatorSet,
    },
    {
      id: 'boq_sock',
      category: 'material',
      rateKey: 'socket13ASet',
      itemEn: '13A 3-Pin Switched Shuttered Socket + Backbox',
      itemBn: '১৩A ৩-পিন শাটার্ড সকেট ও বক্স',
      spec: 'Switched shuttered 13A socket (10A branch)',
      unit: 'pt',
      qty: totalSockets,
      rateBdt: r.socket13ASet,
    },
    {
      id: 'boq_geyser',
      category: 'material',
      rateKey: 'powerSocket15ASet',
      itemEn: '15A/20A Power Socket / DP Switch (Geyser)',
      itemBn: '১৫A/২০A গিজার পাওয়ার সুইচ ও সকেট',
      spec: '15A/20A heavy-duty DP switch with neon indicator',
      unit: 'pt',
      qty: totalGeysers,
      rateBdt: r.powerSocket15ASet,
    },
    {
      id: 'boq_ac',
      category: 'material',
      rateKey: 'acIsolator20ASet',
      itemEn: '20A/32A AC DP Isolator Switch + Power Outlet',
      itemBn: 'এসি ডাবল-পোল আইসোলেটর সুইচ',
      spec: 'Dedicated 20A/32A DP switch + metal/PVC backbox',
      unit: 'pt',
      qty: totalAcs,
      rateBdt: r.acIsolator20ASet,
    },
    {
      id: 'boq_mcb',
      category: 'material',
      rateKey: 'mcbSpEach',
      itemEn: 'SP MCB Circuit Breakers (6A/16A/20A/25A + 20% Spare)',
      itemBn: 'এমসিবি সার্কিট ব্রেকার (২০% স্পেয়ারসহ)',
      spec: 'IEC 60898 C-curve SP MCB (In ≤ Cable Iz)',
      unit: 'nos',
      qty: totalBranchMcbs,
      rateBdt: r.mcbSpEach,
    },
    {
      id: 'boq_rccb',
      category: 'material',
      rateKey: 'rccb30mAEach',
      itemEn: '40A 30 mA 2-Pole RCCB (Shock Protection)',
      itemBn: '৪০A ৩০mA আরসিসিবি (শক প্রোটেকশন)',
      spec: '30 mA earth-leakage protection per flat DB',
      unit: 'nos',
      qty: totalRccbs,
      rateBdt: r.rccb30mAEach,
    },
    {
      id: 'boq_db',
      category: 'material',
      rateKey: 'dbEnclosureEach',
      itemEn: 'Distribution Board (SDB) Enclosure + Neutral/Earth Bars',
      itemBn: 'ডিবি বক্স (বাসবার ও ডিন-রেইলসহ)',
      spec: 'Flush/surface powder-coated SDB (IP40+)',
      unit: 'nos',
      qty: totalDbs,
      rateBdt: r.dbEnclosureEach,
    },
    {
      id: 'boq_lab_std',
      category: 'labour',
      rateKey: 'labourPerPoint',
      itemEn: 'Electrician Wiring Labour — Standard Points (Light/Fan/Socket)',
      itemBn: 'ইলেকট্রিশিয়ান মজুরি (লাইট/ফ্যান/সকেট পয়েন্ট)',
      spec: 'Conduit laying, wire pulling, switch/socket fixing & testing',
      unit: 'pt',
      qty: totalStd,
      rateBdt: r.labourPerPoint,
    },
    {
      id: 'boq_lab_hvy',
      category: 'labour',
      rateKey: 'labourPerHeavyPoint',
      itemEn: 'Electrician Wiring Labour — Heavy Circuits (AC/Geyser + DB)',
      itemBn: 'ইলেকট্রিশিয়ান মজুরি (এসি/গিজার ও ডিবি ফিটিং)',
      spec: 'Dedicated 4/6 mm² line, DP isolator, MCB/RCCB & DB dressing',
      unit: 'pt',
      qty: totalHeavy,
      rateBdt: r.labourPerHeavyPoint,
    },
  ];

  // Keep only items with qty > 0 so BOQ stays clean and exact
  const boqItems: WiringBoqLineItem[] = rawItems
    .filter((item) => item.qty > 0)
    .map((item) => ({
      ...item,
      amountBdt: round2(item.qty * item.rateBdt),
    }));

  const materialSubtotalBdt = round2(
    boqItems
      .filter((i) => i.category === 'material')
      .reduce((sum, i) => sum + i.amountBdt, 0)
  );
  const labourSubtotalBdt = round2(
    boqItems
      .filter((i) => i.category === 'labour')
      .reduce((sum, i) => sum + i.amountBdt, 0)
  );
  const grandTotalBdt = round2(materialSubtotalBdt + labourSubtotalBdt);
  const estimateLowBdt = round2(grandTotalBdt * 0.9);
  const estimateHighBdt = round2(grandTotalBdt * 1.1);
  const costPerPointBdt = totalAll > 0 ? round2(grandTotalBdt / totalAll) : 0;

  const banglaSafetyNote =
    'নিরাপত্তা সতর্কতা (অবশ্যই মেনে চলুন): ১) সর্বদা আসল অগ্নি-নিরোধক (FR) খাঁটি তামার তার (যেমন BRB/BBS/Paradise — BSTI অনুমোদিত) ব্যবহার করুন। ২) ব্রেকারের (MCB) অ্যাম্পিয়ার কখনোই তারের ধারণক্ষমতার (Iz) চেয়ে বেশি লাগাবেন না — এতে তার গলে আগুন লাগতে পারে। ৩) বাথরুম, গিজার ও সকেট লাইনে অবশ্যই ৩০ mA RCCB ও সঠিক আর্থিং (ECC) যুক্ত করুন। ৪) চূড়ান্ত কাজ ওয়ারিং লাইসেন্সধারী ইলেকট্রিশিয়ান বা ইঞ্জিনিয়ার দিয়ে যাচাই করুন।';

  const englishSafetyNote =
    'Safety Notice: Always use BSTI-certified FR Copper cables, never size an MCB above the cable ampacity (Ib ≤ In ≤ Iz), install 30 mA RCCB shock protection on socket & geyser circuits, and verify final wiring & insulation resistance (Megger) with a licensed electrical engineer.';

  const formulaUsed =
    'Line Amount = Qty × Unit Rate  |  Grand Total = Σ(Material) + Σ(Labour)  |  Range = Total × (1 ± 0.10)  |  Safety: Ib ≤ In ≤ Iz';

  const steps: string[] = [
    `1. Total Points (${flats} flat${flats > 1 ? 's' : ''}): ${totalLights} Lights + ${totalFans} Fans + ${totalSockets} Sockets + ${totalGeysers} Geysers + ${totalAcs} ACs = ${totalAll} total points (${totalStd} standard + ${totalHeavy} heavy)`,
    `2. Cable Lengths (${input.cableLengthMode === 'per_point' ? 'Auto from editable m/point' : 'Manual cable lengths'}): 1.5 mm² = ${cableLengthsM.cable1_5mmM} m · 2.5 mm² = ${cableLengthsM.cable2_5mmM} m · 4.0 mm² = ${cableLengthsM.cable4_0mmM} m · 6.0 mm² = ${cableLengthsM.cable6_0mmM} m · ECC = ${cableLengthsM.eccEarthM} m · Conduit = ${cableLengthsM.conduitM} m`,
    `3. Branch Coordination Check (Breaker In ≤ Cable Iz): 5A→1.5 mm² (6A MCB ≤ 15A) · 10A→2.5 mm² (16A MCB ≤ 21A) · 15A→4.0 mm² (20A MCB ≤ 28A) · 20A→6.0 mm² (25A MCB ≤ 36A) → ${allBreakersSafe ? 'ALL PASS' : 'CHECK'}`,
    `4. Material Subtotal = Σ(Material Qty × Rate) = ৳${materialSubtotalBdt.toFixed(2)}`,
    `5. Labour Subtotal = (${totalStd} × ৳${r.labourPerPoint}) + (${totalHeavy} × ৳${r.labourPerHeavyPoint}) = ৳${labourSubtotalBdt.toFixed(2)}`,
    `6. Grand Total BOQ = ৳${materialSubtotalBdt.toFixed(2)} + ৳${labourSubtotalBdt.toFixed(2)} = ৳${grandTotalBdt.toFixed(2)} (~৳${costPerPointBdt.toFixed(2)}/point)`,
    `7. ±10% Budget Estimate Range = ৳${estimateLowBdt.toFixed(2)} (0.90×) to ৳${estimateHighBdt.toFixed(2)} (1.10×)`,
  ];

  const recommendationEn = `Estimated wiring BOQ for ${totalAll} points (${flats} flat${flats > 1 ? 's' : ''}) is ৳${grandTotalBdt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Material ৳${materialSubtotalBdt.toFixed(2)} + Labour ৳${labourSubtotalBdt.toFixed(2)}), with a ±10% market range of ৳${estimateLowBdt.toFixed(2)} – ৳${estimateHighBdt.toFixed(2)}. All unit rates are sample rates — edit them with local market quotes before purchasing.`;

  const recommendationBn = `${flats}টি ফ্ল্যাটের মোট ${totalAll}টি পয়েন্টের আনুমানিক ওয়্যারিং খরচ ৳${grandTotalBdt.toFixed(2)} (মালামাল ৳${materialSubtotalBdt.toFixed(2)} + মজুরি ৳${labourSubtotalBdt.toFixed(2)})। ±১০% বাজেট পরিসর: ৳${estimateLowBdt.toFixed(2)} থেকে ৳${estimateHighBdt.toFixed(2)}। স্থানীয় বাজারের দাম বসিয়ে চূড়ান্ত হিসাব করুন।`;

  return {
    totalFlats: flats,
    totalsPerFlat: {
      lights: perFlatLights,
      fans: perFlatFans,
      sockets: perFlatSockets,
      acs: perFlatAcs,
      geysers: perFlatGeysers,
      standardPoints: perFlatStd,
      heavyPoints: perFlatHeavy,
      allPoints: perFlatAll,
    },
    totalsAllFlats: {
      lights: totalLights,
      fans: totalFans,
      sockets: totalSockets,
      acs: totalAcs,
      geysers: totalGeysers,
      standardPoints: totalStd,
      heavyPoints: totalHeavy,
      allPoints: totalAll,
    },
    cableLengthsM,
    circuitSchedule,
    allBreakersSafe,
    boqItems,
    materialSubtotalBdt,
    labourSubtotalBdt,
    grandTotalBdt,
    estimateLowBdt,
    estimateHighBdt,
    costPerPointBdt,
    rateNoticeLabel: input.rateSourceDateLabel || SAMPLE_RATE_LABEL,
    banglaSafetyNote,
    englishSafetyNote,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

/**
 * Builds the exact BOQ & Circuit Schedule export tables so PDF and Excel
 * match the on-screen BOQ table 100% identically.
 */
export function buildBoqExportSections(result: WiringBoqResult): {
  title: string;
  headers: string[];
  rows: (string | number)[][];
}[] {
  return [
    {
      title: 'House Wiring BOQ Table',
      headers: ['Category', 'Item', 'Specification', 'Unit', 'Qty', 'Rate (BDT)', 'Amount (BDT)'],
      rows: [
        ...result.boqItems.map((row) => [
          row.category === 'material' ? 'Material' : 'Labour',
          row.itemEn,
          row.spec,
          row.unit,
          row.qty,
          row.rateBdt.toFixed(2),
          row.amountBdt.toFixed(2),
        ]),
        ['Subtotal', 'Material Subtotal', '', '', '', '', result.materialSubtotalBdt.toFixed(2)],
        ['Subtotal', 'Labour Subtotal', '', '', '', '', result.labourSubtotalBdt.toFixed(2)],
        ['TOTAL', 'Grand Total (Exact Sum)', '', '', '', '', result.grandTotalBdt.toFixed(2)],
        [
          'Range',
          '+/-10% Estimate Range',
          `${result.estimateLowBdt.toFixed(2)} to ${result.estimateHighBdt.toFixed(2)} BDT`,
          '',
          '',
          '',
          result.grandTotalBdt.toFixed(2),
        ],
      ],
    },
    {
      title: 'BNBC Min Cable & Breaker',
      headers: ['Circuit Type', 'Design (A)', 'Min Cable (mm2)', 'Cable Iz (A)', 'MCB (A)', 'ECC (mm2)', 'Check'],
      rows: result.circuitSchedule.map((c) => [
        c.circuitTypeEn,
        `${c.designBandA}A`,
        `${c.minCableMm2}`,
        `${c.cableRefAmpacityA}A`,
        `${c.selectedMcbA}A`,
        `${c.eccMm2}`,
        c.coordinationPass ? 'PASS (In <= Iz)' : 'FAIL',
      ]),
    },
  ];
}
