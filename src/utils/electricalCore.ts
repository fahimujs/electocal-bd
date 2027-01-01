// ============================================================================
// ElectroCalc BD — Central Electrical Engineering Utility & Verification Layer
// Pure TypeScript — shared across calculators to eliminate duplicated formulas
// and enforce safe validation, standard ratings, and honest verification status.
// ============================================================================

export const SQRT3 = Math.sqrt(3);

export type VerificationStatus =
  | 'PASS'
  | 'WARNING'
  | 'FAIL'
  | 'DATA REQUIRED'
  | 'PRELIMINARY'
  | 'REQUIRES ENGINEER VERIFICATION';

export type EngineeringBasisLayer =
  | 'Standard Requirement'
  | 'Engineering Assumption'
  | 'Preliminary Recommendation'
  | 'Final Verified Selection';

export interface VerificationCheckItem {
  id: string;
  label: string;
  status: VerificationStatus;
  detail: string;
  layer: EngineeringBasisLayer;
  reference?: string;
}

export interface VerificationSummary {
  overallStatus: VerificationStatus;
  checks: VerificationCheckItem[];
  assumptions: string[];
  limitations: string[];
  references: string[];
}

export const STANDARD_MCB_MCCB_RATINGS = [
  6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800,
  1000, 1250, 1600, 2000, 2500, 3200, 4000,
] as const;

export const STANDARD_TRANSFORMER_KVA = [
  50, 100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150,
] as const;

export const STANDARD_GENERATOR_KVA = [
  15, 20, 30, 45, 60, 75, 100, 125, 150, 200, 250, 300, 350, 400, 500, 625, 750, 1000, 1250,
  1500, 2000,
] as const;

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round3(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  return numerator / denominator;
}

export function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function validatePositiveNumber(value: number, label: string): string | null {
  if (!Number.isFinite(value) || value <= 0) {
    return `${label} must be a valid number greater than zero.`;
  }
  return null;
}

export function validateNumberRange(
  value: number,
  min: number,
  max: number,
  label: string
): string | null {
  if (!Number.isFinite(value) || value < min || value > max) {
    return `${label} must be between ${min} and ${max}.`;
  }
  return null;
}

/**
 * Single-phase current: I = (kW × 1000) / (V × PF × η)
 */
export function calcSinglePhaseCurrent(
  kw: number,
  voltageV: number,
  pf: number,
  efficiency = 1
): number {
  const denom = voltageV * pf * efficiency;
  return safeDivide(kw * 1000, denom, 0);
}

/**
 * Three-phase line current: I = (kW × 1000) / (√3 × V_L × PF × η)
 * Never mixes 400V and 415V — callers must pass the single selected nominal line voltage.
 */
export function calcThreePhaseCurrent(
  kw: number,
  lineVoltageV: number,
  pf: number,
  efficiency = 1
): number {
  const denom = SQRT3 * lineVoltageV * pf * efficiency;
  return safeDivide(kw * 1000, denom, 0);
}

/**
 * Apparent power: S (kVA) = P (kW) / PF
 */
export function calcApparentPowerKva(kw: number, pf: number): number {
  return safeDivide(kw, pf, 0);
}

/**
 * Reactive power: Q (kVAr) = P × tan(arccos(PF))
 */
export function calcReactivePowerKvar(kw: number, pf: number): number {
  const safePf = clampNumber(pf, 0.05, 1.0, 0.85);
  return kw * Math.tan(Math.acos(safePf));
}

/**
 * Picks the next standard equipment rating >= required value.
 */
export function selectNextStandardRating(
  requiredValue: number,
  standardTable: readonly number[]
): number {
  if (!Number.isFinite(requiredValue) || requiredValue <= 0) {
    return standardTable[0];
  }
  for (const rating of standardTable) {
    if (rating >= requiredValue) return rating;
  }
  return standardTable[standardTable.length - 1];
}

/**
 * Computes conservative overall verification status from individual checks.
 * Enforces Section 6 rule: NEVER returns PASS if any check is FAIL, DATA REQUIRED,
 * PRELIMINARY, REQUIRES ENGINEER VERIFICATION, or WARNING.
 */
export function deriveOverallVerificationStatus(
  checks: VerificationCheckItem[]
): VerificationStatus {
  if (checks.length === 0) return 'DATA REQUIRED';
  if (checks.some((c) => c.status === 'FAIL')) return 'FAIL';
  if (checks.some((c) => c.status === 'DATA REQUIRED')) return 'DATA REQUIRED';
  if (checks.some((c) => c.status === 'REQUIRES ENGINEER VERIFICATION')) {
    return 'REQUIRES ENGINEER VERIFICATION';
  }
  if (checks.some((c) => c.status === 'WARNING')) return 'WARNING';
  if (checks.some((c) => c.status === 'PRELIMINARY')) return 'PRELIMINARY';
  return 'PASS';
}
