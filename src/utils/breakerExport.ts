import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  AcScheduleResult,
  BreakerSelectionReport,
  GeneralBreakerResult,
  MainDbResult,
  MotorScheduleResult,
  VerificationStatus,
} from './breakerEngine';

export interface ScheduleExportRow {
  loadName: string;
  quantity: number;
  connectedLoad: string;
  demandLoad: string;
  voltage: string;
  phase: string;
  powerFactor: string;
  calculatedCurrentA: string;
  recommendedBreaker: string;
  cableSize: string;
  protectionStatus: string;
}

export interface BreakerScheduleExportPayload {
  projectName: string;
  sectionLabel: string;
  generatedDate: string;
  rows: ScheduleExportRow[];
  totalConnectedLoad: string;
  totalDemandLoad: string;
  mainDesignCurrent: string;
  mainRecommendedBreaker: string;
  mainCableSize: string;
  overallStatus: VerificationStatus;
  notes: string[];
}

export function buildGeneralExportPayload(
  projectName: string,
  result: GeneralBreakerResult,
  singleContext?: { name: string; voltageV: number; phase: string; pf: number }
): BreakerScheduleExportPayload {
  const rows: ScheduleExportRow[] =
    result.entryMode === 'multi' && result.rows.length > 0
      ? result.rows.map((r) => ({
          loadName: r.item.name,
          quantity: r.item.quantity,
          connectedLoad: `${r.connectedKW} kW`,
          demandLoad: `${r.demandKW} kW`,
          voltage: `${r.item.voltageV} V`,
          phase: r.item.phase === '3-phase' ? '3-Phase' : '1-Phase',
          powerFactor: String(r.item.pf),
          calculatedCurrentA: `${r.demandCurrentA} A`,
          recommendedBreaker: r.individualBreakerLabel,
          cableSize: r.individualCableLabel,
          protectionStatus: result.report.verificationStatus,
        }))
      : [
          {
            loadName: singleContext?.name || 'Single General Load',
            quantity: 1,
            connectedLoad: `${result.totalConnectedKW} kW`,
            demandLoad: `${result.diversifiedDemandKW} kW`,
            voltage: `${singleContext?.voltageV ?? 400} V`,
            phase: singleContext?.phase === '3-phase' ? '3-Phase' : '1-Phase',
            powerFactor: String(singleContext?.pf ?? result.effectivePF),
            calculatedCurrentA: `${result.report.loadCurrentIB} A`,
            recommendedBreaker: result.report.recommendedBreaker,
            cableSize: result.report.cable.arrangementSummary,
            protectionStatus: result.report.verificationStatus,
          },
        ];

  return {
    projectName: projectName.trim() || 'ElectroCalc BD — General Breaker Schedule',
    sectionLabel: 'General MCB / MCCB Load Schedule',
    generatedDate: new Date().toLocaleDateString('en-GB'),
    rows,
    totalConnectedLoad: `${result.totalConnectedKW} kW (${result.totalConnectedKVA} kVA)`,
    totalDemandLoad: `${result.diversifiedDemandKW} kW (${result.diversifiedDemandKVA} kVA)`,
    mainDesignCurrent: `${result.report.loadCurrentIB} A → ${result.report.designCurrentA} A`,
    mainRecommendedBreaker: result.report.recommendedBreaker,
    mainCableSize: result.report.cable.arrangementSummary,
    overallStatus: result.report.verificationStatus,
    notes: result.report.warnings,
  };
}

