import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeStorage, notifyTabSync } from './storage';
import type { Patient, Doctor, BillingStatus, PaymentMode } from './types';

// ============================================================
// Doctor Panel Data & Stores
// ============================================================

export interface DrugInventoryItem {
  id: string;
  name: string;
  genericName: string;
  brandName?: string;
  manufacturer?: string;
  formulation: string;
  stock: number;
  reorderLevel: number;
  unitPrice: number;
  slotNo?: string;
  defaultDose?: string;
  defaultFreq?: string;
  defaultDay?: string;
  defaultTotal?: string;
  defaultNote?: string;
  alternatives?: string[];
  isActive?: boolean;
}

export interface PrescriptionVisibility {
  generic?: boolean;
  brandName?: boolean;
  manufacturer?: boolean;
  dosage?: boolean;
  frequency?: boolean;
  durationDays?: boolean;
  totalQty?: boolean;
  instructions?: boolean;
  slotNo?: boolean;
  price?: boolean;
}

export interface PrescriptionItem {
  id: string;
  drugId?: string;
  drugName: string;
  genericName?: string;
  brandName?: string;
  manufacturer?: string;
  dosage: string;
  frequency: string;
  durationDays: string | number;
  totalQty: string | number;
  instructions: string;
  slotNo?: string;
  price?: string | number;
  timing?: string;
  startDate?: string;
  stockStatus?: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  visibility?: PrescriptionVisibility;
  dispensed?: boolean;
  topical?: boolean;
  strength?: string;
  route?: string;
}

export interface InvestigationCatalogItem {
  id: string;
  name: string;
  category: 'Hematology' | 'Biochemistry' | 'Pathology' | 'Radiology' | 'Microbiology';
  price: number;
  unit?: string;
  normalRange?: string;
  instructions?: string;
  specimenTube?: string;
}

export interface ProcedureCatalogItem {
  id: string;
  name: string;
  category: string;
  price: number;
  durationMins: number;
  requiresConsent: boolean;
}

export interface FollowUpTask {
  id: string;
  caseId?: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  mobile: string;
  doctorName: string;
  originalVisitDate: string;
  reason: string;
  dueDate: string;
  followUpDays?: number | string;
  nursingInstructions?: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'PENDING' | 'CALLED' | 'RESCHEDULED' | 'NO_SHOW' | 'COMPLETED';
  callLogs: { date: string; caller: string; outcome: string; notes: string }[];
}

export interface ProcedurePrescriptionItem {
  id: string;
  procedureId?: string;
  drugId?: string;
  source?: 'PROCEDURE_MASTER' | 'DRUG_FORMULARY' | 'CUSTOM' | string;
  itemName: string;
  category?: 'Syringe' | 'IV Bottle' | 'Roller Bandage' | 'Dressing / Gauze' | 'Cannula / Set' | 'Other Supply' | string;
  quantity: number;
  idCode?: string;
  unit?: string;
  instructions?: string;
  printOnRx?: boolean;
}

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

export interface ClinicalAnnotation {
  id: string;
  x: number;
  y: number;
  type: string;
  label: string;
  color: string;
}

export interface ClinicalImageEdits {
  zoom?: number;
  rotation?: number;
  crop?: { x: number; y: number; width: number; height: number };
  panX?: number;
  panY?: number;
  annotations?: ClinicalAnnotation[];
}

export interface ClinicalImage {
  id: string;
  patientId?: string;
  procedureId: string;
  sessionId: string;
  subSectionId?: string;
  url: string;
  originalUrl?: string;
  type: 'BEFORE' | 'AFTER' | 'OTHER';
  fileName: string;
  fileType: string;
  fileSize?: string;
  date: string; // DD/MM/YYYY
  time: string; // hh:mm A
  capturedAt?: string;
  uploadedAt?: string;
  source: 'UPLOAD' | 'CAMERA' | 'DERMASCOPE' | 'FACE_SCANNER' | 'PDF';
  doctorObservation?: string;
  edits?: ClinicalImageEdits;
}

export interface ClinicalSubSection {
  id: string;
  sessionId: string;
  name: string; // e.g., "Session 2 — Sub-section 1"
  procedureName?: string;
  date: string;
  createdAt: string;
  images: ClinicalImage[];
}

export interface ClinicalSession {
  id: string;
  procedureId: string;
  sessionNumber: number;
  date: string; // DD/MM/YYYY
  therapist?: string;
  bodyPart?: string;
  doctorObservation?: string;
  efficacy?: string;
  status?: string;
  beforeImages: ClinicalImage[];
  afterImages: ClinicalImage[];
  subSections: ClinicalSubSection[];
  sections?: any[];
}

