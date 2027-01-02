import {
  AppliancePreset,
  BuildingType,
  CableSpec,
  CalculatorMeta,
  CategoryFactorConfig,
  TariffSlab,
  UtilityProvider,
} from '../types/electrical';

export const BANGLADESH_STANDARDS = {
  singlePhaseVoltage: 230,
  threePhaseVoltage: 400,
  transformerSecondaryLL: 415,
  maxLowVoltageLL: 415,
  maxLowVoltageEarth: 240,
  htVoltageKV: 11,
  frequencyHz: 50,
  defaultPF: 0.85,
  targetPFI: 0.98,
  minPFI: 0.95,
  defaultSafetyFactor: 1.25,
  minBranchSparePercent: 20,
  maxContinuousTxGenLoading: 0.8,
  maxVoltageDropPercent: 5.0,
  lightingVoltageDropPercent: 3.0,
  minInsulationResistanceMOhm: 5,
};

export const CALCULATOR_DIRECTORY: CalculatorMeta[] = [
  {
    id: 'load',
    title: 'Electrical Load & Building Design',
    bnTitle: 'ভবনের লোড ক্যালকুলেশন ও রুম শিডিউল',
    shortDesc: 'Room-wise load schedule, DB/SDB design, phase load balancing, demand factor, vector PF & safety factor.',
    category: 'Electrical Load & Building Design',
    iconName: 'Building2',
    keywords: [
      'load', 'schedule', 'room-wise', 'demand factor', 'diversity', 'building', 'room',
      'db', 'sdb', 'mdb', 'phase load balancing', 'kw', 'kva', 'ryb', 'bnbc', 'density',
    ],
    subTopics: ['Electrical Load Calculation', 'Room-wise Load Schedule', 'DB / SDB Design', 'Phase Load Balancing', 'Demand Factor'],
    featured: true,
  },
  {
    id: 'wiring_boq',
    title: 'House Wiring Cost / BOQ Estimate',
    bnTitle: 'বাসা ওয়্যারিং খরচ ও বিওকিউ (BOQ) হিসাব',
    shortDesc: 'Room/flat point-wise BOQ table, editable Bangladesh market rates, ±10% range, saved Load import & BNBC minimum cable/MCB check.',
    category: 'Electrical Load & Building Design',
    iconName: 'ClipboardList',
    keywords: [
      'house wiring', 'wiring cost', 'wiring boq', 'boq', 'estimate', 'flat wiring', 'room points',
      'cable estimate', 'conduit', 'mcb', 'db box', 'wiring budget', 'bnbc minimum cable',
      'ওয়্যারিং খরচ', 'ওয়্যারিং খরচ', 'হাউস ওয়্যারিং', 'বাসা ওয়্যারিং', 'বিওকিউ',
    ],
    subTopics: ['House Wiring BOQ Table', 'Editable Local Market Rates', 'BNBC Min Cable & MCB Check', 'Reuse Saved Load Data'],
    featured: true,
  },
  {
    id: 'illumination',
    title: 'Lighting / Lux & Ceiling Fan',
    bnTitle: 'লাইটিং / লাক্স ও সিলিং ফ্যান ক্যালকুলেশন',
    shortDesc: 'Lumen method Lux design, interactive 2D fixture grid & heatmap, SHR check, emergency light & separate ceiling fan guide.',
    category: 'Electrical Load & Building Design',
    iconName: 'Lightbulb',
    keywords: [
      'illumination', 'lighting', 'lux', 'lumen', 'room', 'uf', 'mf', 'shr', '2d layout',
      'heatmap', 'emergency lighting', 'ceiling fan', 'fan', 'bldc', 'bnbc', 'fixture',
    ],
    subTopics: ['Lighting / Lux Calculation', '2D Room Fixture Layout', 'Emergency Lighting', 'Ceiling Fan Calculation'],
    featured: true,
  },
  {
    id: 'breaker',
    title: 'Circuit Breaker & Protection Sizing',
    bnTitle: 'সার্কিট ব্রেকার ও প্রোটেকশন সাইজিং',
    shortDesc: 'MCB/MCCB/ACB selection (6A–1600A), RCCB/RCBO 30mA/100mA, B/C/D curves, AC/Motor/Main DB & coordination.',
    category: 'Electrical Protection',
    iconName: 'ShieldCheck',
    keywords: [
      'breaker', 'mcb', 'mccb', 'acb', 'rccb', 'rcbo', 'curve', 'tpn', 'ac breaker',
      'motor breaker', 'main db', 'coordination', 'short circuit', 'ka', 'protection',
    ],
    subTopics: ['MCB / MCCB / ACB Selection', 'RCCB / RCBO Selection', 'Breaker Coordination', 'Short-Circuit Check'],
    featured: true,
  },
  {
    id: 'motor',
    title: 'Motor Protection & Starter Sizing',
    bnTitle: 'ইন্ডাকশন মোটর প্রোটেকশন ও স্টার্টার',
    shortDesc: 'FLC (400V/415V), DOL/Star-Delta/Soft Starter/VFD selection, overload relay range, MCCB & motor feeder cable.',
    category: 'Electrical Protection',
    iconName: 'Cog',
    keywords: [
      'motor', 'motor protection', 'hp', 'kw', 'dol', 'star delta', 'soft starter', 'vfd',
      'overload relay', 'olr', 'flc', 'starting current', '400v', '415v',
    ],
    subTopics: ['Motor Protection', 'Overload Relay Selection', 'DOL / Star-Delta / Soft Starter', 'Motor Feeder Cable'],
  },
  {
    id: 'cable',
    title: 'Cable, Voltage Drop & Conduit Sizing',
    bnTitle: 'ক্যাবল সাইজিং, ভোল্টেজ ড্রপ ও আর্থ কন্ডাক্টর',
    shortDesc: 'Cu/Al cable sizing (1.5–300 mm²), voltage drop ≤5%, derating factors, parallel runs, ECC & conduit/tray guidance.',
    category: 'Cable & Wiring',
    iconName: 'Cable',
    keywords: [
      'cable', 'wire', 'sq.mm', 'voltage drop', 'derating', 'parallel cable', 'conduit',
      'cable tray', 'copper', 'aluminium', 'xlpe', 'pvc', 'ecc', 'earth conductor', 'ac', 'pump',
    ],
    subTopics: ['Cable Sizing Calculator', 'Voltage Drop Calculator', 'Derating Factor', 'Parallel Cable', 'ECC & Conduit'],
    featured: true,
  },
  {
    id: 'substation',
    title: 'Substation, Transformer & Busbar',
    bnTitle: 'সাবস্টেশন, ট্রান্সফরমার ও বাসবার ডিজাইন',
    shortDesc: '11kV/415V Transformer sizing (80% loading), HT VCB/CT/PT/LA, LT ACB/MCCB, Copper/Al Busbar & substation earthing.',
    category: 'Power System',
    iconName: 'Factory',
    keywords: [
      'substation', 'transformer', '11kv', 'vcb', 'lbs', 'ct', 'pt', 'acb', 'busbar',
      'ht', 'lt', 'switchgear', 'power system', 'short circuit',
    ],
    subTopics: ['Transformer Sizing', 'Substation Design (11kV/415V)', 'Busbar Sizing', 'HT / LT Switchgear'],
    featured: true,
  },
  {
    id: 'generator',
    title: 'Generator Sizing & ATS',
    bnTitle: 'জেনারেটর সাইজিং, ATS ও ফুয়েল হিসাব',
    shortDesc: 'Essential + motor starting kVA, ≤80% continuous loading, standard diesel genset sizing, ATS rating & fuel L/hr.',
    category: 'Power System',
    iconName: 'Fuel',
    keywords: ['generator', 'genset', 'diesel', 'kva', 'fuel', 'backup', 'ats', 'starting kva'],
    subTopics: ['Generator Sizing', 'ATS Selection', 'Fuel Consumption'],
  },
  {
    id: 'gen_fuel',
    title: 'Generator Fuel Cost Calculator',
    bnTitle: 'জেনারেটর তেল খরচ ও প্রতি ইউনিট হিসাব',
    shortDesc: 'Diesel L/hour, L/day, L/month, taka/kWh generated, editable fuel price & consumption curve, grid vs generator comparison & service log.',
    category: 'Power System',
    iconName: 'Fuel',
    keywords: [
      'generator fuel', 'generator fuel cost', 'diesel cost', 'fuel consumption', 'l/hour', 'l/kwh',
      'genset cost', 'taka per kwh', 'grid vs generator', 'diesel generator',
      'জেনারেটর তেল খরচ', 'জেনারেটর ডিজেল খরচ', 'ডিজেল খরচ', 'জেনারেটর খরচ',
    ],
    subTopics: ['Diesel L/Hour & L/Day', 'Cost per kWh Generated', 'Grid vs Generator Comparison', 'Maintenance Reminder'],
    featured: true,
  },
  {
    id: 'pfi',
    title: 'PFI / APFC Capacitor Bank',
    bnTitle: 'পাওয়ার ফ্যাক্টর ইমপ্রুভমেন্ট (PFI / APFC)',
    shortDesc: 'Required kVAr, automatic standard capacitor bank & APFC steps, before/after kVA, current reduction & cable/breaker.',
    category: 'Power System',
    iconName: 'Gauge',
    keywords: ['pfi', 'apfc', 'power factor', 'kvar', 'capacitor', 'bank', 'steps', '0.98', '0.95', 'detuned'],
    subTopics: ['PFI / APFC Calculation', 'Capacitor Bank Steps', 'kVA & Current Reduction'],
    featured: true,
  },
  {
    id: 'earthing',
    title: 'Earthing & Lightning Protection',
    bnTitle: 'আর্থিং ডিজাইন ও বজ্রপাত সুরক্ষা (LPS)',
    shortDesc: 'Soil resistivity pit & rod count (≤1Ω substation / <5Ω building / <10Ω LPS), field test verification & LPS class.',
    category: 'Power System',
    iconName: 'CloudLightning',
    keywords: ['earthing', 'grounding', 'lightning', 'lps', 'soil', 'ohm', 'rod', 'pit', 'earth tester'],
    subTopics: ['Earthing Design', 'Lightning Protection (LPS)', 'Field Earth Resistance Check'],
  },
  {
    id: 'solar',
    title: 'Solar PV & Net Metering',
    bnTitle: 'সোলার সিস্টেম ও নেট মিটারিং (BD)',
    shortDesc: 'PV array panels, inverter kVA, 12/24/48V battery Ah, MPPT sizing, roof area & Bangladesh net metering guide.',
    category: 'Power System',
    iconName: 'Sun',
    keywords: ['solar', 'pv', 'panel', '550w', 'inverter', 'battery', 'mppt', 'net metering'],
    subTopics: ['Solar PV Sizing', 'Battery & Inverter Sizing', 'Bangladesh Net Metering'],
  },
  {
    id: 'ips',
    title: 'IPS Backup & Battery Calculator',
    bnTitle: 'আইপিএস ব্যাকআপ ও ব্যাটারি ক্যালকুলেটর',
    shortDesc: 'IPS VA sizing (600–2000+ VA), 12V/24V/48V battery backup hours, desired-hours Ah, recharge time & fridge/AC surge guide.',
    category: 'Power System',
    iconName: 'BatteryCharging',
    keywords: [
      'ips', 'ips backup', 'inverter', 'battery', '200ah', '12v', '24v', 'va', 'pure sine wave',
      'backup hours', 'charging time', 'fridge surge', 'আইপিএস', 'আইপিএস ব্যাকআপ', 'ব্যাটারি ব্যাকআপ',
    ],
    subTopics: ['IPS VA Sizing', 'Battery Backup Hours', 'Battery Ah for Target Hours', 'Pure Sine Wave Surge Check'],
    featured: true,
  },
  {
    id: 'bill_check',
    title: 'Bill Check: Why Is My Bill High?',
    bnTitle: 'বিদ্যুৎ বিল বেশি কেন? (বিল চেক)',
    shortDesc: 'Appliance-wise taka bar chart, BERC LT-A June 2026 slabs, slab-jump savings & 6-point Bangla high-bill checklist.',
    category: 'Energy & Utility',
    iconName: 'FileSearch',
    keywords: [
      'bill check', 'why is my bill high', 'high electricity bill', 'slab jump', 'appliance bill',
      'ac bill', 'fridge units', 'berc june 2026', 'বিদ্যুৎ বিল', 'বিদ্যুৎ বিল বেশি কেন', 'বিল চেক',
      'desco', 'dpdc', 'bpdb', 'breb', 'nesco', 'wzpdcl',
    ],
    subTopics: ['Why Is My Bill High?', 'Appliance Taka Chart', 'Slab Jump Savings', 'Bangla Bill Checklist'],
    featured: true,
  },
  {
    id: 'prepaid',
    title: 'Prepaid Recharge Breakdown',
    bnTitle: 'প্রিপেইড মিটার রিচার্জ হিসাব',
    shortDesc: 'Exact 5% VAT, current & arrears demand charge, meter rent, remaining energy credit, units & Bangla explanation.',
    category: 'Energy & Utility',
    iconName: 'CreditCard',
    keywords: [
      'prepaid', 'prepaid meter', 'prepaid recharge', 'recharge deduction', 'demand arrears',
      'meter rent', 'friendly hour', 'emergency credit', 'প্রিপেইড মিটার', 'প্রিপেইড রিচার্জ',
      'বিদ্যুৎ বিল', 'desco', 'dpdc', 'bpdb', 'breb', 'nesco', 'wzpdcl',
    ],
    subTopics: ['Prepaid Deductions (VAT/Demand/Rent)', 'Arrears Breakdown', 'Minimum Recharge Suggestion'],
    featured: true,
  },
  {
    id: 'bill',
    title: 'Bangladesh Electricity Bill Calculator',
    bnTitle: 'বিদ্যুৎ বিল ক্যালকুলেটর (বাংলাদেশ)',
    shortDesc: 'Progressive slab billing, Prepaid/Postpaid & editable tariffs for DESCO, DPDC, NESCO, BREB, BPDB & WZPDCL.',
    category: 'Energy & Utility',
    iconName: 'Receipt',
    keywords: [
      'bill', 'electricity bill', 'desco', 'dpdc', 'nesco', 'breb', 'bpdb', 'wzpdcl',
      'palli bidyut', 'prepaid', 'postpaid', 'unit', 'kwh', 'tariff', 'taka', 'vat', 'demand charge',
      'বিদ্যুৎ বিল',
    ],
    subTopics: ['Electricity Bill Calculator (BD)', 'Slab-Wise Tariff Editor', 'Prepaid vs Postpaid Comparison'],
    featured: true,
  },
  {
    id: 'basic',
    title: 'Power, Energy & Electrical Conversions',
    bnTitle: 'পাওয়ার, এনার্জি ও ইলেকট্রিক্যাল কনভার্সন',
    shortDesc: '13 daily tools: kW/kVA/kVAr, Watt↔Amp, kW↔HP, Ohm’s Law, 1Φ/3Φ Power, Power Consumption (kWh) & V-Drop.',
    category: 'Energy & Utility',
    iconName: 'Zap',
    keywords: [
      'watt', 'amp', 'kw', 'hp', 'kva', 'kvar', 'ohm', 'single phase', 'three phase',
      'kwh', 'power consumption', 'unit converter', 'electrical conversions', 'resistance',
    ],
    subTopics: ['Power Consumption (kWh)', 'kW / kVA / kVAr Calculator', 'Watt ↔ Amp / kW ↔ HP', 'Unit Converter'],
    featured: true,
  },
  {
    id: 'automation',
    title: 'Industrial Automation (PLC, VFD, SCADA)',
    bnTitle: 'Industrial Automation (PLC, VFD, SCADA)',
    shortDesc: 'PLC I/O & ladder simulator, VFD quick start & sizing, SCADA 4–20 mA, live relay interlock & traffic light simulation, and PID/PT100.',
    category: 'Industrial Automation',
    iconName: 'Cpu',
    keywords: [
      'automation', 'industrial automation', 'plc', 'ladder', 'ladder logic', 'vfd', 'vfd quick start',
      'quick start', 'commissioning', 'accel', 'decel', 'ramp', 'load profile', 'pump', 'fan', 'conveyor', 'hoist',
      'drive', 'inverter', 'scada', '4-20ma', 'analog', 'modbus', 'rs485', 'relay', 'relay simulation', 'interlock',
      'traffic light', 'ats relay', 'sequential relay', 'logic gate', 'pid', 'pt100', 'rtd', 'smps', 'star delta',
    ],
    subTopics: ['PLC & Ladder Logic', 'VFD Quick Start', 'VFD Drive Sizing', 'SCADA & 4–20 mA', 'Relay Control Logic', 'PID & Sensors'],
    featured: true,
  },
];

