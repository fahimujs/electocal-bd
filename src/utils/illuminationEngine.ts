// ============================================================================
// Lighting / Illumination (Lumen Method) & Separate Ceiling Fan Engine
// Pure TypeScript — zero DOM/React dependencies (safe for node:test).
// ============================================================================

import {
  VerificationCheckItem,
  VerificationSummary,
  clampNumber,
  deriveOverallVerificationStatus,
  round2,
  safeDivide,
} from './electricalCore';

export type DimensionUnit = 'm' | 'ft';

export type FixtureTypeId =
  | 'led_panel_600'
  | 'led_batten'
  | 'recessed_downlight'
  | 'high_bay'
  | 't8_led_tube'
  | 'custom';

export type ReflectanceProfileId = 'light_70_50_20' | 'medium_50_30_20' | 'dark_30_10_10';

export type FanUsageProfile =
  | 'Residential'
  | 'Classroom'
  | 'Office'
  | 'Mosque / Hall'
  | 'Workshop / Industrial';

export interface FixturePreset {
  id: FixtureTypeId;
  label: string;
  defaultWatts: number;
  defaultLumens: number;
  defaultBeamAngleDeg: number;
  maxRecommendedSHR: number; // Spacing-to-Mounting-Height ratio guideline
  note: string;
}

export interface RoomLuxPreset {
  id: string;
  name: string;
  bnName: string;
  recommendedLux: number;
  luxRange: string;
  defaultWorkingPlaneM: number;
  defaultUF: number;
  defaultMF: number;
  lpdReferenceWPerM2: number; // Preliminary benchmark only (varies by code/fixture)
  referenceNote: string;
}

export interface ReflectanceProfile {
  id: ReflectanceProfileId;
  label: string;
  ceilingPct: number;
  wallPct: number;
  floorPct: number;
  ufBonus: number;
}

export interface FixtureCoordinate {
  id: string;
  row: number;
  col: number;
  xMeters: number;
  yMeters: number;
  isEmergency: boolean;
}

export interface LuxGridCell {
  row: number;
  col: number;
  xMeters: number;
  yMeters: number;
  estimatedLux: number;
  relativeRatio: number; // relative to target lux
}

export interface IlluminationInput {
  projectName: string;
  roomName: string;
  roomPresetId: string;
  dimUnit: DimensionUnit;
  lengthVal: number;
  widthVal: number;
  ceilingHeightVal: number;
  workingPlaneHeightVal: number; // default ~0.80–0.85m
  suspensionDropVal: number; // 0 for ceiling surface/recessed

  targetLux: number;
  fixtureType: FixtureTypeId;
  lampWattageW: number;
  lumensPerFixture: number;
  beamAngleDeg: number;
  reflectanceProfile: ReflectanceProfileId;
  utilizationFactor: number;
  maintenanceFactor: number;

  // Layout selection mode: 'exact_min' (default: exact ceil(N) fixtures) or 'symmetrical_grid' (optional symmetric grid)
  layoutMode?: 'exact_min' | 'symmetrical_grid';

  // Optional manual grid override (0 or null = auto-suggest)
  overrideRows?: number | null;
  overrideCols?: number | null;

  // Emergency lighting option
  includeEmergencyLighting: boolean;
  emergencyCoveragePercent: number; // e.g., 15–25% of fixtures on emergency battery / inverter
  emergencyBackupHours: number; // e.g., 1.5 or 3 hrs

  // Separate Ceiling Fan Recommendation Inputs
  fanUsage: FanUsageProfile;
  preferBldcFan: boolean;
  customFanSweepInch?: 48 | 52 | 56 | 'auto';
}

export interface CeilingFanRecommendation {
  recommendedSweepInch: 48 | 52 | 56;
  recommendedCount: number;
  gridRows: number;
  gridCols: number;
  spacingX_m: number;
  spacingY_m: number;
  clearanceHeightM: number;
  clearanceStatus: 'PASS' | 'WARNING' | 'FAIL';
  estimatedAirflowCfmPerFan: number;
  totalAirflowCfm: number;
  targetAirflowCfm: number;
  estimatedFanWattsEach: number;
  totalFanWatts: number;
  rationaleEn: string;
  rationaleBn: string;
  disclaimerNote: string;
}

export interface IlluminationReport {
  isValid: boolean;
  validationErrors: string[];
  warnings: string[];

  projectName: string;
  roomName: string;
  dimUnit: DimensionUnit;

  // Room geometry in meters (SI internal basis)
  lengthM: number;
  widthM: number;
  ceilingHeightM: number;
  workingPlaneHeightM: number;
  mountingHeightAboveWorkPlaneM: number; // hm = H - h_wp - h_susp
  areaM2: number;
  areaSqFt: number;
  roomIndexK: number;
  suggestedUF: number;

  // Lumen Method Results
  targetLux: number;
  lumensPerFixture: number;
  lampWattageW: number;
  luminousEfficacyLmPerW: number;
  utilizationFactor: number;
  maintenanceFactor: number;
  totalLumensRequired: number;
  exactFixturesRequired: number;
  minFixturesRequired: number;
  layoutMode: 'exact_min' | 'symmetrical_grid';
  exactMinOption: {
    rows: number;
    cols: number;
    fixtureCount: number;
    achievedLux: number;
  };
  symmetricalOption: {
    rows: number;
    cols: number;
    fixtureCount: number;
    achievedLux: number;
  };
  recommendedFixtures: number;
  gridRows: number;
  gridCols: number;
  totalLumensInstalled: number;
  estimatedAverageLux: number;

  // Spacing & Geometry
  spacingX_m: number;
  spacingY_m: number;
  wallOffsetX_m: number;
  wallOffsetY_m: number;
  actualSHR: number;
  maxRecommendedSHR: number;
  shrStatus: 'PASS' | 'WARNING';

