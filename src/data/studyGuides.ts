import { PageId } from '../types/electrical';

export interface StudyGuideContent {
  titleEn: string;
  titleBn: string;
  formulaExpr: string;
  formulaExplainEn: string;
  formulaExplainBn: string;
  symbols: { symbol: string; meaningEn: string; meaningBn: string }[];
  workedSteps: string[];
  practicalExampleEn: string;
  practicalExampleBn: string;
  commonMistakes: string[];
  vivaQuestions: { q: string; a: string }[];
}

export const CALCULATOR_STUDY_GUIDES: Partial<Record<PageId, StudyGuideContent>> = {
  load: {
    titleEn: 'Building Electrical Load Calculation — Study & Viva Guide',
    titleBn: 'ভবনের লোড ক্যালকুলেশন — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'MD (kW) = Σ(Connected_i × DF_i)  |  Design Load = MD × SF  |  S = P / PF',
    formulaExplainEn:
      'Total Connected Load is the sum of all installed loads. Because all appliances rarely run simultaneously at 100%, category-wise Demand Factors (DF) produce Maximum Demand (MD). Optional Safety / Future Expansion Factor (SF) is applied separately to obtain Design Load.',
    formulaExplainBn:
      'সব লোডের যোগফল হলো Connected Load। সব যন্ত্র একসাথে চলে না বলে ক্যাটাগরি অনুযায়ী Demand Factor (DF) গুণ করে Maximum Demand (MD) বের করা হয়। এরপর ভবিষ্যৎ বৃদ্ধির জন্য আলাদা Safety Factor গুণ করে Design Load নির্ণয় করা হয়।',
    symbols: [
      { symbol: 'CL', meaningEn: 'Connected Load (kW)', meaningBn: 'মোট সংযুক্ত লোড (কিলোওয়াট)' },
      { symbol: 'DF', meaningEn: 'Demand Factor (0.50–1.00)', meaningBn: 'ডিমান্ড ফ্যাক্টর' },
      { symbol: 'MD', meaningEn: 'Maximum Demand (kW)', meaningBn: 'সর্বোচ্চ চাহিদা' },
      { symbol: 'PF', meaningEn: 'Vector Power Factor = ΣkW / √(ΣkW² + ΣkVAr²)', meaningBn: 'ভেক্টর পাওয়ার ফ্যাক্টর' },
    ],
    workedSteps: [
      '1. Group loads by category (Lighting, Fans, Sockets, HVAC, Kitchen, Motors, Emergency).',
      '2. Multiply each category connected kW by its Demand Factor (Emergency/Fire = 1.00).',
      '3. Compute vector reactive power ΣkVAr = Σ(kW_i × tan(cos⁻¹ PF_i)) to get true overall PF.',
      '4. Apply optional project expansion factor separately (do not confuse with mandatory code DF).',
    ],
    practicalExampleEn:
      'A 6-story Dhaka residential apartment has 85 kW connected load → with category DF, MD ≈ 58 kW at PF 0.86 → S = 67.4 kVA → 3-phase 400V design current ≈ 97.3 A (plus expansion margin).',
    practicalExampleBn:
      'ঢাকার ৬ তলা আবাসিক ভবনের Connected Load ৮৫ kW হলে ক্যাটাগরি DF শেষে MD ≈ ৫৮ kW (PF ০.৮৬) → S = ৬৭.৪ kVA → ৩-ফেজ ৪০০V কারেন্ট ≈ ৯৭.৩ A।',
    commonMistakes: [
      'Taking a simple arithmetic average of Power Factors instead of vector summation (kW + j kVAr).',
      'Applying Demand Factor < 1.0 to fire pumps or emergency life-safety loads.',
      'Mixing 400V and 415V line voltage inside the same load sheet.',
    ],
    vivaQuestions: [
      {
        q: 'What is the difference between Demand Factor and Diversity Factor?',
        a: 'Demand Factor = Maximum Demand / Total Connected Load (always ≤ 1). Diversity Factor = Sum of individual maximum demands / Simultaneous group maximum demand (always ≥ 1).',
      },
      {
        q: 'Why is vector Power Factor required for mixed loads?',
        a: 'Resistive loads (PF 1.0) have zero kVAr while inductive loads (AC, motors) have reactive kVAr; total apparent power is S = √(P² + Q²), not a simple average of PFs.',
      },
    ],
  },
  illumination: {
    titleEn: 'Lumen Method & Interior Lighting — Study & Viva Guide',
    titleBn: 'লুমেন পদ্ধতি ও রুম লাইটিং — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'N = (E × A) / (F × UF × MF)   |   K = (L × W) / (hm × (L + W))',
    formulaExplainEn:
      'The Lumen Method calculates the number of luminaires (N) needed to achieve a target average maintained illuminance (E) over room area (A), accounting for room geometry/reflectance via Utilization Factor (UF) and lamp aging/dirt via Maintenance Factor (MF).',
    formulaExplainBn:
      'লুমেন পদ্ধতিতে নির্দিষ্ট এলাকায় (A) কাঙ্ক্ষিত গড় আলো (E Lux) পেতে কতটি লাইট (N) লাগবে তা নির্ণয় করা হয়। এতে রুমের প্রতিফলন (UF) এবং ময়লা/বয়সজনিত আলো কমে যাওয়া (MF) হিসাব করা হয়।',
    symbols: [
      { symbol: 'E', meaningEn: 'Target Maintained Illuminance (Lux = lm/m²)', meaningBn: 'কাঙ্ক্ষিত আলোর মাত্রা (লাক্স)' },
      { symbol: 'A', meaningEn: 'Room Floor Area = L × W (m²)', meaningBn: 'রুমের ক্ষেত্রফল (বর্গমিটার)' },
      { symbol: 'F', meaningEn: 'Initial Luminous Flux per Fixture (Lumens)', meaningBn: 'প্রতিটি লাইটের লুমেন আউটপুট' },
      { symbol: 'UF / MF', meaningEn: 'Utilization Factor & Maintenance Factor', meaningBn: 'ইউটিলাইজেশন ও মেইনটেন্যান্স ফ্যাক্টর' },
      { symbol: 'hm', meaningEn: 'Mounting Height above Working Plane (H − h_wp)', meaningBn: 'ওয়ার্কিং প্লেন থেকে লাইটের উচ্চতা' },
    ],
    workedSteps: [
      '1. Calculate Area A = L × W and Mounting Height hm = H − Working Plane Height (typically 0.8 m).',
      '2. Calculate Room Index K = (L × W) / (hm × (L + W)) to look up UF from luminaire datasheet.',
      '3. Compute N = (E × A) / (F × UF × MF) and arrange into a symmetrical Rows × Cols grid.',
      '4. Check Spacing-to-Mounting-Height Ratio SHR = max(Sx, Sy) / hm against luminaire beam angle.',
    ],
    practicalExampleEn:
      'An 8m × 6m office (48 m², H = 3.2m, h_wp = 0.8m) targeting 400 Lux with 36W / 3600 lm LED panels (UF 0.65, MF 0.80): N = (400 × 48) / (3600 × 0.65 × 0.80) = 10.26 → 12 panels in a 3×4 grid.',
    practicalExampleBn:
      '৮m × ৬m অফিসের (৪৮ m²) জন্য ৪০০ লাক্স আলোতে ৩৬০০ লুমেন প্যানেল (UF ০.৬৫, MF ০.৮০) নিলে N = ১০.২৬ → ৩×৪ গ্রিডে ১২টি প্যানেল লাইট প্রয়োজন।',
    commonMistakes: [
      'Using total floor-to-ceiling height H instead of mounting height above working plane hm.',
      'Assuming Lumen Method guarantees uniform Lux or glare-free (UGR) compliance without IES simulation.',
      'Placing ceiling fans directly beneath downlights/panels causing stroboscopic flicker.',
    ],
    vivaQuestions: [
      {
        q: 'Why is Maintenance Factor (MF) always less than 1.0?',
        a: 'LED lumen output depreciates over operating hours (L70/L80) and dust accumulates on diffusers and room walls, reducing actual illuminance over time.',
      },
      {
        q: 'Can the Lumen Method alone verify lighting uniformity (Emin/Eavg)?',
        a: 'No. Lumen Method estimates average illuminance only; verifying uniformity and glare (UGR) requires point-by-point photometric software (e.g., DIALux) using manufacturer IES files.',
      },
    ],
  },
  cable: {
    titleEn: 'Cable Sizing, Ampacity & Voltage Drop — Study & Viva Guide',
    titleBn: 'ক্যাবল সাইজিং ও ভোল্টেজ ড্রপ — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'Iz = It × Ca × Cg × Ci  |  IB ≤ In ≤ Iz  |  ΔV% ≤ 3% (Lighting) / 5% (Power)',
    formulaExplainEn:
      'A cable must satisfy three independent criteria simultaneously: (1) thermal current rating after ambient/grouping derating (IB ≤ In ≤ Iz), (2) permissible voltage drop at load length, and (3) short-circuit adiabatic withstand (I²t ≤ k²S²).',
    formulaExplainBn:
      'ক্যাবল নির্বাচনের ৩টি শর্ত হলো: (১) ডিরেটিংসহ কারেন্ট বহন ক্ষমতা (IB ≤ In ≤ Iz), (২) অনুমোদিত ভোল্টেজ ড্রপ, এবং (৩) শর্ট-সার্কিট তাপ সহনশীলতা (k²S²)।',
    symbols: [
      { symbol: 'IB', meaningEn: 'Design Load Current (A)', meaningBn: 'ডিজাইন লোড কারেন্ট' },
      { symbol: 'In', meaningEn: 'Breaker Nominal / Trip Rating (A)', meaningBn: 'ব্রেকারের রেটেড কারেন্ট' },
      { symbol: 'Iz', meaningEn: 'Derated Cable Current Capacity (A)', meaningBn: 'ডিরেটেড ক্যাবল অ্যাম্পাসিটি' },
      { symbol: 'Ca / Cg', meaningEn: 'Ambient Temp & Grouping Correction Factors', meaningBn: 'তাপমাত্রা ও গ্রুপিং ফ্যাক্টর' },
    ],
    workedSteps: [
      '1. Compute load current IB using 230V (1Φ) or √3 × 400V/415V (3Φ).',
      '2. Select breaker rating In ≥ IB, then compute required tabulated ampacity It ≥ In / (Ca × Cg).',
      '3. Verify voltage drop ΔV% over actual run length L using R cosφ + X sinφ.',
      '4. Size ECC per IEC 60364-5-54 Table 54.2 or adiabatic equation S = (I√t)/k.',
    ],
    practicalExampleEn:
      'For a 32A 3-phase feeder running 45m in conduit at 40°C ambient in Dhaka, apply ambient derating (~0.87 PVC / 0.91 XLPE) and verify ΔV% before finalizing 6 mm² or 10 mm² Cu cable.',
    practicalExampleBn:
      'ঢাকায় ৪০°C তাপমাত্রায় ৪৫ মিটার ৩-ফেজ ৩২A ফিডারের জন্য অ্যাম্বিয়েন্ট ডিরেটিং ও ভোল্টেজ ড্রপ যাচাই করে ৬ বা ১০ sq.mm কপার ক্যাবল নির্বাচন করতে হবে।',
    commonMistakes: [
      'Selecting cable size from raw catalog ampacity without ambient temperature (40°C BD) and grouping derating.',
      'Choosing a breaker rating larger than the cable’s derated ampacity (violating In ≤ Iz).',
      'Using 1.5 mm² wire for socket circuits or neglecting voltage drop on long runs.',
    ],
    vivaQuestions: [
      {
        q: 'State the fundamental cable–breaker coordination inequality.',
        a: 'IB ≤ In ≤ Iz (Design load current ≤ Breaker rating ≤ Derated cable ampacity) and I2 ≤ 1.45 × Iz.',
      },
      {
        q: 'What does 2.5 rm vs 2.5 re mean on Bangladesh cables?',
        a: 're = round solid conductor (single wire); rm = round multi-stranded conductor (flexible/stranded, common in Bangladesh house wiring and feeders).',
      },
    ],
  },
  breaker: {
    titleEn: 'Circuit Breaker & Protection — Study & Viva Guide',
    titleBn: 'সার্কিট ব্রেকার ও প্রোটেকশন — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'IB ≤ In ≤ Iz  |  Icu ≥ Ik_max  |  Type B (3–5In), C (5–10In), D (10–20In)',
    formulaExplainEn:
      'Circuit breakers protect cables and equipment against overload (thermal trip) and short circuit (magnetic trip). Frame rating (AF) is the physical housing capacity, whereas Trip rating (AT / Ir) is the actual overload setting.',
    formulaExplainBn:
      'সার্কিট ব্রেকার ওভারলোড (থার্মাল) ও শর্ট-সার্কিট (ম্যাগনেটিক) থেকে ক্যাবল রক্ষা করে। Frame Rating (AF) হলো বডির সর্বোচ্চ ক্ষমতা এবং Trip Rating (AT) হলো প্রকৃত ট্রিপ সেটিং।',
    symbols: [
      { symbol: 'In / Ir', meaningEn: 'Nominal Rating / Adjustable Overload Trip Setting', meaningBn: 'নমিনাল / ট্রিপ কারেন্ট' },
      { symbol: 'Icu / Ics', meaningEn: 'Ultimate & Service Breaking Capacity (kA)', meaningBn: 'ব্রেকিং ক্যাপাসিটি (কিলো-অ্যাম্পিয়ার)' },
      { symbol: 'RCCB', meaningEn: 'Residual Current Circuit Breaker (30mA shock / 300mA fire)', meaningBn: 'লিকেজ কারেন্ট প্রোটেকশন' },
    ],
    workedSteps: [
      '1. Determine full load current IB and load type (resistive, inductive AC/DB, or motor inrush).',
      '2. Pick MCB curve (B/C/D) or MCCB frame + trip setting matching IB ≤ In ≤ Iz.',
      '3. Confirm breaking capacity Icu/Ics exceeds prospective short-circuit current at installation point.',
      '4. Pair with 30mA RCCB/RCBO for human shock protection on socket and wet-area circuits.',
    ],
    practicalExampleEn:
      'A 1.5 Ton AC drawing ~9.2A uses a 16A or 20A Type C MCB (2-pole or SP+N) to ride through compressor startup inrush while protecting a 2.5–4.0 mm² cable.',
    practicalExampleBn:
      '১.৫ টন এসির (~৯.২A) জন্য ১৬A বা ২০A টাইপ-C এমসিবি ব্যবহৃত হয়, যাতে কম্প্রেসর স্টার্টিংয়ে ট্রিপ না করে এবং ক্যাবল সুরক্ষিত থাকে।',
    commonMistakes: [
      'Confusing MCCB Frame Rating (e.g. 250AF) with Trip Rating (e.g. 160AT).',
      'Using an RCCB alone without an MCB/MCCB for overload and short-circuit protection.',
      'Ignoring breaking capacity (kA) near a substation transformer where fault current is high.',
    ],
    vivaQuestions: [
      {
        q: 'Difference between MCB, MCCB, and RCCB?',
        a: 'MCB (up to ~125A) and MCCB (up to 1600A, adjustable trip, higher kA) protect against overload & short circuit. RCCB detects earth leakage (e.g., 30mA) only and requires an MCB/MCCB for overcurrent protection (or use an RCBO which combines both).',
      },
    ],
  },
  substation: {
    titleEn: '11/0.4 kV Substation Design — Study & Viva Guide',
    titleBn: '১১/০.৪ কেভি সাবস্টেশন ডিজাইন — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'S_tx ≥ MD_kVA / 0.80  |  I_HT = S / (√3 × 11kV)  |  I_LT = S / (√3 × 0.400kV)',
    formulaExplainEn:
      'Distribution transformers are typically sized for ≤80% continuous maximum demand loading for thermal longevity and reserve capacity. Separate HT (11kV VCB/LBS, CT, PT, LA) and LT (ACB, busbar, PFI) protection must withstand prospective short-circuit current Ik = I_rated / (Z%/100).',
    formulaExplainBn:
      'ডিস্ট্রিবিউশন ট্রান্সফরমার সাধারণত ৮০% এর নিচে কন্টিনিউয়াস লোডিংয়ে ডিজাইন করা হয়। ১১ কেভি এইচটি ও ৪০০/৪১৫ ভোল্ট এলটি সাইডের সুইচগিয়ার শর্ট-সার্কিট কারেন্ট সহ্য করার উপযোগী হতে হবে।',
    symbols: [
      { symbol: 'S_tx', meaningEn: 'Transformer Rating (kVA)', meaningBn: 'ট্রান্সফরমার রেটিং' },
      { symbol: 'Z%', meaningEn: 'Transformer Percentage Impedance (4%–6%)', meaningBn: 'পার্সেন্টেজ ইম্পিডেন্স' },
      { symbol: 'I_sc', meaningEn: 'Symmetrical Fault Current ≈ I_FL / (Z%/100)', meaningBn: 'শর্ট-সার্কিট কারেন্ট' },
    ],
    workedSteps: [
      '1. Convert Maximum Demand kW to kVA via S = kW / PF.',
      '2. Apply 80% loading criterion (and separate optional project expansion margin) to select standard kVA.',
      '3. Compute HT & LT full load currents using consistent 11 kV and 400V (or 415V) line voltages.',
      '4. Size LT ACB, busbars, PFI bank, earthing pits (≤1 Ω verified by measurement), and HT VCB.',
    ],
    practicalExampleEn:
      'A 340 kW load at PF 0.85 equals 400 kVA; at 80% loading, required transformer = 400 / 0.80 = 500 kVA. LT FLC at 415V = 695.6 A → 800A ACB.',
    practicalExampleBn:
      '৩৪০ kW লোড (PF ০.৮৫) = ৪০০ kVA; ৮০% লোডিং অনুযায়ী ৫০০ kVA ট্রান্সফরমার এবং ৮০০A ACB নির্বাচন করা হয়।',
    commonMistakes: [
      'Mixing 400V and 415V across ACB, cable, and short-circuit calculations.',
      'Confusing Standby Generator kVA with Prime continuous kVA rating.',
      'Assuming theoretical soil resistivity guarantees ≤1 Ω without post-installation fall-of-potential test.',
    ],
    vivaQuestions: [
      {
        q: 'Why is a transformer rated in kVA instead of kW?',
        a: 'Copper losses depend on current (I²R) and iron/core losses depend on voltage (V); total heating depends on V × I (kVA) independent of load Power Factor.',
      },
    ],
  },
  pfi: {
    titleEn: 'PFI / APFC Capacitor Bank — Study & Viva Guide',
    titleBn: 'পিএফআই / ক্যাপাসিটর ব্যাংক — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'Qc = P × [tan(cos⁻¹ PF1) − tan(cos⁻¹ PF2)]',
    formulaExplainEn:
      'Inductive loads draw lagging reactive power (kVAr). Shunt capacitor banks supply leading reactive power locally, reducing apparent power (kVA) and line current without changing active power (kW).',
    formulaExplainBn:
      'ইন্ডাক্টিভ লোডের ল্যাগিং রিঅ্যাক্টিভ পাওয়ার (kVAr) কমাতে ক্যাপাসিটর ব্যাংক বসানো হয়। এতে প্রকৃত পাওয়ার (kW) ঠিক থেকে লাইন কারেন্ট ও kVA কমে যায়।',
    symbols: [
      { symbol: 'Qc', meaningEn: 'Required Capacitor Compensation (kVAr)', meaningBn: 'প্রয়োজনীয় ক্যাপাসিটর ব্যাংক (kVAr)' },
      { symbol: 'PF1 / PF2', meaningEn: 'Existing & Target Power Factor', meaningBn: 'বর্তমান ও কাঙ্ক্ষিত পাওয়ার ফ্যাক্টর' },
    ],
    workedSteps: [
      '1. Calculate angle φ1 = cos⁻¹(PF1) and φ2 = cos⁻¹(PF2).',
      '2. Compute Qc = P × (tan φ1 − tan φ2) at full precision.',
      '3. Select standard capacitor bank rating and APFC step sequence to avoid leading PF at light loads.',
      '4. If VFD/harmonic loads exist, specify detuned reactors (7% or 14%) and 440V/480V/525V rated capacitors.',
    ],
    practicalExampleEn:
      '150 kW load improving PF from 0.78 to 0.98 requires Qc = 150 × (0.8023 − 0.2031) = 89.88 kVAr → standard 100 kVAr APFC bank, reducing current by 20.41%.',
    practicalExampleBn:
      '১৫০ kW লোডের PF ০.৭৮ থেকে ০.৯৮ করতে ৮৯.৮৮ kVAr লাগে → ১০০ kVAr APFC ব্যাংক বসালে লাইন কারেন্ট ২০.৪১% কমে।',
    commonMistakes: [
      'Installing a fixed capacitor bank that causes Leading PF and overvoltage at low/night load.',
      'Using 400V capacitors with 7% detuned reactors instead of 440V–525V voltage-rated capacitors.',
    ],
    vivaQuestions: [
      {
        q: 'Why is a Leading Power Factor dangerous in a factory or substation?',
        a: 'Overcompensation causes voltage rise (Ferranti effect), utility penalties, harmonic resonance amplification, and generator AVR instability.',
      },
    ],
  },
  motor: {
    titleEn: 'Induction Motor Feeder & Starter — Study & Viva Guide',
    titleBn: 'ইন্ডাকশন মোটর ও স্টার্টার — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'I_FLC = (P_kW × 1000) / (√3 × V_L × PF × η)',
    formulaExplainEn:
      'Motor full-load current accounts for both Power Factor (PF) and mechanical-to-electrical efficiency (η). Starting current can reach 6–7× FLC for DOL, so Star-Delta, Soft Starter, or VFD is used for larger motors to limit voltage dip.',
    formulaExplainBn:
      'মোটরের কারেন্ট নির্ণয়ে PF এর পাশাপাশি Efficiency (η) ভাগ করতে হয়। DOL স্টার্টিং কারেন্ট ৬–৭ গুণ হতে পারে বলে বড় মোটরে Star-Delta, Soft Starter বা VFD ব্যবহৃত হয়।',
    symbols: [
      { symbol: 'P_kW', meaningEn: 'Shaft Output Power (1 HP = 0.746 kW)', meaningBn: 'মোটরের শ্যাফট পাওয়ার' },
      { symbol: 'η', meaningEn: 'Motor Efficiency (typically 0.80–0.94)', meaningBn: 'মোটর দক্ষতা (এফিসিয়েন্সি)' },
      { symbol: 'OLR', meaningEn: 'Thermal Overload Relay (set to ~1.0–1.05 × FLC)', meaningBn: 'ওভারলোড রিলে সেটিং' },
    ],
    workedSteps: [
      '1. Convert HP to kW (kW = HP × 0.746) if needed.',
      '2. Compute FLC including both PF and efficiency η.',
      '3. Select starting method (DOL ≤ 7.5 HP, Star-Delta 10–30 HP, Soft Starter / VFD above) per utility rules.',
      '4. Separate OLR thermal protection (~FLC) from MCCB magnetic/short-circuit protection.',
    ],
    practicalExampleEn:
      'A 15 HP (11.19 kW) 400V 3-phase motor at PF 0.85 and η 0.89 draws 21.35 A FLC; Star-Delta limits starting current to ~2–2.5× FLC (~45–53 A).',
    practicalExampleBn:
      '১৫ HP (১১.১৯ kW) ৪০০V মোটরের (PF ০.৮৫, η ০.৮৯) ফুল লোড কারেন্ট ২১.৩৫ A; স্টার-ডেল্টা স্টার্টার স্টার্টিং কারেন্ট প্রায় ১/৩ অংশে কমিয়ে আনে।',
    commonMistakes: [
      'Forgetting motor efficiency η in the denominator of the FLC formula.',
      'Using an ordinary Type B MCB for motor starting instead of motor-duty MCCB / MPCB + OLR.',
    ],
    vivaQuestions: [
      {
        q: 'By what factor does a Star-Delta starter reduce starting current and torque?',
        a: 'Both line starting current and starting torque are reduced to 1/3 (33.3%) of the Direct-On-Line (DOL) values.',
      },
    ],
  },
  generator: {
    titleEn: 'Diesel Generator Sizing — Study & Viva Guide',
    titleBn: 'ডিজেল জেনারেটর সাইজিং — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'S_gen ≥ P_run / (PF_gen × Loading%)  &  ΔV% ≈ (S_start × Xd″) / (S_gen + S_start × Xd″)',
    formulaExplainEn:
      'Generator sizing must satisfy BOTH steady-state kW/kVA continuous load AND transient motor starting voltage dip (typically ≤15–20%). Staggering heavy motor startup steps dramatically reduces required generator kVA.',
    formulaExplainBn:
      'জেনারেটর সাইজিংয়ে শুধু রানিং লোড নয়, বড় মোটর চালু হওয়ার মুহূর্তের ভোল্টেজ ডিপও (≤১৫–২০%) যাচাই করতে হয়। মোটরগুলো ধাপে ধাপে (Step) চালু করলে ছোট জেনারেটরেই কাজ চলে।',
    symbols: [
      { symbol: 'Xd″', meaningEn: 'Alternator Sub-transient Reactance (p.u.)', meaningBn: 'অল্টারনেটর রিঅ্যাক্ট্যান্স' },
      { symbol: 'LRC', meaningEn: 'Locked Rotor Current Multiplier', meaningBn: 'স্টার্টিং কারেন্ট গুণিতক' },
    ],
    workedSteps: [
      '1. Separate Essential loads (lifts, fire pump, lighting, IT) from Non-Essential loads.',
      '2. Compute running kW, kVA, and motor starting kVA per load step.',
      '3. Check governing kVA from continuous kW, continuous kVA, and transient voltage dip limit.',
      '4. Size 4-pole mechanically & electrically interlocked ATS above generator FLC.',
    ],
    practicalExampleEn:
      'Adding a 15 kW DOL fire pump on Step 1 creates ~90–110 kVA starting surge; switching it to Star-Delta cuts the required genset size significantly.',
    practicalExampleBn:
      '১৫ kW ফায়ার পাম্প DOL এ চালালে প্রচুর স্টার্টিং kVA লাগে; স্টার-ডেল্টা বা সফট স্টার্টার দিলে জেনারেটরের সাইজ অনেক কমে।',
    commonMistakes: [
      'Sizing a generator by multiplying running kW by 1.25 without checking motor starting voltage dip.',
      'Running a diesel generator lightly loaded (<30%) causing wet stacking.',
    ],
    vivaQuestions: [
      {
        q: 'Why is a 0.80 lagging Power Factor standard on diesel generator nameplates?',
        a: 'Standard 3-phase alternators are thermally and excitation-rated at 0.80 PF lagging, meaning a 100 kVA genset delivers 80 kW rated active power.',
      },
    ],
  },
  earthing: {
    titleEn: 'Earthing & Lightning Protection — Study & Viva Guide',
    titleBn: 'আর্থিং ও বজ্রপাত সুরক্ষা — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'R_rod = (ρ / 2πL) × [ln(4L / r) − 1]',
    formulaExplainEn:
      'Dwight’s equation estimates single vertical earth rod resistance from measured soil resistivity (ρ), rod length (L), and radius (r). Multiple parallel rods spaced ≥ 2×L apart reduce net earth resistance.',
    formulaExplainBn:
      'ডোয়াইটের সূত্রে মাটির রেজিস্টিভিটি (ρ), রডের দৈর্ঘ্য (L) ও ব্যাসার্ধ (r) দিয়ে আর্থ রেজিস্ট্যান্স হিসাব করা হয়। একাধিক প্যারালাল রড কমপক্ষে ২×L দূরত্বে বসালে রেজিস্ট্যান্স কমে।',
    symbols: [
      { symbol: 'ρ', meaningEn: 'Soil Resistivity (Ω·m, measured via Wenner 4-pin test)', meaningBn: 'মাটির রেজিস্টিভিটি' },
      { symbol: 'L / r', meaningEn: 'Buried Rod Length (m) & Radius (m)', meaningBn: 'রডের দৈর্ঘ্য ও ব্যাসার্ধ' },
    ],
    workedSteps: [
      '1. Measure site soil resistivity ρ (typical Dhaka alluvial clay ≈ 20–50 Ω·m).',
      '2. Compute single vertical electrode resistance R_rod using Dwight’s formula.',
      '3. Determine parallel rod count including mutual interference factor to meet target Ω.',
      '4. Verify actual installed earth resistance with a 3-pole earth tester after commissioning.',
    ],
    practicalExampleEn:
      'In 35 Ω·m clay soil using 3m × 16mm copper rods, 1 rod gives ~11.7 Ω; paralleling spaced rods achieves ≤1 Ω for substation neutral/body earthing.',
    practicalExampleBn:
      '৩৫ Ω·m এঁটেল মাটিতে ৩ মিটার কপার রডে একক রেজিস্ট্যান্স ~১১.৭ Ω; প্যারালাল পিট করে সাবস্টেশনের জন্য ≤১ Ω অর্জন করা হয়।',
    commonMistakes: [
      'Placing parallel earth pits too close (< 2× rod length), causing overlapping resistance spheres.',
      'Claiming earthing compliance from formula alone without field earth-tester measurement.',
    ],
    vivaQuestions: [
      {
        q: 'What are typical earth resistance targets in Bangladesh practice?',
        a: '11/0.4 kV Substation: ≤ 1 Ω; Main commercial panel: ≤ 2 Ω; General residential building: < 5 Ω; Dedicated LPS pit: < 10 Ω (verify applicable utility/project spec).',
      },
    ],
  },
  bill: {
    titleEn: 'Bangladesh Progressive Electricity Billing — Study & Viva Guide',
    titleBn: 'বাংলাদেশ বিদ্যুৎ বিল ও স্ল্যাব — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'Units = (W × Qty × Hrs × Days × Duty%) / 1000  |  Energy = Σ(Slab Units × Rate)',
    formulaExplainEn:
      'Bangladesh residential tariffs use progressive slabs: only the units falling inside each bracket are billed at that bracket’s rate, never applying the highest slab rate to total consumption.',
    formulaExplainBn:
      'বাংলাদেশের আবাসিক বিদ্যুৎ বিল ধাপে ধাপে (Progressive Slab) হিসাব হয়। প্রতিটি স্ল্যাবের ইউনিট সেই স্ল্যাবের রেটে গুণ করে যোগ করা হয়।',
    symbols: [
      { symbol: 'kWh', meaningEn: '1 Unit = 1,000 Watt-hours', meaningBn: '১ ইউনিট = ১ কিলোওয়াট-ঘণ্টা' },
      { symbol: 'Duty%', meaningEn: 'Compressor / Thermostat On-Time Ratio (%)', meaningBn: 'কম্প্রেসর/থার্মোস্ট্যাট চলার অনুপাত' },
    ],
    workedSteps: [
      '1. Compute each appliance monthly kWh including realistic duty cycle %.',
      '2. Split total kWh across progressive tariff slabs (0–75, 76–200, 201–300, etc.).',
      '3. Add Demand Charge (Sanctioned kW × Rate) and calculate VAT on the utility’s taxable base.',
      '4. Add Meter Rent, Fixed/Service Charge, or compute Prepaid Recharge deductions.',
    ],
    practicalExampleEn:
      '250 kWh (2 kW sanctioned, BERC June 2026 LT-A): 75@৳5.26 + 125@৳8.50 + 50@৳9.10 = ৳1,912.00 energy + ৳84.00 demand + ৳99.80 VAT (5%) = ৳2,095.80. If total monthly units ≤ 50, Lifeline applies to all units at ৳4.63/kWh.',
    practicalExampleBn:
      '২৫০ ইউনিট (২ kW অনুমোদিত লোড, BERC জুন ২০২৬ LT-A): ৭৫×৫.২৬ + ১২৫×৮.৫০ + ৫০×৯.১০ = ১,৯১২.০০ টাকা এনার্জি + ৮৪.০০ টাকা ডিমান্ড + ৯৯.৮০ টাকা ভ্যাট = মোট ২,০৯৫.৮০ টাকা। মাসিক ইউনিট ≤ ৫০ হলে সব ইউনিটে লাইফলাইন ৪.৬৩ টাকা/ইউনিট।',
    commonMistakes: [
      'Applying the highest slab rate (e.g., ৳15.01 or ৳17.35) to all units instead of progressive slab calculation.',
      'Forgetting that Lifeline (৳4.63/unit) applies ONLY when total monthly units ≤ 50 (at 51 units, Lifeline turns OFF and 0–75 bills at ৳5.26).',
      'Assuming refrigerators run at 100% nameplate power for 24 hours instead of cycling 40–55%.',
    ],
    vivaQuestions: [
      {
        q: 'Why does reducing 50 kWh from a 700 kWh home bill save much more than 10%?',
        a: 'Because those 50 kWh are removed from the top progressive slab (৳17.35/kWh + 5% VAT under BERC June 2026 LT-A) rather than the lower average unit rate.',
      },
    ],
  },
  basic: {
    titleEn: 'Core Electrical Formulas — Study & Viva Guide',
    titleBn: 'বেসিক ইলেকট্রিক্যাল সূত্র — স্টাডি ও ভাইভা গাইড',
    formulaExpr: '1Φ: P = V·I·PF   |   3Φ: P = √3·V_L·I_L·PF   |   S² = P² + Q²',
    formulaExplainEn:
      'Active Power (kW) performs real work, Reactive Power (kVAr) sustains magnetic fields, and Apparent Power (kVA) is their vector sum determining equipment current rating.',
    formulaExplainBn:
      'অ্যাক্টিভ পাওয়ার (kW) প্রকৃত কাজ করে, রিঅ্যাক্টিভ পাওয়ার (kVAr) ম্যাগনেটিক ফিল্ড তৈরি করে এবং উভয়ের ভেক্টর যোগফল হলো অ্যাপারেন্ট পাওয়ার (kVA)।',
    symbols: [
      { symbol: 'P / S / Q', meaningEn: 'Active (kW), Apparent (kVA), Reactive (kVAr)', meaningBn: 'অ্যাক্টিভ, অ্যাপারেন্ট ও রিঅ্যাক্টিভ পাওয়ার' },
      { symbol: '√3', meaningEn: '1.73205 (3-Phase Line-to-Line Factor)', meaningBn: '৩-ফেজ ফ্যাক্টর (১.৭৩২)' },
    ],
    workedSteps: [
      '1. Identify whether the circuit is 1-Phase (230V) or 3-Phase (400V / 415V).',
      '2. Convert HP to Watts (1 HP = 746 W) or kW to Watts (×1000) consistently.',
      '3. Apply PF = cosφ when converting between kW and kVA or solving AC current.',
    ],
    practicalExampleEn:
      '10 kW 3-phase load at 400V, PF 0.85: I = 10,000 / (1.732 × 400 × 0.85) = 16.98 A.',
    practicalExampleBn:
      '১০ kW ৩-ফেজ ৪০০V লোড (PF ০.৮৫): I = ১০,০০০ / (১.৭৩২ × ৪০০ × ০.৮৫) = ১৬.৯৮ A।',
    commonMistakes: [
      'Forgetting √3 in 3-phase current formulas or dividing by PF when calculating kVA from kW incorrectly.',
    ],
    vivaQuestions: [
      {
        q: 'Why does a 3-phase 400V line have 230V phase-to-neutral?',
        a: 'In a star-connected 3-phase system, V_phase = V_line / √3 = 400 / 1.732 ≈ 230.9 V.',
      },
    ],
  },
  solar: {
    titleEn: 'Solar PV & Net Metering (Bangladesh) — Study & Viva Guide',
    titleBn: 'সোলার পিভি ও নেট মিটারিং — স্টাডি ও ভাইভা গাইড',
    formulaExpr: 'kWp = Daily kWh / (PSH × PR)   |   Battery Ah = (Wh × Autonomy) / (V_sys × DoD × η)',
    formulaExplainEn:
      'Bangladesh receives ~4.5–5.0 Peak Sun Hours (PSH) daily. Performance Ratio (PR ≈ 0.75–0.80) accounts for temperature, inverter, wiring, and dust losses.',
    formulaExplainBn:
      'বাংলাদেশে গড়ে ৪.৫–৫.০ পিক সান আওয়ার (PSH) পাওয়া যায়। তাপমাত্রা, ইনভার্টার ও তারের লস ধরে Performance Ratio (০.৭৫–০.৮০) হিসাব করা হয়।',
    symbols: [
      { symbol: 'PSH', meaningEn: 'Peak Sun Hours / Day (BD ~4.5–4.8)', meaningBn: 'দৈনিক কার্যকর রোদের ঘণ্টা' },
      { symbol: 'PR', meaningEn: 'System Performance Ratio (~0.75–0.80)', meaningBn: 'সিস্টেম পারফরম্যান্স রেশিও' },
      { symbol: 'DoD', meaningEn: 'Battery Depth of Discharge (50% Lead-Acid / 80% LiFePO4)', meaningBn: 'ব্যাটারি ডিসচার্জ সীমা' },
    ],
    workedSteps: [
      '1. Estimate daily energy demand (kWh/day) and divide by PSH × PR to get required kWp.',
      '2. Divide total Wp by individual panel wattage (e.g., 550Wp) and check shade-free roof area.',
      '3. For hybrid/off-grid systems, size battery Ah using system DC voltage and allowable DoD.',
    ],
    practicalExampleEn:
      'A 20 kWh/day rooftop system in Dhaka (PSH 4.6, PR 0.78) needs 20 / (4.6 × 0.78) = 5.57 kWp → 11 × 550Wp panels (~6.05 kWp).',
    practicalExampleBn:
      'ঢাকায় দৈনিক ২০ ইউনিট উৎপাদনের জন্য প্রায় ৫.৬ kWp (১১টি ৫৫০ ওয়াট প্যানেল) সোলার সিস্টেম প্রয়োজন।',
    commonMistakes: [
      'Ignoring Performance Ratio (PR) and assuming a 5 kWp panel outputs 5 kW all day.',
      'Discharging tubular lead-acid batteries beyond 50% DoD, drastically shortening battery life.',
    ],
    vivaQuestions: [
      {
        q: 'What is Bangladesh Net Metering?',
        a: 'Under SREDA/utility Net Metering guidelines, grid-tied rooftop solar exports surplus kWh to the utility grid via a bi-directional meter and offsets the consumer’s monthly electricity bill.',
      },
    ],
  },
};
