import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { patientApi, queueApi, billingApi, consultationApi, vitalsApi } from '@/services/apiClient';
import { safeLocalStorage, safeSaveProceduresCache, CURRENT_TAB_ID, safeStorage, notifyTabSync, playChimeTone } from './storage';
import type {
  Gender, QueueStatus, BillingStatus, PaymentMode, VisitType, AppointmentStatus, SSEEvent,
  Patient, Doctor, QueueEntry, Appointment, BillRecord, BillItem, Notification, LabDocument, ClinicalRecord
} from './types';
import { DOCTORS, PATIENTS, QUEUE_ENTRIES, BILLS, NOTIFICATIONS } from './seedData';
import {
  INITIAL_STAFF, INITIAL_ATTENDANCE, INITIAL_PROCEDURES, INITIAL_LAB_TESTS, INITIAL_LAB_ORDERS,
  INITIAL_CONSENT_TEMPLATES, INITIAL_EXPENSES, INITIAL_SECURITY_SESSIONS, INITIAL_SECURITY_EVENTS,
  INITIAL_NOTIFICATION_TEMPLATES, INITIAL_CLINIC_SETTINGS, INITIAL_HOLIDAYS
} from './adminSeedData';
import type {
  StaffMember, AttendanceRecord, ProcedureMaster, LabTestParameter, LabTest, LabTestMaster,
  LabOrderItem, LabOrder, ConsentTemplate, ExpenseCategory, ClinicExpense, SecuritySession,
  SecurityEvent, NotificationTemplate, ClinicSettings, HolidaySchedule
} from './adminSeedData';

export * from './storage';
export * from './types';
export * from './seedData';
export * from './adminSeedData';

// ============================================================
// Patient Store
// ============================================================

interface PatientState {
  patients: Patient[];
  searchResults: Patient[];
  selectedPatient: Patient | null;
  nextMrd: string;
  searchQuery: string;
  addPatient: (patient: Omit<Patient, 'id' | 'mrdNumber' | 'createdAt'>) => Patient;
  updatePatient: (id: string, data: Partial<Patient>) => void;
  setSelectedPatient: (patient: Patient | null) => void;
  searchPatients: (query: string) => void;
  getPatientById: (id: string) => Patient | undefined;
}

const computeNextMrd = (patientsList: Patient[]): string => {
  let maxSeq = 0;
  for (const p of patientsList || []) {
    const parts = (p.mrdNumber || '').split('-');
    if (parts.length >= 3) {
      const seq = parseInt(parts[2], 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `MRD-2026-${String(maxSeq + 1).padStart(4, '0')}`;
};

export const usePatientStore = create<PatientState>()(
  persist(
    (set, get) => ({
      patients: PATIENTS,
      searchResults: PATIENTS,
      selectedPatient: null,
      nextMrd: computeNextMrd(PATIENTS),
      searchQuery: '',
      addPatient: (data) => {
        const existingList = get().patients?.length ? get().patients : PATIENTS;
        const currentMrd = computeNextMrd(existingList);
        const newPatient: Patient = {
          ...data,
          id: `pat-${Date.now()}`,
          mrdNumber: currentMrd,
          createdAt: new Date().toISOString().split('T')[0],
        };
        set(s => {
          const updated = [newPatient, ...s.patients];
          return {
            patients: updated,
            searchResults: updated,
            nextMrd: computeNextMrd(updated)
          };
        });
        notifyTabSync('doctor-patients');

        // Async PostgreSQL persistence via backend REST API
        try {
          patientApi.create({
            id: newPatient.id,
            mrd_number: newPatient.mrdNumber,
            name: `${newPatient.firstName || ''} ${newPatient.lastName || ''}`.trim() || newPatient.firstName || 'Patient',
            first_name: newPatient.firstName,
            last_name: newPatient.lastName,
            age: newPatient.age,
            gender: newPatient.gender,
            phone: newPatient.mobile || '',
            email: newPatient.email,
            blood_group: newPatient.bloodGroup,
            address: newPatient.address,
            city: newPatient.city,
            state: newPatient.state,
            pincode: newPatient.pincode,
            emergency_contact_name: newPatient.emergencyContact || '',
            emergency_contact_phone: newPatient.emergencyContact || '',
            allergies: newPatient.allergies ? [newPatient.allergies] : [],
            chronic_conditions: [],
            special_notes: newPatient.specialNotes || [],
          }).catch(err => console.warn('[BackendSync] addPatient async push:', err.message));
        } catch {}

        return newPatient;
      },
      updatePatient: (id, data) => {
        set(s => ({
          patients: s.patients.map(p => p.id === id ? { ...p, ...data } : p),
          searchResults: s.searchResults.map(p => p.id === id ? { ...p, ...data } : p),
          selectedPatient: s.selectedPatient?.id === id ? { ...s.selectedPatient, ...data } : s.selectedPatient
        }));
        notifyTabSync('doctor-patients');

        // Async PostgreSQL persistence via backend REST API
        try {
          patientApi.update(id, data).catch(err => console.warn('[BackendSync] updatePatient async push:', err.message));
        } catch {}
      },
      setSelectedPatient: (patient) => set({ selectedPatient: patient }),
      searchPatients: (query) => {
        const q = query.toLowerCase();
        set({
          searchQuery: query,
          searchResults: query.length === 0
            ? get().patients
            : get().patients.filter(p =>
              p.firstName.toLowerCase().includes(q) ||
              p.lastName.toLowerCase().includes(q) ||
              p.mrdNumber.toLowerCase().includes(q) ||
              p.mobile.includes(q)
            )
        });
      },
      getPatientById: (id) => {
        const found = (get().patients || []).find(p => p.id === id) || PATIENTS.find(p => p.id === id);
        if (found) return found;
        if (id === 'pat-1789991704297') {
          return {
            id: 'pat-1789991704297',
            mrdNumber: 'MRD-2026-0003',
            firstName: 'dionesh',
            middleName: 'dionesh',
            lastName: 'dionesh',
            mobile: '8594897487',
            email: 'essassets@gmail.com',
            age: 0,
            ageMonths: 0,
            ageDays: 0,
            gender: 'M',
            language: 'English',
            bloodGroup: 'B+',
            city: 'Surat',
            state: 'Gujarat',
            address: 'Ring Road, Surat',
            maritalStatus: 'Single',
            occupation: 'Engineer',
            allergies: 'None Reported',
            createdAt: '2026-09-22',
            isNew: true
          };
        }
        if (id === 'd31bf791-c69d-4411-90be-6a0cba820ec6') {
          return {
            id: 'd31bf791-c69d-4411-90be-6a0cba820ec6',
            mrdNumber: 'MRD-2026-0021',
            firstName: 'harshad',
            middleName: '',
            lastName: 'harshad',
            mobile: '9888888888',
            age: 0,
            ageMonths: 0,
            ageDays: 0,
            gender: 'M',
            language: 'Gujarati',
            bloodGroup: '',
            city: '',
            state: 'Gujarat',
            address: '',
            emergencyContact: '',
            maritalStatus: '',
            occupation: '',
            allergies: 'No Known Allergies',
            category: 'Regular',
            tags: [],
            createdAt: '2026-09-21',
            lastVisit: '2026-09-26',
            isNew: false
          };
        }
        return undefined;
      },
    }),
    {
      name: 'doctor-patients',
      storage: safeStorage,
      partialize: (s) => ({
        patients: s.patients,
        nextMrd: s.nextMrd,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (!state.patients || state.patients.length === 0) {
            state.patients = PATIENTS;
          } else {
            state.patients = state.patients.map((p: any) => {
              if (p.firstName && p.mrdNumber) return p;
              const fullName = (p.name || `${p.first_name || p.firstName || ''} ${p.last_name || p.lastName || ''}`).trim();
              const parts = fullName.split(/\s+/);
              return {
                ...p,
                mrdNumber: p.mrdNumber || p.mrd_number || `MRD-${p.id}`,
                firstName: p.firstName || p.first_name || parts[0] || 'Patient',
                lastName: p.lastName ?? p.last_name ?? (parts.length > 1 ? parts.slice(1).join(' ') : ''),
                mobile: p.mobile || p.phone || '',
                age: Number(p.age) || 30,
                ageMonths: Number(p.ageMonths) || 0,
                ageDays: Number(p.ageDays) || 0,
                gender: (p.gender === 'M' || p.gender === 'F' || p.gender === 'Other') ? p.gender : 'M',
                language: p.language || 'English',
                bloodGroup: p.bloodGroup || p.blood_group || '',
                allergies: Array.isArray(p.allergies) ? p.allergies.join(', ') : (p.allergies || ''),
                createdAt: p.createdAt || p.created_at || new Date().toISOString().split('T')[0],
              };
            });
          }
          state.searchResults = state.patients;
          state.nextMrd = computeNextMrd(state.patients);
        }
      }
    }
  )
);

// ============================================================
// Queue Store
// ============================================================

interface QueueState {
  queue: QueueEntry[];
  doctors: Doctor[];
  callingEntry: QueueEntry | null;
  lastEvent: SSEEvent | null;
  emitEvent: (event: Omit<SSEEvent, 'timestamp'>) => void;
  updateStatus: (id: string, status: QueueStatus) => void;
  addToQueue: (entry: Omit<QueueEntry, 'id'>) => QueueEntry;
  updateVitals: (id: string, vitals: boolean) => void;
  updateComplaints: (id: string, complaints: boolean) => void;
  updateQueueEntry: (id: string, data: Partial<QueueEntry>) => void;
  putOnHold: (id: string, reason?: string) => void;
  resumeFromHold: (id: string) => void;
  endSessionAndSendToBilling: (caseNumber: string, nextStage?: string) => void;
  completeCheckout: (id: string) => void;
  cancelEntry: (id: string, reason: string) => void;
  setCallingEntry: (entry: QueueEntry | null) => void;
}

export const useQueueStore = create<QueueState>()(
  persist(
    (set, get) => ({
      queue: QUEUE_ENTRIES,
      doctors: DOCTORS,
      callingEntry: QUEUE_ENTRIES.find(q => q.status === 'CALLING') || null,
      lastEvent: null,
      emitEvent: (event) => set({ lastEvent: { ...event, timestamp: Date.now() } }),
      updateStatus: (id, status) => {
        let lastEv: SSEEvent | null = null;
        set(s => {
          const entry = s.queue.find(q => q.id === id);
          const doc = s.doctors.find(d => d.id === entry?.doctorId) || s.doctors.find(d => d.name === entry?.doctorName);

          // Invariant: Only one patient can be in CALLING state for this doctor
          const updatedQueue = s.queue.map(q => {
            if (q.id === id) {
              return {
                ...q,
                status,
                callCount: status === 'CALLING' ? (q.callCount || 0) + 1 : q.callCount
              };
            }
            if (status === 'CALLING' && q.status === 'CALLING' && q.doctorId === entry?.doctorId) {
              return { ...q, status: 'WAITING' as QueueStatus };
            }
            return q;
          });

          const callingTarget = status === 'CALLING'
            ? (updatedQueue.find(q => q.id === id) || null)
            : (s.callingEntry?.id === id ? null : s.callingEntry);

          lastEv = {
            type: 'STATUS_CHANGED',
            id,
            token: entry?.tokenDisplay,
            patientName: entry?.patientName,
            doctorId: entry?.doctorId,
            doctorName: entry?.doctorName,
            room: doc?.room || 'Consultation Room 1',
            status,
            timestamp: Date.now()
          };

          return {
            queue: updatedQueue,
            callingEntry: callingTarget,
            lastEvent: lastEv
          };
        });
        notifyTabSync('doctor-queue', lastEv);

        // Async PostgreSQL persistence via backend REST API
        try {
          queueApi.updateStatus(id, status).catch(err => console.warn('[BackendSync] queue updateStatus async push:', err.message));
        } catch {}
      },
      addToQueue: (entry) => {
        const newEntry: QueueEntry = { ...entry, id: `q-${Date.now()}` };
        set(s => ({
          queue: [...s.queue, newEntry],
          lastEvent: {
            type: 'CHECK_IN',
            id: newEntry.id,
            token: newEntry.tokenDisplay,
            patientName: newEntry.patientName,
            status: newEntry.status,
            timestamp: Date.now()
          }
        }));
        notifyTabSync('doctor-queue');

        // Async PostgreSQL persistence via backend REST API
        try {
          queueApi.checkIn({
            id: newEntry.id,
            token_number: newEntry.tokenDisplay || (newEntry as any).tokenNumber,
            case_id: newEntry.caseNumber || (newEntry as any).caseId,
            patient_id: newEntry.patientId,
            doctor_id: newEntry.doctorId,
            doctor_name: newEntry.doctorName,
            doctor_cabin: (newEntry as any).doctorCabin || 'Cabin 1',
            priority: newEntry.priority,
            status: newEntry.status,
            visit_type: newEntry.visitType,
            vitals_recorded: newEntry.vitalsRecorded || false,
          }).catch(err => console.warn('[BackendSync] queue checkIn async push:', err.message));
        } catch {}

        return newEntry;
      },
      updateVitals: (id, vitals) => {
        set(s => ({ queue: s.queue.map(q => q.id === id ? { ...q, vitalsRecorded: vitals } : q) }));
        notifyTabSync('doctor-queue');
      },
      updateComplaints: (id, complaints) => {
        set(s => ({ queue: s.queue.map(q => q.id === id ? { ...q, complaintsRecorded: complaints } : q) }));
        notifyTabSync('doctor-queue');
      },
      updateQueueEntry: (id, data) => {
        set(s => ({ queue: s.queue.map(q => q.id === id ? { ...q, ...data } : q) }));
        notifyTabSync('doctor-queue');
      },
      putOnHold: (id, reason) => {
        set(s => {
          const entry = s.queue.find(q => q.id === id);
          return {
            queue: s.queue.map(q => q.id === id ? {
              ...q,
              status: 'ON_HOLD' as QueueStatus,
              onHoldReason: reason || 'Awaiting Diagnostics / Lab Results'
            } : q),
            lastEvent: {
              type: 'ON_HOLD',
              id,
              token: entry?.tokenDisplay,
              patientName: entry?.patientName,
              status: 'ON_HOLD',
              timestamp: Date.now()
            }
          };
        });
        notifyTabSync('doctor-queue');
      },
      resumeFromHold: (id) => {
        set(s => {
          const entry = s.queue.find(q => q.id === id);
          return {
            queue: s.queue.map(q => q.id === id ? {
              ...q,
              status: 'IN_SESSION' as QueueStatus
            } : q),
            lastEvent: {
              type: 'SESSION_STARTED',
              id,
              token: entry?.tokenDisplay,
              patientName: entry?.patientName,
              status: 'IN_SESSION',
              timestamp: Date.now()
            }
          };
        });
        notifyTabSync('doctor-queue');
      },
      endSessionAndSendToBilling: (caseNumber, nextStage = 'BILLING') => {
        let lastEv: SSEEvent | null = null;
        set(s => {
          const entry = s.queue.find(q => q.caseNumber === caseNumber);
          const targetStatus: QueueStatus = (nextStage === 'BILLING' || nextStage === 'PHARMACY') ? 'BILLING_PENDING' : 'COMPLETED';
          const stageVal = nextStage === 'PHARMACY' ? 'PHARMACY' : (nextStage === 'BILLING' ? 'BILLING' : 'COMPLETED');
          lastEv = {
            type: 'SESSION_ENDED',
            caseId: caseNumber,
            token: entry?.tokenDisplay,
            patientName: entry?.patientName,
            status: targetStatus,
            nextStage,
            timestamp: Date.now()
          };
          return {
            queue: s.queue.map(q => q.caseNumber === caseNumber ? {
              ...q,
              status: targetStatus,
              stage: stageVal
            } : q),
            lastEvent: lastEv
          };
        });
        notifyTabSync('doctor-queue', lastEv);
      },
      completeCheckout: (id) => {
        set(s => ({
          queue: s.queue.map(q => q.id === id ? { ...q, status: 'COMPLETED' as QueueStatus, billingStatus: 'PAID', stage: 'COMPLETED' } : q),
          lastEvent: {
            type: 'PAYMENT_RECEIVED',
            id,
            status: 'COMPLETED',
            timestamp: Date.now()
          }
        }));
        notifyTabSync('doctor-queue');
      },
      cancelEntry: (id, _reason) => {
        set(s => ({ queue: s.queue.map(q => q.id === id ? { ...q, status: 'CANCELLED' } : q) }));
        notifyTabSync('doctor-queue');
      },
      setCallingEntry: (entry) => set({ callingEntry: entry }),
    }),
    {
      name: 'doctor-queue',
      storage: safeStorage,
      partialize: (s) => ({
        queue: s.queue,
        callingEntry: s.callingEntry,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (!state.queue || state.queue.length === 0) {
            state.queue = QUEUE_ENTRIES;
          } else {
            // Normalize any legacy/backend-synced entries missing caseNumber or tokenDisplay
            state.queue = state.queue.map((q: any) => {
              const tokenDisplay = q.tokenDisplay || q.token_number || q.tokenNumber || `T-${String(q.id || '').slice(-3)}`;
              const caseNumber = q.caseNumber || q.case_id || q.caseId || `${tokenDisplay}-${q.id}`;
              return {
                ...q,
                tokenDisplay,
                caseNumber,
              };
            });
            if (!state.queue.some(q => q.caseNumber === 'C001-002-270926' || q.patientName?.toUpperCase() === 'KALP SHAH')) {
              const kalpEntry = QUEUE_ENTRIES.find(q => q.id === 'q-kalp');
              if (kalpEntry) state.queue = [kalpEntry, ...state.queue];
            }
          }
          if (state.callingEntry) {
            const ce: any = state.callingEntry;
            const tokenDisplay = ce.tokenDisplay || ce.token_number || ce.tokenNumber || `T-${String(ce.id || '').slice(-3)}`;
            const caseNumber = ce.caseNumber || ce.case_id || ce.caseId || `${tokenDisplay}-${ce.id}`;
            state.callingEntry = { ...ce, tokenDisplay, caseNumber };
          }
        }
      }
    }
  )
);

// ============================================================
// Appointment Store
// ============================================================

const APPOINTMENTS: Appointment[] = [
  { id: 'apt-1', patientId: 'pat-2', patientName: 'Anita Sharma', doctorId: 'doc-2', doctorName: 'Dr. Anita Soni', date: '2026-09-19', time: '11:30', visitType: 'Follow-Up', status: 'SCHEDULED' },
  { id: 'apt-2', patientId: 'pat-4', patientName: 'Amit Shah', doctorId: 'doc-3', doctorName: 'Dr. Priya Mehta', date: '2026-09-19', time: '11:00', visitType: 'Consultation', status: 'ARRIVED' },
  { id: 'apt-3', patientId: 'pat-8', patientName: 'Deepak Trivedi', doctorId: 'doc-4', doctorName: 'Dr. Suresh Kumar', date: '2026-09-19', time: '12:00', visitType: 'Procedure', status: 'SCHEDULED' },
  { id: 'apt-4', patientId: 'pat-3', patientName: 'Rekha Patel', doctorId: 'doc-1', doctorName: 'Dr. Raj Valaki', date: '2026-09-20', time: '09:30', visitType: 'Consultation', status: 'SCHEDULED' },
  { id: 'apt-5', patientId: 'pat-6', patientName: 'Rahul Sharma', doctorId: 'doc-1', doctorName: 'Dr. Raj Valaki', date: '2026-09-20', time: '10:00', visitType: 'Follow-Up', status: 'SCHEDULED' },
];

const SLOTS = ['09:00', '09:15', '09:30', '09:45', '10:00', '10:15', '10:30', '10:45', '11:00', '11:15', '11:30', '11:45', '14:00', '14:15', '14:30', '14:45', '15:00', '15:15', '15:30', '16:00', '16:30', '17:00'];

interface AppointmentState {
  appointments: Appointment[];
  availableSlots: string[];
  addAppointment: (apt: Omit<Appointment, 'id'>) => void;
  updateAppointment: (id: string, data: Partial<Appointment>) => void;
  cancelAppointment: (id: string, reason: string) => void;
  getAvailableSlots: (doctorId: string, date: string) => string[];
}

export const useAppointmentStore = create<AppointmentState>()(
  persist(
    (set, get) => ({
      appointments: APPOINTMENTS,
      availableSlots: SLOTS,
      addAppointment: (apt) => {
        set(s => ({ appointments: [...s.appointments, { ...apt, id: `apt-${Date.now()}` }] }));
        notifyTabSync('doctor-appointments');
      },
      updateAppointment: (id, data) => {
        set(s => ({ appointments: s.appointments.map(a => a.id === id ? { ...a, ...data } : a) }));
        notifyTabSync('doctor-appointments');
      },
      cancelAppointment: (id, _reason) => {
        set(s => ({ appointments: s.appointments.map(a => a.id === id ? { ...a, status: 'CANCELLED' } : a) }));
        notifyTabSync('doctor-appointments');
      },
      getAvailableSlots: (doctorId, date) => {
        try {
          const leaves = useDoctorLeaveStore.getState()?.leaves;
          if (leaves) {
            const onLeave = leaves.some(
              l => l.doctorId === doctorId && l.status === 'APPROVED' && date >= l.startDate && date <= l.endDate
            );
            if (onLeave) return [];
          }
        } catch {
          // Fallback
        }

        const booked = get().appointments
          .filter(a => a.doctorId === doctorId && a.date === date && a.status !== 'CANCELLED')
          .map(a => a.time);
        return SLOTS.filter(s => !booked.includes(s));
      },
    }),
    {
      name: 'doctor-appointments',
      storage: safeStorage,
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (!state.appointments || state.appointments.length === 0) {
            state.appointments = APPOINTMENTS;
          }
        }
      }
    }
  )
);

// ============================================================
// Doctor Store
// ============================================================

export interface DoctorState {
  doctors: Doctor[];
  addDoctor: (doctor: Omit<Doctor, 'id' | 'initials' | 'avatarColor'>) => Doctor;
  updateDoctor: (id: string, updates: Partial<Doctor>) => void;
  updateConsultationFee: (id: string, fees: { consultationFee: number; followUpFee?: number; emergencyFee?: number; teleconsultationFee?: number; followUpValidityDays?: number }) => void;
  toggleDoctorStatus: (id: string) => void;
  deleteDoctor: (id: string) => void;
  getDoctorById: (id: string) => Doctor | undefined;
  getDoctorFee: (doctorId: string, visitType?: string) => number;
}

export const useDoctorStore = create<DoctorState>()(
  persist(
    (set, get) => ({
      doctors: DOCTORS,
      addDoctor: (data) => {
        const initials = data.name
          .replace(/^Dr\.\s*/i, '')
          .split(' ')
          .map(p => p[0])
          .join('')
          .toUpperCase()
          .slice(0, 2) || 'DR';
        const colors = [
          'linear-gradient(135deg,#6366F1,#818CF8)',
          'linear-gradient(135deg,#10B981,#34D399)',
          'linear-gradient(135deg,#F59E0B,#FCD34D)',
          'linear-gradient(135deg,#EF4444,#FB7185)',
          'linear-gradient(135deg,#8B5CF6,#A78BFA)',
          'linear-gradient(135deg,#EC4899,#F472B6)'
        ];
        const newDoctor: Doctor = {
          ...data,
          id: `doc-${Date.now()}`,
          initials,
          avatarColor: colors[get().doctors.length % colors.length],
          status: data.status || 'ACTIVE',
          totalConsultations: 0,
          rating: 5.0
        };
        set(s => ({ doctors: [newDoctor, ...s.doctors] }));
        notifyTabSync('doctor-directory');
        return newDoctor;
      },
      updateDoctor: (id, updates) => {
        set(s => ({
          doctors: s.doctors.map(d => d.id === id ? { ...d, ...updates } : d)
        }));
        notifyTabSync('doctor-directory');
      },
      updateConsultationFee: (id, fees) => {
        set(s => ({
          doctors: s.doctors.map(d => d.id === id ? { ...d, ...fees } : d)
        }));
        notifyTabSync('doctor-directory');
      },
      toggleDoctorStatus: (id) => {
        set(s => ({
          doctors: s.doctors.map(d => {
            if (d.id === id) {
              const nextStatus = d.status === 'ACTIVE' ? 'ON_LEAVE' : 'ACTIVE';
              return { ...d, status: nextStatus };
            }
            return d;
          })
        }));
        notifyTabSync('doctor-directory');
      },
      deleteDoctor: (id) => {
        set(s => ({ doctors: s.doctors.filter(d => d.id !== id) }));
        notifyTabSync('doctor-directory');
      },
      getDoctorById: (id) => {
        return get().doctors.find(d => d.id === id || d.name.toLowerCase() === id.toLowerCase());
      },
      getDoctorFee: (doctorId, visitType) => {
        const doc = get().doctors.find(d => d.id === doctorId || d.name.toLowerCase() === doctorId.toLowerCase());
        if (!doc) return 500;
        if (visitType === 'Follow-Up') return doc.followUpFee ?? 300;
        if (visitType === 'Emergency') return doc.emergencyFee ?? 800;
        if (visitType === 'Teleconsultation' || visitType === 'Video') return doc.teleconsultationFee ?? doc.consultationFee ?? 500;
        return doc.consultationFee ?? 500;
      }
    }),
    {
      name: 'doctor-directory',
      storage: safeStorage,
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (!state.doctors || state.doctors.length === 0) {
            state.doctors = DOCTORS;
          }
        }
      }
    }
  )
);