  // Power & Energy
  totalLightingWatts: number;
  powerDensityWPerM2: number;
  referenceLpdWPerM2: number;

  // Emergency Lighting
  emergencyLighting: {
    enabled: boolean;
    emergencyFixtureCount: number;
    emergencyWattsTotal: number;
    backupHours: number;
    exitSignCount: number;
    note: string;
  };

  // 2D Layout & Preliminary Distribution
  fixtures: FixtureCoordinate[];
  preliminaryLuxGrid: LuxGridCell[];
  preliminaryMinLux: number;
  preliminaryMaxLux: number;
  simulationDisclaimer: string;

  // Separate Ceiling Fan Recommendation
  ceilingFan: CeilingFanRecommendation;

  // Verification System (Section 6)
  verification: VerificationSummary;

  // Audit / Study text
  formulaUsed: string;
  steps: string[];
  recommendationEn: string;
  recommendationBn: string;
}

export const FIXTURE_PRESETS: FixturePreset[] = [
  {
    id: 'led_panel_600',
    label: 'LED Panel 600×600 mm (36W–40W)',
    defaultWatts: 36,
    defaultLumens: 3600,
    defaultBeamAngleDeg: 120,
    maxRecommendedSHR: 1.5,
    note: 'Standard recessed/surface panel for offices, classrooms, and hospitals.',
  },
  {
    id: 'led_batten',
    label: 'LED Linear Batten (20W / 4 ft)',
    defaultWatts: 20,
    defaultLumens: 2000,
    defaultBeamAngleDeg: 120,
    maxRecommendedSHR: 1.5,
    note: 'Common Bangladesh residential, corridor, and classroom linear LED fitting.',
  },
  {
    id: 'recessed_downlight',
    label: 'Recessed LED Downlight (15W)',
    defaultWatts: 15,
    defaultLumens: 1350,
    defaultBeamAngleDeg: 90,
    maxRecommendedSHR: 1.25,
    note: 'Focused beam downlight for lobbies, bedrooms, and decorative ceilings.',
  },
  {
    id: 't8_led_tube',
    label: 'LED T8 Tube Light (18W)',
    defaultWatts: 18,
    defaultLumens: 1800,
    defaultBeamAngleDeg: 140,
    maxRecommendedSHR: 1.5,
    note: 'Wide-beam tubular LED fixture widely used in BD homes & institutions.',
  },
  {
    id: 'high_bay',
    label: 'Industrial LED High-Bay (100W)',
    defaultWatts: 100,
    defaultLumens: 13000,
    defaultBeamAngleDeg: 90,
    maxRecommendedSHR: 1.2,
    note: 'High mounting height (6m–12m) factories, RMG floors, and warehouses.',
  },
  {
    id: 'custom',
    label: 'Custom Fixture (User Datasheet)',
    defaultWatts: 24,
    defaultLumens: 2400,
    defaultBeamAngleDeg: 110,
    maxRecommendedSHR: 1.4,
    note: 'Enter exact manufacturer lumens, wattage, and beam angle from photometric datasheet.',
  },
];

export const REFLECTANCE_PROFILES: ReflectanceProfile[] = [
  {
    id: 'light_70_50_20',
    label: 'Light / White Ceiling & Walls (70% / 50% / 20%)',
    ceilingPct: 70,
    wallPct: 50,
    floorPct: 20,
    ufBonus: 0.06,
  },
  {
    id: 'medium_50_30_20',
    label: 'Medium / Painted Surfaces (50% / 30% / 20%)',
    ceilingPct: 50,
    wallPct: 30,
    floorPct: 20,
    ufBonus: 0.0,
  },
  {
    id: 'dark_30_10_10',
    label: 'Dark / Industrial Exposed Surfaces (30% / 10% / 10%)',
    ceilingPct: 30,
    wallPct: 10,
    floorPct: 10,
    ufBonus: -0.08,
  },
];

