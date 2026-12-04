import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { consultationApi } from '@/services/apiClient';
import { safeStorage, safeSaveProceduresCache, notifyTabSync } from './storage';
import type { Patient, Doctor } from './types';
import {
  DEFAULT_TREATMENT_SESSIONS,
  DEFAULT_TREATMENT_PROTOCOL,
  parseAnyDate,
  formatToDDMMYYYY,
  addDaysToFormattedDate,
  type ConsultationSession,
  type PrescriptionItem,
  type PrescriptionVisibility,
  type ProcedurePrescriptionItem,
  type ProcedureExecutionItem,
  type TreatmentProtocol,
  type ClinicalProcedure,
  type ClinicalSession,
  type ClinicalSubSection,
  type ClinicalImage
} from './catalogStores';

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
  setProtocolAndSessions: (caseId: string, protocol: TreatmentProtocol, sessions: ProcedureExecutionItem[]) => void;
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

      addInvestigation: (item) => {
        set(s => {
          if (!s.activeSession) return s;
          const currentInvs = s.activeSession.investigations || [];
          const updated = { ...s.activeSession, investigations: [...currentInvs, item] };
          return {
            activeSession: updated,
            sessions: { ...s.sessions, [updated.caseId]: updated }
          };
        });
        notifyTabSync('doctor-consultation');
      },

      removeInvestigation: (testId) => {
        set(s => {
          if (!s.activeSession) return s;
          const currentInvs = s.activeSession.investigations || [];
          const updated = { ...s.activeSession, investigations: currentInvs.filter(i => i.testId !== testId) };
          return {
            activeSession: updated,
            sessions: { ...s.sessions, [updated.caseId]: updated }
          };
        });
        notifyTabSync('doctor-consultation');
      },

      updateInvestigationNote: (testId, notes) => {
        set(s => {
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
        });
        notifyTabSync('doctor-consultation');
      },

      addPrescription: (item) => {
        set(s => {
          if (!s.activeSession) return s;
          const current = s.activeSession.prescriptions || [];
          if (current.some(p => p.id === item.id)) return s;
          const updated = { ...s.activeSession, prescriptions: [...current, item] };
          return {
            activeSession: updated,
            sessions: { ...s.sessions, [updated.caseId]: updated }
          };
        });
        notifyTabSync('doctor-consultation');
      },

      removePrescription: (id) => {
        set(s => {
          if (!s.activeSession) return s;
          const updated = { ...s.activeSession, prescriptions: s.activeSession.prescriptions.filter(p => p.id !== id) };
          return {
            activeSession: updated,
            sessions: { ...s.sessions, [updated.caseId]: updated }
          };
        });
        notifyTabSync('doctor-consultation');
      },

      updatePrescription: (id, updates) => {
        set(s => {
          if (!s.activeSession) return s;
          const updated = {
            ...s.activeSession,
            prescriptions: s.activeSession.prescriptions.map(p => p.id === id ? { ...p, ...updates } : p)
          };
          return {
            activeSession: updated,
            sessions: { ...s.sessions, [updated.caseId]: updated }
          };
        });
        notifyTabSync('doctor-consultation');
      },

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

      addProcedurePrescription: (item) => {
        set(s => {
          if (!s.activeSession) return s;
          const current = s.activeSession.procedurePrescriptions || [];
          if (current.some(p => p.id === item.id)) return s;
          const updated = { ...s.activeSession, procedurePrescriptions: [...current, item] };
          return {
            activeSession: updated,
            sessions: { ...s.sessions, [updated.caseId]: updated }
          };
        });
        notifyTabSync('doctor-consultation');
      },

      removeProcedurePrescription: (id) => {
        set(s => {
          if (!s.activeSession) return s;
          const current = s.activeSession.procedurePrescriptions || [];
          const updated = { ...s.activeSession, procedurePrescriptions: current.filter(p => p.id !== id) };
          return {
            activeSession: updated,
            sessions: { ...s.sessions, [updated.caseId]: updated }
          };
        });
        notifyTabSync('doctor-consultation');
      },

      updateProcedurePrescription: (id, updates) => {
        set(s => {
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
        });
        notifyTabSync('doctor-consultation');
      },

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
        const existing = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId, protocol.patientId);
        const existingProcs = Array.isArray(existing.procedures) ? [...existing.procedures] : [];

        // Always preserve completed / paid sessions from earlier visits!
        const preservedSessions = existingProcs.filter(
          p => p.status === 'Done' || p.paymentStatus === 'Done' || p.paymentStatus === 'Paid'
        );

        const count = Math.max(preservedSessions.length, Math.max(1, Number(protocol.totalSessions) || 1));
        const interval = Math.max(1, Number(protocol.intervalDays) || 20);
        const startParsed = parseAnyDate(protocol.startDate || new Date().toISOString().split('T')[0]);
        const afterPrice = Number(protocol.afterDiscountPrice) || Number(protocol.total) || 0;
        const rate = Number(protocol.ratePerSession) || (count > 0 ? Math.round(afterPrice / count) : 0);

        const newProcedures: ProcedureExecutionItem[] = [];
        let nextDate = formatToDDMMYYYY(startParsed);

        for (let i = 1; i <= count; i++) {
          const prevSession = existingProcs[i - 1];
          const isLocked = Boolean(
            prevSession &&
            (prevSession.status === 'Done' || prevSession.paymentStatus === 'Done' || prevSession.paymentStatus === 'Paid')
          );

          if (isLocked && prevSession) {
            // Keep historical executed session intact across upgrades & visits
            newProcedures.push({
              ...prevSession,
              sessionNumber: i,
              totalSessions: count,
              sessionsCount: `${i}/${count}`,
              intervalDays: interval,
            });
            const anchor = prevSession.performanceDate || prevSession.scheduledDate || nextDate;
            nextDate = addDaysToFormattedDate(anchor, interval);
          } else {
            newProcedures.push({
              ...(prevSession || {}),
              id: prevSession?.id || `proc-${caseId}-${i}-${Date.now().toString(36)}`,
              caseId,
              patientId: protocol.patientId || existing.patientId,
              procedureName: protocol.procedureName || prevSession?.procedureName || 'Clinical Procedure',
              scheduledDate: nextDate,
              performanceDate: prevSession?.performanceDate || '',
              sessionsCount: `${i}/${count}`,
              sessionNumber: i,
              totalSessions: count,
              therapist: protocol.therapist || prevSession?.therapist || existing.doctorName || 'Dr. Raj Valaki',
              bodyPart: protocol.bodyPart || prevSession?.bodyPart || '',
              intervalDays: interval,
              status: prevSession?.status === 'Delayed' ? 'Delayed' : 'Pending',
              paymentStatus: prevSession?.paymentStatus === 'Partially Paid' ? 'Partially Paid' : 'Pending',
              rate,
              price: rate,
              skinType: prevSession?.skinType ?? '',
              unit: prevSession?.unit ?? '',
              power: prevSession?.power ?? '',
              waveLength: prevSession?.waveLength ?? '',
              pulseDuration: prevSession?.pulseDuration ?? '',
              spotSize: prevSession?.spotSize ?? '',
              pulseImpulse: prevSession?.pulseImpulse ?? '',
              thickness: prevSession?.thickness ?? '',
              density: prevSession?.density ?? '',
              dotDensity: prevSession?.dotDensity ?? '',
              shotsFired: prevSession?.shotsFired ?? '',
              remark: prevSession?.remark || `Session ${i} scheduled (${interval}d interval).`
            });
            nextDate = addDaysToFormattedDate(nextDate, interval);
          }
        }

        const updatedProtocol: TreatmentProtocol = {
          ...protocol,
          totalSessions: count,
          afterDiscountPrice: afterPrice,
          total: afterPrice,
          ratePerSession: rate,
          updatedAt: new Date().toISOString(),
        };

        const updatedSession: ConsultationSession = {
          ...existing,
          treatmentProtocol: updatedProtocol,
          procedures: newProcedures,
        };

        notifyTabSync('treatment-protocol');
        notifyTabSync('doctor-consultation');

        return {
          activeSession: s.activeSession?.caseId === caseId ? updatedSession : s.activeSession,
          sessions: { ...s.sessions, [caseId]: updatedSession }
        };
      }),

      setProtocolAndSessions: (caseId, protocol, sessions) => set(s => {
        const existing = getOrCreateConsultationSession(s.sessions, s.activeSession, caseId, protocol.patientId);
        const updatedSession: ConsultationSession = {
          ...existing,
          treatmentProtocol: { ...protocol, updatedAt: protocol.updatedAt || new Date().toISOString() },
          procedures: Array.isArray(sessions) ? sessions : [],
        };
        notifyTabSync('treatment-protocol');
        notifyTabSync('doctor-consultation');
        return {
          activeSession: s.activeSession?.caseId === caseId ? updatedSession : s.activeSession,
          sessions: { ...s.sessions, [caseId]: updatedSession },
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

