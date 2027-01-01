import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PfiAuditReport } from './pfiEngine';

function safeFileName(projectName: string): string {
  const clean = (projectName || 'ElectroCalc_PFI_APFC_Report')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const dateTag = new Date().toISOString().slice(0, 10);
  return `${clean || 'PFI_Report'}_${dateTag}.pdf`;
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const tableDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return tableDoc.lastAutoTable?.finalY ?? fallback;
}

function ensureSpace(doc: jsPDF, currentY: number, minRequiredMm: number): number {
  const pageH = doc.internal.pageSize.getHeight();
  if (currentY + minRequiredMm > pageH - 14) {
    doc.addPage();
    return 16;
  }
  return currentY;
}

export function buildPfiPlainTextSummary(report: PfiAuditReport): string {
  const { core, bank, capacitorReactor, protection, relayCt, input } = report;
  return [
    `ElectroCalc BD — PFI / APFC Engineering Audit Report`,
    `Project: ${input.projectName}${input.isDemoData ? ' [DEMO DATA]' : ''}`,
    `Verification Status: ${report.verificationStatus}`,
    ``,
    `1. Required Capacitor kVAr: ${core.requiredKVAR} kVAr`,
    `2. Selected APFC Bank: ${bank.selectedBankKVAR} kVAr (${bank.bankModeLabel})`,
    `3. Existing PF -> Target PF: ${core.existingPF} -> ${core.targetPF}`,
    `4. Line Current (${core.voltageV}V ${core.phase}): ${core.currentBeforeA} A -> ${core.currentAfterA} A`,
    `5. Apparent Power & kVA Saved: ${core.sBeforeKVA} kVA -> ${core.sAfterKVA} kVA (Saved ${core.kvaSaved} kVA)`,
    `6. Current Reduction: ${core.currentReductionDisplay}`,
    `7. Capacitor Steps: ${bank.stepsLabel} (Sum = ${bank.stepsSumKVAR} kVAr)`,
    `8. Capacitor & Reactor: ${capacitorReactor.capacitorVoltageRatingV} V Cap, ${capacitorReactor.detunedReactorPct}% Detuned (${capacitorReactor.tuningFrequencyHz ? `${capacitorReactor.tuningFrequencyHz} Hz` : 'None'})`,
    `9. Protection & Relay: Main ${protection.mainMccbSpec} | CT ${relayCt.ctRatioLabel} (${relayCt.ctLocationLabel}) | ${relayCt.relayStages}-Stage Relay`,
    ``,
    `Note: ${report.recommendationEn}`,
  ].join('\n');
}

