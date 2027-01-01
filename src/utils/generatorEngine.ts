import { STANDARD_BREAKER_RATINGS, STANDARD_GENERATOR_KVA } from '../data/bnbcData';
import { nextStandardRating, round2, round3, SQRT3 } from './calculations';

export type MotorStartingMethod =
  | 'Non-Motor'
  | 'DOL'
  | 'Star-Delta'
  | 'Soft Starter'
  | 'VFD';

export type GeneratorLoadPriority = 'Essential' | 'Non-Essential';

export interface GeneratorLoadItem {
  id: string;
  name: string;
  powerValue: number;
  powerUnit: 'kW' | 'kVA';
  pf: number;
  qty: number;
  startingMethod: MotorStartingMethod;
  lockedRotorMultiplier: number; // default: DOL 6.0, Star-Delta 2.2, Soft Starter 3.0, VFD 1.3, Non-Motor 1.0
  startingPF: number; // default: DOL/Y-D 0.35, Soft Starter 0.45, VFD 0.85, Non-Motor = pf
  priority: GeneratorLoadPriority;
  loadStep: number; // 1, 2, 3... sequential pickup step
  demandFactor: number; // 0.1 - 1.0
}

export interface GeneratorFuelCurveConfig {
  mode: 'generic_estimate' | 'manufacturer_curve';
  manufacturerLabel?: string;
  // Litres per kWh (or L/hr per rated kW at load point) — editable by engineer
  // Typical diesel genset approx: 0.27 L/kWh at 75-100%, 0.31 at 50%, 0.40 at 25%
  sfcAt25PctLPerKwh: number;
  sfcAt50PctLPerKwh: number;
  sfcAt75PctLPerKwh: number;
  sfcAt100PctLPerKwh: number;
}

export const DEFAULT_FUEL_CURVE: GeneratorFuelCurveConfig = {
  mode: 'generic_estimate',
  manufacturerLabel: 'Generic Diesel Estimate (Verify Perkins / Cummins / CAT Datasheet)',
  sfcAt25PctLPerKwh: 0.38,
  sfcAt50PctLPerKwh: 0.30,
  sfcAt75PctLPerKwh: 0.27,
  sfcAt100PctLPerKwh: 0.26,
};

export const STARTER_DEFAULTS: Record<
  MotorStartingMethod,
  { lrcMultiplier: number; startingPF: number; label: string; note: string }
> = {
  'Non-Motor': {
    lrcMultiplier: 1.0,
    startingPF: 0.85,
    label: 'Non-Motor (Lighting / AC / General)',
    note: 'No locked-rotor motor surge (1.0×)',
  },
  DOL: {
    lrcMultiplier: 6.0,
    startingPF: 0.35,
    label: 'DOL (Direct-On-Line · 6.0× LRC)',
    note: 'High locked-rotor kVA & voltage dip; typically limited to smaller motors',
  },
  'Star-Delta': {
    lrcMultiplier: 2.2,
    startingPF: 0.35,
    label: 'Star-Delta (Y-Δ · 2.2× LRC)',
    note: 'Reduces starting current/kVA to ~1/3 of DOL; open transition transient applies',
  },
  'Soft Starter': {
    lrcMultiplier: 3.0,
    startingPF: 0.45,
    label: 'Soft Starter (3.0× Current Limit)',
    note: 'Controlled current ramp, smooth mechanical & voltage acceleration',
  },
  VFD: {
    lrcMultiplier: 1.3,
    startingPF: 0.85,
    label: 'VFD / Inverter Drive (1.3×)',
    note: 'Lowest starting kVA; note harmonic distortion (consider 12-pulse/PMG alternator)',
  },
};

export interface EvaluatedGeneratorLoad {
  id: string;
  name: string;
  priority: GeneratorLoadPriority;
  loadStep: number;
  startingMethod: MotorStartingMethod;
  qty: number;
  runningKW: number;
  runningKVAR: number;
  runningKVA: number;
  runningCurrentA: number;
  singleUnitStartingCurrentA: number;
  singleUnitStartingKVA: number;
  singleUnitStartingKW: number;
  includedInSizing: boolean;
}

