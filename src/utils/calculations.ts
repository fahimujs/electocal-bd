import {
  BNBC_CABLE_TABLE,
  BNBC_CATEGORY_FACTORS,
  STANDARD_BREAKER_RATINGS,
  STANDARD_GENERATOR_KVA,
  STANDARD_PFI_KVAR,
  STANDARD_TRANSFORMER_KVA,
} from '../data/bnbcData';
import {
  BuildingType,
  CableSpec,
  CategoryBreakdownRow,
  ConductorType,
  LoadCalculationResult,
  LoadCategory,
  PhaseType,
  RoomEntry,
  TariffSlab,
} from '../types/electrical';

export const SQRT3 = Math.sqrt(3);

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function round3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export function nextStandardRating(required: number, table: number[]): number {
  for (const r of table) {
    if (r >= required) return r;
  }
  return table[table.length - 1];
}

// IEC 60364-5-54 Table 54.2 ECC rule: S <= 16 -> S; 16 < S <= 35 -> 16; S > 35 -> S/2 (min 1.5 mm²)
export function computeEccSizeMm2(phaseSizeMm2: number): number {
  const standardSizes = BNBC_CABLE_TABLE.map((c) => c.sizeMm2);
  if (phaseSizeMm2 <= 16) return nextStandardRating(Math.max(1.5, phaseSizeMm2), standardSizes);
  if (phaseSizeMm2 <= 35) return 16;
  return nextStandardRating(phaseSizeMm2 / 2, standardSizes);
}

export function selectCableByAmpacity(
  requiredAmps: number,
  conductor: ConductorType,
  deratingFactor = 1.0,
  cableTable: CableSpec[] = BNBC_CABLE_TABLE
): { spec: CableSpec; runs: number; deratedCapacity: number } {
  const effectiveRequired = requiredAmps / Math.max(deratingFactor, 0.1);
  for (const row of cableTable) {
    const cap = conductor === 'Cu' ? row.cuAmpacity : row.alAmpacity;
    if (cap >= effectiveRequired) {
      return { spec: row, runs: 1, deratedCapacity: round2(cap * deratingFactor) };
    }
  }
  const largest = cableTable[cableTable.length - 1];
  const singleCap = conductor === 'Cu' ? largest.cuAmpacity : largest.alAmpacity;
  const runs = Math.ceil(effectiveRequired / singleCap);
  return {
    spec: largest,
    runs,
    deratedCapacity: round2(singleCap * runs * deratingFactor),
  };
}

export function getDefaultCategoryDFMap(): Record<LoadCategory, number> {
  const map = {} as Record<LoadCategory, number>;
  for (const cfg of BNBC_CATEGORY_FACTORS) {
    map[cfg.category] = cfg.defaultDF;
  }
  return map;
}