export interface ClinicalProcedure {
  id: string;
  patientId: string;
  name: string;
  category: string;
  createdAt: string; // DD/MM/YYYY
  therapist?: string;
  bodyPart?: string;
  doctorObservation?: string;
  sessions: ClinicalSession[];
}

export function getSessionPhotos(session: ClinicalSession): ClinicalImage[] {
  const seen = new Set<string>();
  const list: ClinicalImage[] = [];
  const add = (img: ClinicalImage) => {
    if (img && img.id && !seen.has(img.id)) {
      seen.add(img.id);
      list.push(img);
    }
  };
  (session.beforeImages || []).forEach(add);
  (session.afterImages || []).forEach(add);
  (session.subSections || []).forEach(sub => {
    (sub.images || []).forEach(add);
  });
  return list;
}

export function getProcedurePhotos(proc: ClinicalProcedure): ClinicalImage[] {
  const seen = new Set<string>();
  const list: ClinicalImage[] = [];
  (proc.sessions || []).forEach(sess => {
    getSessionPhotos(sess).forEach(img => {
      if (!seen.has(img.id)) {
        seen.add(img.id);
        list.push(img);
      }
    });
  });
  return list;
}

export function getPatientPhotos(procedures: ClinicalProcedure[]): ClinicalImage[] {
  const seen = new Set<string>();
  const list: ClinicalImage[] = [];
  (procedures || []).forEach(proc => {
    getProcedurePhotos(proc).forEach(img => {
      if (!seen.has(img.id)) {
        seen.add(img.id);
        list.push(img);
      }
    });
  });
  return list;
}

export interface TreatmentProtocol {
  id?: string;
  procedureId?: string;
  caseId: string;
  patientId: string;
  procedureName: string;
  startDate: string;
  totalSessions: number;
  intervalDays: number;
  actualPrice: number;
  discountPercent: number;
  afterDiscountPrice: number;
  total: number;
  ratePerSession: number;
  therapist: string;
  bodyPart: string;
  note?: string;
  billingMode?: 'session_wise' | 'full_package';
  updatedAt?: string;
}

export const DEFAULT_TREATMENT_PROTOCOL: TreatmentProtocol = {
  id: 'proto-c005-001',
  procedureId: 'proc-demo-1',
  caseId: 'C005-001-23092026',
  patientId: 'pat-1789991704297',
  procedureName: 'HAIR REMOVAL - DIODE',
  startDate: '2026-03-25',
  totalSessions: 4,
  intervalDays: 20,
  actualPrice: 10000,
  discountPercent: 10,
  afterDiscountPrice: 9000,
  total: 9000,
  ratePerSession: 2250,
  therapist: 'Dr Valaki',
  bodyPart: 'FACE',
  note: 'Fitzpatrick Type II. Pre-cooling applied. Patient advised strict sun protection SPF 50+ & no waxing/threading.',
  billingMode: 'session_wise',
  updatedAt: '2026-09-24T10:00:00.000Z'
};

export interface ProcedureExecutionItem {
  id: string;
  procedureId?: string;
  caseId?: string;
  patientId?: string;
  procedureName: string;
  scheduledDate: string;
  scheduledTime?: string;
  sessionsCount?: string;
  completedInClinic?: boolean;
  notes?: string;
  consentGenerated?: boolean;
  price: number;
  consumables?: any[];
  consentRequired?: boolean;
  catalogId?: string;
  parameters?: any;
  machine?: string;
  // Clinical Machine Settings & Treatment Protocol
  therapist?: string;
  bodyPart?: string;
  sessionNumber?: number;
  totalSessions?: number;
  intervalDays?: number;
  performanceDate?: string;
  skinType?: string;
  unit?: string;
  power?: string;
  waveLength?: string;
  pulseDuration?: string;
  spotSize?: string;
  pulseImpulse?: string;
  thickness?: string;
  density?: string;
  dotDensity?: string;
  shotsFired?: string;
  status?: 'Done' | 'Confirmed' | 'Pending' | 'Delayed' | 'Cancelled';
  remark?: string;
  rate?: number;
  paymentStatus?: 'Done' | 'Pending' | 'Confirmed' | 'Partially Paid' | 'Paid' | 'Cancelled' | 'Done/pending';
  discountPercent?: number;
  actualPrice?: number;
  afterDiscountPrice?: number;
}

