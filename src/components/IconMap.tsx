import React from 'react';
import {
  Activity,
  BatteryCharging,
  BookOpen,
  Building2,
  Cable,
  Calculator,
  ClipboardList,
  CloudLightning,
  Cog,
  Cpu,
  CreditCard,
  Factory,
  FileSearch,
  FolderKanban,
  Fuel,
  Gauge,
  GitBranch,
  Home,
  Lightbulb,
  Radio,
  Receipt,
  ShieldCheck,
  Sliders,
  Sun,
  Zap,
} from 'lucide-react';

export function CalcIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: string;
  className?: string;
}) {
  switch (name) {
    case 'Building2':
      return <Building2 className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'Cable':
      return <Cable className={className} />;
    case 'ClipboardList':
      return <ClipboardList className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Factory':
      return <Factory className={className} />;
    case 'Gauge':
      return <Gauge className={className} />;
    case 'Cog':
      return <Cog className={className} />;
    case 'Fuel':
      return <Fuel className={className} />;
    case 'Sun':
      return <Sun className={className} />;
    case 'CloudLightning':
      return <CloudLightning className={className} />;
    case 'Receipt':
      return <Receipt className={className} />;
    case 'FileSearch':
      return <FileSearch className={className} />;
    case 'CreditCard':
      return <CreditCard className={className} />;
    case 'BatteryCharging':
      return <BatteryCharging className={className} />;
    case 'Lightbulb':
      return <Lightbulb className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'FolderKanban':
      return <FolderKanban className={className} />;
    case 'Home':
      return <Home className={className} />;
    case 'Cpu':
      return <Cpu className={className} />;
    case 'Sliders':
      return <Sliders className={className} />;
    case 'Radio':
      return <Radio className={className} />;
    case 'GitBranch':
      return <GitBranch className={className} />;
    case 'Activity':
      return <Activity className={className} />;
    default:
      return <Calculator className={className} />;
  }
}
