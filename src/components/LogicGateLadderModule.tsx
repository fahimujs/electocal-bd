import React, { useMemo, useState } from 'react';
import { Power, RotateCcw } from 'lucide-react';
import { evaluateLogicGate, LogicGateType } from '../utils/automationEngine';
import {
  FlowLegendStrip,
  LadderCoil,
  LadderContact,
  LiveWire,
} from './LadderSvgPrimitives';

const GATES: LogicGateType[] = ['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR'];

function buildWorkingProcessTrace(
  gate: LogicGateType,
  a: boolean,
  b: boolean,
  output: boolean,
  latchedHold: boolean
): string {
  if (latchedHold && output) {
    return 'LATCH HOLDING: +24V → Stop PB (NC) → Q0.0-NO (Seal-In Latch) → Coil (Q0.0) ON → 0V';
  }
  switch (gate) {
    case 'AND':
      if (a && b) return 'CURRENT FLOWS: +24V → A (NO) CLOSED → B (NO) CLOSED → Coil (Q0.0) ON → 0V';
      if (!a) return 'BLOCKED AT A: +24V stopped at open A (NO) contact → Coil (Q0.0) OFF';
      return 'BLOCKED AT B: +24V passes A (NO) → stopped at open B (NO) contact → Coil (Q0.0) OFF';
    case 'OR':
      if (a && b) return 'CURRENT FLOWS (BOTH): +24V → A (NO) & B (NO) parallel branches → Coil (Q0.0) ON → 0V';
      if (a) return 'CURRENT FLOWS (TOP): +24V → A (NO) CLOSED → Coil (Q0.0) ON → 0V';
      if (b) return 'CURRENT FLOWS (BOTTOM): +24V → B (NO) CLOSED → Coil (Q0.0) ON → 0V';
      return 'BLOCKED: Both parallel contacts A (NO) & B (NO) OPEN → Coil (Q0.0) OFF';
    case 'NAND':
      if (!a && !b) return 'CURRENT FLOWS (BOTH): +24V → A (NC) & B (NC) closed parallel branches → Coil (Q0.0) ON → 0V';
      if (!a) return 'CURRENT FLOWS (TOP): +24V → A (NC) CLOSED (B-NC open) → Coil (Q0.0) ON → 0V';
      if (!b) return 'CURRENT FLOWS (BOTTOM): +24V → B (NC) CLOSED (A-NC open) → Coil (Q0.0) ON → 0V';
      return 'BLOCKED: Both A & B pressed → A (NC) & B (NC) OPEN → Coil (Q0.0) OFF';
    case 'NOR':
      if (!a && !b) return 'CURRENT FLOWS: +24V → A (NC) CLOSED → B (NC) CLOSED → Coil (Q0.0) ON → 0V';
      if (a) return 'BLOCKED AT A: A pressed → A (NC) OPEN → Coil (Q0.0) OFF';
      return 'BLOCKED AT B: B pressed → B (NC) OPEN → Coil (Q0.0) OFF';
    case 'XOR':
      if (a && !b) return 'CURRENT FLOWS (TOP BRANCH): +24V → A (NO) CLOSED → B (NC) CLOSED → Coil (Q0.0) ON → 0V';
      if (!a && b) return 'CURRENT FLOWS (BOTTOM BRANCH): +24V → A (NC) CLOSED → B (NO) CLOSED → Coil (Q0.0) ON → 0V';
      return a && b
        ? 'BLOCKED (A=1, B=1): Top stopped at B (NC) OPEN · Bottom stopped at A (NC) OPEN → Coil (Q0.0) OFF'
        : 'BLOCKED (A=0, B=0): Top stopped at A (NO) OPEN · Bottom stopped at B (NO) OPEN → Coil (Q0.0) OFF';
    case 'XNOR':
      if (a && b) return 'CURRENT FLOWS (TOP BRANCH): +24V → A (NO) CLOSED → B (NO) CLOSED → Coil (Q0.0) ON → 0V';
      if (!a && !b) return 'CURRENT FLOWS (BOTTOM BRANCH): +24V → A (NC) CLOSED → B (NC) CLOSED → Coil (Q0.0) ON → 0V';
      return a
        ? 'BLOCKED (A=1, B=0): Top stopped at B (NO) OPEN · Bottom stopped at A (NC) OPEN → Coil (Q0.0) OFF'
        : 'BLOCKED (A=0, B=1): Top stopped at A (NO) OPEN · Bottom stopped at B (NC) OPEN → Coil (Q0.0) OFF';
  }
}