export interface LoadStepEvaluation {
  stepNumber: number;
  stepLoads: string[];
  preExistingRunningKW: number;
  preExistingRunningKVA: number;
  stepAddedRunningKW: number;
  stepMotorStartingKVA: number;
  stepMotorStartingKW: number;
  peakStepKVA: number;
  peakStepKW: number;
  estimatedVoltageDipPercent: number;
  voltageDipPass: boolean;
}

export interface MultiLoadGeneratorInput {
  projectName?: string;
  loads: GeneratorLoadItem[];
  includeNonEssential: boolean;
  systemVoltageV: number; // default 400V 3-phase
  genRatedPF: number; // default 0.80
  maxContinuousLoadingPct: number; // default 80%
  maxAllowedVoltageDipPct: number; // default 20% (15% for sensitive IT/hospital)
  alternatorXdpp: number; // default 0.14 p.u. subtransient reactance
  ambientDeratingFactor: number; // default 1.0 (e.g. 0.96 for 40C ambient)
  fuelCurve?: GeneratorFuelCurveConfig;
  standardSizesKva?: number[]; // editable standard generator kVA list (defaults to STANDARD_GENERATOR_KVA)
}

export interface MultiLoadGeneratorResult {
  totalAllRunningKW: number;
  totalAllRunningKVA: number;
  essentialRunningKW: number;
  essentialRunningKVA: number;
  // Sized Basis (Essential only or All loads per toggle)
  sizedBasisLabel: string;
  totalRunningKW: number;
  totalRunningKVAR: number;
  totalRunningKVA: number;
  overallRunningPF: number;
  maxSimultaneousDemandKW: number;
  largestMotorStartingKVA: number;
  largestMotorStartingName: string;
  peakStartingRequirementKVA: number;
  peakStartingRequirementKW: number;
  // Governing Constraints
  requiredKvaByContinuousKW: number;
  requiredKvaByContinuousKVA: number;
  requiredKvaByVoltageDip: number;
  requiredKvaGoverning: number;
  governingCriterion: 'Continuous Active Power (kW)' | 'Continuous Apparent Power (kVA)' | 'Motor Starting Voltage Dip (SkVA)';
  // Recommended Equipment
  availableStandardSizesKva: number[];
  standardGeneratorKVA: number;
  generatorRatedKW: number;
  continuousLoadingPercent: number;
  worstStepVoltageDipPercent: number;
  voltageDipLimitPercent: number;
  voltageDipPass: boolean;
  // ATS Selection
  generatorFLCAmps: number;
  recommendedAtsAmps: number;
  recommendedAtsSpec: string;
  // Fuel Consumption (clearly labelled estimate vs manufacturer curve)
  fuelBasisLabel: string;
  fuelAtOperatingLoadLph: number;
  fuelAt75LoadLph: number;
  fuelAt100LoadLph: number;
  // Breakdowns & Engineering Notes
  evaluatedLoads: EvaluatedGeneratorLoad[];
  stepSequence: LoadStepEvaluation[];
  substitutedFormulas: {
    continuousKw: string;
    continuousKva: string;
    motorStartDip: string;
    ats: string;
  };
  engineeringNotes: string[];
  warnings: string[];
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export function createDefaultGeneratorLoads(): GeneratorLoadItem[] {
  return [
    {
      id: 'gl_1',
      name: 'Emergency & Common Area Lighting / Fans',
      powerValue: 18,
      powerUnit: 'kW',
      pf: 0.9,
      qty: 1,
      startingMethod: 'Non-Motor',
      lockedRotorMultiplier: 1.0,
      startingPF: 0.9,
      priority: 'Essential',
      loadStep: 1,
      demandFactor: 1.0,
    },
    {
      id: 'gl_2',
      name: 'Passenger Lift Motor (VFD Drive)',
      powerValue: 11,
      powerUnit: 'kW',
      pf: 0.85,
      qty: 1,
      startingMethod: 'VFD',
      lockedRotorMultiplier: 1.3,
      startingPF: 0.85,
      priority: 'Essential',
      loadStep: 2,
      demandFactor: 0.8,
    },
    {
      id: 'gl_3',
      name: 'Fire Fighting Jockey & Main Pump',
      powerValue: 15,
      powerUnit: 'kW',
      pf: 0.82,
      qty: 1,
      startingMethod: 'Star-Delta',
      lockedRotorMultiplier: 2.2,
      startingPF: 0.35,
      priority: 'Essential',
      loadStep: 3,
      demandFactor: 1.0,
    },
    {
      id: 'gl_4',
      name: 'Domestic Water Transfer Pump',
      powerValue: 5.5,
      powerUnit: 'kW',
      pf: 0.8,
      qty: 2,
      startingMethod: 'DOL',
      lockedRotorMultiplier: 6.0,
      startingPF: 0.35,
      priority: 'Essential',
      loadStep: 4,
      demandFactor: 0.7,
    },
    {
      id: 'gl_5',
      name: 'Comfort Split AC Units (Non-Essential)',
      powerValue: 28,
      powerUnit: 'kW',
      pf: 0.85,
      qty: 1,
      startingMethod: 'Non-Motor',
      lockedRotorMultiplier: 1.2,
      startingPF: 0.85,
      priority: 'Non-Essential',
      loadStep: 5,
      demandFactor: 0.75,
    },
  ];
}

export function calculateMultiLoadGenerator(
  input: MultiLoadGeneratorInput
): MultiLoadGeneratorResult {
  const v3 = input.systemVoltageV > 0 ? input.systemVoltageV : 400;
  const genPF = Math.min(1, Math.max(0.6, input.genRatedPF || 0.8));
  const maxLoadRatio = Math.min(1, Math.max(0.5, (input.maxContinuousLoadingPct || 80) / 100));
  const dipLimitPct = Math.min(35, Math.max(5, input.maxAllowedVoltageDipPct || 20));
  const xdpp = Math.min(0.35, Math.max(0.08, input.alternatorXdpp || 0.14));
  const ambDerate = Math.min(1.0, Math.max(0.7, input.ambientDeratingFactor || 1.0));
  const fuelCfg = input.fuelCurve ?? DEFAULT_FUEL_CURVE;

  let allKW = 0;
  let allKVAR = 0;
  let essKW = 0;
  let essKVAR = 0;
  let sizedKW = 0;
  let sizedKVAR = 0;

  let largestMotorStartingKVA = 0;
  let largestMotorStartingName = 'None';

  const evaluatedLoads: EvaluatedGeneratorLoad[] = input.loads.map((item) => {
    const qty = Math.max(0, item.qty);
    const pf = Math.min(1, Math.max(0.2, item.pf || 0.85));
    const df = Math.min(1, Math.max(0.05, item.demandFactor || 1.0));

    const singleUnitKW =
      item.powerUnit === 'kVA' ? item.powerValue * pf : item.powerValue;
    const singleUnitKVA =
      item.powerUnit === 'kVA' ? item.powerValue : item.powerValue / pf;

    const runKW = singleUnitKW * qty * df;
    const runKVAR = runKW * Math.tan(Math.acos(pf));
    const runKVA = Math.hypot(runKW, runKVAR);
    const runI = (runKVA * 1000) / (SQRT3 * v3);

    const singleFLC = (singleUnitKVA * 1000) / (SQRT3 * v3);
    const mult =
      item.startingMethod === 'Non-Motor'
        ? Math.max(1.0, item.lockedRotorMultiplier || 1.0)
        : Math.max(1.0, item.lockedRotorMultiplier || STARTER_DEFAULTS[item.startingMethod].lrcMultiplier);
    const startPF =
      item.startingMethod === 'Non-Motor'
        ? pf
        : Math.min(1, Math.max(0.2, item.startingPF || STARTER_DEFAULTS[item.startingMethod].startingPF));

    const singleStartI = singleFLC * mult;
    const singleStartKVA = item.startingMethod === 'Non-Motor' ? singleUnitKVA * mult : singleUnitKVA * mult;
    const singleStartKW = singleStartKVA * startPF;

    const included = input.includeNonEssential || item.priority === 'Essential';

    allKW += runKW;
    allKVAR += runKVAR;
    if (item.priority === 'Essential') {
      essKW += runKW;
      essKVAR += runKVAR;
    }
    if (included) {
      sizedKW += runKW;
      sizedKVAR += runKVAR;
      if (item.startingMethod !== 'Non-Motor' && qty > 0 && singleStartKVA > largestMotorStartingKVA) {
        largestMotorStartingKVA = singleStartKVA;
        largestMotorStartingName = `${item.name} (${item.startingMethod})`;
      }
    }

    return {
      id: item.id,
      name: item.name,
      priority: item.priority,
      loadStep: Math.max(1, Math.round(item.loadStep || 1)),
      startingMethod: item.startingMethod,
      qty,
      runningKW: round3(runKW),
      runningKVAR: round3(runKVAR),
      runningKVA: round3(runKVA),
      runningCurrentA: round2(runI),
      singleUnitStartingCurrentA: round2(singleStartI),
      singleUnitStartingKVA: round2(singleStartKVA),
      singleUnitStartingKW: round2(singleStartKW),
      includedInSizing: included,
    };
  });

  const totalRunningKVA = round3(Math.hypot(sizedKW, sizedKVAR));
  const overallRunningPF = totalRunningKVA > 0 ? round3(sizedKW / totalRunningKVA) : genPF;

  // Group included loads by loadStep and evaluate transient starting step-by-step
  const stepNumbers = Array.from(
    new Set(evaluatedLoads.filter((l) => l.includedInSizing && l.qty > 0).map((l) => l.loadStep))
  ).sort((a, b) => a - b);

  interface RawStep {
    stepNumber: number;
    stepLoads: string[];
    preP: number;
    preQ: number;
    addP: number;
    addQ: number;
    startMotorKVA: number;
    startMotorKW: number;
    peakStepKVA: number;
    peakStepKW: number;
  }

  const rawSteps: RawStep[] = [];
  let accumP = 0;
  let accumQ = 0;
  let maxPeakStartKVA = 0;
  let maxPeakStartKW = 0;
  let governingStartStepKVA = 0;

  for (const stepNum of stepNumbers) {
    const itemsInStep = evaluatedLoads.filter(
      (l) => l.includedInSizing && l.qty > 0 && l.loadStep === stepNum
    );
    let stepAddP = 0;
    let stepAddQ = 0;
    let stepMotorStartKVA = 0;
    let stepMotorStartKW = 0;

    for (const it of itemsInStep) {
      stepAddP += it.runningKW;
      stepAddQ += it.runningKVAR;
      if (it.startingMethod !== 'Non-Motor') {
        // Assume all motors assigned to the SAME step start simultaneously (stagger into separate steps to reduce surge!)
        stepMotorStartKVA += it.singleUnitStartingKVA;
        stepMotorStartKW += it.singleUnitStartingKW;
      }
    }

    const preKVA = Math.hypot(accumP, accumQ);
    // Vector/apparent peak during step pickup
    const nonMotorInStepKVA = Math.hypot(
      itemsInStep.filter((i) => i.startingMethod === 'Non-Motor').reduce((s, i) => s + i.runningKW, 0),
      itemsInStep.filter((i) => i.startingMethod === 'Non-Motor').reduce((s, i) => s + i.runningKVAR, 0)
    );
    const totalStepSurgeKVA = stepMotorStartKVA + nonMotorInStepKVA;
    const peakStepKVA = round2(preKVA + totalStepSurgeKVA);
    const peakStepKW = round2(
      accumP +
        itemsInStep.filter((i) => i.startingMethod === 'Non-Motor').reduce((s, i) => s + i.runningKW, 0) +
        stepMotorStartKW
    );

    if (peakStepKVA > maxPeakStartKVA) maxPeakStartKVA = peakStepKVA;
    if (peakStepKW > maxPeakStartKW) maxPeakStartKW = peakStepKW;
    if (totalStepSurgeKVA > governingStartStepKVA) governingStartStepKVA = totalStepSurgeKVA;

    rawSteps.push({
      stepNumber: stepNum,
      stepLoads: itemsInStep.map((i) => `${i.name} (${i.startingMethod})`),
      preP: accumP,
      preQ: accumQ,
      addP: stepAddP,
      addQ: stepAddQ,
      startMotorKVA: round2(stepMotorStartKVA),
      startMotorKW: round2(stepMotorStartKW),
      peakStepKVA,
      peakStepKW,
    });

    accumP += stepAddP;
    accumQ += stepAddQ;
  }

  // 3 Governing Sizing Criteria (NEVER solely Peak kW × 1.25!)
  // 1) Continuous Active Power (engine prime mover limit ≤ maxContinuousLoadingPct & ambient derating)
  const requiredKvaByContinuousKW = round2(
    sizedKW / Math.max(0.1, maxLoadRatio * ambDerate * genPF)
  );
  // 2) Continuous Apparent Power (alternator kVA limit ≤ maxContinuousLoadingPct & ambient derating)
  const requiredKvaByContinuousKVA = round2(
    totalRunningKVA / Math.max(0.1, maxLoadRatio * ambDerate)
  );
  // 3) Transient Voltage Dip Constraint during worst motor/step pickup:
  //    ΔV% = (SkVA_step * Xd'' / (S_gen + SkVA_step * Xd'')) * 100 <= dipLimitPct
  //    => S_gen >= SkVA_step * Xd'' * (100 - dipLimitPct) / dipLimitPct
  const dipRatio = dipLimitPct / 100;
  const requiredKvaByVoltageDip =
    governingStartStepKVA > 0
      ? round2(
          Math.max(
            (governingStartStepKVA * xdpp * (1 - dipRatio)) / dipRatio,
            maxPeakStartKVA * 0.65 // Typical alternator SkVA overload capability ~1.5-1.6x rated kVA
          ) / ambDerate
        )
      : 0;

  let requiredKvaGoverning = requiredKvaByContinuousKW;
  let governingCriterion: MultiLoadGeneratorResult['governingCriterion'] =
    'Continuous Active Power (kW)';

  if (requiredKvaByContinuousKVA > requiredKvaGoverning) {
    requiredKvaGoverning = requiredKvaByContinuousKVA;
    governingCriterion = 'Continuous Apparent Power (kVA)';
  }
  if (requiredKvaByVoltageDip > requiredKvaGoverning) {
    requiredKvaGoverning = requiredKvaByVoltageDip;
    governingCriterion = 'Motor Starting Voltage Dip (SkVA)';
  }

  const sizeList =
    input.standardSizesKva && input.standardSizesKva.length > 0
      ? [...input.standardSizesKva].filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b)
      : [...STANDARD_GENERATOR_KVA];