// BNBC 2020 Category-Wise Demand Factors & Power Factors (User-Editable Defaults)
export const BNBC_CATEGORY_FACTORS: CategoryFactorConfig[] = [
  { category: 'Lighting', bnName: 'লাইটিং লোড', defaultDF: 0.95, dfRange: '0.90 – 1.00', defaultPF: 0.90, note: 'LED / electronic lighting load' },
  { category: 'Fans', bnName: 'ফ্যান লোড', defaultDF: 0.85, dfRange: '0.80 – 0.90', defaultPF: 0.80, note: 'Ceiling, table & exhaust fans' },
  { category: 'Sockets', bnName: 'সকেট / জেনারেল পাওয়ার', defaultDF: 0.60, dfRange: '0.50 – 0.70', defaultPF: 0.85, note: '13A general & 15/20A power sockets' },
  { category: 'HVAC', bnName: 'এসি / এইচভিএসি', defaultDF: 0.80, dfRange: '0.70 – 0.85', defaultPF: 0.85, note: 'Air conditioners & compressors' },
  { category: 'Kitchen / Heating', bnName: 'কিচেন / হিটিং (রেজিস্টিভ)', defaultDF: 0.80, dfRange: '0.70 – 0.90', defaultPF: 1.00, note: 'Heater, geyser, kettle, iron, rice cooker (PF 1.0)' },
  { category: 'Appliances', bnName: 'হোম অ্যাপ্লায়েন্স', defaultDF: 0.70, dfRange: '0.60 – 0.80', defaultPF: 0.80, note: 'Fridge, washing machine, TV, IT loads' },
  { category: 'Motor / Pump', bnName: 'মোটর / পানির পাম্প', defaultDF: 0.70, dfRange: '0.60 – 0.80', defaultPF: 0.80, note: 'Staggered start water pumps & motors' },
  { category: 'Lift', bnName: 'লিফট / এস্কেলেটর', defaultDF: 0.75, dfRange: '0.70 – 0.80', defaultPF: 0.85, note: 'Dedicated feeder from main board with own protection' },
  { category: 'Emergency / Fire', bnName: 'ইমার্জেন্সি / ফায়ার (লাইফ সেফটি)', defaultDF: 1.00, dfRange: '1.00 (Full Load)', defaultPF: 0.85, note: 'No demand reduction — 100% life safety load' },
];

