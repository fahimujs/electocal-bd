import React from 'react';

interface MathFormulaProps {
  expression: string;
  className?: string;
  compact?: boolean;
}

/**
 * Splits a single line of a math expression by top-level `/` (outside nested parens)
 * or detects `LHS = Numerator / Denominator [= Result]` so formulas like
 * `I = P / (√3 × VL × PF)` render as real textbook / scientific-calculator stacked fractions
 * with a crisp horizontal vinculum bar (numerator directly above denominator).
 */
function stripOuterParens(s: string): string {
  const trimmed = s.trim();
  if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return trimmed;
  let depth = 0;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '(') depth++;
    else if (trimmed[i] === ')') depth--;
    if (depth === 0 && i < trimmed.length - 1) {
      return trimmed; // outer parens do not wrap the entire expression
    }
  }
  return trimmed.slice(1, -1).trim();
}

function findTopLevelSlash(segment: string): number {
  let depth = 0;
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === '/' && depth === 0) {
      // Avoid splitting unit strings like "kW/kVA", "Ω/km", "BTU/h", "1P/2P", "A/run", "W/sq.m"
      const leftChar = segment[i - 1] ?? '';
      const rightChar = segment[i + 1] ?? '';
      const leftWord = segment.slice(Math.max(0, i - 10), i);
      const rightWord = segment.slice(i + 1, Math.min(segment.length, i + 10));
      const looksLikeUnit =
        /^[A-Za-zΩ°%²]$/.test(leftChar) &&
        /^[A-Za-z0-9Ω°%²]$/.test(rightChar) &&
        !/\s/.test(leftChar) &&
        !/\s/.test(rightChar) &&
        !/^(V|I|P|R|S|Q|kW|kVA|W|PF|E|L|A|ρ|t|k)$/i.test(leftWord.trim()) &&
        !/^(R|I|V|PF|η|k|t|A|E|L)$/i.test(rightWord.trim());

      const isWordSlash =
        /(MCB|MCCB|ACB|RCCB|RCBO|MPCB|OLR|1P|2P|3P|4P|BTU|Ton|W|kW|kVA|mm²|sq\.m|sq\.ft|km|run|day|hr|year|In|Ir)$/i.test(
          leftWord.trim()
        ) &&
        /^(MCCB|ACB|RCBO|RCCB|2P|3P|4P|TPN|kW|kVA|A|h|km|m|run|day|hr|Ir|In|Iz|sq\.m|mm²)/i.test(
          rightWord.trim()
        );

      if (!looksLikeUnit && !isWordSlash) {
        return i;
      }
    }
  }
  return -1;
}

function renderSegment(segment: string, keyPrefix: string, compact: boolean): React.ReactNode {
  const trimmed = segment.trim();
  if (!trimmed) return null;

  // Check if segment has a top-level fraction `/`
  const slashIdx = findTopLevelSlash(trimmed);
  if (slashIdx !== -1) {
    const rawNum = trimmed.slice(0, slashIdx).trim();
    const rawDen = trimmed.slice(slashIdx + 1).trim();

    // If numerator has a prefix like "3Φ: " or "I = " before the actual math, split on last `:`
    const colonIdx = rawNum.lastIndexOf(':');
    let labelPrefix = '';
    let numExpr = rawNum;
    if (colonIdx !== -1 && !rawNum.slice(colonIdx + 1).includes('=')) {
      labelPrefix = rawNum.slice(0, colonIdx + 1).trim();
      numExpr = rawNum.slice(colonIdx + 1).trim();
    }

    // If denominator has trailing parenthetical commentary like "(Z_src=...)", keep commentary outside fraction
    let denExpr = rawDen;
    let trailingComment = '';
    const commentMatch = rawDen.match(/^(.*?)(\s+\([A-Za-z_][^)]*=[^)]*\))$/);
    if (commentMatch && commentMatch[1].trim()) {
      denExpr = commentMatch[1].trim();
      trailingComment = commentMatch[2];
    }

    const cleanNum = stripOuterParens(numExpr);
    const cleanDen = stripOuterParens(denExpr);

    return (
      <span key={keyPrefix} className="inline-flex items-center flex-wrap gap-x-1.5 align-middle">
        {labelPrefix && <span className="font-sans font-semibold opacity-80">{labelPrefix}</span>}
        <span
          className={`inline-flex flex-col items-center justify-center align-middle leading-tight ${
            compact ? 'mx-0.5 text-[11px]' : 'mx-1 text-xs sm:text-[13px]'
          }`}
          role="math"
          aria-label={`${cleanNum} divided by ${cleanDen}`}
        >
          <span className="px-1.5 pb-0.5 text-center font-mono-num font-semibold whitespace-nowrap">
            {cleanNum}
          </span>
          <span className="w-full min-w-[24px] border-t-[1.5px] border-current opacity-85" />
          <span className="px-1.5 pt-0.5 text-center font-mono-num font-semibold whitespace-nowrap">
            {cleanDen}
          </span>
        </span>
        {trailingComment && (
          <span className="text-[11px] opacity-80 font-mono-num">{trailingComment}</span>
        )}
      </span>
    );
  }

  return (
    <span key={keyPrefix} className="font-mono-num">
      {trimmed}
    </span>
  );
}