  const minGenKva = sizeList[0] ?? 10;
  const standardGeneratorKVA = nextStandardRating(
    Math.max(minGenKva, requiredKvaGoverning),
    sizeList
  );
  const generatorRatedKW = round2(standardGeneratorKVA * genPF);
  const continuousLoadingPercent =
    generatorRatedKW > 0 ? round2((sizedKW / (generatorRatedKW * ambDerate)) * 100) : 0;

  // Evaluate transient voltage dip for each step with the selected generator kVA
  let worstStepVoltageDipPercent = 0;
  const stepSequence: LoadStepEvaluation[] = rawSteps.map((st) => {
    const stepSurge = st.startMotorKVA > 0 ? st.startMotorKVA : st.peakStepKVA - Math.hypot(st.preP, st.preQ);
    const dipPct =
      standardGeneratorKVA > 0 && stepSurge > 0
        ? round2(((stepSurge * xdpp) / (standardGeneratorKVA * ambDerate + stepSurge * xdpp)) * 100)
        : 0;
    if (dipPct > worstStepVoltageDipPercent) worstStepVoltageDipPercent = dipPct;
    return {
      stepNumber: st.stepNumber,
      stepLoads: st.stepLoads,
      preExistingRunningKW: round2(st.preP),
      preExistingRunningKVA: round2(Math.hypot(st.preP, st.preQ)),
      stepAddedRunningKW: round2(st.addP),
      stepMotorStartingKVA: st.startMotorKVA,
      stepMotorStartingKW: st.startMotorKW,
      peakStepKVA: st.peakStepKVA,
      peakStepKW: st.peakStepKW,
      estimatedVoltageDipPercent: dipPct,
      voltageDipPass: dipPct <= dipLimitPct,
    };
  });