export function LogicGateLadderModule() {
  const [gate, setGate] = useState<LogicGateType>('AND');
  const [inputA, setInputA] = useState(true);
  const [inputB, setInputB] = useState(false);
  const [latchMode, setLatchMode] = useState(false);
  const [qLatched, setQLatched] = useState(false);

  const gateResult = useMemo(() => evaluateLogicGate(gate, inputA, inputB), [gate, inputA, inputB]);
  const coilOn = latchMode ? gateResult.output || qLatched : gateResult.output;
  const latchedHold = latchMode && qLatched && !gateResult.output;

  const handleToggleA = () => {
    const nextA = !inputA;
    setInputA(nextA);
    if (latchMode && evaluateLogicGate(gate, nextA, inputB).output) {
      setQLatched(true);
    }
  };

  const handleToggleB = () => {
    const nextB = !inputB;
    setInputB(nextB);
    if (latchMode && evaluateLogicGate(gate, inputA, nextB).output) {
      setQLatched(true);
    }
  };

  const handleSelectGate = (nextGate: LogicGateType) => {
    setGate(nextGate);
    setQLatched(false);
  };

  const handleStopReset = () => {
    setInputA(false);
    setInputB(false);
    setQLatched(false);
  };

  const processTrace = buildWorkingProcessTrace(gate, inputA, inputB, coilOn, latchedHold);

  // Branch conduction flags for live current visualization
  const andFlowA = inputA && !inputB;
  const andFlowAll = inputA && inputB;

  const orTopFlow = inputA;
  const orBotFlow = inputB;

  const nandTopFlow = !inputA;
  const nandBotFlow = !inputB;

  const norFlowA = !inputA && inputB;
  const norFlowAll = !inputA && !inputB;

  const xorTopFlow = inputA && !inputB;
  const xorBotFlow = !inputA && inputB;

  const xnorTopFlow = inputA && inputB;
  const xnorBotFlow = !inputA && !inputB;

  const isDualBranch = gate === 'OR' || gate === 'NAND' || gate === 'XOR' || gate === 'XNOR';
  const svgHeight = latchMode ? (isDualBranch ? 254 : 210) : isDualBranch ? 196 : 148;
  const railBottom = svgHeight - 16;

  return (
    <section
      data-testid="logic-gate-ladder-section"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4"
    >
      {/* Compact Header + Gate Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white">
            Logic Gate Relay Ladder Simulation (AND · OR · NAND · NOR · XOR · XNOR)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Operate Pushbuttons A &amp; B to watch live current flow through NO / NC relay contacts and energize Output Q0.0.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="gate-latch-toggle"
            onClick={() => {
              const next = !latchMode;
              setLatchMode(next);
              setQLatched(next ? gateResult.output : false);
            }}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
              latchMode
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            Q0.0 Latch: {latchMode ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={handleStopReset}
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 6 Gate Tabs */}
      <div className="flex flex-wrap gap-2">
        {GATES.map((g) => (
          <button
            key={g}
            type="button"
            data-testid={`logic-gate-tab-${g}`}
            onClick={() => handleSelectGate(g)}
            className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-mono-num font-bold cursor-pointer border transition-colors ${
              gate === g
                ? 'bg-[#0B1F3A] text-amber-300 border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400/70'
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LIVE IEC RELAY LADDER DIAGRAM FOR SELECTED LOGIC GATE */}
        <div className="xl:col-span-7 rounded-xl bg-[#0B1324] border border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-white font-mono-num">
              {gate} Gate · {gateResult.expression}
            </span>
            <span
              data-testid="gate-output-badge"
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-mono-num font-extrabold ${
                coilOn ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50' : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Q0.0 = {coilOn ? '1 (ON)' : '0 (OFF)'}</span>
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 640 ${svgHeight}`}
              className="w-full min-w-[500px] h-auto"
              role="img"
              aria-label={`Live Animated ${gate} Gate IEC Relay Ladder Simulation`}
            >
              {/* Vertical Supply (+24V) & Return (0V) Rails */}
              <LiveWire d={`M 38 16 L 38 ${railBottom}`} flowing={coilOn} liveStandby={!coilOn} tone="emerald" strokeWidth={3.2} />
              <LiveWire d={`M 602 16 L 602 ${railBottom}`} flowing={coilOn} tone="emerald" strokeWidth={3.2} />
              <text x="16" y="12" fill="#fbbf24" fontSize="10" fontFamily="monospace" fontWeight="700">L (+24V)</text>
              <text x="574" y="12" fill="#94a3b8" fontSize="10" fontFamily="monospace" fontWeight="700">N (0V)</text>

              {/* ================= AND (Series A-NO -> B-NO) ================= */}
              {gate === 'AND' && (
                <>
                  <LiveWire d="M 38 72 L 155 72" flowing={andFlowAll} liveStandby={!andFlowAll} tone="emerald" />
                  <LadderContact cx={164} cy={72} label="PB-A" address="I0.0" closed={inputA} flowing={andFlowAll} blocked={!inputA} tone="emerald" />
                  <LiveWire d="M 173 72 L 315 72" flowing={andFlowAll} liveStandby={andFlowA} tone="emerald" />
                  <LadderContact cx={324} cy={72} label="PB-B" address="I0.1" closed={inputB} flowing={andFlowAll} blocked={inputA && !inputB} tone="emerald" />
                  <LiveWire d="M 333 72 L 420 72" flowing={andFlowAll} tone="emerald" />
                </>
              )}

              {/* ================= NOR (Series A-NC -> B-NC) ================= */}
              {gate === 'NOR' && (
                <>
                  <LiveWire d="M 38 72 L 155 72" flowing={norFlowAll} liveStandby={!norFlowAll} tone="emerald" />
                  <LadderContact cx={164} cy={72} label="PB-A" address="I0.0" nc closed={!inputA} flowing={norFlowAll} blocked={inputA} tone="emerald" />
                  <LiveWire d="M 173 72 L 315 72" flowing={norFlowAll} liveStandby={norFlowA} tone="emerald" />
                  <LadderContact cx={324} cy={72} label="PB-B" address="I0.1" nc closed={!inputB} flowing={norFlowAll} blocked={!inputA && inputB} tone="emerald" />
                  <LiveWire d="M 333 72 L 420 72" flowing={norFlowAll} tone="emerald" />
                </>
              )}

              {/* ================= OR (Parallel A-NO || B-NO) ================= */}
              {gate === 'OR' && (
                <>
                  <LiveWire d="M 38 66 L 106 66" flowing={orTopFlow || orBotFlow} liveStandby={!(orTopFlow || orBotFlow)} tone="emerald" />
                  {/* Top Branch A-NO */}
                  <LiveWire d="M 106 66 L 235 66" flowing={orTopFlow} liveStandby={!orTopFlow} tone="emerald" />
                  <LadderContact cx={244} cy={66} label="PB-A" address="I0.0" closed={inputA} flowing={orTopFlow} blocked={!inputA && !inputB} tone="emerald" />
                  <LiveWire d="M 253 66 L 382 66" flowing={orTopFlow} tone="emerald" />
                  {/* Bottom Branch B-NO */}
                  <LiveWire d="M 106 66 L 106 134 L 235 134" flowing={orBotFlow} liveStandby={!orBotFlow} tone="emerald" />
                  <LadderContact cx={244} cy={134} label="PB-B" address="I0.1" closed={inputB} flowing={orBotFlow} blocked={!inputA && !inputB} tone="emerald" />
                  <LiveWire d="M 253 134 L 382 134 L 382 66" flowing={orBotFlow} tone="emerald" />
                  <LiveWire d="M 382 66 L 420 66" flowing={orTopFlow || orBotFlow} tone="emerald" />
                </>
              )}

              {/* ================= NAND (Parallel A-NC || B-NC) ================= */}
              {gate === 'NAND' && (
                <>
                  <LiveWire d="M 38 66 L 106 66" flowing={nandTopFlow || nandBotFlow} liveStandby={!(nandTopFlow || nandBotFlow)} tone="emerald" />
                  {/* Top Branch A-NC */}
                  <LiveWire d="M 106 66 L 235 66" flowing={nandTopFlow} liveStandby={!nandTopFlow} tone="emerald" />
                  <LadderContact cx={244} cy={66} label="PB-A" address="I0.0" nc closed={!inputA} flowing={nandTopFlow} blocked={inputA} tone="emerald" />
                  <LiveWire d="M 253 66 L 382 66" flowing={nandTopFlow} tone="emerald" />
                  {/* Bottom Branch B-NC */}
                  <LiveWire d="M 106 66 L 106 134 L 235 134" flowing={nandBotFlow} liveStandby={!nandBotFlow} tone="emerald" />
                  <LadderContact cx={244} cy={134} label="PB-B" address="I0.1" nc closed={!inputB} flowing={nandBotFlow} blocked={inputB} tone="emerald" />
                  <LiveWire d="M 253 134 L 382 134 L 382 66" flowing={nandBotFlow} tone="emerald" />
                  <LiveWire d="M 382 66 L 420 66" flowing={nandTopFlow || nandBotFlow} tone="emerald" />
                </>
              )}

              {/* ================= XOR (Top: A-NO + B-NC || Bottom: A-NC + B-NO) ================= */}
              {gate === 'XOR' && (
                <>
                  <LiveWire d="M 38 66 L 86 66" flowing={xorTopFlow || xorBotFlow} liveStandby={!(xorTopFlow || xorBotFlow)} tone="emerald" />
                  {/* Top Branch: A(NO) -> B(NC) */}
                  <LiveWire d="M 86 66 L 165 66" flowing={xorTopFlow} liveStandby={!xorTopFlow} tone="emerald" />
                  <LadderContact cx={174} cy={66} label="PB-A" address="I0.0" closed={inputA} flowing={xorTopFlow} blocked={!inputA} tone="emerald" />
                  <LiveWire d="M 183 66 L 295 66" flowing={xorTopFlow} liveStandby={inputA && inputB} tone="emerald" />
                  <LadderContact cx={304} cy={66} label="PB-B" address="I0.1" nc closed={!inputB} flowing={xorTopFlow} blocked={inputB} tone="emerald" />
                  <LiveWire d="M 313 66 L 386 66" flowing={xorTopFlow} tone="emerald" />

                  {/* Bottom Branch: A(NC) -> B(NO) */}
                  <LiveWire d="M 86 66 L 86 138 L 165 138" flowing={xorBotFlow} liveStandby={!xorBotFlow} tone="emerald" />
                  <LadderContact cx={174} cy={138} label="PB-A" address="I0.0" nc closed={!inputA} flowing={xorBotFlow} blocked={inputA} tone="emerald" />
                  <LiveWire d="M 183 138 L 295 138" flowing={xorBotFlow} liveStandby={!inputA && !inputB} tone="emerald" />
                  <LadderContact cx={304} cy={138} label="PB-B" address="I0.1" closed={inputB} flowing={xorBotFlow} blocked={!inputB} tone="emerald" />
                  <LiveWire d="M 313 138 L 386 138 L 386 66" flowing={xorBotFlow} tone="emerald" />
                  <LiveWire d="M 386 66 L 420 66" flowing={xorTopFlow || xorBotFlow} tone="emerald" />
                </>
              )}

              {/* ================= XNOR (Top: A-NO + B-NO || Bottom: A-NC + B-NC) ================= */}
              {gate === 'XNOR' && (
                <>
                  <LiveWire d="M 38 66 L 86 66" flowing={xnorTopFlow || xnorBotFlow} liveStandby={!(xnorTopFlow || xnorBotFlow)} tone="emerald" />
                  {/* Top Branch: A(NO) -> B(NO) */}
                  <LiveWire d="M 86 66 L 165 66" flowing={xnorTopFlow} liveStandby={!xnorTopFlow} tone="emerald" />
                  <LadderContact cx={174} cy={66} label="PB-A" address="I0.0" closed={inputA} flowing={xnorTopFlow} blocked={!inputA} tone="emerald" />
                  <LiveWire d="M 183 66 L 295 66" flowing={xnorTopFlow} liveStandby={inputA && !inputB} tone="emerald" />
                  <LadderContact cx={304} cy={66} label="PB-B" address="I0.1" closed={inputB} flowing={xnorTopFlow} blocked={inputA && !inputB} tone="emerald" />
                  <LiveWire d="M 313 66 L 386 66" flowing={xnorTopFlow} tone="emerald" />

                  {/* Bottom Branch: A(NC) -> B(NC) */}
                  <LiveWire d="M 86 66 L 86 138 L 165 138" flowing={xnorBotFlow} liveStandby={!xnorBotFlow} tone="emerald" />
                  <LadderContact cx={174} cy={138} label="PB-A" address="I0.0" nc closed={!inputA} flowing={xnorBotFlow} blocked={inputA} tone="emerald" />
                  <LiveWire d="M 183 138 L 295 138" flowing={xnorBotFlow} liveStandby={!inputA && inputB} tone="emerald" />
                  <LadderContact cx={304} cy={138} label="PB-B" address="I0.1" nc closed={!inputB} flowing={xnorBotFlow} blocked={inputB} tone="emerald" />
                  <LiveWire d="M 313 138 L 386 138 L 386 66" flowing={xnorBotFlow} tone="emerald" />
                  <LiveWire d="M 386 66 L 420 66" flowing={xnorTopFlow || xnorBotFlow} tone="emerald" />
                </>
              )}

              {/* Optional Parallel Q0.0 Seal-In Latch Branch + Stop PB NC */}
              {latchMode && (
                <>
                  <LiveWire
                    d={`M 68 ${isDualBranch ? 66 : 72} L 68 ${svgHeight - 38} L 235 ${svgHeight - 38}`}
                    flowing={qLatched}
                    liveStandby={!qLatched}
                    tone="emerald"
                  />
                  <LadderContact
                    cx={244}
                    cy={svgHeight - 38}
                    label="Q0.0 Latch"
                    address="Q0.0-NO"
                    closed={coilOn}
                    flowing={qLatched}
                    tone="emerald"
                    subNote={latchedHold ? 'HOLDING' : undefined}
                  />
                  <LiveWire
                    d={`M 253 ${svgHeight - 38} L 420 ${svgHeight - 38} L 420 ${isDualBranch ? 66 : 72}`}
                    flowing={qLatched}
                    tone="emerald"
                  />
                </>
              )}

              {/* Output Branch -> Stop PB (when Latch ON) -> Coil (Q0.0) -> Right Rail */}
              {latchMode ? (
                <>
                  <LiveWire d={`M 420 ${isDualBranch ? 66 : 72} L 455 ${isDualBranch ? 66 : 72}`} flowing={coilOn} tone="emerald" />
                  <LadderContact cx={464} cy={isDualBranch ? 66 : 72} label="Stop PB" address="I0.2" nc closed={true} flowing={coilOn} tone="emerald" />
                  <LiveWire d={`M 473 ${isDualBranch ? 66 : 72} L 524 ${isDualBranch ? 66 : 72}`} flowing={coilOn} tone="emerald" />
                </>
              ) : (
                <LiveWire d={`M 420 ${isDualBranch ? 66 : 72} L 524 ${isDualBranch ? 66 : 72}`} flowing={coilOn} tone="emerald" />
              )}

              <LadderCoil
                cx={538}
                cy={isDualBranch ? 66 : 72}
                label="Output"
                address="Q0.0"
                active={coilOn}
                tone="emerald"
                subNote={coilOn ? 'ON (1)' : 'OFF (0)'}
              />
              <LiveWire d={`M 552 ${isDualBranch ? 66 : 72} L 602 ${isDualBranch ? 66 : 72}`} flowing={coilOn} tone="emerald" />
            </svg>
          </div>

          <div
            data-testid="gate-working-process"
            className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-[11px] font-mono-num text-emerald-300"
          >
            {processTrace}
          </div>
          <FlowLegendStrip />
        </div>

        {/* PUSHBUTTON INPUTS + LIVE CLICKABLE TRUTH TABLE */}
        <div className="xl:col-span-5 space-y-3">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Pushbutton Inputs (Click to Press / Release)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="gate-pb-a"
                onClick={handleToggleA}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-mono-num font-bold flex items-center justify-between cursor-pointer border transition-all ${
                  inputA
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                }`}
              >
                <span>PB-A (I0.0)</span>
                <span>{inputA ? '1' : '0'}</span>
              </button>
              <button
                type="button"
                data-testid="gate-pb-b"
                onClick={handleToggleB}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-mono-num font-bold flex items-center justify-between cursor-pointer border transition-all ${
                  inputB
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                }`}
              >
                <span>PB-B (I0.1)</span>
                <span>{inputB ? '1' : '0'}</span>
              </button>
            </div>
            {latchMode && (
              <button
                type="button"
                onClick={() => setQLatched(false)}
                className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Stop PB (I0.2) — Break Q0.0 Latch
              </button>
            )}
          </div>

          {/* Clickable Truth Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                <tr>
                  <th className="px-3.5 py-2">PB-A</th>
                  <th className="px-3.5 py-2">PB-B</th>
                  <th className="px-3.5 py-2">Q0.0 ({gate})</th>
                  <th className="px-3.5 py-2">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                {gateResult.truthTable.map((row, idx) => {
                  const isCurrent = row.a === inputA && row.b === inputB;
                  return (
                    <tr
                      key={idx}
                      onClick={() => {
                        setInputA(row.a);
                        setInputB(row.b);
                        if (latchMode && row.out) setQLatched(true);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-amber-50 dark:bg-amber-500/15 font-bold text-[#0B1F3A] dark:text-amber-200'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <td className="px-3.5 py-2">{row.a ? '1' : '0'}</td>
                      <td className="px-3.5 py-2">{row.b ? '1' : '0'}</td>
                      <td className="px-3.5 py-2">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            row.out
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {row.out ? '1 (ON)' : '0 (OFF)'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 font-sans text-[11px]">
                        {isCurrent ? 'Active' : 'Click'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