// ============================================================
// Billing Store
// ============================================================

interface BillingState {
  bills: BillRecord[];
  payments: any[];
  audit: any[];
  addBill: (bill: Omit<BillRecord, 'id' | 'invoiceNumber'>) => void;
  updateBill: (id: string, data: Partial<BillRecord>) => void;
  getTodayBills: () => BillRecord[];
}

export const useBillingStore = create<BillingState>()(
  persist(
    (set, get) => ({
      bills: BILLS,
      payments: [],
      audit: [],
      addBill: (bill) => {
        const invoiceNumber = `INV-2026-${String(get().bills.length + 1).padStart(4, '0')}`;
        const newBill = { ...bill, id: `bill-${Date.now()}`, invoiceNumber };
        set(s => ({ bills: [newBill, ...s.bills] }));
        notifyTabSync('doctor-billing');

        // Async PostgreSQL persistence via backend REST API
        try {
          billingApi.create({
            id: newBill.id,
            invoice_number: newBill.invoiceNumber,
            case_id: newBill.encounterId || '',
            patient_id: newBill.patientId,
            patient_name: newBill.patientName,
            gross_amount: newBill.netAmount + (newBill.discountAmount || 0),
            discount_amount: newBill.discountAmount || 0,
            tax_amount: 0,
            net_amount: newBill.netAmount,
            paid_amount: newBill.collectedAmount || 0,
            balance_amount: newBill.balance || 0,
            payment_status: newBill.status,
            payment_mode: newBill.paymentMode || 'CASH',
            items: newBill.items || [],
          }).catch(err => console.warn('[BackendSync] billing create async push:', err.message));
        } catch {}
      },
      updateBill: (id, data) => {
        set(s => ({ bills: s.bills.map(b => b.id === id ? { ...b, ...data } : b) }));
        notifyTabSync('doctor-billing');

        // If payment recorded, sync to backend
        try {
          if (data.collectedAmount) {
            billingApi.recordPayment(id, {
              amount: data.collectedAmount,
              payment_mode: data.paymentMode || 'CASH',
            }).catch(err => console.warn('[BackendSync] billing payment async push:', err.message));
          }
        } catch {}
      },
      getTodayBills: () => {
        const todayStr = new Date().toISOString().split('T')[0];
        return get().bills.filter(b => b.date === '2026-09-19' || b.date === todayStr);
      },
    }),
    {
      name: 'doctor-billing',
      storage: safeStorage,
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (!state.bills || state.bills.length < 5) {
            state.bills = BILLS;
          }
        }
      }
    }
  )
);