  const voltageDipPass = worstStepVoltageDipPercent <= dipLimitPct;

  // ATS Selection (Interlocked 4-Pole ATS >= 1.25 * Gen FLC)
  const generatorFLCAmps = round2((standardGeneratorKVA * 1000) / (SQRT3 * v3));
  const recommendedAtsAmps = nextStandardRating(generatorFLCAmps * 1.25, STANDARD_BREAKER_RATINGS);
  const recommendedAtsSpec = `${recommendedAtsAmps}A 4-Pole Motorized Interlocked ATS`;

  // Configurable Fuel Consumption Calculation
  const interpolateSfc = (loadFraction: number): number => {
    const lf = Math.min(1.0, Math.max(0.25, loadFraction));
    if (lf <= 0.5) {
      const t = (lf - 0.25) / 0.25;
      return fuelCfg.sfcAt25PctLPerKwh + t * (fuelCfg.sfcAt50PctLPerKwh - fuelCfg.sfcAt25PctLPerKwh);
    }
    if (lf <= 0.75) {
      const t = (lf - 0.5) / 0.25;
      return fuelCfg.sfcAt50PctLPerKwh + t * (fuelCfg.sfcAt75PctLPerKwh - fuelCfg.sfcAt50PctLPerKwh);
    }
    const t = (lf - 0.75) / 0.25;
    return fuelCfg.sfcAt75PctLPerKwh + t * (fuelCfg.sfcAt100PctLPerKwh - fuelCfg.sfcAt75PctLPerKwh);
  };