export function buildAcExportPayload(
  projectName: string,
  result: AcScheduleResult
): BreakerScheduleExportPayload {
  const rows: ScheduleExportRow[] = result.rows.map((r) => ({
    loadName: `${r.unit.name}${r.unit.manufacturerModel ? ` (${r.unit.manufacturerModel})` : ''}`,
    quantity: r.unit.quantity,
    connectedLoad: `${(r.estimatedInputKW * r.unit.quantity).toFixed(2)} kW (${r.coolingTons}T)`,
    demandLoad: `${(r.estimatedInputKW * r.unit.quantity * r.unit.demandFactor).toFixed(2)} kW`,
    voltage: `${r.unit.voltageV} V`,
    phase: r.unit.phase === '3-phase' ? '3-Phase' : '1-Phase',
    powerFactor: String(r.unit.pf),
    calculatedCurrentA: `${r.runningCurrentPerUnitA} A/u (LRA ${r.estimatedLraA} A)`,
    recommendedBreaker: `${r.individualBreaker} | ${r.individualRcd}`,
    cableSize: r.individualCable,
    protectionStatus:
      r.currentSource === 'Estimated from BTU/Ton & COP'
        ? 'PRELIMINARY'
        : result.groupFeederReport.verificationStatus,
  }));

  return {
    projectName: projectName.trim() || 'ElectroCalc BD — AC Breaker Schedule',
    sectionLabel: 'AC Breaker & Group Feeder Schedule',
    generatedDate: new Date().toLocaleDateString('en-GB'),
    rows,
    totalConnectedLoad: `${result.totalConnectedKW} kW (${result.totalCoolingTons} Ton)`,
    totalDemandLoad: `${result.totalDemandKW} kW`,
    mainDesignCurrent: `${result.groupFeederReport.loadCurrentIB} A → ${result.groupFeederReport.designCurrentA} A`,
    mainRecommendedBreaker: result.groupFeederReport.recommendedBreaker,
    mainCableSize: result.groupFeederReport.cable.arrangementSummary,
    overallStatus: result.groupFeederReport.verificationStatus,
    notes: result.groupFeederReport.warnings,
  };
}

export function buildMotorExportPayload(
  projectName: string,
  result: MotorScheduleResult
): BreakerScheduleExportPayload {
  const rows: ScheduleExportRow[] = result.rows.map((r) => ({
    loadName: `${r.motor.name} (${r.motor.starterType})`,
    quantity: r.motor.quantity,
    connectedLoad: `${(r.shaftPowerKW * r.motor.quantity).toFixed(2)} kW shaft`,
    demandLoad: `${(r.electricalInputKW * r.motor.quantity * r.motor.demandFactor).toFixed(2)} kW elec`,
    voltage: `${r.motor.voltageV} V`,
    phase: r.motor.phase === '3-phase' ? '3-Phase' : '1-Phase',
    powerFactor: `${r.motor.pf} (η ${r.motor.efficiencyPercent}%)`,
    calculatedCurrentA: `FLC ${r.flcAmps} A (Start ${r.startingCurrentA} A)`,
    recommendedBreaker: `${r.shortCircuitDevice} | OLR: ${r.overloadRelayRange} | ${r.contactorRating}`,
    cableSize: r.feederCable,
    protectionStatus: result.primaryReport.verificationStatus,
  }));

  return {
    projectName: projectName.trim() || 'ElectroCalc BD — Motor Protection Schedule',
    sectionLabel: 'Motor Breaker, OLR & Contactor Schedule',
    generatedDate: new Date().toLocaleDateString('en-GB'),
    rows,
    totalConnectedLoad: `${result.totalShaftKW} kW shaft`,
    totalDemandLoad: `${result.totalElectricalInputKW} kW electrical`,
    mainDesignCurrent: `${result.primaryReport.loadCurrentIB} A → ${result.primaryReport.designCurrentA} A`,
    mainRecommendedBreaker: result.primaryReport.recommendedBreaker,
    mainCableSize: result.primaryReport.cable.arrangementSummary,
    overallStatus: result.primaryReport.verificationStatus,
    notes: result.primaryReport.warnings,
  };
}