// ============================================================
// UI Store
// ============================================================

interface UIState {
  activeModal: string | null;
  sidebarOpen: boolean;
  notifications: Notification[];
  currentUser: { name: string; role: string; branch: string; initials: string };
  openModal: (name: string) => void;
  closeModal: () => void;
  toggleSidebar: () => void;
  addNotification: (notif: Omit<Notification, 'id' | 'timestamp' | 'read'>) => void;
  markAllRead: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  activeModal: null,
  sidebarOpen: true,
  notifications: NOTIFICATIONS,
  currentUser: { name: 'Riya Patel', role: 'reception@flow.com', branch: 'Surat Central Main Branch', initials: 'RP' },
  openModal: (name) => set({ activeModal: name }),
  closeModal: () => set({ activeModal: null }),
  toggleSidebar: () => set(s => ({ sidebarOpen: !s.sidebarOpen })),
  addNotification: (notif) => set(s => ({
    notifications: [{ ...notif, id: `n-${Date.now()}`, timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }), read: false }, ...s.notifications]
  })),
  markAllRead: () => set(s => ({ notifications: s.notifications.map(n => ({ ...n, read: true })) })),
}));

// ============================================================
// Clinical Records & Lab Store
// ============================================================

export const CLINICAL_RECORDS: ClinicalRecord[] = [];

export const LAB_DOCUMENTS: LabDocument[] = [];

interface LabState {
  documents: LabDocument[];
  addDocument: (doc: Omit<LabDocument, 'id' | 'uploadedAt'>) => void;
  deleteDocument: (id: string) => void;
  updateStatus: (id: string, status: LabDocument['status']) => void;
  getPatientDocuments: (patientId: string) => LabDocument[];
}

export const useLabStore = create<LabState>()(
  persist(
    (set, get) => ({
      documents: LAB_DOCUMENTS,
      addDocument: (doc) => {
        const newDoc: LabDocument = {
          ...doc,
          id: `lab-${Date.now()}`,
          uploadedAt: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
        };
        set(s => ({ documents: [newDoc, ...s.documents] }));
        notifyTabSync('doctor-lab');
      },
      deleteDocument: (id) => {
        set(s => ({ documents: s.documents.filter(d => d.id !== id) }));
        notifyTabSync('doctor-lab');
      },
      updateStatus: (id, status) => {
        set(s => ({
          documents: s.documents.map(d => d.id === id ? { ...d, status } : d)
        }));
        notifyTabSync('doctor-lab');
      },
      getPatientDocuments: (patientId) => get().documents.filter(d => d.patientId === patientId),
    }),
    {
      name: 'doctor-lab',
      storage: safeStorage,
    }
  )
);

interface ClinicalState {
  records: ClinicalRecord[];
  addRecord: (record: Omit<ClinicalRecord, 'id'>) => void;
  getPatientRecords: (patientId: string) => ClinicalRecord[];
}

export const useClinicalStore = create<ClinicalState>()(
  persist(
    (set, get) => ({
      records: CLINICAL_RECORDS,
      addRecord: (rec) => {
        set(s => ({ records: [{ ...rec, id: `cr-${Date.now()}` }, ...s.records] }));
        notifyTabSync('doctor-clinical');
      },
      getPatientRecords: (patientId) => get().records.filter(r => r.patientId === patientId),
    }),
    {
      name: 'doctor-clinical',
      storage: safeStorage,
    }
  )
);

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
// ============================================================

// Consultation Master Store
interface ConsultationState {
  activeSession: ConsultationSession | null;
  sessions: Record<string, ConsultationSession>;
  getSession: (caseId: string) => ConsultationSession | undefined;
  loadSession: (caseId: string) => boolean;
  saveSession: (session: ConsultationSession) => void;
  initSession: (
    caseId: string,
    patient: Patient,
    doctor: Doctor,
    initialData?: Partial<ConsultationSession>
  ) => ConsultationSession;
  updateComplaints: (complaints: Partial<ConsultationSession['complaints']>) => void;
  updateVitals: (vitals: Partial<ConsultationSession['vitals']>) => void;
  updateHistory: (history: Partial<ConsultationSession['history']>) => void;
  updateNotes: (notes: Partial<{ nursingNotes?: string; patientFeedback?: string }>) => void;
  addInvestigation: (item: ConsultationSession['investigations'][0]) => void;
  removeInvestigation: (testId: string) => void;
  updateInvestigationNote: (testId: string, notes: string) => void;
  addPrescription: (item: PrescriptionItem) => void;
  removePrescription: (id: string) => void;
  updatePrescription: (id: string, updates: Partial<PrescriptionItem>) => void;
  togglePrescriptionVisibility: (id: string, field: keyof PrescriptionVisibility) => void;
  addProcedurePrescription: (item: ProcedurePrescriptionItem) => void;
  removeProcedurePrescription: (id: string) => void;
  updateProcedurePrescription: (id: string, updates: Partial<ProcedurePrescriptionItem>) => void;
  addProcedure: (item: ProcedureExecutionItem) => void;
  removeProcedure: (id: string) => void;
  updateProcedure: (id: string, updates: Partial<ProcedureExecutionItem>) => void;
  setProcedures: (procedures: ProcedureExecutionItem[]) => void;
  generateProtocolSchedule: (caseId: string, protocol: TreatmentProtocol) => void;
  updateSessionProcedure: (caseId: string, procedureId: string, updates: Partial<ProcedureExecutionItem>) => void;
  delayProtocolSession: (caseId: string, procedureId: string, delayDays: number, reason?: string) => void;
  addImage: (item: ConsultationSession['images'][0]) => void;
  removeImage: (id: string) => void;
  updateDiagnosis: (diagnosis: Partial<ConsultationSession['diagnosis']>) => void;
  updateBilling: (billing: Partial<ConsultationSession['billing']>) => void;
  finalizeConsultation: () => void;
  loadClinicalProcedures: (caseId: string, patientId?: string) => Promise<ClinicalProcedure[]>;
  createClinicalProcedure: (caseId: string, proc: Partial<ClinicalProcedure>) => Promise<ClinicalProcedure>;
  createClinicalSession: (caseId: string, procedureId: string, sessionData?: Partial<ClinicalSession>) => Promise<ClinicalSession>;
  updateClinicalSession: (caseId: string, procedureId: string, sessionId: string, updates: Partial<ClinicalSession>) => Promise<void>;
  createSubSection: (caseId: string, procedureId: string, sessionId: string, name?: string) => Promise<ClinicalSubSection>;
  addClinicalImage: (caseId: string, procedureId: string, sessionId: string, image: ClinicalImage, subSectionId?: string) => Promise<void>;
  updateClinicalImage: (caseId: string, imageId: string, patch: Partial<ClinicalImage>) => Promise<void>;
  deleteClinicalImage: (caseId: string, imageId: string) => Promise<void>;
  syncClinicalProcedures: (caseId: string, procedures: ClinicalProcedure[]) => Promise<void>;
  refreshClinicalProcedures: (caseId: string) => Promise<void>;
}

export function getOrCreateConsultationSession(
  sessions: Record<string, ConsultationSession>,
  activeSession: ConsultationSession | null,
  caseId: string,
  patientId?: string
): ConsultationSession {
  if (sessions && sessions[caseId]) return sessions[caseId];
  if (activeSession && activeSession.caseId === caseId) return activeSession;
  return {
    caseId,
    patientId: patientId || '',
    patientName: '',
    mrdNumber: '',
    doctorId: 'doc-1',
    doctorName: 'Dr. Raj Valaki',
    startTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    complaints: {
      presentComplaint: '',
      durationYears: 0,
      durationMonths: 0,
      durationDays: 0,
      severity: 'MILD',
      onset: '',
      aggravatingFactors: '',
      relievingFactors: ''
    },
    vitals: {
      temperature: '98.6',
      pulse: '72',
      bpSystolic: '120',
      bpDiastolic: '80',
      spo2: '98',
      weight: '70',
      height: '170'
    },
    history: {
      pastMedical: '',
      pastSurgical: '',
      allergies: '',
      currentMedications: ''
    },
    investigations: [],
    prescriptions: [],
    procedures: [],
    images: [],
    diagnosis: {
      provisional: '',
      differential: '',
      finalDiagnosis: '',
      treatmentPlan: '',
      patientAdvice: ''
    },
    billing: {
      consultationFee: 500,
      discountPercent: 0,
      isFoc: false
    },
    isFinalized: false
  };
}

const INITIAL_SESSIONS: Record<string, ConsultationSession> = {};

