import React, { useMemo, useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { PageId, PhaseType, SavedCalculation } from '../types/electrical';
import { MotorResult, calculateMotor } from '../utils/calculations';
import {
  VerificationCheckItem,
  VerificationSummary,
  deriveOverallVerificationStatus,
  round2,
} from '../utils/electricalCore';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface MotorPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

type StarterOverride = 'auto' | 'DOL Starter' | 'Star-Delta Starter' | 'Soft Starter' | 'VFD';

export function MotorPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: MotorPageProps) {
  const [unit, setUnit] = useState<'HP' | 'kW'>('HP');
  const [rating, setRating] = useState<string>('');
  const [phase, setPhase] = useState<PhaseType>('3-phase');
  const [voltage, setVoltage] = useState<string>('415');
  const [efficiency, setEfficiency] = useState<string>('0.88');
  const [pf, setPf] = useState<string>('0.85');
  const [starterOverride, setStarterOverride] = useState<StarterOverride>('auto');
  const [cableLengthM, setCableLengthM] = useState<string>('');
  const [faultLevelKa, setFaultLevelKa] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<MotorResult | null>(null);

  const effectiveStarter = useMemo(() => {
    if (!result) return null;
    if (starterOverride === 'auto') {
      return {
        label: result.starterType,
        startAmps: result.startingCurrentSelected,
        overridden: false,
      };
    }
    const mult =
      starterOverride === 'DOL Starter'
        ? 6.5
        : starterOverride === 'Star-Delta Starter'
        ? 2.2
        : starterOverride === 'Soft Starter'
        ? 2.8
        : 1.5;
    return {
      label: starterOverride,
      startAmps: round2(result.flcAmps * mult),
      overridden: true,
    };
  }, [result, starterOverride]);

  const verification = useMemo<VerificationSummary | undefined>(() => {
    if (!result || !effectiveStarter) return undefined;
    const lenM = parseFloat(cableLengthM);
    const hasLength = Number.isFinite(lenM) && lenM > 0;
    const faultKa = parseFloat(faultLevelKa);
    const hasFault = Number.isFinite(faultKa) && faultKa > 0;

    const checks: VerificationCheckItem[] = [
      {
        id: 'flc_calc',
        label: 'Full Load Current (FLC) Calculation',
        status: 'PASS',
        layer: 'Standard Requirement',
        detail: `FLC = ${result.flcAmps} A at ${voltage}V (${phase}), η=${efficiency}, PF=${pf}. Verify exact nameplate FLA before final overload setting.`,
      },
      {
        id: 'starter_sel',
        label: 'Starter & Starting Current Coordination',
        status:
          effectiveStarter.label === 'DOL Starter' && result.powerHP > 7.5
            ? 'WARNING'
            : 'PASS',
        layer: 'Engineering Assumption',
        detail: `${effectiveStarter.label} selected (~${effectiveStarter.startAmps} A estimated starting peak). ${
          effectiveStarter.label === 'DOL Starter' && result.powerHP > 7.5
            ? 'DOL above 7.5 HP may cause excessive voltage dip on local transformer/generator — verify utility limit.'
            : 'Suitable starting method for motor rating; confirm torque requirement of driven load.'
        }`,
      },
      {
        id: 'olr_mccb',
        label: 'Overload Relay vs Motor-Duty Breaker',
        status: 'PRELIMINARY',
        layer: 'Preliminary Recommendation',
        detail: `Thermal OLR set at ${result.overloadSettingMin}–${result.overloadSettingMax} A (95–105% FLC); Breaker ${result.mccbRating} A ${
          result.mccbRating <= 63 ? 'Type-D MCB / MPCB' : 'Motor-Duty MCCB (Magnetic Trip)'
        }. Verify IEC 60947-4-1 Type-2 coordination chart.`,
      },
      {
        id: 'vd_check',
        label: 'Running & Starting Voltage Drop Check',
        status: hasLength ? 'REQUIRES ENGINEER VERIFICATION' : 'DATA REQUIRED',
        layer: 'Standard Requirement',
        detail: hasLength
          ? `Feeder length ${lenM} m entered (${result.cableSpec}). Verify running voltage drop (≤5%) and starting dip in Cable Sizing module using manufacturer R/X impedance.`
          : 'Cable route length (m) not entered — running & starting voltage drop cannot be confirmed without feeder length.',
      },
      {
        id: 'sc_check',
        label: 'Short-Circuit Breaking Capacity (Icu / Ics)',
        status: hasFault ? 'REQUIRES ENGINEER VERIFICATION' : 'DATA REQUIRED',
        layer: 'Standard Requirement',
        detail: hasFault
          ? `Prospective fault level ${faultKa} kA entered — ensure selected ${result.mccbRating} A breaker Ics ≥ ${faultKa} kA.`
          : 'Prospective short-circuit current (kA) at MCC/DB not entered — verify breaker breaking capacity from fault study.',
      },
    ];

    const overallStatus = deriveOverallVerificationStatus(checks);
    return {
      overallStatus,
      checks,
      assumptions: [
        `Supply nominal voltage ${voltage}V (${phase === '3-phase' ? '400V 3-Phase nominal / 415V transformer secondary supported' : '230V 1-Phase'}) at 50 Hz.`,
        'Locked-rotor DOL starting current assumed ≈ 6.5 × FLC; actual LRC depends on motor IEC design class.',
        'Breaker rating separates magnetic trip / frame selection from thermal overload relay protection.',
      ],
      limitations: [
        overallStatus === 'DATA REQUIRED'
          ? 'Feeder sizing is preliminary until cable length and prospective fault level (kA) are entered and verified.'
          : 'Confirm exact motor nameplate FLA, service factor, and IEC Type-2 contactor/breaker coordination table.',
      ],
      references: [
        'BNBC 2020 Part 8 Chapter 1 — Motor Circuits & Feeder Protection',
        'IEC 60947-4-1 — Contactors & Motor Starters (Type-1 / Type-2 Coordination)',
        'Motor Manufacturer Nameplate & Datasheet (Final FLA & Service Factor)',
      ],
    };
  }, [result, effectiveStarter, cableLengthM, faultLevelKa, voltage, phase, efficiency, pf]);

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const r = parseFloat(rating);
    const v = parseFloat(voltage);
    const eff = parseFloat(efficiency);
    const p = parseFloat(pf);

    if (isNaN(r) || r <= 0) {
      setErrorMsg('Enter a valid motor power rating (HP or kW).');
      return;
    }
    if (isNaN(v) || v <= 0 || isNaN(eff) || eff <= 0.3 || eff > 1 || isNaN(p) || p <= 0.3 || p > 1) {
      setErrorMsg('Voltage, efficiency (0.3–1.0), and power factor must be valid.');
      return;
    }
    setErrorMsg(null);
    const calc = calculateMotor({ unit, rating: r, phase, voltage: v, efficiency: eff, pf: p });
    setResult(calc);

    const chosenStarter = starterOverride === 'auto' ? calc.starterType : starterOverride;
    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `Motor ${calc.powerHP} HP (${chosenStarter})`,
      calculatorId: 'motor',
      calculatorTitle: 'Motor Protection & Starter Sizing',
      createdAt: new Date().toISOString(),
      verificationStatus: cableLengthM && faultLevelKa ? 'PRELIMINARY' : 'DATA REQUIRED',
      summary: `FLC ${calc.flcAmps}A @ ${v}V · ${calc.mccbRating}A Breaker · ${calc.cableSpec}`,
      primaryAnswer: `FLC ${calc.flcAmps} A · ${chosenStarter}`,
      inputs: { unit, rating: r, phase, voltage: v, efficiency: eff, pf: p, starter: chosenStarter },
      resultSnapshot: {
        formulaUsed: calc.formulaUsed,
        steps: calc.steps,
        metrics: [
          { label: 'Full Load Current', value: `${calc.flcAmps} A` },
          { label: 'Starter Selection', value: chosenStarter },
          { label: 'MCCB / MCB Size', value: `${calc.mccbRating} A` },
          { label: 'Motor Cable', value: calc.cableSpec },
        ],
        recommendationEn: calc.recommendationEn,
        recommendationBn: calc.recommendationBn,
      },
    });
  };

  return (
    <CalculatorShell
      pageId="motor"
      iconName="Cog"
      title="Motor Protection & Starter Calculator"
      description="Full Load Current, DOL / Star-Delta / Soft Starter / VFD selection, overload relay range, breaker, and motor feeder cable sizing."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={errorMsg}
    >
      <form
        onSubmit={handleCalculate}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="motor-rating"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Motor Shaft Rating (HP / kW)
            </label>
            <div className="flex gap-1.5">
              <input
                id="motor-rating"
                type="number"
                step="any"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                placeholder="e.g. 15"
                className="flex-1 h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <select
                aria-label="Motor power unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'HP' | 'kW')}
                className="h-12 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="HP">HP</option>
                <option value="kW">kW</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Phase &amp; System Voltage
            </label>
            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setPhase('3-phase');
                  setVoltage('415');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                  phase === '3-phase' && voltage === '415'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                3Φ 415V
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('3-phase');
                  setVoltage('400');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                  phase === '3-phase' && voltage === '400'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                3Φ 400V
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('1-phase');
                  setVoltage('230');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                  phase === '1-phase'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                1Φ 230V
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="motor-v"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Exact Line Voltage (V)
            </label>
            <input
              id="motor-v"
              type="number"
              value={voltage}
              onChange={(e) => setVoltage(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="motor-eff"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Efficiency η (0.75 – 0.96)
            </label>
            <input
              id="motor-eff"
              type="number"
              step="0.01"
              value={efficiency}
              onChange={(e) => setEfficiency(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="motor-pf"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Power Factor (PF)
            </label>
            <input
              id="motor-pf"
              type="number"
              step="0.01"
              value={pf}
              onChange={(e) => setPf(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="motor-starter"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Starter Type Selection
            </label>
            <select
              id="motor-starter"
              value={starterOverride}
              onChange={(e) => setStarterOverride(e.target.value as StarterOverride)}
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              <option value="auto">Auto-Recommended (by HP)</option>
              <option value="DOL Starter">DOL Starter (≈6.5× FLC)</option>
              <option value="Star-Delta Starter">Star-Delta Starter (≈2.2× FLC)</option>
              <option value="Soft Starter">Soft Starter (≈2.8× FLC)</option>
              <option value="VFD">VFD / Inverter Drive (≈1.5× FLC)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="motor-len"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Feeder Cable Length (m) — Optional
            </label>
            <input
              id="motor-len"
              type="number"
              step="any"
              value={cableLengthM}
              onChange={(e) => setCableLengthM(e.target.value)}
              placeholder="e.g. 25 (for V-drop check)"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="motor-sc"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Prospective Fault Level (kA) — Optional
            </label>
            <input
              id="motor-sc"
              type="number"
              step="any"
              value={faultLevelKa}
              onChange={(e) => setFaultLevelKa(e.target.value)}
              placeholder="e.g. 10 or 25 kA"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Calculator className="w-5 h-5" />
            <span>Calculate Motor Feeder</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRating('');
              setCableLengthM('');
              setFaultLevelKa('');
              setResult(null);
              setErrorMsg(null);
            }}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {result && effectiveStarter && (
        <ResultCard
          calculatorId="motor"
          calculatorTitle="Induction Motor Protection & Feeder Design"
          defaultProjectName={`${result.powerHP} HP Motor (${effectiveStarter.label})`}
          primaryLabel={`Full Load Current & Starter (${result.powerHP} HP / ${result.powerKW} kW @ ${voltage}V)`}
          primaryAnswer={`${result.flcAmps} A  ·  ${effectiveStarter.label}`}
          metrics={[
            { label: 'Starting Current (Selected)', value: `${effectiveStarter.startAmps} A` },
            { label: 'DOL Starting Current (≈6.5×)', value: `${result.startingCurrentDOL} A` },
            { label: 'Overload Relay Setting', value: `${result.overloadSettingMin} – ${result.overloadSettingMax} A` },
            {
              label: 'Motor-Duty Breaker (Trip)',
              value: `${result.mccbRating} A ${result.mccbRating <= 63 ? 'Type-D MCB' : 'MCCB'}`,
            },
            { label: 'Feeder Cable + ECC', value: result.cableSpec },
            { label: 'Shaft Rating', value: `${result.powerHP} HP (${result.powerKW} kW)` },
          ]}
          formulaUsed={result.formulaUsed}
          steps={result.steps}
          recommendationEn={result.recommendationEn}
          recommendationBn={result.recommendationBn}
          inputsRecord={{
            unit,
            rating,
            phase,
            voltage,
            efficiency,
            pf,
            starter: effectiveStarter.label,
            cableLengthM: cableLengthM || 'Not provided',
            faultLevelKa: faultLevelKa || 'Not provided',
          }}
          verification={verification}
          onSaveProject={onSaveProject}
        />
      )}
    </CalculatorShell>
  );
}