export const APPLIANCE_PRESETS: AppliancePreset[] = [
  { id: 'led_9', name: 'LED Bulb (9W)', bnName: 'এলইডি বাল্ব ৯ ওয়াট', category: 'Lighting', defaultWatts: 9, defaultPF: 0.90 },
  { id: 'led_15', name: 'LED Bulb (15W)', bnName: 'এলইডি বাল্ব ১৫ ওয়াট', category: 'Lighting', defaultWatts: 15, defaultPF: 0.90 },
  { id: 'tube_18', name: 'LED Tube Light (18W)', bnName: 'টিউব লাইট ১৮ ওয়াট', category: 'Lighting', defaultWatts: 18, defaultPF: 0.90 },
  { id: 'tube_36', name: 'Tube Light (36W)', bnName: 'টিউব লাইট ৩৬ ওয়াট', category: 'Lighting', defaultWatts: 36, defaultPF: 0.90 },
  { id: 'panel_18', name: 'LED Panel Light (18W)', bnName: 'প্যানেল লাইট ১৮ ওয়াট', category: 'Lighting', defaultWatts: 18, defaultPF: 0.90 },
  { id: 'ceiling_fan', name: 'Ceiling Fan', bnName: 'সিলিং ফ্যান', category: 'Fans', defaultWatts: 80, defaultPF: 0.80 },
  { id: 'table_fan', name: 'Table / Stand Fan', bnName: 'টেবিল / স্ট্যান্ড ফ্যান', category: 'Fans', defaultWatts: 50, defaultPF: 0.80 },
  { id: 'exhaust_fan', name: 'Exhaust Fan', bnName: 'এক্সজস্ট ফ্যান', category: 'Fans', defaultWatts: 40, defaultPF: 0.80 },
  { id: 'gen_socket', name: 'General Socket (13A 3-Pin)', bnName: 'জেনারেল সকেট (১৩A)', category: 'Sockets', defaultWatts: 100, defaultPF: 0.85 },
  { id: 'pwr_socket', name: 'Power Socket (15/20A 3-Pin)', bnName: 'পাওয়ার সকেট (১৫/২০A)', category: 'Sockets', defaultWatts: 300, defaultPF: 0.85 },
  { id: 'ac_1t', name: 'AC 1.0 Ton', bnName: 'এসি ১ টন', category: 'HVAC', defaultWatts: 1200, defaultPF: 0.85 },
  { id: 'ac_1_5t', name: 'AC 1.5 Ton', bnName: 'এসি ১.৫ টন', category: 'HVAC', defaultWatts: 1800, defaultPF: 0.85 },
  { id: 'ac_2t', name: 'AC 2.0 Ton', bnName: 'এসি ২ টন', category: 'HVAC', defaultWatts: 2400, defaultPF: 0.85 },
  { id: 'ac_3t', name: 'AC 3.0 Ton', bnName: 'এসি ৩ টন', category: 'HVAC', defaultWatts: 3600, defaultPF: 0.85 },
  { id: 'fridge', name: 'Refrigerator', bnName: 'ফ্রিজ', category: 'Appliances', defaultWatts: 200, defaultPF: 0.80 },
  { id: 'deep_fridge', name: 'Deep Freezer', bnName: 'ডিপ ফ্রিজ', category: 'Appliances', defaultWatts: 300, defaultPF: 0.80 },
  { id: 'tv', name: 'LED / Smart TV', bnName: 'টিভি', category: 'Appliances', defaultWatts: 120, defaultPF: 0.90 },
  { id: 'desktop', name: 'Desktop Computer', bnName: 'কম্পিউটার', category: 'Appliances', defaultWatts: 250, defaultPF: 0.90 },
  { id: 'laptop', name: 'Laptop Charger', bnName: 'ল্যাপটপ', category: 'Appliances', defaultWatts: 65, defaultPF: 0.90 },
  { id: 'router', name: 'Wi-Fi Router', bnName: 'রাউটার', category: 'Appliances', defaultWatts: 10, defaultPF: 0.90 },
  { id: 'cctv', name: 'CCTV Camera', bnName: 'সিসিটিভি ক্যামেরা', category: 'Appliances', defaultWatts: 15, defaultPF: 0.90 },
  { id: 'washing', name: 'Washing Machine', bnName: 'ওয়াশিং মেশিন', category: 'Appliances', defaultWatts: 650, defaultPF: 0.80 },
  { id: 'ips', name: 'IPS / Inverter Charger', bnName: 'আইপিএস চার্জার', category: 'Appliances', defaultWatts: 600, defaultPF: 0.85 },
  { id: 'microwave', name: 'Microwave Oven', bnName: 'মাইক্রোওয়েভ ওভেন', category: 'Kitchen / Heating', defaultWatts: 1200, defaultPF: 0.95 },
  { id: 'kettle', name: 'Electric Kettle', bnName: 'ইলেকট্রিক কেটলি', category: 'Kitchen / Heating', defaultWatts: 1500, defaultPF: 1.00 },
  { id: 'iron', name: 'Electric Iron', bnName: 'ইস্ত্রি', category: 'Kitchen / Heating', defaultWatts: 1000, defaultPF: 1.00 },
  { id: 'rice_cooker', name: 'Rice Cooker', bnName: 'রাইস কুকার', category: 'Kitchen / Heating', defaultWatts: 1000, defaultPF: 1.00 },
  { id: 'geyser', name: 'Water Heater / Geyser', bnName: 'গিজার', category: 'Kitchen / Heating', defaultWatts: 2000, defaultPF: 1.00 },
  { id: 'pump_1hp', name: 'Water Pump (1 HP)', bnName: 'পানির পাম্প (১ এইচপি)', category: 'Motor / Pump', defaultWatts: 746, defaultPF: 0.80 },
  { id: 'lift_motor', name: 'Passenger Lift Motor', bnName: 'লিফট মোটর', category: 'Lift', defaultWatts: 7500, defaultPF: 0.85 },
  { id: 'fire_pump', name: 'Fire Fighting Pump / Alarm', bnName: 'ফায়ার পাম্প / অ্যালার্ম', category: 'Emergency / Fire', defaultWatts: 3730, defaultPF: 0.85 },
];

