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

export const INITIAL_STAFF: StaffMember[] = [];

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [];

export const INITIAL_PROCEDURES: ProcedureMaster[] = [];

export const INITIAL_LAB_TESTS: LabTest[] = [];

export const INITIAL_LAB_ORDERS: LabOrder[] = [];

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

export const INITIAL_EXPENSES: ClinicExpense[] = [];

export const INITIAL_SECURITY_SESSIONS: SecuritySession[] = [];

export const INITIAL_SECURITY_EVENTS: SecurityEvent[] = [];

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

export const INITIAL_HOLIDAYS: HolidaySchedule[] = [];
