import React, { useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { EARTHING_TARGETS, SOIL_RESISTIVITY_TABLE } from '../data/bnbcData';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  EarthingResult,
  LightningResult,
  calculateEarthing,
  calculateLightning,
} from '../utils/calculations';
import {
  VerificationCheckItem,
  VerificationSummary,
  deriveOverallVerificationStatus,
} from '../utils/electricalCore';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface EarthingLightningPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

export function EarthingLightningPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: EarthingLightningPageProps) {
  const [tab, setTab] = useState<'earthing' | 'lightning'>('earthing');

  // Earthing state
  const [soilId, setSoilId] = useState('alluvial_clay');
  const [soilRho, setSoilRho] = useState('35');
  const [targetId, setTargetId] = useState('substation');
  const [targetOhm, setTargetOhm] = useState('1.0');
  const [rodLength, setRodLength] = useState('3.0');
  const [rodDiameter, setRodDiameter] = useState('16');
  const [measuredOhm, setMeasuredOhm] = useState('');
  const [earthResult, setEarthResult] = useState<EarthingResult | null>(null);

  // Lightning state
  const [bLength, setBLength] = useState('');
  const [bWidth, setBWidth] = useState('');
  const [bHeight, setBHeight] = useState('');
  const [tdDays, setTdDays] = useState('70');
  const [structFactor, setStructFactor] = useState('1.5');
  const [lpsResult, setLpsResult] = useState<LightningResult | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const buildEarthVerification = (res: EarthingResult): VerificationSummary => {
    const target = parseFloat(targetOhm) || 1.0;
    const measured = parseFloat(measuredOhm);
    const hasMeasured = Number.isFinite(measured) && measured > 0;
    const checks: VerificationCheckItem[] = [
      {
        id: 'dwight_calc',
        label: "Theoretical Parallel Electrode Design (Dwight's Formula)",
        status: res.targetMet ? 'PRELIMINARY' : 'FAIL',
        layer: 'Preliminary Recommendation',
        detail: res.targetMet
          ? `Estimated ${res.requiredRods} rods (${rodLength}m × ${rodDiameter}mm) yield ≈ ${res.achievedResistance} Ω ≤ target ${target} Ω assuming uniform soil ρ = ${soilRho} Ω·m.`
          : `TARGET NOT MET — REDESIGN REQUIRED: Even ${res.requiredRods} parallel rods yield ${res.achievedResistance} Ω (> target ${target} Ω) in ${soilRho} Ω·m soil. Do NOT construct ${res.requiredRods} shallow rods.`,
      },
      {
        id: 'spacing_check',
        label: 'Minimum Pit-to-Pit Spacing',
        status: 'PASS',
        layer: 'Standard Requirement',
        detail: `Maintain at least ${res.recommendedSpacingM} m spacing (≥ 2× rod length) between adjacent earth pits to minimize mutual interference.`,
      },
      {
        id: 'field_test',
        label: 'Site Fall-of-Potential Earth Tester Measurement',
        status: !hasMeasured
          ? 'DATA REQUIRED'
          : measured <= target
          ? 'PASS'
          : 'FAIL',
        layer: 'Standard Requirement',
        detail: !hasMeasured
          ? 'Site measurement not entered — theoretical soil calculation alone NEVER confirms final earthing compliance. Test installed grid with a calibrated 3-point earth tester.'
          : measured <= target
          ? `Field-measured earth resistance (${measured} Ω) meets target limit (≤ ${target} Ω). Document dry-season test log.`
          : `Field-measured resistance (${measured} Ω) EXCEEDS target (${target} Ω). Add parallel pits, deeper driven rods, or bentonite/salt-charcoal backfill treatment.`,
      },
    ];
    const overallStatus = deriveOverallVerificationStatus(checks);
    return {
      overallStatus,
      checks,
      assumptions: [
        `Uniform soil resistivity ρ = ${soilRho} Ω·m assumed across electrode depth (${rodLength} m).`,
        'Seasonal dry-soil moisture variation in Bangladesh can increase resistance by 30%–60%.',
      ],
      limitations: [
        !hasMeasured
          ? 'Theoretical pit count only — site soil resistivity test (Wenner 4-pin) and post-installation earth tester verification are mandatory.'
          : measured <= target
          ? 'Field-measured earth resistance meets target requirement; retain calibration certificate and seasonal test records.'
          : 'Measured earth resistance exceeds design target — corrective earthing expansion required.',
      ],
      references: [
        'Typical practice — verify project earthing targets from BNBC 2020 Part 8 Ch. 1 / utility specification',
        'IEEE Std 80 / BS 7430 — Code of Practice for Protective Earthing (Dwight’s Formula)',
      ],
    };
  };

  const buildLpsVerification = (res: LightningResult): VerificationSummary => {
    const checks: VerificationCheckItem[] = [
      {
        id: 'lps_risk',
        label: 'Preliminary Lightning Collection Area & Risk Estimate',
        status: 'REQUIRES ENGINEER VERIFICATION',
        layer: 'Preliminary Recommendation',
        detail: `Ad = ${res.collectionAreaM2.toLocaleString()} m², expected strikes Nd = ${res.annualStrikesNd}/yr → Preliminary ${res.lpsClass}. Complete IEC 62305-2 full risk assessment (R1–R4) for final approval.`,
      },
      {
        id: 'lps_earth',
        label: 'LPS Earthing & Surge Protection (SPD)',
        status: 'PRELIMINARY',
        layer: 'Standard Requirement',
        detail: `Provide ${res.downConductors} down conductors, roof mesh ${res.meshSizeM}, dedicated LPS earth pits (<10 Ω bonded to main earth bar), and Type 1+2 SPDs at MDB.`,
      },
    ];
    return {
      overallStatus: deriveOverallVerificationStatus(checks),
      checks,
      assumptions: [
        `Local thunderstorm activity Td = ${tdDays} days/year (typical Bangladesh range 60–90).`,
        'Surrounding structure shielding and incoming service line factors require site-specific IEC 62305-2 input.',
      ],
      limitations: [
        'Preliminary lightning risk screening based on structure geometry and local thunderstorm days (Td). Full IEC 62305-2 / BNBC design verification is required.',
      ],
      references: [
        'BNBC 2020 Part 8 Chapter 1 — Lightning Protection of Buildings',
        'IEC 62305-1 / 62305-2 / 62305-3 — Protection Against Lightning',
      ],
    };
  };

  const handleEarthCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const rho = parseFloat(soilRho);
    const target = parseFloat(targetOhm);
    const len = parseFloat(rodLength);
    const dia = parseFloat(rodDiameter);

    if (isNaN(rho) || rho <= 0 || isNaN(target) || target <= 0 || isNaN(len) || len <= 0 || isNaN(dia) || dia <= 0) {
      setErrorMsg('Enter valid soil resistivity, target resistance, and rod dimensions.');
      setEarthResult(null);
      return;
    }
    setErrorMsg(null);
    const res = calculateEarthing({
      soilResistivity: rho,
      targetResistance: target,
      rodLengthM: len,
      rodDiameterMm: dia,
    });
    setEarthResult(res);

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `Earthing (${res.requiredRods} Pits · ${res.achievedResistance} Ω)`,
      calculatorId: 'earthing',
      calculatorTitle: 'Earthing Calculation',
      createdAt: new Date().toISOString(),
      summary: `ρ=${rho} Ω·m · Target ≤${target}Ω · ${res.requiredRods} Rods (${len}m)`,
      primaryAnswer: `${res.requiredRods} Earth Pits (${res.achievedResistance} Ω)`,
      inputs: { rho, target, len, dia },
      resultSnapshot: {
        formulaUsed: res.formulaUsed,
        steps: res.steps,
        metrics: [
          { label: 'Required Rods / Pits', value: `${res.requiredRods} Nos` },
          { label: 'Achieved Resistance', value: `${res.achievedResistance} Ω` },
          { label: 'Single Rod Resistance', value: `${res.singleRodResistance} Ω` },
          { label: 'Min Pit Spacing', value: `${res.recommendedSpacingM} m` },
        ],
        recommendationEn: res.recommendationEn,
        recommendationBn: res.recommendationBn,
      },
    });
  };

  const handleLpsCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const L = parseFloat(bLength);
    const W = parseFloat(bWidth);
    const H = parseFloat(bHeight);
    const Td = parseFloat(tdDays);
    const sf = parseFloat(structFactor);

    if (isNaN(L) || L <= 0 || isNaN(W) || W <= 0 || isNaN(H) || H <= 0) {
      setErrorMsg('Enter valid building length (L), width (W), and height (H) in meters.');
      setLpsResult(null);
      return;
    }
    setErrorMsg(null);
    const res = calculateLightning({
      lengthM: L,
      widthM: W,
      heightM: H,
      thunderstormDaysTd: isNaN(Td) ? 70 : Td,
      structureFactor: isNaN(sf) ? 1.5 : sf,
    });
    setLpsResult(res);

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `Lightning LPS (${res.lpsClass})`,
      calculatorId: 'earthing',
      calculatorTitle: 'Lightning Protection (IEC 62305)',
      createdAt: new Date().toISOString(),
      summary: `${L}×${W}×${H}m · Risk: ${res.riskLevel} · ${res.downConductors} Down Conductors`,
      primaryAnswer: `${res.lpsClass} (${res.riskLevel} Risk)`,
      inputs: { L, W, H, Td, sf },
      resultSnapshot: {
        formulaUsed: res.formulaUsed,
        steps: res.steps,
        metrics: [
          { label: 'LPS Class', value: res.lpsClass },
          { label: 'Collection Area (Ad)', value: `${res.collectionAreaM2.toLocaleString()} m²` },
          { label: 'Roof Mesh Size', value: res.meshSizeM },
          { label: 'Down Conductors', value: `${res.downConductors} Nos` },
        ],
        recommendationEn: res.recommendationEn,
        recommendationBn: res.recommendationBn,
      },
    });
  };

  return (
    <CalculatorShell
      pageId="earthing"
      iconName="CloudLightning"
      title="Earthing & Lightning Protection"
      description="Calculate earthing pit counts from soil resistivity and editable target ohms (Dwight’s formula), plus preliminary IEC 62305 lightning risk assessment."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
    >
      {/* Tab Switcher */}
      <div className="no-print flex gap-2">
        <button
          type="button"
          onClick={() => {
            setTab('earthing');
            setErrorMsg(null);
          }}
          className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer ${
            tab === 'earthing'
              ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          1. Earthing Pit & Rod Calculator
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('lightning');
            setErrorMsg(null);
          }}
          className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer ${
            tab === 'lightning'
              ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          2. Lightning Protection (LPS) Risk
        </button>
      </div>

      {tab === 'earthing' ? (
        <>
          <form
            onSubmit={handleEarthCalculate}
            className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="earth-soil"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Soil Type
                </label>
                <select
                  id="earth-soil"
                  value={soilId}
                  onChange={(e) => {
                    setSoilId(e.target.value);
                    const found = SOIL_RESISTIVITY_TABLE.find((s) => s.id === e.target.value);
                    if (found) setSoilRho(String(found.resistivityOhmM));
                  }}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  {SOIL_RESISTIVITY_TABLE.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.range})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="earth-rho"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Soil Resistivity ρ (Ω·m)
                </label>
                <input
                  id="earth-rho"
                  type="number"
                  step="any"
                  value={soilRho}
                  onChange={(e) => setSoilRho(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="earth-app"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Application Target (Typical Practice — Editable)
                </label>
                <select
                  id="earth-app"
                  value={targetId}
                  onChange={(e) => {
                    setTargetId(e.target.value);
                    const found = EARTHING_TARGETS.find((t) => t.id === e.target.value);
                    if (found) setTargetOhm(String(found.targetOhm));
                  }}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  {EARTHING_TARGETS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} (≤ {t.targetOhm} Ω)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="earth-target"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Target Earth Resistance (Ω)
                </label>
                <input
                  id="earth-target"
                  type="number"
                  step="0.1"
                  value={targetOhm}
                  onChange={(e) => setTargetOhm(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="earth-len"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Electrode Rod Length (Meters)
                </label>
                <input
                  id="earth-len"
                  type="number"
                  step="0.5"
                  value={rodLength}
                  onChange={(e) => setRodLength(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="earth-dia"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Rod / GI Pipe Diameter (mm)
                </label>
                <input
                  id="earth-dia"
                  type="number"
                  value={rodDiameter}
                  onChange={(e) => setRodDiameter(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor="earth-measured"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Measured Field Earth Resistance (Ω) — Optional (Enter after 3-Point Earth Tester Test)
                </label>
                <input
                  id="earth-measured"
                  type="number"
                  step="0.05"
                  value={measuredOhm}
                  onChange={(e) => setMeasuredOhm(e.target.value)}
                  placeholder="Leave blank for theoretical preliminary design only (e.g. 0.85)"
                  className="w-full max-w-md h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <Calculator className="w-5 h-5" />
                <span>Calculate Earth Pits</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSoilId('alluvial_clay');
                  setSoilRho('35');
                  setTargetId('substation');
                  setTargetOhm('1.0');
                  setRodLength('3.0');
                  setRodDiameter('16');
                  setMeasuredOhm('');
                  setEarthResult(null);
                  setErrorMsg(null);
                }}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </form>

          {earthResult && (
            <ResultCard
              calculatorId="earthing"
              calculatorTitle="Earthing System Design"
              defaultProjectName={`Earthing ${earthResult.targetMet ? `${earthResult.requiredRods} Pits` : 'REDESIGN REQUIRED'} (${earthResult.achievedResistance} Ω)`}
              primaryLabel={
                earthResult.targetMet
                  ? 'Required Parallel Earthing Pits (Theoretical Design)'
                  : 'Target Resistance NOT Met — Redesign Required'
              }
              primaryAnswer={
                earthResult.targetMet
                  ? `${earthResult.requiredRods} Rods / Pits  (≈ ${earthResult.achievedResistance} Ω)`
                  : `TARGET NOT MET (${earthResult.achievedResistance} Ω > ${earthResult.targetResistance} Ω)`
              }
              statusBadge={{
                text: earthResult.targetMet
                  ? `PRELIMINARY MET (≤ ${earthResult.targetResistance} Ω)`
                  : 'FAIL — TARGET NOT MET (Redesign Required)',
                variant: earthResult.targetMet ? 'warn' : 'fail',
              }}
              metrics={[
                { label: 'Single Rod Resistance', value: `${earthResult.singleRodResistance} Ω` },
                { label: 'Combined Resistance (Calc)', value: `${earthResult.achievedResistance} Ω` },
                { label: 'Min Rod Spacing', value: `${earthResult.recommendedSpacingM} m` },
                { label: 'Target Resistance', value: `≤ ${targetOhm} Ω` },
                ...(measuredOhm
                  ? [{ label: 'Field Measured Value', value: `${measuredOhm} Ω` }]
                  : []),
              ]}
              formulaUsed={earthResult.formulaUsed}
              steps={earthResult.steps}
              recommendationEn={earthResult.recommendationEn}
              recommendationBn={earthResult.recommendationBn}
              inputsRecord={{
                soilRho,
                targetOhm,
                rodLength,
                rodDiameter,
                measuredFieldOhm: measuredOhm || 'Not tested yet',
              }}
              verification={buildEarthVerification(earthResult)}
              onSaveProject={onSaveProject}
              extraContent={
                !earthResult.targetMet ? (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-400 dark:border-rose-700 p-4 space-y-2 text-xs text-rose-950 dark:text-rose-100">
                    <p className="font-extrabold uppercase tracking-wide">
                      TARGET NOT MET — REDESIGN REQUIRED
                    </p>
                    <p>
                      Even 24 parallel {rodLength} m rods yield {earthResult.achievedResistance} Ω, which exceeds your target of {earthResult.targetResistance} Ω. Recommended engineering alternatives:
                    </p>
                    <ul className="list-disc pl-5 space-y-1">
                      {earthResult.redesignSuggestions.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                ) : undefined
              }
            />
          )}
        </>
      ) : (
        <>
          <form
            onSubmit={handleLpsCalculate}
            className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label
                  htmlFor="lps-l"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Building Length L (m)
                </label>
                <input
                  id="lps-l"
                  type="number"
                  step="any"
                  value={bLength}
                  onChange={(e) => setBLength(e.target.value)}
                  placeholder="e.g. 30"
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="lps-w"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Building Width W (m)
                </label>
                <input
                  id="lps-w"
                  type="number"
                  step="any"
                  value={bWidth}
                  onChange={(e) => setBWidth(e.target.value)}
                  placeholder="e.g. 20"
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="lps-h"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Building Height H (m)
                </label>
                <input
                  id="lps-h"
                  type="number"
                  step="any"
                  value={bHeight}
                  onChange={(e) => setBHeight(e.target.value)}
                  placeholder="e.g. 32"
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="lps-td"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Thunderstorm Days/Yr (BD: 60–90)
                </label>
                <input
                  id="lps-td"
                  type="number"
                  value={tdDays}
                  onChange={(e) => setTdDays(e.target.value)}
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="lps-sf"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Occupancy Risk Factor
                </label>
                <select
                  id="lps-sf"
                  value={structFactor}
                  onChange={(e) => setStructFactor(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="1.0">Residential (1.0)</option>
                  <option value="1.5">Commercial / High-Rise (1.5)</option>
                  <option value="2.0">Hospital / School / Factory (2.0)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <Calculator className="w-5 h-5" />
                <span>Assess Lightning Risk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBLength('');
                  setBWidth('');
                  setBHeight('');
                  setLpsResult(null);
                  setErrorMsg(null);
                }}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </form>

          {lpsResult && (
            <ResultCard
              calculatorId="earthing"
              calculatorTitle="Lightning Protection Risk Assessment (IEC 62305)"
              defaultProjectName={`LPS ${lpsResult.lpsClass} (${bLength}×${bWidth}×${bHeight}m)`}
              primaryLabel="IEC 62305 Preliminary Protection Level"
              primaryAnswer={`${lpsResult.lpsClass}  (${lpsResult.riskLevel} Risk)`}
              statusBadge={{
                text: lpsResult.lpsRequired ? 'LPS Mandatory' : 'Optional',
                variant: lpsResult.lpsRequired ? 'warn' : 'pass',
              }}
              metrics={[
                { label: 'Collection Coverage Area', value: `${lpsResult.collectionAreaM2.toLocaleString()} m²` },
                { label: 'Expected Strikes / Yr', value: `${lpsResult.annualStrikesNd}` },
                { label: 'Rolling Sphere / Mesh', value: `${lpsResult.rollingSphereRadiusM}m / ${lpsResult.meshSizeM}` },
                { label: 'Down Conductors', value: `${lpsResult.downConductors} Nos` },
              ]}
              formulaUsed={lpsResult.formulaUsed}
              steps={lpsResult.steps}
              recommendationEn={lpsResult.recommendationEn}
              recommendationBn={lpsResult.recommendationBn}
              inputsRecord={{ bLength, bWidth, bHeight, tdDays, structFactor }}
              verification={buildLpsVerification(lpsResult)}
              onSaveProject={onSaveProject}
            />
          )}
        </>
      )}
    </CalculatorShell>
  );
}
