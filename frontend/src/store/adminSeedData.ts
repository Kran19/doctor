import type { PaymentMode } from './types';

// ============================================================
// Admin & Enterprise Governance Module
// ============================================================

export interface StaffMember {
  id: string;
  name: string;
  role: 'RECEPTION' | 'NURSING' | 'MEDICAL' | 'ADMIN';
  designation: string;
  email: string;
  phone: string;
  salary: number;
  overtimeRate: number;
  status: 'ACTIVE' | 'INACTIVE';
  joinedDate: string;
  shift: string;
  licenseNumber?: string;
}

export interface AttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  date: string;
  checkIn: string;
  checkOut: string;
  hoursWorked: number;
  overtimeHours: number;
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY';
}

export interface ProcedureMaster {
  id: string;
  name: string;
  code: string;
  category: 'Dermatology' | 'General Surgery' | 'Orthopedics' | 'ENT' | 'Nursing / Minor';
  basePrice: number;
  durationMins: number;
  requiresConsent: boolean;
  requiresNursing: boolean;
  requiresRoom: boolean;
  linkedConsumables: Array<{ drugId: string; drugName: string; quantity: number }>;
  preInstructions: string;
  postInstructions: string;
  isActive?: boolean;
}

export interface LabTestParameter {
  id: string;
  labTestId: string;
  name: string;
  code?: string;
  dataType: 'Numeric' | 'Text' | 'Select';
  unit?: string;
  referenceRange?: string;
  maleMin?: number;
  maleMax?: number;
  femaleMin?: number;
  femaleMax?: number;
  childMin?: number;
  childMax?: number;
  min?: number;
  max?: number;
  decimalPrecision?: number;
  optionsJson?: string[];
  resultEntryType?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface LabTest {
  id: string;
  name: string;
  code: string;
  category: 'Hematology' | 'Biochemistry' | 'Pathology' | 'Radiology' | 'Microbiology' | string;
  department?: string;
  specimen: string;
  container?: string;
  specimenTube?: string;
  method?: string;
  turnaroundTime?: string;
  turnaroundHours?: number;
  price: number;
  unit?: string;
  normalRange?: string;
  isOrderable: boolean;
  requiresFasting?: boolean;
  defaultPriority?: 'Routine' | 'Urgent' | 'STAT';
  instructions?: string;
  clinicalIndicationRequired?: boolean;
  doctorNotesAllowed?: boolean;
  parameters: LabTestParameter[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type LabTestMaster = LabTest;

export interface LabOrderItem {
  id: string;
  labOrderId: string;
  labTestId: string;
  testName: string;
  code?: string;
  category?: string;
  specimen?: string;
  price: number;
  status: 'ORDERED' | 'SAMPLE_COLLECTED' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
  instructions?: string;
}

export interface LabOrder {
  id: string;
  orderNumber: string;
  patientId: string;
  patientName: string;
  consultationId: string;
  doctorId: string;
  doctorName: string;
  priority: 'Routine' | 'Urgent' | 'STAT';
  clinicalNotes?: string;
  status: 'ORDERED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  orderedAt: string;
  items: LabOrderItem[];
}

export interface ConsentTemplate {
  id: string;
  title: string;
  category: string;
  language: 'English' | 'Hindi' | 'Gujarati';
  content: string;
  variables: string[];
  isActive: boolean;
  lastUpdated: string;
}

export type ExpenseCategory =
  | 'Rent & Lease'
  | 'Bio-Medical Waste'
  | 'IT & Utilities'
  | 'Medical Consumables'
  | 'Pharmaceuticals & Stock'
  | 'Diagnostic Reagents'
  | 'Maintenance & Facility'
  | 'Staff Welfare & Training'
  | 'Housekeeping & Sanitation'
  | 'Marketing & Outreach'
  | 'Administrative & Sundry';

export interface ClinicExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  paymentMethod: 'BANK_TRANSFER' | 'UPI' | 'CASH' | 'CHEQUE' | 'CARD';
  receiptNumber: string;
  approvedBy: string;
  notes?: string;
  vendor?: string;
  gstNumber?: string;
  taxAmount?: number;
  status?: 'PAID' | 'PENDING' | 'VOID';
}

export interface SecuritySession {
  id: string;
  userId: string;
  userName: string;
  role: 'ADMIN' | 'DOCTOR' | 'NURSING' | 'RECEPTION' | 'MEDICAL';
  deviceName: string;
  ipAddress: string;
  location: string;
  riskScore: number;
  loginTime: string;
  status: 'ACTIVE' | 'TERMINATED';
}

export interface SecurityEvent {
  id: string;
  timestamp: string;
  eventType: 'AUTH_SUCCESS' | 'AUTH_FAILURE' | 'ANOMALOUS_ACCESS' | 'LOCK_PREEMPTION' | 'KEY_ROTATION' | 'THREAT_BLOCKED';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  sourceIp: string;
  description: string;
  actionTaken: string;
}

export interface NotificationTemplate {
  id: string;
  title: string;
  triggerEvent: 'APPOINTMENT_BOOKED' | 'REMINDER_24H' | 'FOLLOWUP_REMINDER' | 'APPOINTMENT_CANCELLED' | 'GOOGLE_REVIEW_REQUEST';
  channel: 'SMS' | 'WHATSAPP' | 'BOTH';
  content: string;
  isEnabled: boolean;
}

export interface ClinicSettings {
  name: string;
  address: string;
  phone: string;
  email: string;
  gstNumber: string;
  regNumber: string;
  upiVpa: string;
  merchantName: string;
  prescriptionLayout: {
    showHeader: boolean;
    showDoctorDetails: boolean;
    showPatientVitals: boolean;
    showDrugScheduleTable: boolean;
    showLabOrders: boolean;
    showSignatureBlock: boolean;
    topMarginMm: number;
    bottomMarginMm: number;
  };
  consultationFee?: number;
  followUpFee?: number;
}

export interface HolidaySchedule {
  id: string;
  date: string;
  name: string;
  isRecurringYearly: boolean;
}

export const INITIAL_STAFF: StaffMember[] = [
  { id: 'st-1', name: 'Bhavna Desai', role: 'NURSING', designation: 'Staff Triage Nurse', email: 'bhavna.desai@medflow.health', phone: '+91 98251 33410', salary: 38000, overtimeRate: 350, status: 'ACTIVE', joinedDate: '2024-03-15', shift: '08:00 AM – 04:00 PM', licenseNumber: 'GNC-78412' },
  { id: 'st-2', name: 'Suresh Shah', role: 'MEDICAL', designation: 'Senior Dispensary Officer', email: 'suresh.shah@medflow.health', phone: '+91 98251 44810', salary: 45000, overtimeRate: 400, status: 'ACTIVE', joinedDate: '2023-08-01', shift: '08:00 AM – 04:00 PM', licenseNumber: 'PHARM-GUJ-88219' },
  { id: 'st-3', name: 'Pooja Patel', role: 'RECEPTION', designation: 'Front Desk Lead', email: 'pooja.patel@medflow.health', phone: '+91 98251 11200', salary: 28000, overtimeRate: 250, status: 'ACTIVE', joinedDate: '2025-01-10', shift: '08:30 AM – 04:30 PM' },
  { id: 'st-4', name: 'Amit Dave', role: 'ADMIN', designation: 'Clinic Operations Coordinator', email: 'amit.dave@medflow.health', phone: '+91 98251 99011', salary: 55000, overtimeRate: 500, status: 'ACTIVE', joinedDate: '2022-11-20', shift: '09:00 AM – 06:00 PM' },
];

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  { id: 'att-1', staffId: 'st-1', staffName: 'Bhavna Desai', date: '2026-09-19', checkIn: '07:55 AM', checkOut: '04:10 PM', hoursWorked: 8.25, overtimeHours: 0.25, status: 'PRESENT' },
  { id: 'att-2', staffId: 'st-2', staffName: 'Suresh Shah', date: '2026-09-19', checkIn: '08:02 AM', checkOut: '04:30 PM', hoursWorked: 8.5, overtimeHours: 0.5, status: 'PRESENT' },
  { id: 'att-3', staffId: 'st-3', staffName: 'Pooja Patel', date: '2026-09-19', checkIn: '08:28 AM', checkOut: '04:30 PM', hoursWorked: 8.0, overtimeHours: 0.0, status: 'PRESENT' },
  { id: 'att-4', staffId: 'st-4', staffName: 'Amit Dave', date: '2026-09-19', checkIn: '08:50 AM', checkOut: '06:15 PM', hoursWorked: 9.4, overtimeHours: 1.4, status: 'PRESENT' },
];

export const INITIAL_PROCEDURES: ProcedureMaster[] = [
  {
    id: 'proc-1',
    name: 'Chemical Peel (Glycolic 35%)',
    code: 'PROC-DERM-01',
    category: 'Dermatology',
    basePrice: 1500,
    durationMins: 30,
    requiresConsent: true,
    requiresNursing: true,
    requiresRoom: true,
    isActive: true,
    linkedConsumables: [
      { drugId: 'd-9', drugName: 'Emollient Moisturizer Lotion', quantity: 1 }
    ],
    preInstructions: 'Avoid retinoids and direct sunlight for 48 hours prior.',
    postInstructions: 'Apply broad-spectrum SPF 50 sunscreen twice daily. Do not pick peeling skin.'
  },
  {
    id: 'proc-2',
    name: 'Skin Lesion Excision & Biopsy',
    code: 'PROC-SURG-02',
    category: 'General Surgery',
    basePrice: 2800,
    durationMins: 45,
    requiresConsent: true,
    requiresNursing: true,
    requiresRoom: true,
    isActive: true,
    linkedConsumables: [
      { drugId: 'd-1', drugName: 'Amoxicillin 500mg', quantity: 6 }
    ],
    preInstructions: 'Discontinue blood thinners 3 days prior with physician approval.',
    postInstructions: 'Keep incision dry for 48 hours. Return in 7 days for suture removal.'
  },
  {
    id: 'proc-3',
    name: 'Intra-Articular Knee Injection',
    code: 'PROC-ORTHO-03',
    category: 'Orthopedics',
    basePrice: 2200,
    durationMins: 20,
    requiresConsent: true,
    requiresNursing: true,
    requiresRoom: true,
    isActive: true,
    linkedConsumables: [
      { drugId: 'd-8', drugName: 'Diacerein 50mg + Glucosamine', quantity: 1 }
    ],
    preInstructions: 'No strenuous lower limb exertion on procedure day.',
    postInstructions: 'Ice application 15 mins every 3 hours. Limit weight-bearing for 24h.'
  },
  {
    id: 'proc-4',
    name: 'Ear Syringing & Cerumen Removal',
    code: 'PROC-ENT-04',
    category: 'ENT',
    basePrice: 650,
    durationMins: 15,
    requiresConsent: false,
    requiresNursing: true,
    requiresRoom: false,
    isActive: false,
    linkedConsumables: [],
    preInstructions: 'Instill wax-softening drops 3 days prior to appointment.',
    postInstructions: 'Keep ears dry for 24 hours. Report dizziness immediately.'
  },
  {
    id: 'proc-5',
    name: 'Aseptic Wound Dressing (Large)',
    code: 'PROC-NURS-05',
    category: 'Nursing / Minor',
    basePrice: 400,
    durationMins: 15,
    requiresConsent: false,
    requiresNursing: true,
    requiresRoom: false,
    isActive: false,
    linkedConsumables: [
      { drugId: 'd-3', drugName: 'Mometasone 0.1% Cream', quantity: 1 }
    ],
    preInstructions: 'None.',
    postInstructions: 'Change dressing daily or if soiled.'
  }
];

export const INITIAL_LAB_TESTS: LabTest[] = [
  {
    id: 'lab-1',
    name: 'Complete Blood Count (CBC) with ESR',
    code: 'LAB-CBC',
    category: 'Hematology',
    department: 'Clinical Hematology',
    specimen: 'Whole Blood',
    container: 'EDTA (Purple Tube)',
    specimenTube: 'EDTA (Purple Tube)',
    method: 'Automated 5-Part Cell Counter',
    turnaroundTime: '4 Hours',
    turnaroundHours: 4,
    price: 350,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Fasting preferred but not mandatory. Mix gently after collection.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-cbc-1', labTestId: 'lab-1', name: 'Hemoglobin', code: 'HGB', dataType: 'Numeric', unit: 'g/dL', referenceRange: '13.0 - 17.5 g/dL', maleMin: 13.0, maleMax: 17.5, femaleMin: 12.0, femaleMax: 15.5, childMin: 11.0, childMax: 14.0, min: 2, max: 25, decimalPrecision: 1, displayOrder: 1, isActive: true },
      { id: 'p-cbc-2', labTestId: 'lab-1', name: 'RBC Count', code: 'RBC', dataType: 'Numeric', unit: 'million/µL', referenceRange: '4.5 - 5.9 million/µL', maleMin: 4.5, maleMax: 5.9, femaleMin: 4.0, femaleMax: 5.2, childMin: 3.8, childMax: 5.0, min: 1, max: 10, decimalPrecision: 2, displayOrder: 2, isActive: true },
      { id: 'p-cbc-3', labTestId: 'lab-1', name: 'Total WBC Count', code: 'WBC', dataType: 'Numeric', unit: '/µL', referenceRange: '4,000 - 11,000 /µL', maleMin: 4000, maleMax: 11000, femaleMin: 4000, femaleMax: 11000, childMin: 5000, childMax: 13000, min: 500, max: 50000, decimalPrecision: 0, displayOrder: 3, isActive: true },
      { id: 'p-cbc-4', labTestId: 'lab-1', name: 'Platelet Count', code: 'PLT', dataType: 'Numeric', unit: 'lakh/µL', referenceRange: '1.5 - 4.5 lakh/µL', maleMin: 1.5, maleMax: 4.5, femaleMin: 1.5, femaleMax: 4.5, childMin: 1.5, childMax: 4.5, min: 0.1, max: 10.0, decimalPrecision: 1, displayOrder: 4, isActive: true },
      { id: 'p-cbc-5', labTestId: 'lab-1', name: 'Hematocrit (PCV)', code: 'HCT', dataType: 'Numeric', unit: '%', referenceRange: '40 - 52 %', maleMin: 40, maleMax: 52, femaleMin: 36, femaleMax: 48, min: 10, max: 70, decimalPrecision: 1, displayOrder: 5, isActive: true },
      { id: 'p-cbc-6', labTestId: 'lab-1', name: 'Mean Corpuscular Volume (MCV)', code: 'MCV', dataType: 'Numeric', unit: 'fL', referenceRange: '80 - 100 fL', maleMin: 80, maleMax: 100, femaleMin: 80, femaleMax: 100, min: 50, max: 130, decimalPrecision: 1, displayOrder: 6, isActive: true },
      { id: 'p-cbc-7', labTestId: 'lab-1', name: 'Mean Corpuscular Hemoglobin (MCH)', code: 'MCH', dataType: 'Numeric', unit: 'pg', referenceRange: '27 - 33 pg', maleMin: 27, maleMax: 33, femaleMin: 27, femaleMax: 33, min: 15, max: 45, decimalPrecision: 1, displayOrder: 7, isActive: true },
      { id: 'p-cbc-8', labTestId: 'lab-1', name: 'MCHC', code: 'MCHC', dataType: 'Numeric', unit: 'g/dL', referenceRange: '32 - 36 g/dL', maleMin: 32, maleMax: 36, femaleMin: 32, femaleMax: 36, min: 20, max: 45, decimalPrecision: 1, displayOrder: 8, isActive: true },
      { id: 'p-cbc-9', labTestId: 'lab-1', name: 'ESR (Westergren)', code: 'ESR', dataType: 'Numeric', unit: 'mm/hr', referenceRange: '0 - 15 mm/hr', maleMin: 0, maleMax: 15, femaleMin: 0, femaleMax: 20, min: 0, max: 150, decimalPrecision: 0, displayOrder: 9, isActive: true }
    ]
  },
  {
    id: 'lab-2',
    name: 'Blood Sugar (Fasting Glucose)',
    code: 'LAB-BS',
    category: 'Biochemistry',
    department: 'Clinical Biochemistry',
    specimen: 'Blood / Fluoride Plasma',
    container: 'Fluoride (Grey Tube)',
    specimenTube: 'Fluoride (Grey Tube)',
    method: 'Hexokinase Photometric Assay',
    turnaroundTime: '3 Hours',
    turnaroundHours: 3,
    price: 100,
    isOrderable: true,
    requiresFasting: true,
    defaultPriority: 'Routine',
    instructions: 'Strict 8–10 hours overnight fasting required. Water allowed.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-bs-1', labTestId: 'lab-2', name: 'Fasting Blood Glucose', code: 'GLU-F', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '70 - 99 mg/dL', maleMin: 70, maleMax: 99, femaleMin: 70, femaleMax: 99, childMin: 60, childMax: 100, min: 20, max: 600, decimalPrecision: 0, displayOrder: 1, isActive: true }
    ]
  },
  {
    id: 'lab-3',
    name: 'Liver Function Test (LFT)',
    code: 'LAB-LFT',
    category: 'Biochemistry',
    department: 'Clinical Biochemistry',
    specimen: 'Serum',
    container: 'Serum Gel (Yellow Tube)',
    specimenTube: 'Serum Gel (Yellow Tube)',
    method: 'Automated Spectrophotometry',
    turnaroundTime: '6 Hours',
    turnaroundHours: 6,
    price: 600,
    isOrderable: true,
    requiresFasting: true,
    defaultPriority: 'Routine',
    instructions: '10 hours overnight fasting recommended. Avoid alcohol 24 hrs prior.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-lft-1', labTestId: 'lab-3', name: 'Bilirubin Total', code: 'TBIL', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '0.2 - 1.2 mg/dL', maleMin: 0.2, maleMax: 1.2, femaleMin: 0.2, femaleMax: 1.2, decimalPrecision: 2, displayOrder: 1, isActive: true },
      { id: 'p-lft-2', labTestId: 'lab-3', name: 'Bilirubin Direct', code: 'DBIL', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '0.0 - 0.3 mg/dL', maleMin: 0.0, maleMax: 0.3, femaleMin: 0.0, femaleMax: 0.3, decimalPrecision: 2, displayOrder: 2, isActive: true },
      { id: 'p-lft-3', labTestId: 'lab-3', name: 'Bilirubin Indirect', code: 'IBIL', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '0.2 - 0.9 mg/dL', maleMin: 0.2, maleMax: 0.9, femaleMin: 0.2, femaleMax: 0.9, decimalPrecision: 2, displayOrder: 3, isActive: true },
      { id: 'p-lft-4', labTestId: 'lab-3', name: 'SGOT / AST', code: 'AST', dataType: 'Numeric', unit: 'U/L', referenceRange: '10 - 40 U/L', maleMin: 10, maleMax: 40, femaleMin: 9, femaleMax: 32, decimalPrecision: 0, displayOrder: 4, isActive: true },
      { id: 'p-lft-5', labTestId: 'lab-3', name: 'SGPT / ALT', code: 'ALT', dataType: 'Numeric', unit: 'U/L', referenceRange: '10 - 45 U/L', maleMin: 10, maleMax: 45, femaleMin: 7, femaleMax: 35, decimalPrecision: 0, displayOrder: 5, isActive: true },
      { id: 'p-lft-6', labTestId: 'lab-3', name: 'Alkaline Phosphatase (ALP)', code: 'ALP', dataType: 'Numeric', unit: 'U/L', referenceRange: '44 - 147 U/L', maleMin: 44, maleMax: 147, femaleMin: 44, femaleMax: 147, decimalPrecision: 0, displayOrder: 6, isActive: true },
      { id: 'p-lft-7', labTestId: 'lab-3', name: 'Total Protein', code: 'TP', dataType: 'Numeric', unit: 'g/dL', referenceRange: '6.4 - 8.3 g/dL', maleMin: 6.4, maleMax: 8.3, femaleMin: 6.4, femaleMax: 8.3, decimalPrecision: 1, displayOrder: 7, isActive: true },
      { id: 'p-lft-8', labTestId: 'lab-3', name: 'Serum Albumin', code: 'ALB', dataType: 'Numeric', unit: 'g/dL', referenceRange: '3.5 - 5.0 g/dL', maleMin: 3.5, maleMax: 5.0, femaleMin: 3.5, femaleMax: 5.0, decimalPrecision: 1, displayOrder: 8, isActive: true },
      { id: 'p-lft-9', labTestId: 'lab-3', name: 'Serum Globulin', code: 'GLOB', dataType: 'Numeric', unit: 'g/dL', referenceRange: '2.3 - 3.4 g/dL', maleMin: 2.3, maleMax: 3.4, femaleMin: 2.3, femaleMax: 3.4, decimalPrecision: 1, displayOrder: 9, isActive: true },
      { id: 'p-lft-10', labTestId: 'lab-3', name: 'A/G Ratio', code: 'AGR', dataType: 'Numeric', unit: 'ratio', referenceRange: '1.1 - 2.2', maleMin: 1.1, maleMax: 2.2, femaleMin: 1.1, femaleMax: 2.2, decimalPrecision: 2, displayOrder: 10, isActive: true }
    ]
  },
  {
    id: 'lab-4',
    name: 'Lipid Profile Screen',
    code: 'LAB-LIPID',
    category: 'Biochemistry',
    department: 'Clinical Biochemistry',
    specimen: 'Serum',
    container: 'Serum Gel (Yellow Tube)',
    specimenTube: 'Serum Gel (Yellow Tube)',
    method: 'Enzymatic Colorimetric Assay',
    turnaroundTime: '6 Hours',
    turnaroundHours: 6,
    price: 650,
    isOrderable: true,
    requiresFasting: true,
    defaultPriority: 'Routine',
    instructions: '12 hours strict fasting required.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-lip-1', labTestId: 'lab-4', name: 'Total Cholesterol', code: 'CHOL', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '125 - 200 mg/dL', maleMin: 125, maleMax: 200, femaleMin: 125, femaleMax: 200, decimalPrecision: 0, displayOrder: 1, isActive: true },
      { id: 'p-lip-2', labTestId: 'lab-4', name: 'Triglycerides', code: 'TRIG', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '50 - 150 mg/dL', maleMin: 50, maleMax: 150, femaleMin: 50, femaleMax: 150, decimalPrecision: 0, displayOrder: 2, isActive: true },
      { id: 'p-lip-3', labTestId: 'lab-4', name: 'HDL Cholesterol', code: 'HDL', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '40 - 60 mg/dL', maleMin: 40, maleMax: 60, femaleMin: 50, femaleMax: 70, decimalPrecision: 0, displayOrder: 3, isActive: true },
      { id: 'p-lip-4', labTestId: 'lab-4', name: 'LDL Cholesterol', code: 'LDL', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '< 100 mg/dL', maleMin: 0, maleMax: 100, femaleMin: 0, femaleMax: 100, decimalPrecision: 0, displayOrder: 4, isActive: true },
      { id: 'p-lip-5', labTestId: 'lab-4', name: 'VLDL Cholesterol', code: 'VLDL', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '10 - 30 mg/dL', maleMin: 10, maleMax: 30, femaleMin: 10, femaleMax: 30, decimalPrecision: 0, displayOrder: 5, isActive: true }
    ]
  },
  {
    id: 'lab-5',
    name: 'Renal Function Test (RFT / KFT)',
    code: 'LAB-RFT',
    category: 'Biochemistry',
    department: 'Clinical Biochemistry',
    specimen: 'Serum',
    container: 'Serum Gel (Yellow Tube)',
    specimenTube: 'Serum Gel (Yellow Tube)',
    method: 'Jaffe & Enzymatic Rate Method',
    turnaroundTime: '4 Hours',
    turnaroundHours: 4,
    price: 550,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Maintain normal hydration before test.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-rft-1', labTestId: 'lab-5', name: 'Blood Urea', code: 'UREA', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '15 - 40 mg/dL', maleMin: 15, maleMax: 40, femaleMin: 15, femaleMax: 40, decimalPrecision: 1, displayOrder: 1, isActive: true },
      { id: 'p-rft-2', labTestId: 'lab-5', name: 'Serum Creatinine', code: 'CREAT', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '0.7 - 1.3 mg/dL', maleMin: 0.7, maleMax: 1.3, femaleMin: 0.6, femaleMax: 1.1, decimalPrecision: 2, displayOrder: 2, isActive: true },
      { id: 'p-rft-3', labTestId: 'lab-5', name: 'Serum Uric Acid', code: 'URIC', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '3.5 - 7.2 mg/dL', maleMin: 3.5, maleMax: 7.2, femaleMin: 2.6, femaleMax: 6.0, decimalPrecision: 1, displayOrder: 3, isActive: true },
      { id: 'p-rft-4', labTestId: 'lab-5', name: 'Blood Urea Nitrogen (BUN)', code: 'BUN', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '7 - 20 mg/dL', maleMin: 7, maleMax: 20, femaleMin: 7, femaleMax: 20, decimalPrecision: 1, displayOrder: 4, isActive: true },
      { id: 'p-rft-5', labTestId: 'lab-5', name: 'eGFR', code: 'EGFR', dataType: 'Numeric', unit: 'mL/min/1.73m²', referenceRange: '> 90 mL/min', maleMin: 90, maleMax: 140, femaleMin: 90, femaleMax: 140, decimalPrecision: 0, displayOrder: 5, isActive: true }
    ]
  },
  {
    id: 'lab-6',
    name: 'Skin Scraping for KOH Fungus Test',
    code: 'LAB-KOH',
    category: 'Microbiology',
    department: 'Clinical Microbiology',
    specimen: 'Lesion Scraping / Skin Scale',
    container: 'Sterile Container',
    specimenTube: 'Sterile Container',
    method: '10% KOH Wet Mount Microscopy',
    turnaroundTime: '2 Hours',
    turnaroundHours: 2,
    price: 300,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Clean active lesion border with 70% alcohol. Do not apply topical antifungal creams 48h prior.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-koh-1', labTestId: 'lab-6', name: 'Fungal Hyphae & Spores', code: 'KOH-FUNG', dataType: 'Text', referenceRange: 'Negative / Not Seen', resultEntryType: 'Microscopy', displayOrder: 1, isActive: true }
    ]
  },
  {
    id: 'lab-7',
    name: 'Serum Total IgE Allergy Level',
    code: 'LAB-IGE',
    category: 'Pathology',
    department: 'Immunopathology',
    specimen: 'Serum',
    container: 'Plain (Red Tube)',
    specimenTube: 'Plain (Red Tube)',
    method: 'Chemiluminescence Immunoassay (CLIA)',
    turnaroundTime: '8 Hours',
    turnaroundHours: 8,
    price: 850,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Fasting not required.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-ige-1', labTestId: 'lab-7', name: 'Total Serum IgE', code: 'IGE', dataType: 'Numeric', unit: 'IU/mL', referenceRange: '< 100 IU/mL', maleMin: 0, maleMax: 100, femaleMin: 0, femaleMax: 100, childMin: 0, childMax: 60, min: 0, max: 2000, decimalPrecision: 1, displayOrder: 1, isActive: true }
    ]
  },
  {
    id: 'lab-8',
    name: 'Blood Group & Rh Typing',
    code: 'LAB-BG',
    category: 'Hematology',
    department: 'Transfusion Medicine',
    specimen: 'Whole Blood',
    container: 'EDTA (Purple Tube)',
    specimenTube: 'EDTA (Purple Tube)',
    method: 'Agglutination Slide & Tube Method',
    turnaroundTime: '2 Hours',
    turnaroundHours: 2,
    price: 150,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Fasting not required.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-bg-1', labTestId: 'lab-8', name: 'ABO Blood Group', code: 'ABO', dataType: 'Select', optionsJson: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], displayOrder: 1, isActive: true },
      { id: 'p-bg-2', labTestId: 'lab-8', name: 'Rh Factor', code: 'RH', dataType: 'Select', optionsJson: ['Positive', 'Negative'], displayOrder: 2, isActive: true }
    ]
  },
  {
    id: 'lab-9',
    name: 'HbA1c & Glycated Hemoglobin',
    code: 'LAB-HBA1C',
    category: 'Biochemistry',
    department: 'Clinical Biochemistry',
    specimen: 'Whole Blood',
    container: 'EDTA (Purple Tube)',
    specimenTube: 'EDTA (Purple Tube)',
    method: 'HPLC Ion-Exchange Chromatography',
    turnaroundTime: '4 Hours',
    turnaroundHours: 4,
    price: 450,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Reflects 3-month average glucose. Fasting not required.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-hba-1', labTestId: 'lab-9', name: 'HbA1c Glycated Hemoglobin', code: 'HBA1C', dataType: 'Numeric', unit: '%', referenceRange: '4.0 - 5.6 % (Non-diabetic)', maleMin: 4.0, maleMax: 5.6, femaleMin: 4.0, femaleMax: 5.6, min: 3.0, max: 18.0, decimalPrecision: 1, displayOrder: 1, isActive: true },
      { id: 'p-hba-2', labTestId: 'lab-9', name: 'Estimated Average Glucose (eAG)', code: 'EAG', dataType: 'Numeric', unit: 'mg/dL', referenceRange: '< 114 mg/dL', maleMin: 68, maleMax: 114, femaleMin: 68, femaleMax: 114, min: 50, max: 500, decimalPrecision: 0, displayOrder: 2, isActive: true }
    ]
  },
  {
    id: 'lab-10',
    name: 'Urine Routine & Microscopic Culture',
    code: 'LAB-URINE',
    category: 'Pathology',
    department: 'Clinical Pathology',
    specimen: 'Urine',
    container: 'Urine Sterile Container',
    specimenTube: 'Urine Sterile Container',
    method: 'Automated Flow Cytometry & Microscopy',
    turnaroundTime: '3 Hours',
    turnaroundHours: 3,
    price: 250,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Mid-stream early morning clean catch sample.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-urn-1', labTestId: 'lab-10', name: 'Color', code: 'COL', dataType: 'Text', referenceRange: 'Pale Yellow', displayOrder: 1, isActive: true },
      { id: 'p-urn-2', labTestId: 'lab-10', name: 'Appearance', code: 'APP', dataType: 'Text', referenceRange: 'Clear', displayOrder: 2, isActive: true },
      { id: 'p-urn-3', labTestId: 'lab-10', name: 'pH', code: 'PH', dataType: 'Numeric', referenceRange: '5.0 - 7.5', maleMin: 5.0, maleMax: 7.5, femaleMin: 5.0, femaleMax: 7.5, decimalPrecision: 1, displayOrder: 3, isActive: true },
      { id: 'p-urn-4', labTestId: 'lab-10', name: 'Specific Gravity', code: 'SG', dataType: 'Numeric', referenceRange: '1.005 - 1.030', maleMin: 1.005, maleMax: 1.030, femaleMin: 1.005, femaleMax: 1.030, decimalPrecision: 3, displayOrder: 4, isActive: true },
      { id: 'p-urn-5', labTestId: 'lab-10', name: 'Urine Protein', code: 'PROT', dataType: 'Text', referenceRange: 'Nil / Negative', displayOrder: 5, isActive: true },
      { id: 'p-urn-6', labTestId: 'lab-10', name: 'Urine Glucose', code: 'GLU', dataType: 'Text', referenceRange: 'Nil / Negative', displayOrder: 6, isActive: true },
      { id: 'p-urn-7', labTestId: 'lab-10', name: 'Pus Cells (WBCs)', code: 'PUS', dataType: 'Numeric', unit: '/HPF', referenceRange: '0 - 5 /HPF', maleMin: 0, maleMax: 5, femaleMin: 0, femaleMax: 5, decimalPrecision: 0, displayOrder: 7, isActive: true },
      { id: 'p-urn-8', labTestId: 'lab-10', name: 'RBCs', code: 'RBC', dataType: 'Numeric', unit: '/HPF', referenceRange: '0 - 2 /HPF', maleMin: 0, maleMax: 2, femaleMin: 0, femaleMax: 2, decimalPrecision: 0, displayOrder: 8, isActive: true },
      { id: 'p-urn-9', labTestId: 'lab-10', name: 'Epithelial Cells', code: 'EPI', dataType: 'Numeric', unit: '/HPF', referenceRange: '1 - 4 /HPF', maleMin: 1, maleMax: 4, femaleMin: 1, femaleMax: 4, decimalPrecision: 0, displayOrder: 9, isActive: true },
      { id: 'p-urn-10', labTestId: 'lab-10', name: 'Crystals / Casts', code: 'CAST', dataType: 'Text', referenceRange: 'Absent', displayOrder: 10, isActive: true }
    ]
  },
  {
    id: 'lab-11',
    name: 'Thyroid Function Profile (T3, T4, TSH)',
    code: 'LAB-TFT',
    category: 'Biochemistry',
    department: 'Endocrinology & Biochemistry',
    specimen: 'Serum',
    container: 'Serum Gel (Yellow Tube)',
    specimenTube: 'Serum Gel (Yellow Tube)',
    method: 'Chemiluminescence Immunoassay (CLIA)',
    turnaroundTime: '6 Hours',
    turnaroundHours: 6,
    price: 550,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Morning sample preferred before taking thyroid medication.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-tft-1', labTestId: 'lab-11', name: 'Total Triiodothyronine (T3)', code: 'T3', dataType: 'Numeric', unit: 'ng/dL', referenceRange: '60 - 200 ng/dL', maleMin: 60, maleMax: 200, femaleMin: 60, femaleMax: 200, decimalPrecision: 1, displayOrder: 1, isActive: true },
      { id: 'p-tft-2', labTestId: 'lab-11', name: 'Total Thyroxine (T4)', code: 'T4', dataType: 'Numeric', unit: 'µg/dL', referenceRange: '4.5 - 12.0 µg/dL', maleMin: 4.5, maleMax: 12.0, femaleMin: 4.5, femaleMax: 12.0, decimalPrecision: 1, displayOrder: 2, isActive: true },
      { id: 'p-tft-3', labTestId: 'lab-11', name: 'TSH Ultra-Sensitive', code: 'TSH', dataType: 'Numeric', unit: 'µIU/mL', referenceRange: '0.35 - 4.94 µIU/mL', maleMin: 0.35, maleMax: 4.94, femaleMin: 0.35, femaleMax: 4.94, decimalPrecision: 2, displayOrder: 3, isActive: true }
    ]
  },
  {
    id: 'lab-12',
    name: 'Serum Electrolytes (Na, K, Cl)',
    code: 'LAB-LYTES',
    category: 'Biochemistry',
    department: 'Clinical Biochemistry',
    specimen: 'Serum',
    container: 'Serum Gel (Yellow Tube)',
    specimenTube: 'Serum Gel (Yellow Tube)',
    method: 'Ion Selective Electrode (ISE)',
    turnaroundTime: '2 Hours',
    turnaroundHours: 2,
    price: 450,
    isOrderable: true,
    requiresFasting: false,
    defaultPriority: 'Routine',
    instructions: 'Non-hemolyzed serum sample required.',
    clinicalIndicationRequired: false,
    doctorNotesAllowed: true,
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    parameters: [
      { id: 'p-lyt-1', labTestId: 'lab-12', name: 'Serum Sodium (Na+)', code: 'NA', dataType: 'Numeric', unit: 'mEq/L', referenceRange: '136 - 145 mEq/L', maleMin: 136, maleMax: 145, femaleMin: 136, femaleMax: 145, decimalPrecision: 0, displayOrder: 1, isActive: true },
      { id: 'p-lyt-2', labTestId: 'lab-12', name: 'Serum Potassium (K+)', code: 'K', dataType: 'Numeric', unit: 'mEq/L', referenceRange: '3.5 - 5.1 mEq/L', maleMin: 3.5, maleMax: 5.1, femaleMin: 3.5, femaleMax: 5.1, decimalPrecision: 1, displayOrder: 2, isActive: true },
      { id: 'p-lyt-3', labTestId: 'lab-12', name: 'Serum Chloride (Cl-)', code: 'CL', dataType: 'Numeric', unit: 'mEq/L', referenceRange: '98 - 107 mEq/L', maleMin: 98, maleMax: 107, femaleMin: 98, femaleMax: 107, decimalPrecision: 0, displayOrder: 3, isActive: true }
    ]
  }
];