  const opLoadFrac = generatorRatedKW > 0 ? sizedKW / generatorRatedKW : 0.75;
  const fuelAtOperatingLoadLph = round2(sizedKW * interpolateSfc(opLoadFrac));
  const fuelAt75LoadLph = round2(generatorRatedKW * 0.75 * fuelCfg.sfcAt75PctLPerKwh);
  const fuelAt100LoadLph = round2(generatorRatedKW * 1.0 * fuelCfg.sfcAt100PctLPerKwh);

  const warnings: string[] = [];
  const engineeringNotes: string[] = [
    `Governing sizing constraint: ${governingCriterion} (${requiredKvaGoverning} kVA required → ${standardGeneratorKVA} kVA selected).`,
    `Transient Voltage Dip Check (Xd'' = ${xdpp} p.u.): Worst step dip is ${worstStepVoltageDipPercent}% vs ${dipLimitPct}% design limit (${voltageDipPass ? 'PASS' : 'EXCEEDS LIMIT'}).`,
    `Load Step Sequencing: Start largest motor(s) in early steps or stagger heavy DOL/Star-Delta motors across separate ATS/timer steps (5–15 s delay) to minimize transient voltage & frequency dip.`,
    `Mandatory Safety Interlock: Install ${recommendedAtsSpec} with mechanical & electrical interlocking so standby power can NEVER back-feed utility lines.`,
  ];