export interface BuildingDemandInfo {
  type: BuildingType;
  bnName: string;
  demandFactor: number;
  defaultLoadDensityWPerSqM: number; // Editable preliminary estimate; verify from BNBC Table 8.1.17
  diversityNote: string;
  typicalLoadDensityWPerSqM: string;
}

export const BNBC_BUILDING_DEMAND_FACTORS: BuildingDemandInfo[] = [
  { type: 'Residential', bnName: 'আবাসিক বাড়ি', demandFactor: 0.65, defaultLoadDensityWPerSqM: 35, diversityNote: 'Editable default — verify occupancy density from BNBC 2020 Table 8.1.17', typicalLoadDensityWPerSqM: '25 – 40 W/m² (Verify BNBC)' },
  { type: 'Apartment', bnName: 'বহুতল অ্যাপার্টমেন্ট', demandFactor: 0.60, defaultLoadDensityWPerSqM: 45, diversityNote: 'Multi-unit diversity across flats — verify from original BNBC 2020', typicalLoadDensityWPerSqM: '35 – 55 W/m² (Verify BNBC)' },
  { type: 'Commercial', bnName: 'বাণিজ্যিক ভবন', demandFactor: 0.80, defaultLoadDensityWPerSqM: 80, diversityNote: 'High simultaneous lighting & HVAC — verify from BNBC Table 8.1.17', typicalLoadDensityWPerSqM: '60 – 100 W/m² (Verify BNBC)' },
  { type: 'Office', bnName: 'অফিস বিল্ডিং', demandFactor: 0.75, defaultLoadDensityWPerSqM: 65, diversityNote: 'Concurrent office AC, lighting & IT — verify from BNBC Table 8.1.17', typicalLoadDensityWPerSqM: '50 – 80 W/m² (Verify BNBC)' },
  { type: 'Hospital', bnName: 'হাসপাতাল / ক্লিনিক', demandFactor: 0.85, defaultLoadDensityWPerSqM: 100, diversityNote: 'Continuous critical equipment & emergency life-safety (DF 1.0)', typicalLoadDensityWPerSqM: '80 – 120 W/m² (Verify BNBC)' },
  { type: 'Educational', bnName: 'শিক্ষা প্রতিষ্ঠান', demandFactor: 0.70, defaultLoadDensityWPerSqM: 45, diversityNote: 'Classrooms & labs operate in shifts — verify from BNBC Table 8.1.17', typicalLoadDensityWPerSqM: '35 – 55 W/m² (Verify BNBC)' },
  { type: 'Hotel', bnName: 'হোটেল / গেস্ট হাউস', demandFactor: 0.70, defaultLoadDensityWPerSqM: 70, diversityNote: 'Variable guest room occupancy & HVAC — verify from BNBC Table 8.1.17', typicalLoadDensityWPerSqM: '55 – 85 W/m² (Verify BNBC)' },
  { type: 'Mosque', bnName: 'মসজিদ / প্রার্থনা কক্ষ', demandFactor: 0.85, defaultLoadDensityWPerSqM: 55, diversityNote: 'Peak simultaneous lighting, fan & AC during prayers', typicalLoadDensityWPerSqM: '45 – 70 W/m² (Verify BNBC)' },
  { type: 'Industrial', bnName: 'শিল্প কারখানা', demandFactor: 0.85, defaultLoadDensityWPerSqM: 150, diversityNote: 'Process motors & machinery — verify project machine list', typicalLoadDensityWPerSqM: '100 – 250 W/m² (Verify BNBC)' },
  { type: 'Market', bnName: 'শপিং মল / মার্কেট', demandFactor: 0.80, defaultLoadDensityWPerSqM: 90, diversityNote: 'Evening display lighting & cooling peak — verify from BNBC Table 8.1.17', typicalLoadDensityWPerSqM: '70 – 110 W/m² (Verify BNBC)' },
];