// ============================================================
// 1A. DETAILED LOAD CALCULATION (BNBC 2020: Category DF -> Vector PF -> Safety Factor)
// ============================================================
export function calculateLoadSchedule(params: {
  projectName: string;
  buildingType: BuildingType;
  rooms: RoomEntry[];
  dfMode?: 'category' | 'manual';
  categoryDFs?: Partial<Record<LoadCategory, number>>;
  manualDemandFactor?: number;
  manualPowerFactor?: number;
  safetyFactor?: number; // default 1.25 (options: 1.20, 1.25, 1.30, custom)
  singlePhaseV?: number;
  threePhaseV?: number;
}): LoadCalculationResult {
  const v1 = params.singlePhaseV ?? 230;
  const v3 = params.threePhaseV ?? 400;
  const dfMode = params.dfMode ?? 'category';
  const defaultDFs = getDefaultCategoryDFMap();
  const sf = params.safetyFactor ?? 1.25;

  const getItemDF = (cat: LoadCategory): number => {
    if (dfMode === 'manual') return params.manualDemandFactor ?? 0.75;
    // Emergency / Fire is always 1.0 unless user explicitly overrides
    return params.categoryDFs?.[cat] ?? defaultDFs[cat] ?? 0.75;
  };

  const catAccumulator = new Map<
    LoadCategory,
    { connectedW: number; demandW: number; demandKVAR: number }
  >();

  const roomTotals = params.rooms.map((room) => {
    let roomConnectedW = 0;
    let itemCount = 0;

    for (const item of room.items) {
      const w = item.watts * item.qty;
      roomConnectedW += w;
      itemCount += item.qty;

      const cat = item.category || 'Appliances';
      const itemDF = getItemDF(cat);
      // Preserve each item's own power factor so vector PF = Total kW / Total kVA remains accurate
      const itemPF = Math.min(1, Math.max(0.1, item.pf || 0.85));

      const demandW = w * itemDF;
      const demandKW = demandW / 1000;
      const demandKVAR = demandKW * Math.tan(Math.acos(itemPF));

      const existing = catAccumulator.get(cat) ?? { connectedW: 0, demandW: 0, demandKVAR: 0 };
      existing.connectedW += w;
      existing.demandW += demandW;
      existing.demandKVAR += demandKVAR;
      catAccumulator.set(cat, existing);
    }

    return {
      id: room.id,
      floor: room.floor,
      name: room.name,
      watts: round2(roomConnectedW),
      kw: round3(roomConnectedW / 1000),
      itemCount,
    };
  });

  const categoryBreakdown: CategoryBreakdownRow[] = Array.from(catAccumulator.entries()).map(
    ([category, data]) => {
      const demandKW = data.demandW / 1000;
      const kva = Math.sqrt(demandKW * demandKW + data.demandKVAR * data.demandKVAR);
      const effPF = kva > 0 ? round3(demandKW / kva) : 0.85;
      return {
        category,
        connectedW: round2(data.connectedW),
        demandFactor: round2(getItemDF(category)),
        demandW: round2(data.demandW),
        demandKW: round3(demandKW),
        demandKVAR: round3(data.demandKVAR),
        effectivePF: effPF,
      };
    }
  );

  const totalConnectedW = round2(roomTotals.reduce((s, r) => s + r.watts, 0));
  const totalConnectedKW = round3(totalConnectedW / 1000);

  const maxDemandKW = round3(categoryBreakdown.reduce((s, c) => s + c.demandKW, 0));
  const totalDemandKVAR = round3(categoryBreakdown.reduce((s, c) => s + c.demandKVAR, 0));

  // Vector Apparent Power & Vector Overall Power Factor (NEVER simple average!)
  const maxDemandKVA = round3(
    Math.sqrt(maxDemandKW * maxDemandKW + totalDemandKVAR * totalDemandKVAR)
  );
  const overallPowerFactor = maxDemandKVA > 0 ? round3(maxDemandKW / maxDemandKVA) : 0.85;
  const overallDemandFactor = totalConnectedKW > 0 ? round3(maxDemandKW / totalConnectedKW) : 1.0;

  // Step 5: Apply Spare / Safety Factor AFTER Demand Factor
  const designLoadKW = round3(maxDemandKW * sf);
  const designLoadKVA = round3(maxDemandKVA * sf);

  const maxDemandCurrent1Phase = round2((maxDemandKVA * 1000) / v1);
  const maxDemandCurrent3Phase = round2((maxDemandKVA * 1000) / (SQRT3 * v3));

  const current1Phase = round2((designLoadKVA * 1000) / v1);
  const current3Phase = round2((designLoadKVA * 1000) / (SQRT3 * v3));

  // R-Y-B 3-phase balancing using greedy LPT bin packing
  const sortedRooms = [...roomTotals].sort((a, b) => b.watts - a.watts);
  const phases: { key: 'R' | 'Y' | 'B'; rooms: string[]; watts: number }[] = [
    { key: 'R', rooms: [], watts: 0 },
    { key: 'Y', rooms: [], watts: 0 },
    { key: 'B', rooms: [], watts: 0 },
  ];

  for (const room of sortedRooms) {
    if (room.watts <= 0) continue;
    phases.sort((a, b) => a.watts - b.watts);
    phases[0].rooms.push(`${room.floor}: ${room.name} (${room.watts}W)`);
    phases[0].watts += room.watts;
  }

  const rObj = phases.find((p) => p.key === 'R')!;
  const yObj = phases.find((p) => p.key === 'Y')!;
  const bObj = phases.find((p) => p.key === 'B')!;

  const rAmps = round2((rObj.watts * overallDemandFactor) / (v1 * overallPowerFactor));
  const yAmps = round2((yObj.watts * overallDemandFactor) / (v1 * overallPowerFactor));
  const bAmps = round2((bObj.watts * overallDemandFactor) / (v1 * overallPowerFactor));

  const avgWatts = (rObj.watts + yObj.watts + bObj.watts) / 3;
  const maxDev =
    avgWatts > 0
      ? Math.max(
          Math.abs(rObj.watts - avgWatts),
          Math.abs(yObj.watts - avgWatts),
          Math.abs(bObj.watts - avgWatts)
        )
      : 0;
  const imbalancePercent = avgWatts > 0 ? round2((maxDev / avgWatts) * 100) : 0;

  const recommendedPhase: PhaseType = maxDemandKW > 7.5 ? '3-phase' : '1-phase';
  const designCurrent = recommendedPhase === '3-phase' ? current3Phase : current1Phase;

  // Step 6: Next standard breaker >= Final Design Current (Safety Factor already included!)
  const mainMccbAmps = nextStandardRating(designCurrent, STANDARD_BREAKER_RATINGS);
  const breakerType = mainMccbAmps <= 63 ? 'MCB' : mainMccbAmps <= 800 ? 'MCCB' : 'ACB';
  const poleLabel = recommendedPhase === '3-phase' ? 'TPN / 4-Pole' : 'DP (2-Pole)';
  const mainMccbSpec = `${mainMccbAmps}A ${poleLabel} ${breakerType}`;

  // BNBC Rule: Cable capacity MUST be >= Breaker rating!
  const cableChoice = selectCableByAmpacity(mainMccbAmps, 'Cu', 0.94);
  const eccSizeMm2 = computeEccSizeMm2(cableChoice.spec.sizeMm2);
  const coreText = recommendedPhase === '3-phase' ? '4-Core / 3.5-Core' : '2-Core';
  const mainCableSpec =
    cableChoice.runs > 1
      ? `${cableChoice.runs} × (${cableChoice.spec.sizeMm2} sq.mm) ${coreText} Cu + ${eccSizeMm2} sq.mm ECC`
      : `${cableChoice.spec.sizeMm2} sq.mm ${coreText} Cu + ${eccSizeMm2} sq.mm ECC`;

  const formulaUsed =
    '1) MD = Σ(CL_cat × DF_cat)  |  2) Overall PF = Total kW / √(kW² + kVAR²)\n3) Design Load = MD × Safety Factor  |  4) Breaker ≥ Design I, Cable ≥ Breaker';

  const steps = [
    `1. Connected Load (CL) = Sum of all rooms = ${totalConnectedW.toLocaleString()} W = ${totalConnectedKW} kW`,
    `2. Demand Factor Applied (${dfMode === 'category' ? 'Category-wise typical defaults (editable — verify BNBC 2020)' : `Manual DF ${overallDemandFactor}`}) → Maximum Demand = ${maxDemandKW} kW (Effective DF = ${overallDemandFactor})`,
    `3. Vector Reactive Power ΣkVAR = ${totalDemandKVAR} kVAR → Overall Vector PF = ${maxDemandKW} / √(${maxDemandKW}² + ${totalDemandKVAR}²) = ${overallPowerFactor}`,
    `4. Maximum Demand Apparent Power = ${maxDemandKVA} kVA (MD Current: 1Φ = ${maxDemandCurrent1Phase} A, 3Φ = ${maxDemandCurrent3Phase} A)`,
    `5. Apply Spare / Safety Factor (×${sf}) → Final Design Load = ${designLoadKW} kW / ${designLoadKVA} kVA (Design Current: 1Φ = ${current1Phase} A, 3Φ = ${current3Phase} A)`,
    `6. Main Breaker (Next standard size ≥ ${designCurrent} A) → ${mainMccbSpec}`,
    `7. Main Cable (Iz ≥ ${mainMccbAmps} A at 35°C, 0.94 derating) & PE/ECC (IEC 60364-5-54 Table 54.2) → ${mainCableSpec}`,
  ];

  const recommendationEn =
    recommendedPhase === '3-phase'
      ? `Maximum Demand is ${maxDemandKW} kW and Final Design Load (×${sf} spare/safety) is ${designLoadKW} kW (${designLoadKVA} kVA). Use 3-Phase 400V supply with ${mainMccbSpec} and ${mainCableSpec} (verify final ampacity with BRB/BBS/Paradise datasheet). Keep DB spare ways and label all circuits.`
      : `Maximum Demand is ${maxDemandKW} kW and Design Load (×${sf}) is ${designLoadKW} kW. Single-Phase 230V supply with ${mainMccbSpec}, 30mA RCCB, and ${mainCableSpec} is suitable. Keep ≥20% spare capacity in DB.`;

  const recommendationBn =
    recommendedPhase === '3-phase'
      ? `ম্যাক্সিমাম ডিমান্ড ${maxDemandKW} kW এবং ×${sf} সেফটি/স্পেয়ার ফ্যাক্টরসহ ফাইনাল ডিজাইন লোড ${designLoadKW} kW (${designLoadKVA} kVA)। থ্রি-ফেজ ৪০০V লাইনে ${mainMccbSpec} এবং ${mainCableSpec} ব্যবহার করুন (চূড়ান্ত ডিজাইনে BRB/BBS/Paradise ডেটাশিট যাচাই করুন)।`
      : `ম্যাক্সিমাম ডিমান্ড ${maxDemandKW} kW এবং ফাইনাল ডিজাইন লোড ${designLoadKW} kW। ২৩০V সিঙ্গেল-ফেজ লাইনে ${mainMccbSpec}, ৩০mA RCCB ও ${mainCableSpec} ব্যবহার করুন।`;

  return {
    projectName: params.projectName,
    buildingType: params.buildingType,
    mode: 'detailed',
    dfMode,
    roomTotals,
    categoryBreakdown,
    totalConnectedW,
    totalConnectedKW,
    overallDemandFactor,
    overallPowerFactor,
    totalDemandKVAR,
    maxDemandKW,
    maxDemandKVA,
    safetyFactor: sf,
    designLoadKW,
    designLoadKVA,
    current1Phase,
    current3Phase,
    maxDemandCurrent1Phase,
    maxDemandCurrent3Phase,
    phaseBalance: {
      R: { rooms: rObj.rooms, watts: round2(rObj.watts), amps: rAmps },
      Y: { rooms: yObj.rooms, watts: round2(yObj.watts), amps: yAmps },
      B: { rooms: bObj.rooms, watts: round2(bObj.watts), amps: bAmps },
      imbalancePercent,
    },
    recommendedPhase,
    mainCableSizeMm2: cableChoice.spec.sizeMm2,
    mainCableSpec,
    eccSizeMm2,
    mainMccbAmps,
    mainMccbSpec,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 1B. QUICK AREA × LOAD DENSITY ESTIMATOR (BNBC Table 8.1.17)
// ============================================================
export function calculateAreaLoadEstimate(params: {
  projectName: string;
  buildingType: BuildingType;
  areaSqM: number;
  loadDensityWPerSqM: number;
  demandFactor: number;
  powerFactor: number;
  safetyFactor: number;
}): LoadCalculationResult {
  const totalConnectedW = round2(params.areaSqM * params.loadDensityWPerSqM);
  const totalConnectedKW = round3(totalConnectedW / 1000);
  const maxDemandKW = round3(totalConnectedKW * params.demandFactor);
  const totalDemandKVAR = round3(maxDemandKW * Math.tan(Math.acos(params.powerFactor)));
  const maxDemandKVA = round3(maxDemandKW / params.powerFactor);

  const designLoadKW = round3(maxDemandKW * params.safetyFactor);
  const designLoadKVA = round3(maxDemandKVA * params.safetyFactor);

  const maxDemandCurrent1Phase = round2((maxDemandKVA * 1000) / 230);
  const maxDemandCurrent3Phase = round2((maxDemandKVA * 1000) / (SQRT3 * 400));
  const current1Phase = round2((designLoadKVA * 1000) / 230);
  const current3Phase = round2((designLoadKVA * 1000) / (SQRT3 * 400));

  const recommendedPhase: PhaseType = maxDemandKW > 7.5 ? '3-phase' : '1-phase';
  const designCurrent = recommendedPhase === '3-phase' ? current3Phase : current1Phase;

  const mainMccbAmps = nextStandardRating(designCurrent, STANDARD_BREAKER_RATINGS);
  const breakerType = mainMccbAmps <= 63 ? 'MCB' : mainMccbAmps <= 800 ? 'MCCB' : 'ACB';
  const poleLabel = recommendedPhase === '3-phase' ? 'TPN / 4-Pole' : 'DP (2-Pole)';
  const mainMccbSpec = `${mainMccbAmps}A ${poleLabel} ${breakerType}`;

  const cableChoice = selectCableByAmpacity(mainMccbAmps, 'Cu', 0.94);
  const eccSizeMm2 = computeEccSizeMm2(cableChoice.spec.sizeMm2);
  const coreText = recommendedPhase === '3-phase' ? '4-Core / 3.5-Core' : '2-Core';
  const mainCableSpec =
    cableChoice.runs > 1
      ? `${cableChoice.runs} × (${cableChoice.spec.sizeMm2} sq.mm) ${coreText} Cu + ${eccSizeMm2} sq.mm ECC`
      : `${cableChoice.spec.sizeMm2} sq.mm ${coreText} Cu + ${eccSizeMm2} sq.mm ECC`;

  const thirdW = round2(totalConnectedW / 3);
  const thirdAmps = round2((thirdW * params.demandFactor) / (230 * params.powerFactor));

  const formulaUsed =
    'CL = Area (m²) × Load Density (W/m²)  |  MD = CL × DF  |  Design Load = MD × Safety Factor';
  const steps = [
    `1. Preliminary Area Load (Verify density from BNBC 2020 Table 8.1.17): ${params.areaSqM} m² × ${params.loadDensityWPerSqM} W/m² = ${totalConnectedW.toLocaleString()} W (${totalConnectedKW} kW)`,
    `2. Apply Demand Factor (${params.demandFactor}) → Maximum Demand = ${maxDemandKW} kW (${maxDemandKVA} kVA at PF ${params.powerFactor})`,
    `3. Apply Spare / Safety Factor (×${params.safetyFactor}) → Final Design Load = ${designLoadKW} kW (${designLoadKVA} kVA)`,
    `4. Design Current: 1Φ (230V) = ${current1Phase} A  |  3Φ (400V) = ${current3Phase} A`,
    `5. Main Protection: ${mainMccbSpec}  |  Feeder Cable (Ampacity ≥ Breaker): ${mainCableSpec}`,
  ];

  return {
    projectName: params.projectName,
    buildingType: params.buildingType,
    mode: 'area_density',
    dfMode: 'manual',
    roomTotals: [
      {
        id: 'area_total',
        floor: 'All Floors',
        name: `${params.buildingType} Area Estimate (${params.areaSqM} m² @ ${params.loadDensityWPerSqM} W/m²)`,
        watts: totalConnectedW,
        kw: totalConnectedKW,
        itemCount: 1,
      },
    ],
    categoryBreakdown: [],
    totalConnectedW,
    totalConnectedKW,
    overallDemandFactor: params.demandFactor,
    overallPowerFactor: params.powerFactor,
    totalDemandKVAR,
    maxDemandKW,
    maxDemandKVA,
    safetyFactor: params.safetyFactor,
    designLoadKW,
    designLoadKVA,
    current1Phase,
    current3Phase,
    maxDemandCurrent1Phase,
    maxDemandCurrent3Phase,
    phaseBalance: {
      R: { rooms: ['1/3 Balanced Building Zone'], watts: thirdW, amps: thirdAmps },
      Y: { rooms: ['1/3 Balanced Building Zone'], watts: thirdW, amps: thirdAmps },
      B: { rooms: ['1/3 Balanced Building Zone'], watts: thirdW, amps: thirdAmps },
      imbalancePercent: 0,
    },
    recommendedPhase,
    mainCableSizeMm2: cableChoice.spec.sizeMm2,
    mainCableSpec,
    eccSizeMm2,
    mainMccbAmps,
    mainMccbSpec,
    formulaUsed,
    steps,
    recommendationEn: `Preliminary area-based estimate gives ${maxDemandKW} kW MD and ${designLoadKW} kW (${designLoadKVA} kVA) Design Load. Always verify occupancy load density from original BNBC 2020 Table 8.1.17 and replace with a detailed room-wise schedule for final design.`,
    recommendationBn: `এরিয়া × লোড ডেনসিটি অনুযায়ী প্রাথমিক ম্যাক্সিমাম ডিমান্ড ${maxDemandKW} kW এবং ডিজাইন লোড ${designLoadKW} kW (${designLoadKVA} kVA)। মূল BNBC ২০২০ টেবিল ৮.১.১৭ থেকে লোড ডেনসিটি যাচাই করুন।`,
  };
}

// ============================================================
// 2. BASIC ELECTRICAL CALCULATORS (13 Tools)
// ============================================================
export type BasicCalcMode =
  | 'watt_to_amp'
  | 'amp_to_watt'
  | 'kw_to_hp'
  | 'hp_to_amp'
  | 'kva_to_kw'
  | 'kw_to_kva'
  | 'kva_to_amp'
  | 'ohms_law'
  | 'single_phase_power'
  | 'three_phase_power'
  | 'kwh_unit'
  | 'voltage_drop'
  | 'wire_resistance';

export interface BasicCalcOutput {
  primaryAnswer: string;
  secondaryMetrics: { label: string; value: string }[];
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateBasic(
  mode: BasicCalcMode,
  inputs: {
    phase: PhaseType;
    voltage: number;
    pf: number;
    value1: number;
    value2?: number;
    value3?: number;
    conductor?: ConductorType;
    ohmSolveFor?: 'V' | 'I' | 'R';
    vdLimitPercent?: number;
    vdTempBasis?: 'cold_20c' | 'hot_70c_pvc' | 'hot_90c_xlpe';
  }
): BasicCalcOutput {
  const { phase, voltage, pf, value1, value2 = 1, value3 = 1 } = inputs;
  const phaseMult = phase === '3-phase' ? SQRT3 : 1;
  const phaseTag = phase === '3-phase' ? '√3 × ' : '';

  switch (mode) {
    case 'watt_to_amp': {
      const amps = round2(value1 / (phaseMult * voltage * pf));
      const kw = round3(value1 / 1000);
      const kva = round3(kw / pf);
      return {
        primaryAnswer: `${amps} A`,
        secondaryMetrics: [
          { label: 'Load (kW)', value: `${kw} kW` },
          { label: 'Apparent Power', value: `${kva} kVA` },
          { label: 'Suggested Breaker (×1.25)', value: `${nextStandardRating(amps * 1.25, STANDARD_BREAKER_RATINGS)} A` },
        ],
        formulaUsed: `I = P / (${phaseTag}V × PF)`,
        steps: [
          `Given: Power P = ${value1} W, Voltage V = ${voltage} V (${phase}), PF = ${pf}`,
          `Denominator = ${phase === '3-phase' ? `1.732 × ${voltage} × ${pf}` : `${voltage} × ${pf}`} = ${round2(phaseMult * voltage * pf)}`,
          `Current I = ${value1} / ${round2(phaseMult * voltage * pf)} = ${amps} A`,
        ],
        recommendationEn: `For ${amps} A load current, select a breaker rated ≥ ${nextStandardRating(amps * 1.25, STANDARD_BREAKER_RATINGS)} A (1.25× safety/spare factor) and ensure cable ampacity ≥ breaker rating.`,
        recommendationBn: `${amps} অ্যাম্পিয়ার লোডের জন্য কমপক্ষে ${nextStandardRating(amps * 1.25, STANDARD_BREAKER_RATINGS)}A সার্কিট ব্রেকার ব্যবহার করুন।`,
      };
    }
    case 'amp_to_watt': {
      const watts = round2(phaseMult * voltage * value1 * pf);
      const kw = round3(watts / 1000);
      const kva = round3((phaseMult * voltage * value1) / 1000);
      return {
        primaryAnswer: `${watts.toLocaleString()} W (${kw} kW)`,
        secondaryMetrics: [
          { label: 'Active Power', value: `${kw} kW` },
          { label: 'Apparent Power', value: `${kva} kVA` },
          { label: 'Supply', value: `${voltage} V (${phase})` },
        ],
        formulaUsed: `P = ${phaseTag}V × I × PF`,
        steps: [
          `Given: Current I = ${value1} A, Voltage V = ${voltage} V (${phase}), PF = ${pf}`,
          `P = ${phase === '3-phase' ? '1.732 × ' : ''}${voltage} × ${value1} × ${pf} = ${watts} W`,
          `In kW: ${watts} / 1000 = ${kw} kW`,
        ],
        recommendationEn: `This circuit delivers ${kw} kW active power (${kva} kVA apparent) at PF ${pf}.`,
        recommendationBn: `এই সার্কিটে মোট অ্যাক্টিভ পাওয়ার ${kw} কিলোওয়াট (${kva} কেভিএ)।`,
      };
    }
    case 'kw_to_hp': {
      const hp = round3(value1 / 0.746);
      const watts = round2(value1 * 1000);
      const estAmps = round2(watts / (phaseMult * voltage * pf));
      return {
        primaryAnswer: `${hp} HP`,
        secondaryMetrics: [
          { label: 'Watts', value: `${watts.toLocaleString()} W` },
          { label: 'Est. Current', value: `${estAmps} A` },
          { label: 'Conversion', value: '1 HP = 0.746 kW' },
        ],
        formulaUsed: 'HP = kW / 0.746   (1 Electrical HP = 746 W)',
        steps: [
          `Given: Power = ${value1} kW`,
          `HP = ${value1} / 0.746 = ${hp} HP`,
          `Estimated Line Current at ${voltage}V (${phase}), PF ${pf} = ${estAmps} A`,
        ],
        recommendationEn: `Standard market motor sizes in Bangladesh: 0.5, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30 HP.`,
        recommendationBn: `বাংলাদেশের বাজারে প্রচলিত মোটর সাইজ: ১, ২, ৩, ৫, ৭.৫, ১০, ১৫, ২০, ৩০ এইচপি। নিকটবর্তী বড় সাইজ নির্বাচন করুন।`,
      };
    }
    case 'hp_to_amp': {
      const eff = value2 > 0 && value2 <= 1 ? value2 : 0.85;
      const inputWatts = (value1 * 746) / eff;
      const amps = round2(inputWatts / (phaseMult * voltage * pf));
      return {
        primaryAnswer: `${amps} A`,
        secondaryMetrics: [
          { label: 'Shaft Output', value: `${round2(value1 * 0.746)} kW` },
          { label: 'Electrical Input', value: `${round2(inputWatts / 1000)} kW` },
          { label: 'Efficiency (η)', value: `${round2(eff * 100)}%` },
        ],
        formulaUsed: `I = (HP × 746) / (${phaseTag}V × PF × η)`,
        steps: [
          `Given: ${value1} HP, V = ${voltage} V (${phase}), PF = ${pf}, Efficiency η = ${eff}`,
          `Output Power = ${value1} × 746 = ${round2(value1 * 746)} W`,
          `Current I = ${round2(value1 * 746)} / (${phase === '3-phase' ? '1.732 × ' : ''}${voltage} × ${pf} × ${eff}) = ${amps} A`,
        ],
        recommendationEn: `Use motor starting duty protection. For motors ≥ 7.5 HP in Bangladesh, prefer Star-Delta starter.`,
        recommendationBn: `${value1} HP মোটরের ফুল লোড কারেন্ট ${amps}A। ৭.৫ HP বা তার বেশি মোটরে স্টার-ডেল্টা স্টার্টার ব্যবহার করুন।`,
      };
    }
    case 'kva_to_kw': {
      const kw = round3(value1 * pf);
      const kvar = round3(value1 * Math.sqrt(Math.max(0, 1 - pf * pf)));
      const amps = round2((value1 * 1000) / (phaseMult * voltage));
      return {
        primaryAnswer: `${kw} kW`,
        secondaryMetrics: [
          { label: 'Reactive Power', value: `${kvar} kVAR` },
          { label: 'Line Current', value: `${amps} A` },
          { label: 'Power Factor', value: `${pf}` },
        ],
        formulaUsed: 'kW = kVA × PF   |   kVAR = kVA × √(1 − PF²)',
        steps: [
          `Given: Apparent Power S = ${value1} kVA, Power Factor = ${pf}`,
          `Active Power P = ${value1} × ${pf} = ${kw} kW`,
          `Reactive Power Q = ${value1} × √(1 − ${pf}²) = ${kvar} kVAR`,
        ],
        recommendationEn: `Improving PF from ${pf} to 0.98 lets the same ${value1} kVA transformer carry ${round2(value1 * 0.98)} kW.`,
        recommendationBn: `পাওয়ার ফ্যাক্টর ০.৯৮ এ উন্নীত করলে একই ${value1} kVA সিস্টেম থেকে ${round2(value1 * 0.98)} kW পর্যন্ত লোড চালানো যাবে।`,
      };
    }
    case 'kw_to_kva': {
      const kva = round3(value1 / pf);
      const kvar = round3(kva * Math.sqrt(Math.max(0, 1 - pf * pf)));
      const amps = round2((kva * 1000) / (phaseMult * voltage));
      return {
        primaryAnswer: `${kva} kVA`,
        secondaryMetrics: [
          { label: 'Reactive Power', value: `${kvar} kVAR` },
          { label: 'Line Current', value: `${amps} A` },
          { label: 'Power Factor', value: `${pf}` },
        ],
        formulaUsed: 'kVA = kW / PF',
        steps: [
          `Given: Active Power P = ${value1} kW, PF = ${pf}`,
          `Apparent Power S = ${value1} / ${pf} = ${kva} kVA`,
          `Line Current at ${voltage}V (${phase}) = ${amps} A`,
        ],
        recommendationEn: `Transformers and generators must not be loaded above 80% continuously (divide ${kva} kVA by 0.80 = ${round2(kva / 0.8)} kVA minimum rating).`,
        recommendationBn: `ট্রান্সফরমার ও জেনারেটর ৮০% এর বেশি কন্টিনিউয়াস লোড করা উচিত নয় (কমপক্ষে ${round2(kva / 0.8)} kVA)।`,
      };
    }
    case 'kva_to_amp': {
      const amps = round2((value1 * 1000) / (phaseMult * voltage));
      const kw = round3(value1 * pf);
      return {
        primaryAnswer: `${amps} A`,
        secondaryMetrics: [
          { label: 'Active Power', value: `${kw} kW` },
          { label: 'Supply Voltage', value: `${voltage} V (${phase})` },
          { label: 'Next Breaker (×1.25)', value: `${nextStandardRating(amps * 1.25, STANDARD_BREAKER_RATINGS)} A` },
        ],
        formulaUsed: `I = (kVA × 1000) / (${phaseTag}V)`,
        steps: [
          `Given: Apparent Power S = ${value1} kVA, V = ${voltage} V (${phase})`,
          `I = (${value1} × 1000) / (${phase === '3-phase' ? `1.732 × ${voltage}` : voltage}) = ${amps} A`,
          `Note: Current from kVA is independent of PF; active power at PF ${pf} is ${kw} kW.`,
        ],
        recommendationEn: `Remember the viva shortcut for 400V 3-phase: I ≈ 1.443 × kVA = ${round2(value1 * 1.443)} A.`,
        recommendationBn: `ভাইভা শর্টকাট (৪০০V থ্রি-ফেজ): ফুল লোড কারেন্ট ≈ ১.৪৪৩ × kVA।`,
      };
    }
    case 'ohms_law': {
      const solve = inputs.ohmSolveFor ?? 'I';
      let v = voltage;
      let i = value1;
      let r = value2;
      let ans = '';
      let formula = '';
      let steps: string[] = [];
      if (solve === 'V') {
        v = round3(value1 * value2);
        i = value1;
        r = value2;
        ans = `${v} V`;
        formula = 'V = I × R   |   P = V × I';
        steps = [`Given: I = ${i} A, R = ${r} Ω`, `Voltage V = ${i} × ${r} = ${v} V`, `Power P = ${v} × ${i} = ${round2(v * i)} W`];
      } else if (solve === 'R') {
        v = value1;
        i = value2;
        r = round3(value1 / value2);
        ans = `${r} Ω`;
        formula = 'R = V / I   |   P = V × I';
        steps = [`Given: V = ${v} V, I = ${i} A`, `Resistance R = ${v} / ${i} = ${r} Ω`, `Power P = ${v} × ${i} = ${round2(v * i)} W`];
      } else {
        v = value1;
        r = value2;
        i = round3(value1 / value2);
        ans = `${i} A`;
        formula = 'I = V / R   |   P = V × I';
        steps = [`Given: V = ${v} V, R = ${r} Ω`, `Current I = ${v} / ${r} = ${i} A`, `Power P = ${v} × ${i} = ${round2(v * i)} W`];
      }
      const p = round2(v * i);
      return {
        primaryAnswer: ans,
        secondaryMetrics: [
          { label: 'Voltage (V)', value: `${v} V` },
          { label: 'Current (I)', value: `${i} A` },
          { label: 'Resistance (R)', value: `${r} Ω` },
          { label: 'DC/Resistive Power', value: `${p} W` },
        ],
        formulaUsed: formula,
        steps,
        recommendationEn: `Ohm's Law directly applies to resistive loads (heaters, irons, kettles) and DC circuits.`,
        recommendationBn: `ওহমের সূত্র সরাসরি রেজিস্টিভ লোড (হিটার, ইস্ত্রি, কেটলি) এবং ডিসি সার্কিটে প্রযোজ্য।`,
      };
    }
    case 'single_phase_power': {
      const watts = round2(voltage * value1 * pf);
      const va = round2(voltage * value1);
      const varVal = round2(va * Math.sqrt(Math.max(0, 1 - pf * pf)));
      return {
        primaryAnswer: `${watts.toLocaleString()} W (${round3(watts / 1000)} kW)`,
        secondaryMetrics: [
          { label: 'Apparent Power', value: `${va} VA (${round3(va / 1000)} kVA)` },
          { label: 'Reactive Power', value: `${varVal} VAR` },
          { label: 'Phase Angle φ', value: `${round2((Math.acos(pf) * 180) / Math.PI)}°` },
        ],
        formulaUsed: 'P = V × I × PF   |   S = V × I   |   Q = V × I × sin(φ)',
        steps: [
          `Given: V = ${voltage} V (1-Phase), I = ${value1} A, PF = ${pf}`,
          `Active Power P = ${voltage} × ${value1} × ${pf} = ${watts} W`,
          `Apparent Power S = ${voltage} × ${value1} = ${va} VA`,
        ],
        recommendationEn: `Standard Bangladesh single-phase domestic supply is 230V AC, 50Hz (up to 240V nominal to earth).`,
        recommendationBn: `বাংলাদেশে সিঙ্গেল-ফেজ আবাসিক সাপ্লাই ২৩০ ভোল্ট এসি এবং ৫০ হার্জ।`,
      };
    }
    case 'three_phase_power': {
      const watts = round2(SQRT3 * voltage * value1 * pf);
      const kva = round3((SQRT3 * voltage * value1) / 1000);
      const kvar = round3(kva * Math.sqrt(Math.max(0, 1 - pf * pf)));
      return {
        primaryAnswer: `${round3(watts / 1000)} kW (${watts.toLocaleString()} W)`,
        secondaryMetrics: [
          { label: 'Apparent Power', value: `${kva} kVA` },
          { label: 'Reactive Power', value: `${kvar} kVAR` },
          { label: 'Phase Voltage (V_ph)', value: `${round2(voltage / SQRT3)} V` },
        ],
        formulaUsed: 'P = √3 × V_L × I_L × PF   |   I_L = P / (√3 × V_L × PF)',
        steps: [
          `Given: Line Voltage V_L = ${voltage} V, Line Current I_L = ${value1} A, PF = ${pf}`,
          `P = 1.732 × ${voltage} × ${value1} × ${pf} = ${watts} W = ${round3(watts / 1000)} kW`,
          `Apparent Power S = (1.732 × ${voltage} × ${value1}) / 1000 = ${kva} kVA`,
        ],
        recommendationEn: `Standard Bangladesh 3-phase LT supply is 400V AC line-to-line (up to 415V nominal), 50Hz.`,
        recommendationBn: `বাংলাদেশে থ্রি-ফেজ এলটি সাপ্লাই ৪০০ ভোল্ট লাইন-টু-লাইন এবং ৫০ হার্জ।`,
      };
    }
    case 'kwh_unit': {
      const units = round3((value1 * value2 * value3) / 1000);
      const dailyUnits = round3((value1 * value2) / 1000);
      return {
        primaryAnswer: `${units} Units (kWh)`,
        secondaryMetrics: [
          { label: 'Daily Consumption', value: `${dailyUnits} kWh/day` },
          { label: 'Load in kW', value: `${round3(value1 / 1000)} kW` },
          { label: 'Tariff Billing', value: 'Use BERC Slab Bill Tool' },
        ],
        formulaUsed: 'Units (kWh) = (Watt × Hours/Day × Days) / 1000',
        steps: [
          `Given: Load = ${value1} W, Usage = ${value2} hrs/day, Duration = ${value3} days`,
          `Total Watt-hours = ${value1} × ${value2} × ${value3} = ${(value1 * value2 * value3).toLocaleString()} Wh`,
          `Units (kWh) = ${(value1 * value2 * value3).toLocaleString()} / 1000 = ${units} kWh`,
          `Note: Bangladesh electricity bills use progressive BERC tariff slabs + demand charge + 5% VAT (not a flat per-unit rate).`,
        ],
        recommendationEn: `Open the Electricity Bill Calculator BD to compute exact BERC June 2026 slab costs (LT-A / LT-E / LT-C1 / LT-D1) with lifeline, demand charge, and 5% VAT.`,
        recommendationBn: `সঠিক BERC স্ল্যাব ট্যারিফ, ডিমান্ড চার্জ ও ৫% ভ্যাটসহ বিল হিসাব করতে "Electricity Bill Calculator BD" ব্যবহার করুন।`,
      };
    }
    case 'voltage_drop': {
      const conductor = inputs.conductor ?? 'Cu';
      const vdLimit = inputs.vdLimitPercent ?? 2.5;
      const tempBasis = inputs.vdTempBasis ?? 'cold_20c';
      const spec =
        BNBC_CABLE_TABLE.find((c) => c.sizeMm2 === value3) ??
        BNBC_CABLE_TABLE.reduce((prev, curr) =>
          Math.abs(curr.sizeMm2 - value3) < Math.abs(prev.sizeMm2 - value3) ? curr : prev
        );
      const rhoCold = conductor === 'Cu' ? 0.0175 : 0.0282;
      const rCold = round3((rhoCold / spec.sizeMm2) * 1000);
      const rHot70 = conductor === 'Cu' ? spec.cuResistanceOhmPerKm : spec.alResistanceOhmPerKm;
      const alpha = conductor === 'Cu' ? 0.00393 : 0.00403;
      const rHot90 = round3(rCold * (1 + alpha * (90 - 20)));
      const r =
        tempBasis === 'cold_20c'
          ? rCold
          : tempBasis === 'hot_90c_xlpe'
          ? rHot90
          : rHot70;
      const tempBasisLabel =
        tempBasis === 'cold_20c'
          ? `Cold 20°C (ρ = ${rhoCold} Ω·mm²/m → R = ${r} Ω/km)`
          : tempBasis === 'hot_90c_xlpe'
          ? `Operating Hot 90°C XLPE (R = ${r} Ω/km)`
          : `Operating Hot 70°C PVC (R = ${r} Ω/km)`;
      const limitSourceNote =
        vdLimit <= 2.5
          ? '2.5% limit: Typical practice for strict feeders / BNBC 2020 Part 8 Ch. 1 lighting/final-circuit check (verify exact clause from official BNBC 2020).'
          : vdLimit <= 3.0
          ? '3.0% limit: IEC 60364-5-52 Table G.52.1 lighting / NEC 210.19 FPN branch-circuit practice.'
          : '5.0% limit: IEC 60364-5-52 Table G.52.1 general power / NEC total feeder+branch practice (verify project spec & BNBC 2020).';
      const x = spec.reactanceOhmPerKm;
      const sinPhi = Math.sqrt(Math.max(0, 1 - pf * pf));
      const factor = phase === '3-phase' ? SQRT3 : 2;
      const vDrop = round2((factor * value1 * value2 * (r * pf + x * sinPhi)) / 1000);
      const vDropPct = round2((vDrop / voltage) * 100);
      const receivingV = round2(voltage - vDrop);
      const pass = vDropPct <= vdLimit;
      return {
        primaryAnswer: `${vDrop} V (${vDropPct}% — ${pass ? `PASS ≤ ${vdLimit}%` : `FAIL > ${vdLimit}%`})`,
        secondaryMetrics: [
          { label: 'Receiving Voltage', value: `${receivingV} V` },
          { label: `Limit Check (≤ ${vdLimit}%)`, value: pass ? `PASS (≤ ${vdLimit}%)` : `FAIL (> ${vdLimit}%)` },
          { label: 'Resistance Basis', value: `${r} Ω/km (${tempBasis === 'cold_20c' ? '20°C Cold' : tempBasis === 'hot_90c_xlpe' ? '90°C XLPE' : '70°C PVC'})` },
          { label: 'Reactance X', value: `${x} Ω/km` },
        ],
        formulaUsed:
          phase === '3-phase'
            ? `ΔV = √3 × I × L × (R·cosφ + X·sinφ) / 1000  |  Basis: ${tempBasisLabel}`
            : `ΔV = 2 × I × L × (R·cosφ + X·sinφ) / 1000  |  Basis: ${tempBasisLabel}`,
        steps: [
          `Given: I = ${value1} A, Length L = ${value2} m, Cable = ${spec.sizeMm2} mm² ${conductor}, V = ${voltage} V (${phase}), PF = ${pf}`,
          `Conductor Resistance Basis: ${tempBasisLabel}; Reactance X = ${x} Ω/km`,
          `Substituted: ΔV = ${round3(factor)} × ${value1} × ${value2} × (${r} × ${pf} + ${x} × ${round3(sinPhi)}) / 1000 = ${vDrop} V`,
          `Percentage Drop: (${vDrop} / ${voltage}) × 100 = ${vDropPct}% vs ${vdLimit}% limit → ${pass ? 'PASS' : 'FAIL'}`,
          `Standard Basis: ${limitSourceNote}`,
        ],
        recommendationEn: pass
          ? `Voltage drop (${vDrop} V / ${vDropPct}%) passes the selected ${vdLimit}% limit under ${tempBasisLabel}. ${limitSourceNote}`
          : `WARNING: Voltage drop (${vDrop} V / ${vDropPct}%) exceeds the ${vdLimit}% limit under ${tempBasisLabel}. Increase cable cross-section or shorten the run. ${limitSourceNote}`,
        recommendationBn: pass
          ? `ভোল্টেজ ড্রপ (${vDrop}V / ${vDropPct}%) নির্ধারিত ${vdLimit}% সীমার মধ্যে আছে (${tempBasis === 'cold_20c' ? '২০°C কোল্ড রেজিস্ট্যান্স' : 'অপারেটিং হট রেজিস্ট্যান্স'})।`
          : `সতর্কতা! ভোল্টেজ ড্রপ (${vDrop}V / ${vDropPct}%) নির্ধারিত ${vdLimit}% সীমা ছাড়িয়ে গেছে। বড় সাইজের ক্যাবল ব্যবহার করুন।`,
      };
    }
    case 'wire_resistance': {
      const conductor = inputs.conductor ?? 'Cu';
      const rho20 = conductor === 'Cu' ? 0.01724 : 0.02826;
      const temp = value3 || 30;
      const alpha = conductor === 'Cu' ? 0.00393 : 0.00403;
      const rhoT = rho20 * (1 + alpha * (temp - 20));
      const resSingle = round3((rhoT * value1) / value2);
      const resLoop = round3(resSingle * 2);
      return {
        primaryAnswer: `${resSingle} Ω (Single Core)`,
        secondaryMetrics: [
          { label: 'Loop Resistance (Go+Return)', value: `${resLoop} Ω` },
          { label: 'Resistivity at ' + temp + '°C', value: `${round3(rhoT)} Ω·mm²/m` },
          { label: 'Conductor', value: conductor === 'Cu' ? 'Copper (Cu)' : 'Aluminium (Al)' },
        ],
        formulaUsed: 'R = ρ_T × (L / A)   where ρ_T = ρ_20 × [1 + α(T − 20)]',
        steps: [
          `Given: ${conductor === 'Cu' ? 'Copper (ρ₂₀ = 0.01724)' : 'Aluminium (ρ₂₀ = 0.02826)'} Ω·mm²/m, L = ${value1} m, A = ${value2} sq.mm, T = ${temp}°C`,
          `Adjusted resistivity ρ_T = ${rho20} × [1 + ${alpha} × (${temp} − 20)] = ${round3(rhoT)} Ω·mm²/m`,
          `Single-core Resistance R = (${round3(rhoT)} × ${value1}) / ${value2} = ${resSingle} Ω`,
        ],
        recommendationEn: `Copper is preferred for building wiring; Aluminium is commonly used for large substation feeders.`,
        recommendationBn: `ভবনের ওয়্যারিংয়ে কপার এবং বড় সাবস্টেশন ফিডারে অ্যালুমিনিয়াম ক্যাবল বেশি ব্যবহৃত হয়।`,
      };
    }
  }
}

// ============================================================
// 3. CABLE & WIRE SIZING (BNBC 2020: Min Wire Rules + Breaker Coord + ECC + ≤5% Drop)
// ============================================================
export type CableCircuitPurpose =
  | 'general'
  | 'lighting'
  | 'socket_13a'
  | 'socket_15a'
  | 'ac'
  | 'motor'
  | 'pump';

export interface CableSizingResult {
  loadCurrent: number;
  designCurrent125: number;
  recommendedBreakerAmps: number;
  deratingTotal: number;
  requiredAmpacity: number;
  recommendedSizeMm2: number;
  eccSizeMm2: number;
  parallelRuns: number;
  selectedAmpacity: number;
  voltageDropV: number;
  voltageDropPercent: number;
  voltageDropPass: boolean;
  upsizedForVDrop: boolean;
  minRuleApplied: string | null;
  cableDesignation: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateCableSizing(params: {
  inputMode: 'W' | 'kW' | 'A';
  loadValue: number;
  phase: PhaseType;
  voltage: number;
  pf: number;
  lengthMeters: number;
  conductor: ConductorType;
  tempDerating: number;
  groupingDerating: number;
  maxVDropPercent?: number;
  circuitPurpose?: CableCircuitPurpose;
  cableTable?: CableSpec[];
}): CableSizingResult {
  const table = params.cableTable ?? BNBC_CABLE_TABLE;
  const maxDrop = params.maxVDropPercent ?? 5.0;
  const purpose = params.circuitPurpose ?? 'general';
  const phaseMult = params.phase === '3-phase' ? SQRT3 : 1;

  let loadCurrent = params.loadValue;
  if (params.inputMode === 'W') {
    loadCurrent = params.loadValue / (phaseMult * params.voltage * params.pf);
  } else if (params.inputMode === 'kW') {
    loadCurrent = (params.loadValue * 1000) / (phaseMult * params.voltage * params.pf);
  }
  loadCurrent = round2(loadCurrent);

  // Protection coordination (IEC 60364-4-43): Ib <= In <= Iz
  const designCurrent125 = round2(loadCurrent * 1.25);
  const recommendedBreakerAmps = nextStandardRating(designCurrent125, STANDARD_BREAKER_RATINGS);

  const safeKt = Math.min(1.0, Math.max(0.35, params.tempDerating));
  const safeKg = Math.min(1.0, Math.max(0.35, params.groupingDerating));
  const deratingTotal = round3(safeKt * safeKg);
  const requiredAmpacity = round2(recommendedBreakerAmps / Math.max(deratingTotal, 0.1));

  const sinPhi = Math.sqrt(Math.max(0, 1 - params.pf * params.pf));
  const vFactor = params.phase === '3-phase' ? SQRT3 : 2;

  const calcDrop = (spec: CableSpec, runs: number) => {
    const r = params.conductor === 'Cu' ? spec.cuResistanceOhmPerKm : spec.alResistanceOhmPerKm;
    const x = spec.reactanceOhmPerKm;
    const dv = (vFactor * (loadCurrent / runs) * params.lengthMeters * (r * params.pf + x * sinPhi)) / 1000;
    const pct = (dv / params.voltage) * 100;
    return { dv: round2(dv), pct: round2(pct) };
  };

  // Start with ampacity >= Breaker rating (IEC 60364-4-43 coordination)
  let initial = selectCableByAmpacity(recommendedBreakerAmps, params.conductor, deratingTotal, table);
  let chosenSpec = initial.spec;
  let runs = initial.runs;

  // Minimum branch circuit cable guidance (Typical practice — verify from BNBC 2020 / official source)
  let minRequiredSize = 1.5;
  let minRuleApplied: string | null = null;
  if (purpose === 'lighting') {
    minRequiredSize = 1.5;
  } else if (purpose === 'socket_13a') {
    minRequiredSize = 2.5;
    if (chosenSpec.sizeMm2 < 2.5) minRuleApplied = '13A general socket min 2.5 sq.mm Cu (Typical practice — verify from BNBC 2020 / official source)';
  } else if (purpose === 'socket_15a') {
    if (params.lengthMeters > 30) {
      minRequiredSize = 6;
      if (chosenSpec.sizeMm2 < 6) minRuleApplied = '15A/20A socket > 30m min 6 sq.mm Cu (Typical practice — verify from BNBC 2020 / official source)';
    } else {
      minRequiredSize = 4;
      if (chosenSpec.sizeMm2 < 4) minRuleApplied = '15A/20A power socket min 4 sq.mm Cu (Typical practice — verify from BNBC 2020 / official source)';
    }
  }

  if (runs === 1 && chosenSpec.sizeMm2 < minRequiredSize) {
    const minSpec = table.find((c) => c.sizeMm2 >= minRequiredSize);
    if (minSpec) chosenSpec = minSpec;
  }

  let drop = calcDrop(chosenSpec, runs);
  let upsizedForVDrop = false;

  if (drop.pct > maxDrop && runs === 1) {
    const startIdx = table.findIndex((c) => c.sizeMm2 === chosenSpec.sizeMm2);
    for (let i = startIdx + 1; i < table.length; i++) {
      const candidate = table[i];
      const candDrop = calcDrop(candidate, 1);
      chosenSpec = candidate;
      drop = candDrop;
      upsizedForVDrop = true;
      if (candDrop.pct <= maxDrop) break;
    }
  }

  const rawAmpacity = params.conductor === 'Cu' ? chosenSpec.cuAmpacity : chosenSpec.alAmpacity;
  const selectedAmpacity = round2(rawAmpacity * runs * deratingTotal);
  const coordinationPass = loadCurrent <= recommendedBreakerAmps && recommendedBreakerAmps <= selectedAmpacity;
  const eccSizeMm2 = computeEccSizeMm2(chosenSpec.sizeMm2);
  const voltageDropPass = drop.pct <= maxDrop;
  const coreLabel = params.phase === '3-phase' ? '3.5/4-Core' : '2-Core';
  const cableDesignation =
    runs > 1
      ? `${runs} × ${chosenSpec.sizeMm2} sq.mm ${params.conductor} (${coreLabel}) + ${eccSizeMm2} sq.mm ECC`
      : `${chosenSpec.sizeMm2} sq.mm ${params.conductor} (${coreLabel}) + ${eccSizeMm2} sq.mm ECC`;

  const formulaUsed =
    params.phase === '3-phase'
      ? 'I_z = I_t × K_t × K_g   |   I_b ≤ I_n ≤ I_z   |   ECC: IEC 60364-5-54 Table 54.2\nΔV = √3·I·L·(R·cosφ + X·sinφ)/1000'
      : 'I_z = I_t × K_t × K_g   |   I_b ≤ I_n ≤ I_z   |   ECC: IEC 60364-5-54 Table 54.2\nΔV = 2·I·L·(R·cosφ + X·sinφ)/1000';

  const steps = [
    `1. Load Current Ib = ${loadCurrent} A → With 1.25× Typical Spare Factor = ${designCurrent125} A → Breaker In = ${recommendedBreakerAmps} A`,
    `2. Cable Derating (IEC 60364-5-52): Kt (${safeKt}) × Kg (${safeKg}) = ${deratingTotal} → Iz = It (${rawAmpacity} A${runs > 1 ? ` × ${runs}` : ''}) × ${deratingTotal} = ${selectedAmpacity} A`,
    `3. Coordination Check (IEC 60364-4-43): Ib (${loadCurrent} A) ≤ In (${recommendedBreakerAmps} A) ≤ Iz (${selectedAmpacity} A) → ${coordinationPass ? 'PASS' : 'FAIL'}`,
    ...(minRuleApplied ? [`4. Minimum Circuit Guidance Applied: ${minRuleApplied}`] : []),
    ...(upsizedForVDrop
      ? [`Voltage Drop > ${maxDrop}% → Safely upsized to ${chosenSpec.sizeMm2} sq.mm ${params.conductor}`]
      : []),
    `Voltage Drop over ${params.lengthMeters} m: ΔV = ${drop.dv} V (${drop.pct}% of ${params.voltage}V) → ${voltageDropPass ? `PASS (≤ ${maxDrop}%)` : `FAIL (> ${maxDrop}%)`}`,
    `ECC (IEC 60364-5-54 Table 54.2: S≤16→S, 16<S≤35→16, S>35→S/2) → ${eccSizeMm2} sq.mm Cu PVC (Green/Green-Yellow)`,
  ];

  const recommendationEn = voltageDropPass
    ? `Use ${cableDesignation} (Derated capacity Iz = ${selectedAmpacity} A ≥ In = ${recommendedBreakerAmps} A → ${coordinationPass ? 'PASS' : 'FAIL'}). Voltage drop is ${drop.pct}% (PASS). Verify final ampacity from BRB / BBS / Paradise datasheet.`
    : `WARNING: Voltage drop is ${drop.pct}% (> ${maxDrop}%). Use parallel runs or shorten the feeder distance. Verify from BRB / BBS / Paradise datasheet.`;

  const recommendationBn = voltageDropPass
    ? `${cableDesignation} ব্যবহার করুন (নিরাপদ ক্যাপাসিটি ${selectedAmpacity}A ≥ ${recommendedBreakerAmps}A ব্রেকার)। ভোল্টেজ ড্রপ ${drop.pct}%। চূড়ান্ত ডিজাইনে BRB, BBS বা Paradise ক্যাবলের ডেটাশিট যাচাই করুন।`
    : `সতর্কতা! ভোল্টেজ ড্রপ ${drop.pct}% যা ৫% এর বেশি। বড় ক্যাবল বা প্যারালাল রান ব্যবহার করুন।`;

  return {
    loadCurrent,
    designCurrent125,
    recommendedBreakerAmps,
    deratingTotal,
    requiredAmpacity,
    recommendedSizeMm2: chosenSpec.sizeMm2,
    eccSizeMm2,
    parallelRuns: runs,
    selectedAmpacity,
    voltageDropV: drop.dv,
    voltageDropPercent: drop.pct,
    voltageDropPass,
    upsizedForVDrop,
    minRuleApplied,
    cableDesignation,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 4. CIRCUIT BREAKER SIZING
// ============================================================
export type BreakerMode = 'general' | 'ac' | 'motor' | 'main';

export interface BreakerSizingResult {
  loadCurrent: number;
  safetyFactor: number;
  minBreakerAmps: number;
  recommendedRating: number;
  breakerType: 'MCB' | 'MCCB' | 'ACB';
  poles: 'SP' | 'DP' | 'TP' | 'TPN';
  tripCurve: 'B' | 'C' | 'D';
  rccbSuggestion: string;
  fullSpec: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateBreakerSizing(params: {
  mode: BreakerMode;
  loadCurrent: number;
  phase: PhaseType;
  safetyMarginPercent?: number;
  loadType?: 'resistive' | 'inductive' | 'heavy_motor';
}): BreakerSizingResult {
  const defaultMargin =
    params.mode === 'motor' ? 150 : params.mode === 'ac' ? 135 : 125;
  const factor = (params.safetyMarginPercent ?? defaultMargin) / 100;
  const minBreakerAmps = round2(params.loadCurrent * factor);
  const recommendedRating = nextStandardRating(minBreakerAmps, STANDARD_BREAKER_RATINGS);

  const breakerType: 'MCB' | 'MCCB' | 'ACB' =
    recommendedRating <= 63 ? 'MCB' : recommendedRating <= 800 ? 'MCCB' : 'ACB';

  let poles: 'SP' | 'DP' | 'TP' | 'TPN';
  if (params.phase === '1-phase') {
    poles = params.mode === 'main' || params.mode === 'ac' ? 'DP' : 'SP';
  } else {
    poles = params.mode === 'motor' ? 'TP' : 'TPN';
  }

  let tripCurve: 'B' | 'C' | 'D' = 'C';
  if (params.mode === 'motor' || params.loadType === 'heavy_motor') {
    tripCurve = 'D';
  } else if (params.mode === 'ac' || params.loadType === 'inductive' || params.mode === 'main') {
    tripCurve = 'C';
  } else if (params.loadType === 'resistive') {
    tripCurve = 'B';
  }

  const rccbAmps = nextStandardRating(recommendedRating, [25, 40, 63, 100]);
  const rccbSuggestion =
    params.mode === 'motor'
      ? `300mA Industrial ELCB/RCCB (${rccbAmps}A 4P) for equipment & fire safety`
      : `${rccbAmps}A ${params.phase === '3-phase' ? '4-Pole' : '2-Pole'} 30mA RCCB / RCBO (Human Shock Protection)`;

  const fullSpec = `${recommendedRating}A ${poles} ${breakerType}${breakerType === 'MCB' ? ` (Type ${tripCurve})` : ' (Overload + Short-Circuit)'}`;

  const formulaUsed = `I_breaker = Next Standard Rating ≥ I_load × ${factor} (${round2(factor * 100)}%)`;

  const steps = [
    `1. Load Current I_load = ${params.loadCurrent} A (${params.phase}, Mode: ${params.mode.toUpperCase()})`,
    `2. Apply Typical Practice Spare / Safety Factor (${round2(factor * 100)}%, verify from BNBC 2020 / project spec) → ${params.loadCurrent} × ${factor} = ${minBreakerAmps} A`,
    `3. Select next standard rating from 6A–1600A table → ${recommendedRating} A`,
    `4. Device Family: ${recommendedRating <= 63 ? '≤ 63A → MCB' : recommendedRating <= 800 ? '80A–800A → MCCB' : '> 800A → ACB'}`,
    `5. Pole Config: ${poles} | Curve: Type ${tripCurve} (Lighting=B, AC/Mixed=C, Heavy Motor=D). Enforce IEC 60364-4-43 coordination: Ib ≤ In (${recommendedRating} A) ≤ Iz!`,
  ];

  const recommendationEn = `Install ${fullSpec}. Ensure feeder cable capacity ≥ ${recommendedRating} A, keep spare DB ways, label circuits clearly, and pair domestic final circuits with ${rccbSuggestion}.`;
  const recommendationBn = `সঠিক সুরক্ষার জন্য ${fullSpec} ব্যবহার করুন। ক্যাবলের ক্যাপাসিটি অবশ্যই ${recommendedRating}A বা তার বেশি হতে হবে এবং বাসার ফাইনাল সার্কিটে ৩০mA RCCB/RCBO লাগান।`;

  return {
    loadCurrent: params.loadCurrent,
    safetyFactor: factor,
    minBreakerAmps,
    recommendedRating,
    breakerType,
    poles,
    tripCurve,
    rccbSuggestion,
    fullSpec,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 5. SUBSTATION DESIGN (11kV / 400V — Enforces ≤ 80% Continuous Loading Rule!)
// ============================================================
export interface SubstationResult {
  maxDemandKW: number;
  maxDemandKVA: number;
  requiredWith20Margin: number;
  requiredWith25Margin: number;
  selectedTransformerKVA: number;
  continuousLoadingPercent: number;
  htCurrent11kV: number;
  ltCurrent400V: number;
  vcbRating: string;
  ctRatioHT: string;
  ptSpecHT: string;
  ctRatioLT: string;
  lightningArrester: string;
  acbMainRating: number;
  acbSpec: string;
  cuBusbarSpec: string;
  alBusbarSpec: string;
  pfiBankKVAR: number;
  generatorKVA: number;
  earthingNote: string;
  roomSafetyNote: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateSubstation(params: {
  maxDemandKW: number;
  powerFactor: number;
  marginPercent: 20 | 25;
  htVoltageKV?: number;
  ltVoltageV?: number;
}): SubstationResult {
  const htKV = params.htVoltageKV ?? 11;
  const vHT = htKV * 1000;
  const vLT = params.ltVoltageV ?? 415;
  const ltKVLabel = (vLT / 1000).toFixed(3).replace(/0$/, '');
  const maxDemandKVA = round2(params.maxDemandKW / params.powerFactor);
  const requiredWith20Margin = round2(maxDemandKVA * 1.2);
  // Configurable 80% loading criterion: kVA_tx >= maxDemandKVA / 0.80 = maxDemandKVA * 1.25
  const requiredWith25Margin = round2(maxDemandKVA / 0.8);

  const requestedKVA = params.marginPercent === 25 ? requiredWith25Margin : requiredWith20Margin;
  let selectedTransformerKVA = nextStandardRating(requestedKVA, STANDARD_TRANSFORMER_KVA);
  let continuousLoadingPercent = round2((maxDemandKVA / selectedTransformerKVA) * 100);

  if (continuousLoadingPercent > 80) {
    const nextBigger = STANDARD_TRANSFORMER_KVA.find((s) => s > selectedTransformerKVA);
    if (nextBigger) {
      selectedTransformerKVA = nextBigger;
      continuousLoadingPercent = round2((maxDemandKVA / selectedTransformerKVA) * 100);
    }
  }

  const htCurrent11kV = round2((selectedTransformerKVA * 1000) / (SQRT3 * vHT));
  const ltCurrent400V = round2((selectedTransformerKVA * 1000) / (SQRT3 * vLT));

  const vcbRating =
    selectedTransformerKVA <= 630
      ? `${htKV}kV, 630A, 25kA VCB (Preliminary — verify utility fault level)`
      : `${htKV}kV, 630A/1250A, 25kA Motorized VCB Panel (Preliminary — verify utility fault level)`;

  const htCtPrimary = nextStandardRating(htCurrent11kV * 1.35, [20, 30, 40, 50, 60, 75, 100, 150, 200, 300]);
  const ctRatioHT = `${htCtPrimary}/5A, 15VA, Dual-Core Class 0.5 / 5P10 (${htKV}kV)`;
  const ptSpecHT = `${htKV}kV/√3 to 110V/√3, 50VA, Class 0.5 Potential Transformer (PT)`;

  const ltCtPrimary = nextStandardRating(ltCurrent400V * 1.15, [200, 300, 400, 500, 600, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000]);
  const ctRatioLT = `${ltCtPrimary}/5A, 15VA, Class 0.5 (LT Metering & APFC)`;

  const lightningArrester = '12kV Rated (9–10.2kV MCOV), 10kA Station-Class ZnO Lightning Arrester (3 Nos)';

  const acbMainRating = nextStandardRating(ltCurrent400V * 1.25, [200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000]);
  const acbTripIr = Math.min(acbMainRating, Math.ceil(ltCurrent400V / 10) * 10);
  const acbSpec =
    acbMainRating <= 630
      ? `${acbMainRating}A Frame (Ir ≈ ${acbTripIr}A), 4-Pole MCCB/ACB (Icu 50kA)`
      : `${acbMainRating}A Frame (Ir ≈ ${acbTripIr}A), 4-Pole Draw-out ACB (Icu 50–65kA, Microprocessor LSIG)`;

  const cuAreaMm2 = Math.ceil(acbMainRating / 1.2 / 10) * 10;
  const alAreaMm2 = Math.ceil(acbMainRating / 0.8 / 10) * 10;
  const cuBusbarSpec =
    cuAreaMm2 <= 300
      ? `1 × (30×10mm) = 300 mm² Electrolytic Cu (verify DIN/IEC temp rise)`
      : cuAreaMm2 <= 600
      ? `1 × (60×10mm) = 600 mm² Electrolytic Cu (verify DIN/IEC temp rise)`
      : cuAreaMm2 <= 1000
      ? `2 × (50×10mm) = 1000 mm² Electrolytic Cu (verify DIN/IEC temp rise)`
      : `${Math.ceil(cuAreaMm2 / 1000)} × (100×10mm) Electrolytic Cu (${cuAreaMm2} mm² prelim)`;

  const alBusbarSpec =
    alAreaMm2 <= 400
      ? `1 × (40×10mm) = 400 mm² EC Grade Al (verify DIN/IEC temp rise)`
      : alAreaMm2 <= 800
      ? `1 × (80×10mm) = 800 mm² EC Grade Al (verify DIN/IEC temp rise)`
      : `${Math.ceil(alAreaMm2 / 800)} × (80×10mm) EC Grade Al (${alAreaMm2} mm² prelim)`;

  const rawPfiKvar = Math.max(
    0,
    params.maxDemandKW * (Math.tan(Math.acos(params.powerFactor)) - Math.tan(Math.acos(0.98)))
  );
  const pfiBankKVAR = rawPfiKvar > 0 ? nextStandardRating(rawPfiKvar, STANDARD_PFI_KVAR) : 0;

  // Generator sized with 1.25 safety (≤ 80% load)
  const generatorKVA = nextStandardRating(maxDemandKVA * 1.25, STANDARD_GENERATOR_KVA);

  const earthingNote =
    'Dedicated Earth Grid targeting ≤ 1.0 Ω (project/utility target — verify by soil resistivity & fall-of-potential test): Transformer Neutral, Transformer Body, HT/LT Panels, LA & Generator earth systems.';

  const roomSafetyNote =
    'Substation Room: Proper ventilation, fire safety equipment, oil soak pit/drainage (for ONAN oil-cooled Tx), safety clearance, danger signs, restricted authorized access. Verify exact sanction & equipment specs with DESCO / DPDC / NESCO / BREB / WZPDCL.';

  const formulaUsed = `kVA_tx = MD_kVA / 0.80  |  I_HT = (kVA×1000)/(√3×${vHT})  |  I_LT = (kVA×1000)/(√3×${vLT})  |  Qc = kW×(tan φ1 − tan φ2)`;

  const steps = [
    `1. Maximum Demand Apparent Power = ${params.maxDemandKW} kW / ${params.powerFactor} = ${maxDemandKVA} kVA`,
    `2. 80% Transformer Loading Criterion (Configurable): Min Transformer kVA = ${maxDemandKVA} / 0.80 = ${requiredWith25Margin} kVA (+20% ref = ${requiredWith20Margin} kVA)`,
    `3. Selected Standard Transformer = ${selectedTransformerKVA} kVA (${htKV}/${ltKVLabel} kV, Dyn11, ONAN) → Operating Load = ${continuousLoadingPercent}%`,
    `4. HT Full Load Current (${htKV}kV) = (${selectedTransformerKVA} × 1000) / (√3 × ${vHT}) = ${htCurrent11kV} A`,
    `5. LT Full Load Current (${vLT}V) = (${selectedTransformerKVA} × 1000) / (√3 × ${vLT}) = ${ltCurrent400V} A`,
    `6. LT Main ACB = ${acbMainRating}A Frame (Ir ≈ ${acbTripIr}A) | Dynamic APFC Bank (PF ${params.powerFactor} → 0.98, req ${round2(rawPfiKvar)} kVAr) → ${pfiBankKVAR} kVAR`,
    `7. Standby Generator (Preliminary reference @ 0.8 PF, ATS interlock) → ${generatorKVA} kVA`,
  ];

  const recommendationEn = `Preliminary Selection: ${selectedTransformerKVA} kVA (${htKV}/${ltKVLabel} kV, Dyn11, ONAN) transformer (${continuousLoadingPercent}% loaded), HT Panel (VCB + ${htCtPrimary}/5A CT + PT + LA), ${acbMainRating}A Frame (Ir ≈ ${acbTripIr}A) LT ACB, and ${pfiBankKVAR} kVAR APFC panel. Final equipment ratings require utility (DESCO/DPDC/NESCO/BREB/WZPDCL) and licensed engineer verification.`;
  const recommendationBn = `প্রাথমিক ডিজাইন: ${selectedTransformerKVA} kVA (${htKV}/${ltKVLabel} kV, লোডিং ${continuousLoadingPercent}%) ট্রান্সফরমার, HT প্যানেল (VCB, ${htCtPrimary}/5A CT, PT, LA), ${acbMainRating}A ফ্রেম (Ir ≈ ${acbTripIr}A) ACB এবং ${pfiBankKVAR} kVAR APFC প্যানেল। চূড়ান্ত অনুমোদনের আগে সংশ্লিষ্ট বিতরণ কোম্পানি ও অনুমোদিত প্রকৌশলীর মাধ্যমে যাচাই করুন।`;

  return {
    maxDemandKW: params.maxDemandKW,
    maxDemandKVA,
    requiredWith20Margin,
    requiredWith25Margin,
    selectedTransformerKVA,
    continuousLoadingPercent,
    htCurrent11kV,
    ltCurrent400V,
    vcbRating,
    ctRatioHT,
    ptSpecHT,
    ctRatioLT,
    lightningArrester,
    acbMainRating,
    acbSpec,
    cuBusbarSpec,
    alBusbarSpec,
    pfiBankKVAR,
    generatorKVA,
    earthingNote,
    roomSafetyNote,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 6. PFI CALCULATION
// ============================================================
export interface PfiResult {
  requiredKVAR: number;
  standardBankKVAR: number;
  capacitorSteps: number[];
  stepsLabel: string;
  kvaBefore: number;
  kvaAfter: number;
  kvaSaved: number;
  currentBefore: number;
  currentAfter: number;
  currentReductionPercent: number;
  tanPhi1: number;
  tanPhi2: number;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function buildCapacitorSteps(bankKvar: number): number[] {
  const presetSteps: Record<number, number[]> = {
    5: [2.5, 2.5],
    10: [2.5, 2.5, 5],
    15: [2.5, 2.5, 5, 5],
    20: [5, 5, 10],
    25: [5, 10, 10],
    30: [5, 5, 10, 10],
    40: [5, 5, 10, 20],
    50: [5, 10, 10, 25],
    60: [5, 5, 10, 15, 25],
    75: [5, 10, 10, 25, 25],
    100: [5, 10, 10, 25, 25, 25],
    125: [5, 10, 10, 25, 25, 25, 25],
    150: [5, 10, 10, 25, 25, 25, 50],
    175: [5, 10, 10, 25, 25, 50, 50],
    200: [5, 10, 10, 25, 50, 50, 50],
    250: [5, 10, 10, 25, 50, 50, 50, 50],
    300: [10, 15, 25, 50, 50, 50, 50, 50],
    350: [10, 15, 25, 50, 50, 50, 50, 50, 50],
    400: [10, 15, 25, 50, 50, 50, 50, 50, 50, 50],
    500: [10, 15, 25, 50, 50, 50, 50, 50, 50, 50, 50, 50],
  };
  if (presetSteps[bankKvar]) return presetSteps[bankKvar];

  const units = [50, 25, 10, 5, 2.5];
  const result: number[] = [];
  let rem = bankKvar;
  if (rem >= 25) {
    result.push(5, 10, 10);
    rem -= 25;
  }
  for (const u of units) {
    while (rem >= u - 0.01) {
      result.push(u);
      rem = round2(rem - u);
    }
  }
  return result.sort((a, b) => a - b);
}

export function calculatePFI(params: {
  loadKW: number;
  existingPF: number;
  targetPF: number;
  voltage?: number;
  phase?: PhaseType;
}): PfiResult {
  const v = params.voltage ?? 400;
  const phase = params.phase ?? '3-phase';
  const mult = phase === '3-phase' ? SQRT3 : 1;

  const phi1 = Math.acos(params.existingPF);
  const phi2 = Math.acos(params.targetPF);
  const rawTanPhi1 = Math.tan(phi1);
  const rawTanPhi2 = Math.tan(phi2);
  const tanPhi1 = round3(rawTanPhi1);
  const tanPhi2 = round3(rawTanPhi2);

  const rawRequiredKVAR = Math.max(0, params.loadKW * (rawTanPhi1 - rawTanPhi2));
  const requiredKVAR = round2(rawRequiredKVAR);
  const standardBankKVAR = rawRequiredKVAR > 0 ? nextStandardRating(rawRequiredKVAR, STANDARD_PFI_KVAR) : 0;
  const capacitorSteps = standardBankKVAR > 0 ? buildCapacitorSteps(standardBankKVAR) : [];
  const stepsLabel = capacitorSteps.length > 0 ? `${capacitorSteps.join(' + ')} kVAR` : 'No Bank Required';

  const rawKvaBefore = params.loadKW / params.existingPF;
  const rawKvaAfter = params.loadKW / params.targetPF;
  const kvaBefore = round2(rawKvaBefore);
  const kvaAfter = round2(rawKvaAfter);
  const kvaSaved = round2(rawKvaBefore - rawKvaAfter);

  const rawCurrentBefore = (rawKvaBefore * 1000) / (mult * v);
  const rawCurrentAfter = (rawKvaAfter * 1000) / (mult * v);
  const currentBefore = round2(rawCurrentBefore);
  const currentAfter = round2(rawCurrentAfter);
  const currentReductionPercent =
    rawCurrentBefore > 0 ? round2(((rawCurrentBefore - rawCurrentAfter) / rawCurrentBefore) * 100) : 0;

  const formulaUsed = 'kVAR = kW × [tan(cos⁻¹ PF₁) − tan(cos⁻¹ PF₂)]';
  const steps = [
    `1. Existing PF₁ = ${params.existingPF} → φ₁ = ${round2((phi1 * 180) / Math.PI)}° → tan(φ₁) = ${tanPhi1}`,
    `2. Target PF₂ = ${params.targetPF} → φ₂ = ${round2((phi2 * 180) / Math.PI)}° → tan(φ₂) = ${tanPhi2}`,
    `3. Required kVAR = ${params.loadKW} × (${tanPhi1} − ${tanPhi2}) = ${requiredKVAR} kVAR`,
    `4. Standard PFI Capacitor Bank = ${standardBankKVAR} kVAR (${capacitorSteps.length} steps: ${stepsLabel})`,
    `5. Apparent Power Reduction: ${kvaBefore} kVA → ${kvaAfter} kVA (Saved ${kvaSaved} kVA)`,
    `6. Line Current Reduction (${v}V): ${currentBefore} A → ${currentAfter} A (${currentReductionPercent}% less current)`,
  ];

  const recommendationEn = `Install a ${standardBankKVAR} kVAR automatic PFI panel (${stepsLabel}) with a ${capacitorSteps.length <= 6 ? '6-stage' : '12-stage'} PFI relay. DESCO/DPDC require PF ≥ 0.95 to avoid surcharges — targeting 0.98 frees ${kvaSaved} kVA capacity.`;
  const recommendationBn = `${standardBankKVAR} kVAR অটোমেটিক PFI প্যানেল (${stepsLabel}) স্থাপন করুন। বাংলাদেশে PF ০.৯৫ এর নিচে নামলে জরিমানা আসে; ০.৯৮ রাখলে জরিমানা এড়ানো যায় এবং ${kvaSaved} kVA ক্যাপাসিটি বাঁচে।`;

  return {
    requiredKVAR,
    standardBankKVAR,
    capacitorSteps,
    stepsLabel,
    kvaBefore,
    kvaAfter,
    kvaSaved,
    currentBefore,
    currentAfter,
    currentReductionPercent,
    tanPhi1,
    tanPhi2,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 7. MOTOR CALCULATION
// ============================================================
export interface MotorResult {
  powerKW: number;
  powerHP: number;
  flcAmps: number;
  starterType: 'DOL Starter' | 'Star-Delta Starter' | 'Soft Starter / VFD';
  startingCurrentDOL: number;
  startingCurrentSelected: number;
  overloadSettingMin: number;
  overloadSettingMax: number;
  mccbRating: number;
  cableSizeMm2: number;
  eccSizeMm2: number;
  cableSpec: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateMotor(params: {
  unit: 'HP' | 'kW';
  rating: number;
  phase: PhaseType;
  voltage: number;
  efficiency: number;
  pf: number;
}): MotorResult {
  const powerKW = params.unit === 'HP' ? round3(params.rating * 0.746) : round3(params.rating);
  const powerHP = params.unit === 'HP' ? round2(params.rating) : round2(params.rating / 0.746);
  const mult = params.phase === '3-phase' ? SQRT3 : 1;

  const flcAmps = round2((powerKW * 1000) / (mult * params.voltage * params.pf * params.efficiency));
  const startingCurrentDOL = round2(flcAmps * 6.5);

  let starterType: 'DOL Starter' | 'Star-Delta Starter' | 'Soft Starter / VFD';
  let startingCurrentSelected: number;
  if (params.phase === '1-phase' || powerHP <= 5) {
    starterType = 'DOL Starter';
    startingCurrentSelected = startingCurrentDOL;
  } else if (powerHP <= 30) {
    starterType = 'Star-Delta Starter';
    startingCurrentSelected = round2(flcAmps * 2.2);
  } else {
    starterType = 'Soft Starter / VFD';
    startingCurrentSelected = round2(flcAmps * 2.5);
  }

  const overloadSettingMin = round2(flcAmps * 0.95);
  const overloadSettingMax = round2(flcAmps * 1.05);
  const mccbRating = nextStandardRating(flcAmps * 1.5, STANDARD_BREAKER_RATINGS);

  // BNBC coordination: Cable ampacity >= 1.25× FLC (and verify short-circuit coordination with MCCB)
  const cableChoice = selectCableByAmpacity(Math.max(flcAmps * 1.25, mccbRating * 0.85), 'Cu', 0.94);
  const eccSizeMm2 = computeEccSizeMm2(cableChoice.spec.sizeMm2);
  const cableSpec = `${cableChoice.runs > 1 ? `${cableChoice.runs}×` : ''}${cableChoice.spec.sizeMm2} sq.mm Cu (${params.phase === '3-phase' ? '3-Core' : '2-Core'}) + ${eccSizeMm2} sq.mm ECC`;

  const formulaUsed = `I_FL = (P_kW × 1000) / (${params.phase === '3-phase' ? '√3 × ' : ''}V × PF × η)`;
  const steps = [
    `1. Motor Shaft Power = ${powerHP} HP = ${powerKW} kW`,
    `2. Full Load Current I_FL = (${powerKW} × 1000) / (${params.phase === '3-phase' ? '1.732 × ' : ''}${params.voltage} × ${params.pf} × ${params.efficiency}) = ${flcAmps} A`,
    `3. DOL Starting Current (≈ 6.5 × I_FL) = ${startingCurrentDOL} A`,
    `4. Recommended Starter (${powerHP} HP): ${starterType} → Reduced Starting Current ≈ ${startingCurrentSelected} A`,
    `5. Thermal Overload Relay Setting = 100%–105% of FLC = ${overloadSettingMin} A – ${overloadSettingMax} A`,
    `6. Motor Breaker (1.5 × FLC) = ${round2(flcAmps * 1.5)} A → Select ${mccbRating} A ${mccbRating <= 63 ? 'Type-D MCB' : 'MCCB'}`,
    `7. Feeder Cable + ECC (≥ ½ phase, min 1.5 sq.mm) → ${cableSpec}`,
  ];

  const recommendationEn = `Use a ${starterType} with ${mccbRating}A motor-duty breaker, overload set at ${flcAmps}A, and ${cableSpec}. Earth the motor metal frame directly to the main earthing bar.`;
  const recommendationBn = `${powerHP} HP মোটরের জন্য ${starterType}, ${mccbRating}A মোটর-ডিউটি ব্রেকার এবং ${cableSpec} ক্যাবল ব্যবহার করুন। মোটরের মেটাল বডি অবশ্যই আর্থিং করুন।`;

  return {
    powerKW,
    powerHP,
    flcAmps,
    starterType,
    startingCurrentDOL,
    startingCurrentSelected,
    overloadSettingMin,
    overloadSettingMax,
    mccbRating,
    cableSizeMm2: cableChoice.spec.sizeMm2,
    eccSizeMm2,
    cableSpec,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 8. GENERATOR SIZING (Enforces 1.25 Safety & ≤ 80% Continuous Loading + ATS Interlock)
// ============================================================
export interface GeneratorResult {
  runningKW: number;
  startingPeakKW: number;
  requiredKWWithMargin: number;
  requiredKVA: number;
  standardGeneratorKVA: number;
  ratedOutputKW: number;
  continuousLoadingPercent: number;
  fuel75LoadLph: number;
  fuel100LoadLph: number;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateGenerator(params: {
  runningLoadKW: number;
  largestMotorKW: number;
  startingMultiplier: number;
  safetyMarginPercent: number; // default 25% (1.25 safety = ≤ 80% loading)
  genPF?: number;
}): GeneratorResult {
  const genPF = params.genPF ?? 0.8;
  const startingSurgeKW = round2(params.largestMotorKW * Math.max(0, params.startingMultiplier - 1));
  const peakKW = round2(params.runningLoadKW + startingSurgeKW);
  // Enforce at least 1.25 (25% safety -> ≤ 80% continuous loading)
  const effectiveMarginPct = Math.max(params.safetyMarginPercent, 25);
  const marginMult = 1 + effectiveMarginPct / 100;
  const requiredKWWithMargin = round2(peakKW * marginMult);
  const requiredKVA = round2(requiredKWWithMargin / genPF);

  let standardGeneratorKVA = nextStandardRating(requiredKVA, STANDARD_GENERATOR_KVA);
  const runningKVA = round2(params.runningLoadKW / genPF);
  let continuousLoadingPercent = round2((runningKVA / standardGeneratorKVA) * 100);

  if (continuousLoadingPercent > 80) {
    const nextBigger = STANDARD_GENERATOR_KVA.find((s) => s > standardGeneratorKVA);
    if (nextBigger) {
      standardGeneratorKVA = nextBigger;
      continuousLoadingPercent = round2((runningKVA / standardGeneratorKVA) * 100);
    }
  }

  const ratedOutputKW = round2(standardGeneratorKVA * genPF);
  const fuel100LoadLph = round2(ratedOutputKW * 0.27);
  const fuel75LoadLph = round2(ratedOutputKW * 0.75 * 0.28);

  const formulaUsed = 'kVA_gen = [(P_essential + P_motor × (K_start − 1)) × 1.25] / 0.80   (Continuous Load ≤ 80%)';
  const steps = [
    `1. Essential / Running Load = ${params.runningLoadKW} kW (${runningKVA} kVA at 0.8 PF)`,
    `2. Largest Motor / AC Starting Surge = ${params.largestMotorKW} kW × (${params.startingMultiplier} − 1) = ${startingSurgeKW} kW → Peak = ${peakKW} kW`,
    `3. Apply Typical Practice Margin (×${marginMult}, ensuring ≤80% continuous load — verify ISO 8528 / project spec) = ${requiredKWWithMargin} kW`,
    `4. Required Generator kVA = ${requiredKWWithMargin} / ${genPF} = ${requiredKVA} kVA`,
    `5. Selected Standard Diesel Generator = ${standardGeneratorKVA} kVA (${ratedOutputKW} kW) → Running Load = ${continuousLoadingPercent}% (≤ 80% SAFE)`,
    `6. Estimated Diesel Consumption: ~${fuel75LoadLph} L/hr (75% load) | ~${fuel100LoadLph} L/hr (100% load)`,
  ];

  const recommendationEn = `Select a ${standardGeneratorKVA} kVA (0.8 PF, 400V, 50Hz) diesel generator (continuous loading ${continuousLoadingPercent}% ≤ 80%). MANDATORY SAFETY: Install a mechanically & electrically interlocked ATS or changeover switch to prevent generator power from back-feeding into the utility grid line.`;
  const recommendationBn = `${standardGeneratorKVA} kVA ডিজেল জেনারেটর নির্বাচন করুন (কন্টিনিউয়াস লোড ${continuousLoadingPercent}% ≤ ৮০%)। বাধ্যতামূলক নিরাপত্তা: জেনারেটরের পাওয়ার যেন কোনোভাবেই গ্রিড লাইনে ফিরে না যায় (ব্যাক-ফিড), সেজন্য সঠিক ইন্টারলকযুক্ত ATS বা চেঞ্জওভার সুইচ ব্যবহার করুন।`;

  return {
    runningKW: params.runningLoadKW,
    startingPeakKW: peakKW,
    requiredKWWithMargin,
    requiredKVA,
    standardGeneratorKVA,
    ratedOutputKW,
    continuousLoadingPercent,
    fuel75LoadLph,
    fuel100LoadLph,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 9. SOLAR SYSTEM CALCULATION (Transparent — zero hidden factors)
// ============================================================
export interface SolarResult {
  dailyEnergyKWh: number;
  performanceRatio: number;
  batteryEfficiency: number;
  batteryDoD: number;
  usableBackupWh: number;
  grossBatteryWh: number;
  exactBatteryAh: number;
  requiredSolarKWp: number;
  panelCount: number;
  installedKWp: number;
  inverterKVA: number;
  batteryBankAh: number;
  batteryCount200Ah: number;
  mpptRawAmps: number;
  mpptSafetyMargin: number;
  mpptRequiredAmps: number;
  mpptControllerAmps: number;
  roofAreaSqFt: number;
  roofAreaSqM: number;
  netMeteringNote: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateSolar(params: {
  inputMode: 'daily_kwh' | 'monthly_units';
  energyValue: number;
  peakLoadW: number;
  backupLoadW?: number;
  usableBackupWh?: number;
  panelWatt: number;
  sunHours: number;
  performanceRatio?: number;
  systemVoltage: 12 | 24 | 48;
  autonomyHours: number;
  batteryDoD?: number;
  batteryEfficiency?: number;
  mpptSafetyMargin?: number;
}): SolarResult {
  const dailyEnergyKWh =
    params.inputMode === 'monthly_units' ? round2(params.energyValue / 30) : round2(params.energyValue);
  const performanceRatio = Math.min(0.95, Math.max(0.5, params.performanceRatio ?? 0.75));
  const requiredSolarKWp = round2(dailyEnergyKWh / (params.sunHours * performanceRatio));
  const panelCount = Math.max(1, Math.ceil((requiredSolarKWp * 1000) / params.panelWatt));
  const installedKWp = round2((panelCount * params.panelWatt) / 1000);

  const peakKVA = (params.peakLoadW * 1.25) / (1000 * 0.85);
  const inverterKVA = nextStandardRating(Math.max(peakKVA, installedKWp), [
    1, 1.5, 2, 3, 5, 6, 8, 10, 12, 15, 20, 25, 30, 50, 100,
  ]);

  const dod = Math.min(0.95, Math.max(0.2, params.batteryDoD ?? 0.5));
  const batteryEfficiency = Math.min(0.98, Math.max(0.5, params.batteryEfficiency ?? 0.85));
  const effectiveBackupLoadW = params.backupLoadW ?? params.peakLoadW;
  const usableBackupWh = round2(
    params.usableBackupWh !== undefined
      ? params.usableBackupWh
      : effectiveBackupLoadW * params.autonomyHours
  );
  const grossBatteryWh = round2(usableBackupWh / (dod * batteryEfficiency));
  const exactBatteryAh = round2(grossBatteryWh / params.systemVoltage);
  const batteryBankAh = Math.max(1, Math.round(exactBatteryAh));
  const stringsInSeries = params.systemVoltage / 12;
  const parallelStrings = Math.max(1, Math.ceil(batteryBankAh / 200));
  const batteryCount200Ah = stringsInSeries * parallelStrings;

  const mpptSafetyMargin = Math.max(1.0, params.mpptSafetyMargin ?? 1.25);
  const arrayWatts = round2(installedKWp * 1000);
  const mpptRawAmps = round2(arrayWatts / params.systemVoltage);
  const mpptRequiredAmps = round2(mpptRawAmps * mpptSafetyMargin);
  const mpptControllerAmps = nextStandardRating(mpptRequiredAmps, [
    20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300,
  ]);

  const roofAreaSqFt = round2(panelCount * 28);
  const roofAreaSqM = round2(roofAreaSqFt * 0.0929);

  const netMeteringNote =
    installedKWp >= 1
      ? 'Bangladesh SREDA Net Metering Guidelines (2018 / updated): Eligible for 3-phase bi-directional net meter with DESCO/DPDC/BREB/NESCO/BPDB/WZPDCL up to 70% of sanctioned load (grid-tied without battery). Confirm current net-metering capacity cap & inverter certification with local utility.'
      : 'Systems below 1 kWp are typically installed as off-grid or hybrid IPS backup; confirm utility eligibility for net metering.';

  const formulaUsed =
    'kWp = Daily kWh / (PSH × PR)  |  Gross Wh = Usable Wh / (DoD × η)  |  Ah = Gross Wh / V_sys  |  I_MPPT = (Array W / V_sys) × Margin';

  const steps = [
    `1. Daily Energy Demand = ${dailyEnergyKWh} kWh/day, Peak Sun Hours (PSH) = ${params.sunHours} h, Performance Ratio (PR) = ${performanceRatio}`,
    `2. Required Array Size: kWp = ${dailyEnergyKWh} / (${params.sunHours} × ${performanceRatio}) = ${requiredSolarKWp} kWp`,
    `3. Panels (${params.panelWatt} W each): ceil(${round2(requiredSolarKWp * 1000)} / ${params.panelWatt}) = ${panelCount} panels → Installed Array = ${installedKWp} kWp (${arrayWatts} W)`,
    `4. Battery Usable Energy: ${params.usableBackupWh !== undefined ? `${usableBackupWh} Wh (entered directly)` : `${effectiveBackupLoadW} W × ${params.autonomyHours} h = ${usableBackupWh} Wh`}`,
    `5. Battery Gross Energy: Gross Wh = ${usableBackupWh} / (DoD ${dod} × η ${batteryEfficiency}) = ${grossBatteryWh} Wh`,
    `6. Battery Bank Capacity: Ah = ${grossBatteryWh} / ${params.systemVoltage} V = ${exactBatteryAh} Ah → ${batteryBankAh} Ah (${batteryCount200Ah} × 12V 200Ah)`,
    `7. MPPT Charge Controller: I_MPPT = (${arrayWatts} W / ${params.systemVoltage} V) × ${mpptSafetyMargin} margin = ${mpptRawAmps} A × ${mpptSafetyMargin} = ${mpptRequiredAmps} A → Select ${mpptControllerAmps} A (${params.systemVoltage}V)`,
    `8. Inverter Rating: max(1.25 × ${params.peakLoadW}W / 0.85 PF, ${installedKWp} kWp) → ${inverterKVA} kVA | Est. Roof Area ≈ ${roofAreaSqFt} sq.ft (${roofAreaSqM} m²)`,
  ];

  const recommendationEn = `Required PV array is ${requiredSolarKWp} kWp (${panelCount} × ${params.panelWatt}W = ${installedKWp} kWp tilted ~23° South for Bangladesh), ${inverterKVA} kVA inverter, ${batteryBankAh} Ah (${params.systemVoltage}V) battery bank, and ${mpptControllerAmps}A MPPT controller. Typical practice — verify module Voc/Isc & utility SREDA net-metering rules before procurement.`;
  const recommendationBn = `প্রয়োজনীয় সোলার অ্যারে ${requiredSolarKWp} kWp (${panelCount}টি ${params.panelWatt}W প্যানেল = ${installedKWp} kWp, ২৩° দক্ষিণমুখী), ${inverterKVA} kVA ইনভার্টার, ${batteryBankAh} Ah (${params.systemVoltage}V) ব্যাটারি ব্যাংক এবং ${mpptControllerAmps}A MPPT কন্ট্রোলার প্রয়োজন।`;

  return {
    dailyEnergyKWh,
    performanceRatio,
    batteryEfficiency,
    batteryDoD: dod,
    usableBackupWh,
    grossBatteryWh,
    exactBatteryAh,
    requiredSolarKWp,
    panelCount,
    installedKWp,
    inverterKVA,
    batteryBankAh,
    batteryCount200Ah,
    mpptRawAmps,
    mpptSafetyMargin,
    mpptRequiredAmps,
    mpptControllerAmps,
    roofAreaSqFt,
    roofAreaSqM,
    netMeteringNote,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 10. EARTHING & LIGHTNING PROTECTION (BNBC 2020)
// ============================================================
export interface EarthingResult {
  singleRodResistance: number;
  requiredRods: number;
  achievedResistance: number;
  targetResistance: number;
  targetMet: boolean;
  redesignSuggestions: string[];
  recommendedSpacingM: number;
  rodSpec: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateEarthing(params: {
  soilResistivity: number;
  targetResistance: number;
  rodLengthM: number;
  rodDiameterMm: number;
}): EarthingResult {
  const dMeters = params.rodDiameterMm / 1000;
  const L = params.rodLengthM;
  const rho = params.soilResistivity;

  const singleRodResistance = round2((rho / (2 * Math.PI * L)) * (Math.log((4 * L) / dMeters) - 1));

  let requiredRods = 1;
  let achievedResistance = singleRodResistance;
  let lastMutualFactor = 1.0;

  while (achievedResistance > params.targetResistance && requiredRods < 24) {
    requiredRods += 1;
    lastMutualFactor = requiredRods === 2 ? 1.12 : requiredRods <= 4 ? 1.2 : 1.3;
    achievedResistance = round2((singleRodResistance / requiredRods) * lastMutualFactor);
  }

  const targetMet = achievedResistance <= params.targetResistance;
  const recommendedSpacingM = round2(L * 2);
  const rodSpec = targetMet
    ? `${requiredRods} × (${L}m long, ${params.rodDiameterMm}mm Ø Copper/GI Electrode) spaced ≥ ${recommendedSpacingM}m apart`
    : `Target ≤ ${params.targetResistance} Ω NOT achievable with ≤ 24 standard ${L}m rods (best = ${achievedResistance} Ω) — Redesign required`;

  const redesignSuggestions = targetMet
    ? []
    : [
        `Use deeper driven electrodes (e.g. 6 m – 12 m deep bore earthing) to reach lower-resistivity moist soil layers.`,
        `Apply chemical/backfill enhancement (bentonite, conductive concrete / Marconite, or salt-charcoal pit treatment) to reduce effective soil resistivity ρ.`,
        `Design an interconnected horizontal earthing mesh / counterpoise grid (IEEE Std 80 / BS 7430) with copper strip/conductor.`,
        `Perform a site 4-pin Wenner soil resistivity survey to verify actual soil layers before construction.`,
      ];

  const formulaUsed = 'R₁ = (ρ / 2πL) × [ln(4L / d) − 1]   |   R_total ≈ (R₁ / n) × F_mutual';
  const steps = [
    `1. Given: Soil Resistivity ρ = ${rho} Ω·m, Target R ≤ ${params.targetResistance} Ω, Rod L = ${L} m, Ø = ${params.rodDiameterMm} mm`,
    `2. Single Rod Resistance: R₁ = (${rho} / (2π × ${L})) × [ln(${round2((4 * L) / dMeters)}) − 1] = ${singleRodResistance} Ω`,
    `3. Parallel Rods Evaluated: n = ${requiredRods}, Mutual Factor F = ${lastMutualFactor} → R_total = (${singleRodResistance} / ${requiredRods}) × ${lastMutualFactor} = ${achievedResistance} Ω`,
    targetMet
      ? `4. Target Check: ${achievedResistance} Ω ≤ ${params.targetResistance} Ω → PRELIMINARY TARGET MET (minimum spacing ${recommendedSpacingM} m; verify with 3-point earth tester)`
      : `4. Target Check: ${achievedResistance} Ω > ${params.targetResistance} Ω even at 24 rods → TARGET NOT MET — REDESIGN REQUIRED (do NOT build 24 shallow rods).`,
  ];

  const recommendationEn = targetMet
    ? `PRELIMINARY ESTIMATE: Construct ${rodSpec} with watering & inspection chamber. Typical Bangladesh targets (verify from BNBC 2020 Part 8 Ch. 1): Substation ≤ 1 Ω, Building < 5 Ω, LPS < 10 Ω. Final resistance MUST be verified by 3-point earth tester measurement.`
    : `TARGET NOT MET — REDESIGN REQUIRED: Even 24 parallel ${L} m rods in ${rho} Ω·m soil achieve only ${achievedResistance} Ω (exceeds ${params.targetResistance} Ω target). Do NOT construct 24 shallow rods — redesign using deep bore electrodes, bentonite/conductive backfill, or an IEEE 80 earthing grid.`;
  const recommendationBn = targetMet
    ? `প্রাথমিক হিসাব: টার্গেট (≤ ${params.targetResistance} Ω) পেতে কমপক্ষে ${requiredRods}টি আর্থিং পিট (${recommendedSpacingM} মিটার দূরত্বে) নির্মাণ করুন। চূড়ান্ত মান অবশ্যই আর্থ টেস্টার দিয়ে পরিমাপ করে নিশ্চিত করতে হবে।`
    : `টার্গেট পূরণ হয়নি — রি-ডিজাইন প্রয়োজন: ${rho} Ω·m মাটিতে ২৪টি ${L} মিটার রড বসিয়েও ${achievedResistance} Ω পাওয়া যাচ্ছে (টার্গেট ≤ ${params.targetResistance} Ω)। গভীর বোর আর্থিং, বেন্টোনাইট/কেমিক্যাল ট্রিটমেন্ট অথবা আর্থিং গ্রিড ডিজাইন করুন।`;

  return {
    singleRodResistance,
    requiredRods,
    achievedResistance,
    targetResistance: params.targetResistance,
    targetMet,
    redesignSuggestions,
    recommendedSpacingM,
    rodSpec,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

export interface LightningResult {
  collectionAreaM2: number;
  annualStrikesNd: number;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Very High';
  lpsRequired: boolean;
  lpsClass: 'Not Mandatory (Optional Class IV)' | 'Class IV' | 'Class III' | 'Class II' | 'Class I';
  rollingSphereRadiusM: number;
  meshSizeM: string;
  downConductors: number;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateLightning(params: {
  lengthM: number;
  widthM: number;
  heightM: number;
  thunderstormDaysTd: number;
  structureFactor: number;
}): LightningResult {
  const { lengthM: L, widthM: W, heightM: H, thunderstormDaysTd: Td, structureFactor } = params;
  const collectionAreaM2 = round2(L * W + 6 * H * (L + W) + 9 * Math.PI * H * H);
  const Ng = round2(0.04 * Math.pow(Td, 1.25));
  const annualStrikesNd = round3(Ng * collectionAreaM2 * 1e-6 * structureFactor);

  let riskLevel: LightningResult['riskLevel'] = 'Low';
  let lpsClass: LightningResult['lpsClass'] = 'Not Mandatory (Optional Class IV)';
  let rollingSphereRadiusM = 60;
  let meshSizeM = '20m × 20m';
  let lpsRequired = false;

  if (annualStrikesNd >= 0.05 || H >= 45) {
    riskLevel = 'Very High';
    lpsClass = 'Class I';
    rollingSphereRadiusM = 20;
    meshSizeM = '5m × 5m';
    lpsRequired = true;
  } else if (annualStrikesNd >= 0.02 || H >= 30) {
    riskLevel = 'High';
    lpsClass = 'Class II';
    rollingSphereRadiusM = 30;
    meshSizeM = '10m × 10m';
    lpsRequired = true;
  } else if (annualStrikesNd >= 0.005 || H >= 15) {
    riskLevel = 'Moderate';
    lpsClass = 'Class III';
    rollingSphereRadiusM = 45;
    meshSizeM = '15m × 15m';
    lpsRequired = true;
  } else if (annualStrikesNd >= 0.001) {
    riskLevel = 'Low';
    lpsClass = 'Class IV';
    rollingSphereRadiusM = 60;
    meshSizeM = '20m × 20m';
    lpsRequired = true;
  }

  const perimeter = 2 * (L + W);
  const downConductorSpacing = lpsClass === 'Class I' ? 10 : lpsClass === 'Class II' ? 15 : 20;
  const downConductors = Math.max(2, Math.ceil(perimeter / downConductorSpacing));

  const formulaUsed = 'A_d = L·W + 6H(L+W) + 9πH²   |   N_g = 0.04·T_d^1.25   |   N_d = N_g × A_d × 10⁻⁶';
  const steps = [
    `1. Building Dimensions: ${L}m × ${W}m × ${H}m (Perimeter = ${perimeter}m)`,
    `2. Equivalent Collection / Coverage Area A_d = ${collectionAreaM2.toLocaleString()} m²`,
    `3. Ground Flash Density N_g (T_d = ${Td} days/yr) = ${Ng} flashes/km²/yr`,
    `4. Expected Strike Frequency N_d = ${annualStrikesNd} strikes/year → Risk: ${riskLevel}`,
    `5. Preliminary LPS Suggestion: ${lpsClass} (Mesh ${meshSizeM}, Rolling Sphere ${rollingSphereRadiusM}m, ${downConductors} Down Conductors, Separate LPS Earth Pit < 10 Ω)`,
  ];

  const recommendationEn = `PRELIMINARY ASSESSMENT (Final design must be done by an LPS specialist per BNBC 2020): ${lpsRequired ? `${lpsClass} LPS required with roof air-termination mesh (${meshSizeM}), ${downConductors} down conductors, and separate earth termination pit (< 10 Ω).` : `Low risk (${annualStrikesNd}/yr), optional Class IV air terminal + SPD suggested.`}`;

  const recommendationBn = `প্রাথমিক মূল্যায়ন (চূড়ান্ত ডিজাইন বিশেষজ্ঞ ইঞ্জিনিয়ার দ্বারা যাচাই করতে হবে): ${lpsRequired ? `${lpsClass} লাইটনিং প্রোটেকশন (ছাদে ${meshSizeM} মেশ, ${downConductors}টি ডাউন কন্ডাক্টর ও আলাদা আর্থ পিট < ১০ ওহম) প্রয়োজন।` : `ঝুঁকি কম, তবে নিরাপদ থাকতে ছাদে এয়ার টার্মিনাল ও SPD ব্যবহার করা ভালো।`}`;

  return {
    collectionAreaM2,
    annualStrikesNd,
    riskLevel,
    lpsRequired,
    lpsClass,
    rollingSphereRadiusM,
    meshSizeM,
    downConductors,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 11. ENERGY & ELECTRICITY BILL BD
// ============================================================
export interface BillApplianceRow {
  id: string;
  name: string;
  watts: number;
  qty: number;
  hoursPerDay: number;
  daysPerMonth: number;
}

export interface BillSlabBreakdown {
  label: string;
  units: number;
  rateBdt: number;
  amountBdt: number;
}

export interface EnergyBillResult {
  totalUnits: number;
  slabBreakdown: BillSlabBreakdown[];
  energyChargeBdt: number;
  demandChargeBdt: number;
  vatBdt: number;
  totalBillBdt: number;
  avgCostPerUnit: number;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateEnergyBill(params: {
  provider: string;
  totalUnits: number;
  sanctionedLoadKW: number;
  demandChargePerKw: number;
  vatPercent: number;
  slabs: TariffSlab[];
  lifelineEnabled?: boolean;
  lifelineMaxUnits?: number;
  lifelineRateBdt?: number;
  meterRentBdt?: number;
}): EnergyBillResult {
  const units = Math.max(0, round2(params.totalUnits));
  const lifelineEnabled = params.lifelineEnabled ?? true;
  const lifelineMax = params.lifelineMaxUnits ?? 50;
  const lifelineRate = params.lifelineRateBdt ?? 4.63;
  const meterRentBdt = Math.max(0, round2(params.meterRentBdt ?? 0));

  const slabBreakdown: BillSlabBreakdown[] = [];
  let energyCharge = 0;

  if (lifelineEnabled && units > 0 && units <= lifelineMax) {
    const amount = round2(units * lifelineRate);
    slabBreakdown.push({
      label: `Lifeline (0 – ${lifelineMax} Units)`,
      units,
      rateBdt: lifelineRate,
      amountBdt: amount,
    });
    energyCharge = amount;
  } else {
    for (const slab of params.slabs) {
      if (units <= slab.minUnit) continue;
      const upper = slab.maxUnit === null ? units : Math.min(units, slab.maxUnit);
      const slabUnits = round2(Math.max(0, upper - slab.minUnit));
      if (slabUnits > 0) {
        const amount = round2(slabUnits * slab.rateBdt);
        slabBreakdown.push({
          label: slab.label,
          units: slabUnits,
          rateBdt: slab.rateBdt,
          amountBdt: amount,
        });
        energyCharge += amount;
      }
    }
  }

  energyCharge = round2(energyCharge);
  const demandChargeBdt = round2(params.sanctionedLoadKW * params.demandChargePerKw);
  const subTotal = energyCharge + demandChargeBdt;
  const vatBdt = round2(subTotal * (params.vatPercent / 100));
  const totalBillBdt = round2(subTotal + vatBdt + meterRentBdt);
  const avgCostPerUnit = units > 0 ? round2(totalBillBdt / units) : 0;

  const formulaUsed = 'Units = (W × Hrs × Days) / 1000  |  Total Bill = Energy + Demand + 5% VAT + Meter Rent';
  const steps = [
    `1. Total Monthly Consumption = ${units} Units (kWh) under ${params.provider} (BERC June 2026 LT-A)`,
    ...slabBreakdown.map((s, idx) => `${idx + 2}. Slab (${s.label}): ${s.units} u × ৳${s.rateBdt} = ৳${s.amountBdt.toFixed(2)}`),
    `Energy Charge Subtotal = ৳${energyCharge.toFixed(2)}`,
    `Demand Charge (Sanctioned ${params.sanctionedLoadKW} kW × ৳${params.demandChargePerKw}/kW) = ৳${demandChargeBdt.toFixed(2)}`,
    `VAT (${params.vatPercent}% on ৳${subTotal.toFixed(2)}) = ৳${vatBdt.toFixed(2)} | Meter Rent = ৳${meterRentBdt.toFixed(2)} → Grand Total = ৳${totalBillBdt.toFixed(2)}`,
  ];

  const recommendationEn = `Average effective rate is ৳${avgCostPerUnit}/unit (BERC LT-A June 2026 billing month; all slab rates & meter rent are editable). Always verify latest tariff orders from ${params.provider} / BERC.`;
  const recommendationBn = `আপনার প্রতি ইউনিট গড় খরচ ৳${avgCostPerUnit} (BERC LT-A জুন ২০২৬ ট্যারিফ; সব রেট এডিটযোগ্য)। সর্বশেষ রেট ${params.provider} / BERC থেকে যাচাই করুন।`;

  return {
    totalUnits: units,
    slabBreakdown,
    energyChargeBdt: energyCharge,
    demandChargeBdt,
    vatBdt,
    totalBillBdt,
    avgCostPerUnit,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}

// ============================================================
// 12. ILLUMINATION / LIGHTING + CEILING FAN SELECTION (BNBC 2020)
// ============================================================
export interface IlluminationResult {
  areaM2: number;
  areaSqFt: number;
  totalLumensRequired: number;
  exactFittings: number;
  recommendedFittings: number;
  totalLightingWatts: number;
  lpdWPerM2: number;
  gridSuggestion: string;
  fanCount: number;
  fanSweepSizeInch: 48 | 52 | 56;
  fanNote: string;
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function calculateIllumination(params: {
  lengthM: number;
  widthM: number;
  heightM: number;
  roomLabel: string;
  targetLux: number;
  lampLumens: number;
  lampWatts: number;
  uf: number;
  mf: number;
  sqFtPerFan?: number; // Editable BD ceiling fan coverage rule (default 150 sq.ft per 56" fan)
}): IlluminationResult {
  const areaM2 = round2(params.lengthM * params.widthM);
  const areaSqFt = round2(areaM2 * 10.7639);
  const totalLumensRequired = round2((params.targetLux * areaM2) / (params.uf * params.mf));
  const exactFittings = round2(totalLumensRequired / params.lampLumens);
  const recommendedFittings = Math.max(1, Math.ceil(exactFittings));
  const totalLightingWatts = round2(recommendedFittings * params.lampWatts);
  const lpdWPerM2 = areaM2 > 0 ? round2(totalLightingWatts / areaM2) : 0;

  // Ceiling fan recommendation (52" / 56" common in BD)
  const coveragePerFan = params.sqFtPerFan ?? 150;
  const fanCount = Math.max(1, Math.ceil(areaSqFt / coveragePerFan));
  const fanSweepSizeInch: 48 | 52 | 56 = areaSqFt < 100 ? 48 : areaSqFt <= 140 ? 52 : 56;
  const fanNote = `${fanCount} × ${fanSweepSizeInch}-inch Ceiling Fan${fanCount > 1 ? 's' : ''} (based on ~${coveragePerFan} sq.ft/fan BD practice)`;

  const aspect = params.lengthM / Math.max(params.widthM, 0.1);
  let bestRows = 1;
  let bestCols = recommendedFittings;
  let bestDiff = Infinity;
  for (let r = 1; r <= recommendedFittings; r++) {
    const c = Math.ceil(recommendedFittings / r);
    const ratio = c / r;
    const diff = Math.abs(ratio - aspect) + (r * c - recommendedFittings) * 0.5;
    if (diff < bestDiff) {
      bestDiff = diff;
      bestRows = r;
      bestCols = c;
    }
  }
  const gridSuggestion = `${bestRows} rows × ${bestCols} columns (${bestRows * bestCols} fixtures for uniform symmetry)`;

  const formulaUsed = 'N_lights = (Required Lux × Area m²) / (Lumen × UF × MF)   |   Fans = ceil(Area sq.ft / Coverage)';
  const steps = [
    `1. Room Area A = ${params.lengthM} m × ${params.widthM} m = ${areaM2} m² (${areaSqFt} sq.ft), Ceiling H = ${params.heightM} m`,
    `2. BNBC Target Illuminance E (${params.roomLabel}) = ${params.targetLux} Lux (Editable — verify from BNBC 2020)`,
    `3. Total Gross Lumens Required = (${params.targetLux} × ${areaM2}) / (${params.uf} × ${params.mf}) = ${totalLumensRequired.toLocaleString()} lm`,
    `4. Number of Fittings N = ${totalLumensRequired.toLocaleString()} / ${params.lampLumens} = ${exactFittings} → Select ${recommendedFittings} fittings (${totalLightingWatts} W total)`,
    `5. Ceiling Fan Estimate (${areaSqFt} sq.ft / ${coveragePerFan} sq.ft) → ${fanNote}`,
  ];

  const recommendationEn = `Install ${recommendedFittings} × ${params.lampWatts}W LED fittings (${gridSuggestion}) and ${fanNote}. Keep lighting wiring ≥ 1.5 sq.mm Cu with dedicated B-curve MCB.`;
  const recommendationBn = `${params.roomLabel}-এ ${params.targetLux} Lux আলোর জন্য ${recommendedFittings}টি ${params.lampWatts}W এলইডি লাইট এবং বাতাসের জন্য ${fanCount}টি ${fanSweepSizeInch} ইঞ্চি সিলিং ফ্যান ব্যবহার করুন। লাইটিং সার্কিটে কমপক্ষে ১.৫ sq.mm কপার তার ও B-Curve MCB লাগান।`;

  return {
    areaM2,
    areaSqFt,
    totalLumensRequired,
    exactFittings,
    recommendedFittings,
    totalLightingWatts,
    lpdWPerM2,
    gridSuggestion,
    fanCount,
    fanSweepSizeInch,
    fanNote,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}
