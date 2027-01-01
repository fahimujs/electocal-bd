import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { SubstationDesignReport } from './substationEngine';

function safeFileName(projectName: string, ext: string): string {
  const clean = (projectName || 'Substation_Design_Report')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const dateTag = new Date().toISOString().slice(0, 10);
  return `${clean || 'Substation_Report'}_${dateTag}.${ext}`;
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

export function exportSubstationToPdf(report: SubstationDesignReport): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;

  const {
    input,
    transformer,
    htSystem,
    rmu,
    metering,
    acb,
    shortCircuit,
    apfc,
    busbar,
    generator,
    cable,
    earthing,
    standardsMatrix,
    calculationBlocks,
    warnings,
    missingDataList,
  } = report;

  // Deep Navy Header Banner
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageW, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('ElectroCalc BD — Electrical Substation Design & Audit Report', margin, 10.5);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(251, 191, 36);
  doc.text(
    `Project: ${input.projectName}  |  Type: ${input.buildingType}  |  Rev: ${input.revisionNumber}`,
    margin,
    17
  );

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.2);
  doc.text(
    `Prepared By: ${input.preparedBy || 'Engineer'}  |  Utility: ${input.utilityName}  |  Supply: ${input.htVoltageKV}kV / ${input.ltVoltageV}V 3-Ph ${input.frequencyHz}Hz  |  Date: ${new Date(report.generatedAtIso).toLocaleDateString('en-GB')}`,
    margin,
    23
  );
  doc.text(
    `Overall Verification Status: ${report.overallStatus}${input.isDemoData ? '  |  [DEMO / EXAMPLE DATA — NOT FINAL CONSTRUCTION SPECIFICATIONS]' : ''}`,
    margin,
    28.5
  );

  let y = 37;

  // Demo / Preliminary Notice Strip
  if (input.isDemoData) {
    doc.setFillColor(254, 243, 199);
    doc.rect(margin, y, pageW - margin * 2, 8.5, 'F');
    doc.setTextColor(146, 64, 14);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text(
      'PRELIMINARY / DEMO DATA NOTICE: Current inputs include sample example values. Replace with confirmed site/utility data before final design.',
      margin + 2,
      y + 5.3
    );
    y += 12;
  }

  // 1. Top 8-Metric Executive Summary
  doc.setTextColor(11, 31, 58);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Executive Engineering Summary', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontSize: 8.2 },
    bodyStyles: { fontSize: 7.9 },
    head: [['Parameter', 'Audited Value', 'Parameter', 'Audited Value']],
    body: [
      [
        'Selected Transformer',
        `${transformer.selectedKVA} kVA (${transformer.actualLoadingPct}% loaded, Spare ${transformer.spareCapacityKVA} kVA)`,
        'Overall Status',
        report.overallStatus,
      ],
      [
        `HT Current (${transformer.primaryVoltageKV} kV)`,
        `FLC ${transformer.htFullLoadCurrentA} A | Actual ${transformer.htActualLoadCurrentA} A`,
        `LT Current (${transformer.secondaryVoltageV} V)`,
        `FLC ${transformer.ltFullLoadCurrentA} A | Actual ${transformer.ltActualLoadCurrentA} A`,
      ],
      [
        'HT VCB / RMU',
        `12 kV 630A VCB (${input.htVcbBreakingKA} kA) | ${rmu.ways}-Way RMU`,
        'LT Main ACB',
        `${acb.frameRatingA} A Frame | Ir = ${acb.longTimeSettingIrA} A | ${acb.breakingCapacityKA} kA`,
      ],
      [
        'IEC 60909 Short-Circuit',
        `Terminal ${shortCircuit.terminalIscKA} kA | Panel ${shortCircuit.panelEndIscKA} kA | Peak ${shortCircuit.peakFaultTerminalKA} kA`,
        'APFC / PFI Bank',
        `${apfc.selectedBankKVAR} kVAr (${apfc.capacitorCurrentA} A, ${apfc.capacitorVoltageRatingV} V, ${apfc.detunedPct}% Detuned)`,
      ],
      [
        'Generator (Standby)',
        `${generator.standbyKVA} kVA -> ${generator.standbyDeratedKW} kW derated (${generator.standbyLoadingDeratedPct}%)`,
        'Generator (Prime)',
        `${generator.primeKVA} kVA -> ${generator.primeDeratedKW} kW derated (${generator.primeLoadingDeratedPct}%)`,
      ],
      [
        'Main LT Feeder Cable',
        `${cable.parallelRuns} x ${cable.sizeMm2PerRun} sq.mm ${cable.material} ${cable.insulation} (Iz ${cable.totalDeratedAmpacityA} A, dV ${cable.voltageDropAtFlcPct}%)`,
        'Earthing Estimate',
        `Est. ${earthing.estimatedGridPlusRodsOhm} Ohm (${earthing.rodCount} rods + ${earthing.gridAreaSqM} m2 mesh) | Meas: ${earthing.measuredResistanceOhm !== null ? `${earthing.measuredResistanceOhm} Ohm` : 'Pending'}`,
      ],
    ],
  });

  y = getLastTableY(doc, y + 40) + 6;

  // 2. Transformer Sizing & Margin Separation
  y = ensureSpace(doc, y, 45);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text('2. Transformer Sizing, Margins & Unified Currents', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.8 },
    head: [['Metric', 'Calculated / Selected', 'Basis / Classification']],
    body: [
      ['Connected Load / DF / Max Demand', `${transformer.connectedLoadKW} kW x DF ${transformer.demandFactor} -> MD ${transformer.maxDemandKW} kW`, 'Project Input'],
      ['Apparent Demand (S = kW / PF)', `${transformer.apparentPowerKVA} kVA (at PF ${input.initialPF})`, 'Exact Formula'],
      [`Capacity at ${transformer.loadingLimitPct}% Loading Limit`, `${transformer.requiredAtLoadingLimitKVA} kVA`, transformer.loadingCriterionSource],
      [
        'Optional Project Design Margins (Separate)',
        `1.20x: ${transformer.marginComparison[0].requiredKVA} kVA | 1.25x: ${transformer.marginComparison[1].requiredKVA} kVA | 1.30x: ${transformer.marginComparison[2].requiredKVA} kVA (Active: ${transformer.projectDesignMargin}x)`,
        'Engineering Assumption (Optional Margin — NOT mandatory BNBC)',
      ],
      [
        'Selected Standard Transformer',
        `${transformer.selectedKVA} kVA, ${transformer.primaryVoltageKV}kV/${transformer.secondaryVoltageV}V, ${transformer.vectorGroup}, ${transformer.cooling}, %Z=${transformer.impedancePct}%`,
        `Status: ${transformer.status}`,
      ],
      [
        'Actual Loading & Spare Capacity',
        `Loaded ${transformer.actualLoadingPct}% | Spare ${transformer.spareCapacityKVA} kVA (${transformer.spareCapacityKW} kW, ${transformer.spareCapacityPct}%)`,
        `Headroom before ${transformer.loadingLimitPct}% limit: ${transformer.futureExpansionBeforeLimitPct}%`,
      ],
    ],
  });

  y = getLastTableY(doc, y + 40) + 6;

  // 3. HT Switchgear, RMU & Separate HT/LT Metering
  y = ensureSpace(doc, y, 50);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text('3. HT Switchgear, RMU & Separate HT/LT Metering', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.4 },
    head: [['Equipment', 'Calculated', 'Selected Rating', 'Classification', 'Status']],
    body: [
      ...htSystem.items.map((item) => [
        item.equipment,
        item.calculatedValue,
        item.selectedRating,
        item.classification,
        item.status,
      ]),
      [
        `${rmu.ways}-Way RMU`,
        `${rmu.ringLbsCount} Ring LBS + ${rmu.transformerFeederCount} Tx Tee`,
        `${rmu.incomingFeederConfig} | ${rmu.transformerFeederConfig}`,
        rmu.classification,
        rmu.status,
      ],
      [
        'HT vs LT Metering CTs',
        `HT FLC ${transformer.htFullLoadCurrentA} A | LT FLC ${transformer.ltFullLoadCurrentA} A`,
        `HT CT ${metering.htCtRatio} (${metering.htCtAccuracyAndBurden}) | PT ${metering.htPtRatio} | LT CT ${metering.ltCtRatio}`,
        metering.classification,
        metering.status,
      ],
    ],
  });

  y = getLastTableY(doc, y + 45) + 6;

  // 4. LT ACB & IEC 60909 Short-Circuit Fault Verification
  y = ensureSpace(doc, y, 55);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text(`4. LT Main ACB & IEC 60909 Short-Circuit Verification (${shortCircuit.ltVoltageV} V)`, margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.5 },
    head: [['Check / Protection Element', 'Calculated / Duty', 'Proposed Setting / Rating', 'Status']],
    body: [
      ['LT Main ACB Frame vs Trip (Ir)', `Tx FLC ${acb.ltFullLoadCurrentA} A | Actual ${acb.ltActualLoadCurrentA} A`, `${acb.frameRatingA} A Frame, 4P Draw-out | Ir = ${acb.longTimeSettingIrA} A (${acb.longTimeMultiplierOfFrame}x In)`, acb.status],
      ['ACB Short-Time / Earth-Fault', `Downstream MCCB ${acb.downstreamMccbA} A (Ratio ${acb.selectivityRatio}:1)`, `${acb.shortTimeSettingRange} | ${acb.earthFaultSettingRange}`, acb.selectivityPass ? 'PASS' : 'WARNING'],
      ['IEC 60909 Terminal Fault', `c_max=${shortCircuit.cMaxFactor}, K_T=${shortCircuit.kTFactor}, Motor=${shortCircuit.motorContributionKA} kA`, `I''k3 = ${shortCircuit.terminalIscKA} kA | Peak ip = ${shortCircuit.peakFaultTerminalKA} kA (kappa=${shortCircuit.kappaTerminal})`, shortCircuit.status],
      ['IEC 60909 Panel-End Fault', `Incl. ${cable.lengthM}m cable Z=${shortCircuit.zCableOhm} Ohm`, `I''k3 = ${shortCircuit.panelEndIscKA} kA | Peak ip = ${shortCircuit.peakFaultPanelKA} kA`, shortCircuit.status],
      ...shortCircuit.equipmentChecks.map((eq) => [eq.equipment, eq.faultDuty, eq.proposedRating, eq.status]),
    ],
  });

  y = getLastTableY(doc, y + 45) + 6;

  // 5. Generator Prime vs Standby + APFC + Busbar
  y = ensureSpace(doc, y, 60);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text('5. Generator (Prime vs Standby), APFC & Cu/Al Busbar Audit', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.5 },
    head: [['Subsystem', 'Technical Calculation', 'Selected / Audited Spec', 'Status']],
    body: [
      [
        'Generator — STANDBY Rating',
        `${generator.standbyKVA} kVA x ${generator.genPF} = ${generator.standbyRatedKW} kW -> Derated (${generator.deratingPct}%) = ${generator.standbyDeratedKW} kW`,
        `Essential ${generator.essentialLoadKW} kW -> ${generator.standbyLoadingDeratedPct}% loaded | Emergency Standby: ${generator.suitableForEmergencyStandby ? 'SUITABLE' : 'UNSUITABLE'}`,
        generator.suitableForEmergencyStandby ? 'PASS' : 'FAIL',
      ],
      [
        'Generator — PRIME Rating',
        `${generator.primeKVA} kVA x ${generator.genPF} = ${generator.primeRatedKW} kW -> Derated (${generator.deratingPct}%) = ${generator.primeDeratedKW} kW`,
        `Essential ${generator.essentialLoadKW} kW -> ${generator.primeLoadingDeratedPct}% loaded | Continuous Prime: ${generator.suitableForContinuousPrime ? 'SUITABLE' : 'UNSUITABLE'}`,
        generator.suitableForContinuousPrime ? 'PASS' : 'WARNING',
      ],
      [
        'Generator Motor Start & ATS',
        `Largest Motor ${generator.largestMotorKW} kW (${generator.motorStarterLabel}), I_start=${generator.motorStartingCurrentA} A, Dip=${generator.estimatedVDropOnPrimePct}% (Prime)`,
        `${generator.generatorAcbSpec} | ${generator.atsRatingSpec}`,
        generator.status,
      ],
      [
        'APFC / PFI Capacitor Bank',
        `Req ${apfc.requiredKVAR} kVAr (PF ${apfc.initialPF} -> ${apfc.targetPF}), Current ${apfc.ltCurrentBeforeA}A -> ${apfc.ltCurrentAfterA}A (-${apfc.currentReductionPct}%)`,
        `${apfc.selectedBankKVAR} kVAr (${apfc.stepsDisplay}), ${apfc.capacitorCurrentA} A, ${apfc.capacitorVoltageRatingV} V, ${apfc.detunedPct}% Reactor`,
        apfc.status,
      ],
      [
        `Selected Busbar (${busbar.selected.material})`,
        `Area ${busbar.selected.areaPerPhaseMm2} mm2 | SC Min ${busbar.selected.minThermalScAreaMm2} mm2 | Force ${busbar.selected.electrodynamicForceNPerM} N/m`,
        `${busbar.selected.configuration} -> Derated ${busbar.selected.verifiedContinuousAmpacityA} A (IEC 61439 type test required)`,
        busbar.selected.status,
      ],
      [
        'Busbar Comparison (Cu vs Al)',
        `Cu: ${busbar.copperAudit.configuration} (${busbar.copperAudit.verifiedContinuousAmpacityA} A)`,
        `Al: ${busbar.aluminiumAudit.configuration} (${busbar.aluminiumAudit.verifiedContinuousAmpacityA} A)`,
        'REQUIRES ENGINEER VERIFICATION',
      ],
    ],
  });

  y = getLastTableY(doc, y + 50) + 6;

  // 6. LT Main Feeder Cable & Earthing
  y = ensureSpace(doc, y, 60);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text('6. LT Main Feeder Cable & Substation Earthing', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.5 },
    head: [['Item', 'Calculation / Verification', 'Selected Specification', 'Status']],
    body: [
      [
        'LT Main Phase Cable',
        `Iz = ${cable.perRunBaseAmpacityA} x ${cable.tempDerating} x ${cable.installDerating} x ${cable.groupingDerating} x ${cable.otherDerating} x ${cable.parallelRuns} = ${cable.totalDeratedAmpacityA} A (Ib ${cable.ibCurrentA} <= Ir ${cable.designCurrentA} <= Iz ${cable.totalDeratedAmpacityA})`,
        `${cable.cableDesignation} | dV=${cable.voltageDropAtFlcPct}% (FLC), ${cable.voltageDropAtActualPct}% (Actual) | SC Min ${cable.minScAreaMm2} mm2`,
        cable.status,
      ],
      [
        'Neutral & ECC / PE',
        `Neutral ${cable.harmonicNeutralPct}% | ECC Table 54.2=${cable.eccTable54_2Mm2} mm2 vs Adiabatic=${cable.eccAdiabaticMm2} mm2`,
        `${cable.neutralConductorSpec} | ${cable.earthConductorSpec}`,
        cable.ampacityPass && cable.shortCircuitWithstandPass ? 'PASS' : 'FAIL',
      ],
      [
        'Earthing Estimate vs Measured',
        `R1=${earthing.singleRodResistanceOhm} Ohm, ${earthing.rodCount} rods (Mutual F=${earthing.mutualCouplingFactor}) -> Rods ${earthing.estimatedRodsOnlyOhm} Ohm, Grid+Rods ${earthing.estimatedGridPlusRodsOhm} Ohm`,
        `Measured: ${earthing.measuredResistanceOhm !== null ? `${earthing.measuredResistanceOhm} Ohm` : 'NOT YET MEASURED (Earth Tester Required)'} | Target <= ${earthing.targetOhm} Ohm`,
        earthing.status,
      ],
      ...earthing.subsystems.map((sub) => [
        `Earthing: ${sub.subsystem}`,
        sub.classification,
        sub.specification,
        sub.status,
      ]),
    ],
  });

  y = getLastTableY(doc, y + 50) + 6;

  // 7. Standards Matrix & Equipment Manufacturers
  y = ensureSpace(doc, y, 50);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text('7. BNBC 2020 / IEC Standards Classification & Manufacturer Schedule', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.3 },
    head: [['Topic', 'Standard Ref.', 'Classification', 'Status', 'Engineering Details']],
    body: standardsMatrix.items.map((s) => [
      s.topic,
      s.standardRef,
      s.classification,
      s.status,
      s.details,
    ]),
  });

  y = getLastTableY(doc, y + 40) + 6;

  // 8. Detailed Calculation Blocks
  y = ensureSpace(doc, y, 45);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 58);
  doc.text('8. Engineering Formulas, Warnings & Missing Verification Data', margin, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [15, 45, 82], textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.3 },
    head: [['Calculation Block', 'Formula', 'Final Result', 'Status']],
    body: calculationBlocks.map((b) => [b.title, b.formula, b.finalResult, b.status]),
  });

  y = getLastTableY(doc, y + 35) + 5;

  if (warnings.length > 0 || missingDataList.length > 0) {
    y = ensureSpace(doc, y, 30);
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: [146, 64, 14], textColor: 255, fontSize: 7.8 },
      bodyStyles: { fontSize: 7.4 },
      head: [['Type', 'Action / Verification Required']],
      body: [
        ...warnings.map((w) => ['WARNING', w]),
        ...missingDataList.map((m) => ['DATA REQUIRED', m]),
      ],
    });
    y = getLastTableY(doc, y + 25) + 5;
  }

  // Engineering Disclaimer Footer
  y = ensureSpace(doc, y, 18);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(71, 85, 105);
  const disclaimer =
    'ENGINEERING DISCLAIMER: This report is a preliminary engineering calculation generated by ElectroCalc BD. Final construction, procurement, and utility approval (DESCO/DPDC/NESCO/BREB/WZPDCL/BPDB) must be verified and sealed by a licensed electrical design engineer using confirmed utility fault letters, manufacturer type-test certificates (IEC 61439 / IEC 60076 / BRB-BBS-Paradise datasheets), site soil resistivity measurements, and harmonic studies.';
  const lines = doc.splitTextToSize(disclaimer, pageW - margin * 2);
  doc.text(lines, margin, y);

  doc.save(safeFileName(input.projectName, 'pdf'));
}