  if (continuousLoadingPercent > input.maxContinuousLoadingPct) {
    warnings.push(
      `Continuous loading (${continuousLoadingPercent}%) exceeds target ${input.maxContinuousLoadingPct}% limit.`
    );
  }
  if (continuousLoadingPercent < 30 && sizedKW > 0) {
    warnings.push(
      `Low continuous loading (${continuousLoadingPercent}% < 30%): Extended light-load diesel operation can cause wet-stacking. Consider VFD/Soft Starter on large motors to shrink required genset size or add load-bank exercise.`
    );
  }
  if (evaluatedLoads.some((l) => l.includedInSizing && l.startingMethod === 'VFD')) {
    engineeringNotes.push(
      'VFD / Non-Linear Loads Detected: Specify PMG (Permanent Magnet Generator) excitation and oversized alternator frame (or harmonic filter) to prevent AVR instability.'
    );
  }
  if (!voltageDipPass) {
    warnings.push(
      `Worst step transient voltage dip (${worstStepVoltageDipPercent}%) exceeds ${dipLimitPct}% limit. Upgrade motor starter (DOL → Star-Delta/Soft Starter/VFD), split load steps, or upsize alternator.`
    );
  }

  const fuelBasisLabel =
    fuelCfg.mode === 'manufacturer_curve'
      ? `Manufacturer Curve (${fuelCfg.manufacturerLabel || 'Custom'})`
      : 'Configurable Estimate — Verify with Perkins/Cummins/CAT Datasheet';

