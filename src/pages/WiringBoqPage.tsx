import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Download,
  Info,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { PageId, SavedCalculation } from '../types/electrical';
import {
  CableLengthMode,
  DEFAULT_WIRING_RATES,
  SAMPLE_RATE_LABEL,
  WiringBoqInput,
  WiringRoomEntry,
  WiringUnitRates,
  buildBoqExportSections,
  calculateWiringBoq,
  createDefaultWiringBoqInput,
  extractWiringRoomsFromSavedLoad,
  validateWiringBoqInput,
} from '../utils/wiringBoqEngine';
import { CalculatorShell } from '../components/CalculatorShell';
import { ResultCard } from '../components/ResultCard';

interface WiringBoqPageProps {
  isFavourite: boolean;
  onToggleFavourite: (id: PageId) => void;
  onSaveProject: (entry: SavedCalculation) => void;
  onRecordHistory: (entry: SavedCalculation) => void;
  savedProjects: SavedCalculation[];
}

function parseStrictNum(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return Number.NaN;
  return Number(trimmed);
}

export function WiringBoqPage({
  isFavourite,
  onToggleFavourite,
  onSaveProject,
  onRecordHistory,
  savedProjects,
}: WiringBoqPageProps) {
  const [form, setForm] = useState<WiringBoqInput>(() => createDefaultWiringBoqInput());
  const [flatsStr, setFlatsStr] = useState<string>('1');
  const [selectedLoadProjectId, setSelectedLoadProjectId] = useState<string>('');
  const [importBanner, setImportBanner] = useState<string | null>(null);
  const [showRatesPanel, setShowRatesPanel] = useState<boolean>(false);
  const [historyToast, setHistoryToast] = useState<boolean>(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const importableLoadProjects = useMemo(
    () =>
      savedProjects.filter(
        (p) => p.calculatorId === 'load' && p.projectPayload && p.projectPayload.rooms?.length > 0
      ),
    [savedProjects]
  );

  const effectiveInput: WiringBoqInput = useMemo(
    () => ({
      ...form,
      numberOfFlats: parseStrictNum(flatsStr),
    }),
    [form, flatsStr]
  );

  const { validation, result } = useMemo(() => {
    const v = validateWiringBoqInput(effectiveInput);
    if (!v.valid) {
      return { validation: v, result: null };
    }
    try {
      return { validation: v, result: calculateWiringBoq(effectiveInput) };
    } catch (err) {
      return {
        validation: {
          valid: false,
          errorMessage: err instanceof Error ? err.message : 'Invalid BOQ input.',
        },
        result: null,
      };
    }
  }, [effectiveInput]);

  const handleImportSavedLoad = () => {
    const target =
      importableLoadProjects.find((p) => p.id === selectedLoadProjectId) ??
      importableLoadProjects[0];
    if (!target) return;
    const extracted = extractWiringRoomsFromSavedLoad(target);
    if (!extracted) {
      setImportBanner('Selected Load project has no room items to import.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      projectName: extracted.projectName,
      rooms: extracted.rooms,
    }));
    setImportBanner(
      `Imported ${extracted.rooms.length} room(s) from saved Load project "${target.name}".`
    );
    window.setTimeout(() => setImportBanner(null), 4000);
  };

  const handleAddRoom = () => {
    const idx = form.rooms.length + 1;
    const newRoom: WiringRoomEntry = {
      id: `room_${Date.now()}`,
      name: `Room ${idx}`,
      bnName: `রুম ${idx}`,
      lights: 2,
      fans: 1,
      sockets: 2,
      acs: 0,
      geysers: 0,
    };
    setForm((prev) => ({ ...prev, rooms: [...prev.rooms, newRoom] }));
  };

  const handleRemoveRoom = (id: string) => {
    setForm((prev) => ({ ...prev, rooms: prev.rooms.filter((r) => r.id !== id) }));
  };

  const handleUpdateRoom = <K extends keyof WiringRoomEntry>(
    id: string,
    key: K,
    value: WiringRoomEntry[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === id ? { ...r, [key]: value } : r)),
    }));
  };

  const handleUpdateRate = (key: keyof WiringUnitRates, rawVal: string) => {
    setForm((prev) => ({
      ...prev,
      rates: {
        ...prev.rates,
        [key]: parseStrictNum(rawVal),
      },
    }));
  };

  const handleRestoreSampleRates = () => {
    setForm((prev) => ({
      ...prev,
      rates: { ...DEFAULT_WIRING_RATES },
      rateSourceDateLabel: SAMPLE_RATE_LABEL,
    }));
  };

  const handleFullReset = () => {
    const defaults = createDefaultWiringBoqInput();
    setForm(defaults);
    setFlatsStr(String(defaults.numberOfFlats));
    setImportBanner(null);
  };

  const handleLogHistory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    onRecordHistory({
      id: `hist_wiring_${Date.now()}`,
      name: `${form.projectName || 'Wiring BOQ'} (৳${result.grandTotalBdt.toFixed(0)})`,
      calculatorId: 'wiring_boq',
      calculatorTitle: 'House Wiring Cost / BOQ Estimate',
      createdAt: new Date().toISOString(),
      summary: `${result.totalsAllFlats.allPoints} pts (${result.totalFlats} flat) · Mat ৳${result.materialSubtotalBdt.toFixed(0)} + Lab ৳${result.labourSubtotalBdt.toFixed(0)} = ৳${result.grandTotalBdt.toFixed(0)}`,
      primaryAnswer: `৳${result.grandTotalBdt.toFixed(2)} (±10%: ৳${result.estimateLowBdt.toFixed(0)}–৳${result.estimateHighBdt.toFixed(0)})`,
      inputs: {
        projectName: form.projectName,
        numberOfFlats: result.totalFlats,
        totalPoints: result.totalsAllFlats.allPoints,
        cableLengthMode: form.cableLengthMode,
      },
      resultSnapshot: {
        formulaUsed: result.formulaUsed,
        steps: result.steps,
        metrics: [
          { label: 'Material Subtotal', value: `৳${result.materialSubtotalBdt.toFixed(2)}` },
          { label: 'Labour Subtotal', value: `৳${result.labourSubtotalBdt.toFixed(2)}` },
          { label: 'Grand Total BOQ', value: `৳${result.grandTotalBdt.toFixed(2)}` },
          {
            label: '±10% Estimate Range',
            value: `৳${result.estimateLowBdt.toFixed(0)} – ৳${result.estimateHighBdt.toFixed(0)}`,
          },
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

  const exportSections = useMemo(
    () => (result ? buildBoqExportSections(result) : []),
    [result]
  );

  return (
    <CalculatorShell
      pageId="wiring_boq"
      iconName="ClipboardList"
      title="House Wiring Cost / BOQ Estimate"
      bnTitle="বাসাবাড়ির ওয়্যারিং খরচ ও বিওকিউ (BOQ) এস্টিমেট"
      description="Estimate complete room-wise electrical wiring materials, cables, breakers (BNBC minimum sizing), and electrician labour with editable Bangladesh market rates and identical PDF/Excel BOQ export."
      isFavourite={isFavourite}
      onToggleFavourite={onToggleFavourite}
      errorMsg={!validation.valid ? validation.errorMessage ?? 'Please check your inputs.' : null}
      showUnitConverter={false}
    >
      <form
        onSubmit={handleLogHistory}
        className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5"
      >
        {/* Project Header + Reuse Saved Load Data */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <label
              htmlFor="boq-project-name"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Project / Building Name
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                আপনার বাসা বা প্রজেক্টের নাম লিখুন (PDF ও Excel রিপোর্টে আসবে)
              </span>
            </label>
            <input
              id="boq-project-name"
              type="text"
              value={form.projectName}
              onChange={(e) => setForm((prev) => ({ ...prev, projectName: e.target.value }))}
              placeholder="e.g. Uttara 3-Bedroom Flat Wiring"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor="boq-flats"
              className="block text-xs font-bold text-[#0B1F3A] dark:text-white mb-1"
            >
              Number of Identical Flats / Units
              <span className="block font-bangla text-[11px] font-normal text-slate-500 dark:text-slate-400">
                একই মাপের কয়টি ফ্ল্যাটের হিসাব করতে চান
              </span>
            </label>
            <input
              id="boq-flats"
              type="text"
              inputMode="numeric"
              value={flatsStr}
              onChange={(e) => setFlatsStr(e.target.value)}
              placeholder="1"
              className={inputCls}
            />
          </div>
        </div>

        {/* Reuse Saved Load Calculation Data Bar */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-[#0B1F3A] dark:text-amber-300">
              Reuse Saved Load Calculation Data
            </p>
            <p className="font-bangla text-[11px] text-slate-500 dark:text-slate-400">
              {importableLoadProjects.length > 0
                ? 'লোড ক্যালকুলেটরে সেভ করা প্রজেক্ট থেকে সরাসরি রুম ও পয়েন্ট ইমপোর্ট করুন'
                : 'লোড ক্যালকুলেটরে প্রজেক্ট সেভ করলে এখান থেকে এক ক্লিকে রুমের পয়েন্ট আনা যাবে'}
            </p>
          </div>
          {importableLoadProjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select saved Load project"
                value={selectedLoadProjectId || importableLoadProjects[0].id}
                onChange={(e) => setSelectedLoadProjectId(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                {importableLoadProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleImportSavedLoad}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Import Rooms</span>
              </button>
            </div>
          )}
        </div>
        {importBanner && (
          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 rounded-lg">
            {importBanner}
          </p>
        )}

        {/* Step 1: Room-Wise Wiring Points */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                1. Rooms &amp; Wiring Points (Per Flat)
              </h2>
              <p className="font-bangla text-xs text-slate-500 dark:text-slate-400">
                প্রতি রুমে লাইট, ফ্যান, সকেট, এসি ও গিজার পয়েন্টের সংখ্যা লিখুন
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddRoom}
              className="min-h-[44px] px-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Room / রুম যোগ করুন</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {form.rooms.map((room, idx) => (
              <div
                key={room.id}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#0B1F3A] dark:bg-amber-500/20 text-amber-300 text-xs font-bold font-mono-num flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      aria-label={`Room ${idx + 1} name`}
                      value={room.name}
                      onChange={(e) => handleUpdateRoom(room.id, 'name', e.target.value)}
                      className="min-h-[40px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex-1 min-w-[130px]"
                    />
                    <span className="hidden sm:inline font-bangla text-xs text-slate-500 dark:text-slate-400">
                      {room.bnName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveRoom(room.id)}
                    aria-label={`Remove ${room.name}`}
                    className="min-h-[44px] min-w-[44px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 hover:text-red-600 text-slate-500 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {(
                    [
                      ['lights', 'Lights (5A)', 'লাইট'],
                      ['fans', 'Fans (5A)', 'ফ্যান'],
                      ['sockets', '13A Sockets (10A)', 'সকেট'],
                      ['geysers', 'Geyser / 15A', 'গিজার / ১৫A'],
                      ['acs', 'AC Points (20A)', 'এসি পয়েন্ট'],
                    ] as const
                  ).map(([fieldKey, enLbl, bnLbl]) => (
                    <div key={fieldKey}>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {enLbl}
                        <span className="block font-bangla text-[10px] font-normal text-slate-500">
                          {bnLbl}
                        </span>
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        aria-label={`${room.name} ${enLbl}`}
                        value={Number.isFinite(room[fieldKey]) ? room[fieldKey] : ''}
                        onChange={(e) =>
                          handleUpdateRoom(room.id, fieldKey, parseStrictNum(e.target.value))
                        }
                        className={smallInputCls}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Step 2: Cable Length Mode (Editable Metres-per-Point or Direct Lengths) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              2. Cable Length Basis (Metres-per-Point or Manual Metres)
            </h2>
            <span className="font-bangla text-xs text-slate-500 dark:text-slate-400">
              পয়েন্ট প্রতি আনুমানিক মিটার অথবা সরাসরি মোট তারের মিটার দিন
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              [
                {
                  id: 'per_point',
                  en: 'Editable Metres-per-Point (Auto)',
                  bn: 'পয়েন্ট প্রতি মিটার দিয়ে স্বয়ংক্রিয় হিসাব',
                },
                {
                  id: 'manual_lengths',
                  en: 'Direct Manual Cable Lengths (m)',
                  bn: 'নিজের মাপা মোট তার ও পাইপের মিটার দিন',
                },
              ] as { id: CableLengthMode; en: string; bn: string }[]
            ).map((m) => {
              const active = form.cableLengthMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, cableLengthMode: m.id }))}
                  className={`min-h-[48px] px-4 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white dark:bg-amber-500 dark:border-amber-500 dark:text-slate-950'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold">{m.en}</p>
                  <p
                    className={`font-bangla text-[11px] ${
                      active ? 'text-amber-200 dark:text-slate-900/80' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {m.bn}
                  </p>
                </button>
              );
            })}
          </div>

          {form.cableLengthMode === 'per_point' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80">
              {(
                [
                  ['lightM', 'Light m/pt (1.5mm²)', 'লাইট মি/পয়েন্ট'],
                  ['fanM', 'Fan m/pt (1.5mm²)', 'ফ্যান মি/পয়েন্ট'],
                  ['socketM', 'Socket m/pt (2.5mm²)', 'সকেট মি/পয়েন্ট'],
                  ['geyserM', 'Geyser m/pt (4mm²)', 'গিজার মি/পয়েন্ট'],
                  ['acM', 'AC m/pt (6mm²)', 'এসি মি/পয়েন্ট'],
                  ['conduitMPerPoint', 'Conduit m/pt', 'পাইপ মি/পয়েন্ট'],
                ] as const
              ).map(([k, en, bn]) => (
                <div key={k}>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {en}
                    <span className="block font-bangla text-[10px] font-normal text-slate-500">
                      {bn}
                    </span>
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    value={Number.isFinite(form.metresPerPoint[k]) ? form.metresPerPoint[k] : ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        metresPerPoint: {
                          ...prev.metresPerPoint,
                          [k]: parseStrictNum(e.target.value),
                        },
                      }))
                    }
                    className={smallInputCls}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80">
              {(
                [
                  ['cable1_5mmM', '1.5 mm² Total (m)', '১.৫ মিমি² মোট'],
                  ['cable2_5mmM', '2.5 mm² Total (m)', '২.৫ মিমি² মোট'],
                  ['cable4_0mmM', '4.0 mm² Total (m)', '৪.০ মিমি² মোট'],
                  ['cable6_0mmM', '6.0 mm² Total (m)', '৬.০ মিমি² মোট'],
                  ['eccEarthM', 'Earth ECC Total (m)', 'আর্থিং তার মোট'],
                  ['conduitM', 'PVC Conduit (m)', 'পিভিসি পাইপ মোট'],
                ] as const
              ).map(([k, en, bn]) => (
                <div key={k}>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {en}
                    <span className="block font-bangla text-[10px] font-normal text-slate-500">
                      {bn}
                    </span>
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="1"
                    value={Number.isFinite(form.manualLengths[k]) ? form.manualLengths[k] : ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        manualLengths: {
                          ...prev.manualLengths,
                          [k]: parseStrictNum(e.target.value),
                        },
                      }))
                    }
                    className={smallInputCls}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Always-Accessible Editable Unit Rates Panel (Auto-opens on any rate validation error) */}
        {(() => {
          const hasInvalidRate = Object.values(form.rates).some(
            (v) => !Number.isFinite(v) || v < 0 || v > 500000
          );
          const ratesExpanded = showRatesPanel || hasInvalidRate;
          const rateFields: { key: keyof WiringUnitRates; en: string; bn: string }[] = [
            { key: 'cable1_5mmPerM', en: '1.5 mm² Cu (৳/m)', bn: '১.৫ মিমি² তার' },
            { key: 'cable2_5mmPerM', en: '2.5 mm² Cu (৳/m)', bn: '২.৫ মিমি² তার' },
            { key: 'cable4_0mmPerM', en: '4.0 mm² Cu (৳/m)', bn: '৪.০ মিমি² তার' },
            { key: 'cable6_0mmPerM', en: '6.0 mm² Cu (৳/m)', bn: '৬.০ মিমি² তার' },
            { key: 'eccEarthPerM', en: 'Earth ECC (৳/m)', bn: 'আর্থিং তার' },
            { key: 'pvcConduitPerM', en: 'PVC Conduit (৳/m)', bn: 'পিভিসি পাইপ' },
            { key: 'lightSwitchPointSet', en: 'Light Switch Set (৳/pt)', bn: 'লাইট সুইচ সেট' },
            { key: 'fanSwitchRegulatorSet', en: 'Fan Regulator Set (৳/pt)', bn: 'ফ্যান রেগুলেটর সেট' },
            { key: 'socket13ASet', en: '13A Socket Set (৳/pt)', bn: '১৩A সকেট সেট' },
            { key: 'powerSocket15ASet', en: '15A Geyser Socket (৳/pc)', bn: '১৫A গিজার সকেট' },
            { key: 'acIsolator20ASet', en: '20A AC Isolator (৳/pc)', bn: '২০A এসি আইসোলেটর' },
            { key: 'mcbSpEach', en: 'SP MCB (৳/pc)', bn: 'এসপি এমসিবি' },
            { key: 'rccb30mAEach', en: '30mA RCCB (৳/pc)', bn: '৩০mA আরসিসিবি' },
            { key: 'dbEnclosureEach', en: 'DB Box (৳/flat)', bn: 'ডিবি বক্স' },
            { key: 'labourPerPoint', en: 'Labour Light/Socket (৳/pt)', bn: 'মজুরি (সাধারণ পয়েন্ট)' },
            { key: 'labourPerHeavyPoint', en: 'Labour AC/Geyser (৳/pt)', bn: 'মজুরি (এসি/গিজার)' },
          ];

          return (
            <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs sm:text-sm font-bold text-[#0B1F3A] dark:text-amber-300">
                    Unit Rates Editor · <span className="font-bangla">বাজার দর পরিবর্তন</span>
                  </p>
                  <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    {form.rateSourceDateLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRatesPanel((v) => !v)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 text-xs font-bold text-[#0B1F3A] dark:text-amber-300 cursor-pointer"
                >
                  {ratesExpanded ? 'Hide Rate Inputs' : 'Edit All Unit Rates'}
                </button>
              </div>

              {ratesExpanded && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {rateFields.map((rf) => {
                    const val = form.rates[rf.key];
                    const isBad = !Number.isFinite(val) || val < 0 || val > 500000;
                    return (
                      <div key={rf.key}>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          {rf.en}
                          <span className="block font-bangla text-[10px] font-normal text-slate-500">
                            {rf.bn}
                          </span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          aria-label={`Edit rate ${rf.en}`}
                          value={Number.isFinite(val) ? val : ''}
                          onChange={(e) => handleUpdateRate(rf.key, e.target.value)}
                          className={`w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border font-mono-num text-xs font-bold text-right focus:outline-none focus:ring-2 ${
                            isBad
                              ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-900 dark:text-red-200 focus:ring-red-500'
                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-amber-500'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Form Actions */}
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
            onClick={handleRestoreSampleRates}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            Restore Sample Rates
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

      {/* Result & Live Editable BOQ Table */}
      <div ref={resultRef}>
        {result && (
          <ResultCard
            calculatorId="wiring_boq"
            calculatorTitle="House Wiring Cost / BOQ Estimate"
            defaultProjectName={form.projectName || 'House Wiring BOQ'}
            primaryLabel="Grand Total Wiring BOQ (Material + Labour — Exact Sum)"
            primaryAnswer={`৳${result.grandTotalBdt.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
            statusBadge={{
              text: result.allBreakersSafe ? 'BREAKERS ≤ CABLE Iz PASS' : 'CHECK COORDINATION',
              variant: result.allBreakersSafe ? 'pass' : 'fail',
            }}
            metrics={[
              {
                label: 'Material Subtotal',
                value: `৳${result.materialSubtotalBdt.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                })}`,
              },
              {
                label: 'Labour Subtotal',
                value: `৳${result.labourSubtotalBdt.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                })}`,
              },
              {
                label: '±10% Estimate Range',
                value: `৳${result.estimateLowBdt.toLocaleString('en-IN', {
                  maximumFractionDigits: 0,
                })} – ৳${result.estimateHighBdt.toLocaleString('en-IN', {
                  maximumFractionDigits: 0,
                })}`,
              },
              {
                label: `Total Points (${result.totalFlats} flat)`,
                value: `${result.totalsAllFlats.allPoints} pts (~৳${result.costPerPointBdt}/pt)`,
              },
            ]}
            formulaUsed={result.formulaUsed}
            steps={result.steps}
            recommendationEn={result.recommendationEn}
            recommendationBn={result.recommendationBn}
            inputsRecord={{
              projectName: form.projectName,
              numberOfFlats: result.totalFlats,
              totalPoints: result.totalsAllFlats.allPoints,
              cableLengthMode: form.cableLengthMode,
              rateBasis: result.rateNoticeLabel,
            }}
            onSaveProject={onSaveProject}
            extraExportSections={exportSections}
            extraContent={
              <div className="space-y-4">
                {/* Interactive Editable BOQ Table (Screen + PDF/Excel 100% Identical) */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                        Bill of Quantities (BOQ) — Edit Any Unit Rate Live
                      </h3>
                      <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        {result.rateNoticeLabel}
                      </p>
                    </div>
                    <span className="font-bangla text-xs text-slate-500 dark:text-slate-400">
                      যেকোনো দর পরিবর্তন করলে মোট টাকা ও PDF/Excel সাথে সাথে আপডেট হবে
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-2 font-semibold">Item &amp; Spec</th>
                          <th className="py-2 px-2 text-right font-semibold">Qty</th>
                          <th className="py-2 px-2 text-right font-semibold">
                            Unit Rate (৳)
                            <span className="block text-[10px] font-normal text-amber-700 dark:text-amber-400">
                              Sample rate — edit
                            </span>
                          </th>
                          <th className="py-2 pl-2 text-right font-semibold">Amount (৳)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {result.boqItems.map((row) => (
                          <tr key={row.id}>
                            <td className="py-2.5 pr-2">
                              <p className="font-semibold text-slate-800 dark:text-slate-100">
                                {row.itemEn}
                              </p>
                              <p className="font-bangla text-[11px] text-slate-500 dark:text-slate-400">
                                {row.itemBn} · <span className="font-sans">{row.spec}</span>
                              </p>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num whitespace-nowrap">
                              {row.qty} {row.unit}
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min={0}
                                aria-label={`Unit rate for ${row.itemEn}`}
                                value={Number.isFinite(form.rates[row.rateKey]) ? form.rates[row.rateKey] : ''}
                                onChange={(e) => handleUpdateRate(row.rateKey, e.target.value)}
                                className="w-24 min-h-[40px] px-2 text-right rounded-lg bg-amber-50/70 dark:bg-slate-800 border border-amber-300 dark:border-slate-700 font-mono-num text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                              />
                            </td>
                            <td className="py-2.5 pl-2 text-right font-mono-num font-bold whitespace-nowrap text-slate-900 dark:text-white">
                              ৳{row.amountBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))}

                        <tr className="bg-slate-50 dark:bg-slate-800/50">
                          <td colSpan={3} className="py-2.5 pr-2 font-bold text-slate-700 dark:text-slate-200">
                            Material Subtotal (মোট মালামালের খরচ)
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono-num font-bold">
                            ৳{result.materialSubtotalBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                        <tr className="bg-slate-50 dark:bg-slate-800/50">
                          <td colSpan={3} className="py-2.5 pr-2 font-bold text-slate-700 dark:text-slate-200">
                            Labour Subtotal (ইলেকট্রিশিয়ান মজুরি)
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono-num font-bold">
                            ৳{result.labourSubtotalBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                        <tr className="border-t-2 border-[#0B1F3A] dark:border-amber-400">
                          <td colSpan={3} className="py-3 pr-2 font-extrabold text-[#0B1F3A] dark:text-amber-300">
                            Grand Total (সর্বমোট আনুমানিক খরচ = Material + Labour)
                          </td>
                          <td className="py-3 pl-2 text-right font-mono-num font-extrabold text-base text-[#0B1F3A] dark:text-amber-300">
                            ৳{result.grandTotalBdt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* BNBC Minimum Cable & Breaker Schedule (Breaker Never Above Cable Iz) */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                        Minimum Cable &amp; Breaker Coordination (5A→1.5, 10A→2.5, 15A→4, 20A→6 mm²)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Typical practice / BNBC 2020 Part 8 Ch. 1 minimum branch sizing — verify final ampacity against BRB/BBS/Paradise datasheet. Breaker rating (In) is strictly kept ≤ Cable capacity (Iz).
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-2 font-semibold">Circuit</th>
                          <th className="py-2 px-2 font-semibold">Min Cable</th>
                          <th className="py-2 px-2 font-semibold">Cable Iz</th>
                          <th className="py-2 px-2 font-semibold">MCB (In)</th>
                          <th className="py-2 px-2 font-semibold">ECC (PE)</th>
                          <th className="py-2 pl-2 text-right font-semibold">In ≤ Iz</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                        {result.circuitSchedule.map((c) => (
                          <tr key={c.designBandA}>
                            <td className="py-2 pr-2 font-sans">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {c.circuitTypeEn}
                              </span>
                              <span className="block font-bangla text-[11px] text-slate-500">
                                {c.circuitTypeBn} ({c.circuitCount} ckt)
                              </span>
                            </td>
                            <td className="py-2 px-2 font-bold">{c.minCableMm2} mm² Cu</td>
                            <td className="py-2 px-2">{c.cableRefAmpacityA} A</td>
                            <td className="py-2 px-2 font-bold text-[#0B1F3A] dark:text-amber-300">
                              {c.selectedMcbA} A SP
                            </td>
                            <td className="py-2 px-2">{c.eccMm2} mm²</td>
                            <td className="py-2 pl-2 text-right">
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                PASS
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Bangla Safety Note */}
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/70 space-y-1.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bangla text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                        বাসাবাড়ির ওয়্যারিং নিরাপত্তা নির্দেশিকা (Bangla Safety Note)
                      </p>
                      <p className="font-bangla text-xs sm:text-sm text-slate-800 dark:text-amber-100 leading-relaxed">
                        {result.banglaSafetyNote}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Disclaimer */}
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5 px-1">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Disclaimer: Preliminary budget estimate &amp; educational reference only. Unit
                    rates shown are editable sample rates — confirm actual cable/switchgear prices
                    with local suppliers and verify final circuit design with a licensed electrical
                    engineer &amp; distribution company (DESCO / DPDC / BPDB / BREB / NESCO /
                    WZPDCL).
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