export function buildMainDbExportPayload(
  projectName: string,
  result: MainDbResult
): BreakerScheduleExportPayload {
  const rows: ScheduleExportRow[] = result.rows.map((r) => ({
    loadName: r.circuit.name,
    quantity: r.circuit.quantity,
    connectedLoad: `${r.connectedKW} kW`,
    demandLoad: `${r.demandKW} kW`,
    voltage: `${r.circuit.voltageV} V`,
    phase:
      r.circuit.phaseSlot === 'R'
        ? 'L1 (R) 1Φ'
        : r.circuit.phaseSlot === 'Y'
        ? 'L2 (Y) 1Φ'
        : r.circuit.phaseSlot === 'B'
        ? 'L3 (B) 1Φ'
        : '3-Phase',
    powerFactor: String(r.circuit.pf),
    calculatedCurrentA: `${r.demandCurrentA} A`,
    recommendedBreaker: r.recommendedBreaker,
    cableSize: r.recommendedCable,
    protectionStatus: result.incomerReport.verificationStatus,
  }));

  return {
    projectName: projectName.trim() || 'ElectroCalc BD — Main DB Schedule',
    sectionLabel: 'Main Distribution Board (DB) Load Schedule',
    generatedDate: new Date().toLocaleDateString('en-GB'),
    rows,
    totalConnectedLoad: `${result.totalConnectedKW} kW (${result.totalConnectedKVA} kVA)`,
    totalDemandLoad: `${result.diversifiedDemandKW} kW (${result.diversifiedDemandKVA} kVA)`,
    mainDesignCurrent: `L1=${result.phaseCurrentsA.R}A, L2=${result.phaseCurrentsA.Y}A, L3=${result.phaseCurrentsA.B}A (Imb ${result.phaseCurrentsA.imbalancePercent}%) → Design ${result.incomerReport.designCurrentA} A`,
    mainRecommendedBreaker: `${result.incomerReport.recommendedBreaker} | Busbar ${result.busbarDesignCurrentA} A`,
    mainCableSize: result.incomerReport.cable.arrangementSummary,
    overallStatus: result.incomerReport.verificationStatus,
    notes: result.incomerReport.warnings,
  };
}

