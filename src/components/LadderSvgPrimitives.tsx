import React from 'react';

export type WireTone = 'emerald' | 'sky' | 'amber' | 'red';

export const WIRE_PALETTE: Record<
  WireTone,
  { base: string; pulse: string; glow: string; text: string }
> = {
  emerald: { base: '#10b981', pulse: '#a7f3d0', glow: 'rgba(16,185,129,0.35)', text: '#6ee7b7' },
  sky: { base: '#0ea5e9', pulse: '#bae6fd', glow: 'rgba(14,165,233,0.35)', text: '#7dd3fc' },
  amber: { base: '#f59e0b', pulse: '#fde68a', glow: 'rgba(245,158,11,0.34)', text: '#fcd34d' },
  red: { base: '#ef4444', pulse: '#fecaca', glow: 'rgba(239,68,68,0.35)', text: '#fca5a5' },
};

function estimatePolylineLength(d: string): number {
  const nums = d.match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 4) return 60;
  let total = 0;
  for (let i = 2; i < nums.length - 1; i += 2) {
    const dx = Number(nums[i]) - Number(nums[i - 2]);
    const dy = Number(nums[i + 1]) - Number(nums[i - 1]);
    total += Math.hypot(dx, dy);
  }
  return Math.max(20, total);
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Animated SVG electrical conductor showing live current flowing along path `d`.
 * Uses lightweight SVG <animateMotion> traveling current beads normalized to path length.
 */
