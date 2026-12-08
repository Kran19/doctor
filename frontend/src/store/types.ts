// ============================================================
// Types
// ============================================================

import type { WeeklySchedule } from '@/lib/doctorSchedule';

export type Gender = 'M' | 'F' | 'Other';
export type QueueStatus = 'WAITING' | 'CALLING' | 'IN_SESSION' | 'ON_HOLD' | 'BILLING_PENDING' | 'COMPLETED' | 'CANCELLED' | 'MISSED';
export type BillingStatus = 'PAID' | 'PARTIAL' | 'PENDING' | 'FOC';
export type PaymentMode = 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'INSURANCE';
export type VisitType = 'Consultation' | 'Follow-Up' | 'Procedure' | 'Emergency' | 'MR Visit';
export type AppointmentStatus = 'SCHEDULED' | 'ARRIVED' | 'COMPLETED' | 'CANCELLED' | 'MISSED' | 'RESCHEDULED';

export interface SSEEvent {
  type: 'CHECK_IN' | 'STATUS_CHANGED' | 'SESSION_STARTED' | 'SESSION_ENDED' | 'CASE_LOCKED' | 'CASE_UNLOCKED' | 'PAYMENT_RECEIVED' | 'ON_HOLD';
  id?: string;
  caseId?: string;
  token?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  room?: string;
  status?: QueueStatus;
  nextStage?: string;
  lockedByRole?: string;
  timestamp: number;
}

export interface Patient {
  id: string;
  mrdNumber: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  mobile: string;
  alternateMobile?: string;
  dob?: string;
  age: number;
  ageMonths: number;
  ageDays: number;
  gender: Gender;
  language: 'English' | 'Gujarati' | 'Hindi';
  bloodGroup?: string;
  city?: string;
  state?: string;
  pincode?: string;
  address?: string;
  email?: string;
  emergencyContact?: string;
  maritalStatus?: string;
  occupation?: string;
  allergies?: string;
  category?: string;
  tags?: string[];
  specialNotes?: string[];
  isFoc?: boolean;
  createdAt: string;
  lastVisit?: string;
  isNew?: boolean;
}

export interface Doctor {
  id: string;
  name: string;
  specialization: string;
  initials: string;
  avatarColor: string;
  room: string;
  email?: string;
  phone?: string;
  qualification?: string;
  registrationNumber?: string;
  consultationFee?: number;
  followUpFee?: number;
  emergencyFee?: number;
  teleconsultationFee?: number;
  followUpValidityDays?: number;
  slotDurationMins?: number;
  schedule?: string;
  weeklySchedule?: WeeklySchedule;
  status?: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';
  totalConsultations?: number;
  rating?: number;
}

export interface QueueEntry {
  id: string;
  caseNumber: string;
  tokenDisplay: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  visitType: VisitType;
  priority?: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  appointmentTime: string;
  checkInTime?: string;
  age: number;
  gender: Gender;
  city: string;
  billingStatus: BillingStatus;
  status: QueueStatus;
  stage?: 'NURSING' | 'DOCTOR' | 'PHARMACY' | 'BILLING' | 'COMPLETED';
  bookingChannel?: 'ONLINE' | 'WALK_IN';
  arrivalStatus?: 'NOT_ARRIVED' | 'ARRIVED';
  consultationStatus?: 'NOT_STARTED' | 'IN_PROGRESS' | 'FINALIZED';
  overallVisitStatus?: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  vitalsRecorded: boolean;
  complaintsRecorded: boolean;
  closedAt?: string;
  complaints?: string[];
  complaintNotes?: string;
  isMR?: boolean;
  mrCompany?: string;
  isNew?: boolean;
  isFoc?: boolean;
  onHoldReason?: string;
  labReady?: boolean;
  callCount?: number;
  vitals?: {
    height?: number;
    weight?: number;
    bmi?: number;
    temperature: number;
    pulse: number;
    bloodPressure: string;
    spo2: number;
    recordedAt?: string;
    recordedBy?: string;
  };
  consultationFee?: number;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  date: string;
  time: string;
  visitType: VisitType;
  status: AppointmentStatus;
  bookingChannel?: 'ONLINE' | 'WALK_IN';
  remarks?: string;
  sourceEncounterId?: string;
}

export interface BillRecord {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  doctorName: string;
  date: string;
  netAmount: number;
  collectedAmount: number;
  balance: number;
  status: BillingStatus;
  paymentMode?: PaymentMode;
  items: BillItem[];
  encounterId?: string;
  lifecycle?: 'DRAFT' | 'FINALIZED';
  discountAmount?: number;
  focAdjustment?: number;
  finalizedAt?: string;
  dischargedAt?: string;
  clinicSnapshot?: any;
  patientSnapshot?: any;
  notes?: string;
}

export interface BillItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  discount: number;
  total: number;
  sourceType?: string;
  sourceId?: string;
  taxableAmount?: number;
  tax?: number;
  hsnSac?: string;
}

export interface Notification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'danger';
  message: string;
  timestamp: string;
  read: boolean;
}

export interface LabDocument {
  id: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  title: string;
  category: 'Blood Test' | 'Radiology' | 'Pathology' | 'Prescription' | 'Insurance';
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  status: 'Attached to EHR' | 'Pending Doctor Review' | 'Processing';
  doctorName: string;
}

export interface ClinicalRecord {
  id: string;
  patientId: string;
  date: string;
  doctorName: string;
  department: string;
  chiefComplaint: string;
  diagnosis: string;
  vitals: { bp: string; pulse: string; temp: string; weight: string; spo2: string };
  prescription: { medicine: string; dosage: string; duration: string; instructions: string }[];
  followUpDate?: string;
}

