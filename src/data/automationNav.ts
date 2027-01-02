import type { AutomationSubModule } from '../utils/automationEngine';

export const AUTOMATION_SUB_MODULES: {
  id: AutomationSubModule;
  label: string;
  shortLabel: string;
  desc: string;
  iconName: string;
}[] = [
  {
    id: 'plc',
    label: 'PLC & Ladder Logic',
    shortLabel: 'PLC & Ladder',
    desc: 'I/O & 24V SMPS sizing, scan time & live ladder simulator',
    iconName: 'Cpu',
  },
  {
    id: 'vfd_quickstart',
    label: 'VFD Quick Start',
    shortLabel: 'VFD Quick Start',
    desc: 'Load-profile commissioning: V/f curve, ramp times & parameters',
    iconName: 'Zap',
  },
  {
    id: 'vfd',
    label: 'VFD Drive Sizing',
    shortLabel: 'VFD Drive',
    desc: 'Affinity cube-law savings, derating, DC bus & braking resistor',
    iconName: 'Sliders',
  },
  {
    id: 'scada',
    label: 'SCADA & 4–20 mA',
    shortLabel: 'SCADA / 4-20mA',
    desc: 'Analog scaling, loop power budget, Modbus RTU & historian',
    iconName: 'Radio',
  },
  {
    id: 'relay',
    label: 'Relay Control Logic',
    shortLabel: 'Relay Logic',
    desc: 'IEC ladder simulations with PB latching, traffic light, ATS & logic gates',
    iconName: 'GitBranch',
  },
  {
    id: 'pid',
    label: 'PID & Sensors',
    shortLabel: 'PID & PT100',
    desc: 'Ziegler-Nichols PID tuning & IEC 60751 RTD PT100 converter',
    iconName: 'Activity',
  },
];