export function exportBreakerSchedulePdf(
  payload: BreakerScheduleExportPayload,
  report: BreakerSelectionReport
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Deep Navy Header Banner
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ElectroCalc BD — Electrical Breaker & Load Schedule', 12, 10);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Project: ${payload.projectName}   |   Section: ${payload.sectionLabel}`, 12, 17);
  doc.text(`Date: ${payload.generatedDate}   |   Status: ${payload.overallStatus}`, pageWidth - 12, 17, {
    align: 'right',
  });

  // Summary Block
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Connected Load: ${payload.totalConnectedLoad}`, 12, 31);
  doc.text(`Total Demand Load: ${payload.totalDemandLoad}`, 105, 31);
  doc.text(`Design Current: ${payload.mainDesignCurrent}`, 195, 31);

  doc.text(`Recommended Main / Group Breaker: ${payload.mainRecommendedBreaker}`, 12, 37);
  doc.setFont('helvetica', 'normal');
  doc.text(`Feeder Cable: ${payload.mainCableSize}  (Iz = ${report.cable.totalDeratedAmpacityA} A, ΔV = ${report.cable.vDropPercent}%)`, 12, 42);
  doc.text(`RCCB / RCBO: ${report.rccb.deviceLabel}`, 12, 47);

  // Schedule Table
  autoTable(doc, {
    startY: 52,
    head: [
      [
        '#',
        'Load / Circuit Name',
        'Qty',
        'Connected Load',
        'Demand Load',
        'Voltage',
        'Phase',
        'PF',
        'Calc. Current',
        'Recommended Breaker',
        'Cable Size',
        'Status',
      ],
    ],
    body: payload.rows.map((r, i) => [
      String(i + 1),
      r.loadName,
      String(r.quantity),
      r.connectedLoad,
      r.demandLoad,
      r.voltage,
      r.phase,
      r.powerFactor,
      r.calculatedCurrentA,
      r.recommendedBreaker,
      r.cableSize,
      r.protectionStatus,
    ]),
    foot: [
      [
        '',
        'TOTAL / MAIN FEEDER',
        String(payload.rows.reduce((s, r) => s + r.quantity, 0)),
        payload.totalConnectedLoad,
        payload.totalDemandLoad,
        '—',
        '—',
        '—',
        `${report.loadCurrentIB} A (Design ${report.designCurrentA} A)`,
        payload.mainRecommendedBreaker,
        payload.mainCableSize,
        payload.overallStatus,
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: [236, 253, 245], textColor: [6, 78, 59], fontStyle: 'bold' },
    margin: { left: 10, right: 10 },
  });

  // Engineering Warnings & Disclaimer Footer
  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;
  let y = Math.min(finalY + 8, 182);
  if (payload.notes.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28);
    doc.text('Engineering Warnings:', 12, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    for (const w of payload.notes.slice(0, 3)) {
      const split = doc.splitTextToSize(`• ${w}`, pageWidth - 24);
      doc.text(split, 12, y);
      y += split.length * 3.8;
    }
  }

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.text(
    'PRELIMINARY ENGINEERING CALCULATION — Verify final ratings, selectivity curves, fault levels, and BNBC 2020 / IEC compliance with a licensed electrical engineer before installation.',
    12,
    doc.internal.pageSize.getHeight() - 7
  );

  const safeFile = payload.projectName.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 48);
  doc.save(`${safeFile}_Load_Schedule.pdf`);
}

export function exportBreakerScheduleExcel(
  payload: BreakerScheduleExportPayload,
  report: BreakerSelectionReport
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Project Summary & Protection Verification
  const summaryData = [
    ['ElectroCalc BD — Electrical Breaker & Load Schedule'],
    ['Project Name', payload.projectName],
    ['Section', payload.sectionLabel],
    ['Date', payload.generatedDate],
    ['Overall Protection Status', payload.overallStatus],
    [],
    ['Total Connected Load', payload.totalConnectedLoad],
    ['Total Demand Load', payload.totalDemandLoad],
    ['Design Current (IB -> I_design)', payload.mainDesignCurrent],
    ['Recommended Breaker', payload.mainRecommendedBreaker],
    ['Breaker Type & Frame', `${report.breakerType} / ${report.frameRatingA} A Frame`],
    ['Rated Current (In) / Trip Setting (Ir)', `${report.ratedCurrentInA} A / ${report.tripSettingIrA} A`],
    ['Poles & Trip Curve', `${report.poles} / ${report.tripCurve}`],
    ['Feeder Cable Size', payload.mainCableSize],
    ['Cable Derated Ampacity (Iz)', `${report.cable.totalDeratedAmpacityA} A`],
    ['Voltage Drop', `${report.cable.vDropPercent}% (${report.cable.vDropV} V)`],
    ['Breaking Capacity (Icu / Ics)', `${report.shortCircuit.breakerIcuKA} kA / ${report.shortCircuit.breakerIcsKA} kA`],
    ['Prospective Fault Current (Ik)', report.shortCircuit.prospectiveFaultKA !== null ? `${report.shortCircuit.prospectiveFaultKA} kA` : 'DATA REQUIRED'],
    ['RCCB / RCBO Protection', report.rccb.deviceLabel],
    [],
    ['Formula Used', report.formulaUsed],
    ['Disclaimer', 'Preliminary engineering calculation. Verify with a qualified electrical engineer & BNBC 2020 / IEC standards before installation.'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['!cols'] = [{ wch: 36 }, { wch: 78 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Detailed Load Schedule
  const header = [
    'Sl.',
    'Load / Circuit Name',
    'Quantity',
    'Connected Load',
    'Demand Load',
    'Voltage',
    'Phase',
    'Power Factor',
    'Calculated Current',
    'Recommended Breaker',
    'Cable Size',
    'Protection Status',
  ];
  const tableRows = payload.rows.map((r, i) => [
    i + 1,
    r.loadName,
    r.quantity,
    r.connectedLoad,
    r.demandLoad,
    r.voltage,
    r.phase,
    r.powerFactor,
    r.calculatedCurrentA,
    r.recommendedBreaker,
    r.cableSize,
    r.protectionStatus,
  ]);
  const totalsRow = [
    '',
    'TOTAL / MAIN FEEDER',
    payload.rows.reduce((s, r) => s + r.quantity, 0),
    payload.totalConnectedLoad,
    payload.totalDemandLoad,
    '—',
    '—',
    '—',
    `${report.loadCurrentIB} A (Design ${report.designCurrentA} A)`,
    payload.mainRecommendedBreaker,
    payload.mainCableSize,
    payload.overallStatus,
  ];

  const wsSchedule = XLSX.utils.aoa_to_sheet([
    [`Project: ${payload.projectName} — ${payload.sectionLabel}`],
    [],
    header,
    ...tableRows,
    totalsRow,
  ]);
  wsSchedule['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 9 },
    { wch: 18 },
    { wch: 18 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 24 },
    { wch: 38 },
    { wch: 30 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSchedule, 'Load Schedule');

  const safeFile = payload.projectName.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 48);
  XLSX.writeFile(wb, `${safeFile}_Load_Schedule.xlsx`);
}