// Preliminary Cable Ampacity Reference (Verify final design from BRB, BBS, Paradise datasheets & BNBC 2020)
export const BNBC_CABLE_TABLE: CableSpec[] = [
  { sizeMm2: 1.5, cuAmpacity: 15, alAmpacity: 11, cuResistanceOhmPerKm: 14.5, alResistanceOhmPerKm: 23.6, reactanceOhmPerKm: 0.115 },
  { sizeMm2: 2.5, cuAmpacity: 21, alAmpacity: 16, cuResistanceOhmPerKm: 8.87, alResistanceOhmPerKm: 14.4, reactanceOhmPerKm: 0.105 },
  { sizeMm2: 4, cuAmpacity: 28, alAmpacity: 22, cuResistanceOhmPerKm: 5.52, alResistanceOhmPerKm: 8.95, reactanceOhmPerKm: 0.100 },
  { sizeMm2: 6, cuAmpacity: 36, alAmpacity: 28, cuResistanceOhmPerKm: 3.69, alResistanceOhmPerKm: 5.98, reactanceOhmPerKm: 0.095 },
  { sizeMm2: 10, cuAmpacity: 50, alAmpacity: 39, cuResistanceOhmPerKm: 2.19, alResistanceOhmPerKm: 3.56, reactanceOhmPerKm: 0.090 },
  { sizeMm2: 16, cuAmpacity: 68, alAmpacity: 53, cuResistanceOhmPerKm: 1.38, alResistanceOhmPerKm: 2.24, reactanceOhmPerKm: 0.086 },
  { sizeMm2: 25, cuAmpacity: 89, alAmpacity: 70, cuResistanceOhmPerKm: 0.87, alResistanceOhmPerKm: 1.42, reactanceOhmPerKm: 0.082 },
  { sizeMm2: 35, cuAmpacity: 110, alAmpacity: 86, cuResistanceOhmPerKm: 0.627, alResistanceOhmPerKm: 1.02, reactanceOhmPerKm: 0.080 },
  { sizeMm2: 50, cuAmpacity: 134, alAmpacity: 104, cuResistanceOhmPerKm: 0.463, alResistanceOhmPerKm: 0.754, reactanceOhmPerKm: 0.078 },
  { sizeMm2: 70, cuAmpacity: 171, alAmpacity: 133, cuResistanceOhmPerKm: 0.321, alResistanceOhmPerKm: 0.522, reactanceOhmPerKm: 0.076 },
  { sizeMm2: 95, cuAmpacity: 207, alAmpacity: 161, cuResistanceOhmPerKm: 0.232, alResistanceOhmPerKm: 0.377, reactanceOhmPerKm: 0.075 },
  { sizeMm2: 120, cuAmpacity: 239, alAmpacity: 186, cuResistanceOhmPerKm: 0.184, alResistanceOhmPerKm: 0.299, reactanceOhmPerKm: 0.074 },
  { sizeMm2: 150, cuAmpacity: 272, alAmpacity: 212, cuResistanceOhmPerKm: 0.150, alResistanceOhmPerKm: 0.244, reactanceOhmPerKm: 0.073 },
  { sizeMm2: 185, cuAmpacity: 310, alAmpacity: 242, cuResistanceOhmPerKm: 0.121, alResistanceOhmPerKm: 0.197, reactanceOhmPerKm: 0.072 },
  { sizeMm2: 240, cuAmpacity: 364, alAmpacity: 284, cuResistanceOhmPerKm: 0.093, alResistanceOhmPerKm: 0.151, reactanceOhmPerKm: 0.071 },
  { sizeMm2: 300, cuAmpacity: 419, alAmpacity: 327, cuResistanceOhmPerKm: 0.075, alResistanceOhmPerKm: 0.122, reactanceOhmPerKm: 0.070 },
];