export const DEFAULT_TREATMENT_SESSIONS: ProcedureExecutionItem[] = [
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

export interface ConsultationSession {
  caseId: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  doctorId: string;
  doctorName: string;
  startTime: string;
  complaints: {
    presentComplaint: string;
    durationYears: number;
    durationMonths: number;
    durationDays: number;
    severity: 'MILD' | 'MODERATE' | 'SEVERE';
    onset: string;
    aggravatingFactors: string;
    relievingFactors: string;
  };
  vitals: {
    temperature: string;
    pulse: string;
    bpSystolic: string;
    bpDiastolic: string;
    spo2: string;
    weight: string;
    height: string;
  };
  history: {
    pastMedical: string;
    pastSurgical: string;
    allergies: string;
    currentMedications: string;
    personalHistory?: string;
    obstetricHistory?: string;
  };
  notes?: {
    nursingNotes?: string;
    patientFeedback?: string;
  };
  investigations: {
    testId: string;
    testName: string;
    category: string;
    price: number;
    status: 'ORDERED' | 'COMPLETED';
    resultValue?: string;
    normalRange?: string;
    notes?: string;
    instructions?: string;
    specimenTube?: string;
    location?: string;
    id?: string;
    quantity?: number;
  }[];
  prescriptions: PrescriptionItem[];
  procedurePrescriptions?: ProcedurePrescriptionItem[];
  treatmentProtocol?: TreatmentProtocol;
  procedures: ProcedureExecutionItem[];
  consents?: any[];
  clinicalProcedures?: ClinicalProcedure[];
  examination?: any;
  clinicalFindings?: any;
  skinFindings?: any;
  otherNotes?: any;
  images: {
    id: string;
    url: string;
    tag: 'BEFORE' | 'AFTER' | 'FOLLOWUP' | 'GENERAL';
    caption: string;
    annotations?: string[];
    uploadedAt: string;
  }[];
  diagnosis: {
    primaryDiagnosis?: string;
    provisional: string;
    differential: string;
    finalDiagnosis: string;
    icd10Code?: string;
    status?: 'Provisional' | 'Confirmed';
    treatmentPlan: string;
    diagnosisNote?: string;
    patientAdvice: string;
    dietAdvice?: string;
    recommendedInvestigations?: string[];
    recommendedProcedure?: string;
    followUpDays?: number | string;
    followUpDate?: string;
    followUpPurpose?: string;
    nursingInstructions?: string;
    nursingFollowUp?: {
      priority: 'Routine' | 'Priority' | 'Urgent';
      callStatus: 'Scheduled' | 'Completed' | 'Missed' | 'Delayed';
      doNotCall: boolean;
      feedbackNotes?: string;
      assignedNurse?: string;
    };
    referral?: {
      doctorName: string;
      specialty: string;
      reason: string;
      urgency?: 'Routine' | 'Priority' | 'Emergency';
      clinicOrHospital?: string;
    };
    appointmentBookedId?: string;
    appointmentBookedDate?: string;
    appointmentBookedTime?: string;
    visibility?: {
      diagnosis: boolean;
      diagnosisNote: boolean;
      advice: boolean;
      dietAdvice: boolean;
      investigation: boolean;
      procedure: boolean;
      followUp: boolean;
      referral?: boolean;
    };
    sendReviewLink?: boolean;
    reviewLinkSent?: boolean;
    reviewLinkRef?: string;
    reviewLinkDispatchedAt?: string;
    patientCategory?: string;
    prescriptionFontSize?: 'A-' | 'A' | 'A+';
  };
  billing: {
    consultationFee: number;
    discountPercent: number;
    isFoc: boolean;
    focReason?: string;
    focPin?: string;
    procedureBillingMode?: 'session_wise' | 'full_package';
  };
  isFinalized: boolean;
  finalizedAt?: string;
}

export interface DoctorLeave {
  id: string;
  doctorId: string;
  startDate: string;
  endDate: string;
  reason: string;
  type: 'Casual' | 'Conference' | 'Medical' | 'Vacation';
  status: 'APPROVED';
}

export interface ChatMessage {
  id: string;
  sender: string;
  senderRole: 'Doctor' | 'Reception' | 'Pharmacy' | 'Nursing';
  message: string;
  timestamp: string;
}

// Initial Mock Inventory
export const DRUG_INVENTORY: DrugInventoryItem[] = [
  { id: 'd-101', name: 'TAB Flucocip 400mg (Tab fluconazone 400 mg)', genericName: 'Tab fluconazone 400 mg', brandName: 'TAB Flucocip 400mg', manufacturer: 'Cipla pvt', formulation: 'Tablet', stock: 50, reorderLevel: 15, unitPrice: 42, slotNo: 'BZX 120', defaultDose: '1 tab', defaultFreq: 'Od after mill', defaultDay: '5 day', defaultTotal: '5', defaultNote: 'Not teken with milk', isActive: true },
  { id: 'd-102', name: 'CREAM Monpic (Cream clotrimazole 1%)', genericName: 'Cream clotrimazole 1%', brandName: 'CREAM Monpic', manufacturer: 'Atopic darma', formulation: 'Cream', stock: 40, reorderLevel: 10, unitPrice: 85, slotNo: 'BYX 80', defaultDose: '1', defaultFreq: 'tds', defaultDay: '7', defaultTotal: '1', defaultNote: 'Before apply dry', isActive: true },
  { id: 'd-1', name: 'Amoxicillin 500mg', genericName: 'Amoxicillin Trihydrate', brandName: 'Amoxicillin 500mg', manufacturer: 'Cipla pvt', formulation: 'Capsule', stock: 8, reorderLevel: 20, unitPrice: 12, slotNo: 'BZX 100', defaultDose: '1', defaultFreq: 'tds', defaultDay: '7', defaultTotal: '1', defaultNote: 'Before apply dry', alternatives: ['Cefixime 200mg', 'Azithromycin 500mg'], isActive: true },
  { id: 'd-2', name: 'Paracetamol 650mg (Dolo)', genericName: 'Paracetamol 650mg', brandName: 'Dolo 650', manufacturer: 'Micro Labs', formulation: 'Tablet', stock: 12, reorderLevel: 50, unitPrice: 3, slotNo: 'BZX 102', defaultDose: '1 Tab', defaultFreq: '1-0-1', defaultDay: '3 day', defaultTotal: '6', defaultNote: 'After Food', alternatives: ['Ibuprofen 400mg'], isActive: true },
  { id: 'd-3', name: 'Mometasone 0.1% Cream', genericName: 'Mometasone Furoate', brandName: 'Elocon 0.1% Cream', manufacturer: 'Organon', formulation: 'Ointment', stock: 45, reorderLevel: 15, unitPrice: 145, slotNo: 'BYX 103', defaultDose: '1', defaultFreq: '0-0-1', defaultDay: '14 day', defaultTotal: '1', defaultNote: 'Before bedtime', isActive: true },
  { id: 'd-4', name: 'Bilastine 20mg (Bilaxten)', genericName: 'Bilastine', brandName: 'Bilaxten 20mg', manufacturer: 'Zydus', formulation: 'Tablet', stock: 35, reorderLevel: 20, unitPrice: 18, slotNo: 'BZX 104', defaultDose: '1 Tab', defaultFreq: '1-0-0', defaultDay: '10 day', defaultTotal: '10', defaultNote: 'Empty stomach (1h before food)', isActive: true },
  { id: 'd-5', name: 'Levocetirizine 5mg', genericName: 'Levocetirizine Dihydrochloride', brandName: 'Levocet 5mg', manufacturer: 'Hetero', formulation: 'Tablet', stock: 80, reorderLevel: 25, unitPrice: 5, slotNo: 'BZX 105', defaultDose: '1 Tab', defaultFreq: '0-0-1', defaultDay: '5 day', defaultTotal: '5', defaultNote: 'At bedtime', isActive: true },
  { id: 'd-6', name: 'Telmisartan 40mg', genericName: 'Telmisartan', brandName: 'Telma 40', manufacturer: 'Glenmark', formulation: 'Tablet', stock: 40, reorderLevel: 20, unitPrice: 9, slotNo: 'BZX 106', defaultDose: '1 Tab', defaultFreq: '1-0-0', defaultDay: '30 day', defaultTotal: '30', defaultNote: 'Morning after food', isActive: true },
  { id: 'd-7', name: 'Nitrofurantoin SR 100mg', genericName: 'Nitrofurantoin', brandName: 'Niftran 100mg', manufacturer: 'Sun Pharma', formulation: 'Tablet', stock: 0, reorderLevel: 15, unitPrice: 16, slotNo: 'BZX 107', defaultDose: '1 Tab', defaultFreq: '1-0-1', defaultDay: '7 day', defaultTotal: '14', defaultNote: 'With meals', alternatives: ['Fosfomycin 3g', 'Ofloxacin 200mg'], isActive: true },
  { id: 'd-8', name: 'Diacerein 50mg + Glucosamine', genericName: 'Diacerein + Glucosamine', brandName: 'Cartigen Forte', manufacturer: 'Torrent', formulation: 'Tablet', stock: 50, reorderLevel: 20, unitPrice: 22, slotNo: 'BZX 108', defaultDose: '1 Tab', defaultFreq: '1-0-1', defaultDay: '30 day', defaultTotal: '60', defaultNote: 'After food', isActive: true },
  { id: 'd-9', name: 'Emollient Moisturizer Lotion', genericName: 'Cetyl Alcohol + Liquid Paraffin', brandName: 'Moiz XL Lotion', manufacturer: 'Curatio', formulation: 'Lotion', stock: 30, reorderLevel: 10, unitPrice: 280, slotNo: 'BYX 109', defaultDose: '1', defaultFreq: '1-0-1', defaultDay: '30 day', defaultTotal: '1', defaultNote: 'Apply on damp skin', isActive: true },
];

export const INVESTIGATION_CATALOG: InvestigationCatalogItem[] = [
  { id: 'inv-1', name: 'Complete Blood Count (CBC) with ESR', category: 'Hematology', price: 350, unit: 'g/dL', normalRange: '12.0 - 16.5 g/dL', specimenTube: 'EDTA (Purple Tube)', instructions: 'Fasting preferred' },
  { id: 'inv-2', name: 'HbA1c & Fasting Blood Sugar', category: 'Biochemistry', price: 450, unit: '%', normalRange: '< 5.7 %', specimenTube: 'Fluoride (Grey Tube)', instructions: '10 hrs fasting required' },
  { id: 'inv-3', name: 'Lipid Profile Complete', category: 'Biochemistry', price: 650, unit: 'mg/dL', normalRange: '< 200 mg/dL', specimenTube: 'Serum Gel (Yellow Tube)', instructions: '12 hrs strict fasting' },
  { id: 'inv-4', name: 'Skin Scraping for KOH Fungus Test', category: 'Microbiology', price: 300, normalRange: 'Negative for fungal hyphae', specimenTube: 'Lesion Swab / Scraping', instructions: 'Clean lesion, no cream' },
  { id: 'inv-5', name: 'Serum IgE Allergy Level', category: 'Pathology', price: 850, unit: 'IU/mL', normalRange: '< 100 IU/mL', specimenTube: 'Plain (Red Tube)' },
  { id: 'inv-6', name: 'X-Ray Both Knees (AP & Lateral)', category: 'Radiology', price: 600, specimenTube: 'Radiology / Non-specimen', instructions: 'Standing weight-bearing view' },
  { id: 'inv-7', name: 'Urine Routine & Microscopic Culture', category: 'Pathology', price: 400, specimenTube: 'Urine Sterile Container', instructions: 'Mid-stream early morning sample' },
  { id: 'inv-8', name: 'ASO Titre (Anti-Streptolysin O Quantitative)', category: 'Biochemistry', price: 420, unit: 'IU/mL', normalRange: '< 200 IU/mL', specimenTube: 'Serum Gel (Yellow Tube)', instructions: 'Serum sample, fasting not required' },
  { id: 'inv-9', name: 'Liver Function Test (LFT) Comprehensive', category: 'Biochemistry', price: 600, unit: 'U/L', normalRange: 'SGPT < 45, SGOT < 40', specimenTube: 'Serum Gel (Yellow Tube)', instructions: 'Overnight fasting' },
  { id: 'inv-10', name: 'Renal Function Test (RFT / KFT)', category: 'Biochemistry', price: 550, unit: 'mg/dL', normalRange: 'Serum Creatinine 0.7 - 1.3', specimenTube: 'Serum Gel (Yellow Tube)', instructions: 'Adequate hydration' },
];

export const PROCEDURE_CATALOG: ProcedureCatalogItem[] = [
  { id: 'proc-1', name: 'Diode Laser Hair Removal', category: 'Laser & Aesthetics', price: 1500, durationMins: 30, requiresConsent: true },
  { id: 'proc-2', name: 'PRP (Platelet-Rich Plasma) Therapy', category: 'Regenerative', price: 2500, durationMins: 45, requiresConsent: true },
  { id: 'proc-3', name: 'Chemical Peel & Facial Resurfacing', category: 'Cosmetology', price: 1800, durationMins: 30, requiresConsent: true },
  { id: 'proc-4', name: 'Minor Lesion Excision & Biopsy', category: 'Surgical', price: 1200, durationMins: 25, requiresConsent: true },
  { id: 'proc-5', name: 'Orthopedic Joint Injection', category: 'Orthopedics', price: 2000, durationMins: 20, requiresConsent: true },
  { id: 'proc-6', name: 'Sterile Wound Dressing & Debridement', category: 'Nursing OPD', price: 250, durationMins: 15, requiresConsent: false },
];

export const FOLLOWUP_TASKS: FollowUpTask[] = [
  {
    id: 'fu-c006',
    caseId: 'C006-001-190926',
    patientId: 'pat-4',
    patientName: 'Amit Shah',
    mrdNumber: 'MRD-2026-0004',
    mobile: '9825100004',
    doctorName: 'Dr. Raj Valaki',
    originalVisitDate: '2026-09-19',
    reason: 'Assess clinical clearance of fungal lesions',
    dueDate: '2026-09-26',
    followUpDays: 7,
    nursingInstructions: 'Call patient at day 5 to verify compliance and assess clinical clearance of fungal lesions',
    priority: 'High',
    status: 'PENDING',
    callLogs: []
  },
  {
    id: 'fu-1',
    caseId: 'C001-001-190926',
    patientId: 'pat-1',
    patientName: 'Mahesh Kumar',
    mrdNumber: 'MRD-2026-0001',
    mobile: '9825100001',
    doctorName: 'Dr. Raj Valaki',
    originalVisitDate: '2026-09-10',
    reason: 'Review contact dermatitis recovery & allergy response',
    dueDate: '2026-09-19',
    followUpDays: 7,
    nursingInstructions: 'Check pruritus relief and inquire if redness subsiding with Mometasone cream',
    priority: 'High',
    status: 'PENDING',
    callLogs: [
      { date: '2026-09-17', caller: 'Staff Nurse Rekha', outcome: 'ANSWERED', notes: 'Patient reports mild redness remaining; advised to continue cream.' }
    ]
  },
  {
    id: 'fu-2',
    caseId: 'C003-001-190926',
    patientId: 'pat-3',
    patientName: 'Rekha Patel',
    mrdNumber: 'MRD-2026-0003',
    mobile: '9825100003',
    doctorName: 'Dr. Raj Valaki',
    originalVisitDate: '2026-08-28',
    reason: 'Diode Laser Session 2 of 6 check-up',
    dueDate: '2026-09-19',
    followUpDays: 21,
    nursingInstructions: 'Check for skin crusting or post-inflammatory pigment changes; confirm next laser sitting date',
    priority: 'Medium',
    status: 'PENDING',
    callLogs: []
  },
  {
    id: 'fu-3',
    caseId: 'C008-001-190926',
    patientId: 'pat-8',
    patientName: 'Deepak Trivedi',
    mrdNumber: 'MRD-2026-0008',
    mobile: '9825100008',
    doctorName: 'Dr. Suresh Kumar',
    originalVisitDate: '2026-09-05',
    reason: 'Knee OA Joint Injection tolerance check',
    dueDate: '2026-09-22',
    followUpDays: 14,
    nursingInstructions: 'Verify range of motion and absence of swelling or effusion post intra-articular injection',
    priority: 'Medium',
    status: 'PENDING',
    callLogs: []
  },
  {
    id: 'fu-4',
    caseId: 'C012-001-190926',
    patientId: 'pat-12',
    patientName: 'Kavita Joshi',
    mrdNumber: 'MRD-2026-0012',
    mobile: '9825100012',
    doctorName: 'Dr. Raj Valaki',
    originalVisitDate: '2026-09-01',
    reason: 'Severe Psoriasis biologic therapy monitoring',
    dueDate: '2026-09-15',
    followUpDays: 14,
    nursingInstructions: 'Urgent compliance check - verify CBC and liver enzyme blood draw completed',
    priority: 'High',
    status: 'NO_SHOW',
    callLogs: [
      { date: '2026-09-16', caller: 'Front Desk Riya', outcome: 'NO_ANSWER', notes: 'Call rang full, no response.' },
      { date: '2026-09-17', caller: 'Front Desk Riya', outcome: 'BUSY', notes: 'Number returned line busy signal.' }
    ]
  }
];

export const DOCTOR_LEAVES: DoctorLeave[] = [
  { id: 'l-1', doctorId: 'doc-1', startDate: '2026-09-25', endDate: '2026-09-27', reason: 'National Dermatology Conference (DERMACON 2026)', type: 'Conference', status: 'APPROVED' },
  { id: 'l-2', doctorId: 'doc-2', startDate: '2026-10-02', endDate: '2026-10-04', reason: 'Family function & festival leave', type: 'Casual', status: 'APPROVED' },
];

export const CHAT_MESSAGES: ChatMessage[] = [];

// Stores
interface InventoryState {
  inventory: DrugInventoryItem[];
  getDrugByName: (name: string) => DrugInventoryItem | undefined;
  updateStock: (id: string, delta: number) => void;
  addDrug: (drug: Omit<DrugInventoryItem, 'id'> & { id?: string }) => DrugInventoryItem;
  updateDrug: (id: string, updates: Partial<DrugInventoryItem>) => void;
  toggleDrugActive: (id: string) => void;
  deleteDrug: (id: string) => void;
}

export const useInventoryStore = create<InventoryState>()(
  persist(
    (set, get) => ({
      inventory: DRUG_INVENTORY,
      getDrugByName: (name) => get().inventory.find(i => i.name.toLowerCase().includes(name.toLowerCase())),
      updateStock: (id, delta) => {
        set(s => ({
          inventory: s.inventory.map(i => i.id === id ? { ...i, stock: Math.max(0, i.stock + delta) } : i)
        }));
        notifyTabSync('doctor-inventory');
      },
      addDrug: (drug) => {
        const newDrug: DrugInventoryItem = {
          ...drug,
          id: drug.id || `d-${Date.now()}`,
          isActive: drug.isActive !== undefined ? drug.isActive : true
        };
        set(s => ({
          inventory: [newDrug, ...s.inventory.filter(i => i.id !== newDrug.id && i.name.toLowerCase() !== newDrug.name.toLowerCase())]
        }));
        notifyTabSync('doctor-inventory');
        return newDrug;
      },
      updateDrug: (id, updates) => {
        set(s => ({
          inventory: s.inventory.map(i => i.id === id ? { ...i, ...updates } : i)
        }));
        notifyTabSync('doctor-inventory');
      },
      toggleDrugActive: (id) => {
        set(s => ({
          inventory: s.inventory.map(i => i.id === id ? { ...i, isActive: i.isActive === false ? true : false } : i)
        }));
        notifyTabSync('doctor-inventory');
      },
      deleteDrug: (id) => {
        set(s => ({
          inventory: s.inventory.filter(i => i.id !== id)
        }));
        notifyTabSync('doctor-inventory');
      }
    }),
    {
      name: 'doctor-inventory',
      storage: safeStorage,
    }
  )
);

interface InvestigationCatalogState {
  catalog: InvestigationCatalogItem[];
  addTest: (item: InvestigationCatalogItem | Omit<InvestigationCatalogItem, 'id'>) => InvestigationCatalogItem;
  deleteTest: (id: string) => void;
}

export const useInvestigationCatalogStore = create<InvestigationCatalogState>()(
  persist(
    (set) => ({
      catalog: INVESTIGATION_CATALOG,
      addTest: (item) => {
        const newItem: InvestigationCatalogItem = {
          ...item,
          id: (item as any).id || `inv-${Date.now()}`
        };
        set(s => ({
          catalog: [newItem, ...s.catalog.filter(c => c.id !== newItem.id && c.name.toLowerCase() !== newItem.name.toLowerCase())]
        }));
        notifyTabSync('doctor-investigation-catalog');
        return newItem;
      },
      deleteTest: (id) => {
        set(s => ({ catalog: s.catalog.filter(c => c.id !== id) }));
        notifyTabSync('doctor-investigation-catalog');
      }
    }),
    {
      name: 'doctor-investigation-catalog',
      storage: safeStorage,
    }
  )
);

interface ProcedureCatalogState {
  catalog: ProcedureCatalogItem[];
  addProcedure: (item: Omit<ProcedureCatalogItem, 'id'>) => void;
  deleteProcedure: (id: string) => void;
}

export const useProcedureCatalogStore = create<ProcedureCatalogState>()(
  persist(
    (set) => ({
      catalog: PROCEDURE_CATALOG,
      addProcedure: (item) => set(s => ({ catalog: [...s.catalog, { ...item, id: `proc-${Date.now()}` }] })),
      deleteProcedure: (id) => set(s => ({ catalog: s.catalog.filter(c => c.id !== id) }))
    }),
    {
      name: 'doctor-procedure-catalog',
      storage: safeStorage,
    }
  )
);

interface FollowUpState {
  tasks: FollowUpTask[];
  addCallLog: (taskId: string, log: { caller: string; outcome: string; notes: string }) => void;
  updateStatus: (taskId: string, status: FollowUpTask['status']) => void;
  addTask: (task: Omit<FollowUpTask, 'id' | 'callLogs'> & { id?: string; callLogs?: FollowUpTask['callLogs'] }) => FollowUpTask;
  upsertConsultationTask: (data: {
    caseId?: string;
    patientId: string;
    patientName: string;
    mrdNumber: string;
    mobile: string;
    doctorName: string;
    originalVisitDate?: string;
    reason?: string;
    dueDate?: string;
    followUpDays?: number | string;
    nursingInstructions?: string;
    priority?: 'High' | 'Medium' | 'Low';
    status?: FollowUpTask['status'];
  }) => FollowUpTask;
  rescheduleTask: (taskId: string, newDueDate: string, notes?: string) => void;
  deleteTask: (taskId: string) => void;
}

export const useFollowUpStore = create<FollowUpState>()(
  persist(
    (set, get) => ({
      tasks: FOLLOWUP_TASKS,
      addCallLog: (taskId, log) => {
        set(s => ({
          tasks: s.tasks.map(t => {
            if (t.id !== taskId) return t;
            let newStatus: FollowUpTask['status'] = t.status;
            if (log.outcome === 'ANSWERED') newStatus = 'CALLED';
            else if (log.outcome === 'RESCHEDULED') newStatus = 'RESCHEDULED';
            else if (log.outcome === 'NO_ANSWER' || log.outcome === 'SWITCHED_OFF') newStatus = 'NO_SHOW';
            else if (log.outcome === 'COMPLETED') newStatus = 'COMPLETED';
            return {
              ...t,
              status: newStatus,
              callLogs: [{ ...log, date: formatToDDMMYYYY(new Date()) }, ...t.callLogs]
            };
          })
        }));
        notifyTabSync('doctor-followup');
      },
      updateStatus: (taskId, status) => {
        set(s => ({
          tasks: s.tasks.map(t => t.id === taskId ? { ...t, status } : t)
        }));
        notifyTabSync('doctor-followup');
      },
      addTask: (task) => {
        const newTask: FollowUpTask = {
          ...task,
          id: task.id || `fu-${Date.now()}`,
          callLogs: task.callLogs || []
        };
        set(s => ({ tasks: [newTask, ...s.tasks] }));
        notifyTabSync('doctor-followup');
        return newTask;
      },
      upsertConsultationTask: (data) => {
        let resultTask: FollowUpTask | null = null;
        set(s => {
          const existingIndex = s.tasks.findIndex(t =>
            (data.caseId && t.caseId === data.caseId) ||
            (data.caseId && t.id === `fu-${data.caseId}`) ||
            (t.patientId === data.patientId && (t.dueDate === data.dueDate || t.caseId === data.caseId))
          );

          if (existingIndex >= 0) {
            const existing = s.tasks[existingIndex];
            const updated: FollowUpTask = {
              ...existing,
              caseId: data.caseId || existing.caseId,
              patientName: data.patientName || existing.patientName,
              mrdNumber: data.mrdNumber || existing.mrdNumber,
              mobile: data.mobile || existing.mobile,
              doctorName: data.doctorName || existing.doctorName,
              reason: data.reason || existing.reason,
              dueDate: data.dueDate || existing.dueDate,
              followUpDays: data.followUpDays !== undefined ? data.followUpDays : existing.followUpDays,
              nursingInstructions: data.nursingInstructions !== undefined ? data.nursingInstructions : existing.nursingInstructions,
              priority: data.priority || existing.priority,
              status: data.status || existing.status,
            };
            resultTask = updated;
            const updatedTasks = [...s.tasks];
            updatedTasks[existingIndex] = updated;
            return { tasks: updatedTasks };
          } else {
            const newTask: FollowUpTask = {
              id: `fu-${data.caseId || Date.now()}`,
              caseId: data.caseId,
              patientId: data.patientId,
              patientName: data.patientName,
              mrdNumber: data.mrdNumber,
              mobile: data.mobile,
              doctorName: data.doctorName || 'Dr. Raj Valaki',
              originalVisitDate: data.originalVisitDate || formatToDDMMYYYY(new Date()),
              reason: data.reason || 'Follow-up clinical assessment',
              dueDate: data.dueDate || formatToDDMMYYYY(new Date(Date.now() + 7 * 86400000)),
              followUpDays: data.followUpDays || 7,
              nursingInstructions: data.nursingInstructions || '',
              priority: data.priority || 'Medium',
              status: data.status || 'PENDING',
              callLogs: []
            };
            resultTask = newTask;
            return { tasks: [newTask, ...s.tasks] };
          }
        });
        notifyTabSync('doctor-followup');
        return resultTask!;
      },
      rescheduleTask: (taskId, newDueDate, notes) => {
        set(s => ({
          tasks: s.tasks.map(t => {
            if (t.id !== taskId) return t;
            const updatedLogs = notes ? [
              { date: formatToDDMMYYYY(new Date()), caller: 'Dr. Raj Valaki', outcome: 'RESCHEDULED', notes },
              ...t.callLogs
            ] : t.callLogs;
            return {
              ...t,
              dueDate: newDueDate,
              status: 'RESCHEDULED',
              callLogs: updatedLogs
            };
          })
        }));
        notifyTabSync('doctor-followup');
      },
      deleteTask: (taskId) => {
        set(s => ({ tasks: s.tasks.filter(t => t.id !== taskId) }));
        notifyTabSync('doctor-followup');
      }
    }),
    {
      name: 'doctor-followup',
      storage: safeStorage,
    }
  )
);

interface DoctorLeaveState {
  leaves: DoctorLeave[];
  addLeave: (leave: Omit<DoctorLeave, 'id'>) => void;
  cancelLeave: (id: string) => void;
}

export const useDoctorLeaveStore = create<DoctorLeaveState>()(
  persist(
    (set) => ({
      leaves: DOCTOR_LEAVES,
      addLeave: (leave) => set(s => ({ leaves: [{ ...leave, id: `l-${Date.now()}` }, ...s.leaves] })),
      cancelLeave: (id) => set(s => ({ leaves: s.leaves.filter(l => l.id !== id) }))
    }),
    {
      name: 'doctor-leaves',
      storage: safeStorage,
    }
  )
);

interface ChatState {
  messages: ChatMessage[];
  sendMessage: (msg: { sender: string; senderRole: ChatMessage['senderRole']; message: string }) => void;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      messages: CHAT_MESSAGES,
      sendMessage: (msg) => set(s => ({
        messages: [...s.messages, { ...msg, id: `c-${Date.now()}`, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]
      }))
    }),
    {
      name: 'doctor-chat',
      storage: safeStorage,
    }
  )
);