export const useConsultationStore = create<ConsultationState>()(
  persist<ConsultationState>(
    (set, get) => ({
      activeSession: null,
      sessions: INITIAL_SESSIONS,

      getSession: (caseId: string) => {
        const found = get().sessions[caseId];
        if (found) return found;
        if (get().activeSession?.caseId === caseId) return get().activeSession || undefined;
        return undefined;
      },

      loadSession: (caseId: string) => {
        const found = get().sessions[caseId];
        if (found) {
          const cleanProcedurePrescriptions = (found.procedurePrescriptions || []).filter(
            (item, idx, arr) => arr.findIndex(x => x.id === item.id) === idx
          );
          const cleanPrescriptions = (found.prescriptions || []).filter(
            (item, idx, arr) => arr.findIndex(x => x.id === item.id) === idx && item.id !== 'rx-demo-2'
          );
          const currentProcs = found.procedures || [];
          const isLegacyProcs = typeof caseId === 'string' && (caseId.startsWith('C003-') || caseId.startsWith('C005-')) && currentProcs.length <= 1 && (
            currentProcs.length === 0 ||
            currentProcs[0]?.sessionsCount?.includes('Session 1 of 6') ||
            currentProcs[0]?.sessionsCount === '1/6' ||
            currentProcs[0]?.procedureName?.includes('Diode Laser Hair Removal') ||
            !currentProcs[0]?.bodyPart
          );
          const cleanProcedures = isLegacyProcs ? DEFAULT_TREATMENT_SESSIONS : currentProcs;
          const cleaned = {
            ...found,
            procedurePrescriptions: cleanProcedurePrescriptions,
            prescriptions: cleanPrescriptions,
            procedures: cleanProcedures
          };
          set(s => ({
            activeSession: cleaned,
            sessions: { ...s.sessions, [caseId]: cleaned }
          }));
          return true;
        }
        return false;
      },

      saveSession: (session: ConsultationSession) => {
        const existingSession = get().sessions[session.caseId];
        const mergedSession: ConsultationSession = {
          ...session,
          clinicalProcedures: session.clinicalProcedures || existingSession?.clinicalProcedures
        };
        set(s => ({
          activeSession: s.activeSession?.caseId === mergedSession.caseId ? mergedSession : s.activeSession,
          sessions: { ...s.sessions, [mergedSession.caseId]: mergedSession }
        }));
        notifyTabSync('doctor-consultation');

        // Async PostgreSQL persistence via backend REST API
        try {
          consultationApi.saveDraft(mergedSession.caseId, {
            patient_id: mergedSession.patientId,
            doctor_id: mergedSession.doctorId,
            doctor_name: mergedSession.doctorName,
            chief_complaints: mergedSession.complaints?.presentComplaint
              ? [{
                  complaint: mergedSession.complaints.presentComplaint,
                  durationYears: mergedSession.complaints.durationYears,
                  durationMonths: mergedSession.complaints.durationMonths,
                  durationDays: mergedSession.complaints.durationDays,
                  severity: mergedSession.complaints.severity,
                  onset: mergedSession.complaints.onset,
                  aggravatingFactors: mergedSession.complaints.aggravatingFactors,
                  relievingFactors: mergedSession.complaints.relievingFactors,
                }]
              : [],
            hpi: mergedSession.complaints?.presentComplaint || '',
            past_medical_history: mergedSession.history?.pastMedical || '',
            physical_examination: {
              ...(mergedSession.vitals || {}),
              intakeComplaints: mergedSession.complaints || {},
              intakeHistory: mergedSession.history || {},
              intakeNotes: mergedSession.notes || {},
            },
            vitals: mergedSession.vitals || {},
            provisional_diagnosis: mergedSession.diagnosis?.provisional || '',
            final_diagnosis: mergedSession.diagnosis?.finalDiagnosis || '',
            icd10_codes: mergedSession.diagnosis?.icd10Code ? [mergedSession.diagnosis.icd10Code] : [],
            clinical_notes: mergedSession.notes?.nursingNotes || '',
            return_interval_days: mergedSession.diagnosis?.followUpDays ? Number(mergedSession.diagnosis.followUpDays) : undefined,
            return_date: mergedSession.diagnosis?.followUpDate,
            doctor_directives: mergedSession.diagnosis?.patientAdvice || '',
            prescriptions: mergedSession.prescriptions || [],
            procedures: mergedSession.procedures || [],
            investigations: mergedSession.investigations || [],
          }).catch(err => console.warn('[BackendSync] consultation saveDraft async push:', err.message));
        } catch {}
      },

      initSession: (caseId, patient, doctor, initialData) => {
        const safeCaseId = (caseId || `CASE-${Date.now()}`).toString();
        const existing = get().sessions[safeCaseId] || (get().activeSession?.caseId === safeCaseId ? get().activeSession : null);
        const existingClinicalProcedures = existing?.clinicalProcedures;
        if (existing) {
          const cleanProcedurePrescriptions = (existing.procedurePrescriptions || []).filter(
            (item: any, idx: number, arr: any[]) => arr.findIndex((x: any) => x.id === item.id) === idx
          );
          const cleanPrescriptions = (existing.prescriptions || []).filter(
            (item: any, idx: number, arr: any[]) => arr.findIndex((x: any) => x.id === item.id) === idx && item.id !== 'rx-demo-2'
          );
          const currentProcs = existing.procedures || [];
          const isLegacyProcs = currentProcs.length <= 1 && (
            currentProcs.length === 0 ||
            currentProcs[0]?.sessionsCount?.includes('Session 1 of 6') ||
            currentProcs[0]?.sessionsCount === '1/6' ||
            currentProcs[0]?.procedureName?.includes('Diode Laser Hair Removal') ||
            !currentProcs[0]?.bodyPart
          );
          const cleanProcedures = isLegacyProcs ? (initialData?.procedures !== undefined ? initialData.procedures : (safeCaseId.startsWith('C003-') || safeCaseId.startsWith('C005-') ? DEFAULT_TREATMENT_SESSIONS : [])) : currentProcs;
          const cleaned = {
            ...existing,
            procedurePrescriptions: cleanProcedurePrescriptions,
            prescriptions: cleanPrescriptions,
            procedures: cleanProcedures,
            clinicalProcedures: existingClinicalProcedures || existing.clinicalProcedures
          };
          set(s => ({
            activeSession: cleaned,
            sessions: { ...s.sessions, [safeCaseId]: cleaned }
          }));
          return cleaned;
        }

        const newSession: ConsultationSession = {
          caseId: safeCaseId,
          patientId: patient.id,
          patientName: `${patient.firstName} ${patient.lastName}`,
          mrdNumber: patient.mrdNumber,
          doctorId: doctor.id,
          doctorName: doctor.name,
          startTime: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          complaints: initialData?.complaints || {
            presentComplaint: '',
            durationYears: 0,
            durationMonths: 0,
            durationDays: 1,
            severity: 'MODERATE',
            onset: 'Gradual',
            aggravatingFactors: '',
            relievingFactors: ''
          },
          vitals: initialData?.vitals || {
            temperature: '98.6',
            pulse: '76',
            bpSystolic: '120',
            bpDiastolic: '80',
            spo2: '99',
            weight: '68',
            height: '168'
          },
          history: initialData?.history || {
            pastMedical: '',
            pastSurgical: '',
            allergies: '',
            currentMedications: '',
            personalHistory: '',
            obstetricHistory: ''
          },
          notes: initialData?.notes || {
            nursingNotes: '',
            patientFeedback: ''
          },
          investigations: initialData?.investigations || [],
          prescriptions: initialData?.prescriptions || [],
          procedurePrescriptions: initialData?.procedurePrescriptions || [],
          procedures: initialData?.procedures !== undefined ? initialData.procedures : (safeCaseId.startsWith('C003-') || safeCaseId.startsWith('C005-') ? DEFAULT_TREATMENT_SESSIONS : []),
          clinicalProcedures: existingClinicalProcedures,
          images: initialData?.images || [],
          diagnosis: initialData?.diagnosis || {
            provisional: '',
            differential: '',
            finalDiagnosis: '',
            icd10Code: '',
            treatmentPlan: '',
            patientAdvice: '',
            followUpDate: '',
            followUpPurpose: '',
            nursingInstructions: ''
          },
          billing: initialData?.billing || {
            consultationFee: 500,
            discountPercent: 0,
            isFoc: false
          },
          isFinalized: false
        };

        set(s => ({
          activeSession: newSession,
          sessions: { ...s.sessions, [safeCaseId]: newSession }
        }));
        notifyTabSync('doctor-consultation');
        return newSession;
      },

      updateComplaints: (complaints) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, complaints: { ...s.activeSession.complaints, ...complaints } };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateVitals: (vitals) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, vitals: { ...s.activeSession.vitals, ...vitals } };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateHistory: (history) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, history: { ...s.activeSession.history, ...history } };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateNotes: (notes) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, notes: { ...(s.activeSession.notes || {}), ...notes } };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      addInvestigation: (item) => set(s => {
        if (!s.activeSession) return s;
        const currentInvs = s.activeSession.investigations || [];
        const updated = { ...s.activeSession, investigations: [...currentInvs, item] };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      removeInvestigation: (testId) => set(s => {
        if (!s.activeSession) return s;
        const currentInvs = s.activeSession.investigations || [];
        const updated = { ...s.activeSession, investigations: currentInvs.filter(i => i.testId !== testId) };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateInvestigationNote: (testId, notes) => set(s => {
        if (!s.activeSession) return s;
        const currentInvs = s.activeSession.investigations || [];
        const updated = {
          ...s.activeSession,
          investigations: currentInvs.map(i => i.testId === testId ? { ...i, notes } : i)
        };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      addPrescription: (item) => set(s => {
        if (!s.activeSession) return s;
        const current = s.activeSession.prescriptions || [];
        if (current.some(p => p.id === item.id)) return s;
        const updated = { ...s.activeSession, prescriptions: [...current, item] };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      removePrescription: (id) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, prescriptions: s.activeSession.prescriptions.filter(p => p.id !== id) };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updatePrescription: (id, updates) => set(s => {
        if (!s.activeSession) return s;
        const updated = {
          ...s.activeSession,
          prescriptions: s.activeSession.prescriptions.map(p => p.id === id ? { ...p, ...updates } : p)
        };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      togglePrescriptionVisibility: (id, field) => set(s => {
        if (!s.activeSession) return s;
        const updated = {
          ...s.activeSession,
          prescriptions: s.activeSession.prescriptions.map(p => {
            if (p.id !== id) return p;
            const currentVis = p.visibility || {
              generic: true, brandName: true, manufacturer: true, dosage: true,
              frequency: true, durationDays: true, totalQty: true, instructions: true, slotNo: true, price: true
            };
            const nextVal = currentVis[field] === false ? true : false;
            return {
              ...p,
              visibility: {
                ...currentVis,
                [field]: nextVal
              }
            };
          })
        };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      addProcedurePrescription: (item) => set(s => {
        if (!s.activeSession) return s;
        const current = s.activeSession.procedurePrescriptions || [];
        if (current.some(p => p.id === item.id)) return s;
        const updated = { ...s.activeSession, procedurePrescriptions: [...current, item] };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      removeProcedurePrescription: (id) => set(s => {
        if (!s.activeSession) return s;
        const current = s.activeSession.procedurePrescriptions || [];
        const updated = { ...s.activeSession, procedurePrescriptions: current.filter(p => p.id !== id) };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateProcedurePrescription: (id, updates) => set(s => {
        if (!s.activeSession) return s;
        const current = s.activeSession.procedurePrescriptions || [];
        const updated = {
          ...s.activeSession,
          procedurePrescriptions: current.map(p => p.id === id ? { ...p, ...updates } : p)
        };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      addProcedure: (item) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, procedures: [...s.activeSession.procedures, item] };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      removeProcedure: (id) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, procedures: (s.activeSession.procedures || []).filter(p => p.id !== id) };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateProcedure: (id, updates) => set(s => {
        if (!s.activeSession) return s;
        const procs = [...(s.activeSession.procedures || [])];
        const targetIndex = procs.findIndex(p => p.id === id);
        if (targetIndex === -1) return s;

        const oldProc = procs[targetIndex];
        const updatedProc = { ...oldProc, ...updates };
        procs[targetIndex] = updatedProc;

        // Auto-recalculate downstream scheduled dates if executed or marked Done
        if (updates.status === 'Done' || updates.performanceDate) {
          const perfDateStr = updates.performanceDate || oldProc.performanceDate || formatToDDMMYYYY(new Date());
          let prevDate = perfDateStr;
          for (let i = targetIndex + 1; i < procs.length; i++) {
            if (procs[i].status !== 'Done') {
              const interval = procs[i].intervalDays || 20;
              const newSchedDate = addDaysToFormattedDate(prevDate, interval);
              procs[i] = {
                ...procs[i],
                scheduledDate: newSchedDate,
                remark: `Session ${i + 1} scheduled at ${interval}d interval.`
              };
              prevDate = newSchedDate;
            } else {
              prevDate = procs[i].performanceDate || procs[i].scheduledDate;
            }
          }
        }

        const updated = {
          ...s.activeSession,
          procedures: procs
        };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      setProcedures: (procedures) => set(s => {
        if (!s.activeSession) return s;
        const updated = {
          ...s.activeSession,
          procedures
        };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      generateProtocolSchedule: (caseId, protocol) => set(s => {
        const count = Math.max(1, Number(protocol.totalSessions) || 1);
        const interval = Math.max(1, Number(protocol.intervalDays) || 20);
        const startParsed = parseAnyDate(protocol.startDate || '2026-03-25');
        let currDate = formatToDDMMYYYY(startParsed);
        const afterPrice = Number(protocol.afterDiscountPrice) || Number(protocol.total) || 9000;
        const rate = Number(protocol.ratePerSession) || Math.round(afterPrice / count);

        const newProcedures: ProcedureExecutionItem[] = [];
        for (let i = 1; i <= count; i++) {
          const isFirst = i === 1;
          newProcedures.push({
            id: `proc-${caseId}-${i}-${Date.now().toString(36)}`,
            caseId,
            patientId: protocol.patientId,
            procedureName: protocol.procedureName || 'HAIR REMOVAL - DIODE',
            scheduledDate: currDate,
            performanceDate: isFirst ? currDate : '',
            sessionsCount: `${i}/${count}`,
            sessionNumber: i,
            totalSessions: count,
            therapist: protocol.therapist || 'Dr Valaki',
            bodyPart: protocol.bodyPart || 'FACE',
            intervalDays: interval,
            status: isFirst ? 'Done' : 'Pending',
            paymentStatus: isFirst ? 'Done' : 'Pending',
            rate,
            price: rate,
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
            shotsFired: isFirst ? '100' : '0',
            remark: isFirst ? 'Session 1 executed with good clinical response.' : `Session ${i} scheduled at ${interval}d interval.`
          });
          currDate = addDaysToFormattedDate(currDate, interval);
        }

        const existing = s.sessions[caseId] || s.activeSession;
        if (!existing) return s;

        const updatedSession = {
          ...existing,
          treatmentProtocol: protocol,
          procedures: newProcedures
        };

        notifyTabSync('treatment-protocol');
        notifyTabSync('doctor-consultation');

        return {
          activeSession: s.activeSession?.caseId === caseId ? updatedSession : s.activeSession,
          sessions: { ...s.sessions, [caseId]: updatedSession }
        };
      }),

      updateSessionProcedure: (caseId, procedureId, updates) => set(s => {
        const targetSession = s.sessions[caseId] || (s.activeSession?.caseId === caseId ? s.activeSession : null);
        if (!targetSession) return s;

        const procs = [...(targetSession.procedures || [])];
        const targetIndex = procs.findIndex(p => p.id === procedureId);
        if (targetIndex === -1) return s;

        const oldProc = procs[targetIndex];
        const updatedProc = { ...oldProc, ...updates };
        procs[targetIndex] = updatedProc;

        // Auto-recalculate downstream scheduled dates if executed or marked Done
        if (updates.status === 'Done' || updates.performanceDate) {
          const perfDateStr = updates.performanceDate || oldProc.performanceDate || formatToDDMMYYYY(new Date());
          let prevDate = perfDateStr;
          for (let i = targetIndex + 1; i < procs.length; i++) {
            if (procs[i].status !== 'Done') {
              const interval = procs[i].intervalDays || 20;
              const newSchedDate = addDaysToFormattedDate(prevDate, interval);
              procs[i] = {
                ...procs[i],
                scheduledDate: newSchedDate,
                remark: `Session ${i + 1} scheduled at ${interval}d interval.`
              };
              prevDate = newSchedDate;
            } else {
              prevDate = procs[i].performanceDate || procs[i].scheduledDate;
            }
          }
        }

        const updatedSession = {
          ...targetSession,
          procedures: procs
        };

        notifyTabSync('treatment-protocol');
        notifyTabSync('doctor-consultation');

        return {
          activeSession: s.activeSession?.caseId === caseId ? updatedSession : s.activeSession,
          sessions: { ...s.sessions, [caseId]: updatedSession }
        };
      }),

      delayProtocolSession: (caseId, procedureId, delayDays = 12, reason) => set(s => {
        const targetSession = s.sessions[caseId] || (s.activeSession?.caseId === caseId ? s.activeSession : null);
        if (!targetSession) return s;

        const procs = [...(targetSession.procedures || [])];
        const targetIndex = procs.findIndex(p => p.id === procedureId);
        if (targetIndex === -1) return s;

        const target = procs[targetIndex];
        const oldDate = target.scheduledDate;
        const newTargetDate = addDaysToFormattedDate(oldDate, delayDays);

        procs[targetIndex] = {
          ...target,
          status: 'Delayed',
          scheduledDate: newTargetDate,
          remark: reason || `Delayed by +${delayDays} days (Shifted from ${oldDate})`
        };

        for (let i = targetIndex + 1; i < procs.length; i++) {
          procs[i] = {
            ...procs[i],
            scheduledDate: addDaysToFormattedDate(procs[i].scheduledDate, delayDays)
          };
        }

        const updatedSession = {
          ...targetSession,
          procedures: procs
        };

        notifyTabSync('treatment-protocol');
        notifyTabSync('doctor-consultation');

        return {
          activeSession: s.activeSession?.caseId === caseId ? updatedSession : s.activeSession,
          sessions: { ...s.sessions, [caseId]: updatedSession }
        };
      }),

      addImage: (item) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, images: [...s.activeSession.images, item] };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      removeImage: (id) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, images: s.activeSession.images.filter(img => img.id !== id) };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateDiagnosis: (diagnosis) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, diagnosis: { ...s.activeSession.diagnosis, ...diagnosis } };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      updateBilling: (billing) => set(s => {
        if (!s.activeSession) return s;
        const updated = { ...s.activeSession, billing: { ...s.activeSession.billing, ...billing } };
        return {
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        };
      }),

      finalizeConsultation: () => {
        const current = get().activeSession;
        if (!current) return;
        const updated = {
          ...current,
          isFinalized: true,
          finalizedAt: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
        };
        set(s => ({
          activeSession: updated,
          sessions: { ...s.sessions, [updated.caseId]: updated }
        }));

        // Async PostgreSQL / Backend persistence
        try {
          consultationApi.complete(updated.caseId, {
            patient_id: updated.patientId,
            doctor_id: updated.doctorId,
            doctor_name: updated.doctorName,
            chief_complaints: updated.complaints?.presentComplaint ? [{ complaint: updated.complaints.presentComplaint, severity: updated.complaints.severity }] : [],
            past_medical_history: updated.history?.pastMedical || '',
            provisional_diagnosis: updated.diagnosis?.provisional || '',
            final_diagnosis: updated.diagnosis?.finalDiagnosis || updated.diagnosis?.primaryDiagnosis || '',
            icd10_codes: updated.diagnosis?.icd10Code ? [updated.diagnosis.icd10Code] : [],
            clinical_notes: updated.notes?.nursingNotes || '',
            return_interval_days: updated.diagnosis?.followUpDays ? Number(updated.diagnosis.followUpDays) : undefined,
            return_date: updated.diagnosis?.followUpDate,
            doctor_directives: updated.diagnosis?.patientAdvice || '',
            vitals: updated.vitals,
            prescriptions: updated.prescriptions || [],
            procedures: updated.procedures || [],
            investigations: updated.investigations || [],
          }).catch(err => console.warn('[BackendSync] consultation complete async push:', err.message));
        } catch {}
      },

      loadClinicalProcedures: async (caseId: string, patientId?: string) => {
        const existingSession = get().sessions[caseId] || (get().activeSession?.caseId === caseId ? get().activeSession : null);
        let currentProcs: ClinicalProcedure[] = existingSession?.clinicalProcedures || [];

        const localKey = `medflow_proc_${caseId}`;
        if (currentProcs.length === 0 && typeof window !== 'undefined') {
          try {
            const cached = localStorage.getItem(localKey);
            if (cached) {
              const parsed = JSON.parse(cached);
              if (Array.isArray(parsed) && parsed.length > 0) {
                currentProcs = parsed;
              }
            }
          } catch {}
        }

        try {
          const res = await fetch(`/api/consultation/${caseId}/clinical-procedures`);
          if (res.ok) {
            const data = await res.json();
            if (data.procedures && Array.isArray(data.procedures) && data.procedures.length > 0) {
              currentProcs = data.procedures;
            }
          }
        } catch (err) {
          console.warn('Backend clinical-procedures fetch failed, fallback to local/cached:', err);
        }

        // Normalize procedure and session structures
        const normalized: ClinicalProcedure[] = (currentProcs || []).map(proc => ({
          ...proc,
          patientId: proc.patientId || patientId || existingSession?.patientId || '',
          sessions: (proc.sessions || []).map((sess, sIdx) => {
            let beforeList: ClinicalImage[] = sess.beforeImages || [];
            let afterList: ClinicalImage[] = sess.afterImages || [];
            let subSecList: ClinicalSubSection[] = sess.subSections || [];

            if (sess.sections && Array.isArray(sess.sections)) {
              sess.sections.forEach((sec: any) => {
                if (sec.beforeImages && Array.isArray(sec.beforeImages)) {
                  sec.beforeImages.forEach((img: ClinicalImage) => {
                    if (!beforeList.some(b => b.id === img.id)) beforeList.push(img);
                  });
                }
                if (sec.afterImages && Array.isArray(sec.afterImages)) {
                  sec.afterImages.forEach((img: ClinicalImage) => {
                    if (!afterList.some(a => a.id === img.id)) afterList.push(img);
                  });
                }
                if (sec.subSections && Array.isArray(sec.subSections)) {
                  sec.subSections.forEach((sub: ClinicalSubSection) => {
                    if (!subSecList.some(sb => sb.id === sub.id)) subSecList.push(sub);
                  });
                }
              });
            }

            return {
              ...sess,
              procedureId: proc.id,
              sessionNumber: sess.sessionNumber || (sIdx + 1),
              date: sess.date || formatToDDMMYYYY(new Date()),
              status: sess.status || 'Pending',
              beforeImages: beforeList,
              afterImages: afterList,
              subSections: subSecList.map(sub => ({
                ...sub,
                images: sub.images || []
              }))
            };
          })
        }));

        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId, patientId);
          const updated = {
            ...target,
            clinicalProcedures: normalized
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        safeSaveProceduresCache(caseId, normalized);

        return normalized;
      },

      createClinicalProcedure: async (caseId: string, procData: Partial<ClinicalProcedure>) => {
        const existingSession = get().sessions[caseId] || (get().activeSession?.caseId === caseId ? get().activeSession : null);
        const procId = procData.id || `proc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const todayDate = procData.createdAt || formatToDDMMYYYY(new Date());

        const initialSessionId = `sess-${procId}-1`;
        const initialSession: ClinicalSession = {
          id: initialSessionId,
          procedureId: procId,
          sessionNumber: 1,
          date: todayDate,
          therapist: procData.therapist || 'Dr Valaki',
          bodyPart: procData.bodyPart || 'CLINICAL SITE',
          doctorObservation: 'Clinical protocol initiated.',
          efficacy: '',
          status: 'Done',
          beforeImages: [],
          afterImages: [],
          subSections: [],
          sections: []
        };

        const newProc: ClinicalProcedure = {
          id: procId,
          patientId: procData.patientId || existingSession?.patientId || '',
          name: procData.name?.trim() || 'General Clinical Treatment',
          category: procData.category || 'Laser Therapy',
          createdAt: todayDate,
          therapist: procData.therapist || 'Dr Valaki',
          bodyPart: procData.bodyPart || 'CLINICAL SITE',
          doctorObservation: procData.doctorObservation || '',
          sessions: procData.sessions && procData.sessions.length > 0 ? procData.sessions : [initialSession]
        };

        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId, procData.patientId);
          const existingList = target.clinicalProcedures || [];
          const updatedList = [newProc, ...existingList.filter(p => p.id !== procId)];
          const updated = {
            ...target,
            clinicalProcedures: updatedList
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        // Persist to backend
        try {
          await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'add_procedure', procedure: newProc, id: procId, name: newProc.name, date: todayDate })
          });
        } catch (err) {
          console.warn('Server procedure creation warning:', err);
        }

        safeSaveProceduresCache(caseId, get().sessions[caseId]?.clinicalProcedures || [newProc]);

        notifyTabSync('doctor-consultation');
        return newProc;
      },

      createClinicalSession: async (caseId: string, procedureId: string, sessionData?: Partial<ClinicalSession>) => {
        const state = get();
        const existingSession = getOrCreateConsultationSession(state.sessions, state.activeSession, caseId);

        const currentProcs = existingSession.clinicalProcedures || [];
        let procIndex = currentProcs.findIndex(p => p.id === procedureId || p.name.toLowerCase() === procedureId.toLowerCase());
        
        let targetProc: ClinicalProcedure;
        if (procIndex === -1) {
          // If not found in clinicalProcedures, create it dynamically
          targetProc = await state.createClinicalProcedure(caseId, {
            id: procedureId,
            name: procedureId.startsWith('proc-') ? 'General Clinical Procedure' : procedureId,
            therapist: sessionData?.therapist || 'Dr Valaki',
            bodyPart: sessionData?.bodyPart || 'FACE'
          });
          procIndex = 0;
        } else {
          targetProc = currentProcs[procIndex];
        }

        const nextNum = Math.max(
          (targetProc.sessions || []).length,
          (existingSession.procedures || []).length
        ) + 1;

        const sessionId = sessionData?.id || `sess-${targetProc.id}-${nextNum}-${Date.now().toString(36)}`;
        const sessionDate = sessionData?.date || formatToDDMMYYYY(new Date());

        const newSession: ClinicalSession = {
          id: sessionId,
          procedureId: targetProc.id,
          sessionNumber: nextNum,
          date: sessionDate,
          therapist: sessionData?.therapist || targetProc.therapist || 'Dr Valaki',
          bodyPart: sessionData?.bodyPart || targetProc.bodyPart || 'FACE',
          doctorObservation: sessionData?.doctorObservation || '',
          efficacy: sessionData?.efficacy || '',
          status: sessionData?.status || 'Pending',
          beforeImages: sessionData?.beforeImages || [],
          afterImages: sessionData?.afterImages || [],
          subSections: sessionData?.subSections || [],
          sections: []
        };

        // Matching Tab 4 ProcedureExecutionItem
        const newExecutionItem: ProcedureExecutionItem = {
          id: sessionId,
          procedureId: targetProc.id,
          caseId,
          patientId: existingSession.patientId,
          procedureName: targetProc.name,
          scheduledDate: sessionDate,
          performanceDate: newSession.status === 'Done' ? sessionDate : '',
          sessionNumber: nextNum,
          totalSessions: nextNum,
          sessionsCount: `${nextNum}/${nextNum}`,
          therapist: newSession.therapist,
          bodyPart: newSession.bodyPart,
          status: (newSession.status as any) || 'Pending',
          paymentStatus: newSession.status === 'Done' ? 'Done' : 'Pending',
          price: 2000,
          rate: 2000,
          remark: `Session ${nextNum} scheduled/recorded.`
        };

        // Snapshot for rollback in case server fails
        const previousSessionSnapshot = { ...existingSession };

        // Optimistic store update
        const latestProcs = state.sessions[caseId]?.clinicalProcedures || currentProcs;
        const targetIdx = latestProcs.findIndex(p => p.id === targetProc.id);
        const updatedProcs = [...latestProcs];
        const updatedSessions = [...(targetProc.sessions || []), newSession];
        if (targetIdx >= 0) {
          updatedProcs[targetIdx] = {
            ...targetProc,
            sessions: updatedSessions
          };
        }

        const existingTab4Procs = existingSession.procedures || [];
        const updatedTab4Procs = [...existingTab4Procs.filter(p => p.id !== sessionId), newExecutionItem];
        const updatedProtocol: TreatmentProtocol = {
          ...(existingSession.treatmentProtocol || DEFAULT_TREATMENT_PROTOCOL),
          totalSessions: Math.max(existingSession.treatmentProtocol?.totalSessions || 0, nextNum)
        };

        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId, existingSession.patientId);
          const updated = {
            ...target,
            clinicalProcedures: updatedProcs,
            procedures: updatedTab4Procs,
            treatmentProtocol: updatedProtocol
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        // Persist to backend REST API
        try {
          const res = await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'add_session',
              procedureId: targetProc.id,
              sessionId,
              sessionNumber: nextNum,
              date: sessionDate,
              therapist: newSession.therapist,
              bodyPart: newSession.bodyPart,
              session: newSession
            })
          });

          if (!res.ok) {
            throw new Error(`Server returned status ${res.status}`);
          }
        } catch (err: any) {
          // Rollback on server error
          set(s => ({
            activeSession: s.activeSession?.caseId === caseId ? previousSessionSnapshot : s.activeSession,
            sessions: { ...s.sessions, [caseId]: previousSessionSnapshot }
          }));
          throw err;
        }

        safeSaveProceduresCache(caseId, updatedProcs);

        notifyTabSync('doctor-consultation');
        notifyTabSync('treatment-protocol');
        return newSession;
      },

      updateClinicalSession: async (caseId: string, procedureId: string, sessionId: string, updates: Partial<ClinicalSession>) => {
        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
          const procs = target.clinicalProcedures || [];
          const sessionNumMatch = sessionId.match(/\d+/);
          const targetNum = sessionNumMatch ? parseInt(sessionNumMatch[0], 10) : null;

          const updatedProcs = procs.map(proc => {
            if (proc.id !== procedureId && proc.name.toLowerCase() !== procedureId.toLowerCase()) return proc;
            return {
              ...proc,
              sessions: proc.sessions.map((sess, idx) => {
                const isMatch = sess.id === sessionId ||
                  (targetNum !== null && sess.sessionNumber === targetNum) ||
                  (targetNum !== null && idx + 1 === targetNum);
                if (!isMatch) return sess;
                return { ...sess, ...updates };
              })
            };
          });

          // Also update matching Tab 4 procedure execution item
          const tab4Procs = (target.procedures || []).map((p, idx) => {
            const isMatch = p.id === sessionId ||
              (targetNum !== null && p.sessionNumber === targetNum) ||
              (targetNum !== null && idx + 1 === targetNum);
            if (!isMatch) return p;
            return {
              ...p,
              ...(updates.date ? { scheduledDate: updates.date, performanceDate: updates.date } : {}),
              ...(updates.status ? { status: updates.status as any } : {}),
              ...(updates.therapist ? { therapist: updates.therapist } : {}),
              ...(updates.bodyPart ? { bodyPart: updates.bodyPart } : {}),
              ...(updates.doctorObservation ? { remark: updates.doctorObservation } : {})
            };
          });

          const updated = {
            ...target,
            clinicalProcedures: updatedProcs,
            procedures: tab4Procs
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        try {
          await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'update_session',
              procedureId,
              sessionId,
              updates
            })
          });
        } catch (err) {
          console.warn('Update session persistence warning:', err);
        }

        const list = get().sessions[caseId]?.clinicalProcedures || [];
        safeSaveProceduresCache(caseId, list);

        notifyTabSync('doctor-consultation');
        notifyTabSync('treatment-protocol');
      },

      createSubSection: async (caseId: string, procedureId: string, sessionId: string, name?: string) => {
        const state = get();
        const existingSession = getOrCreateConsultationSession(state.sessions, state.activeSession, caseId);

        const currentProcs = existingSession.clinicalProcedures || [];
        const procIndex = currentProcs.findIndex(p => p.id === procedureId || p.name.toLowerCase() === procedureId.toLowerCase());
        if (procIndex === -1) throw new Error(`Procedure ${procedureId} not found.`);

        const targetProc = currentProcs[procIndex];
        const sessIndex = targetProc.sessions.findIndex(s => s.id === sessionId);
        if (sessIndex === -1) throw new Error(`Session ${sessionId} not found.`);

        const targetSess = targetProc.sessions[sessIndex];
        const subCount = (targetSess.subSections || []).length + 1;
        const subSecId = `subsec-${sessionId}-${subCount}-${Date.now().toString(36)}`;
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const dateStr = formatToDDMMYYYY(now);

        const newSub: ClinicalSubSection = {
          id: subSecId,
          sessionId: targetSess.id,
          name: name || `Session ${targetSess.sessionNumber} — Sub-section ${subCount}`,
          procedureName: targetProc.name,
          date: targetSess.date,
          createdAt: `${dateStr} ${timeStr}`,
          images: []
        };

        const updatedProcs = [...currentProcs];
        const updatedSessions = [...targetProc.sessions];
        updatedSessions[sessIndex] = {
          ...targetSess,
          subSections: [...(targetSess.subSections || []), newSub]
        };
        updatedProcs[procIndex] = {
          ...targetProc,
          sessions: updatedSessions
        };

        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
          const updated = {
            ...target,
            clinicalProcedures: updatedProcs
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        try {
          await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'add_subsection',
              procedureId: targetProc.id,
              sessionId: targetSess.id,
              sectionId: `sec-${targetSess.id}-1`,
              name: newSub.name
            })
          });
        } catch (err) {
          console.warn('Subsection persistence warning:', err);
        }

        safeSaveProceduresCache(caseId, updatedProcs);

        notifyTabSync('doctor-consultation');
        return newSub;
      },

      addClinicalImage: async (caseId: string, procedureId: string, sessionId: string, image: ClinicalImage, subSectionId?: string) => {
        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
          const procs = target.clinicalProcedures || [];
          const updatedProcs = procs.map(proc => {
            if (proc.id !== procedureId && proc.name.toLowerCase() !== procedureId.toLowerCase()) return proc;
            return {
              ...proc,
              sessions: proc.sessions.map(sess => {
                if (sess.id !== sessionId) return sess;
                if (subSectionId && subSectionId !== 'main') {
                  return {
                    ...sess,
                    subSections: sess.subSections.map(sub => {
                      if (sub.id !== subSectionId) return sub;
                      return {
                        ...sub,
                        images: [image, ...(sub.images || []).filter(i => i.id !== image.id)]
                      };
                    })
                  };
                } else if (image.type === 'BEFORE') {
                  return {
                    ...sess,
                    beforeImages: [image, ...(sess.beforeImages || []).filter(i => i.id !== image.id)]
                  };
                } else {
                  return {
                    ...sess,
                    afterImages: [image, ...(sess.afterImages || []).filter(i => i.id !== image.id)]
                  };
                }
              })
            };
          });

          const updated = {
            ...target,
            clinicalProcedures: updatedProcs
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        try {
          const res = await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'append_image',
              procedureId,
              sessionId,
              sectionId: `sec-${sessionId}-1`,
              subSectionId: subSectionId || 'main',
              targetType: image.type,
              image
            })
          });
          if (res.ok) {
            const data = await res.json();
            if (data.procedures && Array.isArray(data.procedures)) {
              set(s => {
                const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
                const updated = { ...target, clinicalProcedures: data.procedures };
                return {
                  activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
                  sessions: { ...s.sessions, [caseId]: updated }
                };
              });
            }
          }
        } catch (err) {
          console.warn('Image persistence warning:', err);
        }

        const list = get().sessions[caseId]?.clinicalProcedures || [];
        safeSaveProceduresCache(caseId, list);

        notifyTabSync('doctor-consultation');
      },

      updateClinicalImage: async (caseId: string, imageId: string, patch: Partial<ClinicalImage>) => {
        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
          const procs = target.clinicalProcedures || [];
          const updatedProcs = procs.map(proc => ({
            ...proc,
            sessions: proc.sessions.map(sess => ({
              ...sess,
              beforeImages: sess.beforeImages.map(img => img.id === imageId ? { ...img, ...patch } : img),
              afterImages: sess.afterImages.map(img => img.id === imageId ? { ...img, ...patch } : img),
              subSections: sess.subSections.map(sub => ({
                ...sub,
                images: sub.images.map(img => img.id === imageId ? { ...img, ...patch } : img)
              }))
            }))
          }));

          const updated = {
            ...target,
            clinicalProcedures: updatedProcs
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        try {
          await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'save_image_edit', imageId, patch })
          });
        } catch (err) {}

        const list = get().sessions[caseId]?.clinicalProcedures || [];
        safeSaveProceduresCache(caseId, list);

        notifyTabSync('doctor-consultation');
      },

      deleteClinicalImage: async (caseId: string, imageId: string) => {
        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
          const procs = target.clinicalProcedures || [];
          const updatedProcs = procs.map(proc => ({
            ...proc,
            sessions: proc.sessions.map(sess => ({
              ...sess,
              beforeImages: sess.beforeImages.filter(img => img.id !== imageId),
              afterImages: sess.afterImages.filter(img => img.id !== imageId),
              subSections: sess.subSections.map(sub => ({
                ...sub,
                images: sub.images.filter(img => img.id !== imageId)
              }))
            }))
          }));

          const updated = {
            ...target,
            clinicalProcedures: updatedProcs
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        try {
          await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete_image', imageId })
          });
        } catch (err) {}

        const list = get().sessions[caseId]?.clinicalProcedures || [];
        safeSaveProceduresCache(caseId, list);

        notifyTabSync('doctor-consultation');
      },

      syncClinicalProcedures: async (caseId: string, procedures: ClinicalProcedure[]) => {
        set(s => {
          const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
          const updated = {
            ...target,
            clinicalProcedures: procedures
          };
          return {
            activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
            sessions: { ...s.sessions, [caseId]: updated }
          };
        });

        try {
          const res = await fetch(`/api/consultation/${caseId}/clinical-procedures`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'sync_all', procedures })
          });
          if (res.ok) {
            const data = await res.json();
            if (data.procedures && Array.isArray(data.procedures)) {
              set(s => {
                const target = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId);
                const updated = { ...target, clinicalProcedures: data.procedures };
                return {
                  activeSession: s.activeSession?.caseId === caseId ? updated : (s.activeSession || updated),
                  sessions: { ...s.sessions, [caseId]: updated }
                };
              });
            }
          }
        } catch {}

        safeSaveProceduresCache(caseId, procedures);
        notifyTabSync('doctor-consultation');
      },

      refreshClinicalProcedures: async (caseId: string) => {
        try {
          const res = await fetch(`/api/consultation/${caseId}/clinical-procedures`);
          if (res.ok) {
            const data = await res.json();
            if (data.procedures && Array.isArray(data.procedures)) {
              get().syncClinicalProcedures(caseId, data.procedures);
            }
          }
        } catch {}
      },
    }),
    {
      name: 'doctor-consultation',
      storage: safeStorage as any,
      merge: (persistedState: any, currentState: any) => {
        if (!persistedState) return currentState;
        const mergedSessions: Record<string, ConsultationSession> = {
          ...(currentState?.sessions || {})
        };
        if (persistedState?.sessions) {
          for (const [caseId, pSess] of Object.entries(persistedState.sessions as Record<string, any>)) {
            const currentProcs = currentState?.sessions?.[caseId]?.clinicalProcedures;
            mergedSessions[caseId] = {
              ...pSess,
              clinicalProcedures: (currentProcs && currentProcs.length > 0) ? currentProcs : pSess.clinicalProcedures
            };
          }
        }
        const currentActiveProcs = currentState?.activeSession?.clinicalProcedures;
        const activeCaseId = currentState?.activeSession?.caseId || persistedState?.activeSession?.caseId;
        const freshActiveBase = (activeCaseId && mergedSessions[activeCaseId])
          ? mergedSessions[activeCaseId]
          : (persistedState.activeSession || currentState.activeSession);
        return {
          ...currentState,
          ...persistedState,
          sessions: mergedSessions,
          activeSession: freshActiveBase ? {
            ...freshActiveBase,
            clinicalProcedures: (currentActiveProcs && currentActiveProcs.length > 0) ? currentActiveProcs : freshActiveBase.clinicalProcedures
          } : null
        };
      },
      partialize: (state) => {
        // Exclude heavy clinicalProcedures from localStorage since they are canonically stored on the REST API
        const strippedSessions: Record<string, ConsultationSession> = {};
        for (const [k, v] of Object.entries(state.sessions || {})) {
          const { clinicalProcedures, ...rest } = (v as any);
          strippedSessions[k] = rest as ConsultationSession;
        }
        let strippedActiveSession = state.activeSession;
        if (strippedActiveSession) {
          const { clinicalProcedures, ...rest } = (strippedActiveSession as any);
          strippedActiveSession = rest as ConsultationSession;
        }
        return {
          ...state,
          sessions: strippedSessions,
          activeSession: strippedActiveSession
        };
      }
    }
  )
);

// ============================================================
// Pharmacy & Dispensary Module (FEFO Engine & POS Cashiering)
// ============================================================

export interface DrugBatch {
  id: string;
  drugId: string;
  drugName: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  stockQuantity: number;
  unitCost: number;
  supplier: string;
  isQuarantined?: boolean;
}

export interface StockMovement {
  id: string;
  drugId: string;
  drugName: string;
  movementType: 'DISPENSE' | 'RECEIVE' | 'RETURN' | 'ADJUSTMENT' | 'DISPOSAL';
  quantity: number;
  batchNumber: string;
  reference: string;
  date: string;
  performedBy: string;
}

export interface PrescriptionFulfillmentItem {
  id: string;
  drugId: string;
  drugName: string;
  formulation: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  prescribedQty: number;
  dispensedQty: number;
  unitPrice: number;
  instructions: string;
  isDispensed: boolean;
  batchAllocations?: Array<{ batchNumber: string; qty: number }>;
}

export interface PrescriptionFulfillment {
  id: string;
  caseId: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  age: number;
  gender: Gender;
  mobile: string;
  doctorName: string;
  consultationDate: string;
  allergies: string[];
  status: 'PHARMACY_PENDING' | 'IN_PROGRESS' | 'DISPENSED' | 'CANCELLED';
  items: PrescriptionFulfillmentItem[];
  billing: {
    subtotal: number;
    tax: number;
    totalPayable: number;
    paymentMode?: 'CASH' | 'CARD_UPI';
    invoiceNumber?: string;
    dispensedAt?: string;
    dispensedBy?: string;
  };
}

export const INITIAL_DRUG_BATCHES: DrugBatch[] = [
  { id: 'b-1', drugId: 'd-1', drugName: 'Amoxicillin 500mg', batchNumber: 'BAT-2601', expiryDate: '2026-10-15', stockQuantity: 8, unitCost: 9.5, supplier: 'Sun Pharma Distributors' },
  { id: 'b-2', drugId: 'd-1', drugName: 'Amoxicillin 500mg', batchNumber: 'BAT-2602', expiryDate: '2027-08-31', stockQuantity: 0, unitCost: 9.5, supplier: 'Sun Pharma Distributors' },
  { id: 'b-3', drugId: 'd-2', drugName: 'Paracetamol 650mg (Dolo)', batchNumber: 'BAT-2605', expiryDate: '2026-11-20', stockQuantity: 12, unitCost: 2.1, supplier: 'Micro Labs Logistics' },
  { id: 'b-4', drugId: 'd-3', drugName: 'Mometasone 0.1% Cream', batchNumber: 'BAT-2590', expiryDate: '2027-05-15', stockQuantity: 45, unitCost: 110, supplier: 'Glenmark Pharmaceuticals' },
  { id: 'b-5', drugId: 'd-4', drugName: 'Bilastine 20mg (Bilaxten)', batchNumber: 'BAT-2580', expiryDate: '2027-12-31', stockQuantity: 35, unitCost: 14, supplier: 'Zydus Healthcare' },
  { id: 'b-6', drugId: 'd-5', drugName: 'Levocetirizine 5mg', batchNumber: 'BAT-2575', expiryDate: '2026-12-10', stockQuantity: 80, unitCost: 3.5, supplier: 'Cipla Medpro' },
  { id: 'b-7', drugId: 'd-6', drugName: 'Telmisartan 40mg', batchNumber: 'BAT-2560', expiryDate: '2028-02-28', stockQuantity: 40, unitCost: 6.8, supplier: 'Torrent Pharmaceuticals' },
  { id: 'b-8', drugId: 'd-7', drugName: 'Nitrofurantoin SR 100mg', batchNumber: 'BAT-2550', expiryDate: '2026-08-30', stockQuantity: 0, unitCost: 12, supplier: 'Alkem Laboratories', isQuarantined: true },
  { id: 'b-9', drugId: 'd-8', drugName: 'Diacerein 50mg + Glucosamine', batchNumber: 'BAT-2540', expiryDate: '2027-09-30', stockQuantity: 50, unitCost: 16.5, supplier: "Dr. Reddy's Lab" },
  { id: 'b-10', drugId: 'd-9', drugName: 'Emollient Moisturizer Lotion', batchNumber: 'BAT-2530', expiryDate: '2028-01-31', stockQuantity: 30, unitCost: 210, supplier: 'Galderma India' },
];

export const INITIAL_STOCK_MOVEMENTS: StockMovement[] = [
  { id: 'sm-1', drugId: 'd-1', drugName: 'Amoxicillin 500mg', movementType: 'DISPENSE', quantity: -10, batchNumber: 'BAT-2601', reference: 'CASE-987110', date: '2026-09-19 09:45 AM', performedBy: 'Suresh Shah' },
  { id: 'sm-2', drugId: 'd-3', drugName: 'Mometasone 0.1% Cream', movementType: 'RECEIVE', quantity: 50, batchNumber: 'BAT-2590', reference: 'Invoice INV-9844', date: '2026-09-18 04:20 PM', performedBy: 'Suresh Shah' },
  { id: 'sm-3', drugId: 'd-2', drugName: 'Paracetamol 650mg (Dolo)', movementType: 'DISPENSE', quantity: -18, batchNumber: 'BAT-2605', reference: 'CASE-986920', date: '2026-09-18 11:15 AM', performedBy: 'Suresh Shah' },
  { id: 'sm-4', drugId: 'd-7', drugName: 'Nitrofurantoin SR 100mg', movementType: 'DISPOSAL', quantity: -5, batchNumber: 'BAT-2550', reference: 'Expired Quarantine Write-Off', date: '2026-09-17 02:00 PM', performedBy: 'Suresh Shah' },
  { id: 'sm-5', drugId: 'd-4', drugName: 'Bilastine 20mg (Bilaxten)', movementType: 'RETURN', quantity: 5, batchNumber: 'BAT-2580', reference: 'Adverse rash reaction (CASE-98650)', date: '2026-09-16 03:40 PM', performedBy: 'Suresh Shah' },
];

export const INITIAL_PRESCRIPTIONS: PrescriptionFulfillment[] = [
  {
    id: 'rx-c003-1',
    caseId: 'C003-001-190926',
    patientId: 'pat-1',
    patientName: 'Mahesh Kumar',
    mrdNumber: 'MRD-2026-0001',
    age: 45,
    gender: 'M',
    mobile: '9825100001',
    doctorName: 'Dr. Raj Valaki',
    consultationDate: '19/09/2026',
    allergies: ['Penicillin (Severe urticaria/anaphylactoid)', 'Sulfa drugs (Mild rash)'],
    status: 'PHARMACY_PENDING',
    items: [
      {
        id: 'rxi-1',
        drugId: 'd-1',
        drugName: 'Amoxicillin 500mg',
        formulation: 'Capsule',
        dosage: '1 Cap TDS',
        frequency: '1-1-1',
        durationDays: 5,
        prescribedQty: 15,
        dispensedQty: 15,
        unitPrice: 12,
        instructions: 'Take with food, full 5-day course',
        isDispensed: false
      },
      {
        id: 'rxi-2',
        drugId: 'd-2',
        drugName: 'Paracetamol 650mg (Dolo)',
        formulation: 'Tablet',
        dosage: '1 Tab SOS',
        frequency: '1-0-1',
        durationDays: 3,
        prescribedQty: 6,
        dispensedQty: 6,
        unitPrice: 3.5,
        instructions: 'After meals for discomfort',
        isDispensed: false
      }
    ],
    billing: {
      subtotal: 201,
      tax: 10.05,
      totalPayable: 211.05
    }
  }
];

interface PharmacyState {
  prescriptions: PrescriptionFulfillment[];
  batches: DrugBatch[];
  movements: StockMovement[];
  getPrescriptionByCaseId: (caseId: string) => PrescriptionFulfillment | undefined;
  addPrescription: (prescription: PrescriptionFulfillment) => void;
  dispensePrescription: (
    caseId: string,
    itemsToDispense: Array<{ itemId: string; dispensedQty: number }>,
    paymentMode: 'CASH' | 'CARD_UPI'
  ) => { invoiceNumber: string };
  addStock: (drugId: string, drugName: string, batchNumber: string, expiryDate: string, quantity: number, supplier: string) => void;
  addNewDrugMaster: (drug: Omit<DrugInventoryItem, 'id' | 'stock'> & { initialStock?: number; batchNumber?: string; expiryDate?: string; supplier?: string }) => void;
  processReturn: (caseId: string, drugId: string, batchNumber: string, quantity: number, reason: string) => void;
  disposeBatch: (batchId: string, reason: string) => void;
}

export const usePharmacyStore = create<PharmacyState>()(
  persist(
    (set, get) => ({
      prescriptions: INITIAL_PRESCRIPTIONS,
      batches: INITIAL_DRUG_BATCHES,
      movements: INITIAL_STOCK_MOVEMENTS,

      getPrescriptionByCaseId: (caseId) => {
        return get().prescriptions.find(p => p.caseId.toLowerCase() === caseId.toLowerCase());
      },

      addPrescription: (prescription) => {
        set(s => {
          const existingIdx = s.prescriptions.findIndex(p => p.caseId.toLowerCase() === prescription.caseId.toLowerCase());
          if (existingIdx >= 0) {
            const updated = [...s.prescriptions];
            updated[existingIdx] = { ...updated[existingIdx], ...prescription };
            return { prescriptions: updated };
          }
          return { prescriptions: [prescription, ...s.prescriptions] };
        });
        notifyTabSync('doctor-pharmacy');
      },

      dispensePrescription: (caseId, itemsToDispense, paymentMode) => {
        const state = get();
        const prescription = state.prescriptions.find(p => p.caseId.toLowerCase() === caseId.toLowerCase());
        const invoiceNumber = `INV-PHARM-${Math.floor(10000 + Math.random() * 90000)}`;
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

        let updatedBatches = [...state.batches];
        let newMovements: StockMovement[] = [];

        // Process each item with FEFO batch deduction
        const updatedItems = (prescription?.items || []).map(item => {
          const match = itemsToDispense.find(i => i.itemId === item.id);
          if (!match || match.dispensedQty <= 0) return item;

          let remainingToDeduct = match.dispensedQty;
          let batchAllocations: Array<{ batchNumber: string; qty: number }> = [];

          // FEFO Sort: Find active batches for this drug sorted by earliest expiry
          const drugBatches = updatedBatches
            .filter(b => b.drugId === item.drugId && !b.isQuarantined && b.stockQuantity > 0)
            .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());

          for (const batch of drugBatches) {
            if (remainingToDeduct <= 0) break;
            const deductFromThis = Math.min(batch.stockQuantity, remainingToDeduct);
            batch.stockQuantity -= deductFromThis;
            remainingToDeduct -= deductFromThis;
            batchAllocations.push({ batchNumber: batch.batchNumber, qty: deductFromThis });

            newMovements.push({
              id: `sm-${Date.now()}-${Math.random()}`,
              drugId: item.drugId,
              drugName: item.drugName,
              movementType: 'DISPENSE',
              quantity: -deductFromThis,
              batchNumber: batch.batchNumber,
              reference: caseId,
              date: nowTime,
              performedBy: 'Suresh Shah'
            });
          }

          // Sync overall inventory stock
          useInventoryStore.getState().updateStock(item.drugId, -match.dispensedQty);

          return {
            ...item,
            isDispensed: true,
            dispensedQty: match.dispensedQty,
            batchAllocations
          };
        });

        // Calculate subtotal, 5% GST tax, total
        const subtotal = updatedItems.reduce((sum, item) => sum + (item.isDispensed ? item.dispensedQty * item.unitPrice : 0), 0);
        const tax = parseFloat((subtotal * 0.05).toFixed(2));
        const totalPayable = parseFloat((subtotal + tax).toFixed(2));

        set(s => ({
          batches: updatedBatches,
          movements: [...newMovements, ...s.movements],
          prescriptions: s.prescriptions.map(p => p.caseId.toLowerCase() === caseId.toLowerCase() ? {
            ...p,
            status: 'DISPENSED',
            items: updatedItems,
            billing: {
              subtotal,
              tax,
              totalPayable,
              paymentMode,
              invoiceNumber,
              dispensedAt: nowTime,
              dispensedBy: 'Suresh Shah'
            }
          } : p)
        }));

        // Update queue entry stage to COMPLETED / BILLING_PENDING
        const queueStore = useQueueStore.getState();
        const entry = queueStore.queue.find(q => q.caseNumber.toLowerCase() === caseId.toLowerCase());
        if (entry) {
          queueStore.updateStatus(entry.id, 'COMPLETED');
        }

        notifyTabSync('doctor-pharmacy');
        return { invoiceNumber };
      },

      addStock: (drugId, drugName, batchNumber, expiryDate, quantity, supplier) => {
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const newBatch: DrugBatch = {
          id: `b-${Date.now()}`,
          drugId,
          drugName,
          batchNumber,
          expiryDate,
          stockQuantity: quantity,
          unitCost: 10,
          supplier
        };

        const newMovement: StockMovement = {
          id: `sm-${Date.now()}`,
          drugId,
          drugName,
          movementType: 'RECEIVE',
          quantity,
          batchNumber,
          reference: `Supplier Delivery (${supplier})`,
          date: nowTime,
          performedBy: 'Suresh Shah'
        };

        // Update inventory item stock
        useInventoryStore.getState().updateStock(drugId, quantity);

        set(s => ({
          batches: [newBatch, ...s.batches],
          movements: [newMovement, ...s.movements]
        }));
        notifyTabSync('doctor-pharmacy');
      },

      addNewDrugMaster: (drug) => {
        const newId = `d-${Date.now()}`;
        const initialQty = drug.initialStock || 0;

        const newDrugItem: DrugInventoryItem = {
          id: newId,
          name: drug.name,
          genericName: drug.genericName,
          brandName: (drug as any).brandName || drug.name,
          manufacturer: (drug as any).manufacturer || drug.supplier || 'Cipla pvt',
          formulation: drug.formulation,
          stock: initialQty,
          reorderLevel: drug.reorderLevel,
          unitPrice: drug.unitPrice,
          defaultDose: (drug as any).defaultDose || '1 tab',
          defaultFreq: (drug as any).defaultFreq || '1-0-1',
          defaultDay: (drug as any).defaultDay || '5 day',
          defaultTotal: (drug as any).defaultTotal || '5',
          defaultNote: (drug as any).defaultNote || 'After food',
          isActive: (drug as any).isActive !== undefined ? (drug as any).isActive : true,
          alternatives: drug.alternatives || []
        };

        // Add to inventory store
        useInventoryStore.setState(s => ({
          inventory: [newDrugItem, ...s.inventory]
        }));

        if (initialQty > 0 && drug.batchNumber && drug.expiryDate) {
          get().addStock(newId, drug.name, drug.batchNumber, drug.expiryDate, initialQty, drug.supplier || 'Standard Distributor');
        }
        notifyTabSync('doctor-pharmacy');
        notifyTabSync('doctor-inventory');
      },

      processReturn: (caseId, drugId, batchNumber, quantity, reason) => {
        const state = get();
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const batch = state.batches.find(b => b.batchNumber === batchNumber);
        const drugName = batch?.drugName || 'Medication';

        // Re-credit batch
        const updatedBatches = state.batches.map(b => b.batchNumber === batchNumber ? { ...b, stockQuantity: b.stockQuantity + quantity } : b);

        // Update inventory item
        useInventoryStore.getState().updateStock(drugId, quantity);

        // Log return movement
        const returnMovement: StockMovement = {
          id: `sm-${Date.now()}`,
          drugId,
          drugName,
          movementType: 'RETURN',
          quantity,
          batchNumber,
          reference: `Return: ${caseId} (${reason})`,
          date: nowTime,
          performedBy: 'Suresh Shah'
        };

        // Auto-log Special Note to Patient Record
        const patientStore = usePatientStore.getState();
        const targetPrescription = state.prescriptions.find(p => p.caseId.toLowerCase() === caseId.toLowerCase());
        if (targetPrescription) {
          const patient = patientStore.patients.find(p => p.id === targetPrescription.patientId);
          if (patient) {
            const specialNote = `${new Date().toLocaleDateString('en-GB')}/Pharmacy Return: ${drugName} (Qty: ${quantity}) — ${reason}`;
            patientStore.updatePatient(patient.id, {
              specialNotes: [...(patient.specialNotes || []), specialNote]
            });
          }
        }

        set(s => ({
          batches: updatedBatches,
          movements: [returnMovement, ...s.movements]
        }));
        notifyTabSync('doctor-pharmacy');
      },

      disposeBatch: (batchId, reason) => {
        const state = get();
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const batch = state.batches.find(b => b.id === batchId);
        if (!batch) return;

        const disposedQty = batch.stockQuantity;
        useInventoryStore.getState().updateStock(batch.drugId, -disposedQty);

        const disposalMovement: StockMovement = {
          id: `sm-${Date.now()}`,
          drugId: batch.drugId,
          drugName: batch.drugName,
          movementType: 'DISPOSAL',
          quantity: -disposedQty,
          batchNumber: batch.batchNumber,
          reference: `Quarantine Write-Off (${reason})`,
          date: nowTime,
          performedBy: 'Suresh Shah'
        };

        set(s => ({
          batches: s.batches.map(b => b.id === batchId ? { ...b, isQuarantined: true, stockQuantity: 0 } : b),
          movements: [disposalMovement, ...s.movements]
        }));
        notifyTabSync('doctor-pharmacy');
      }
    }),
    {
      name: 'doctor-pharmacy',
      storage: safeStorage,
    }
  )
);



interface AdminState {
  staff: StaffMember[];
  attendance: AttendanceRecord[];
  procedures: ProcedureMaster[];
  labTests: LabTestMaster[];
  consentTemplates: ConsentTemplate[];
  expenses: ClinicExpense[];
  sessions: SecuritySession[];
  securityEvents: SecurityEvent[];
  notifications: NotificationTemplate[];
  settings: ClinicSettings;
  holidays: HolidaySchedule[];
  isPanicLockdown: boolean;

  // Staff & HRMS
  addStaff: (member: Omit<StaffMember, 'id' | 'joinedDate'>) => void;
  updateStaff: (id: string, updates: Partial<StaffMember>) => void;
  toggleStaffStatus: (id: string) => void;
  logAttendance: (record: Omit<AttendanceRecord, 'id'>) => void;

  // Procedures
  addProcedure: (proc: Omit<ProcedureMaster, 'id'>) => void;
  updateProcedure: (id: string, updates: Partial<ProcedureMaster>) => void;
  deleteProcedure: (id: string) => void;
  toggleProcedureStatus: (id: string) => void;

  // Lab Tests (Single Source of Truth Catalog)
  addLabTest: (test: Omit<LabTestMaster, 'id'>) => LabTestMaster;
  updateLabTest: (id: string, updates: Partial<LabTestMaster>) => void;
  deleteLabTest: (id: string) => void;
  toggleLabTestStatus: (id: string) => void;
  toggleLabTestOrderable: (id: string) => void;
  addLabTestParameter: (labTestId: string, param: Omit<LabTestParameter, 'id' | 'labTestId'>) => void;
  updateLabTestParameter: (labTestId: string, paramId: string, updates: Partial<LabTestParameter>) => void;
  removeLabTestParameter: (labTestId: string, paramId: string) => void;

  // Expenses
  addExpense: (expense: Omit<ClinicExpense, 'id'>) => void;
  updateExpense: (id: string, partial: Partial<ClinicExpense>) => void;
  deleteExpense: (id: string) => void;
  toggleExpenseStatus: (id: string) => void;
  seedExpenses: (force?: boolean) => void;

  // Consent & Notifications
  updateConsentTemplate: (id: string, content: string) => void;
  toggleNotificationTemplate: (id: string) => void;

  // Settings & Security
  updateSettings: (settings: Partial<ClinicSettings>) => void;
  terminateSession: (sessionId: string) => void;
  triggerPanicLockdown: (activate: boolean) => void;

  // Holidays
  addHoliday: (holiday: Omit<HolidaySchedule, 'id'>) => void;
  removeHoliday: (id: string) => void;
}

export const useAdminStore = create<AdminState>()(
  persist(
    (set) => ({
      staff: INITIAL_STAFF,
      attendance: INITIAL_ATTENDANCE,
      procedures: INITIAL_PROCEDURES,
      labTests: INITIAL_LAB_TESTS,
      consentTemplates: INITIAL_CONSENT_TEMPLATES,
      expenses: INITIAL_EXPENSES,
      sessions: INITIAL_SECURITY_SESSIONS,
      securityEvents: INITIAL_SECURITY_EVENTS,
      notifications: INITIAL_NOTIFICATION_TEMPLATES,
      settings: INITIAL_CLINIC_SETTINGS,
      holidays: INITIAL_HOLIDAYS,
      isPanicLockdown: false,

      addStaff: (member) => {
        const newMember: StaffMember = {
          ...member,
          id: `st-${Date.now()}`,
          joinedDate: new Date().toISOString().split('T')[0]
        };
        set(s => ({ staff: [newMember, ...s.staff] }));
        notifyTabSync('doctor-admin');
      },

      updateStaff: (id, updates) => {
        set(s => ({ staff: s.staff.map(m => m.id === id ? { ...m, ...updates } : m) }));
        notifyTabSync('doctor-admin');
      },

      toggleStaffStatus: (id) => {
        set(s => ({
          staff: s.staff.map(m => m.id === id ? {
            ...m,
            status: m.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
          } : m)
        }));
        notifyTabSync('doctor-admin');
      },

      logAttendance: (record) => {
        const newRecord: AttendanceRecord = {
          ...record,
          id: `att-${Date.now()}`
        };
        set(s => ({ attendance: [newRecord, ...s.attendance] }));
        notifyTabSync('doctor-admin');
      },

      addProcedure: (proc) => {
        const newProc: ProcedureMaster = {
          ...proc,
          id: `proc-${Date.now()}`,
          isActive: proc.isActive !== undefined ? proc.isActive : true
        };
        set(s => ({ procedures: [newProc, ...s.procedures] }));
        notifyTabSync('doctor-admin');
      },

      updateProcedure: (id, updates) => {
        set(s => ({ procedures: s.procedures.map(p => p.id === id ? { ...p, ...updates } : p) }));
        notifyTabSync('doctor-admin');
      },

      deleteProcedure: (id) => {
        set(s => ({ procedures: s.procedures.filter(p => p.id !== id) }));
        notifyTabSync('doctor-admin');
      },

      toggleProcedureStatus: (id) => {
        set(s => ({
          procedures: s.procedures.map(p => p.id === id ? { ...p, isActive: p.isActive === false ? true : false } : p)
        }));
        notifyTabSync('doctor-admin');
      },

      addLabTest: (test) => {
        const newTest: LabTestMaster = {
          ...test,
          id: `lab-${Date.now()}`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        set(s => ({ labTests: [newTest, ...s.labTests] }));
        notifyTabSync('doctor-admin');
        try {
          if (newTest.isActive && newTest.isOrderable) {
            useInvestigationCatalogStore.getState().addTest({
              id: newTest.id,
              name: newTest.name,
              category: newTest.category as any,
              price: newTest.price,
              unit: newTest.unit || 'Standard',
              normalRange: newTest.normalRange || 'Standard',
              specimenTube: newTest.container || newTest.specimenTube,
              instructions: newTest.instructions
            });
          }
        } catch {}
        return newTest;
      },

      updateLabTest: (id, updates) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === id ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      deleteLabTest: (id) => {
        set(s => ({ labTests: s.labTests.filter(t => t.id !== id) }));
        notifyTabSync('doctor-admin');
        try {
          useInvestigationCatalogStore.getState().deleteTest(id);
        } catch {}
      },

      toggleLabTestStatus: (id) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === id ? { ...t, isActive: !t.isActive, updatedAt: new Date().toISOString() } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      toggleLabTestOrderable: (id) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === id ? { ...t, isOrderable: !t.isOrderable, updatedAt: new Date().toISOString() } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      addLabTestParameter: (labTestId, param) => {
        const newParam: LabTestParameter = {
          ...param,
          id: `p-${Date.now()}`,
          labTestId,
          displayOrder: param.displayOrder ?? 99,
          isActive: param.isActive ?? true
        };
        set(s => ({
          labTests: s.labTests.map(t => t.id === labTestId ? {
            ...t,
            parameters: [...(t.parameters || []), newParam],
            updatedAt: new Date().toISOString()
          } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      updateLabTestParameter: (labTestId, paramId, updates) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === labTestId ? {
            ...t,
            parameters: (t.parameters || []).map(p => p.id === paramId ? { ...p, ...updates } : p),
            updatedAt: new Date().toISOString()
          } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      removeLabTestParameter: (labTestId, paramId) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === labTestId ? {
            ...t,
            parameters: (t.parameters || []).filter(p => p.id !== paramId),
            updatedAt: new Date().toISOString()
          } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      addExpense: (expense) => {
        const newExpense: ClinicExpense = {
          ...expense,
          id: `exp-${Date.now()}`,
          status: expense.status || 'PAID'
        };
        set(s => ({ expenses: [newExpense, ...s.expenses] }));
        notifyTabSync('doctor-admin');
      },

      updateExpense: (id, partial) => {
        set(s => ({
          expenses: s.expenses.map(e => e.id === id ? { ...e, ...partial } : e)
        }));
        notifyTabSync('doctor-admin');
      },

      deleteExpense: (id) => {
        set(s => ({
          expenses: s.expenses.filter(e => e.id !== id)
        }));
        notifyTabSync('doctor-admin');
      },

      toggleExpenseStatus: (id) => {
        set(s => ({
          expenses: s.expenses.map(e => {
            if (e.id !== id) return e;
            const nextStatus = e.status === 'PENDING' ? 'PAID' : 'PENDING';
            return { ...e, status: nextStatus };
          })
        }));
        notifyTabSync('doctor-admin');
      },

      seedExpenses: (force = false) => {
        set(s => {
          if (force || !s.expenses || s.expenses.length < INITIAL_EXPENSES.length) {
            // Merge or replace
            const existingIds = new Set((s.expenses || []).map(e => e.id));
            const missing = INITIAL_EXPENSES.filter(ie => !existingIds.has(ie.id));
            if (force) return { expenses: INITIAL_EXPENSES };
            return { expenses: [...(s.expenses || []), ...missing] };
          }
          return s;
        });
        notifyTabSync('doctor-admin');
      },

      updateConsentTemplate: (id, content) => {
        set(s => ({
          consentTemplates: s.consentTemplates.map(c => c.id === id ? {
            ...c,
            content,
            lastUpdated: new Date().toISOString().split('T')[0]
          } : c)
        }));
        notifyTabSync('doctor-admin');
      },

      toggleNotificationTemplate: (id) => {
        set(s => ({
          notifications: s.notifications.map(n => n.id === id ? {
            ...n,
            isEnabled: !n.isEnabled
          } : n)
        }));
        notifyTabSync('doctor-admin');
      },

      updateSettings: (newSettings) => {
        set(s => ({ settings: { ...s.settings, ...newSettings } }));
        notifyTabSync('doctor-admin');
      },

      terminateSession: (sessionId) => {
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        set(s => ({
          sessions: s.sessions.map(sess => sess.id === sessionId ? { ...sess, status: 'TERMINATED' } : sess),
          securityEvents: [
            {
              id: `ev-${Date.now()}`,
              timestamp: nowTime,
              eventType: 'THREAT_BLOCKED',
              severity: 'HIGH',
              sourceIp: s.sessions.find(x => x.id === sessionId)?.ipAddress || '0.0.0.0',
              description: `Superadmin manually terminated session ${sessionId} (${s.sessions.find(x => x.id === sessionId)?.userName})`,
              actionTaken: 'JWT Token Revoked & Socket Disconnected'
            },
            ...s.securityEvents
          ]
        }));
        notifyTabSync('doctor-admin');
      },

      triggerPanicLockdown: (activate) => {
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        set(s => ({
          isPanicLockdown: activate,
          securityEvents: [
            {
              id: `ev-${Date.now()}`,
              timestamp: nowTime,
              eventType: 'ANOMALOUS_ACCESS',
              severity: 'CRITICAL',
              sourceIp: '127.0.0.1 (Admin Console)',
              description: activate
                ? 'GLOBAL PANIC LOCKDOWN INITIATED: Non-admin sessions frozen, database switched to READ-ONLY.'
                : 'GLOBAL PANIC LOCKDOWN LIFTED: Clinical terminals resumed normal operations.',
              actionTaken: activate ? 'All Active Tokens Invalidate Except Superadmin' : 'Normal Operations Restored'
            },
            ...s.securityEvents
          ]
        }));
        notifyTabSync('doctor-admin');
      },

      addHoliday: (holiday) => {
        const newHol: HolidaySchedule = {
          ...holiday,
          id: `hol-${Date.now()}`
        };
        set(s => ({ holidays: [...s.holidays, newHol] }));
        notifyTabSync('doctor-admin');
      },

      removeHoliday: (id) => {
        set(s => ({ holidays: s.holidays.filter(h => h.id !== id) }));
        notifyTabSync('doctor-admin');
      }
    }),
    {
      name: 'doctor-admin',
      storage: safeStorage,
    }
  )
);

export interface LabOrderState {
  orders: LabOrder[];
  createLabOrder: (order: Omit<LabOrder, 'id' | 'orderNumber' | 'orderedAt'>) => LabOrder;
  updateOrderStatus: (orderId: string, status: LabOrder['status']) => void;
  updateOrderItemStatus: (orderId: string, itemId: string, status: LabOrderItem['status']) => void;
  getOrdersByConsultation: (consultationId: string) => LabOrder[];
  getOrdersByPatient: (patientId: string) => LabOrder[];
}

export const useLabOrderStore = create<LabOrderState>()(
  persist(
    (set, get) => ({
      orders: INITIAL_LAB_ORDERS,
      createLabOrder: (order) => {
        const orderNumber = `LAB-ORD-${Date.now().toString().slice(-5)}`;
        const newOrder: LabOrder = {
          ...order,
          id: `ord-${Date.now()}`,
          orderNumber,
          orderedAt: new Date().toISOString(),
          items: order.items.map((item, idx) => ({
            ...item,
            id: item.id || `item-${Date.now()}-${idx}`
          }))
        };
        set(s => ({ orders: [newOrder, ...s.orders] }));
        notifyTabSync('doctor-lab-orders');
        return newOrder;
      },
      updateOrderStatus: (orderId, status) => {
        set(s => ({
          orders: s.orders.map(o => o.id === orderId ? { ...o, status } : o)
        }));
        notifyTabSync('doctor-lab-orders');
      },
      updateOrderItemStatus: (orderId, itemId, status) => {
        set(s => ({
          orders: s.orders.map(o => o.id === orderId ? {
            ...o,
            items: o.items.map(i => i.id === itemId ? { ...i, status } : i)
          } : o)
        }));
        notifyTabSync('doctor-lab-orders');
      },
      getOrdersByConsultation: (consultationId) => {
        return get().orders.filter(o => o.consultationId === consultationId);
      },
      getOrdersByPatient: (patientId) => {
        return get().orders.filter(o => o.patientId === patientId);
      }
    }),
    {
      name: 'doctor-lab-orders',
      storage: safeStorage,
    }
  )
);

// Cross-Tab & Cross-Window State Synchronization
if (typeof window !== 'undefined') {
  const syncStore = (key?: string | null) => {
    try {
      if (!key || key === 'doctor-patients') (usePatientStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-queue') (useQueueStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-appointments') (useAppointmentStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-billing') (useBillingStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-consultation') (useConsultationStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-pharmacy') (usePharmacyStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-clinical') (useClinicalStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-lab') (useLabStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-lab-orders') (useLabOrderStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-inventory') (useInventoryStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-investigation-catalog') (useInvestigationCatalogStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-procedure-catalog') (useProcedureCatalogStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-admin') (useAdminStore as any).persist?.rehydrate?.();
    } catch {}
  };

  window.addEventListener('storage', (e) => {
    if (e.key) syncStore(e.key);
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('doctor_medflow_sync');
      bc.onmessage = (e) => {
        if (e.data?.tabId === CURRENT_TAB_ID) return;
        if (e.data?.key) syncStore(e.data.key);
        if (e.data?.eventData && e.data?.key === 'doctor-queue') {
          useQueueStore.setState({ lastEvent: e.data.eventData });
        }
      };
    } catch {}
  }
}

export const resetAllStoresToDefault = () => {
  if (typeof window !== 'undefined') {
    const keys = [
      'doctor-patients', 'doctor-queue', 'doctor-appointments',
      'doctor-billing', 'doctor-clinical', 'doctor-lab', 'doctor-lab-orders',
      'doctor-inventory', 'doctor-investigation-catalog',
      'doctor-procedure-catalog', 'doctor-followup', 'doctor-leaves',
      'doctor-chat', 'doctor-consultation', 'doctor-pharmacy',
      'doctor-admin'
    ];
    keys.forEach(k => {
      try { localStorage.removeItem(k); } catch {}
    });
    window.location.reload();
  }
};

// ============================================================
// Helpers
// ============================================================

export { PATIENTS, QUEUE_ENTRIES, BILLS, NOTIFICATIONS, SLOTS };




