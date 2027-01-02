import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Pin,
  PinOff,
  Search,
  Zap,
} from 'lucide-react';
import { CALCULATOR_DIRECTORY } from '../data/bnbcData';
import { CalculatorCategory, CalculatorMeta, PageId } from '../types/electrical';
import { CalcIcon } from '../components/IconMap';
import { SeoGuideSection } from '../components/SeoGuideSection';

interface HomePageProps {
  mode: 'home' | 'calculators';
  onNavigate: (page: PageId) => void;
  favourites: PageId[];
  recentIds: PageId[];
  onToggleFavourite: (id: PageId) => void;
  savedProjectCount: number;
}

const CATEGORY_TABS: { value: 'All' | CalculatorCategory; label: string }[] = [
  { value: 'All', label: 'All' },
  { value: 'Electrical Load & Building Design', label: 'Load & Building' },
  { value: 'Electrical Protection', label: 'Protection' },
  { value: 'Cable & Wiring', label: 'Cable & Wiring' },
  { value: 'Power System', label: 'Power System' },
  { value: 'Energy & Utility', label: 'Energy & Utility' },
  { value: 'Industrial Automation', label: 'Automation' },
];

const QUICK_ACCESS: { id: PageId; label: string; icon: string }[] = [
  { id: 'load', label: 'Load Calculation', icon: 'Building2' },
  { id: 'illumination', label: 'Lighting / Lux', icon: 'Lightbulb' },
  { id: 'cable', label: 'Cable Sizing', icon: 'Cable' },
  { id: 'breaker', label: 'Circuit Breaker', icon: 'ShieldCheck' },
  { id: 'substation', label: 'Substation', icon: 'Factory' },
  { id: 'pfi', label: 'PFI / APFC', icon: 'Gauge' },
];