  const formulaUsed =
    '1) S_run = √(P_run² + Q_run²)  |  S_cont = max(P_run / (L_max·PF·k_amb), S_run / (L_max·k_amb))\n' +
    '2) S_start(motor) = S_FLC × k_LRC  |  ΔV% ≈ (S_step × Xd\'\') / (S_gen + S_step × Xd\'\') × 100\n' +
    '3) ATS ≥ 1.25 × I_gen_FLC   where I_gen_FLC = (kVA_gen × 1000) / (√3 × V_L)';

  const steps = [
    `1. Running Demand (${input.includeNonEssential ? 'All Loads' : 'Essential Loads Only'}): Active P = ${round3(sizedKW)} kW, Reactive Q = ${round3(sizedKVAR)} kVAr → Apparent S = ${totalRunningKVA} kVA (Vector PF = ${overallRunningPF}).`,
    `2. Continuous Sizing (≤ ${input.maxContinuousLoadingPct}% load, ambient derating ${ambDerate}, Gen PF ${genPF}): By kW = ${requiredKvaByContinuousKW} kVA | By kVA = ${requiredKvaByContinuousKVA} kVA.`,
    `3. Motor Starting & Transient Dip (Max allowed dip ${dipLimitPct}%, Xd''=${xdpp}): Largest single motor surge = ${round2(largestMotorStartingKVA)} kVA (${largestMotorStartingName}); Peak Step Requirement = ${maxPeakStartKVA} kVA → Dip-limited min rating = ${requiredKvaByVoltageDip} kVA.`,
    `4. Selected Standard Diesel Generator: ${standardGeneratorKVA} kVA (${generatorRatedKW} kW @ PF ${genPF}) — Continuous Loading = ${continuousLoadingPercent}%, Worst Step Dip = ${worstStepVoltageDipPercent}%.`,
    `5. Interlocked ATS Selection: Gen FLC = ${generatorFLCAmps} A → ${recommendedAtsSpec}.`,
    `6. Fuel Estimate (${fuelBasisLabel}): Operating (${round2(sizedKW)} kW) ≈ ${fuelAtOperatingLoadLph} L/hr | 75% Load ≈ ${fuelAt75LoadLph} L/hr | 100% Load ≈ ${fuelAt100LoadLph} L/hr.`,
  ];