export const INITIAL_LAB_ORDERS: LabOrder[] = [
  {
    id: 'ord-101',
    orderNumber: 'LAB-ORD-90214',
    patientId: 'p-1',
    patientName: 'Rahul Sharma',
    consultationId: 'C001-001-190926',
    doctorId: 'doc-1',
    doctorName: 'Dr. Raj Valaki',
    priority: 'Routine',
    clinicalNotes: 'Suspected acute dermatitis, evaluate total IgE and eosinophils',
    status: 'IN_PROGRESS',
    orderedAt: '2026-09-24T10:15:00.000Z',
    items: [
      {
        id: 'item-101-1',
        labOrderId: 'ord-101',
        labTestId: 'lab-1',
        testName: 'Complete Blood Count (CBC) with ESR',
        code: 'LAB-CBC',
        category: 'Hematology',
        specimen: 'Whole Blood',
        price: 350,
        status: 'SAMPLE_COLLECTED'
      },
      {
        id: 'item-101-2',
        labOrderId: 'ord-101',
        labTestId: 'lab-7',
        testName: 'Serum Total IgE Allergy Level',
        code: 'LAB-IGE',
        category: 'Pathology',
        specimen: 'Serum',
        price: 850,
        status: 'PROCESSING'
      }
    ]
  },
  {
    id: 'ord-102',
    orderNumber: 'LAB-ORD-90215',
    patientId: 'p-3',
    patientName: 'Mahesh Kumar',
    consultationId: 'C003-001-190926',
    doctorId: 'doc-1',
    doctorName: 'Dr. Raj Valaki',
    priority: 'Urgent',
    clinicalNotes: 'Pre-procedure clearance and glycemic assessment',
    status: 'ORDERED',
    orderedAt: '2026-09-25T09:30:00.000Z',
    items: [
      {
        id: 'item-102-1',
        labOrderId: 'ord-102',
        labTestId: 'lab-2',
        testName: 'Blood Sugar (Fasting Glucose)',
        code: 'LAB-BS',
        category: 'Biochemistry',
        specimen: 'Blood / Fluoride Plasma',
        price: 100,
        status: 'ORDERED'
      },
      {
        id: 'item-102-2',
        labOrderId: 'ord-102',
        labTestId: 'lab-3',
        testName: 'Liver Function Test (LFT)',
        code: 'LAB-LFT',
        category: 'Biochemistry',
        specimen: 'Serum',
        price: 600,
        status: 'ORDERED'
      }
    ]
  }
];