export const TEMP_DERATING_TABLE = [
  { tempC: 25, factor: 1.03 },
  { tempC: 30, factor: 1.00 },
  { tempC: 35, factor: 0.94 },
  { tempC: 40, factor: 0.87 },
  { tempC: 45, factor: 0.79 },
  { tempC: 50, factor: 0.71 },
];

export const GROUPING_DERATING_TABLE = [
  { circuits: 1, factor: 1.00 },
  { circuits: 2, factor: 0.80 },
  { circuits: 3, factor: 0.70 },
  { circuits: 4, factor: 0.65 },
  { circuits: 5, factor: 0.60 },
  { circuits: 6, factor: 0.57 },
];

export const STANDARD_BREAKER_RATINGS = [
  6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600,
];

export const STANDARD_TRANSFORMER_KVA = [
  100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500,
];

export const STANDARD_PFI_KVAR = [
  5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 750, 1000,
];

export const STANDARD_GENERATOR_KVA = [
  10, 15, 20, 25, 30, 40, 45, 50, 60, 63, 75, 80, 100, 125, 150, 160, 180, 200, 225, 250, 300, 315, 350, 400, 450, 500, 550, 625, 650, 750, 800, 1000, 1250, 1500, 2000,
];

export interface LuxRoomPreset {
  id: string;
  name: string;
  bnName: string;
  bnbcLux: number;
  range: string;
  defaultUF: number;
  defaultMF: number;
}

export const BNBC_LUX_TABLE: LuxRoomPreset[] = [
  { id: 'bedroom', name: 'Bedroom', bnName: 'শোবার ঘর', bnbcLux: 150, range: '100 – 150 Lux', defaultUF: 0.6, defaultMF: 0.8 },
  { id: 'living', name: 'Living Room', bnName: 'বসার ঘর', bnbcLux: 200, range: '150 – 200 Lux', defaultUF: 0.65, defaultMF: 0.8 },
  { id: 'kitchen', name: 'Kitchen', bnName: 'রান্নাঘর', bnbcLux: 300, range: '200 – 300 Lux', defaultUF: 0.6, defaultMF: 0.8 },
  { id: 'bathroom', name: 'Bathroom / Toilet', bnName: 'বাথরুম', bnbcLux: 150, range: '100 – 200 Lux', defaultUF: 0.55, defaultMF: 0.8 },
  { id: 'corridor', name: 'Corridor / Staircase', bnName: 'করিডোর / সিঁড়ি', bnbcLux: 100, range: '100 Lux', defaultUF: 0.5, defaultMF: 0.8 },
  { id: 'office', name: 'Study / Office', bnName: 'পড়ার ঘর / অফিস', bnbcLux: 400, range: '300 – 500 Lux', defaultUF: 0.65, defaultMF: 0.8 },
  { id: 'classroom', name: 'Classroom', bnName: 'শ্রেণিকক্ষ', bnbcLux: 300, range: '300 Lux', defaultUF: 0.65, defaultMF: 0.8 },
  { id: 'drawing_design', name: 'Drawing Room (Design Work)', bnName: 'ড্রয়িং / ডিজাইন রুম', bnbcLux: 500, range: '500 Lux', defaultUF: 0.65, defaultMF: 0.8 },
  { id: 'shop', name: 'Shop / Showroom', bnName: 'দোকান / শোরুম', bnbcLux: 400, range: '300 – 500 Lux', defaultUF: 0.65, defaultMF: 0.8 },
  { id: 'hospital_ward', name: 'Hospital Ward', bnName: 'হাসপাতাল ওয়ার্ড', bnbcLux: 200, range: '150 – 200 Lux', defaultUF: 0.65, defaultMF: 0.8 },
  { id: 'hospital_ot', name: 'Hospital OT / Exam (Specialist)', bnName: 'অপারেশন থিয়েটার / পরীক্ষা কক্ষ', bnbcLux: 500, range: '500+ Lux (Specialist Design)', defaultUF: 0.7, defaultMF: 0.8 },
  { id: 'factory_gen', name: 'Factory (General)', bnName: 'কারখানা (সাধারণ)', bnbcLux: 300, range: '200 – 300 Lux', defaultUF: 0.6, defaultMF: 0.8 },
  { id: 'warehouse', name: 'Warehouse / Store', bnName: 'গুদাম / স্টোর রুম', bnbcLux: 150, range: '100 – 150 Lux', defaultUF: 0.55, defaultMF: 0.8 },
  { id: 'mosque', name: 'Mosque Prayer Hall', bnName: 'মসজিদ', bnbcLux: 250, range: '200 – 300 Lux', defaultUF: 0.65, defaultMF: 0.8 },
];

export interface SoilTypePreset {
  id: string;
  name: string;
  bnName: string;
  resistivityOhmM: number;
  range: string;
}

export const SOIL_RESISTIVITY_TABLE: SoilTypePreset[] = [
  { id: 'wet_organic', name: 'Wet Organic / Marshy Soil', bnName: 'ভেজা জৈব / কাদামাটি', resistivityOhmM: 15, range: '10 – 25 Ω·m' },
  { id: 'alluvial_clay', name: 'Alluvial / Clay Soil (Common in BD)', bnName: 'পলি / এঁটেল মাটি (বাংলাদেশ)', resistivityOhmM: 35, range: '25 – 50 Ω·m' },
  { id: 'loam_garden', name: 'Loamy / Garden Soil', bnName: 'দোআঁশ মাটি', resistivityOhmM: 60, range: '40 – 80 Ω·m' },
  { id: 'sandy_clay', name: 'Sandy Clay Soil', bnName: 'বেলে-দোআঁশ মাটি', resistivityOhmM: 120, range: '80 – 150 Ω·m' },
  { id: 'dry_sand', name: 'Dry Sand / Gravel', bnName: 'শুকনো বালি / নুড়ি', resistivityOhmM: 300, range: '200 – 500 Ω·m' },
  { id: 'rocky', name: 'Rocky / Hilly Ground', bnName: 'পাথুরে / পাহাড়ি ভূমি', resistivityOhmM: 800, range: '500 – 1500 Ω·m' },
];