export const ROOM_LUX_PRESETS: RoomLuxPreset[] = [
  {
    id: 'bedroom',
    name: 'Bedroom / Residential Room',
    bnName: 'শোবার ঘর (আবাসিক)',
    recommendedLux: 150,
    luxRange: '100–200 Lux',
    defaultWorkingPlaneM: 0.75,
    defaultUF: 0.6,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 6,
    referenceNote: 'Typical interior lighting practice & BNBC 2020 Part 8 lighting guidance.',
  },
  {
    id: 'living_room',
    name: 'Living / Drawing Room',
    bnName: 'ড্রইং / লিভিং রুম',
    recommendedLux: 200,
    luxRange: '150–300 Lux',
    defaultWorkingPlaneM: 0.75,
    defaultUF: 0.62,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 7,
    referenceNote: 'Typical residential comfort illuminance; verify architectural interior plan.',
  },
  {
    id: 'classroom',
    name: 'Classroom / Lecture Hall',
    bnName: 'শ্রেণিকক্ষ / লেকচার হল',
    recommendedLux: 300,
    luxRange: '300–500 Lux',
    defaultWorkingPlaneM: 0.8,
    defaultUF: 0.65,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 9,
    referenceNote: 'Common educational illuminance guideline (BNBC 2020 / CIE EN 12464-1 reference).',
  },
  {
    id: 'office',
    name: 'General Office / Computer Workstation',
    bnName: 'অফিস ওয়ার্কস্টেশন',
    recommendedLux: 400,
    luxRange: '300–500 Lux',
    defaultWorkingPlaneM: 0.8,
    defaultUF: 0.65,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 10,
    referenceNote: 'General office reading/writing task area guideline; confirm glare (UGR) via datasheet.',
  },
  {
    id: 'drawing_lab',
    name: 'Drafting / Engineering Lab / Inspection',
    bnName: 'ড্রইং / ইঞ্জিনিয়ারিং ল্যাব',
    recommendedLux: 500,
    luxRange: '500–750 Lux',
    defaultWorkingPlaneM: 0.85,
    defaultUF: 0.68,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 13,
    referenceNote: 'Fine visual task area benchmark; verify exact task illuminance requirement.',
  },
  {
    id: 'hospital_ward',
    name: 'Hospital Examination / Clinic',
    bnName: 'হাসপাতাল / ক্লিনিক',
    recommendedLux: 500,
    luxRange: '300–500 Lux',
    defaultWorkingPlaneM: 0.85,
    defaultUF: 0.65,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 12,
    referenceNote: 'Clinical examination room preliminary level; medical areas require verified specialist design.',
  },
  {
    id: 'retail_shop',
    name: 'Retail Shop / Showroom',
    bnName: 'দোকান / শোরুম',
    recommendedLux: 350,
    luxRange: '300–500 Lux',
    defaultWorkingPlaneM: 0.85,
    defaultUF: 0.65,
    defaultMF: 0.78,
    lpdReferenceWPerM2: 12,
    referenceNote: 'General retail display ambient lighting estimate.',
  },
  {
    id: 'garments_factory',
    name: 'RMG Sewing / Factory Production Floor',
    bnName: 'গার্মেন্টস / ইন্ডাস্ট্রিয়াল ফ্লোর',
    recommendedLux: 500,
    luxRange: '500–750 Lux',
    defaultWorkingPlaneM: 0.85,
    defaultUF: 0.65,
    defaultMF: 0.75,
    lpdReferenceWPerM2: 14,
    referenceNote: 'Industrial ambient floor level; needle/inspection points require dedicated task lighting.',
  },
  {
    id: 'corridor',
    name: 'Corridor / Staircase / Lobby',
    bnName: 'করিডোর / সিঁড়ি / লবি',
    recommendedLux: 100,
    luxRange: '100–150 Lux',
    defaultWorkingPlaneM: 0.0,
    defaultUF: 0.52,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 5,
    referenceNote: 'Circulation safety lighting; pair with emergency backup egress luminaires.',
  },
  {
    id: 'mosque_hall',
    name: 'Mosque Prayer Hall / Auditorium',
    bnName: 'মসজিদ / হলরুম',
    recommendedLux: 250,
    luxRange: '200–300 Lux',
    defaultWorkingPlaneM: 0.5,
    defaultUF: 0.65,
    defaultMF: 0.8,
    lpdReferenceWPerM2: 8,
    referenceNote: 'General assembly & reading comfort level.',
  },
];

export function estimateSuggestedUF(
  roomIndexK: number,
  reflectanceId: ReflectanceProfileId
): number {
  const ref =
    REFLECTANCE_PROFILES.find((r) => r.id === reflectanceId) ?? REFLECTANCE_PROFILES[0];
  // Preliminary generic direct-LED UF curve by Room Index K (always verify manufacturer UF table!)
  let baseUF = 0.58;
  if (roomIndexK < 0.8) baseUF = 0.46;
  else if (roomIndexK < 1.25) baseUF = 0.55;
  else if (roomIndexK < 2.0) baseUF = 0.63;
  else if (roomIndexK < 3.0) baseUF = 0.70;
  else baseUF = 0.75;

  return round2(clampNumber(baseUF + ref.ufBonus, 0.35, 0.85, 0.65));
}

/**
 * Finds a clean symmetrical (rows × cols) grid matching room aspect ratio (L / W)
 * with total fixtures >= minFixtures.
 */
export function suggestSymmetricalGrid(
  minFixtures: number,
  lengthM: number,
  widthM: number
): { rows: number; cols: number } {
  const n = Math.max(1, Math.ceil(minFixtures));
  if (n === 1) return { rows: 1, cols: 1 };

  const targetRatio = safeDivide(lengthM, widthM, 1);
  let bestRows = 1;
  let bestCols = n;
  let bestScore = Infinity;

  // Search candidate grids around n up to n + 3 for nice symmetrical spacing
  for (let rows = 1; rows <= Math.min(n, 20); rows++) {
    const cols = Math.max(1, Math.ceil(n / rows));
    const total = rows * cols;
    const extraFixtures = total - n;
    if (extraFixtures > Math.max(3, Math.ceil(n * 0.35))) continue;

    const gridRatio = cols / rows;
    const aspectError = Math.abs(Math.log(safeDivide(gridRatio, targetRatio, 1)));
    const score = aspectError * 2.2 + extraFixtures * 0.35;
    if (score < bestScore) {
      bestScore = score;
      bestRows = rows;
      bestCols = cols;
    }
  }

  return { rows: bestRows, cols: bestCols };
}

/**
 * Separate Airflow & Geometry-Based Ceiling Fan Sizing Recommendation.
 * Explicitly does NOT treat a fixed sq.ft-per-fan ratio as a universal standard.
 */
