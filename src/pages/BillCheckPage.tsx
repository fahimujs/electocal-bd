import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  BERC_JUNE_2026_SLABS,
  BERC_JUNE_2026_TARIFF_SOURCE,
  BILL_CHECK_APPLIANCE_PRESETS,
  BillCheckApplianceItem,
  BillCheckAppliancePreset,
  BillCheckInput,
  BillCheckInputMode,
  METER_RENT_DEFAULTS,
  MeterOwnershipMode,
  calculateApplianceMonthlyUnits,
  calculateBillCheck,
  createDefaultBillCheckInput,
  validateBillCheckInput,
} from '../utils/billCheckEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface BillCheckPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

function parseStrictNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return Number.NaN;
  return Number(trimmed);
}

export function BillCheckPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: BillCheckPageProps) {
  const [form, setForm] = useState<BillCheckInput>(() => createDefaultBillCheckInput());
  const [directUnitsStr, setDirectUnitsStr] = useState<string>('250');
  const [prevReadingStr, setPrevReadingStr] = useState<string>('12400');
  const [currReadingStr, setCurrReadingStr] = useState<string>('12650');
  const [sanctionedStr, setSanctionedStr] = useState<string>('2');
  const [meterRentStr, setMeterRentStr] = useState<string>('0');
  const [actualBillStr, setActualBillStr] = useState<string>('');
  const [showTariffEditor, setShowTariffEditor] = useState<boolean>(false);
  const [historyToast, setHistoryToast] = useState<boolean>(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const effectiveInput: BillCheckInput = useMemo(() => {
    const parsedActual = actualBillStr.trim() === '' ? null : parseStrictNumber(actualBillStr);
    return {
      ...form,
      directUnits: parseStrictNumber(directUnitsStr),
      previousReading: parseStrictNumber(prevReadingStr),
      currentReading: parseStrictNumber(currReadingStr),
      sanctionedLoadKW: parseStrictNumber(sanctionedStr),
      meterRentBdt: parseStrictNumber(meterRentStr),
      actualBillBdt: parsedActual,
    };
  }, [
    form,
    directUnitsStr,
    prevReadingStr,
    currReadingStr,
    sanctionedStr,
    meterRentStr,
    actualBillStr,
  ]);

  const { validation, result } = useMemo(() => {
    const v = validateBillCheckInput(effectiveInput);
    if (!v.valid) {
      return { validation: v, result: null };
    }
    try {
      return { validation: v, result: calculateBillCheck(effectiveInput) };
    } catch (err) {
      return {
        validation: {
          valid: false,
          errorMessage: err instanceof Error ? err.message : 'Invalid input values.',
        },
        result: null,
      };
    }
  }, [effectiveInput]);

  const handleModeChange = (mode: BillCheckInputMode) => {
    setForm((prev) => ({ ...prev, inputMode: mode }));
  };

  const handleOwnershipChange = (ownership: MeterOwnershipMode) => {
    const defaultRent = METER_RENT_DEFAULTS[ownership];
    setForm((prev) => ({
      ...prev,
      meterOwnership: ownership,
      meterRentBdt: defaultRent,
    }));
    setMeterRentStr(String(defaultRent));
  };

  const handleAddPreset = (preset: BillCheckAppliancePreset) => {
    const newItem: BillCheckApplianceItem = {
      id: `app_${preset.key}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: preset.name,
      bnName: preset.bnName,
      watts: preset.defaultWatts,
      qty: preset.defaultQty,
      hoursPerDay: preset.defaultHoursPerDay,
      daysPerMonth: preset.defaultDaysPerMonth,
      dutyCycle: preset.defaultDutyCycle,
    };
    setForm((prev) => ({
      ...prev,
      inputMode: 'appliances',
      appliances: [...prev.appliances, newItem],
    }));
  };

  const handleAddCustomAppliance = () => {
    const newItem: BillCheckApplianceItem = {
      id: `app_custom_${Date.now()}`,
      name: 'Custom Appliance',
      bnName: 'অন্যান্য যন্ত্র',
      watts: 100,
      qty: 1,
      hoursPerDay: 4,
      daysPerMonth: 30,
      dutyCycle: 1.0,
    };
    setForm((prev) => ({
      ...prev,
      inputMode: 'appliances',
      appliances: [...prev.appliances, newItem],
    }));
  };

  const handleUpdateAppliance = <K extends keyof BillCheckApplianceItem>(
    id: string,
    key: K,
    value: BillCheckApplianceItem[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      appliances: prev.appliances.map((item) =>
        item.id === id ? { ...item, [key]: value } : item
      ),
    }));
  };

  const handleRemoveAppliance = (id: string) => {
    setForm((prev) => ({
      ...prev,
      appliances: prev.appliances.filter((item) => item.id !== id),
    }));
  };

  const handleUpdateSlabRate = (slabId: string, rateStr: string) => {
    const num = parseStrictNumber(rateStr);
    setForm((prev) => ({
      ...prev,
      slabs: prev.slabs.map((s) => (s.id === slabId ? { ...s, rateBdt: num } : s)),
    }));
  };

  const handleResetTariff = () => {
    setForm((prev) => ({
      ...prev,
      demandChargePerKw: 42,
      vatPercent: 5,
      lifelineEnabled: true,
      lifelineMaxUnits: 50,
      lifelineRateBdt: 4.63,
      slabs: BERC_JUNE_2026_SLABS.map((s) => ({ ...s })),
    }));
  };

  const handleFullReset = () => {
    const defaults = createDefaultBillCheckInput();
    setForm(defaults);
    setDirectUnitsStr(String(defaults.directUnits));
    setPrevReadingStr(String(defaults.previousReading));
    setCurrReadingStr(String(defaults.currentReading));
    setSanctionedStr(String(defaults.sanctionedLoadKW));
    setMeterRentStr(String(defaults.meterRentBdt));
    setActualBillStr('');
    setShowTariffEditor(false);
  };

  const handleLogHistory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    onRecordHistory({
      id: `hist_billcheck_${Date.now()}`,
      name: `Bill Check (${result.totalUnits} u · ৳${result.expectedTotalBillBdt.toFixed(2)})`,
      calculatorId: 'bill_check',
      calculatorTitle: 'Bill Check: Why Is My Bill High?',
      createdAt: new Date().toISOString(),
      summary: `${result.totalUnits} kWh · ${effectiveInput.sanctionedLoadKW} kW sanctioned · Expected ৳${result.expectedTotalBillBdt.toFixed(2)}`,
      primaryAnswer: `৳${result.expectedTotalBillBdt.toFixed(2)} / month`,
      inputs: {
        inputMode: effectiveInput.inputMode,
        totalUnits: result.totalUnits,
        sanctionedLoadKW: effectiveInput.sanctionedLoadKW,
        meterRentBdt: effectiveInput.meterRentBdt,
        actualBillBdt: effectiveInput.actualBillBdt,
      },
      resultSnapshot: {
        formulaUsed: result.formulaUsed,
        steps: result.steps,
        metrics: [
          { label: 'Monthly Units', value: `${result.totalUnits} kWh` },
          { label: 'Energy Charge', value: `৳${result.energyChargeBdt.toFixed(2)}` },
          { label: 'Demand Charge', value: `৳${result.demandChargeBdt.toFixed(2)}` },
          { label: 'Expected Total Bill', value: `৳${result.expectedTotalBillBdt.toFixed(2)}` },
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

  const maxAppUnits =
    result && result.rankedAppliances.length > 0
      ? Math.max(...result.rankedAppliances.map((a) => a.monthlyUnits), 1)
      : 1;

  return (
    <CalculatorShell
      pageId="bill_check"
      iconName="FileSearch"
      title='Bill Check: "Why Is My Bill So High?"'
      bnTitle="বিদ্যুৎ বিল বেশি কেন? — যন্ত্রপাতি ও স্ল্যাব বিশ্লেষণ (BERC জুন ২০২৬)"
      description="Find out which appliances drive up your Bangladesh electricity bill, see BERC LT-A June 2026 slab jumps with exact monthly savings, and diagnose high utility bills in Bangla."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={!validation.valid ? validation.errorMessage ?? 'Please check your inputs.' : null}
      showUnitConverter={false}
    >
      <form
        onSubmit={handleLogHistory}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5"
      >
        {/* Step 1: Choose Input Method */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <label className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              1. How do you want to enter usage?
            </label>
            <span className="font-bangla text-xs text-slate-500 dark:text-slate-400">
              কিভাবে বিদ্যুৎ ব্যবহার হিসাব করতে চান তা বেছে নিন
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'appliances',
                  en: 'Appliances Breakdown',
                  bn: 'যন্ত্রপাতি অনুযায়ী হিসাব',
                },
                {
                  id: 'direct_units',
                  en: 'Direct Monthly Units',
                  bn: 'মোট ইউনিট (kWh) দিন',
                },
                {
                  id: 'meter_reading',
                  en: 'Meter Readings',
                  bn: 'আগের ও বর্তমান রিডিং',
                },
              ] as const
            ).map((tab) => {
              const active = form.inputMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleModeChange(tab.id)}
                  className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold leading-tight">{tab.en}</p>
                  <p
                    className={`font-bangla text-[11px] mt-0.5 ${
                      active
                        ? 'text-amber-200 dark:text-slate-900/80'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab.bn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mode-Specific Usage Inputs */}
        {form.inputMode === 'direct_units' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2">
            <label
              htmlFor="bc-direct-units"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white"
            >
              Total Monthly Units (kWh)
              <span className="block font-bangla font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                আপনার বিলের কপি দেখে এই মাসের মোট ইউনিট (kWh) লিখুন — যেমন: ২৫০
              </span>
            </label>
            <input
              id="bc-direct-units"
              type="text"
              inputMode="decimal"
              value={directUnitsStr}
              onChange={(e) => setDirectUnitsStr(e.target.value)}
              placeholder="e.g. 250"
              className={`${inputCls} text-base font-bold max-w-xs`}
            />
          </div>
        )}

        {form.inputMode === 'meter_reading' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bc-prev-reading"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Previous Meter Reading (kWh)
                <span className="block font-bangla font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                  গত মাসের শেষ মিটার রিডিং
                </span>
              </label>
              <input
                id="bc-prev-reading"
                type="text"
                inputMode="decimal"
                value={prevReadingStr}
                onChange={(e) => setPrevReadingStr(e.target.value)}
                placeholder="e.g. 12400"
                className={inputCls}
              />
            </div>
            <div>
              <label
                htmlFor="bc-curr-reading"
                className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
              >
                Current Meter Reading (kWh)
                <span className="block font-bangla font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                  আজকের বা এই মাসের বর্তমান মিটার রিডিং
                </span>
              </label>
              <input
                id="bc-curr-reading"
                type="text"
                inputMode="decimal"
                value={currReadingStr}
                onChange={(e) => setCurrReadingStr(e.target.value)}
                placeholder="e.g. 12650"
                className={inputCls}
              />
            </div>
          </div>
        )}

        {form.inputMode === 'appliances' && (
          <div className="space-y-4">
            {/* Quick Add Appliance Presets */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                  Quick Add Home Appliances
                </p>
                <span className="font-bangla text-[11px] text-slate-500 dark:text-slate-400">
                  নিচের বাটনে ট্যাপ করে আপনার বাসার যন্ত্র যোগ করুন (ডিউটি সাইকেল বদলানো যাবে)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {BILL_CHECK_APPLIANCE_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => handleAddPreset(preset)}
                    title={`${preset.noteEn} — ${preset.noteBn}`}
                    className="min-h-[48px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-500/15 border border-slate-200 dark:border-slate-700 text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
                        {preset.name}
                      </p>
                      <p className="font-bangla text-[10px] text-slate-500 dark:text-slate-400">
                        {preset.bnName} · {preset.defaultWatts}W
                      </p>
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleAddCustomAppliance}
                  className="min-h-[48px] px-3.5 py-2 rounded-xl bg-[#0B1F3A]/5 dark:bg-white/5 hover:bg-[#0B1F3A]/10 border border-dashed border-slate-400 dark:border-slate-600 text-xs font-bold text-[#0B1F3A] dark:text-amber-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Custom / অন্যান্য</span>
                </button>
              </div>
            </div>

            {/* Appliance Rows */}
            <div className="space-y-3">
              {form.appliances.map((item, idx) => {
                const validRow =
                  Number.isFinite(item.watts) &&
                  item.watts > 0 &&
                  Number.isFinite(item.qty) &&
                  item.qty > 0 &&
                  Number.isFinite(item.hoursPerDay) &&
                  item.hoursPerDay > 0 &&
                  Number.isFinite(item.daysPerMonth) &&
                  item.daysPerMonth > 0 &&
                  Number.isFinite(item.dutyCycle) &&
                  item.dutyCycle > 0;
                const rowUnits = validRow ? calculateApplianceMonthlyUnits(item) : 0;

                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-lg bg-[#0B1F3A] dark:bg-amber-500/20 text-amber-300 text-xs font-bold font-mono-num flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          aria-label={`Appliance ${idx + 1} name`}
                          value={item.name}
                          onChange={(e) => handleUpdateAppliance(item.id, 'name', e.target.value)}
                          className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex-1 min-w-[140px]"
                        />
                        <span className="hidden sm:inline font-bangla text-xs text-slate-500 dark:text-slate-400">
                          {item.bnName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold font-mono-num">
                          {validRow ? `${rowUnits} kWh/mo` : 'Invalid'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAppliance(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-slate-500 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Watts (W)
                          <span className="block font-bangla text-[10px] font-normal text-slate-500">
                            ওয়াট
                          </span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          aria-label={`${item.name} Watts`}
                          value={Number.isFinite(item.watts) ? item.watts : ''}
                          onChange={(e) =>
                            handleUpdateAppliance(item.id, 'watts', parseStrictNumber(e.target.value))
                          }
                          className={smallInputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Qty
                          <span className="block font-bangla text-[10px] font-normal text-slate-500">
                            সংখ্যা
                          </span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="1"
                          aria-label={`${item.name} Quantity`}
                          value={Number.isFinite(item.qty) ? item.qty : ''}
                          onChange={(e) =>
                            handleUpdateAppliance(item.id, 'qty', parseStrictNumber(e.target.value))
                          }
                          className={smallInputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Hours/Day
                          <span className="block font-bangla text-[10px] font-normal text-slate-500">
                            দৈনিক ঘণ্টা
                          </span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.5"
                          aria-label={`${item.name} Hours per day`}
                          value={Number.isFinite(item.hoursPerDay) ? item.hoursPerDay : ''}
                          onChange={(e) =>
                            handleUpdateAppliance(
                              item.id,
                              'hoursPerDay',
                              parseStrictNumber(e.target.value)
                            )
                          }
                          className={smallInputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Days/Mo
                          <span className="block font-bangla text-[10px] font-normal text-slate-500">
                            মাসে দিন
                          </span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="1"
                          aria-label={`${item.name} Days per month`}
                          value={Number.isFinite(item.daysPerMonth) ? item.daysPerMonth : ''}
                          onChange={(e) =>
                            handleUpdateAppliance(
                              item.id,
                              'daysPerMonth',
                              parseStrictNumber(e.target.value)
                            )
                          }
                          className={smallInputCls}
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Duty (0.1–1)
                          <span className="block font-bangla text-[10px] font-normal text-slate-500">
                            ফ্রিজে ০.৫, ফ্যানে ১
                          </span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.05"
                          aria-label={`${item.name} Duty Cycle`}
                          value={Number.isFinite(item.dutyCycle) ? item.dutyCycle : ''}
                          onChange={(e) =>
                            handleUpdateAppliance(
                              item.id,
                              'dutyCycle',
                              parseStrictNumber(e.target.value)
                            )
                          }
                          className={smallInputCls}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Connection, Meter Rent & Optional Actual Bill */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label
              htmlFor="bc-sanctioned-kw"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Sanctioned Load (kW)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                অনুমোদিত লোড (ডিমান্ড চার্জ ৳{form.demandChargePerKw}/kW)
              </span>
            </label>
            <input
              id="bc-sanctioned-kw"
              type="text"
              inputMode="decimal"
              value={sanctionedStr}
              onChange={(e) => setSanctionedStr(e.target.value)}
              placeholder="e.g. 2"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor="bc-meter-owner"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Meter Ownership
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                নিজস্ব মিটার ৳০, কোম্পানি ১Φ ৳৪০, ৩Φ ৳২৫০
              </span>
            </label>
            <select
              id="bc-meter-owner"
              value={form.meterOwnership}
              onChange={(e) => handleOwnershipChange(e.target.value as MeterOwnershipMode)}
              className={inputCls}
            >
              <option value="customer_owned">Customer-Owned (৳0)</option>
              <option value="company_1ph">Company 1-Phase (৳40)</option>
              <option value="company_3ph">Company 3-Phase (৳250)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="bc-meter-rent"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Meter Rent (BDT/mo)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                মাসিক মিটার ভাড়া (বদলানো যাবে)
              </span>
            </label>
            <input
              id="bc-meter-rent"
              type="text"
              inputMode="decimal"
              value={meterRentStr}
              onChange={(e) => setMeterRentStr(e.target.value)}
              placeholder="0"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor="bc-actual-bill"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Actual Utility Bill (BDT — Optional)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                হাতে পাওয়া আসল বিল লিখলে পার্থক্য দেখাবে
              </span>
            </label>
            <input
              id="bc-actual-bill"
              type="text"
              inputMode="decimal"
              value={actualBillStr}
              onChange={(e) => setActualBillStr(e.target.value)}
              placeholder="Optional e.g. 5500"
              className={inputCls}
            />
          </div>
        </div>

        {/* Collapsible BERC LT-A June 2026 Editable Tariff Panel */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 overflow-hidden">
          <button
            type="button"
            aria-expanded={showTariffEditor}
            onClick={() => setShowTariffEditor((v) => !v)}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800"
          >
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0B1F3A] dark:text-amber-300 truncate">
                  Edit BERC LT-A June 2026 Tariff Rates, Demand Charge &amp; VAT
                </p>
                <p className="font-bangla text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {BERC_JUNE_2026_TARIFF_SOURCE}
                </p>
              </div>
            </div>
            {showTariffEditor ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {showTariffEditor && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lifeline Rate (≤50u, ৳/u)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={form.lifelineRateBdt}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        lifelineRateBdt: parseStrictNumber(e.target.value),
                      }))
                    }
                    className={smallInputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Demand Charge (৳/kW/mo)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="1"
                    value={form.demandChargePerKw}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        demandChargePerKw: parseStrictNumber(e.target.value),
                      }))
                    }
                    className={smallInputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    VAT (%)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    value={form.vatPercent}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        vatPercent: parseStrictNumber(e.target.value),
                      }))
                    }
                    className={smallInputCls}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleResetTariff}
                    className="w-full min-h-[44px] px-3 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    Restore BERC June 2026
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {form.slabs.map((slab) => (
                  <div key={slab.id}>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {slab.label}
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={Number.isFinite(slab.rateBdt) ? slab.rateBdt : ''}
                      onChange={(e) => handleUpdateSlabRate(slab.id, e.target.value)}
                      className={smallInputCls}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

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

      {/* Result Section (Cleared on Validation Error — Never Shows Stale Result) */}
      <div ref={resultRef}>
        {result && (
          <ResultCard
            calculatorId="bill_check"
            calculatorTitle='Bill Check: "Why Is My Bill So High?"'
            defaultProjectName={`Bill Check (${result.totalUnits} u · ৳${result.expectedTotalBillBdt.toFixed(0)})`}
            primaryLabel="Expected Monthly Bill (BERC LT-A June 2026)"
            primaryAnswer={`৳${result.expectedTotalBillBdt.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
            statusBadge={
              result.differenceAnalysis?.verdict === 'actual_higher'
                ? { text: 'ACTUAL BILL HIGHER', variant: 'warn' }
                : result.slabJumpWarning && result.slabJumpWarning.currentSlabRate >= 15
                ? { text: 'HIGH SLAB ALERT', variant: 'warn' }
                : { text: `${result.totalUnits} kWh`, variant: 'pass' }
            }
            metrics={[
              { label: 'Total Monthly Units', value: `${result.totalUnits} kWh` },
              { label: 'Energy Charge', value: `৳${result.energyChargeBdt.toFixed(2)}` },
              {
                label: 'Demand + VAT + Rent',
                value: `৳${(result.demandChargeBdt + result.vatBdt + result.meterRentBdt).toFixed(2)}`,
              },
              {
                label: 'Effective Rate / Unit',
                value: `৳${result.effectiveRatePerUnitBdt.toFixed(2)} / u`,
              },
            ]}
            formulaUsed={result.formulaUsed}
            steps={result.steps}
            recommendationEn={result.recommendationEn}
            recommendationBn={result.recommendationBn}
            inputsRecord={{
              inputMode: effectiveInput.inputMode,
              totalUnits: result.totalUnits,
              sanctionedLoadKW: effectiveInput.sanctionedLoadKW,
              meterOwnership: effectiveInput.meterOwnership,
              meterRentBdt: effectiveInput.meterRentBdt,
              actualBillBdt: effectiveInput.actualBillBdt ?? 'Not entered',
              tariffSource: result.tariffSourceLabel,
            }}
            onSaveProject={onSaveProject}
            extraExportSections={[
              {
                title: 'BERC LT-A June 2026 Slab-by-Slab Breakdown',
                headers: ['Slab', 'Units (kWh)', 'Rate (BDT/u)', 'Amount (BDT)'],
                rows: result.slabBreakdown.map((s) => [
                  s.label,
                  s.unitsInSlab,
                  s.rateBdt.toFixed(2),
                  s.amountBdt.toFixed(2),
                ]),
              },
              ...(effectiveInput.inputMode === 'appliances'
                ? [
                    {
                      title: 'Appliance-Wise Consumption Ranking',
                      headers: ['Appliance', 'Units (kWh)', 'Share (%)', 'Est. Cost incl. VAT (BDT)'],
                      rows: result.rankedAppliances.map((a) => [
                        a.name,
                        a.monthlyUnits,
                        `${a.sharePercent}%`,
                        a.estimatedTakaWithVat.toFixed(2),
                      ]),
                    },
                  ]
                : []),
            ]}
            extraContent={
              <div className="space-y-4">
                {/* Slab-Jump Warning Banner */}
                {result.slabJumpWarning && (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 space-y-1.5">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                          Slab Jump Warning — Save ৳
                          {result.slabJumpWarning.potentialMonthlySavingBdt.toFixed(2)}/month
                        </p>
                        <p className="text-xs sm:text-sm text-amber-900/90 dark:text-amber-100 leading-relaxed">
                          {result.slabJumpWarning.messageEn}
                        </p>
                        <p className="font-bangla text-xs sm:text-sm text-amber-800 dark:text-amber-300 leading-relaxed">
                          {result.slabJumpWarning.messageBn}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Actual Utility Bill vs Calculated Comparison */}
                {result.differenceAnalysis && (
                  <div
                    className={`p-4 rounded-xl border space-y-1.5 ${
                      result.differenceAnalysis.verdict === 'actual_higher'
                        ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800'
                        : 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800'
                    }`}
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Actual Bill vs Expected Bill Comparison
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70">
                        <p className="text-[11px] text-slate-500">Actual Utility Bill</p>
                        <p className="text-base font-extrabold font-mono-num text-slate-900 dark:text-white">
                          ৳{result.differenceAnalysis.actualBillBdt.toFixed(2)}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70">
                        <p className="text-[11px] text-slate-500">Expected Calculated Bill</p>
                        <p className="text-base font-extrabold font-mono-num text-slate-900 dark:text-white">
                          ৳{result.differenceAnalysis.calculatedBillBdt.toFixed(2)}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70">
                        <p className="text-[11px] text-slate-500">Difference</p>
                        <p
                          className={`text-base font-extrabold font-mono-num ${
                            result.differenceAnalysis.differenceBdt > 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {result.differenceAnalysis.differenceBdt >= 0 ? '+' : ''}৳
                          {result.differenceAnalysis.differenceBdt.toFixed(2)} (
                          {result.differenceAnalysis.differencePercent >= 0 ? '+' : ''}
                          {result.differenceAnalysis.differencePercent}%)
                        </p>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 pt-1">
                      {result.differenceAnalysis.summaryEn}
                    </p>
                    <p className="font-bangla text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      {result.differenceAnalysis.summaryBn}
                    </p>
                  </div>
                )}

                {/* Appliance-Wise Units & Taka Horizontal Bar Chart (Ranked Highest First) */}
                {effectiveInput.inputMode === 'appliances' && result.rankedAppliances.length > 0 && (
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                      <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                        Appliance-Wise Bill Impact (Ranked Highest First)
                      </h3>
                      <span className="font-bangla text-xs text-slate-500 dark:text-slate-400">
                        কোন যন্ত্রে সবচেয়ে বেশি বিদ্যুৎ ও টাকা খরচ হচ্ছে
                      </span>
                    </div>
                    <div className="space-y-3">
                      {result.rankedAppliances.map((app, index) => {
                        const widthPct = Math.max(4, Math.round((app.monthlyUnits / maxAppUnits) * 100));
                        return (
                          <div key={app.id} className="space-y-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-800 dark:text-slate-100">
                                #{index + 1} {app.name}{' '}
                                <span className="font-bangla font-normal text-slate-500 dark:text-slate-400">
                                  ({app.bnName})
                                </span>
                              </span>
                              <span className="font-mono-num font-bold text-[#0B1F3A] dark:text-amber-300">
                                {app.monthlyUnits} u ({app.sharePercent}%) · ~৳
                                {app.estimatedTakaWithVat.toFixed(2)}
                              </span>
                            </div>
                            <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  index === 0
                                    ? 'bg-amber-500'
                                    : index === 1
                                    ? 'bg-[#0B1F3A] dark:bg-sky-400'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                            <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                              {app.formulaText}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Slab-by-Slab Breakdown Table */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      Slab-by-Slab Expected Bill Breakdown
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {result.tariffSourceLabel}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-3 font-semibold">Slab / Item</th>
                          <th className="py-2 px-2 text-right font-semibold">Units</th>
                          <th className="py-2 px-2 text-right font-semibold">Rate (৳)</th>
                          <th className="py-2 pl-2 text-right font-semibold">Amount (৳)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                        {result.slabBreakdown.map((row) => (
                          <tr key={row.id}>
                            <td className="py-2 pr-3 font-sans font-semibold text-slate-800 dark:text-slate-100">
                              {row.label}
                            </td>
                            <td className="py-2 px-2 text-right">{row.unitsInSlab}</td>
                            <td className="py-2 px-2 text-right">৳{row.rateBdt.toFixed(2)}</td>
                            <td className="py-2 pl-2 text-right font-bold">
                              ৳{row.amountBdt.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50/70 dark:bg-slate-800/40">
                          <td className="py-2 pr-3 font-sans font-semibold" colSpan={3}>
                            Demand Charge ({effectiveInput.sanctionedLoadKW} kW × ৳
                            {effectiveInput.demandChargePerKw})
                          </td>
                          <td className="py-2 pl-2 text-right font-bold">
                            ৳{result.demandChargeBdt.toFixed(2)}
                          </td>
                        </tr>
                        <tr className="bg-slate-50/70 dark:bg-slate-800/40">
                          <td className="py-2 pr-3 font-sans font-semibold" colSpan={3}>
                            VAT ({effectiveInput.vatPercent}% on ৳{result.vatBaseBdt.toFixed(2)})
                          </td>
                          <td className="py-2 pl-2 text-right font-bold">
                            ৳{result.vatBdt.toFixed(2)}
                          </td>
                        </tr>
                        <tr className="bg-slate-50/70 dark:bg-slate-800/40">
                          <td className="py-2 pr-3 font-sans font-semibold" colSpan={3}>
                            Meter Rent
                          </td>
                          <td className="py-2 pl-2 text-right font-bold">
                            ৳{result.meterRentBdt.toFixed(2)}
                          </td>
                        </tr>
                        <tr className="border-t-2 border-[#0B1F3A] dark:border-amber-400">
                          <td
                            className="py-2.5 pr-3 font-sans font-extrabold text-[#0B1F3A] dark:text-amber-300"
                            colSpan={3}
                          >
                            Expected Monthly Total
                          </td>
                          <td className="py-2.5 pl-2 text-right font-extrabold text-[#0B1F3A] dark:text-amber-300">
                            ৳{result.expectedTotalBillBdt.toFixed(2)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 6-Item Bilingual Bangla Diagnostic Checklist */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      6-Point High Bill Diagnostic Checklist
                    </h3>
                    <p className="font-bangla text-xs text-slate-500 dark:text-slate-400">
                      বিদ্যুৎ বিল বেশি আসার ৬টি প্রধান কারণ মিলিয়ে দেখুন
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {result.checklist.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3 rounded-xl border space-y-1 ${
                          item.flagged
                            ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/70'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {item.flagged ? (
                            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                              {item.titleEn}
                            </p>
                            <p className="font-bangla text-xs font-semibold text-amber-800 dark:text-amber-300">
                              {item.titleBn}
                            </p>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
                          {item.detailEn}
                        </p>
                        <p className="font-bangla text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed pl-6">
                          {item.detailBn}
                        </p>
                      </div>
                    ))}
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
                      Disclaimer: Educational &amp; preliminary estimate only. Always verify final
                      tariff, demand charge, rebates, and arrears with your distribution company
                      (DESCO / DPDC / BPDB / BREB / NESCO / WZPDCL) or a licensed electrical
                      engineer.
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