function renderEquationLine(line: string, lineIdx: number, compact: boolean): React.ReactNode {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Split chained equations by ` = ` or ` ≈ ` while keeping operators
  const parts = trimmed.split(/(\s*=\s*|\s*≈\s*|\s*→\s*)/);

  return (
    <div
      key={`line-${lineIdx}`}
      className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 leading-relaxed"
    >
      {parts.map((part, idx) => {
        const op = part.trim();
        if (op === '=' || op === '≈' || op === '→') {
          return (
            <span key={`op-${lineIdx}-${idx}`} className="font-mono-num font-bold opacity-80 px-0.5">
              {op}
            </span>
          );
        }
        return renderSegment(part, `seg-${lineIdx}-${idx}`, compact);
      })}
    </div>
  );
}

export function MathFormula({ expression, className = '', compact = false }: MathFormulaProps) {
  // Split multi-formula strings by newline, `|`, or `;`
  const lines = expression
    .split(/\n|\s*\|\s*|\s*;\s*/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className={`space-y-2 ${className}`}>
      {lines.map((line, idx) => renderEquationLine(line, idx, compact))}
    </div>
  );
}

/**
 * Interactive Visual Fraction Box: renders an explicit stacked fraction
 * `LHS = [Numerator] / [Denominator] = Result` with optional live substituted values.
 */
interface FractionEquationCardProps {
  title?: string;
  lhs: string;
  numerator: string;
  denominator: string;
  substitutedNum?: string;
  substitutedDen?: string;
  resultText?: string;
}

export function FractionEquationCard({
  title,
  lhs,
  numerator,
  denominator,
  substitutedNum,
  substitutedDen,
  resultText,
}: FractionEquationCardProps) {
  return (
    <div className="rounded-xl bg-[#0B1F3A] text-amber-300 dark:bg-slate-950 border border-slate-700/60 px-4 py-3 space-y-1.5 overflow-x-auto">
      {title && (
        <div className="text-[10px] font-sans font-bold uppercase tracking-wider text-slate-300">
          {title}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-xs sm:text-sm font-mono-num">
        <span className="font-bold text-white">{lhs}</span>
        <span className="text-slate-300 font-bold">=</span>
        <span
          className="inline-flex flex-col items-center justify-center leading-tight"
          role="math"
          aria-label={`${numerator} over ${denominator}`}
        >
          <span className="px-2 pb-0.5 text-center font-semibold whitespace-nowrap">{numerator}</span>
          <span className="w-full border-t-[1.5px] border-amber-300/90" />
          <span className="px-2 pt-0.5 text-center font-semibold whitespace-nowrap">{denominator}</span>
        </span>

        {substitutedNum && substitutedDen && (
          <>
            <span className="text-slate-300 font-bold">=</span>
            <span className="inline-flex flex-col items-center justify-center leading-tight text-emerald-300">
              <span className="px-2 pb-0.5 text-center font-semibold whitespace-nowrap">
                {substitutedNum}
              </span>
              <span className="w-full border-t-[1.5px] border-emerald-300/90" />
              <span className="px-2 pt-0.5 text-center font-semibold whitespace-nowrap">
                {substitutedDen}
              </span>
            </span>
          </>
        )}

        {resultText && (
          <>
            <span className="text-slate-300 font-bold">=</span>
            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-extrabold">
              {resultText}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