export function calculateCeilingFanRecommendation(params: {
  lengthM: number;
  widthM: number;
  ceilingHeightM: number;
  usage: FanUsageProfile;
  preferBldc: boolean;
  customSweep?: 48 | 52 | 56 | 'auto';
}): CeilingFanRecommendation {
  const { lengthM, widthM, ceilingHeightM, usage, preferBldc, customSweep = 'auto' } = params;
  const areaM2 = lengthM * widthM;
  const volumeM3 = areaM2 * ceilingHeightM;

  // Target room air circulation intensity (air changes / effective velocity factor by usage)
  const usageConfig: Record<
    FanUsageProfile,
    { cfmPerM2: number; maxSpanM: number; noteEn: string }
  > = {
    Residential: {
      cfmPerM2: 380,
      maxSpanM: 4.2,
      noteEn: 'Residential comfort airflow targeting gentle cooling across sleeping/living zones.',
    },
    Classroom: {
      cfmPerM2: 480,
      maxSpanM: 3.6,
      noteEn: 'Higher occupant density in classrooms requires closer fan spacing for uniform breeze.',
    },
    Office: {
      cfmPerM2: 350,
      maxSpanM: 4.0,
      noteEn: 'Supplemental circulation for AC/non-AC offices without excessive paper disturbance.',
    },
    'Mosque / Hall': {
      cfmPerM2: 520,
      maxSpanM: 3.8,
      noteEn: 'Dense congregation halls require wide 56" sweeps and symmetrical row alignment.',
    },
    'Workshop / Industrial': {
      cfmPerM2: 560,
      maxSpanM: 3.8,
      noteEn: 'High thermal load spaces benefit from high-delivery 56" sweeps or wall/exhaust ventilation.',
    },
  };

  const cfg = usageConfig[usage];
  const minDim = Math.min(lengthM, widthM);

  // Select sweep size based on room span & usage (unless user overrode)
  let sweep: 48 | 52 | 56 = 56;
  if (customSweep !== 'auto') {
    sweep = customSweep;
  } else if (minDim < 3.0) {
    sweep = 48;
  } else if (minDim < 3.8 && usage === 'Residential') {
    sweep = 52;
  } else {
    sweep = 56;
  }

  // Typical Bangladesh ceiling fan free-air delivery (CFM) and power (W)
  const fanSpecs: Record<48 | 52 | 56, { cfm: number; acWatts: number; bldcWatts: number }> = {
    48: { cfm: 6800, acWatts: 65, bldcWatts: 28 },
    52: { cfm: 7800, acWatts: 75, bldcWatts: 32 },
    56: { cfm: 8800, acWatts: 80, bldcWatts: 35 },
  };
  const spec = fanSpecs[sweep];

  const targetAirflowCfm = Math.round(areaM2 * cfg.cfmPerM2);
  const countByAirflow = Math.max(1, Math.ceil(targetAirflowCfm / spec.cfm));

  // Geometric coverage check: ensure blade sweep & air cone cover length and width without dead corners
  const colsBySpan = Math.max(1, Math.ceil(lengthM / cfg.maxSpanM));
  const rowsBySpan = Math.max(1, Math.ceil(widthM / cfg.maxSpanM));
  const countByGeometry = rowsBySpan * colsBySpan;

  const governingCount = Math.max(countByAirflow, countByGeometry);
  const grid = suggestSymmetricalGrid(governingCount, lengthM, widthM);
  const recommendedCount = grid.rows * grid.cols;

  const spacingX_m = round2(lengthM / grid.cols);
  const spacingY_m = round2(widthM / grid.rows);

  // Blade clearance check (minimum safe blade clearance above floor ~2.4m, downrod ~0.35m)
  const clearanceHeightM = round2(ceilingHeightM - 0.35);
  const clearanceStatus: 'PASS' | 'WARNING' | 'FAIL' =
    clearanceHeightM >= 2.4 ? 'PASS' : clearanceHeightM >= 2.15 ? 'WARNING' : 'FAIL';

  const wattsEach = preferBldc ? spec.bldcWatts : spec.acWatts;
  const totalFanWatts = recommendedCount * wattsEach;
  const totalAirflowCfm = recommendedCount * spec.cfm;

  const rationaleEn = `${cfg.noteEn} Room volume ${round2(volumeM3)} m³ (${round2(areaM2)} m²) requires ~${targetAirflowCfm.toLocaleString()} CFM total circulation; ${recommendedCount} × ${sweep}" ${preferBldc ? 'BLDC' : 'AC'} fans (${grid.rows}×${grid.cols} grid, spacing ${spacingX_m}m × ${spacingY_m}m) deliver ~${totalAirflowCfm.toLocaleString()} CFM.`;
  const rationaleBn = `${round2(areaM2)} বর্গমিটার রুম (${usage}) ও বাতাস প্রবাহের চাহিদা অনুযায়ী ${recommendedCount}টি ${sweep} ইঞ্চি ${preferBldc ? 'BLDC (বিদ্যুৎ সাশ্রয়ী)' : 'AC'} সিলিং ফ্যান (${grid.rows}×${grid.cols} গ্রিড, দূরত্ব ${spacingX_m}m × ${spacingY_m}m) সুপারিশ করা হলো।`;

  return {
    recommendedSweepInch: sweep,
    recommendedCount,
    gridRows: grid.rows,
    gridCols: grid.cols,
    spacingX_m,
    spacingY_m,
    clearanceHeightM,
    clearanceStatus,
    estimatedAirflowCfmPerFan: spec.cfm,
    totalAirflowCfm,
    targetAirflowCfm,
    estimatedFanWattsEach: wattsEach,
    totalFanWatts,
    rationaleEn,
    rationaleBn,
    disclaimerNote:
      'Ceiling fan sizing is a separate comfort & airflow recommendation based on room span, height clearance, and occupancy—not a fixed sq.ft/fan code rule. Verify exact fan CFM and downrod clearance on site, and offset ceiling fans from luminaires to avoid stroboscopic flicker.',
  };
}

export function createDefaultIlluminationInput(): IlluminationInput {
  return {
    projectName: 'Dhaka Office Floor — Lighting Layout',
    roomName: 'General Engineering Office',
    roomPresetId: 'office',
    dimUnit: 'm',
    lengthVal: 8,
    widthVal: 6,
    ceilingHeightVal: 3.2,
    workingPlaneHeightVal: 0.8,
    suspensionDropVal: 0,
    targetLux: 400,
    fixtureType: 'led_panel_600',
    lampWattageW: 36,
    lumensPerFixture: 3600,
    beamAngleDeg: 120,
    reflectanceProfile: 'light_70_50_20',
    utilizationFactor: 0.65,
    maintenanceFactor: 0.8,
    overrideRows: null,
    overrideCols: null,
    includeEmergencyLighting: true,
    emergencyCoveragePercent: 20,
    emergencyBackupHours: 1.5,
    fanUsage: 'Office',
    preferBldcFan: true,
    customFanSweepInch: 'auto',
  };
}