  const substitutedFormulas = {
    continuousKw: `S_cont(kW) = P_run / (L_max × k_amb × PF_gen) = ${round2(sizedKW)} / (${round2(
      maxLoadRatio
    )} × ${ambDerate} × ${genPF}) = ${requiredKvaByContinuousKW} kVA`,
    continuousKva: `S_cont(kVA) = S_run / (L_max × k_amb) = ${round2(totalRunningKVA)} / (${round2(
      maxLoadRatio
    )} × ${ambDerate}) = ${requiredKvaByContinuousKVA} kVA`,
    motorStartDip:
      governingStartStepKVA > 0
        ? `ΔV% = (S_step × Xd'') / (S_gen × k_amb + S_step × Xd'') × 100 = (${round2(
            governingStartStepKVA
          )} × ${xdpp}) / (${standardGeneratorKVA} × ${ambDerate} + ${round2(
            governingStartStepKVA
          )} × ${xdpp}) × 100 = ${worstStepVoltageDipPercent}% (Limit ≤ ${dipLimitPct}%)`
        : 'No motor starting surge entered — continuous running load governs.',
    ats: `I_gen_FLC = (${standardGeneratorKVA} × 1000) / (√3 × ${v3}) = ${generatorFLCAmps} A → ATS ≥ 1.25 × ${generatorFLCAmps} = ${round2(
      generatorFLCAmps * 1.25
    )} A → ${recommendedAtsAmps} A`,
  };

  return {
    totalAllRunningKW: round3(allKW),
    totalAllRunningKVA: round3(Math.hypot(allKW, allKVAR)),
    essentialRunningKW: round3(essKW),
    essentialRunningKVA: round3(Math.hypot(essKW, essKVAR)),
    sizedBasisLabel: input.includeNonEssential ? 'All Building Loads (Essential + Non-Essential)' : 'Essential Loads Only',
    totalRunningKW: round3(sizedKW),
    totalRunningKVAR: round3(sizedKVAR),
    totalRunningKVA,
    overallRunningPF,
    maxSimultaneousDemandKW: round3(sizedKW),
    largestMotorStartingKVA: round2(largestMotorStartingKVA),
    largestMotorStartingName,
    peakStartingRequirementKVA: round2(maxPeakStartKVA),
    peakStartingRequirementKW: round2(maxPeakStartKW),
    requiredKvaByContinuousKW,
    requiredKvaByContinuousKVA,
    requiredKvaByVoltageDip,
    requiredKvaGoverning: round2(requiredKvaGoverning),
    governingCriterion,
    availableStandardSizesKva: sizeList,
    standardGeneratorKVA,
    generatorRatedKW,
    continuousLoadingPercent,
    worstStepVoltageDipPercent,
    voltageDipLimitPercent: dipLimitPct,
    voltageDipPass,
    generatorFLCAmps,
    recommendedAtsAmps,
    recommendedAtsSpec,
    fuelBasisLabel,
    fuelAtOperatingLoadLph,
    fuelAt75LoadLph,
    fuelAt100LoadLph,
    evaluatedLoads,
    stepSequence,
    substitutedFormulas,
    engineeringNotes,
    warnings,
    formulaUsed,
    steps,
    recommendationEn: `Select a ${standardGeneratorKVA} kVA (${generatorRatedKW} kW @ ${genPF} PF) 3-Phase ${v3}V Diesel Generator with ${recommendedAtsSpec}. Governing criterion: ${governingCriterion}. Continuous loading is ${continuousLoadingPercent}% with ${worstStepVoltageDipPercent}% worst-step transient voltage dip (${voltageDipPass ? 'within' : 'exceeds'} ${dipLimitPct}% limit).`,
    recommendationBn: `${standardGeneratorKVA} kVA (${generatorRatedKW} kW) থ্রি-ফেজ ডিজেল জেনারেটর এবং ${recommendedAtsSpec} নির্বাচন করুন। কন্টিনিউয়াস লোডিং ${continuousLoadingPercent}% এবং স্টার্টিং ভোল্টেজ ডিপ ${worstStepVoltageDipPercent}%। ফুয়েল খরচের চূড়ান্ত হিসাবের জন্য প্রস্তুতকারকের ডেটাশিট যাচাই করুন।`,
  };
}
