import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { RoomEntry } from '../types/electrical';
import { getEffectiveConnectedWatts, LoadAuditResult } from './loadAuditEngine';

function safeFileName(projectName: string, ext: string): string {
  const clean = (projectName || 'ElectroCalc_Load_Report')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const dateTag = new Date().toISOString().slice(0, 10);
  return `${clean || 'Load_Report'}_${dateTag}.${ext}`;
}

export function exportLoadAuditToPdf(audit: LoadAuditResult, rooms: RoomEntry[]): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;

  // Header Banner (Deep Navy)
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('ElectroCalc BD — Electrical Load Calculation Report', margin, 11);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(251, 191, 36);
  doc.text(
    `Project: ${audit.baseResult.projectName}  |  Type: ${audit.baseResult.buildingType}  |  Status: ${audit.verificationStatus}`,
    margin,
    18
  );
  doc.setTextColor(203, 213, 225);
  doc.setFontSize(8.5);
  doc.text(
    `Generated: ${new Date().toLocaleString('en-GB')}  |  Supply: 1-Ph ${audit.singlePhaseV}V / 3-Ph ${audit.threePhaseV}V, 50Hz (BNBC 2020 Part 8 Ch. 1 / IEC 60364 Ref.)`,
    margin,
    24
  );

  let y = 34;

  // 1. Project & Executive Summary Table
  doc.setTextColor(11, 31, 58);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Executive Engineering Summary', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.2 },
    head: [['Parameter', 'Value', 'Parameter', 'Value']],
    body: [
      ['Total Connected Load', `${audit.totalConnectedKW} kW (${audit.totalConnectedW.toLocaleString()} W)`, 'Effective Demand Factor', `${audit.effectiveDF}`],
      ['Maximum Demand (P)', `${audit.maxDemandKW} kW`, 'Reactive Power (Q)', `${audit.maxDemandKVAR} kVAr`],
      ['Maximum Demand (S)', `${audit.maxDemandKVA} kVA`, 'Overall Vector PF', `${audit.overallVectorPF}`],
      [`Final Design Load (x${audit.safetyFactor})`, `${audit.finalDesignKW} kW`, 'Required Apparent Power', `${audit.finalDesignKVA} kVA`],
      [`MD Current (3-Ph ${audit.threePhaseV}V)`, `${audit.mdCurrent3PhaseA} A`, `Design Current (3-Ph ${audit.threePhaseV}V)`, `${audit.designCurrent3PhaseA} A`],
      ['Main Breaker Selection', audit.breakerCableAudit.breakerSpec, 'Phase Imbalance', `${audit.phaseBalanceAudit.maxDeviationPercent}% (${audit.phaseBalanceAudit.status})`],
      ['Main Feeder Cable', audit.breakerCableAudit.cableSpec, 'ECC / PE Conductor', audit.breakerCableAudit.eccAudit.selectedEccSpec],
      ['Prelim. Generator Est.', `${audit.generatorPreview.preliminaryGensetKVA} kVA (Ess: ${audit.generatorPreview.essentialRunningKW} kW)`, 'Audit Verification', audit.verificationStatus],
    ],
  });

  y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 40;
  y += 7;

  // 2. Floor-Wise Load Schedule
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Floor-Wise Load Schedule', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 8.2 },
    bodyStyles: { fontSize: 8 },
    head: [['Floor', 'Rooms', 'Items', 'Connected (kW)', 'Demand (kW)', 'Reactive (kVAr)', 'Apparent (kVA)']],
    body: audit.floorBreakdown.map((f) => [
      f.floorName,
      String(f.roomCount),
      String(f.itemCount),
      `${f.connectedKW}`,
      `${f.demandKW}`,
      `${f.demandKVAR}`,
      `${f.demandKVA}`,
    ]),
  });

  y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 30;
  y += 7;

  // 3. Category-Wise Demand Factor & Vector PF Table
  if (audit.categoryBreakdown.length > 0) {
    if (y > 240) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('3. Category-Wise Demand Factors & Vector Power', margin, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 7.8 },
      head: [['Category', 'Connected (W)', 'DF', 'Demand (kW)', 'Reactive (kVAr)', 'Vector PF', 'Basis']],
      body: audit.categoryBreakdown.map((c) => [
        c.category,
        c.connectedW.toLocaleString(),
        `${c.demandFactor}`,
        `${c.demandKW}`,
        `${c.demandKVAR}`,
        `${c.effectivePF}`,
        c.standardBasis || 'Editable Default',
      ]),
    });

    y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 30;
    y += 7;
  }

  // 4. Phase Balancing Table (Independent Vector PF per Phase)
  if (y > 230) {
    doc.addPage();
    y = 16;
  }
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('4. Three-Phase R-Y-B Load Balancing (Independent Phase Vector PF)', margin, y);
  y += 3;

  const pb = audit.phaseBalanceAudit;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    head: [['Phase', 'Voltage (L-N)', 'Connected (kW)', 'Demand (kW)', 'Reactive (kVAr)', 'Apparent (kVA)', 'Phase PF', 'Demand I (A)', 'Design I (A)']],
    body: [pb.R, pb.Y, pb.B].map((p) => [
      `Phase ${p.phase}`,
      `${p.voltageV} V`,
      `${p.connectedKW}`,
      `${p.demandKW}`,
      `${p.demandKVAR}`,
      `${p.demandKVA}`,
      `${p.vectorPF}`,
      `${p.demandCurrentA}`,
      `${p.designCurrentA}`,
    ]),
  });

  y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 30;
  y += 7;

  // 5. Main Breaker, Cable & IEC 60364-5-54 ECC Audit
  if (y > 220) {
    doc.addPage();
    y = 16;
  }
  const bc = audit.breakerCableAudit;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('5. Main Breaker, Cable & IEC 60364-5-54 ECC Coordination Audit', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    head: [['Audit Check', 'Result / Engineering Basis']],
    body: [
      ['Audit Status', bc.status + (bc.missingParameters.length > 0 ? ` — Missing: ${bc.missingParameters.join(', ')}` : '')],
      ['Main Breaker', `${bc.breakerSpec} | Frame: ${bc.breakerFrameA} AF | Trip Ir: ${bc.breakerTripSettingIrA}`],
      ['Coordination (IB <= In <= Iz)', bc.coordinationSummary],
      ['Cable Sizing & Derating', `${bc.cableSpec} | kt=${bc.ktFactor}, kg=${bc.kgFactor}, ki=${bc.kiFactor} (Total=${bc.totalDeratingFactor})`],
      ['Voltage Drop', bc.voltageDropPercent !== null ? `${bc.voltageDropV} V (${bc.voltageDropPercent}% — ${bc.voltageDropPass ? 'PASS' : 'FAIL'}) over ${bc.lengthMeters} m` : 'DATA REQUIRED (Enter Cable Length)'],
      ['ECC / PE (IEC 60364-5-54)', `${bc.eccAudit.selectedEccSpec} | Table 54.2: ${bc.eccAudit.table54_2SizeMm2} mm2 | Adiabatic: ${bc.eccAudit.adiabaticRawMm2 !== null ? `${bc.eccAudit.adiabaticRawMm2} -> ${bc.eccAudit.adiabaticSizeMm2} mm2 (k=${bc.eccAudit.kFactor})` : 'DATA REQUIRED'}`],
      ['ECC Governing Basis', bc.eccAudit.governingBasis],
      ['Generator Requirement (Prelim.)', `${audit.generatorPreview.preliminaryGensetKVA} kVA (Essential Running: ${audit.generatorPreview.essentialRunningKW} kW, Largest Motor/Lift: ${audit.generatorPreview.largestMotorOrLiftKW} kW)`],
    ],
  });

  // 6. Room-Wise Appliance Schedule (New page for clean legibility)
  if (rooms.length > 0 && audit.baseResult.mode === 'detailed') {
    doc.addPage();
    y = 16;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('6. Detailed Room-Wise Appliance Schedule', margin, y);
    y += 3;

    const appRows: string[][] = [];
    for (const r of rooms) {
      for (const item of r.items) {
        const connW = Math.round(getEffectiveConnectedWatts(item));
        appRows.push([
          r.floor,
          r.name,
          item.name,
          item.category,
          item.phase || r.defaultPhase || 'Auto',
          `${item.watts}W`,
          String(item.qty),
          `${item.pf}`,
          `${connW}`,
        ]);
      }
    }

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [11, 31, 58], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.3 },
      head: [['Floor', 'Room', 'Appliance', 'Category', 'Phase', 'Rated W', 'Qty', 'PF', 'Connected W']],
      body: appRows,
    });

    y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 30;
    y += 7;
  }

  // 7. Engineering Warnings & Design Disclaimer
  if (y > 235) {
    doc.addPage();
    y = 16;
  }
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('7. Engineering Warnings & Verification Notes', margin, y);
  y += 3;

  const warningRows =
    audit.warnings.length > 0
      ? audit.warnings.map((w) => [w.severity.toUpperCase(), w.title, w.message])
      : [['INFO', 'No Critical Warnings', 'All checked electrical parameters passed within entered assumptions.']];

  warningRows.push([
    'DISCLAIMER',
    'Standard Verification',
    'Verify all final cable ampacities, fault levels, occupancy demand factors, and protection settings against original BNBC 2020 Part 8 Ch. 1, IEC 60364, and manufacturer datasheets (BRB / BBS / Paradise / Schneider / ABB).',
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [180, 83, 9], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.8 },
    head: [['Severity', 'Topic', 'Engineering Detail']],
    body: warningRows,
  });

  doc.save(safeFileName(audit.baseResult.projectName, 'pdf'));
}