export function HomePage({
  mode,
  onNavigate,
  favourites,
  recentIds,
  onToggleFavourite,
  savedProjectCount,
}: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | CalculatorCategory>('All');

  const filteredCalculators = useMemo(() => {
    const q = searchQuery.trim().normalize('NFC').toLowerCase();
    return CALCULATOR_DIRECTORY.filter((c) => {
      const catMatch = selectedCategory === 'All' || c.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        c.title.normalize('NFC').toLowerCase().includes(q) ||
        c.bnTitle.normalize('NFC').toLowerCase().includes(q) ||
        c.category.normalize('NFC').toLowerCase().includes(q) ||
        c.shortDesc.normalize('NFC').toLowerCase().includes(q) ||
        c.keywords.some((k) => k.normalize('NFC').toLowerCase().includes(q)) ||
        (c.subTopics?.some((s) => s.normalize('NFC').toLowerCase().includes(q)) ?? false)
      );
    });
  }, [searchQuery, selectedCategory]);

  const favouriteItems = useMemo(
    () => CALCULATOR_DIRECTORY.filter((c) => favourites.includes(c.id)),
    [favourites]
  );

  const recentItems = useMemo(
    () =>
      recentIds
        .map((id) => CALCULATOR_DIRECTORY.find((c) => c.id === id))
        .filter((c): c is CalculatorMeta => Boolean(c)),
    [recentIds]
  );

  return (
    <div className="space-y-8">
      {/* Hero Section (Shown on Home) */}
      {mode === 'home' && (
        <section className="rounded-2xl bg-[#0B1F3A] text-white p-6 sm:p-8 lg:p-10 shadow-sm relative overflow-hidden">
          <div className="max-w-3xl space-y-4">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-balance">
              Electrical Engineering Calculators Built for Bangladesh
            </h1>
            <p className="font-bangla text-sm sm:text-[15px] text-slate-300 leading-relaxed max-w-2xl">
              বাংলাদেশের ইলেকট্রিক্যাল ইঞ্জিনিয়ারিং শিক্ষার্থী ও প্রফেশনালদের জন্য সম্পূর্ণ BNBC ২০২০ ও IEC ভিত্তিক লোড, লাইটিং, ক্যাবল, ব্রেকার, সাবস্টেশন, PFI, মোটর, জেনারেটর ও বিদ্যুৎ বিল ক্যালকুলেশন প্ল্যাটফর্ম।
            </p>

            {/* Primary Search Bar */}
            <div className="pt-2 max-w-xl">
              <div className="relative">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search calculators (Lux, Cable, RCCB, Substation, PFI, Bill)..."
                  aria-label="Search electrical calculators"
                  className="w-full h-12 pl-12 pr-4 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-sm"
                />
              </div>
            </div>

            {/* Quick Access Core Tools */}
            <div className="pt-2">
              <p className="text-xs font-medium text-slate-300 mb-2">
                Quick Access
              </p>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                {QUICK_ACCESS.map((qa) => (
                  <button
                    key={qa.id}
                    type="button"
                    onClick={() => onNavigate(qa.id)}
                    className="min-h-[42px] px-3 sm:px-4 py-2 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 border border-white/15 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CalcIcon name={qa.icon} className="w-4 h-4 shrink-0" />
                    <span className="truncate">{qa.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Calculators Directory Header (When on Calculators Tab) */}
      {mode === 'calculators' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#0B1F3A] dark:text-white">
                All Electrical Calculators
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                BNBC 2020 &amp; IEC design suite
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter calculators..."
                aria-label="Filter calculators"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>
        </section>
      )}

      {/* Pinned & Recently Used Row */}
      {!searchQuery && mode === 'home' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Pinned */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Pin className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  Pinned Tools
                </h2>
              </div>
              <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                {favouriteItems.length} pinned
              </span>
            </div>
            {favouriteItems.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                Pin any calculator to keep it here.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {favouriteItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-amber-50 dark:hover:bg-amber-500/10 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[#0B1F3A] dark:bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                        <CalcIcon name={item.iconName} className="w-4 h-4" />
                      </span>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Recently Used */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  Recently Used
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recentItems.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 text-[#0B1F3A] dark:text-amber-300 flex items-center justify-center shrink-0">
                      <CalcIcon name={item.iconName} className="w-4 h-4" />
                    </span>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Category Filter + Full Calculator Grid */}
      <section className="space-y-5">
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              Calculators
            </h2>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {filteredCalculators.length} tools
            </span>
          </div>

          {/* Single-Row Clean Underline Category Bar (Never wraps onto 2 lines) */}
          <div
            role="tablist"
            aria-label="Calculator Categories"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-slate-200 dark:border-slate-800"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = selectedCategory === tab.value;
              return (
                <button
                  key={tab.value}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setSelectedCategory(tab.value)}
                  className={`relative min-h-[42px] px-3.5 py-2 text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 -mb-px ${
                    active
                      ? 'border-[#0B1F3A] text-[#0B1F3A] dark:border-amber-400 dark:text-amber-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredCalculators.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No calculators matched "{searchQuery}"
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
              className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredCalculators.map((calc) => {
              const isFav = favourites.includes(calc.id);
              return (
                <div
                  key={calc.id}
                  className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 hover:border-[#0B1F3A]/40 dark:hover:border-amber-500/60 hover:shadow-md transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-[#0B1F3A] dark:bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                        <CalcIcon name={calc.iconName} className="w-5 h-5" />
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleFavourite(calc.id)}
                        aria-label={isFav ? `Unpin ${calc.title}` : `Pin ${calc.title}`}
                        className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          isFav
                            ? 'text-amber-600 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-400'
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isFav ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                      </button>
                    </div>

                    <p className="mt-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {calc.category}
                    </p>
                    <h3 className="mt-0.5 text-[15px] font-bold text-[#0B1F3A] dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors leading-snug">
                      {calc.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {calc.shortDesc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate(calc.id)}
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-[#0B1F3A] group-hover:text-white dark:group-hover:bg-amber-500 dark:group-hover:text-slate-950 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Secondary Quick Links: Reference Library & My Projects */}
      {mode === 'home' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  BNBC 2020 Reference &amp; Formulas
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Demand factors, cable tables, breakers, lux levels, and formulas.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reference')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Reference
            </button>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  Saved Projects &amp; History
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {savedProjectCount} saved project{savedProjectCount === 1 ? '' : 's'} and recent calculation history.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Projects
            </button>
          </div>
        </section>
      )}

      {mode === 'home' && <SeoGuideSection pageId="home" />}
    </div>
  );
}