export function exportPfiToPdf(report: PfiAuditReport): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;

  const { input, core, bank, capacitorReactor, protection, relayCt, warnings, missingDataList } = report;

  // Deep Navy Header Banner
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageW, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('ElectroCalc BD — PFI / APFC Capacitor Bank Engineering Report', margin, 10.5);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(251, 191, 36);
  doc.text(
    `Project: ${input.projectName}${input.isDemoData ? ' [DEMO DATA]' : ''}  |  Status: ${report.verificationStatus}`,
    margin,
    17
  );

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.2);
  doc.text(
    `Load: ${core.loadKW} kW  |  PF: ${core.existingPF} -> ${core.targetPF}  |  Supply: ${core.voltageV}V ${core.phase} ${input.frequencyHz}Hz  |  Date: ${new Date(report.generatedAtIso).toLocaleDateString('en-GB')}`,
    margin,
    24
  );

  let y = 36;

  // 1. Top 8-Metric Summary
  doc.setTextColor(11, 31, 58);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('1. PFI / APFC Executive Summary', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontSize: 8.2 },
    bodyStyles: { fontSize: 8 },
    head: [['Parameter', 'Audited Value', 'Parameter', 'Audited Value']],
    body: [
      ['Required Capacitor kVAr', `${core.requiredKVAR} kVAr`, 'Selected APFC Bank', `${bank.selectedBankKVAR} kVAr (${bank.bankModeLabel})`],
      ['Existing PF -> Target PF', `${core.existingPF} -> ${core.targetPF}`, 'Current Reduction', core.currentReductionDisplay],
      ['Before / After Current', `${core.currentBeforeA} A -> ${core.currentAfterA} A`, 'kVA Saved', `${core.kvaSaved} kVA (${core.sBeforeKVA} -> ${core.sAfterKVA} kVA)`],
      ['Reactive Power Before/After', `${core.qBeforeKVAR} -> ${core.qAfterKVAR} kVAr`, 'Verification Status', report.verificationStatus],
      ['Capacitor Step Layout', `${bank.stepsLabel} (Sum ${bank.stepsSumKVAR} kVAr)`, 'Total Bank Current', `${bank.totalBankCurrentA} A @ ${core.voltageV} V`],
    ],
  });

  y = getLastTableY(doc, y + 36) + 6;

  // 2. Capacitor Steps & Low-Load Non-Overcompensation Table
  y = ensureSpace(doc, y, 50);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Step Schedule & Low-Load Non-Overcompensation Check', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.5 },
    head: [['Load %', 'Active kW', 'Q Demand (kVAr)', 'Req Qc (kVAr)', 'Switched ON', 'Achieved PF', 'Status']],
    body: bank.lowLoadCheck.map((row) => [
      `${row.loadPercent}%`,
      `${row.activeLoadKW} kW`,
      `${row.reactiveDemandKVAR}`,
      `${row.requiredCompensationKVAR}`,
      `${row.switchedOnKVAR} kVAr (${row.activeStepsCount} steps)`,
      `${row.resultingPF} ${row.pfNature}`,
      row.status,
    ]),
  });

  y = getLastTableY(doc, y + 35) + 6;

  // 3. Capacitor & Detuned Reactor Compatibility
  y = ensureSpace(doc, y, 42);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Capacitor & Detuned Reactor Compatibility', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.6 },
    head: [['Parameter', 'Value / Specification', 'Engineering Verification']],
    body: [
      ['Capacitor Rated Voltage', `${capacitorReactor.capacitorVoltageRatingV} V`, `Operating V across cap = ${capacitorReactor.operatingVoltageAcrossCapV} V (${capacitorReactor.voltageCompatibilityOk ? 'Margin OK' : 'INCOMPATIBLE'})`],
      ['Detuned Reactor % & Tuning', `${capacitorReactor.detunedReactorPct}% (${capacitorReactor.tuningFrequencyHz ? `${capacitorReactor.tuningFrequencyHz} Hz` : 'No Reactor'})`, capacitorReactor.harmonicBlockedLabel],
      ['Effective Output @ Supply V', `${capacitorReactor.effectiveBankOutputAtSupplyKVAR} kVAr @ ${core.voltageV} V`, `Verify against manufacturer rated output for ${capacitorReactor.capacitorVoltageRatingV} V unit`],
      ['Harmonic Distortion (THD)', capacitorReactor.siteThdVoltagePct !== null ? `THD-V ${capacitorReactor.siteThdVoltagePct}%` : 'DATA REQUIRED (Not Measured)', capacitorReactor.harmonicStudyWarning],
    ],
  });

  y = getLastTableY(doc, y + 35) + 6;

  // 4. Protection & Safety Checklist
  y = ensureSpace(doc, y, 55);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('4. Electrical Protection & Safety Checks (Preliminary vs Verified)', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.6 },
    bodyStyles: { fontSize: 7.3 },
    head: [['Component', 'Basis', 'Preliminary Suggestion', 'Status']],
    body: protection.items.map((p) => [
      p.component,
      p.calculatedBasis,
      p.preliminaryRecommendation,
      p.status,
    ]),
  });

  y = getLastTableY(doc, y + 45) + 6;

  // 5. APFC Relay & CT Configuration
  y = ensureSpace(doc, y, 45);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('5. APFC Relay & CT Configuration', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.5 },
    head: [['Setting', 'Configuration', 'Note']],
    body: [
      ['CT Ratio & Accuracy', `${relayCt.ctRatioLabel} (${relayCt.ctAccuracyAndBurden})`, `Auto Recommended >= ${relayCt.recommendedCtPrimaryA}/5 A`],
      ['CT Location & Polarity', `${relayCt.ctLocationLabel} | Polarity: ${relayCt.ctPolarityConfirmed ? 'Confirmed' : 'Pending Site Check'}`, relayCt.ctPlacementExplanation],
      ['APFC Relay Stages & C/k', `${relayCt.relayStages}-Stage Relay (${relayCt.requiredStages} steps used) | C/k = ${relayCt.activeCKSensitivity}`, `Delay ${bank.switchingControl.minSwitchingDelaySec}s · Discharge ${bank.switchingControl.dischargeTimeSec}s · Hysteresis ${bank.switchingControl.switchingHysteresisPct}%`],
      ['Operating Mode', `${relayCt.operatingMode === 'generator' ? 'Generator Mode' : 'Utility Mode'} (Target PF ${relayCt.targetPfSetting})`, relayCt.operatingModeNote],
    ],
  });

  y = getLastTableY(doc, y + 35) + 5;

  if (warnings.length > 0 || missingDataList.length > 0) {
    y = ensureSpace(doc, y, 30);
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: [146, 64, 14], textColor: 255, fontSize: 7.6 },
      bodyStyles: { fontSize: 7.3 },
      head: [['Alert Type', 'Engineering Action Required']],
      body: [
        ...warnings.map((w) => ['WARNING', w]),
        ...missingDataList.map((m) => ['DATA REQUIRED', m]),
      ],
    });
    y = getLastTableY(doc, y + 25) + 5;
  }

  y = ensureSpace(doc, y, 16);
  doc.setFontSize(7.4);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(71, 85, 105);
  const disclaimer =
    'ENGINEERING DISCLAIMER: Preliminary PFI/APFC engineering calculation. Final capacitor voltage rating, detuned reactor tuning, MCCB Icu/Ics breaking capacity, harmonic distortion compliance (IEEE 519), and CT polarity must be verified by a licensed electrical engineer using manufacturer datasheets and site measurements.';
  doc.text(doc.splitTextToSize(disclaimer, pageW - margin * 2), margin, y);

  doc.save(safeFileName(input.projectName));
}