export function exportLoadAuditToExcel(audit: LoadAuditResult, rooms: RoomEntry[]): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Project Summary
  const summaryRows = [
    ['ElectroCalc BD — Electrical Load Calculation & Engineering Audit'],
    ['Project Name', audit.baseResult.projectName],
    ['Building Type', audit.baseResult.buildingType],
    ['Calculation Mode', audit.baseResult.mode === 'detailed' ? 'Detailed Room-Wise Schedule' : 'Quick Area x Density'],
    ['Audit Verification Status', audit.verificationStatus],
    ['Generated On', new Date().toLocaleString('en-GB')],
    [],
    ['KEY ENGINEERING RESULTS', 'VALUE', 'UNIT / NOTES'],
    ['Total Connected Load', audit.totalConnectedKW, `kW (${audit.totalConnectedW} W)`],
    ['Maximum Demand (Active)', audit.maxDemandKW, 'kW'],
    ['Maximum Demand (Reactive)', audit.maxDemandKVAR, 'kVAr'],
    ['Maximum Demand (Apparent)', audit.maxDemandKVA, 'kVA'],
    ['Effective Demand Factor', audit.effectiveDF, 'MD kW / Connected kW'],
    ['Overall Vector Power Factor', audit.overallVectorPF, 'MD kW / MD kVA (Vector Sum)'],
    [`Final Design Load (x${audit.safetyFactor})`, audit.finalDesignKW, 'kW (Safety Factor applied after MD)'],
    [`Final Design Apparent Power (x${audit.safetyFactor})`, audit.finalDesignKVA, 'kVA'],
    [`MD Current (3-Phase ${audit.threePhaseV}V)`, audit.mdCurrent3PhaseA, 'A'],
    [`Final Design Current (3-Phase ${audit.threePhaseV}V)`, audit.designCurrent3PhaseA, 'A'],
    [`Final Design Current (1-Phase ${audit.singlePhaseV}V)`, audit.designCurrent1PhaseA, 'A'],
    ['Phase Current Imbalance', `${audit.phaseBalanceAudit.maxDeviationPercent}%`, audit.phaseBalanceAudit.status],
    ['Main Breaker Selection', audit.breakerCableAudit.breakerSpec, audit.breakerCableAudit.coordinationSummary],
    ['Main Feeder Cable', audit.breakerCableAudit.cableSpec, `Derating=${audit.breakerCableAudit.totalDeratingFactor}`],
    ['ECC / PE Size (IEC 60364-5-54)', audit.breakerCableAudit.eccAudit.selectedEccSpec, audit.breakerCableAudit.eccAudit.governingBasis],
    ['Preliminary Generator Est.', `${audit.generatorPreview.preliminaryGensetKVA} kVA`, audit.generatorPreview.note],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Floor-Wise Schedule
  const floorRows = [
    ['Floor', 'Rooms', 'Appliance Qty', 'Connected (W)', 'Connected (kW)', 'Demand (kW)', 'Reactive (kVAr)', 'Apparent (kVA)'],
    ...audit.floorBreakdown.map((f) => [
      f.floorName,
      f.roomCount,
      f.itemCount,
      f.connectedW,
      f.connectedKW,
      f.demandKW,
      f.demandKVAR,
      f.demandKVA,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(floorRows), 'Floor Schedule');

  // Sheet 3: Room-Wise Appliance Schedule
  const applianceRows: (string | number)[][] = [
    ['Floor', 'Room', 'Appliance', 'Category', 'Phase', 'Rated Watt (W)', 'Qty', 'PF', 'Eff (%)', 'DF Override', 'Connected Load (W)'],
  ];
  for (const r of rooms) {
    for (const item of r.items) {
      applianceRows.push([
        r.floor,
        r.name,
        item.name,
        item.category,
        item.phase || r.defaultPhase || 'Auto',
        item.watts,
        item.qty,
        item.pf,
        item.efficiencyPercent ?? 100,
        item.dfOverride ?? 'Category DF',
        Math.round(getEffectiveConnectedWatts(item) * 100) / 100,
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(applianceRows), 'Room Appliances');

  // Sheet 4: Category Demand Factors
  const catRows = [
    ['Category', 'Connected (W)', 'Demand Factor', 'Demand (kW)', 'Reactive (kVAr)', 'Vector PF', 'Standard Basis', 'Reference Note'],
    ...audit.categoryBreakdown.map((c) => [
      c.category,
      c.connectedW,
      c.demandFactor,
      c.demandKW,
      c.demandKVAR,
      c.effectivePF,
      c.standardBasis || 'Editable Default',
      c.clauseRef || '',
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(catRows), 'Category DF');

  // Sheet 5: Phase Balancing
  const pb = audit.phaseBalanceAudit;
  const phaseRows = [
    ['Phase', 'Phase Voltage (V)', 'Connected (kW)', 'Demand (kW)', 'Reactive (kVAr)', 'Apparent (kVA)', 'Phase Vector PF', 'Demand Current (A)', 'Design Current (A)'],
    ...[pb.R, pb.Y, pb.B].map((p) => [
      `Phase ${p.phase}`,
      p.voltageV,
      p.connectedKW,
      p.demandKW,
      p.demandKVAR,
      p.demandKVA,
      p.vectorPF,
      p.demandCurrentA,
      p.designCurrentA,
    ]),
    [],
    ['Average Demand Current (A)', pb.averageDemandCurrentA],
    ['Max Imbalance (%)', pb.maxDeviationPercent, pb.status],
    ['Redistribution Suggestion', pb.redistributionPlan.note],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(phaseRows), 'Phase Balancing');

  // Sheet 6: Breaker, Cable, ECC & Warnings
  const bc = audit.breakerCableAudit;
  const auditRows = [
    ['ENGINEERING AUDIT PARAMETER', 'VALUE'],
    ['Status', bc.status],
    ['Missing Parameters', bc.missingParameters.length > 0 ? bc.missingParameters.join(', ') : 'None'],
    ['Main Breaker', bc.breakerSpec],
    ['Breaker Frame (AF)', bc.breakerFrameA],
    ['Trip Setting (Ir)', bc.breakerTripSettingIrA],
    ['Breaking Capacity (Icu / Ics)', bc.breakerIcuKA ? `${bc.breakerIcuKA} kA / ${bc.breakerIcsKA} kA` : 'DATA REQUIRED'],
    ['IB <= In <= Iz Check', bc.coordinationSummary],
    ['Main Cable', bc.cableSpec],
    ['Derating Factors (kt x kg x ki)', `${bc.ktFactor} x ${bc.kgFactor} x ${bc.kiFactor} = ${bc.totalDeratingFactor}`],
    ['Voltage Drop', bc.voltageDropPercent !== null ? `${bc.voltageDropV} V (${bc.voltageDropPercent}%)` : 'DATA REQUIRED'],
    ['ECC Table 54.2 Size', `${bc.eccAudit.table54_2SizeMm2} mm2`],
    ['ECC Adiabatic Size', bc.eccAudit.adiabaticRawMm2 !== null ? `${bc.eccAudit.adiabaticRawMm2} -> ${bc.eccAudit.adiabaticSizeMm2} mm2 (k=${bc.eccAudit.kFactor})` : 'DATA REQUIRED'],
    ['Selected ECC', bc.eccAudit.selectedEccSpec],
    ['ECC Governing Basis', bc.eccAudit.governingBasis],
    [],
    ['SEVERITY', 'WARNING / NOTE', 'DETAIL'],
    ...audit.warnings.map((w) => [w.severity.toUpperCase(), w.title, w.message]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(auditRows), 'Breaker Cable & Warnings');

  XLSX.writeFile(wb, safeFileName(audit.baseResult.projectName, 'xlsx'));
}