export function exportSubstationToExcel(report: SubstationDesignReport): void {
  const wb = XLSX.utils.book_new();
  const {
    input,
    transformer,
    htSystem,
    rmu,
    metering,
    acb,
    shortCircuit,
    apfc,
    busbar,
    generator,
    cable,
    earthing,
    standardsMatrix,
    calculationBlocks,
    warnings,
    missingDataList,
  } = report;

  // Sheet 1: Executive Summary
  const summaryRows: (string | number)[][] = [
    ['ElectroCalc BD — Electrical Substation Design & Audit Report'],
    ['Project Name', input.projectName],
    ['Building Type', input.buildingType],
    ['Revision Number', input.revisionNumber],
    ['Prepared By', input.preparedBy],
    ['Utility Authority', input.utilityName],
    ['Generated At', new Date(report.generatedAtIso).toLocaleString('en-GB')],
    ['Data Mode', input.isDemoData ? 'DEMO / EXAMPLE DATA (Replace before final design)' : 'Custom Project Data'],
    ['Overall Verification Status', report.overallStatus],
    ['Status Reason', report.overallStatusReason],
    [],
    ['TOP SUMMARY METRIC', 'AUDITED VALUE', 'STATUS'],
    ['Selected Transformer', `${transformer.selectedKVA} kVA (${transformer.actualLoadingPct}% loaded, Spare ${transformer.spareCapacityKVA} kVA)`, transformer.status],
    [`HT Current (${transformer.primaryVoltageKV} kV)`, `FLC ${transformer.htFullLoadCurrentA} A | Actual ${transformer.htActualLoadCurrentA} A`, transformer.status],
    [`LT Current (${transformer.secondaryVoltageV} V)`, `FLC ${transformer.ltFullLoadCurrentA} A | Actual ${transformer.ltActualLoadCurrentA} A`, transformer.status],
    ['Selected HT VCB / LT ACB', `12kV 630A VCB (${input.htVcbBreakingKA}kA) | LT ${acb.frameRatingA}A ACB (Ir=${acb.longTimeSettingIrA}A, ${acb.breakingCapacityKA}kA)`, acb.status],
    ['APFC / PFI Rating', `${apfc.selectedBankKVAR} kVAr (${apfc.capacitorCurrentA} A, ${apfc.capacitorVoltageRatingV} V, ${apfc.detunedPct}% Detuned)`, apfc.status],
    ['Generator (Standby / Prime)', `Standby ${generator.standbyKVA} kVA (${generator.standbyLoadingDeratedPct}%) | Prime ${generator.primeKVA} kVA (${generator.primeLoadingDeratedPct}%)`, generator.status],
    ['Main LT Feeder Cable', `${cable.cableDesignation} (Iz=${cable.totalDeratedAmpacityA} A, dV=${cable.voltageDropAtFlcPct}%)`, cable.status],
    ['Earthing System', `Est. ${earthing.estimatedGridPlusRodsOhm} Ohm (${earthing.rodCount} rods + ${earthing.gridAreaSqM} m2 mesh) | Meas: ${earthing.measuredResistanceOhm ?? 'Pending'}`, earthing.status],
    [],
    ['WARNINGS & MISSING VERIFICATION DATA'],
    ...warnings.map((w) => ['WARNING', w]),
    ...missingDataList.map((m) => ['DATA REQUIRED', m]),
    [],
    ['ENGINEERING DISCLAIMER', 'Preliminary engineering design calculation. Final approval requires licensed engineer sign-off, utility fault letter, site earth-tester measurement, harmonic study, and manufacturer datasheets.'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Executive Summary');

  // Sheet 2: Transformer & HT
  const txHtRows: (string | number)[][] = [
    ['TRANSFORMER SIZING & UNIFIED CURRENTS'],
    ['Connected Load (kW)', transformer.connectedLoadKW],
    ['Demand Factor', transformer.demandFactor],
    ['Maximum Demand (kW)', transformer.maxDemandKW],
    ['Initial PF', input.initialPF],
    ['Apparent Maximum Demand (kVA)', transformer.apparentPowerKVA],
    [`Required Capacity @ ${transformer.loadingLimitPct}% Limit (kVA)`, transformer.requiredAtLoadingLimitKVA],
    ['Active Optional Project Margin', `${transformer.projectDesignMargin}x (${transformer.requiredWithProjectMarginKVA} kVA)`],
    ['Margin Comparison (1.20x / 1.25x / 1.30x)', `${transformer.marginComparison[0].requiredKVA} / ${transformer.marginComparison[1].requiredKVA} / ${transformer.marginComparison[2].requiredKVA} kVA`],
    ['Selected Standard Transformer (kVA)', transformer.selectedKVA],
    ['Actual Loading (%)', transformer.actualLoadingPct],
    ['Spare Capacity (kVA / kW / %)', `${transformer.spareCapacityKVA} kVA / ${transformer.spareCapacityKW} kW / ${transformer.spareCapacityPct}%`],
    [`HT FLC / Actual (${transformer.primaryVoltageKV} kV)`, `${transformer.htFullLoadCurrentA} A / ${transformer.htActualLoadCurrentA} A`],
    [`LT FLC / Actual (${transformer.secondaryVoltageV} V)`, `${transformer.ltFullLoadCurrentA} A / ${transformer.ltActualLoadCurrentA} A`],
    [],
    ['HT SWITCHGEAR & PROTECTION'],
    ['Equipment', 'Calculated Value', 'Selected Rating', 'Reason', 'Classification', 'Status', 'Additional Data Required'],
    ...htSystem.items.map((i) => [
      i.equipment,
      i.calculatedValue,
      i.selectedRating,
      i.selectionReason,
      i.classification,
      i.status,
      i.additionalDataRequired,
    ]),
    [],
    ['RMU & SEPARATE HT/LT METERING'],
    ['RMU Ways', `${rmu.ways}-Way (${rmu.ringLbsCount} Ring LBS + ${rmu.transformerFeederCount} Tx Tee)`],
    ['Ring Feeders', rmu.incomingFeederConfig],
    ['Transformer Feeder', rmu.transformerFeederConfig],
    ['VCB Breaking vs LBS Note', `${rmu.vcbBreakingCapacityKA} | ${rmu.lbsBreakingNote}`],
    ['HT Metering CT / PT', `${metering.htCtRatio} (${metering.htCtAccuracyAndBurden}) | PT ${metering.htPtRatio}`],
    ['LT Metering CT', `${metering.ltCtRatio} (${metering.ltCtAccuracyAndBurden})`],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(txHtRows), 'Transformer & HT');

  // Sheet 3: ACB & Short Circuit
  const scRows: (string | number)[][] = [
    ['LT MAIN ACB & PROTECTION'],
    ['Frame Rating (In)', `${acb.frameRatingA} A (4-Pole Draw-out)`],
    ['Long-Time Trip (Ir)', `${acb.longTimeSettingIrA} A (${acb.longTimeMultiplierOfFrame}x In)`],
    ['Short-Time (Isd)', acb.shortTimeSettingRange],
    ['Instantaneous (Ii)', acb.instantaneousSettingNote],
    ['Earth-Fault (Ig)', acb.earthFaultSettingRange],
    ['Breaking Capacity', acb.icuAndIcsKA],
    ['Downstream MCCB Selectivity', `${acb.downstreamMccbA} A (Ratio ${acb.selectivityRatio}:1)`],
    ['ACB Status', acb.status],
    [],
    ['IEC 60909-0 SHORT-CIRCUIT STUDY'],
    ['Voltage Base', `${shortCircuit.ltVoltageV} V (c_max = ${shortCircuit.cMaxFactor})`],
    ['Transformer K_T / %Z', `${shortCircuit.kTFactor} / ${shortCircuit.transformerImpedancePct}%`],
    ['Upstream Utility Fault MVA', shortCircuit.upstreamFaultMVA || 'DATA REQUIRED'],
    ['Fault Data Confirmed by Utility', shortCircuit.faultDataConfirmed ? 'Yes' : 'No (Unconfirmed)'],
    ['Motor Fault Contribution (kA)', shortCircuit.motorContributionKA],
    ['Terminal Fault I\'\'k3 (kA)', shortCircuit.terminalIscKA],
    ['Panel-End Fault I\'\'k3 (kA)', shortCircuit.panelEndIscKA],
    ['Peak Factor kappa / Peak ip Terminal (kA)', `${shortCircuit.kappaTerminal} / ${shortCircuit.peakFaultTerminalKA} kA`],
    ['Short-Circuit Status', shortCircuit.status],
    [],
    ['EQUIPMENT SHORT-CIRCUIT VERIFICATION'],
    ['Equipment', 'Fault Duty', 'Proposed Rating', 'Status', 'Note'],
    ...shortCircuit.equipmentChecks.map((c) => [c.equipment, c.faultDuty, c.proposedRating, c.status, c.note]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(scRows), 'ACB & Short Circuit');

  // Sheet 4: APFC, Busbar & Generator
  const apfcGenRows: (string | number)[][] = [
    ['APFC / PFI CAPACITOR BANK'],
    ['Required / Selected kVAr', `${apfc.requiredKVAR} kVAr / ${apfc.selectedBankKVAR} kVAr`],
    ['Step Sequence', apfc.stepsDisplay],
    ['Capacitor Current / Voltage', `${apfc.capacitorCurrentA} A / ${apfc.capacitorVoltageRatingV} V (Min ${apfc.minRequiredCapVoltageV} V)`],
    ['Detuning Reactor', `${apfc.detunedPct}% — ${apfc.detunedReactorSpec}`],
    ['LT Current Before -> After', `${apfc.ltCurrentBeforeA} A -> ${apfc.ltCurrentAfterA} A (-${apfc.currentReductionA} A / -${apfc.currentReductionPct}%)`],
    ['APFC Status', apfc.status],
    [],
    ['COPPER vs ALUMINIUM BUSBAR AUDIT'],
    ['Material', 'Configuration', 'Area (mm2)', 'Derated Ampacity (A)', 'SC Min Area (mm2)', 'Electrodynamic Force (N/m)', 'Status'],
    [
      'Copper (Cu)',
      busbar.copperAudit.configuration,
      busbar.copperAudit.areaPerPhaseMm2,
      busbar.copperAudit.verifiedContinuousAmpacityA,
      busbar.copperAudit.minThermalScAreaMm2,
      busbar.copperAudit.electrodynamicForceNPerM,
      busbar.copperAudit.status,
    ],
    [
      'Aluminium (Al)',
      busbar.aluminiumAudit.configuration,
      busbar.aluminiumAudit.areaPerPhaseMm2,
      busbar.aluminiumAudit.verifiedContinuousAmpacityA,
      busbar.aluminiumAudit.minThermalScAreaMm2,
      busbar.aluminiumAudit.electrodynamicForceNPerM,
      busbar.aluminiumAudit.status,
    ],
    [],
    ['DIESEL GENERATOR AUDIT (PRIME vs STANDBY SEPARATED)'],
    ['Rating Type', 'Nameplate kVA', 'Rated kW (PF)', 'Derated kW', 'Essential Load (kW)', 'Derated Loading (%)', 'Verdict'],
    [
      'STANDBY (Emergency)',
      generator.standbyKVA,
      generator.standbyRatedKW,
      generator.standbyDeratedKW,
      generator.essentialLoadKW,
      generator.standbyLoadingDeratedPct,
      generator.suitableForEmergencyStandby ? 'SUITABLE FOR STANDBY' : 'UNSUITABLE',
    ],
    [
      'PRIME (Continuous)',
      generator.primeKVA,
      generator.primeRatedKW,
      generator.primeDeratedKW,
      generator.essentialLoadKW,
      generator.primeLoadingDeratedPct,
      generator.suitableForContinuousPrime ? 'SUITABLE FOR PRIME' : 'UNSUITABLE FOR CONTINUOUS PRIME',
    ],
    ['Largest Motor Starting', `${generator.largestMotorKW} kW (${generator.motorStarterLabel}) -> ${generator.motorStartingCurrentA} A (${generator.motorStartingKVA} kVA)`],
    ['Transient Voltage Dip (Prime / Standby)', `${generator.estimatedVDropOnPrimePct}% / ${generator.estimatedVDropOnStandbyPct}% (Xd''=${generator.xdDoublePrime})`],
    ['Generator ACB / ATS', `${generator.generatorAcbSpec} | ${generator.atsRatingSpec}`],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(apfcGenRows), 'APFC, Busbar & Gen');

  // Sheet 5: Cable & Earthing
  const cableEarthRows: (string | number)[][] = [
    ['LT MAIN FEEDER CABLE'],
    ['Cable Designation', cable.cableDesignation],
    ['Reference Table', cable.referenceTableSource],
    ['Base Ampacity per Run (A)', cable.perRunBaseAmpacityA],
    ['Derating Factors (kt / ki / kg / ko)', `${cable.tempDerating} x ${cable.installDerating} x ${cable.groupingDerating} x ${cable.otherDerating} = ${cable.totalDerating}`],
    ['Parallel Runs', cable.parallelRuns],
    ['Exact Derated Iz (A)', cable.totalDeratedAmpacityA],
    ['Coordination Ib <= Ir <= Iz', `${cable.ibCurrentA} A <= ${cable.designCurrentA} A <= ${cable.totalDeratedAmpacityA} A (${cable.ampacityPass ? 'PASS' : 'FAIL'})`],
    ['Voltage Drop (FLC / Actual)', `${cable.voltageDropAtFlcV} V (${cable.voltageDropAtFlcPct}%) / ${cable.voltageDropAtActualV} V (${cable.voltageDropAtActualPct}%)`],
    ['Thermal SC Min / Installed Area', `${cable.minScAreaMm2} mm2 / ${cable.totalPhaseAreaMm2} mm2 (${cable.shortCircuitWithstandPass ? 'PASS' : 'FAIL'})`],
    ['Neutral Conductor', cable.neutralConductorSpec],
    ['ECC / PE Conductor', cable.earthConductorSpec],
    ['Cable Status', cable.status],
    [],
    ['SUBSTATION EARTHING & GROUNDING'],
    ['Target Resistance (Ohm)', earthing.targetOhm],
    ['Soil Resistivity (Ohm.m)', earthing.soilResistivityOhmM],
    ['Single Rod Resistance R1 (Ohm)', earthing.singleRodResistanceOhm],
    ['Rod Count / Spacing / Mutual Factor', `${earthing.rodCount} rods @ ${earthing.rodSpacingM} m (F = ${earthing.mutualCouplingFactor})`],
    ['Estimated Rods-Only Resistance (Ohm)', earthing.estimatedRodsOnlyOhm],
    ['Estimated Grid + Rods Resistance (Ohm)', earthing.estimatedGridPlusRodsOhm],
    ['Site Measured Resistance (Ohm)', earthing.measuredResistanceOhm ?? 'NOT YET MEASURED'],
    ['Grid Conductor Recommendation', earthing.recommendedGridConductor],
    ['Earthing Status', earthing.status],
    [],
    ['EARTHING SUBSYSTEM', 'SPECIFICATION', 'CLASSIFICATION', 'STATUS'],
    ...earthing.subsystems.map((s) => [s.subsystem, s.specification, s.classification, s.status]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cableEarthRows), 'Cable & Earthing');

  // Sheet 6: Standards, Manufacturers & Formulas
  const stdRows: (string | number)[][] = [
    ['BNBC 2020 & IEC STANDARDS CLASSIFICATION MATRIX'],
    ['Topic', 'Standard Reference', 'Classification', 'Status', 'Details'],
    ...standardsMatrix.items.map((s) => [s.topic, s.standardRef, s.classification, s.status, s.details]),
    [],
    ['EQUIPMENT MANUFACTURER & MODEL SCHEDULE'],
    ['Transformer', input.manufacturers.transformerMakeModel],
    ['HT Switchgear / RMU', input.manufacturers.htSwitchgearMakeModel],
    ['LT Main ACB', input.manufacturers.ltAcbMakeModel],
    ['LT Main Cable', input.manufacturers.cableMakeModel],
    ['Diesel Generator', input.manufacturers.generatorMakeModel],
    ['APFC / PFI Bank', input.manufacturers.apfcMakeModel],
    [],
    ['DETAILED ENGINEERING CALCULATION BLOCKS'],
    ['Section', 'Formula', 'Inputs', 'Final Result', 'Selected Rating', 'Status'],
    ...calculationBlocks.map((b) => [b.title, b.formula, b.inputValues, b.finalResult, b.selectedStandardRating, b.status]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(stdRows), 'Standards & Formulas');

  XLSX.writeFile(wb, safeFileName(input.projectName, 'xlsx'));
}
