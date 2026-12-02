import type { Doctor, Patient, QueueEntry, BillRecord, Notification } from './types';

// ============================================================
// Clinical Master Catalogs (Preserved for Clinical Operations)
// ============================================================

export const DOCTORS: Doctor[] = [
  {
    id: 'doc-1',
    name: 'Dr. Raj Valaki',
    specialization: 'Dermatology & Cosmetology',
    initials: 'RV',
    avatarColor: 'linear-gradient(135deg,#6366F1,#818CF8)',
    room: 'Cabin 1 (Room 101)',
    email: 'raj.valaki@medflow.health',
    phone: '+91 98251 00001',
    qualification: 'MBBS, MD (Dermatology), DNB',
    registrationNumber: 'G-48291',
    consultationFee: 500,
    followUpFee: 300,
    emergencyFee: 800,
    teleconsultationFee: 450,
    followUpValidityDays: 7,
    slotDurationMins: 15,
    schedule: 'Mon–Sat: 09:00 AM – 01:00 PM & 04:00 PM – 08:00 PM',
    status: 'ACTIVE',
    totalConsultations: 0,
    rating: 5.0
  },
  {
    id: 'doc-arvind',
    name: 'Dr. Arvind Shah',
    specialization: 'Consulting Physician & Clinical Specialist',
    initials: 'AS',
    avatarColor: 'linear-gradient(135deg,#0284C7,#0369A1)',
    room: 'Cabin 2 (Room 102)',
    email: 'doctor@medflow.health',
    phone: '+91 98251 00007',
    qualification: 'MBBS, MD (Medicine), FCCP',
    registrationNumber: 'G-38910',
    consultationFee: 500,
    followUpFee: 300,
    emergencyFee: 1000,
    teleconsultationFee: 500,
    followUpValidityDays: 7,
    slotDurationMins: 15,
    schedule: 'Mon–Sat: 09:30 AM – 01:30 PM & 04:30 PM – 08:30 PM',
    status: 'ACTIVE',
    totalConsultations: 0,
    rating: 5.0
  }
];

export const PATIENTS: Patient[] = [];

export const QUEUE_ENTRIES: QueueEntry[] = [];

export const BILLS: BillRecord[] = [];

export const NOTIFICATIONS: Notification[] = [];

