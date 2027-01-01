import React, { useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import { SolarResult, calculateSolar } from '../utils/calculations';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface SolarPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

export function SolarPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: SolarPageProps) {
  const [inputMode, setInputMode] = useState<'monthly_units' | 'daily_kwh'>('monthly_units');
  const [energyValue, setEnergyValue] = useState<string>('');
  const [peakLoadW, setPeakLoadW] = useState<string>('2500');
  const [panelWatt, setPanelWatt] = useState<string>('550');
  const [sunHours, setSunHours] = useState<string>('4.5');
  const [systemVoltage, setSystemVoltage] = useState<12 | 24 | 48>(48);
  const [autonomyHours, setAutonomyHours] = useState<string>('6');
  const [batteryDoD, setBatteryDoD] = useState<string>('0.5');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<SolarResult | null>(null);

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const energy = parseFloat(energyValue);
    const peak = parseFloat(peakLoadW);
    const pw = parseFloat(panelWatt);
    const psh = parseFloat(sunHours);
    const auto = parseFloat(autonomyHours);
    const dod = parseFloat(batteryDoD);

    if (isNaN(energy) || energy <= 0) {
      setErrorMsg('Enter valid daily or monthly energy consumption (kWh).');
      return;
    }
    if (isNaN(peak) || peak <= 0 || isNaN(pw) || pw <= 0 || isNaN(psh) || psh <= 0) {
      setErrorMsg('Enter valid peak load, panel wattage, and peak sun hours.');
      return;
    }

    setErrorMsg(null);
    const calc = calculateSolar({
      inputMode,
      energyValue: energy,
      peakLoadW: peak,
      panelWatt: pw,
      sunHours: psh,
      systemVoltage,
      autonomyHours: isNaN(auto) ? 6 : auto,
      batteryDoD: isNaN(dod) ? 0.5 : dod,
    });
    setResult(calc);

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `Solar System (${calc.installedKWp} kWp · ${calc.panelCount} Panels)`,
      calculatorId: 'solar',
      calculatorTitle: 'Solar System Calculation',
      createdAt: new Date().toISOString(),
      summary: `${calc.panelCount}×${pw}W · Inverter ${calc.inverterKVA} kVA · Roof ${calc.roofAreaSqFt} sq.ft`,
      primaryAnswer: `${calc.installedKWp} kWp (${calc.panelCount} × ${pw}W)`,
      inputs: { inputMode, energyValue: energy, peakLoadW: peak, panelWatt: pw, systemVoltage },
      resultSnapshot: {
        formulaUsed: calc.formulaUsed,
        steps: calc.steps,
        metrics: [
          { label: 'Solar Panels', value: `${calc.panelCount} × ${pw}W (${calc.installedKWp} kWp)` },
          { label: 'Inverter Size', value: `${calc.inverterKVA} kVA` },
          { label: 'Battery Bank', value: `${calc.batteryBankAh} Ah (${systemVoltage}V)` },
          { label: 'Roof Area Needed', value: `${calc.roofAreaSqFt} sq.ft (${calc.roofAreaSqM} m²)` },
        ],
        recommendationEn: calc.recommendationEn,
        recommendationBn: calc.recommendationBn,
      },
    });
  };

  return (
    <CalculatorShell
      pageId="solar"
      iconName="Sun"
      title="Solar PV System Calculator (Bangladesh)"
      description="Rooftop solar sizing for panels, inverter kVA, battery bank Ah, MPPT controller, roof area, and net metering."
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
              htmlFor="solar-energy"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Energy Demand (kWh)
            </label>
            <div className="flex gap-1.5">
              <input
                id="solar-energy"
                type="number"
                step="any"
                value={energyValue}
                onChange={(e) => setEnergyValue(e.target.value)}
                placeholder="e.g. 450"
                className="flex-1 h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <select
                aria-label="Solar energy mode"
                value={inputMode}
                onChange={(e) => setInputMode(e.target.value as 'monthly_units' | 'daily_kwh')}
                className="h-12 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="monthly_units">Units/Month</option>
                <option value="daily_kwh">kWh/Day</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="solar-peak"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Peak Connected Load (Watts)
            </label>
            <input
              id="solar-peak"
              type="number"
              value={peakLoadW}
              onChange={(e) => setPeakLoadW(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="solar-panel"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Panel Rating (Standard 550W)
            </label>
            <select
              id="solar-panel"
              value={panelWatt}
              onChange={(e) => setPanelWatt(e.target.value)}
              className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            >
              <option value="550">550W Mono-PERC (BD Standard)</option>
              <option value="580">580W Bifacial N-Type</option>
              <option value="450">450W Mono-PERC</option>
              <option value="330">330W Poly/Mono</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Battery System Voltage (12 / 24 / 48V)
            </label>
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {([12, 24, 48] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setSystemVoltage(v)}
                  className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer ${
                    systemVoltage === v
                      ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {v}V
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="solar-backup"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Battery Backup Hours & Type
            </label>
            <div className="flex gap-1.5">
              <input
                id="solar-backup"
                type="number"
                value={autonomyHours}
                onChange={(e) => setAutonomyHours(e.target.value)}
                className="w-24 h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
              <select
                aria-label="Battery depth of discharge"
                value={batteryDoD}
                onChange={(e) => setBatteryDoD(e.target.value)}
                className="flex-1 h-11 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="0.5">Tall Tubular (50% DoD)</option>
                <option value="0.8">LiFePO4 Lithium (80% DoD)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="solar-psh"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Peak Sun Hours (BD Avg 4.5 hrs)
            </label>
            <input
              id="solar-psh"
              type="number"
              step="0.1"
              value={sunHours}
              onChange={(e) => setSunHours(e.target.value)}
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
            <span>Calculate Solar System</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEnergyValue('');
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

      {result && (
        <ResultCard
          calculatorId="solar"
          calculatorTitle="Solar PV System Design (Bangladesh)"
          defaultProjectName={`Solar ${result.installedKWp} kWp (${result.panelCount} Panels)`}
          primaryLabel="Recommended Solar PV Array"
          primaryAnswer={`${result.panelCount} × ${panelWatt}W Panels  (${result.installedKWp} kWp)`}
          metrics={[
            { label: 'Inverter Rating', value: `${result.inverterKVA} kVA` },
            { label: 'Battery Bank', value: `${result.batteryBankAh} Ah @ ${systemVoltage}V (${result.batteryCount200Ah}×200Ah)` },
            { label: 'MPPT Controller', value: `${result.mpptControllerAmps} A (${systemVoltage}V)` },
            { label: 'Roof Area Required', value: `${result.roofAreaSqFt} sq.ft (${result.roofAreaSqM} m²)` },
          ]}
          formulaUsed={result.formulaUsed}
          steps={result.steps}
          recommendationEn={result.recommendationEn}
          recommendationBn={result.recommendationBn}
          inputsRecord={{ inputMode, energyValue, peakLoadW, panelWatt, systemVoltage, autonomyHours }}
          onSaveProject={onSaveProject}
          extraContent={
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-800/60 p-4">
              <h3 className="text-xs font-bold text-[#0B1F3A] dark:text-amber-400">
                Bangladesh SREDA Net Metering Note
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
                {result.netMeteringNote}
              </p>
            </div>
          }
        />
      )}
    </CalculatorShell>
  );
}