export const INITIAL_CONSENT_TEMPLATES: ConsentTemplate[] = [
  {
    id: 'cons-1',
    title: 'Informed Consent for Minor Surgical Excision & Biopsy',
    category: 'Surgery',
    language: 'English',
    content: 'I, [Patient Name], bearing MRD Number [MRD Number], hereby give full voluntary consent to [Doctor Name] and the clinical team at [Clinic Name] to perform [Procedure Name] on date [Date]. The risks, benefits, and alternative treatment options have been thoroughly explained to me.',
    variables: ['[Patient Name]', '[MRD Number]', '[Doctor Name]', '[Clinic Name]', '[Procedure Name]', '[Date]'],
    isActive: true,
    lastUpdated: '2026-09-01'
  },
  {
    id: 'cons-2',
    title: 'Dermatological Chemical Peel & Laser Consent',
    category: 'Dermatology',
    language: 'English',
    content: 'I, [Patient Name], confirm that I have disclosed all active allergies and topical medications. I consent to undergoing [Procedure Name] performed by [Doctor Name]. I understand temporary erythema, minor scaling, and transient hyperpigmentation may occur.',
    variables: ['[Patient Name]', '[Doctor Name]', '[Procedure Name]'],
    isActive: true,
    lastUpdated: '2026-08-20'
  },
  {
    id: 'cons-3',
    title: 'Joint Infiltration & Aspiration Consent (ગુજરાતી)',
    category: 'Orthopedics',
    language: 'Gujarati',
    content: 'હું, [Patient Name], [Doctor Name] દ્વારા કરવામાં આવતી [Procedure Name] પ્રક્રિયા માટે મારી સ્વેચ્છાએ મંજૂરી આપું છું. પ્રક્રિયાના જોખમો અને ફાયદા મને મારી માતૃભાષામાં સમજાવવામાં આવ્યા છે.',
    variables: ['[Patient Name]', '[Doctor Name]', '[Procedure Name]'],
    isActive: true,
    lastUpdated: '2026-09-05'
  }
];

