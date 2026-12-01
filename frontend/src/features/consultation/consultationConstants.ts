import type { PrescriptionItem, ProcedurePrescriptionItem, ProcedureExecutionItem } from '@/store';

export const DEFAULT_DEMO_PRESCRIPTIONS: PrescriptionItem[] = [
  {
    id: 'rx-demo-1',
    drugId: 'd-101',
    drugName: 'TAB Flucocip 400mg',
    brandName: 'TAB Flucocip 400mg',
    genericName: 'Tab fluconazone 400 mg',
    manufacturer: 'Cipla pvt',
    dosage: '1 tab',
    frequency: 'Od after mill',
    durationDays: '5 day',
    totalQty: '5',
    instructions: 'Not teken with milk',
    slotNo: 'BZX 120',
    price: '120',
    timing: 'AFTER_MEAL',
    startDate: '2026-09-23',
    visibility: {
      generic: true,
      brandName: true,
      manufacturer: true,
      dosage: true,
      frequency: true,
      durationDays: true,
      totalQty: true,
      instructions: true,
      slotNo: true,
      price: true
    }
  }
];

export const DEFAULT_DEMO_PROCEDURE_PRESCRIPTIONS: ProcedurePrescriptionItem[] = [
  {
    id: 'proc-rx-demo-1',
    procedureId: 'proc-1',
    source: 'PROCEDURE_MASTER',
    itemName: 'Chemical Peel (Glycolic 35%)',
    quantity: 1,
    idCode: 'PROC-DERM-01',
    category: 'Dermatology',
    unit: 'Nos',
    instructions: 'Apply broad-spectrum SPF 50 sunscreen twice daily.',
    printOnRx: true
  },
  {
    id: 'proc-rx-demo-2',
    procedureId: 'proc-2',
    source: 'PROCEDURE_MASTER',
    itemName: 'Skin Lesion Excision & Biopsy',
    quantity: 1,
    idCode: 'PROC-SURG-02',
    category: 'General Surgery',
    unit: 'Nos',
    instructions: 'Keep incision dry for 48 hours.',
    printOnRx: true
  },
  {
    id: 'proc-rx-demo-3',
    procedureId: 'proc-3',
    source: 'PROCEDURE_MASTER',
    itemName: 'Intra-Articular Knee Injection',
    quantity: 1,
    idCode: 'PROC-ORTHO-03',
    category: 'Orthopedics',
    unit: 'Nos',
    instructions: 'Limit weight-bearing for 24 hours. Ice application 15 mins every 3 hours.',
    printOnRx: true
  }
];

export const DEFAULT_DEMO_TREATMENT_SESSIONS: ProcedureExecutionItem[] = [
  {
    id: 'proc-demo-1',
    procedureName: 'HAIR REMOVAL - DIODE',
    scheduledDate: '10/04/2026',
    performanceDate: '25/03/2026',
    sessionsCount: '1/3',
    sessionNumber: 1,
    totalSessions: 3,
    therapist: 'Dr Valaki',
    bodyPart: 'FACE',
    intervalDays: 20,
    skinType: '2',
    unit: '0',
    power: '10',
    waveLength: '100 hz',
    pulseDuration: '10',
    spotSize: '2.2',
    pulseImpulse: '25',
    thickness: '10',
    density: '.5',
    dotDensity: '10',
    shotsFired: '—',
    status: 'Pending',
    remark: 'Session 1 executed with good clinical response.',
    rate: 3000,
    price: 3000,
    paymentStatus: 'Done',
    completedInClinic: true
  },
  {
    id: 'proc-demo-2',
    procedureName: 'HAIR REMOVAL - DIODE',
    scheduledDate: '25/04/2026',
    performanceDate: '24/09/2026',
    sessionsCount: '2/3',
    sessionNumber: 2,
    totalSessions: 3,
    therapist: 'Dr Valaki',
    bodyPart: 'FACE',
    intervalDays: 20,
    skinType: '2',
    unit: '0',
    power: '10',
    waveLength: '100 hz',
    pulseDuration: '10',
    spotSize: '2.2',
    pulseImpulse: '25',
    thickness: '10',
    density: '.5',
    dotDensity: '10',
    shotsFired: '—',
    status: 'Pending',
    remark: 'Session executed with recorded clinical settings.',
    rate: 3000,
    price: 3000,
    paymentStatus: 'Done',
    completedInClinic: true
  },
  {
    id: 'proc-demo-3',
    procedureName: 'HAIR REMOVAL - DIODE',
    scheduledDate: '10/05/2026',
    performanceDate: '',
    sessionsCount: '3/3',
    sessionNumber: 3,
    totalSessions: 3,
    therapist: 'Dr Valaki',
    bodyPart: 'FACE',
    intervalDays: 20,
    skinType: '2',
    unit: '0',
    power: '10',
    waveLength: '100 hz',
    pulseDuration: '10',
    spotSize: '2.2',
    pulseImpulse: '25',
    thickness: '10',
    density: '.5',
    dotDensity: '10',
    shotsFired: '—',
    status: 'Pending',
    remark: 'Session 3 scheduled at 20d interval.',
    rate: 3000,
    price: 3000,
    paymentStatus: 'Pending',
    completedInClinic: false
  }
];

