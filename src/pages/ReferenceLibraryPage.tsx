import React, { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import {
  BD_CABLE_COLOUR_CODES,
  BNBC_BUILDING_DEMAND_FACTORS,
  BNBC_CABLE_TABLE,
  BNBC_CATEGORY_FACTORS,
  BNBC_LUX_TABLE,
  BNBC_WIRING_TESTING_RULES,
  EARTHING_TARGETS,
  FORMULA_LIBRARY,
  SOIL_RESISTIVITY_TABLE,
  STANDARD_BREAKER_RATINGS,
  STANDARD_TRANSFORMER_KVA,
} from '../data/bnbcData';
import { SQRT3, round2 } from '../utils/calculations';
import { MathFormula } from '../components/MathFormula';

type RefTab =
  | 'formulas'
  | 'demand'
  | 'wiring'
  | 'cables'
  | 'breakers'
  | 'transformers'
  | 'lux'
  | 'earthing';

const REF_TABS: { id: RefTab; label: string }[] = [
  { id: 'formulas', label: 'All Formulas' },
  { id: 'demand', label: 'Demand & Diversity Factors' },
  { id: 'wiring', label: 'Wiring, Colour & Testing' },
  { id: 'cables', label: 'Cable Capacity (Cu/Al)' },
  { id: 'breakers', label: 'Breaker Ratings' },
  { id: 'transformers', label: 'Transformer Sizes' },
  { id: 'lux', label: 'Illuminance (Lux) Levels' },
  { id: 'earthing', label: 'Earthing Values' },
];

export function ReferenceLibraryPage() {
  const [activeTab, setActiveTab] = useState<RefTab>('formulas');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const filteredFormulas = useMemo(
    () =>
      FORMULA_LIBRARY.filter(
        (f) =>
          !q ||
          f.title.toLowerCase().includes(q) ||
          f.bnTitle.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q) ||
          f.formula.toLowerCase().includes(q)
      ),
    [q]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0B1F3A] dark:bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A] dark:text-white">
                Electrical Reference &amp; Formula Library (Bangladesh)
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Standard tables, ratings, and formulas (IEC / typical practice — verify project values from BNBC 2020 Part 8 Ch. 1 / official source)
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search formulas or tables..."
              aria-label="Search reference library"
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {REF_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'formulas' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredFormulas.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3"
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {item.category}
                </p>
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                  {item.title}
                </h2>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900 dark:bg-slate-950 text-amber-300 overflow-x-auto">
                <MathFormula expression={item.formula} />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{item.variables}</p>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 overflow-x-auto space-y-1">
                <div className="font-sans font-bold text-[11px] uppercase tracking-wide opacity-80">
                  Worked Example
                </div>
                <MathFormula expression={item.example} compact />
              </div>
            </article>
          ))}
        </div>
      )}

      {activeTab === 'demand' && (
        <div className="space-y-5">
          {/* Category-Wise Demand & Power Factor Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mb-1">
              Category-Wise Demand Factors &amp; Default Power Factors (Typical Practice)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Typical practice — verify from BNBC 2020 Part 8 Ch. 1 / official source (all defaults are editable in the Load Calculator). Emergency / Fire life-safety load is always 1.00.
            </p>
            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Load Category</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Typical DF Range</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Default DF</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Default PF</th>
                    <th className="py-2.5 pl-3 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {BNBC_CATEGORY_FACTORS.filter(
                    (c) => !q || c.category.toLowerCase().includes(q)
                  ).map((c) => (
                    <tr key={c.category}>
                      <td className="py-2.5 pr-3 font-bold text-[#0B1F3A] dark:text-white">{c.category}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">{c.dfRange}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        {c.defaultDF.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-amber-700 dark:text-amber-400">
                        {c.defaultPF.toFixed(2)}
                      </td>
                      <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-400">{c.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Building Occupancy Table (Table 8.1.17 Reference) */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mb-1">
              Occupancy Load Density & Manual Building DF Reference (BNBC Table 8.1.17)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Editable preliminary defaults — always verify exact occupancy load density from original BNBC 2020 Part 8 Ch. 1 Table 8.1.17.
            </p>
            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Building Type</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Default DF</th>
                    <th className="py-2.5 px-3 font-semibold">Typical Density</th>
                    <th className="py-2.5 pl-3 font-semibold">Design Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {BNBC_BUILDING_DEMAND_FACTORS.filter(
                    (b) => !q || b.type.toLowerCase().includes(q)
                  ).map((b) => (
                    <tr key={b.type}>
                      <td className="py-2.5 pr-3 font-bold text-[#0B1F3A] dark:text-white">{b.type}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        {b.demandFactor.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {b.typicalLoadDensityWPerSqM}
                      </td>
                      <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-400">{b.diversityNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'wiring' && (
        <div className="space-y-5">
          {/* Bangladesh Standard Cable Colour Codes */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              Bangladesh Standard Cable Colour Code (R-Y-B-N-E)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {BD_CABLE_COLOUR_CODES.map((c) => (
                <div
                  key={c.role}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-3"
                >
                  <span
                    className="w-6 h-6 rounded-full shrink-0 border border-slate-300 dark:border-slate-600 shadow-inner"
                    style={{ backgroundColor: c.hex }}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">{c.role}</p>
                    <p className="text-xs text-slate-700 dark:text-slate-300">{c.colour}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Wiring, Protection, Megger & Commissioning Checklist */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                Wiring, Protection &amp; Commissioning Testing Checklist
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Typical practice &amp; IEC 60364 field guidelines — verify project requirements from BNBC 2020 Part 8 Ch. 1 / official source.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {BNBC_WIRING_TESTING_RULES.filter(
                (item) =>
                  !q ||
                  item.topic.toLowerCase().includes(q) ||
                  item.rule.toLowerCase().includes(q)
              ).map((item) => (
                <div
                  key={item.topic}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1"
                >
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-amber-300">
                    {item.topic}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {item.rule}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'cables' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mb-1">
            Cable Ampacity &amp; Impedance Reference Table (1.5 – 300 sq.mm Cu &amp; Al)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Typical practice (IEC 60364-5-52 reference basis, hot 70°C PVC resistance) — verify final ampacity and R/X values from BRB / BBS / Paradise datasheets &amp; BNBC 2020.
          </p>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse text-xs sm:text-sm font-mono-num">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 font-sans">
                  <th className="py-2.5 pr-3 font-semibold">Size (sq.mm)</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Cu Capacity (A)</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Al Capacity (A)</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Cu R (Ω/km)</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Al R (Ω/km)</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Reactance X (Ω/km)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {BNBC_CABLE_TABLE.filter((c) => !q || String(c.sizeMm2).includes(q)).map((c) => (
                  <tr key={c.sizeMm2} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-2 pr-3 font-bold text-[#0B1F3A] dark:text-amber-300">{c.sizeMm2} sq.mm</td>
                    <td className="py-2 px-3 text-right font-semibold">{c.cuAmpacity} A</td>
                    <td className="py-2 px-3 text-right">{c.alAmpacity} A</td>
                    <td className="py-2 px-3 text-right">{c.cuResistanceOhmPerKm}</td>
                    <td className="py-2 px-3 text-right">{c.alResistanceOhmPerKm}</td>
                    <td className="py-2 pl-3 text-right">{c.reactanceOhmPerKm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'breakers' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
            Standard Circuit Breaker Ratings (6A – 1600A) & Trip Curves
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-8 gap-2.5">
            {STANDARD_BREAKER_RATINGS.map((a) => (
              <div
                key={a}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center"
              >
                <p className="text-sm font-bold font-mono-num text-[#0B1F3A] dark:text-amber-300">
                  {a} A
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {a <= 63 ? 'MCB' : a <= 800 ? 'MCCB' : 'ACB'}
                </p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="font-bold text-[#0B1F3A] dark:text-white">Type B Curve (3–5 × In)</p>
              <p className="text-slate-600 dark:text-slate-400 mt-1">
                Domestic lighting, general sockets, resistive heaters, long cable runs.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="font-bold text-[#0B1F3A] dark:text-white">Type C Curve (5–10 × In)</p>
              <p className="text-slate-600 dark:text-slate-400 mt-1">
                Air conditioners, ceiling fans, commercial DBs, small water pumps, mixed inductive loads.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="font-bold text-[#0B1F3A] dark:text-white">Type D Curve (10–20 × In)</p>
              <p className="text-slate-600 dark:text-slate-400 mt-1">
                Heavy induction motors, X-ray machines, welding sets, transformers with high inrush.
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'transformers' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mb-3">
            Bangladesh Standard 11/0.415 kV Distribution Transformer Reference
          </h2>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse text-xs sm:text-sm font-mono-num">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 font-sans">
                  <th className="py-2.5 pr-3 font-semibold">Rating (kVA)</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Max kW (PF 0.85)</th>
                  <th className="py-2.5 px-3 text-right font-semibold">HT Current (11kV)</th>
                  <th className="py-2.5 px-3 text-right font-semibold">LT Current (415V)</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Typical PFI (~50%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {STANDARD_TRANSFORMER_KVA.filter((k) => !q || String(k).includes(q)).map((kva) => (
                  <tr key={kva}>
                    <td className="py-2 pr-3 font-bold text-[#0B1F3A] dark:text-amber-300">{kva} kVA</td>
                    <td className="py-2 px-3 text-right">{round2(kva * 0.85)} kW</td>
                    <td className="py-2 px-3 text-right">{round2((kva * 1000) / (SQRT3 * 11000))} A</td>
                    <td className="py-2 px-3 text-right font-semibold">
                      {round2((kva * 1000) / (SQRT3 * 415))} A
                    </td>
                    <td className="py-2 pl-3 text-right">{Math.round(kva * 0.5)} kVAR</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'lux' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mb-1">
            Recommended Interior Illuminance (Lux) Levels
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Typical practice (CIE / EN 12464-1 basis — verify exact task illuminance from BNBC 2020 Part 8 Ch. 1 / official source). Editable in the Lighting Calculator.
          </p>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th className="py-2.5 pr-3 font-semibold">Room / Space</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Default Lux</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Typical Range</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {BNBC_LUX_TABLE.filter(
                  (r) => !q || r.name.toLowerCase().includes(q)
                ).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-slate-100">{r.name}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                      {r.bnbcLux} Lux
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono-num text-slate-600 dark:text-slate-400">
                      {r.range}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'earthing' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mb-1">
              Target Earth Resistance Values (Typical Practice)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Typical Bangladesh utility &amp; IEC/IEEE practice — verify project requirement from BNBC 2020 Part 8 Ch. 1 / official source.
            </p>
            <div className="space-y-3">
              {EARTHING_TARGETS.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0B1F3A] dark:text-white">{t.label}</span>
                    <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      ≤ {t.targetOhm} Ω
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{t.note}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white mb-3">
              Typical Bangladesh Soil Resistivity (Ω·m)
            </h2>
            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Soil Type</th>
                    <th className="py-2 px-3 text-right font-semibold">Default ρ</th>
                    <th className="py-2 pl-3 text-right font-semibold">Range</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {SOIL_RESISTIVITY_TABLE.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{s.name}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold">{s.resistivityOhmM} Ω·m</td>
                      <td className="py-2.5 pl-3 text-right font-mono-num text-slate-500">{s.range}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