export const INITIAL_EXPENSES: ClinicExpense[] = [
  {
    id: 'exp-1',
    title: 'Clinical Facility Premises Rent (September 2026)',
    category: 'Rent & Lease',
    amount: 65000,
    date: '2026-09-01',
    paymentMethod: 'BANK_TRANSFER',
    receiptNumber: 'REC-RENT-2609',
    approvedBy: 'Superadmin (Medical Director)',
    vendor: 'Ellis Bridge Commercial Estates LLP',
    gstNumber: '24AABCE1294K1Z0',
    taxAmount: 11700,
    status: 'PAID',
    notes: 'Premises Plot 42 Ellis Bridge Medical Enclave'
  },
  {
    id: 'exp-2',
    title: 'Bio-Medical Waste Incineration & Barcode Bag Clearance',
    category: 'Bio-Medical Waste',
    amount: 4500,
    date: '2026-09-05',
    paymentMethod: 'BANK_TRANSFER',
    receiptNumber: 'REC-BMW-4102',
    approvedBy: 'Amit Dave',
    vendor: 'Envirocare Bio Waste Solutions',
    gstNumber: '24AACCE8812D1Z9',
    taxAmount: 810,
    status: 'PAID',
    notes: 'Monthly PCB compliant incineration & manifest'
  },
  {
    id: 'exp-3',
    title: 'High-Speed Fiber Lease & HIPAA Cloud Backup Storage',
    category: 'IT & Utilities',
    amount: 3200,
    date: '2026-09-08',
    paymentMethod: 'UPI',
    receiptNumber: 'TXN-UPI-98210',
    approvedBy: 'Amit Dave',
    vendor: 'Airtel Enterprise Fiber & AWS Cloud',
    gstNumber: '24AAACA0102P1Z4',
    taxAmount: 576,
    status: 'PAID',
    notes: 'Airtel Dedicated 300Mbps + AWS HIPAA Vault'
  },
  {
    id: 'exp-4',
    title: 'Diagnostic Tubes, Needles, PPE & Phlebotomy Supplies',
    category: 'Medical Consumables',
    amount: 14800,
    date: '2026-09-12',
    paymentMethod: 'BANK_TRANSFER',
    receiptNumber: 'INV-SURG-8819',
    approvedBy: 'Superadmin (Medical Director)',
    vendor: 'Becton Dickinson India Pvt Ltd',
    gstNumber: '24AABCB3910M1Z2',
    taxAmount: 1776,
    status: 'PAID',
    notes: 'BD Vacutainer tubes, EDTA, butterfly needles'
  },
  {
    id: 'exp-5',
    title: 'Torrent Power Electricity Utility Bill (OPD & HVAC)',
    category: 'IT & Utilities',
    amount: 12400,
    date: '2026-09-15',
    paymentMethod: 'UPI',
    receiptNumber: 'TORRENT-77182',
    approvedBy: 'Amit Dave',
    vendor: 'Torrent Power Limited',
    gstNumber: '24AAACT2941H1Z6',
    taxAmount: 2232,
    status: 'PAID',
    notes: 'Meter #TP-4491-01 Commercial Medical Tariff'
  },
  {
    id: 'exp-6',
    title: 'Emergency Pharmacy & Crash Cart Drug Stock Refill',
    category: 'Pharmaceuticals & Stock',
    amount: 22500,
    date: '2026-09-16',
    paymentMethod: 'BANK_TRANSFER',
    receiptNumber: 'INV-ZYD-49102',
    approvedBy: 'Dr. Raj Valaki',
    vendor: 'Zydus Lifesciences Wholesale Depot',
    gstNumber: '24AAACZ4918L1Z1',
    taxAmount: 2700,
    status: 'PAID',
    notes: 'Adrenaline, Atropine, IV Saline, Paracetamol IV'
  },
  {
    id: 'exp-7',
    title: 'Fully Automated Biochemistry Reagent Packs & Controls',
    category: 'Diagnostic Reagents',
    amount: 18600,
    date: '2026-09-18',
    paymentMethod: 'BANK_TRANSFER',
    receiptNumber: 'INV-ROCHE-782',
    approvedBy: 'Superadmin (Medical Director)',
    vendor: 'Roche Diagnostics India',
    gstNumber: '24AAACR1049J1Z7',
    taxAmount: 2232,
    status: 'PAID',
    notes: 'Cobas c311 Lipid, LFT & KFT cartridges'
  },
  {
    id: 'exp-8',
    title: 'Sonosite Ultrasound Scanner Annual AMC & Calibration',
    category: 'Maintenance & Facility',
    amount: 16000,
    date: '2026-09-19',
    paymentMethod: 'CHEQUE',
    receiptNumber: 'CHQ-778901',
    approvedBy: 'Superadmin (Medical Director)',
    vendor: 'FUJIFILM Sonosite Service Desk',
    gstNumber: '24AAACF9021K1Z3',
    taxAmount: 2880,
    status: 'PAID',
    notes: 'Annual comprehensive preventive maintenance'
  },
  {
    id: 'exp-9',
    title: 'OT Linen Laundry & Microbicidal Sanitization Service',
    category: 'Housekeeping & Sanitation',
    amount: 6800,
    date: '2026-09-20',
    paymentMethod: 'CASH',
    receiptNumber: 'VCH-CSH-1049',
    approvedBy: 'Amit Dave',
    vendor: 'PureClean Hospital Laundry Solutions',
    gstNumber: '24AABCP4412B1Z8',
    taxAmount: 816,
    status: 'PAID',
    notes: 'Daily OT scrubs, bedsheets & sterile drapes'
  },
  {
    id: 'exp-10',
    title: 'BLS & ACLS Resuscitation Nursing Workshop Fee',
    category: 'Staff Welfare & Training',
    amount: 8500,
    date: '2026-09-21',
    paymentMethod: 'UPI',
    receiptNumber: 'TXN-UPI-55219',
    approvedBy: 'Dr. Anita Soni',
    vendor: 'Indian Resuscitation Council Federation',
    gstNumber: '24AAATI9012N1Z5',
    taxAmount: 0,
    status: 'PAID',
    notes: 'Certification for 6 staff nurses and triage techs'
  },
  {
    id: 'exp-11',
    title: 'Community Cardiac Screening Standee & Awareness Camp',
    category: 'Marketing & Outreach',
    amount: 5400,
    date: '2026-09-22',
    paymentMethod: 'CARD',
    receiptNumber: 'POS-CARD-9912',
    approvedBy: 'Amit Dave',
    vendor: 'Apex Digital Media & Print Graphics',
    gstNumber: '24AABCA8921P1Z4',
    taxAmount: 648,
    status: 'PAID',
    notes: 'World Heart Day preventive check-up standees'
  },
  {
    id: 'exp-12',
    title: 'Prescription Stationery, Thermal Paper & OPD Folders',
    category: 'Administrative & Sundry',
    amount: 3850,
    date: '2026-09-23',
    paymentMethod: 'CASH',
    receiptNumber: 'PETTY-CSH-302',
    approvedBy: 'Pooja Patel',
    vendor: 'Metro Medical Stationers',
    gstNumber: '24AABCM3391K1Z2',
    taxAmount: 462,
    status: 'PAID',
    notes: 'Prescription pads with NABL logo & receipt rolls'
  },
  {
    id: 'exp-13',
    title: 'Autoclave & Sterilizer Pressure Chamber Overhaul',
    category: 'Maintenance & Facility',
    amount: 9200,
    date: '2026-09-24',
    paymentMethod: 'BANK_TRANSFER',
    receiptNumber: 'INV-MTEK-4019',
    approvedBy: 'Superadmin (Medical Director)',
    vendor: 'Meditek Biomedical Engineers',
    gstNumber: '24AABCM9102E1Z5',
    taxAmount: 1656,
    status: 'PENDING',
    notes: 'Safety gasket replacement & vacuum leak test'
  },
  {
    id: 'exp-14',
    title: 'Sterile Surgical Gloves & Sutures Replenishment',
    category: 'Medical Consumables',
    amount: 11300,
    date: '2026-09-25',
    paymentMethod: 'BANK_TRANSFER',
    receiptNumber: 'INV-ETH-2910',
    approvedBy: 'Dr. Raj Valaki',
    vendor: 'Ethicon Johnson & Johnson',
    gstNumber: '24AAACE8821C1Z0',
    taxAmount: 1356,
    status: 'PENDING',
    notes: 'Vicryl 3-0, Prolene 4-0 sutures & powdered-free gloves'
  }
];

