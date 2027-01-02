import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Fuel,
  Info,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  FuelConsumptionMode,
  GeneratorFuelInput,
  GeneratorLoadInputMode,
  calculateGeneratorFuel,
  createDefaultGeneratorFuelInput,
  getTypicalFuelCurveForKva,
  validateGeneratorFuelInput,
} from '../utils/generatorFuelEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface GeneratorFuelPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

const QUICK_KVA_SIZES = [20, 30, 50, 63, 100, 150, 200, 250, 315, 500];

function parseStrictNum(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return Number.NaN;
  return Number(trimmed);
}

export function GeneratorFuelPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: GeneratorFuelPageProps) {
  const [form, setForm] = useState<GeneratorFuelInput>(() => createDefaultGeneratorFuelInput());
  const [kvaStr, setKvaStr] = useState<string>('63');
  const [pfStr, setPfStr] = useState<string>('0.8');
  const [loadKwStr, setLoadKwStr] = useState<string>('40');
  const [loadPctStr, setLoadPctStr] = useState<string>('75');
  const [hoursStr, setHoursStr] = useState<string>('8');
  const [daysStr, setDaysStr] = useState<string>('30');
  const [dieselPriceStr, setDieselPriceStr] = useState<string>('110');
  const [lPerKwhStr, setLPerKwhStr] = useState<string>('0.28');
  const [gridRateStr, setGridRateStr] = useState<string>('9.10');
  const [serviceHoursStr, setServiceHoursStr] = useState<string>('250');
  const [historyToast, setHistoryToast] = useState<boolean>(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const effectiveInput: GeneratorFuelInput = useMemo(
    () => ({
      ...form,
      generatorKva: parseStrictNum(kvaStr),
      powerFactor: parseStrictNum(pfStr),
      directLoadKw: parseStrictNum(loadKwStr),
      loadingPercent: parseStrictNum(loadPctStr),
      hoursPerDay: parseStrictNum(hoursStr),
      daysPerMonth: parseStrictNum(daysStr),
      dieselPriceBdtPerL: parseStrictNum(dieselPriceStr),
      litresPerKwhFactor: parseStrictNum(lPerKwhStr),
      gridRateBdtPerKwh: parseStrictNum(gridRateStr),
      serviceIntervalHours: parseStrictNum(serviceHoursStr),
    }),
    [
      form,
      kvaStr,
      pfStr,
      loadKwStr,
      loadPctStr,
      hoursStr,
      daysStr,
      dieselPriceStr,
      lPerKwhStr,
      gridRateStr,
      serviceHoursStr,
    ]
  );

  const { validation, result } = useMemo(() => {
    const v = validateGeneratorFuelInput(effectiveInput);
    if (!v.valid) {
      return { validation: v, result: null };
    }
    try {
      return { validation: v, result: calculateGeneratorFuel(effectiveInput) };
    } catch (err) {
      return {
        validation: {
          valid: false,
          errorMessage: err instanceof Error ? err.message : 'Invalid generator fuel input.',
        },
        result: null,
      };
    }
  }, [effectiveInput]);

  const handleSelectQuickKva = (kva: number) => {
    setKvaStr(String(kva));
    setForm((prev) => ({
      ...prev,
      generatorKva: kva,
      curvePoints: getTypicalFuelCurveForKva(kva),
    }));
  };

  const handleFullReset = () => {
    const d = createDefaultGeneratorFuelInput();
    setForm(d);
    setKvaStr(String(d.generatorKva));
    setPfStr(String(d.powerFactor));
    setLoadKwStr(String(d.directLoadKw));
    setLoadPctStr('75');
    setHoursStr(String(d.hoursPerDay));
    setDaysStr(String(d.daysPerMonth));
    setDieselPriceStr(String(d.dieselPriceBdtPerL));
    setLPerKwhStr(String(d.litresPerKwhFactor));
    setGridRateStr(String(d.gridRateBdtPerKwh));
    setServiceHoursStr(String(d.serviceIntervalHours));
  };

  const handleLogHistory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    onRecordHistory({
      id: `hist_genfuel_${Date.now()}`,
      name: `Generator Fuel (${result.effectiveLoadKw}kW · ${result.litresPerDay} L/day)`,
      calculatorId: 'gen_fuel',
      calculatorTitle: 'Generator Fuel Cost Calculator',
      createdAt: new Date().toISOString(),
      summary: `${result.effectiveLoadKw} kW × ${effectiveInput.hoursPerDay}h = ${result.litresPerDay} L/day (৳${result.costPerDayBdt.toFixed(0)}/day · ৳${result.takaPerKwhGenerated.toFixed(2)}/kWh)`,
      primaryAnswer: `${result.litresPerDay} L/day · ৳${result.costPerDayBdt.toFixed(2)}/day`,
      inputs: {
        generatorKva: effectiveInput.generatorKva,
        effectiveLoadKw: result.effectiveLoadKw,
        hoursPerDay: effectiveInput.hoursPerDay,
        daysPerMonth: effectiveInput.daysPerMonth,
        dieselPriceBdtPerL: effectiveInput.dieselPriceBdtPerL,
        consumptionMode: effectiveInput.consumptionMode,
      },
      resultSnapshot: {
        formulaUsed: result.formulaUsed,
        steps: result.steps,
        metrics: [
          { label: 'Hourly Fuel', value: `${result.litresPerHour} L/hour` },
          { label: 'Daily Fuel & Cost', value: `${result.litresPerDay} L · ৳${result.costPerDayBdt.toFixed(2)}` },
          { label: 'Monthly Fuel & Cost', value: `${result.litresPerMonth} L · ৳${result.costPerMonthBdt.toFixed(2)}` },
          { label: 'Cost per kWh Generated', value: `৳${result.takaPerKwhGenerated.toFixed(2)} / kWh` },
        ],
        recommendationEn: result.recommendationEn,
        recommendationBn: result.recommendationBn,
      },
    });
    setHistoryToast(true);
    window.setTimeout(() => setHistoryToast(false), 2400);
    resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const inputCls =
    'w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';
  const smallInputCls =
    'w-full min-h-[44px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500';

  return (
    <CalculatorShell
      pageId="gen_fuel"
      iconName="Fuel"
      title="Generator Fuel Cost Calculator"
      bnTitle="ডিজেল জেনারেটর তেল খরচ ও প্রতি ইউনিট উৎপাদন ব্যয়"
      description="Calculate hourly, daily, and monthly diesel consumption and taka cost, taka per kWh generated, grid vs generator cost comparison, and 250-hour maintenance schedule."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={!validation.valid ? validation.errorMessage ?? 'Please check your inputs.' : null}
      showUnitConverter={false}
    >
      <form
        onSubmit={handleLogHistory}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5"
      >
        {/* Quick Standard Generator kVA Buttons */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
              Quick Generator kVA Preset (Updates Editable L/h Table)
            </p>
            <span className="font-bangla text-[11px] text-slate-500 dark:text-slate-400">
              জেনারেটরের kVA রেটিং বেছে নিন বা নিচে লিখুন
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_KVA_SIZES.map((kva) => {
              const selected = Number(kvaStr) === kva;
              return (
                <button
                  key={kva}
                  type="button"
                  onClick={() => handleSelectQuickKva(kva)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-bold font-mono-num border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  }`}
                >
                  {kva} kVA
                </button>
              );
            })}
          </div>
        </div>

        {/* Load Mode & Consumption Mode Selectors */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
              1. Load Entry Mode{' '}
              <span className="font-bangla font-normal text-slate-500">(লোড দেওয়ার ধরন)</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'direct_kw', en: 'Direct Load (kW)', bn: 'সরাসরি কিলোওয়াট' },
                  { id: 'percent_loading', en: '% Loading of kVA', bn: 'শতাংশ (%) লোড' },
                ] as { id: GeneratorLoadInputMode; en: string; bn: string }[]
              ).map((m) => {
                const active = form.loadMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, loadMode: m.id }))}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-left cursor-pointer ${
                      active
                        ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">{m.en}</p>
                    <p
                      className={`font-bangla text-[10px] ${
                        active ? 'text-amber-200 dark:text-slate-900/80' : 'text-slate-500'
                      }`}
                    >
                      {m.bn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
              2. Fuel Consumption Basis{' '}
              <span className="font-bangla font-normal text-slate-500">(তেল খরচের হিসাব পদ্ধতি)</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'l_per_kwh', en: 'Factor (L/kWh)', bn: 'লিটার/ইউনিট (0.28)' },
                  { id: 'l_per_hour_table', en: 'L/hour Load Table', bn: '২৫-১০০% টেবিল' },
                ] as { id: FuelConsumptionMode; en: string; bn: string }[]
              ).map((m) => {
                const active = form.consumptionMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, consumptionMode: m.id }))}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-left cursor-pointer ${
                      active
                        ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">{m.en}</p>
                    <p
                      className={`font-bangla text-[10px] ${
                        active ? 'text-amber-200 dark:text-slate-900/80' : 'text-slate-500'
                      }`}
                    >
                      {m.bn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="gf-kva"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Generator Rating (kVA)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                জেনারেটরের নেমপ্লেট kVA রেটিং
              </span>
            </label>
            <input
              id="gf-kva"
              type="text"
              inputMode="decimal"
              value={kvaStr}
              onChange={(e) => {
                setKvaStr(e.target.value);
                const parsed = parseFloat(e.target.value);
                if (Number.isFinite(parsed) && parsed > 0) {
                  setForm((prev) => ({
                    ...prev,
                    curvePoints: getTypicalFuelCurveForKva(parsed),
                  }));
                }
              }}
              className={inputCls}
            />
          </div>

          {form.loadMode === 'direct_kw' ? (
            <div>
              <label
                htmlFor="gf-load-kw"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Running Load (kW)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  জেনারেটরে চলমান গড় লোড (কিলোওয়াট)
                </span>
              </label>
              <input
                id="gf-load-kw"
                type="text"
                inputMode="decimal"
                value={loadKwStr}
                onChange={(e) => setLoadKwStr(e.target.value)}
                placeholder="40"
                className={`${inputCls} font-bold`}
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="gf-load-pct"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Generator Loading (%)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  রেটেড kW (kVA × PF)-এর কত শতাংশ লোড চলছে
                </span>
              </label>
              <input
                id="gf-load-pct"
                type="text"
                inputMode="decimal"
                value={loadPctStr}
                onChange={(e) => setLoadPctStr(e.target.value)}
                placeholder="75"
                className={`${inputCls} font-bold`}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="gf-hours"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Operating Hours / Day
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                প্রতিদিন কত ঘণ্টা জেনারেটর চলে
              </span>
            </label>
            <input
              id="gf-hours"
              type="text"
              inputMode="decimal"
              value={hoursStr}
              onChange={(e) => setHoursStr(e.target.value)}
              placeholder="8"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor="gf-days"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Operating Days / Month
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                মাসে মোট কত দিন জেনারেটর চালানো হয়
              </span>
            </label>
            <input
              id="gf-days"
              type="text"
              inputMode="decimal"
              value={daysStr}
              onChange={(e) => setDaysStr(e.target.value)}
              placeholder="30"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor="gf-diesel-price"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Diesel Price (BDT / Litre)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                ডিজেলের বর্তমান বাজার দর (টাকা/লিটার — বদলানো যাবে)
              </span>
            </label>
            <input
              id="gf-diesel-price"
              type="text"
              inputMode="decimal"
              value={dieselPriceStr}
              onChange={(e) => setDieselPriceStr(e.target.value)}
              placeholder="110"
              className={`${inputCls} font-bold`}
            />
          </div>

          {form.consumptionMode === 'l_per_kwh' && (
            <div>
              <label
                htmlFor="gf-lpkwh"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Fuel Factor (L / kWh)
                <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  প্রতি ইউনিটে ডিজেল (সাধারণত ০.২৬–০.৩০ L/kWh)
                </span>
              </label>
              <input
                id="gf-lpkwh"
                type="text"
                inputMode="decimal"
                value={lPerKwhStr}
                onChange={(e) => setLPerKwhStr(e.target.value)}
                placeholder="0.28"
                className={inputCls}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="gf-grid-rate"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Grid Tariff for Comparison (BDT/kWh)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                গ্রিড বিদ্যুতের সাথে তুলনার রেট (টাকা/ইউনিট)
              </span>
            </label>
            <input
              id="gf-grid-rate"
              type="text"
              inputMode="decimal"
              value={gridRateStr}
              onChange={(e) => setGridRateStr(e.target.value)}
              placeholder="9.10"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor="gf-pf-service"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              PF &amp; Service Interval (h)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                পাওয়ার ফ্যাক্টর (০.৮) ও সার্ভিসিং ঘণ্টা (২৫০)
              </span>
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                id="gf-pf-service"
                type="text"
                inputMode="decimal"
                aria-label="Generator Power Factor"
                value={pfStr}
                onChange={(e) => setPfStr(e.target.value)}
                className={inputCls}
              />
              <input
                type="text"
                inputMode="numeric"
                aria-label="Maintenance Service Interval Hours"
                value={serviceHoursStr}
                onChange={(e) => setServiceHoursStr(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        {/* Editable Diesel Price Source/Date Note */}
        <div>
          <label
            htmlFor="gf-price-date"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
          >
            Diesel Price Date / Source Label (Editable for PDF/Excel Report)
          </label>
          <input
            id="gf-price-date"
            type="text"
            value={form.dieselPriceDateLabel}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, dieselPriceDateLabel: e.target.value }))
            }
            className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
          />
        </div>

        {/* Editable L/hour Table (when table mode is active) */}
        {form.consumptionMode === 'l_per_hour_table' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-amber-300">
                Editable Diesel Consumption Curve (L/hour at 25% / 50% / 75% / 100% Load)
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Typical practice — replace with your OEM datasheet (Perkins/Cummins/CAT)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ['lph25', '25% Load (L/h)'],
                  ['lph50', '50% Load (L/h)'],
                  ['lph75', '75% Load (L/h)'],
                  ['lph100', '100% Load (L/h)'],
                ] as const
              ).map(([k, lbl]) => (
                <div key={k}>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lbl}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    value={Number.isFinite(form.curvePoints[k]) ? form.curvePoints[k] : ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        curvePoints: {
                          ...prev.curvePoints,
                          [k]: parseStrictNum(e.target.value),
                        },
                      }))
                    }
                    className={smallInputCls}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={!result}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#132f55] disabled:opacity-50 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <BookmarkCheck className="w-4 h-4" />
            <span>Save to History / হিসাব সংরক্ষণ</span>
          </button>

          <button
            type="button"
            onClick={handleFullReset}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset / রিসেট</span>
          </button>

          {historyToast && (
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              Saved to Calculation History!
            </span>
          )}
        </div>
      </form>

      {/* Results Section */}
      <div ref={resultRef}>
        {result && (
          <ResultCard
            calculatorId="gen_fuel"
            calculatorTitle="Generator Fuel Cost Calculator"
            defaultProjectName={`Gen Fuel (${result.effectiveLoadKw} kW · ${result.litresPerDay} L/day)`}
            primaryLabel="Daily Fuel Consumption & Diesel Cost (দৈনিক ডিজেল ও খরচ)"
            primaryAnswer={`${result.litresPerDay} L/day · ৳${result.costPerDayBdt.toLocaleString(
              'en-IN',
              { minimumFractionDigits: 2, maximumFractionDigits: 2 }
            )}/day`}
            statusBadge={
              result.loadingPercent > 100
                ? { text: `OVERLOAD (${result.loadingPercent}%)`, variant: 'fail' }
                : result.loadingPercent > 80 || result.loadingPercent < 30
                ? { text: `${result.loadingPercent}% LOAD ALERT`, variant: 'warn' }
                : { text: `৳${result.takaPerKwhGenerated.toFixed(2)} / kWh`, variant: 'pass' }
            }
            metrics={[
              {
                label: 'Fuel per Hour',
                value: `${result.litresPerHour} L/hr (৳${result.costPerHourBdt.toFixed(2)}/hr)`,
              },
              {
                label: `Monthly Fuel (${effectiveInput.daysPerMonth}d)`,
                value: `${result.litresPerMonth.toLocaleString('en-IN')} L/month`,
              },
              {
                label: 'Monthly Fuel Cost',
                value: `৳${result.costPerMonthBdt.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                })}`,
              },
              {
                label: 'Taka per kWh Generated',
                value: `৳${result.takaPerKwhGenerated.toFixed(2)} / kWh`,
              },
            ]}
            formulaUsed={result.formulaUsed}
            steps={result.steps}
            recommendationEn={result.recommendationEn}
            recommendationBn={result.recommendationBn}
            inputsRecord={{
              generatorKva: effectiveInput.generatorKva,
              effectiveLoadKw: result.effectiveLoadKw,
              loadingPercent: `${result.loadingPercent}%`,
              hoursPerDay: effectiveInput.hoursPerDay,
              daysPerMonth: effectiveInput.daysPerMonth,
              dieselPriceBdtPerL: effectiveInput.dieselPriceBdtPerL,
              dieselPriceDate: effectiveInput.dieselPriceDateLabel,
              effectiveLitresPerKwh: result.effectiveLitresPerKwh,
              gridRateBdtPerKwh: effectiveInput.gridRateBdtPerKwh,
            }}
            onSaveProject={onSaveProject}
            extraExportSections={[
              {
                title: 'Generator vs Grid Comparison',
                headers: ['Metric', 'Diesel Generator', 'Grid Supply', 'Difference'],
                rows: [
                  [
                    'Rate per kWh (BDT)',
                    result.takaPerKwhGenerated.toFixed(2),
                    effectiveInput.gridRateBdtPerKwh.toFixed(2),
                    `${result.costMultiplierVsGrid}x`,
                  ],
                  [
                    `Daily Cost (${result.kwhPerDay} kWh)`,
                    result.costPerDayBdt.toFixed(2),
                    result.gridCostPerDayBdt.toFixed(2),
                    `+${result.extraCostPerDayBdt.toFixed(2)}`,
                  ],
                  [
                    `Monthly Cost (${result.kwhPerMonth} kWh)`,
                    result.costPerMonthBdt.toFixed(2),
                    result.gridCostPerMonthBdt.toFixed(2),
                    `+${result.extraCostPerMonthBdt.toFixed(2)}`,
                  ],
                ],
              },
            ]}
            extraContent={
              <div className="space-y-4">
                {/* Loading Warning (if Overload / >80% / <30%) */}
                {result.loadingWarningEn && (
                  <div
                    className={`p-4 rounded-xl border space-y-1 ${
                      result.loadingPercent > 100
                        ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800'
                        : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/70'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          result.loadingPercent > 100 ? 'text-rose-600' : 'text-amber-600'
                        }`}
                      />
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {result.loadingWarningEn}
                        </p>
                        <p className="font-bangla text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                          {result.loadingWarningBn}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Grid vs Generator Cost Comparison Table */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Fuel className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      Grid vs Diesel Generator Cost Comparison
                    </h3>
                  </div>
                  <p className="font-bangla text-xs text-slate-500 dark:text-slate-400">
                    গ্রিড বিদ্যুৎ (৳{effectiveInput.gridRateBdtPerKwh}/kWh) বনাম ডিজেল জেনারেটর (৳
                    {result.takaPerKwhGenerated.toFixed(2)}/kWh — {result.costMultiplierVsGrid} গুণ)
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-2 font-semibold">Period / Metric</th>
                          <th className="py-2 px-2 text-right font-semibold">Generator (৳)</th>
                          <th className="py-2 px-2 text-right font-semibold">Grid (৳)</th>
                          <th className="py-2 pl-2 text-right font-semibold">Extra Cost (৳)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                        <tr>
                          <td className="py-2 pr-2 font-sans font-semibold">Per kWh Generated</td>
                          <td className="py-2 px-2 text-right font-bold text-rose-700 dark:text-rose-400">
                            ৳{result.takaPerKwhGenerated.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                            ৳{effectiveInput.gridRateBdtPerKwh.toFixed(2)}
                          </td>
                          <td className="py-2 pl-2 text-right font-bold">
                            {result.costMultiplierVsGrid}× Grid
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 pr-2 font-sans font-semibold">
                            Daily ({result.kwhPerDay} kWh)
                          </td>
                          <td className="py-2 px-2 text-right font-bold">
                            ৳{result.costPerDayBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-2 text-right">
                            ৳{result.gridCostPerDayBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 pl-2 text-right font-bold text-rose-700 dark:text-rose-400">
                            +৳{result.extraCostPerDayBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 pr-2 font-sans font-semibold">
                            Monthly ({result.kwhPerMonth.toLocaleString('en-IN')} kWh)
                          </td>
                          <td className="py-2 px-2 text-right font-bold">
                            ৳{result.costPerMonthBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-2 text-right">
                            ৳{result.gridCostPerMonthBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 pl-2 text-right font-bold text-rose-700 dark:text-rose-400">
                            +৳{result.extraCostPerMonthBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Maintenance Reminder Card */}
                <div className="p-4 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 space-y-1.5">
                  <div className="flex items-start gap-2.5">
                    <Wrench className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-xs sm:text-sm font-bold text-sky-900 dark:text-sky-200">
                        Generator Maintenance Reminder — Service Every {effectiveInput.serviceIntervalHours} Hours (~{result.daysUntilNextService} Operating Days)
                      </p>
                      <p className="text-xs sm:text-sm text-sky-900/90 dark:text-sky-100 leading-relaxed">
                        {result.maintenanceReminderEn}
                      </p>
                      <p className="font-bangla text-xs sm:text-sm text-sky-800 dark:text-sky-300 leading-relaxed">
                        {result.maintenanceReminderBn}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bangla Summary + Disclaimer */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-bangla text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                    {result.recommendationBn}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Disclaimer: Educational &amp; preliminary operating cost estimate only. Fuel
                      consumption varies by engine age, ambient temperature, and load profile;
                      verify with OEM datasheet, BPC diesel price, and a licensed electrical
                      engineer / utility provider.
                    </span>
                  </p>
                </div>
              </div>
            }
          />
        )}
      </div>
    </CalculatorShell>
  );
}