/**
 * Computes preliminary relative point-by-point Lux estimate across a 6×4 room grid
 * using inverse-square + cosine-power beam approximation.
 * Explicitly labeled PRELIMINARY ONLY — not a verified IES/DIALux simulation.
 */
function buildPreliminaryLuxGrid(
  lengthM: number,
  widthM: number,
  hm: number,
  fixtures: FixtureCoordinate[],
  lumensPerFixture: number,
  beamAngleDeg: number,
  mf: number,
  targetLux: number
): { grid: LuxGridCell[]; minLux: number; maxLux: number } {
  const gridCols = 6;
  const gridRows = 4;
  const halfAngleRad = (clampNumber(beamAngleDeg, 30, 160, 120) / 2) * (Math.PI / 180);
  // Cosine power n matching half-intensity at beam half-angle
  const cosHalf = Math.max(0.15, Math.cos(halfAngleRad));
  const beamPowerN = Math.max(0.5, Math.min(8, Math.log(0.5) / Math.log(cosHalf)));
  // Peak axial luminous intensity approximation I0 = Φ * (n + 1) / (2π)
  const i0 = (lumensPerFixture * (beamPowerN + 1)) / (2 * Math.PI);

  const cells: LuxGridCell[] = [];
  let minLux = Infinity;
  let maxLux = 0;

  for (let r = 0; r < gridRows; r++) {
    const py = ((r + 0.5) / gridRows) * widthM;
    for (let c = 0; c < gridCols; c++) {
      const px = ((c + 0.5) / gridCols) * lengthM;
      let directLux = 0;
      for (const f of fixtures) {
        const dx = px - f.xMeters;
        const dy = py - f.yMeters;
        const d2 = dx * dx + dy * dy + hm * hm;
        const d = Math.sqrt(d2);
        const cosTheta = hm / d;
        const intensity = i0 * Math.pow(Math.max(0, cosTheta), beamPowerN);
        directLux += (intensity * cosTheta) / d2;
      }
      // Include modest 12% inter-reflected room component scaled by MF
      const estLux = round2(directLux * 1.12 * mf);
      if (estLux < minLux) minLux = estLux;
      if (estLux > maxLux) maxLux = estLux;
      cells.push({
        row: r,
        col: c,
        xMeters: round2(px),
        yMeters: round2(py),
        estimatedLux: estLux,
        relativeRatio: round2(safeDivide(estLux, targetLux, 0)),
      });
    }
  }

  return {
    grid: cells,
    minLux: Number.isFinite(minLux) ? minLux : 0,
    maxLux,
  };
}

/**
 * Main Audited Lighting / Illumination Calculation Engine (Lumen Method + 2D Layout + Fan)
 */