export const INITIAL_SECURITY_SESSIONS: SecuritySession[] = [
  { id: 'sec-1', userId: 'usr-1', userName: 'Dr. Raj Valaki', role: 'DOCTOR', deviceName: 'Apple iPad Pro (Consultation Cabin 1)', ipAddress: '192.168.10.101', location: 'Ahmedabad, Gujarat', riskScore: 8, loginTime: '19/09/2026, 08:30 AM', status: 'ACTIVE' },
  { id: 'sec-2', userId: 'usr-2', userName: 'Bhavna Desai', role: 'NURSING', deviceName: 'HP All-in-One (Triage Station)', ipAddress: '192.168.10.104', location: 'Ahmedabad, Gujarat', riskScore: 12, loginTime: '19/09/2026, 07:55 AM', status: 'ACTIVE' },
  { id: 'sec-3', userId: 'usr-3', userName: 'Suresh Shah', role: 'MEDICAL', deviceName: 'Dell Optiplex (Pharmacy POS Counter)', ipAddress: '192.168.10.108', location: 'Ahmedabad, Gujarat', riskScore: 5, loginTime: '19/09/2026, 08:02 AM', status: 'ACTIVE' },
  { id: 'sec-4', userId: 'usr-4', userName: 'Pooja Patel', role: 'RECEPTION', deviceName: 'Lenovo ThinkCentre (Front Desk 01)', ipAddress: '192.168.10.102', location: 'Ahmedabad, Gujarat', riskScore: 14, loginTime: '19/09/2026, 08:28 AM', status: 'ACTIVE' },
  { id: 'sec-5', userId: 'usr-ext', userName: 'External Node Request', role: 'RECEPTION', deviceName: 'Unknown Chrome / Linux', ipAddress: '185.220.101.5', location: 'Tor Exit Node (Frankfurt, DE)', riskScore: 94, loginTime: '19/09/2026, 11:15 AM', status: 'TERMINATED' }
];