export const parseAnyDate = (dateStr: string): Date => {
  if (!dateStr) return new Date();
  if (dateStr.includes('/')) {
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const y = parseInt(parts[2], 10);
      const parsed = new Date(y, m, d);
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }
  if (dateStr.includes('-')) {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      const parsed = new Date(y, m, d);
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? new Date() : d;
};

export const formatToDDMMYYYY = (date: Date): string => {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
};

export const addDaysToFormattedDate = (dateStr: string, days: number): string => {
  const d = parseAnyDate(dateStr);
  d.setDate(d.getDate() + days);
  return formatToDDMMYYYY(d);
};

export interface MasterDiagnosisItem {
  id: string;
  primaryDiagnosis: string;
  diagnosisName: string;
  icd10Code: string;
  defaultStatus: 'Provisional' | 'Confirmed';
  diagnosisNote: string;
  patientAdvice: string;
  dietAdvice: string;
  recommendedInvestigations: string[];
  recommendedProcedure: string;
  defaultFollowUpDays: number;
  followUpPurpose: string;
  differentials: string[];
}

export const MASTER_DIAGNOSIS_CATALOG: MasterDiagnosisItem[] = [
  {
    id: 'diag-tinea',
    primaryDiagnosis: 'Tinea',
    diagnosisName: 'Tinea corporis',
    icd10Code: 'B35.4',
    defaultStatus: 'Confirmed',
    diagnosisNote: 'Advise patient regarding hygiene and keeping affected area dry.',
    patientAdvice: 'Keep skin dry, wear loose cotton clothes. Do not share towels or soaps. Complete antifungal course even after resolution.',
    dietAdvice: 'Maintain a balanced diet and adequate hydration.',
    recommendedInvestigations: ['CBC', 'Skin Scraping for KOH Fungus Test'],
    recommendedProcedure: 'Wood\'s Lamp Examination',
    defaultFollowUpDays: 7,
    followUpPurpose: 'Assess clinical clearance of fungal lesions & mycological cure',
    differentials: ['Nummular Eczema', 'Pityriasis Rosea', 'Annular Erythema', 'Granuloma Annulare']
  },
  {
    id: 'diag-acne',
    primaryDiagnosis: 'Acne',
    diagnosisName: 'Acne vulgaris (Grade II Papulopustular)',
    icd10Code: 'L70.0',
    defaultStatus: 'Confirmed',
    diagnosisNote: 'Avoid comedogenic cosmetics, avoid squeezing or picking at active lesions.',
    patientAdvice: 'Wash face twice daily with mild salicylic cleanser. Apply broad-spectrum non-comedogenic sunscreen SPF 50+. Topical retinoid at bedtime only.',
    dietAdvice: 'Low glycemic load diet. Reduce excess dairy, whey protein supplements, and oily fast foods.',
    recommendedInvestigations: ['Serum Testosterone (Total & Free)', 'DHEAS', 'Pelvic USG (if PCOS suspected)'],
    recommendedProcedure: 'Comedone Extraction / Salicylic Peel 20%',
    defaultFollowUpDays: 14,
    followUpPurpose: 'Evaluate retinoid tolerance, inflammatory papule reduction, and barrier response',
    differentials: ['Rosacea', 'Folliculitis', 'Perioral Dermatitis', 'Steroid Acne']
  },
  {
    id: 'diag-dermatitis',
    primaryDiagnosis: 'Dermatitis',
    diagnosisName: 'Acute Allergic Contact Dermatitis',
    icd10Code: 'L23.9',
    defaultStatus: 'Provisional',
    diagnosisNote: 'Identify and discontinue suspected contact allergen (fragrance/nickel/cosmetic creams).',
    patientAdvice: 'Apply cold compresses to soothe burning sensation. Liberal fragrance-free emollient 3-4 times daily. Short course topical corticosteroid.',
    dietAdvice: 'Avoid hot, spicy foods, alcohol, and artificial food preservatives during acute flare.',
    recommendedInvestigations: ['Patch Test (Standard European Series)', 'Total Serum IgE', 'Complete Blood Count (CBC)'],
    recommendedProcedure: 'Barrier Repair Dressing / Cold Compression',
    defaultFollowUpDays: 7,
    followUpPurpose: 'Review erythema, edema and pruritus resolution',
    differentials: ['Irritant Contact Dermatitis', 'Tinea Incognito', 'Cutaneous Candidiasis']
  },
  {
    id: 'diag-alopecia',
    primaryDiagnosis: 'Alopecia',
    diagnosisName: 'Androgenetic Alopecia (Grade III)',
    icd10Code: 'L64.8',
    defaultStatus: 'Confirmed',
    diagnosisNote: 'Progressive follicular miniaturization noted in fronto-vertex distribution.',
    patientAdvice: 'Topical Minoxidil 5% solution 1ml twice daily on dry scalp. Peptide anti-hairfall serum. Avoid vigorous towel drying and heat styling.',
    dietAdvice: 'High protein intake (eggs, lentils, fish, seeds). Iron and zinc rich diet. Biotin and amino acid supplementation.',
    recommendedInvestigations: ['Serum Ferritin', 'Vitamin D3', 'Vitamin B12', 'Thyroid Profile (TSH)'],
    recommendedProcedure: 'PRP SCALP REJUVENATION (Platelet-Rich Plasma)',
    defaultFollowUpDays: 30,
    followUpPurpose: 'Evaluate shedding cessation, baseline photographic review, and hair shaft caliber',
    differentials: ['Telogen Effluvium', 'Alopecia Areata', 'Trichotillomania']
  },
  {
    id: 'diag-pigmentation',
    primaryDiagnosis: 'Pigmentation',
    diagnosisName: 'Melasma (Centrofacial / Malar)',
    icd10Code: 'L81.1',
    defaultStatus: 'Confirmed',
    diagnosisNote: 'Strict broad-spectrum physical photoprotection mandatory. Avoid heat exposure near stoves/ovens.',
    patientAdvice: 'Apply broad-spectrum mineral sunscreen every 3 hours indoors and outdoors. Gentle depigmenting cream at bedtime under clinical supervision.',
    dietAdvice: 'Antioxidant-rich berries, citrus fruits (Vitamin C), green tea, and omega-3 rich walnuts and chia seeds.',
    recommendedInvestigations: ['Wood\'s Lamp Examination', 'Serum Ferritin', 'Thyroid Stimulating Hormone (TSH)'],
    recommendedProcedure: 'Q-SWITCH Nd:YAG LASER / Chemical Peel (Glycolic 35%)',
    defaultFollowUpDays: 21,
    followUpPurpose: 'Monitor pigment reduction, assess skin brightening, and check peel safety',
    differentials: ['Post-Inflammatory Hyperpigmentation', 'Riehl Melanosis', 'Ochronosis']
  },
  {
    id: 'diag-psoriasis',
    primaryDiagnosis: 'Psoriasis',
    diagnosisName: 'Plaque Psoriasis (Vulgaris)',
    icd10Code: 'L40.0',
    defaultStatus: 'Confirmed',
    diagnosisNote: 'Chronic inflammatory plaques with silvery scales. Koebner phenomenon cautioned.',
    patientAdvice: 'Liberal moisturization. Keratolytic salicylic ointment + topical calcipotriol/steroid ointment.',
    dietAdvice: 'Anti-inflammatory Mediterranean diet. Moderate alcohol reduction and smoking cessation.',
    recommendedInvestigations: ['CBC', 'ESR', 'CRP', 'Lipid Profile Complete', 'HbA1c & Fasting Blood Sugar'],
    recommendedProcedure: 'Narrowband UVB Phototherapy / Tar Bath',
    defaultFollowUpDays: 14,
    followUpPurpose: 'PASI score review, plaque thickness reduction, and scaling assessment',
    differentials: ['Seborrheic Dermatitis', 'Lichen Planus', 'Pityriasis Rosea']
  },
  {
    id: 'diag-urticaria',
    primaryDiagnosis: 'Urticaria',
    diagnosisName: 'Chronic Spontaneous Urticaria',
    icd10Code: 'L50.1',
    defaultStatus: 'Confirmed',
    diagnosisNote: 'Evanescent itchy wheals lasting < 24 hours. No angioedema or airway compromise currently.',
    patientAdvice: 'Non-sedating second-generation H1 antihistamines up to 4x daily if needed. Avoid tight clothing and friction.',
    dietAdvice: 'Low histamine diet. Avoid aged cheese, fermented foods, artificial food colorings, and shellfish.',
    recommendedInvestigations: ['Complete Blood Count (CBC)', 'Total Serum IgE', 'ESR', 'Urine Routine & Microscopic'],
    recommendedProcedure: 'Autologous Serum Skin Test (ASST)',
    defaultFollowUpDays: 7,
    followUpPurpose: 'UAS7 symptom score check and antihistamine titration',
    differentials: ['Urticarial Vasculitis', 'Mastocytosis', 'Erythema Multiforme']
  }
];
