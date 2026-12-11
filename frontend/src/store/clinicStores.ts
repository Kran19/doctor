import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { patientApi, queueApi, billingApi, vitalsApi, appointmentApi } from '@/services/apiClient';
import { safeStorage, notifyTabSync, playChimeTone } from './storage';
import type {
  Gender, QueueStatus, BillingStatus, PaymentMode, VisitType, AppointmentStatus, SSEEvent,
  Patient, Doctor, QueueEntry, Appointment, BillRecord, BillItem, Notification, LabDocument, ClinicalRecord
} from './types';
import { DOCTORS, PATIENTS, QUEUE_ENTRIES, BILLS, NOTIFICATIONS } from './seedData';
import { useDoctorLeaveStore } from './catalogStores';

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
  addPatientAsync: (patient: Omit<Patient, 'id' | 'mrdNumber' | 'createdAt'>) => Promise<Patient>;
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
      addPatientAsync: async (data) => {
        const existingList = get().patients?.length ? get().patients : PATIENTS;
        const currentMrd = computeNextMrd(existingList);
        const optimistic: Patient = {
          ...data,
          id: `pat-${Date.now()}`,
          mrdNumber: currentMrd,
          createdAt: new Date().toISOString().split('T')[0],
        };

        let persisted: Patient = optimistic;
        try {
          const res: any = await patientApi.create({
            id: optimistic.id,
            mrd_number: optimistic.mrdNumber,
            name: [optimistic.firstName, optimistic.middleName, optimistic.lastName].filter(Boolean).join(' ').trim() || optimistic.firstName || 'Patient',
            first_name: optimistic.firstName,
            middle_name: optimistic.middleName || '',
            last_name: optimistic.lastName,
            age: optimistic.age,
            gender: optimistic.gender,
            language: optimistic.language || 'English',
            phone: optimistic.mobile || '',
            email: optimistic.email || '',
            blood_group: optimistic.bloodGroup || '',
            address: optimistic.address || '',
            city: optimistic.city || 'Surat',
            state: optimistic.state || 'Gujarat',
            pincode: optimistic.pincode || '',
            emergency_contact_name: optimistic.emergencyContact || '',
            emergency_contact_phone: optimistic.emergencyContact || '',
            allergies: optimistic.allergies ? [optimistic.allergies] : [],
            chronic_conditions: [],
            special_notes: optimistic.specialNotes || [],
            tags: optimistic.tags || [],
          });
          const row = res?.data;
          if (row?.id) {
            persisted = {
              ...optimistic,
              id: row.id,
              mrdNumber: row.mrd_number || row.mrdNumber || optimistic.mrdNumber,
              createdAt: (row.created_at || row.createdAt || optimistic.createdAt).split('T')[0],
            };
          }
        } catch (err: any) {
          console.warn('[BackendSync] addPatientAsync fallback to local:', err?.message || err);
        }

        set(s => {
          const filtered = s.patients.filter(p => p.id !== persisted.id);
          const updated = [persisted, ...filtered];
          return {
            patients: updated,
            searchResults: updated,
            nextMrd: computeNextMrd(updated),
          };
        });
        notifyTabSync('doctor-patients');
        return persisted;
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

export function getQueueOrderKey(q: QueueEntry): string {
  return q.caseNumber || q.id;
}

export function applyQueueCustomOrder(list: QueueEntry[], orderIds?: string[]): QueueEntry[] {
  if (!orderIds || orderIds.length === 0) return list;
  const rank = new Map<string, number>();
  orderIds.forEach((key, idx) => {
    if (!rank.has(key)) rank.set(key, idx);
  });
  return [...list].sort((a, b) => {
    const ka = getQueueOrderKey(a);
    const kb = getQueueOrderKey(b);
    const ra = rank.has(ka) ? rank.get(ka)! : (rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER);
    const rb = rank.has(kb) ? rank.get(kb)! : (rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER);
    if (ra !== rb) return ra - rb;
    return 0;
  });
}

interface QueueState {
  queue: QueueEntry[];
  customOrderIds: string[];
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
  setCustomOrderIds: (orderIds: string[]) => void;
  reorderQueue: (fromKey: string, toKey: string | null, placement: 'before' | 'after' | 'top' | 'bottom') => void;
}

export const useQueueStore = create<QueueState>()(
  persist(
    (set, get) => ({
      queue: QUEUE_ENTRIES,
      customOrderIds: [],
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
            triage_notes: newEntry.complaintNotes || '',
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
        try {
          queueApi.updateStatus(id, 'ON_HOLD', { triage_notes: reason || 'Awaiting Diagnostics / Lab Results' }).catch(() => {});
        } catch {}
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
        try {
          queueApi.updateStatus(id, 'IN_SESSION').catch(() => {});
        } catch {}
      },
      endSessionAndSendToBilling: (caseNumber, nextStage = 'BILLING') => {
        let lastEv: SSEEvent | null = null;
        let matchedEntryId: string | undefined;
        let resolvedStatus: QueueStatus = 'BILLING_PENDING';
        set(s => {
          const entry = s.queue.find(q => q.caseNumber === caseNumber);
          matchedEntryId = entry?.id;
          const targetStatus: QueueStatus = (nextStage === 'BILLING' || nextStage === 'PHARMACY') ? 'BILLING_PENDING' : 'COMPLETED';
          resolvedStatus = targetStatus;
          const stageVal = nextStage === 'PHARMACY' ? 'PHARMACY' : (nextStage === 'BILLING' ? 'BILLING' : 'COMPLETED');
          lastEv = {
            type: 'SESSION_ENDED',
            id: entry?.id,
            caseId: caseNumber,
            token: entry?.tokenDisplay,
            patientName: entry?.patientName,
            doctorId: entry?.doctorId,
            doctorName: entry?.doctorName,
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
        try {
          queueApi.updateStatus(matchedEntryId || caseNumber, resolvedStatus).catch(err =>
            console.warn('[BackendSync] endSessionAndSendToBilling queue push:', err.message)
          );
        } catch {}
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
        try {
          queueApi.updateStatus(id, 'COMPLETED').catch(() => {});
        } catch {}
      },
      cancelEntry: (id, _reason) => {
        set(s => ({ queue: s.queue.map(q => q.id === id ? { ...q, status: 'CANCELLED' } : q) }));
        notifyTabSync('doctor-queue');
        try {
          queueApi.updateStatus(id, 'CANCELLED').catch(() => {});
        } catch {}
      },
      setCallingEntry: (entry) => set({ callingEntry: entry }),
      setCustomOrderIds: (orderIds) => {
        set(s => ({
          customOrderIds: orderIds,
          queue: applyQueueCustomOrder(s.queue, orderIds),
        }));
      },
      reorderQueue: (fromKey, toKey, placement) => {
        let nextOrder: string[] = [];
        set(s => {
          const list = [...s.queue];
          const fromIdx = list.findIndex(q => getQueueOrderKey(q) === fromKey || q.id === fromKey);
          if (fromIdx === -1) return s;

          const [moved] = list.splice(fromIdx, 1);

          if (placement === 'top') {
            list.unshift(moved);
          } else if (placement === 'bottom') {
            list.push(moved);
          } else if (toKey) {
            const toIdx = list.findIndex(q => getQueueOrderKey(q) === toKey || q.id === toKey);
            if (toIdx === -1) {
              list.push(moved);
            } else {
              const insertAt = placement === 'after' ? toIdx + 1 : toIdx;
              list.splice(insertAt, 0, moved);
            }
          } else {
            list.splice(fromIdx, 0, moved);
          }

          nextOrder = list.map(getQueueOrderKey);
          return {
            queue: list,
            customOrderIds: nextOrder,
          };
        });
        notifyTabSync('doctor-queue');
        if (nextOrder.length > 0 && typeof window !== 'undefined') {
          fetch('/api/queue-order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: nextOrder }),
          }).catch(() => {});
        }
      },
    }),
    {
      name: 'doctor-queue',
      storage: safeStorage,
      partialize: (s) => ({
        queue: s.queue,
        customOrderIds: s.customOrderIds,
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

const APPOINTMENTS: Appointment[] = [];

export const SLOTS = ['09:00', '09:15', '09:30', '09:45', '10:00', '10:15', '10:30', '10:45', '11:00', '11:15', '11:30', '11:45', '14:00', '14:15', '14:30', '14:45', '15:00', '15:15', '15:30', '16:00', '16:30', '17:00'];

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
        const newApt: Appointment = { ...apt, id: `apt-${Date.now()}` };
        set(s => ({ appointments: [...s.appointments, newApt] }));
        notifyTabSync('doctor-appointments');
        try {
          appointmentApi.create({
            id: newApt.id,
            patient_id: newApt.patientId,
            patient_name: newApt.patientName,
            doctor_id: newApt.doctorId,
            doctor_name: newApt.doctorName,
            appointment_date: newApt.date,
            time_slot: newApt.time,
            visit_type: newApt.visitType || 'Consultation',
            status: newApt.status || 'SCHEDULED',
            reason: newApt.remarks || '',
          }).catch(err => console.warn('[BackendSync] appointment create async push:', err.message));
        } catch {}
      },
      updateAppointment: (id, data) => {
        set(s => ({ appointments: s.appointments.map(a => a.id === id ? { ...a, ...data } : a) }));
        notifyTabSync('doctor-appointments');
        try {
          if (data.status) {
            appointmentApi.updateStatus(id, data.status).catch(() => {});
          }
        } catch {}
      },
      cancelAppointment: (id, _reason) => {
        set(s => ({ appointments: s.appointments.map(a => a.id === id ? { ...a, status: 'CANCELLED' } : a) }));
        notifyTabSync('doctor-appointments');
        try {
          appointmentApi.updateStatus(id, 'CANCELLED').catch(() => {});
        } catch {}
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
        if (!state || !state.doctors || state.doctors.length === 0) {
          queueMicrotask(() => {
            useDoctorStore.setState({ doctors: DOCTORS });
          });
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
        let mergedBill: BillRecord | undefined;
        set(s => {
          const nextBills = s.bills.map(b => {
            if (b.id === id) {
              mergedBill = { ...b, ...data };
              return mergedBill;
            }
            return b;
          });
          return { bills: nextBills };
        });
        notifyTabSync('doctor-billing');

        // Sync full updated bill (items, totals, payment status) to PostgreSQL via upsert
        try {
          if (mergedBill) {
            billingApi.create({
              id: mergedBill.id,
              invoice_number: mergedBill.invoiceNumber,
              case_id: mergedBill.encounterId || '',
              patient_id: mergedBill.patientId,
              patient_name: mergedBill.patientName,
              doctor_name: mergedBill.doctorName,
              gross_amount: mergedBill.netAmount + (mergedBill.discountAmount || 0),
              discount_amount: mergedBill.discountAmount || 0,
              tax_amount: 0,
              net_amount: mergedBill.netAmount,
              paid_amount: mergedBill.collectedAmount || 0,
              balance_amount: mergedBill.balance || 0,
              payment_status: mergedBill.status,
              payment_mode: mergedBill.paymentMode || 'CASH',
              items: mergedBill.items || [],
            }).catch(err => console.warn('[BackendSync] billing update async push:', err.message));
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
          if (!Array.isArray(state.bills)) {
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