export const INITIAL_SECURITY_EVENTS: SecurityEvent[] = [
  { id: 'ev-1', timestamp: '19/09/2026 11:15:20 AM', eventType: 'THREAT_BLOCKED', severity: 'CRITICAL', sourceIp: '185.220.101.5', description: 'Tor Exit Node anomalous API probing against /api/patients', actionTaken: 'Connection Dropped & IP Auto-Blacklisted' },
  { id: 'ev-2', timestamp: '19/09/2026 08:30:10 AM', eventType: 'AUTH_SUCCESS', severity: 'LOW', sourceIp: '192.168.10.101', description: 'Physician login Dr. Raj Valaki via Cabin 1 iPad (MFA OK)', actionTaken: 'Session Token Issued' },
  { id: 'ev-3', timestamp: '19/09/2026 08:02:45 AM', eventType: 'AUTH_SUCCESS', severity: 'LOW', sourceIp: '192.168.10.108', description: 'Dispensary login Suresh Shah via POS Counter (MFA OK)', actionTaken: 'Session Token Issued' },
  { id: 'ev-4', timestamp: '18/09/2026 06:00:00 PM', eventType: 'KEY_ROTATION', severity: 'MEDIUM', sourceIp: '127.0.0.1', description: 'Automated 30-day cryptographic JWT signing secret rotation', actionTaken: 'HMAC-SHA256 Re-keyed' },
  { id: 'ev-5', timestamp: '18/09/2026 02:40:12 PM', eventType: 'LOCK_PREEMPTION', severity: 'MEDIUM', sourceIp: '192.168.10.105', description: 'Admin released orphaned session lock on Case C004-001', actionTaken: 'Lock Transferred to Billing Desk' }
];

