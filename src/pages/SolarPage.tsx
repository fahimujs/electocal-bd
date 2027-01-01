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
  const [inputMode, setInputMode] = useState<'monthly_units' | 'daily_kwh'>('daily_kwh');
  const [energyValue, setEnergyValue] = useState<string>('');
  const [peakLoadW, setPeakLoadW] = useState<string>('1000');
  const [backupLoadW, setBackupLoadW] = useState<string>('1000');
  const [panelWatt, setPanelWatt] = useState<string>('550');
  const [sunHours, setSunHours] = useState<string>('4.5');
  const [performanceRatio, setPerformanceRatio] = useState<string>('0.75');
  const [systemVoltage, setSystemVoltage] = useState<12 | 24 | 48>(12);
  const [autonomyHours, setAutonomyHours] = useState<string>('1');
  const [batteryDoD, setBatteryDoD] = useState<string>('0.5');
  const [batteryEfficiency, setBatteryEfficiency] = useState<string>('0.85');
  const [mpptSafetyMargin, setMpptSafetyMargin] = useState<string>('1.25');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<SolarResult | null>(null);

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const energy = parseFloat(energyValue);
    const peak = parseFloat(peakLoadW);
    const bLoad = parseFloat(backupLoadW);
    const pw = parseFloat(panelWatt);
    const psh = parseFloat(sunHours);
    const pr = parseFloat(performanceRatio);
    const auto = parseFloat(autonomyHours);
    const dod = parseFloat(batteryDoD);
    const eff = parseFloat(batteryEfficiency);
    const mpptMargin = parseFloat(mpptSafetyMargin);

    if (isNaN(energy) || energy <= 0) {
      setErrorMsg('Enter valid daily or monthly energy consumption (kWh).');
      setResult(null);
      return;
    }
    if (isNaN(peak) || peak <= 0 || isNaN(pw) || pw <= 0 || isNaN(psh) || psh <= 0) {
      setErrorMsg('Enter valid peak load, panel wattage, and peak sun hours.');
      setResult(null);
      return;
    }
    if (isNaN(pr) || pr < 0.5 || pr > 0.95) {
      setErrorMsg('Performance Ratio (PR) must be between 0.50 and 0.95.');
      setResult(null);
      return;
    }
    if (isNaN(dod) || dod < 0.2 || dod > 0.95) {
      setErrorMsg('Battery Depth of Discharge (DoD) must be between 0.20 and 0.95.');
      setResult(null);
      return;
    }
    if (isNaN(eff) || eff < 0.5 || eff > 0.98) {
      setErrorMsg('Inverter/Battery efficiency must be between 0.50 and 0.98.');
      setResult(null);
      return;
    }
    if (isNaN(auto) || auto < 0) {
      setErrorMsg('Enter valid backup autonomy hours (≥ 0).');
      setResult(null);
      return;
    }

    setErrorMsg(null);
    const calc = calculateSolar({
      inputMode,
      energyValue: energy,
      peakLoadW: peak,
      backupLoadW: isNaN(bLoad) || bLoad <= 0 ? peak : bLoad,
      panelWatt: pw,
      sunHours: psh,
      performanceRatio: pr,
      systemVoltage,
      autonomyHours: auto,
      batteryDoD: dod,
      batteryEfficiency: eff,
      mpptSafetyMargin: isNaN(mpptMargin) || mpptMargin < 1 ? 1.25 : mpptMargin,
    });
    setResult(calc);

    onRecordHistory({
      id: `hist_${Date.now()}`,
      name: `Solar System (${calc.requiredSolarKWp} kWp req · ${calc.panelCount} Panels)`,
      calculatorId: 'solar',
      calculatorTitle: 'Solar System Calculation',
      createdAt: new Date().toISOString(),
      summary: `Req ${calc.requiredSolarKWp} kWp (${calc.installedKWp} kWp installed) · Battery ${calc.batteryBankAh}Ah @ ${systemVoltage}V · MPPT ${calc.mpptControllerAmps}A`,
      primaryAnswer: `${calc.requiredSolarKWp} kWp Required (${calc.panelCount} × ${pw}W = ${calc.installedKWp} kWp)`,
      inputs: {
        inputMode,
        energyValue: energy,
        peakLoadW: peak,
        backupLoadW: isNaN(bLoad) ? peak : bLoad,
        panelWatt: pw,
        sunHours: psh,
        performanceRatio: pr,
        systemVoltage,
        autonomyHours: auto,
        batteryDoD: dod,
        batteryEfficiency: eff,
      },
      resultSnapshot: {
        formulaUsed: calc.formulaUsed,
        steps: calc.steps,
        metrics: [
          { label: 'Required Solar Array', value: `${calc.requiredSolarKWp} kWp` },
          { label: 'Installed Panels', value: `${calc.panelCount} × ${pw}W (${calc.installedKWp} kWp)` },
          { label: 'Battery Bank', value: `${calc.batteryBankAh} Ah (${systemVoltage}V)` },
          { label: 'MPPT Controller', value: `${calc.mpptControllerAmps} A (${systemVoltage}V)` },
        ],
        recommendationEn: calc.recommendationEn,
        recommendationBn: calc.recommendationBn,
      },
    });
  };

  const handleReset = () => {
    setInputMode('daily_kwh');
    setEnergyValue('');
    setPeakLoadW('1000');
    setBackupLoadW('1000');
    setPanelWatt('550');
    setSunHours('4.5');
    setPerformanceRatio('0.75');
    setSystemVoltage(12);
    setAutonomyHours('1');
    setBatteryDoD('0.5');
    setBatteryEfficiency('0.85');
    setMpptSafetyMargin('1.25');
    setResult(null);
    setErrorMsg(null);
  };

  return (
    <CalculatorShell
      pageId="solar"
      iconName="Sun"
      title="Solar PV System Calculator (Bangladesh)"
      description="Transparent rooftop solar PV & battery sizing with visible editable PR, efficiency, DoD, MPPT margin, and Bangladesh SREDA net metering guidance."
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
                placeholder="e.g. 5"
                className="flex-1 min-w-0 h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <select
                aria-label="Solar energy mode"
                value={inputMode}
                onChange={(e) => setInputMode(e.target.value as 'monthly_units' | 'daily_kwh')}
                className="h-12 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="daily_kwh">kWh/Day</option>
                <option value="monthly_units">Units/Month</option>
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
              step="any"
              value={peakLoadW}
              onChange={(e) => setPeakLoadW(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="solar-backup-load"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Backup Load During Outage (Watts)
            </label>
            <input
              id="solar-backup-load"
              type="number"
              step="any"
              value={backupLoadW}
              onChange={(e) => setBackupLoadW(e.target.value)}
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
              className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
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
              Backup Hours &amp; Battery DoD (Editable)
            </label>
            <div className="flex gap-1.5">
              <input
                id="solar-backup"
                type="number"
                step="any"
                value={autonomyHours}
                onChange={(e) => setAutonomyHours(e.target.value)}
                aria-label="Battery backup hours"
                className="w-20 h-11 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
              <input
                id="solar-dod"
                type="number"
                step="0.05"
                min="0.2"
                max="0.95"
                value={batteryDoD}
                onChange={(e) => setBatteryDoD(e.target.value)}
                aria-label="Battery depth of discharge"
                className="w-20 h-11 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
              <select
                aria-label="Battery chemistry preset"
                value={batteryDoD === '0.5' || batteryDoD === '0.8' ? batteryDoD : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') setBatteryDoD(e.target.value);
                }}
                className="flex-1 min-w-0 h-11 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="0.5">Tubular (0.50)</option>
                <option value="0.8">LiFePO4 (0.80)</option>
                <option value="custom">Custom DoD</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="solar-psh"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Peak Sun Hours — PSH (BD Avg 4.5 h)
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

          <div>
            <label
              htmlFor="solar-pr"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Performance Ratio — PR (Default 0.75)
            </label>
            <input
              id="solar-pr"
              type="number"
              step="0.01"
              min="0.5"
              max="0.95"
              value={performanceRatio}
              onChange={(e) => setPerformanceRatio(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="solar-eff"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Battery/Inverter η &amp; MPPT Margin
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                id="solar-eff"
                type="number"
                step="0.01"
                min="0.5"
                max="0.98"
                value={batteryEfficiency}
                onChange={(e) => setBatteryEfficiency(e.target.value)}
                aria-label="Inverter and battery efficiency"
                title="Inverter × Battery round-trip efficiency (default 0.85)"
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
              <input
                id="solar-mppt-margin"
                type="number"
                step="0.05"
                min="1"
                max="1.5"
                value={mpptSafetyMargin}
                onChange={(e) => setMpptSafetyMargin(e.target.value)}
                aria-label="MPPT safety margin multiplier"
                title="MPPT current safety margin (default 1.25×)"
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Zero hidden factors: Usable Wh = Backup Load × Hours → Gross Wh = Usable Wh / (DoD × η) → Ah = Gross Wh / V_sys. Typical practice defaults (PR 0.75, η 0.85, DoD 0.50, MPPT 1.25×) are fully user-editable.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Calculator className="w-5 h-5" />
            <span>Calculate Solar System</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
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
          defaultProjectName={`Solar ${result.requiredSolarKWp} kWp req (${result.panelCount} Panels)`}
          primaryLabel="Required Solar PV Array & Panel Count"
          primaryAnswer={`${result.requiredSolarKWp} kWp Required → ${result.panelCount} × ${panelWatt}W (${result.installedKWp} kWp)`}
          metrics={[
            { label: 'Battery Bank (Ah)', value: `${result.batteryBankAh} Ah @ ${systemVoltage}V (${result.batteryCount200Ah}×200Ah)` },
            { label: 'Usable → Gross Wh', value: `${result.usableBackupWh} Wh → ${result.grossBatteryWh} Wh` },
            { label: 'MPPT Controller', value: `${result.mpptControllerAmps} A (Raw ${result.mpptRawAmps}A × ${result.mpptSafetyMargin})` },
            { label: 'Inverter & Roof Area', value: `${result.inverterKVA} kVA · ${result.roofAreaSqFt} sq.ft (${result.roofAreaSqM} m²)` },
          ]}
          formulaUsed={result.formulaUsed}
          steps={result.steps}
          recommendationEn={result.recommendationEn}
          recommendationBn={result.recommendationBn}
          inputsRecord={{
            inputMode,
            energyValue,
            peakLoadW,
            backupLoadW,
            panelWatt,
            sunHours,
            performanceRatio,
            systemVoltage,
            autonomyHours,
            batteryDoD,
            batteryEfficiency,
            mpptSafetyMargin,
          }}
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