export function calculateIlluminationAudit(input: IlluminationInput): IlluminationReport {
  const validationErrors: string[] = [];
  const warnings: string[] = [];

  const conv = input.dimUnit === 'ft' ? 0.3048 : 1;
  const lengthM = round2((Number.isFinite(input.lengthVal) ? input.lengthVal : 0) * conv);
  const widthM = round2((Number.isFinite(input.widthVal) ? input.widthVal : 0) * conv);
  const ceilingHeightM = round2(
    (Number.isFinite(input.ceilingHeightVal) ? input.ceilingHeightVal : 0) * conv
  );
  const workingPlaneHeightM = round2(
    Math.max(0, (Number.isFinite(input.workingPlaneHeightVal) ? input.workingPlaneHeightVal : 0) * conv)
  );
  const suspensionDropM = round2(
    Math.max(0, (Number.isFinite(input.suspensionDropVal) ? input.suspensionDropVal : 0) * conv)
  );

  if (lengthM <= 0 || widthM <= 0 || ceilingHeightM <= 0) {
    validationErrors.push('Room Length, Width, and Ceiling Height must all be greater than zero.');
  }
  const hmRaw = ceilingHeightM - workingPlaneHeightM - suspensionDropM;
  if (ceilingHeightM > 0 && hmRaw <= 0.2) {
    validationErrors.push(
      'Mounting height above working plane (H − Working Plane − Suspension) must be greater than 0.2 m.'
    );
  }
  if (!Number.isFinite(input.targetLux) || input.targetLux <= 0) {
    validationErrors.push('Target Illuminance (Lux) must be greater than zero.');
  }
  if (!Number.isFinite(input.lumensPerFixture) || input.lumensPerFixture <= 0) {
    validationErrors.push('Lumens per Fixture (F) must be greater than zero.');
  }
  if (!Number.isFinite(input.lampWattageW) || input.lampWattageW <= 0) {
    validationErrors.push('Lamp Wattage (W) must be greater than zero.');
  }
  if (!Number.isFinite(input.utilizationFactor) || input.utilizationFactor <= 0 || input.utilizationFactor > 1) {
    validationErrors.push('Utilization Factor (UF) must be between 0.01 and 1.00.');
  }
  if (!Number.isFinite(input.maintenanceFactor) || input.maintenanceFactor <= 0 || input.maintenanceFactor > 1) {
    validationErrors.push('Maintenance Factor (MF) must be between 0.01 and 1.00.');
  }

  const safeL = Math.max(0.5, lengthM);
  const safeW = Math.max(0.5, widthM);
  const safeH = Math.max(2.0, ceilingHeightM);
  const hm = round2(Math.max(0.3, hmRaw > 0 ? hmRaw : safeH - 0.8));

  const areaM2 = round2(safeL * safeW);
  const areaSqFt = round2(areaM2 * 10.7639);
  const roomIndexK = round2(safeDivide(safeL * safeW, hm * (safeL + safeW), 1));
  const suggestedUF = estimateSuggestedUF(roomIndexK, input.reflectanceProfile);

  const uf = clampNumber(input.utilizationFactor, 0.1, 1.0, 0.65);
  const mf = clampNumber(input.maintenanceFactor, 0.1, 1.0, 0.8);
  const lumens = Math.max(1, input.lumensPerFixture);
  const watts = Math.max(1, input.lampWattageW);
  const targetLux = Math.max(1, input.targetLux);

  // Lumen Method: Total Lumens Required = (E × A) / (UF × MF); N = Total Lumens / F
  const totalLumensRequired = round2(safeDivide(targetLux * areaM2, uf * mf, 0));
  const exactFixturesRequired = round2(safeDivide(totalLumensRequired, lumens, 0));
  const minFixturesRequired = Math.max(1, Math.ceil(exactFixturesRequired));

  // Option A: Exact minimum fixture count layout (rows * cols === minFixturesRequired)
  const roomAspect = safeL / Math.max(safeW, 0.1);
  let bestExactRows = 1;
  let bestExactCols = minFixturesRequired;
  let bestExactDiff = Infinity;
  for (let r = 1; r <= minFixturesRequired; r++) {
    if (minFixturesRequired % r !== 0) continue;
    const c = minFixturesRequired / r;
    const diff = Math.abs(c / r - roomAspect);
    if (diff < bestExactDiff) {
      bestExactDiff = diff;
      bestExactRows = r;
      bestExactCols = c;
    }
  }
  const exactMinOption = {
    rows: bestExactRows,
    cols: bestExactCols,
    fixtureCount: minFixturesRequired,
    achievedLux: round2(safeDivide(minFixturesRequired * lumens * uf * mf, areaM2, 0)),
  };

  // Option B: Optional symmetrical rectangular grid (may add fixtures for even spacing)
  const symGrid = suggestSymmetricalGrid(minFixturesRequired, safeL, safeW);
  const symCount = symGrid.rows * symGrid.cols;
  const symmetricalOption = {
    rows: symGrid.rows,
    cols: symGrid.cols,
    fixtureCount: symCount,
    achievedLux: round2(safeDivide(symCount * lumens * uf * mf, areaM2, 0)),
  };

  const layoutMode: 'exact_min' | 'symmetrical_grid' =
    input.layoutMode === 'symmetrical_grid' ? 'symmetrical_grid' : 'exact_min';
  const activeAutoOption = layoutMode === 'symmetrical_grid' ? symmetricalOption : exactMinOption;

  const gridRows =
    input.overrideRows && input.overrideRows >= 1
      ? Math.round(input.overrideRows)
      : activeAutoOption.rows;
  const gridCols =
    input.overrideCols && input.overrideCols >= 1
      ? Math.round(input.overrideCols)
      : activeAutoOption.cols;
  const recommendedFixtures = gridRows * gridCols;

  const totalLumensInstalled = Math.round(recommendedFixtures * lumens);
  const estimatedAverageLux = round2(
    safeDivide(totalLumensInstalled * uf * mf, areaM2, 0)
  );
  const totalLightingWatts = round2(recommendedFixtures * watts);
  const powerDensityWPerM2 = round2(safeDivide(totalLightingWatts, areaM2, 0));
  const luminousEfficacyLmPerW = round2(safeDivide(lumens, watts, 0));

  const spacingX_m = round2(safeL / gridCols);
  const spacingY_m = round2(safeW / gridRows);
  const wallOffsetX_m = round2(spacingX_m / 2);
  const wallOffsetY_m = round2(spacingY_m / 2);

  const presetFixture =
    FIXTURE_PRESETS.find((f) => f.id === input.fixtureType) ?? FIXTURE_PRESETS[0];
  const roomPreset =
    ROOM_LUX_PRESETS.find((r) => r.id === input.roomPresetId) ?? ROOM_LUX_PRESETS[3];

  // Beam-angle adjusted SHR check
  const maxRecommendedSHR =
    input.beamAngleDeg <= 75
      ? 1.0
      : input.beamAngleDeg <= 95
      ? 1.25
      : presetFixture.maxRecommendedSHR;
  const actualSHR = round2(safeDivide(Math.max(spacingX_m, spacingY_m), hm, 0));
  const shrStatus: 'PASS' | 'WARNING' = actualSHR <= maxRecommendedSHR ? 'PASS' : 'WARNING';

  if (shrStatus === 'WARNING') {
    warnings.push(
      `Fixture Spacing-to-Mounting-Height Ratio (SHR = ${actualSHR}) exceeds typical ${maxRecommendedSHR} guideline for ${input.beamAngleDeg}° beam angle. Increase rows/columns or use wider-beam luminaires to reduce dark patches.`
    );
  }
  if (estimatedAverageLux < targetLux * 0.95) {
    warnings.push(
      `Selected grid (${gridRows}×${gridCols} = ${recommendedFixtures} fixtures) yields ~${estimatedAverageLux} Lux, below target ${targetLux} Lux. Increase fixture count or lumen output.`
    );
  }
  if (Math.abs(uf - suggestedUF) > 0.15) {
    warnings.push(
      `Entered UF (${uf}) differs noticeably from generic Room Index (K=${roomIndexK}) estimate (${suggestedUF}). Confirm UF from luminaire manufacturer's photometric UF table.`
    );
  }

  // Emergency lighting fixtures
  const emergencyFixtureCount = input.includeEmergencyLighting
    ? Math.max(
        1,
        Math.ceil(
          (recommendedFixtures * clampNumber(input.emergencyCoveragePercent, 5, 100, 20)) / 100
        )
      )
    : 0;
  const emergencyWattsTotal = round2(emergencyFixtureCount * watts);
  const exitSignCount = input.includeEmergencyLighting ? (areaM2 > 60 ? 2 : 1) : 0;

  // Build 2D coordinates & mark evenly distributed emergency fixtures
  const fixtures: FixtureCoordinate[] = [];
  const emergencyStep =
    emergencyFixtureCount > 0 ? Math.max(1, Math.floor(recommendedFixtures / emergencyFixtureCount)) : 0;
  let emergencyAssigned = 0;

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const idx = r * gridCols + c;
      const isEmergency =
        input.includeEmergencyLighting &&
        emergencyAssigned < emergencyFixtureCount &&
        (idx % emergencyStep === 0 || idx === recommendedFixtures - 1);
      if (isEmergency) emergencyAssigned++;
      fixtures.push({
        id: `fix_${r + 1}_${c + 1}`,
        row: r + 1,
        col: c + 1,
        xMeters: round2((c + 0.5) * spacingX_m),
        yMeters: round2((r + 0.5) * spacingY_m),
        isEmergency,
      });
    }
  }

  const { grid: preliminaryLuxGrid, minLux: preliminaryMinLux, maxLux: preliminaryMaxLux } =
    buildPreliminaryLuxGrid(
      safeL,
      safeW,
      hm,
      fixtures,
      lumens,
      input.beamAngleDeg,
      mf,
      targetLux
    );

  // Separate Ceiling Fan Recommendation
  const ceilingFan = calculateCeilingFanRecommendation({
    lengthM: safeL,
    widthM: safeW,
    ceilingHeightM: safeH,
    usage: input.fanUsage,
    preferBldc: input.preferBldcFan,
    customSweep: input.customFanSweepInch ?? 'auto',
  });

  if (ceilingFan.clearanceStatus !== 'PASS') {
    warnings.push(
      `Ceiling fan blade clearance (~${ceilingFan.clearanceHeightM} m) is tight for ceiling height ${safeH} m. Verify low-profile mount or wall-mounted fans.`
    );
  }

  // Honest Engineering Verification Panel (Section 6 — never falsely PASS photometric uniformity!)
  const checks: VerificationCheckItem[] = [
    {
      id: 'avg_lux',
      label: 'Estimated Average Illuminance (Lumen Method)',
      status:
        estimatedAverageLux >= targetLux
          ? 'PRELIMINARY'
          : estimatedAverageLux >= targetLux * 0.9
          ? 'WARNING'
          : 'FAIL',
      detail: `${estimatedAverageLux} Lux estimated vs ${targetLux} Lux target (${recommendedFixtures} fixtures). Preliminary Lumen Method average only.`,
      layer: 'Preliminary Recommendation',
      reference: roomPreset.referenceNote,
    },
    {
      id: 'shr_spacing',
      label: 'Fixture Spacing Ratio (SHR = S / hm)',
      status: shrStatus === 'PASS' ? 'PRELIMINARY' : 'WARNING',
      detail: `Actual SHR = ${actualSHR} (Spacing ${spacingX_m}m × ${spacingY_m}m, hm = ${hm}m) vs guideline ≤ ${maxRecommendedSHR}.`,
      layer: 'Engineering Assumption',
    },
    {
      id: 'lpd',
      label: 'Lighting Power Density (LPD)',
      status: powerDensityWPerM2 <= roomPreset.lpdReferenceWPerM2 * 1.15 ? 'PASS' : 'WARNING',
      detail: `${powerDensityWPerM2} W/m² (${luminousEfficacyLmPerW} lm/W efficacy; benchmark ~${roomPreset.lpdReferenceWPerM2} W/m²).`,
      layer: 'Preliminary Recommendation',
    },
    {
      id: 'photometric_sim',
      label: 'Actual Lux Uniformity (Uo) & Glare (UGR)',
      status: 'REQUIRES ENGINEER VERIFICATION',
      detail:
        'Lumen Method estimates average illuminance only; actual uniformity (Emin/Eavg) and glare require IES/LDT photometric simulation (e.g., DIALux/Relux).',
      layer: 'Standard Requirement',
    },
    {
      id: 'fan_clearance',
      label: 'Ceiling Fan Blade Clearance & Spacing',
      status: ceilingFan.clearanceStatus,
      detail: `${ceilingFan.recommendedCount} × ${ceilingFan.recommendedSweepInch}" fans (${ceilingFan.gridRows}×${ceilingFan.gridCols}), est. clearance ${ceilingFan.clearanceHeightM} m.`,
      layer: 'Preliminary Recommendation',
    },
  ];

  const verification: VerificationSummary = {
    overallStatus: deriveOverallVerificationStatus(checks),
    checks,
    assumptions: [
      `Room Index K = ${roomIndexK} with Reflectance Profile ${input.reflectanceProfile.replace(/_/g, '/')} and user UF = ${uf}, MF = ${mf}.`,
      `Working plane height = ${workingPlaneHeightM} m; effective mounting height hm = ${hm} m.`,
      'Preliminary 2D lux distribution uses a generic cosine beam model without furniture obstructions or exact IES candela files.',
    ],
    limitations: [
      'Do NOT claim verified Lux uniformity (Emin/Eavg) or UGR glare compliance from the Lumen Method alone.',
      'Confirm luminaire UF table, maintained lumen depreciation (L70/L80), and emergency egress code compliance with a lighting engineer.',
    ],
    references: [
      'BNBC 2020 Part 8 Chapter 1 (Electrical & Illumination Design Guidance — verify project-specific room table)',
      'CIE / ISO 8995-1 (Indoor Workplace Lighting — Lumen Method basis)',
    ],
  };

  const formulaUsed = `Φ_req = (E × A) / (UF × MF) = (${targetLux} × ${areaM2}) / (${uf} × ${mf}) = ${totalLumensRequired} lm  |  N = ${totalLumensRequired} / ${lumens} = ${exactFixturesRequired} → ${minFixturesRequired} min (chosen: ${recommendedFixtures} fixtures, ${gridRows}×${gridCols} → ${estimatedAverageLux} Lux)`;

  const steps: string[] = [
    `1. Room Area A = ${safeL} m × ${safeW} m = ${areaM2} m² (${areaSqFt} sq.ft)`,
    `2. Mounting Height above Work Plane hm = ${safeH} − ${workingPlaneHeightM}${suspensionDropM > 0 ? ` − ${suspensionDropM}` : ''} = ${hm} m | Room Index K = (${safeL}×${safeW}) / (${hm}×(${safeL}+${safeW})) = ${roomIndexK}`,
    `3. Total Required Lumens Φ_req = (${targetLux} × ${areaM2}) / (${uf} × ${mf}) = ${totalLumensRequired} lm`,
    `4. Exact Fixtures Needed N = ${totalLumensRequired} / ${lumens} = ${exactFixturesRequired} → Minimum ${minFixturesRequired} fixtures (${exactMinOption.rows}×${exactMinOption.cols}, ${exactMinOption.achievedLux} Lux)${symmetricalOption.fixtureCount !== minFixturesRequired ? ` | Optional Symmetrical Grid: ${symmetricalOption.fixtureCount} fixtures (${symmetricalOption.rows}×${symmetricalOption.cols}, ${symmetricalOption.achievedLux} Lux)` : ''}`,
    `5. Chosen Layout (${gridRows}×${gridCols} = ${recommendedFixtures} fixtures): Achieved E_avg = (${recommendedFixtures} × ${lumens} × ${uf} × ${mf}) / ${areaM2} = ${estimatedAverageLux} Lux`,
    `6. Total Lighting Load = ${recommendedFixtures} × ${watts} W = ${totalLightingWatts} W | Power Density = ${powerDensityWPerM2} W/m² | Spacing ${spacingX_m} m × ${spacingY_m} m (SHR = ${actualSHR} vs ≤ ${maxRecommendedSHR})`,
  ];

  const recommendationEn = `Install ${recommendedFixtures} × ${watts}W (${lumens} lm) luminaires in a ${gridRows}×${gridCols} grid (${spacingX_m}m × ${spacingY_m}m spacing) for an estimated average ${estimatedAverageLux} Lux (${powerDensityWPerM2} W/m²). ${
    input.includeEmergencyLighting
      ? `Connect at least ${emergencyFixtureCount} fixtures to an emergency battery/IPS circuit (${input.emergencyBackupHours}h backup) plus ${exitSignCount} illuminated EXIT sign(s). `
      : ''
  }Verify exact uniformity with manufacturer IES files before final procurement.`;

  const recommendationBn = `রুমের (${areaM2} বর্গমিটার) আনুমানিক ${estimatedAverageLux} লাক্স আলোর জন্য ${gridRows}×${gridCols} গ্রিডে মোট ${recommendedFixtures}টি ${watts}W (${lumens} lm) লাইট (দূরত্ব ${spacingX_m}m × ${spacingY_m}m) বসানোর সুপারিশ করা হলো। চূড়ান্ত ইউনিফর্মিটি নিশ্চিত করতে ম্যানুফ্যাকচারার IES ডাটা দিয়ে যাচাই করুন।`;

  return {
    isValid: validationErrors.length === 0,
    validationErrors,
    warnings,
    projectName: input.projectName.trim() || 'Lighting Design',
    roomName: input.roomName.trim() || roomPreset.name,
    dimUnit: input.dimUnit,
    lengthM: safeL,
    widthM: safeW,
    ceilingHeightM: safeH,
    workingPlaneHeightM,
    mountingHeightAboveWorkPlaneM: hm,
    areaM2,
    areaSqFt,
    roomIndexK,
    suggestedUF,
    targetLux,
    lumensPerFixture: lumens,
    lampWattageW: watts,
    luminousEfficacyLmPerW,
    utilizationFactor: uf,
    maintenanceFactor: mf,
    totalLumensRequired,
    exactFixturesRequired,
    minFixturesRequired,
    layoutMode,
    exactMinOption,
    symmetricalOption,
    recommendedFixtures,
    gridRows,
    gridCols,
    totalLumensInstalled,
    estimatedAverageLux,
    spacingX_m,
    spacingY_m,
    wallOffsetX_m,
    wallOffsetY_m,
    actualSHR,
    maxRecommendedSHR,
    shrStatus,
    totalLightingWatts,
    powerDensityWPerM2,
    referenceLpdWPerM2: roomPreset.lpdReferenceWPerM2,
    emergencyLighting: {
      enabled: input.includeEmergencyLighting,
      emergencyFixtureCount,
      emergencyWattsTotal,
      backupHours: input.emergencyBackupHours,
      exitSignCount,
      note: input.includeEmergencyLighting
        ? `${emergencyFixtureCount} of ${recommendedFixtures} luminaires (${input.emergencyCoveragePercent}%) designated on emergency backup (${input.emergencyBackupHours} hr) + ${exitSignCount} EXIT sign(s).`
        : 'Emergency lighting option not enabled.',
    },
    fixtures,
    preliminaryLuxGrid,
    preliminaryMinLux,
    preliminaryMaxLux,
    simulationDisclaimer:
      'Preliminary Lumen Method & point-estimate visualization only. Actual Lux uniformity (Emin/Eavg) and glare (UGR) depend on exact luminaire IES photometry, furniture, and surface finishes and must be verified via photometric simulation.',
    ceilingFan,
    verification,
    formulaUsed,
    steps,
    recommendationEn,
    recommendationBn,
  };
}