export const INITIAL_NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  { id: 'notif-1', title: 'Instant Appointment Confirmation', triggerEvent: 'APPOINTMENT_BOOKED', channel: 'BOTH', content: 'Dear [Patient Name], your OPD consultation with [Doctor Name] is confirmed at [Clinic Name] on [Appointment Date] at [Appointment Time]. Token: [Token]. View queue live: [Live Link]', isEnabled: true },
  { id: 'notif-2', title: '24-Hour Advance Appointment Reminder', triggerEvent: 'REMINDER_24H', channel: 'WHATSAPP', content: 'Reminder: Hello [Patient Name], you have an appointment with [Doctor Name] tomorrow at [Appointment Time]. Please carry your previous medical records and arrive 10 mins early.', isEnabled: true },
  { id: 'notif-3', title: 'Follow-Up Due Clinical Reminder', triggerEvent: 'FOLLOWUP_REMINDER', channel: 'WHATSAPP', content: 'Hello [Patient Name], your scheduled follow-up consultation with [Doctor Name] is due on [Follow-Up Date]. Reply to this message to reserve your slot.', isEnabled: true },
  { id: 'notif-4', title: 'Post-Consultation Google Review Request', triggerEvent: 'GOOGLE_REVIEW_REQUEST', channel: 'SMS', content: 'Thank you for visiting [Clinic Name]. How was your consultation with [Doctor Name]? Please take 30 seconds to rate us: https://g.page/r/medflow/review', isEnabled: true }
];

