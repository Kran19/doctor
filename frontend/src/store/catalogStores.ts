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
  status?: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  updatedAt?: string;
}

export interface SavedTreatmentProtocolEntry {
  recordKey: string;
  caseId: string;
  patientId: string;
  protocol: TreatmentProtocol;
  sessions: ProcedureExecutionItem[];
  updatedAt: string;
}

export function createFreshTreatmentProtocol(
  caseId: string,
  patientId: string = '',
  therapist: string = 'Dr. Raj Valaki'
): TreatmentProtocol {
  const todayIso = new Date().toISOString().split('T')[0];
  return {
    id: `proto-${Date.now()}`,
    caseId,
    patientId,
    procedureName: '',
    startDate: todayIso,
    totalSessions: 4,
    intervalDays: 20,
    actualPrice: 0,
    discountPercent: 0,
    afterDiscountPrice: 0,
    total: 0,
    ratePerSession: 0,
    therapist,
    bodyPart: '',
    note: '',
    billingMode: 'session_wise',
    status: 'ACTIVE',
    updatedAt: new Date().toISOString(),
  };
}

export const DEFAULT_TREATMENT_PROTOCOL: TreatmentProtocol = {
  id: 'proto-default',
  caseId: '',
  patientId: '',
  procedureName: '',
  startDate: new Date().toISOString().split('T')[0],
  totalSessions: 4,
  intervalDays: 20,
  actualPrice: 0,
  discountPercent: 0,
  afterDiscountPrice: 0,
  total: 0,
  ratePerSession: 0,
  therapist: 'Dr. Raj Valaki',
  bodyPart: '',
  note: '',
  billingMode: 'session_wise',
  status: 'ACTIVE',
  updatedAt: new Date().toISOString(),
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
  performedInCaseId?: string;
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

export const DEFAULT_TREATMENT_SESSIONS: ProcedureExecutionItem[] = [];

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
export const DRUG_INVENTORY: DrugInventoryItem[] = [];

export const INVESTIGATION_CATALOG: InvestigationCatalogItem[] = [];

export const PROCEDURE_CATALOG: ProcedureCatalogItem[] = [];

export const FOLLOWUP_TASKS: FollowUpTask[] = [];

export const DOCTOR_LEAVES: DoctorLeave[] = [];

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
