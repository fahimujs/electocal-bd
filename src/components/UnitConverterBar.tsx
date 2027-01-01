import React, { useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';

type ConvType = 'w_kw' | 'ft_m' | 'sqft_sqm';

export function UnitConverterBar() {
  const [active, setActive] = useState<ConvType | null>(null);
  const [valA, setValA] = useState<string>('1000');
  const [valB, setValB] = useState<string>('1');

  const openConverter = (type: ConvType) => {
    if (active === type) {
      setActive(null);
      return;
    }
    setActive(type);
    if (type === 'w_kw') {
      setValA('1000');
      setValB('1');
    } else if (type === 'ft_m') {
      setValA('100');
      setValB('30.48');
    } else {
      setValA('1000');
      setValB('92.9');
    }
  };

  const handleAChange = (v: string) => {
    setValA(v);
    const num = parseFloat(v);
    if (isNaN(num)) {
      setValB('');
      return;
    }
    if (active === 'w_kw') setValB((num / 1000).toFixed(3));
    if (active === 'ft_m') setValB((num * 0.3048).toFixed(3));
    if (active === 'sqft_sqm') setValB((num * 0.092903).toFixed(3));
  };

  const handleBChange = (v: string) => {
    setValB(v);
    const num = parseFloat(v);
    if (isNaN(num)) {
      setValA('');
      return;
    }
    if (active === 'w_kw') setValA((num * 1000).toFixed(1));
    if (active === 'ft_m') setValA((num / 0.3048).toFixed(2));
    if (active === 'sqft_sqm') setValA((num / 0.092903).toFixed(2));
  };

  const labels =
    active === 'w_kw'
      ? { a: 'Watts (W)', b: 'Kilowatts (kW)' }
      : active === 'ft_m'
      ? { a: 'Feet (ft)', b: 'Meters (m)' }
      : { a: 'Sq. Feet (sq.ft)', b: 'Sq. Meters (sq.m)' };

  return (
    <div className="no-print">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Quick Convert:
        </span>
        {(
          [
            { id: 'w_kw', label: 'W ↔ kW' },
            { id: 'ft_m', label: 'ft ↔ m' },
            { id: 'sqft_sqm', label: 'sq.ft ↔ sq.m' },
          ] as { id: ConvType; label: string }[]
        ).map((chip) => {
          const isActive = active === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => openConverter(chip.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0B1F3A] text-amber-400 dark:bg-amber-500 dark:text-slate-950'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {active && (
        <div className="mt-3 p-3.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[120px]">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {labels.a}
            </label>
            <input
              type="number"
              value={valA}
              onChange={(e) => handleAChange(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <ArrowLeftRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-4" />
          <div className="flex-1 min-w-[120px]">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {labels.b}
            </label>
            <input
              type="number"
              value={valB}
              onChange={(e) => handleBChange(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setActive(null)}
            aria-label="Close unit converter"
            className="mt-4 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