export const INITIAL_CLINIC_SETTINGS: ClinicSettings = {
  name: 'MedFlow Multispeciality Outpatient Clinic',
  address: 'Plot 42, Ellis Bridge Medical Enclave, Ahmedabad, Gujarat 380006',
  phone: '+91 79 4002 8800',
  email: 'contact@medflow.health',
  gstNumber: '24AAACM4982K1Z5',
  regNumber: 'CLINIC-GUJ-MED-2023-09',
  upiVpa: 'medflow.clinic@okaxis',
  merchantName: 'MedFlow Healthcare LLP',
  prescriptionLayout: {
    showHeader: true,
    showDoctorDetails: true,
    showPatientVitals: true,
    showDrugScheduleTable: true,
    showLabOrders: true,
    showSignatureBlock: true,
    topMarginMm: 35,
    bottomMarginMm: 25
  },
  consultationFee: 500,
  followUpFee: 300
};

export const INITIAL_HOLIDAYS: HolidaySchedule[] = [
  { id: 'hol-1', date: '2026-10-02', name: 'Gandhi Jayanti', isRecurringYearly: true },
  { id: 'hol-2', date: '2026-10-20', name: 'Diwali Festive Holiday', isRecurringYearly: false },
  { id: 'hol-3', date: '2026-10-21', name: 'New Year (Vikram Samvat)', isRecurringYearly: false },
  { id: 'hol-4', date: '2026-12-25', name: 'Christmas Day', isRecurringYearly: true }
];