export const EARTHING_TARGETS = [
  { id: 'home', label: 'Building / Residential', bnLabel: 'আবাসিক / সাধারণ ভবন', targetOhm: 5.0, note: 'Typical practice: below 5 Ω for building installations (verify from BNBC 2020 Part 8 Ch. 1 / official source).' },
  { id: 'commercial', label: 'Commercial / High-Rise Panel', bnLabel: 'বাণিজ্যিক / বহুতল ভবন', targetOhm: 2.0, note: 'Typical practice: ≤ 2 Ω for main LT panels & lifts (verify project spec).' },
  { id: 'substation', label: '11/0.4 kV Substation', bnLabel: 'সাবস্টেশন আর্থিং', targetOhm: 1.0, note: 'Typical utility practice: ≤ 1 Ω for substation neutral & body earthing (verify DESCO/DPDC/BREB spec).' },
  { id: 'lps', label: 'Lightning Protection (LPS Pit)', bnLabel: 'বজ্রপাত সুরক্ষা আর্থিং', targetOhm: 10.0, note: 'Typical practice (IEC 62305-3): below 10 Ω for dedicated LPS earth pit.' },
];

// BERC Residential LT-A Tariff Slabs effective June 2026 billing month (All rates user-editable)
const DEFAULT_SLABS: TariffSlab[] = [
  { id: 's1', label: '0 – 75 Units', minUnit: 0, maxUnit: 75, rateBdt: 5.26 },
  { id: 's2', label: '76 – 200 Units', minUnit: 75, maxUnit: 200, rateBdt: 8.50 },
  { id: 's3', label: '201 – 300 Units', minUnit: 200, maxUnit: 300, rateBdt: 9.10 },
  { id: 's4', label: '301 – 400 Units', minUnit: 300, maxUnit: 400, rateBdt: 9.62 },
  { id: 's5', label: '401 – 600 Units', minUnit: 400, maxUnit: 600, rateBdt: 15.01 },
  { id: 's6', label: 'Above 600 Units', minUnit: 600, maxUnit: null, rateBdt: 17.35 },
];

export const BD_UTILITY_TARIFFS: Record<
  UtilityProvider,
  { name: string; demandChargePerKw: number; vatPercent: number; slabs: TariffSlab[] }
> = {
  DESCO: { name: 'DESCO (Dhaka Electric Supply Co.)', demandChargePerKw: 42, vatPercent: 5, slabs: DEFAULT_SLABS },
  DPDC: { name: 'DPDC (Dhaka Power Distribution Co.)', demandChargePerKw: 42, vatPercent: 5, slabs: DEFAULT_SLABS },
  NESCO: { name: 'NESCO (Northern Electricity Supply Co.)', demandChargePerKw: 42, vatPercent: 5, slabs: DEFAULT_SLABS },
  BREB: { name: 'BREB / Palli Bidyut (Rural Electrification)', demandChargePerKw: 42, vatPercent: 5, slabs: DEFAULT_SLABS },
  WZPDCL: { name: 'WZPDCL (West Zone Power Distribution)', demandChargePerKw: 42, vatPercent: 5, slabs: DEFAULT_SLABS },
};

export const BD_CABLE_COLOUR_CODES = [
  { role: 'Phase L1 (R)', bnRole: 'ফেজ ১ (R)', colour: 'Red (লাল)', hex: '#DC2626' },
  { role: 'Phase L2 (Y)', bnRole: 'ফেজ ২ (Y)', colour: 'Yellow (হলুদ)', hex: '#EAB308' },
  { role: 'Phase L3 (B)', bnRole: 'ফেজ ৩ (B)', colour: 'Blue (নীল)', hex: '#2563EB' },
  { role: 'Neutral (N)', bnRole: 'নিউট্রাল (N)', colour: 'Black (কালো)', hex: '#0F172A' },
  { role: 'Earth / ECC (E)', bnRole: 'আর্থিং (E)', colour: 'Green or Green-Yellow (সবুজ)', hex: '#16A34A' },
];

export const BNBC_WIRING_TESTING_RULES = [
  { topic: 'Socket Types & Height', rule: 'Switched, shuttered sockets: 13A 3-pin flat (general) & 15/20A 3-pin round (power). Typical mounting ~250mm above floor.' },
  { topic: 'Minimum Branch Cable (Cu)', rule: 'Lighting: min 1.5 sq.mm · General socket: min 2.5 sq.mm · 15A Power socket: min 4 sq.mm (6 sq.mm if length > 30m).' },
  { topic: 'Earth Continuity Conductor (ECC / PE)', rule: 'IEC 60364-5-54 Table 54.2: For phase S ≤ 16 mm² → PE = S; 16 < S ≤ 35 mm² → PE = 16 mm²; S > 35 mm² → PE ≥ S/2 (or adiabatic S_pe = I·√t / k when fault current & disconnection time are verified).' },
  { topic: 'Spare Capacity & Breaker Coordination', rule: 'IEC 60364-4-43 coordination: Ib ≤ In ≤ Iz (load current ≤ breaker rating ≤ derated cable capacity). Keep ≥20% DB spare ways (editable safety factor).' },
  { topic: 'Distribution Board (DB)', rule: 'Dry, ventilated, accessible location (never in bathroom/hazardous area). Label every circuit, keep spare ways, and balance R-Y-B phases.' },
  { topic: 'Lift / Escalator Feeder', rule: 'Dedicated separate feeder from main board with its own protection (PF 0.85, typical DF 0.70–0.80); standby power for at least one lift in high-rise.' },
  { topic: 'Insulation Resistance Test (Megger)', rule: 'Typical practice (IEC 60364-6 / verify BNBC 2020): Test LV circuits at 500V DC (≥ 1 MΩ min standard; ≥ 5 MΩ preferred for new installations).' },
  { topic: 'Commissioning & Approval', rule: 'Test Earth Continuity & Earth Resistance (typical targets: Substation ≤1Ω, Building <5Ω, LPS <10Ω). Issue completion certificate per local Licensing Board / BNBC 2020.' },
];

export interface FormulaReferenceItem {
  id: string;
  category: string;
  title: string;
  bnTitle: string;
  formula: string;
  variables: string;
  example: string;
}