export function LiveWire({
  d,
  flowing = false,
  liveStandby = false,
  tone = 'emerald',
  strokeWidth = 2.8,
  fast = false,
  reducedMotion,
}: {
  d: string;
  flowing?: boolean;
  liveStandby?: boolean;
  tone?: WireTone;
  strokeWidth?: number;
  fast?: boolean;
  reducedMotion?: boolean;
}) {
  const palette = WIRE_PALETTE[tone];
  const hideMotion = reducedMotion ?? prefersReducedMotion();

  if (!flowing && !liveStandby) {
    return (
      <path
        d={d}
        fill="none"
        stroke="#475569"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }

  if (liveStandby && !flowing) {
    return (
      <g>
        <path
          d={d}
          fill="none"
          stroke="rgba(245,158,11,0.2)"
          strokeWidth={strokeWidth + 4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={d}
          fill="none"
          stroke="#f59e0b"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }

  const length = estimatePolylineLength(d);
  const speedPxPerSec = fast ? 145 : 92;
  const durSec = Math.max(0.42, Math.min(2.6, Number((length / speedPxPerSec).toFixed(2))));
  const beadCount = length > 170 ? 3 : length > 64 ? 2 : 1;
  const beadIndices = Array.from({ length: beadCount }, (_, idx) => idx);

  return (
    <g data-wire-flowing="true">
      <path
        d={d}
        fill="none"
        stroke={palette.glow}
        strokeWidth={strokeWidth + 5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={d}
        fill="none"
        stroke={palette.base}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={d}
        fill="none"
        stroke={palette.pulse}
        strokeWidth={Math.max(1.4, strokeWidth - 1.2)}
        strokeDasharray="4 8"
        strokeOpacity="0.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {!hideMotion &&
        beadIndices.map((idx) => {
          const beginOffset = -(idx / beadCount) * durSec;
          return (
            <circle
              key={idx}
              r={Math.max(2.9, strokeWidth + 0.35)}
              fill={palette.pulse}
              stroke={palette.base}
              strokeWidth="1"
              data-wire-pulse="active"
            >
              <animateMotion
                dur={`${durSec}s`}
                begin={`${beginOffset.toFixed(2)}s`}
                repeatCount="indefinite"
                path={d}
              />
            </circle>
          );
        })}
    </g>
  );
}

/**
 * Authentic IEC 61131-3 / Siemens-style Ladder Contact:
 *  NO: —| |—    NC: —|/|—
 * Connects seamlessly to horizontal wires at (cx - 10, cy) and (cx + 10, cy).
 */
export function LadderContact({
  cx,
  cy,
  label,
  address,
  nc = false,
  closed = false,
  flowing = false,
  blocked = false,
  tone = 'emerald',
  subNote,
}: {
  cx: number;
  cy: number;
  label: string;
  address?: string;
  nc?: boolean;
  closed?: boolean;
  flowing?: boolean;
  blocked?: boolean;
  tone?: WireTone;
  subNote?: string;
}) {
  const palette = WIRE_PALETTE[tone];
  const barStroke = blocked
    ? '#f87171'
    : flowing
    ? palette.pulse
    : closed
    ? '#cbd5e1'
    : '#64748b';
  const labelColor = blocked ? '#fca5a5' : flowing ? palette.text : '#e2e8f0';
  const addrColor = blocked ? '#f87171' : flowing ? palette.pulse : '#94a3b8';

  return (
    <g>
      {/* Subtle glow halo when actively conducting or blocking */}
      {(flowing || blocked) && (
        <rect
          x={cx - 16}
          y={cy - 13}
          width={32}
          height={26}
          rx={5}
          fill={blocked ? 'rgba(239,68,68,0.18)' : palette.glow}
        />
      )}

      {/* Left & Right vertical contact bars | | */}
      <line
        x1={cx - 9}
        y1={cy - 11}
        x2={cx - 9}
        y2={cy + 11}
        stroke={barStroke}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <line
        x1={cx + 9}
        y1={cy - 11}
        x2={cx + 9}
        y2={cy + 11}
        stroke={barStroke}
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Conducting bridge indicator inside closed contact */}
      {flowing && (
        <line
          x1={cx - 8}
          y1={cy}
          x2={cx + 8}
          y2={cy}
          stroke={palette.base}
          strokeWidth="2.2"
          strokeDasharray="2 3"
        />
      )}

      {/* Diagonal NC slash |/| */}
      {nc && (
        <line
          x1={cx - 12}
          y1={cy + 10}
          x2={cx + 12}
          y2={cy - 10}
          stroke={blocked ? '#f87171' : barStroke}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}

      {/* Label & IEC Address stacked cleanly above the contact */}
      <text
        x={cx}
        y={address ? cy - 24 : cy - 16}
        textAnchor="middle"
        fill={labelColor}
        fontSize="9.5"
        fontFamily="monospace"
        fontWeight="700"
      >
        {label}
      </text>
      {address && (
        <text
          x={cx}
          y={cy - 14}
          textAnchor="middle"
          fill={addrColor}
          fontSize="8.8"
          fontFamily="monospace"
          fontWeight="600"
        >
          {address}
        </text>
      )}

      {/* Optional compact status tag below (e.g. OPEN / LATCH) */}
      {subNote && (
        <text
          x={cx}
          y={cy + 21}
          textAnchor="middle"
          fill={blocked ? '#fca5a5' : flowing ? palette.text : '#94a3b8'}
          fontSize="8"
          fontFamily="monospace"
          fontWeight="700"
        >
          {subNote}
        </text>
      )}
    </g>
  );
}

/**
 * Authentic IEC 61131-3 Ladder Output Coil: —( )—
 * Connects seamlessly to horizontal wires at (cx - 14, cy) and (cx + 14, cy).
 */
export function LadderCoil({
  cx,
  cy,
  label,
  address,
  active = false,
  tone = 'emerald',
  subNote,
}: {
  cx: number;
  cy: number;
  label: string;
  address: string;
  active?: boolean;
  tone?: WireTone;
  subNote?: string;
}) {
  const palette = WIRE_PALETTE[tone];
  const stroke = active ? palette.pulse : '#64748b';

  return (
    <g>
      {active && (
        <circle cx={cx} cy={cy} r={16} fill={palette.glow} />
      )}
      {/* Left arc "(" */}
      <path
        d={`M ${cx - 8} ${cy - 12} A 13 13 0 0 0 ${cx - 8} ${cy + 12}`}
        fill="none"
        stroke={stroke}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Right arc ")" */}
      <path
        d={`M ${cx + 8} ${cy - 12} A 13 13 0 0 1 ${cx + 8} ${cy + 12}`}
        fill="none"
        stroke={stroke}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Active center core dot */}
      <circle
        cx={cx}
        cy={cy}
        r={active ? 4.5 : 2.2}
        fill={active ? palette.pulse : '#334155'}
      />

      <text
        x={cx}
        y={cy - 24}
        textAnchor="middle"
        fill={active ? palette.text : '#e2e8f0'}
        fontSize="9.5"
        fontFamily="monospace"
        fontWeight="700"
      >
        {label}
      </text>
      <text
        x={cx}
        y={cy - 14}
        textAnchor="middle"
        fill={active ? palette.pulse : '#94a3b8'}
        fontSize="9"
        fontFamily="monospace"
        fontWeight="700"
      >
        {address}
      </text>
      {subNote && (
        <text
          x={cx}
          y={cy + 22}
          textAnchor="middle"
          fill={active ? palette.text : '#64748b'}
          fontSize="8"
          fontFamily="monospace"
          fontWeight="700"
        >
          {subNote}
        </text>
      )}
    </g>
  );
}

export function FlowLegendStrip() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400 pt-2 border-t border-white/10">
      <span className="inline-flex items-center gap-1.5">
        <span className="relative inline-flex items-center w-5 h-1 rounded-full bg-emerald-500">
          <span className="w-2 h-2 rounded-full bg-emerald-200 border border-emerald-700 ml-1.5" />
        </span>
        <span>Live Moving Current</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-5 h-1 rounded-full bg-amber-400 inline-block" />
        <span>Standby Voltage (24V)</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="font-mono-num font-bold text-slate-300">| |</span>
        <span>NO Contact</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="font-mono-num font-bold text-slate-300">|/|</span>
        <span>NC / Interlock</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="font-mono-num font-bold text-emerald-300">( )</span>
        <span>Relay Coil</span>
      </span>
    </div>
  );
}
