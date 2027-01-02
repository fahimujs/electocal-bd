import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Info,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import { BERC_JUNE_2026_SLABS, BERC_JUNE_2026_TARIFF_SOURCE } from '../utils/billCheckEngine';
import {
  PrepaidMeterOwnership,
  PrepaidPhase,
  PrepaidRechargeInput,
  calculatePrepaidRecharge,
  createDefaultPrepaidInput,
  getDefaultMeterRentForPrepaid,
  validatePrepaidInput,
} from '../utils/prepaidRechargeEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface PrepaidRechargePageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
}

const QUICK_RECHARGE_AMOUNTS = [500, 1000, 2000, 3000, 5000];

function parseStrictNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return Number.NaN;
  return Number(trimmed);
}

export function PrepaidRechargePage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
}: PrepaidRechargePageProps) {
  const [form, setForm] = useState<PrepaidRechargeInput>(() => createDefaultPrepaidInput());
  const [rechargeStr, setRechargeStr] = useState<string>('500');
  const [sanctionedStr, setSanctionedStr] = useState<string>('2');
  const [monthsStr, setMonthsStr] = useState<string>('1');
  const [meterRentStr, setMeterRentStr] = useState<string>('40');
  const [demandRateStr, setDemandRateStr] = useState<string>('42');
  const [vatStr, setVatStr] = useState<string>('5');
  const [showRatesEditor, setShowRatesEditor] = useState<boolean>(false);
  const [historyToast, setHistoryToast] = useState<boolean>(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const effectiveInput: PrepaidRechargeInput = useMemo(
    () => ({
      ...form,
      rechargeAmountBdt: parseStrictNumber(rechargeStr),
      sanctionedLoadKW: parseStrictNumber(sanctionedStr),
      monthsSinceLastRecharge: parseStrictNumber(monthsStr),
      meterRentPerMonthBdt: parseStrictNumber(meterRentStr),
      demandChargePerKw: parseStrictNumber(demandRateStr),
      vatPercent: parseStrictNumber(vatStr),
    }),
    [form, rechargeStr, sanctionedStr, monthsStr, meterRentStr, demandRateStr, vatStr]
  );

  const { validation, result } = useMemo(() => {
    const v = validatePrepaidInput(effectiveInput);
    if (!v.valid) {
      return { validation: v, result: null };
    }
    try {
      return { validation: v, result: calculatePrepaidRecharge(effectiveInput) };
    } catch (err) {
      return {
        validation: {
          valid: false,
          errorMessage: err instanceof Error ? err.message : 'Invalid prepaid input.',
        },
        result: null,
      };
    }
  }, [effectiveInput]);

  const handlePhaseChange = (phase: PrepaidPhase) => {
    const nextRent = getDefaultMeterRentForPrepaid(phase, form.meterOwnership);
    setForm((prev) => ({ ...prev, phase, meterRentPerMonthBdt: nextRent }));
    setMeterRentStr(String(nextRent));
  };

  const handleOwnershipChange = (meterOwnership: PrepaidMeterOwnership) => {
    const nextRent = getDefaultMeterRentForPrepaid(form.phase, meterOwnership);
    setForm((prev) => ({ ...prev, meterOwnership, meterRentPerMonthBdt: nextRent }));
    setMeterRentStr(String(nextRent));
  };

  const handleRestoreDefaults = () => {
    const defaults = createDefaultPrepaidInput();
    setForm(defaults);
    setRechargeStr(String(defaults.rechargeAmountBdt));
    setSanctionedStr(String(defaults.sanctionedLoadKW));
    setMonthsStr(String(defaults.monthsSinceLastRecharge));
    setMeterRentStr(String(defaults.meterRentPerMonthBdt));
    setDemandRateStr(String(defaults.demandChargePerKw));
    setVatStr(String(defaults.vatPercent));
    setShowRatesEditor(false);
  };

  const handleRestoreRates = () => {
    const nextRent = getDefaultMeterRentForPrepaid(form.phase, form.meterOwnership);
    setForm((prev) => ({
      ...prev,
      meterRentPerMonthBdt: nextRent,
      demandChargePerKw: 42,
      vatPercent: 5,
      lifelineRateBdt: 4.63,
      slabs: BERC_JUNE_2026_SLABS.map((s) => ({ ...s })),
    }));
    setMeterRentStr(String(nextRent));
    setDemandRateStr('42');
    setVatStr('5');
  };

  const handleLogHistory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    onRecordHistory({
      id: `hist_prepaid_${Date.now()}`,
      name: `Prepaid ৳${result.rechargeAmountBdt} → ৳${result.remainingEnergyCreditBdt} credit`,
      calculatorId: 'prepaid',
      calculatorTitle: 'Prepaid Recharge Breakdown',
      createdAt: new Date().toISOString(),
      summary: `৳${result.rechargeAmountBdt} · ${effectiveInput.sanctionedLoadKW}kW (${effectiveInput.monthsSinceLastRecharge} mo) · Credit ৳${result.remainingEnergyCreditBdt} (~${result.estimatedUnitsProgressive} u)`,
      primaryAnswer: `৳${result.remainingEnergyCreditBdt.toFixed(2)} Energy Credit`,
      inputs: {
        rechargeAmountBdt: effectiveInput.rechargeAmountBdt,
        sanctionedLoadKW: effectiveInput.sanctionedLoadKW,
        phase: effectiveInput.phase,
        monthsSinceLastRecharge: effectiveInput.monthsSinceLastRecharge,
        meterOwnership: effectiveInput.meterOwnership,
      },
      resultSnapshot: {
        formulaUsed: result.formulaUsed,
        steps: result.steps,
        metrics: [
          { label: 'VAT (5%)', value: `৳${result.vatBdt.toFixed(2)}` },
          {
            label: 'Demand (Current + Arrears)',
            value: `৳${result.demandCurrentBdt.toFixed(2)} + ৳${result.demandArrearsBdt.toFixed(2)}`,
          },
          { label: 'Meter Rent', value: `৳${result.totalMeterRentBdt.toFixed(2)}` },
          {
            label: 'Remaining Energy Credit',
            value: `৳${result.remainingEnergyCreditBdt.toFixed(2)}`,
          },
        ],
        recommendationEn: result.englishExplanation,
        recommendationBn: result.banglaExplanation,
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
      pageId="prepaid"
      iconName="CreditCard"
      title="Prepaid Recharge Breakdown (Bangladesh)"
      bnTitle="প্রিপেইড মিটার রিচার্জ হিসাব — কত টাকা কাটে ও কত ইউনিট পাবেন?"
      description="See exactly how much VAT (5%), current & arrears demand charge, and meter rent are deducted when you recharge a DESCO, DPDC, BPDB, BREB, NESCO, or WZPDCL prepaid meter."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={!validation.valid ? validation.errorMessage ?? 'Please check your inputs.' : null}
      showUnitConverter={false}
    >
      <form
        onSubmit={handleLogHistory}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5"
      >
        {/* Quick Recharge Presets */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
              Quick Recharge Amount
            </p>
            <span className="font-bangla text-[11px] text-slate-500 dark:text-slate-400">
              দ্রুত রিচার্জ অংক বেছে নিন অথবা নিচে নিজে লিখুন
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_RECHARGE_AMOUNTS.map((amt) => {
              const selected = Number(rechargeStr) === amt;
              return (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setRechargeStr(String(amt))}
                  className={`min-h-[48px] px-4 rounded-xl text-sm font-bold font-mono-num border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  }`}
                >
                  ৳{amt.toLocaleString('en-IN')}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="pre-amount"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Recharge Amount (BDT)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                আপনি মিটারে কত টাকা রিচার্জ করবেন
              </span>
            </label>
            <input
              id="pre-amount"
              type="text"
              inputMode="decimal"
              value={rechargeStr}
              onChange={(e) => setRechargeStr(e.target.value)}
              placeholder="e.g. 500"
              className={`${inputCls} text-base font-bold`}
            />
          </div>

          <div>
            <label
              htmlFor="pre-kw"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Sanctioned Load (kW)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                অনুমোদিত লোড — সাধারণ বাসায় ২ কি.ও. (ডিমান্ড চার্জ ৳{demandRateStr}/kW)
              </span>
            </label>
            <input
              id="pre-kw"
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
              htmlFor="pre-months"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Months Since Last Recharge (0–36)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                এই মাসে প্রথমবার হলে ১, একই মাসে ২য় বার হলে ০, বকেয়া থাকলে ২+
              </span>
            </label>
            <input
              id="pre-months"
              type="text"
              inputMode="numeric"
              value={monthsStr}
              onChange={(e) => setMonthsStr(e.target.value)}
              placeholder="1"
              className={inputCls}
            />
          </div>

          <div>
            <label
              htmlFor="pre-phase"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Connection Phase
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                ১-ফেজ (২৩০V বাসা) নাকি ৩-ফেজ (৪০০V বড় লোড)
              </span>
            </label>
            <select
              id="pre-phase"
              value={form.phase}
              onChange={(e) => handlePhaseChange(e.target.value as PrepaidPhase)}
              className={inputCls}
            >
              <option value="1-phase">Single-Phase (1Φ — 230V)</option>
              <option value="3-phase">Three-Phase (3Φ — 400V)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pre-owner"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Meter Ownership
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                কোম্পানির মিটার হলে ভাড়া কাটে, নিজস্ব মিটারে ৳০
              </span>
            </label>
            <select
              id="pre-owner"
              value={form.meterOwnership}
              onChange={(e) => handleOwnershipChange(e.target.value as PrepaidMeterOwnership)}
              className={inputCls}
            >
              <option value="company">Company Meter (1Φ ৳40 / 3Φ ৳250)</option>
              <option value="customer">Customer-Owned Meter (৳0 rent)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pre-rent"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Meter Rent (BDT/month)
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                {form.meterOwnership === 'customer'
                  ? 'নিজস্ব মিটারে ভাড়া প্রযোজ্য নয় (৳০)'
                  : 'প্রতি মাসে কাটা মিটার ভাড়া (বদলানো যাবে)'}
              </span>
            </label>
            <input
              id="pre-rent"
              type="text"
              inputMode="decimal"
              disabled={form.meterOwnership === 'customer'}
              value={form.meterOwnership === 'customer' ? '0' : meterRentStr}
              onChange={(e) => setMeterRentStr(e.target.value)}
              className={`${inputCls} disabled:opacity-60`}
            />
          </div>
        </div>

        {/* Collapsible Editable Rates */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 overflow-hidden">
          <button
            type="button"
            aria-expanded={showRatesEditor}
            onClick={() => setShowRatesEditor((v) => !v)}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800"
          >
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0B1F3A] dark:text-amber-300 truncate">
                  Edit VAT (%), Demand Charge (৳/kW) &amp; BERC June 2026 Slabs
                </p>
                <p className="font-bangla text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {BERC_JUNE_2026_TARIFF_SOURCE}
                </p>
              </div>
            </div>
            {showRatesEditor ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {showRatesEditor && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Demand Charge (BDT/kW/month)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={demandRateStr}
                  onChange={(e) => setDemandRateStr(e.target.value)}
                  className={smallInputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Government VAT (%)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={vatStr}
                  onChange={(e) => setVatStr(e.target.value)}
                  className={smallInputCls}
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleRestoreRates}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  Restore BERC June 2026 Defaults
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Form Buttons */}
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
            onClick={handleRestoreDefaults}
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

      {/* Result Section (Cleared on Validation Error) */}
      <div ref={resultRef}>
        {result && (
          <ResultCard
            calculatorId="prepaid"
            calculatorTitle="Prepaid Recharge Breakdown"
            defaultProjectName={`Prepaid ৳${result.rechargeAmountBdt} (${effectiveInput.sanctionedLoadKW} kW)`}
            primaryLabel="Remaining Energy Credit (মিটারে যোগ হওয়া বিদ্যুৎ ব্যালেন্স)"
            primaryAnswer={
              result.insufficientRecharge
                ? `৳0.00 (Shortfall ৳${result.shortfallBdt.toFixed(2)})`
                : `৳${result.remainingEnergyCreditBdt.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
            }
            statusBadge={
              result.insufficientRecharge
                ? { text: 'INSUFFICIENT RECHARGE', variant: 'fail' }
                : { text: `~${result.estimatedUnitsProgressive} kWh EST.`, variant: 'pass' }
            }
            metrics={[
              { label: `VAT (${effectiveInput.vatPercent}%)`, value: `৳${result.vatBdt.toFixed(2)}` },
              {
                label: 'Demand (Current)',
                value: `৳${result.demandCurrentBdt.toFixed(2)}`,
              },
              {
                label: `Demand Arrears (${result.demandArrearsMonths} mo)`,
                value: `৳${result.demandArrearsBdt.toFixed(2)}`,
              },
              {
                label: 'Meter Rent (Total)',
                value: `৳${result.totalMeterRentBdt.toFixed(2)}`,
              },
            ]}
            formulaUsed={result.formulaUsed}
            steps={result.steps}
            recommendationEn={result.englishExplanation}
            recommendationBn={result.banglaExplanation}
            inputsRecord={{
              rechargeAmountBdt: effectiveInput.rechargeAmountBdt,
              sanctionedLoadKW: effectiveInput.sanctionedLoadKW,
              phase: effectiveInput.phase,
              monthsSinceLastRecharge: effectiveInput.monthsSinceLastRecharge,
              meterOwnership: effectiveInput.meterOwnership,
              tariffSource: result.tariffSourceLabel,
            }}
            onSaveProject={onSaveProject}
            extraExportSections={[
              {
                title: 'Prepaid Recharge Deduction Breakdown',
                headers: ['Deduction Item', 'Formula', 'Amount (BDT)'],
                rows: [
                  ...result.deductionLines.map((l) => [l.labelEn, l.formula, l.amountBdt.toFixed(2)]),
                  ['Total Deductions', '', result.totalDeductionsBdt.toFixed(2)],
                  ['Remaining Energy Credit', '', result.remainingEnergyCreditBdt.toFixed(2)],
                ],
              },
            ]}
            extraContent={
              <div className="space-y-4">
                {/* Plain Bangla Explanation Box */}
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-1.5">
                  <p className="font-bangla text-xs font-bold text-amber-900 dark:text-amber-300">
                    সহজ বাংলায় আপনার রিচার্জের হিসাব:
                  </p>
                  <p className="font-bangla text-sm text-slate-900 dark:text-amber-100 leading-relaxed font-medium">
                    {result.banglaExplanation}
                  </p>
                </div>

                {/* Itemized Deductions Table (Current + Arrears Separate Lines) */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      Itemized Recharge Deductions
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {result.tariffSourceLabel}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-3 font-semibold">Line Item</th>
                          <th className="py-2 px-2 font-semibold">Substituted Formula</th>
                          <th className="py-2 pl-2 text-right font-semibold">Amount (৳)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        <tr className="bg-slate-50/70 dark:bg-slate-800/40">
                          <td className="py-2 pr-3 font-bold text-[#0B1F3A] dark:text-white">
                            Gross Recharge Entered
                            <span className="block font-bangla text-[11px] font-normal text-slate-500">
                              মোট রিচার্জের টাকা
                            </span>
                          </td>
                          <td className="py-2 px-2 font-mono-num text-xs text-slate-500">
                            User recharge amount
                          </td>
                          <td className="py-2 pl-2 text-right font-mono-num font-bold text-[#0B1F3A] dark:text-white">
                            ৳{result.rechargeAmountBdt.toFixed(2)}
                          </td>
                        </tr>
                        {result.deductionLines.map((line) => (
                          <tr key={line.id}>
                            <td className="py-2 pr-3 font-semibold text-slate-800 dark:text-slate-100">
                              {line.labelEn}
                              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                {line.labelBn}
                              </span>
                            </td>
                            <td className="py-2 px-2 font-mono-num text-xs text-slate-600 dark:text-slate-300">
                              {line.formula}
                            </td>
                            <td className="py-2 pl-2 text-right font-mono-num font-bold text-rose-700 dark:text-rose-400">
                              −৳{line.amountBdt.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 dark:bg-slate-800/60">
                          <td className="py-2 pr-3 font-bold" colSpan={2}>
                            Total Deductions (মোট কাটা টাকা)
                          </td>
                          <td className="py-2 pl-2 text-right font-mono-num font-bold text-rose-700 dark:text-rose-400">
                            −৳{result.totalDeductionsBdt.toFixed(2)}
                          </td>
                        </tr>
                        <tr className="border-t-2 border-[#0B1F3A] dark:border-amber-400">
                          <td
                            className="py-2.5 pr-3 font-extrabold text-[#0B1F3A] dark:text-amber-300"
                            colSpan={2}
                          >
                            Remaining Energy Credit (অবশিষ্ট এনার্জি ক্রেডিট)
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono-num font-extrabold text-emerald-700 dark:text-emerald-300">
                            ৳{result.remainingEnergyCreditBdt.toFixed(2)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Estimated Units & Minimum Recharge Suggestion */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Estimated Energy Units (সম্ভাব্য ইউনিট)
                    </h4>
                    <div className="space-y-1.5 text-xs sm:text-sm">
                      <div className="flex justify-between">
                        <span>From Slab 1 Start (Progressive):</span>
                        <span className="font-mono-num font-bold text-[#0B1F3A] dark:text-amber-300">
                          ~{result.estimatedUnitsProgressive} kWh
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-300">
                        <span>If billed at Slab 1 (৳5.26/u):</span>
                        <span className="font-mono-num font-semibold">
                          ~{result.estimatedUnitsAtSlab1} kWh
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-300">
                        <span>If already in Slab 2 (৳8.50/u):</span>
                        <span className="font-mono-num font-semibold">
                          ~{result.estimatedUnitsAtSlab2} kWh
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Minimum Recharge Suggestion (ন্যূনতম রিচার্জ পরামর্শ)
                    </h4>
                    <p className="text-xl font-extrabold font-mono-num text-[#0B1F3A] dark:text-amber-300">
                      ≥ ৳{result.recommendedMinimumRechargeBdt}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Break-even to clear fixed dues + VAT is <strong>৳{result.minimumBreakEvenRechargeBdt}</strong>.
                      Recharge at least <strong>৳{result.recommendedMinimumRechargeBdt}</strong> to leave ~৳200+ usable energy credit.
                    </p>
                  </div>
                </div>

                {/* Friendly Hour & Emergency Credit Note */}
                <div className="p-4 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 space-y-1.5">
                  <div className="flex items-start gap-2">
                    {result.insufficientRecharge ? (
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-sky-900 dark:text-sky-200">
                        Friendly Hours &amp; Emergency Credit Notice (Verify with Your Utility)
                      </p>
                      <p className="text-xs text-sky-900/90 dark:text-sky-100 leading-relaxed">
                        {result.friendlyHourNoteEn}
                      </p>
                      <p className="font-bangla text-xs text-sky-800 dark:text-sky-300 leading-relaxed">
                        {result.friendlyHourNoteBn}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Disclaimer */}
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5 px-1">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Disclaimer: Educational &amp; preliminary estimate only. Actual prepaid token
                    deductions (including emergency credit recovery, meter installment, or utility
                    surcharges) must be verified on your official DESCO / DPDC / BPDB / BREB /
                    NESCO / WZPDCL recharge receipt.
                  </span>
                </p>
              </div>
            }
          />
        )}
      </div>
    </CalculatorShell>
  );
}