export const FORMULA_LIBRARY: FormulaReferenceItem[] = [
  {
    id: 'f1',
    category: 'Power & Current',
    title: 'Single Phase Active Power & Current',
    bnTitle: 'সিঙ্গেল ফেজ পাওয়ার ও কারেন্ট',
    formula: 'P = V × I × PF   |   I = P / (V × PF)',
    variables: 'V = 230V (BD), PF = 0.85, P in Watts, I in Amps',
    example: '1800W AC at 230V, PF 0.85 → I = 1800 / (230 × 0.85) = 9.21 A',
  },
  {
    id: 'f2',
    category: 'Power & Current',
    title: 'Three Phase Active Power & Current',
    bnTitle: 'থ্রি ফেজ পাওয়ার ও কারেন্ট',
    formula: 'P = √3 × VL × IL × PF   |   IL = P / (√3 × VL × PF)',
    variables: '√3 ≈ 1.732, VL = 415V (BD), PF = 0.85',
    example: '20 kW at 415V, PF 0.85 → IL = 20000 / (1.732 × 415 × 0.85) = 32.73 A',
  },
  {
    id: 'f3',
    category: 'Power & Current',
    title: 'Vector Overall Power Factor of Mixed Loads',
    bnTitle: 'মিশ্র লোডের সঠিক পাওয়ার ফ্যাক্টর (ভেক্টর যোগ)',
    formula: 'kVAR_i = kW_i × tan(cos⁻¹ PF_i)\nOverall PF = Total kW / √(Total kW² + Total kVAR²)',
    variables: 'Never take a simple average of PFs! Always sum Total kW and Total kVAR.',
    example: '10 kW @ 0.8 PF (7.5 kVAR) + 10 kW @ 1.0 PF (0 kVAR) → PF = 20 / √(400+56.25) = 0.936',
  },
  {
    id: 'f4',
    category: 'Load & Safety Order',
    title: 'Load Sizing Sequence (DF First, Coordination Ib ≤ In ≤ Iz)',
    bnTitle: 'লোড সাইজিংয়ের সঠিক ক্রম (DF আগে, সেফটি পরে)',
    formula: '1) MD (kW) = Σ(Category CL × Category DF)\n2) Design Load = MD × Safety Factor (editable)\n3) IEC 60364-4-43: Ib ≤ In ≤ Iz (Iz = It × Kt × Kg × Ki)',
    variables: 'Apply Demand Factor per category first, then editable Safety/Spare Factor. All derating factors reduce cable ampacity (≤ 1.0).',
    example: 'It = 54A, Kt = 0.957 → Iz = 54 × 0.957 = 51.68 A (must be < 54A)',
  },
  {
    id: 'f5',
    category: 'Cable & Voltage Drop',
    title: 'Voltage Drop (Single & Three Phase)',
    bnTitle: 'ভোল্টেজ ড্রপ সূত্র',
    formula: '1Φ: ΔV = 2 × I × L × (R·cosφ + X·sinφ) / 1000\n3Φ: ΔV = √3 × I × L × (R·cosφ + X·sinφ) / 1000',
    variables: 'L in meters, R & X in Ω/km. Keep total voltage drop ≤ 5% (verify BRB/BBS/Paradise datasheet).',
    example: '20A, 30m, 4 sq.mm Cu (R=5.52 Ω/km), 1Φ → ΔV ≈ 5.6V (2.43% Pass)',
  },
  {
    id: 'f6',
    category: 'PFI Capacitor Bank',
    title: 'Required Reactive Power (kVAR)',
    bnTitle: 'প্রয়োজনীয় পিএফআই ক্যাপাসিটর (kVAR)',
    formula: 'kVAR = kW × [tan(cos⁻¹ PF₁) − tan(cos⁻¹ PF₂)]',
    variables: 'PF₁ = Existing PF, PF₂ = Target PF 0.98 (min 0.95 to avoid DESCO/DPDC penalty)',
    example: '100 kW, PF 0.80 → 0.98: 100 × (0.75 − 0.203) = 54.7 kVAR (60 kVAR bank)',
  },
  {
    id: 'f7',
    category: 'Substation & Transformer',
    title: 'Transformer Sizing (80% Max Rule) & HT/LT Currents',
    bnTitle: 'ট্রান্সফরমার সাইজিং (৮০% নিয়ম) ও কারেন্ট',
    formula: 'kVA_req = Design kVA / 0.80  (≤ 80% continuous load)\nI_HT = (kVA × 1000) / (√3 × 11000)   |   I_LT = (kVA × 1000) / (√3 × 400)',
    variables: 'Shortcut in BD: I_HT ≈ kVA × 0.0525 A,  I_LT ≈ kVA × 1.443 A',
    example: '500 kVA Transformer → Max continuous 400 kVA; I_HT = 26.24 A, I_LT = 721.7 A',
  },
  {
    id: 'f8',
    category: 'Illumination (CIE / EN 12464-1)',
    title: 'Lumen Method for Room Lighting',
    bnTitle: 'রুমের লাইট সংখ্যা নির্ণয় (লুমেন পদ্ধতি)',
    formula: 'N = (Required Lux × Room Area in m²) / (Lumen per Light × UF × MF)',
    variables: 'Default UF = 0.5–0.7, MF = 0.8 (editable). Verify Lux target from BNBC 2020 / CIE.',
    example: '4×3m (12 m²), 300 Lux, 3600 lm, UF=0.6, MF=0.8 → 7500 lm → N = 2.08 → 3 fixtures (432 lx)',
  },
  {
    id: 'f9',
    category: 'Earthing & Protective Conductor',
    title: 'Single Driven Rod Resistance & IEC 60364-5-54 ECC Rule',
    bnTitle: 'আর্থিং রড রেজিস্ট্যান্স ও ECC সূত্র',
    formula: 'R = (ρ / (2πL)) × [ln(4L / d) − 1]   |   Table 54.2: S≤16→S, 16<S≤35→16, S>35→S/2',
    variables: 'Typical targets: Substation ≤ 1Ω, Building < 5Ω, LPS < 10Ω. Adiabatic check: S_pe = I·√t / k.',
    example: '4 mm² phase → 4 mm² PE; 25 mm² phase → 16 mm² PE; 70 mm² phase → 35 mm² PE.',
  },
  {
    id: 'f10',
    category: 'Energy & Billing',
    title: 'Electrical Energy Consumption (Units / kWh)',
    bnTitle: 'বিদ্যুৎ ইউনিট (kWh) হিসাব',
    formula: 'Units (kWh) = (Watt × Hours/Day × Days) / 1000',
    variables: '1 Unit = 1 kWh. Always verify latest BERC/DESCO/DPDC slab tariff.',
    example: '1800W AC × 6 hrs × 30 days / 1000 = 324 Units/month',
  },
];
