import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';
import { QueueService } from './queueService';

export interface ConsultationEncounter {
  id: string;
  case_id: string;
  patient_id: string;
  queue_id?: string;
  doctor_id?: string;
  doctor_name?: string;
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED' | 'LOCKED';
  chief_complaints?: any[];
  hpi?: string;
  past_medical_history?: string;
  physical_examination?: any;
  provisional_diagnosis?: string;
  final_diagnosis?: string;
  icd10_codes?: string[];
  clinical_notes?: string;
  investigation_advice?: string;
  return_interval_days?: number;
  return_date?: string;
  doctor_directives?: string;
  department?: string;
  vitals?: any;
  prescriptions?: any[];
  procedures?: any[];
  investigations?: any[];
  started_at?: string;
  completed_at?: string;
  created_at?: string;
  updated_at?: string;
}

export class ConsultationService {
  static async getByPatientId(patientId: string): Promise<any[]> {
    if (isPostgresAvailable()) {
      try {
        const cRes = await query(
          `SELECT * FROM consultations WHERE patient_id = $1 ORDER BY COALESCE(completed_at, updated_at, created_at) DESC`,
          [patientId]
        );
        if (cRes.rows.length > 0) {
          const hydrated = await Promise.all(
            cRes.rows.map(async (consultation: any) => {
              const cId = consultation.case_id;
              const [rxRes, procRes, labRes, vitRes] = await Promise.all([
                query('SELECT * FROM prescriptions WHERE case_id = $1', [cId]),
                query('SELECT * FROM clinical_procedures WHERE case_id = $1', [cId]),
                query('SELECT * FROM lab_investigations WHERE case_id = $1', [cId]),
                query('SELECT * FROM vitals WHERE case_id = $1 ORDER BY recorded_at DESC LIMIT 1', [cId]),
              ]);
              return {
                ...consultation,
                prescriptions: rxRes.rows,
                procedures: procRes.rows,
                investigations: labRes.rows,
                vitals: vitRes.rows[0] || null,
              };
            })
          );
          return hydrated;
        }
        return [];
      } catch (e: any) {
        console.warn('[ConsultationService] Postgres getByPatientId error:', e.message);
      }
    }

    const store = getFallbackStore();
    const list = (store.consultations || []).filter((c: any) => c.patient_id === patientId);
    const hydrated = list.map((consultation: any) => {
      const cId = consultation.case_id;
      const storeRx = (store.prescriptions || []).filter((p: any) => p.case_id === cId);
      const storeProcs = (store.clinical_procedures || []).filter((p: any) => p.case_id === cId);
      const storeLabs = (store.lab_investigations || []).filter((i: any) => i.case_id === cId);
      const storeVitals = (store.vitals || []).find((v: any) => v.case_id === cId) || null;
      return {
        ...consultation,
        prescriptions: storeRx.length > 0 ? storeRx : (consultation.prescriptions || []),
        procedures: storeProcs.length > 0 ? storeProcs : (consultation.procedures || []),
        investigations: storeLabs.length > 0 ? storeLabs : (consultation.investigations || []),
        vitals: storeVitals || consultation.vitals || null,
      };
    });

    return hydrated.sort((a: any, b: any) => {
      const ta = new Date(a.completed_at || a.updated_at || a.created_at || 0).getTime();
      const tb = new Date(b.completed_at || b.updated_at || b.created_at || 0).getTime();
      return tb - ta;
    });
  }

  static async getByCaseId(caseId: string): Promise<any | null> {
    if (isPostgresAvailable()) {
      try {
        const cRes = await query('SELECT * FROM consultations WHERE case_id = $1', [caseId]);
        if (cRes.rows.length > 0) {
          const consultation = cRes.rows[0];
          const [rxRes, procRes, labRes, vitRes] = await Promise.all([
            query('SELECT * FROM prescriptions WHERE case_id = $1', [caseId]),
            query('SELECT * FROM clinical_procedures WHERE case_id = $1', [caseId]),
            query('SELECT * FROM lab_investigations WHERE case_id = $1', [caseId]),
            query('SELECT * FROM vitals WHERE case_id = $1 ORDER BY recorded_at DESC LIMIT 1', [caseId]),
          ]);
          return {
            ...consultation,
            prescriptions: rxRes.rows,
            procedures: procRes.rows,
            investigations: labRes.rows,
            vitals: vitRes.rows[0] || null,
          };
        }
      } catch (e: any) {
        console.warn('[ConsultationService] Postgres getByCaseId error:', e.message);
      }
    }

    const store = getFallbackStore();
    const consultation = (store.consultations || []).find((c: any) => c.case_id === caseId);
    if (!consultation) return null;

    const storeRx = (store.prescriptions || []).filter((p: any) => p.case_id === caseId);
    const storeProcs = (store.clinical_procedures || []).filter((p: any) => p.case_id === caseId);
    const storeLabs = (store.lab_investigations || []).filter((i: any) => i.case_id === caseId);
    const storeVitals = [...(store.vitals || [])].reverse().find((v: any) => v.case_id === caseId) || null;

    return {
      ...consultation,
      prescriptions: storeRx.length > 0 ? storeRx : (consultation.prescriptions || []),
      procedures: storeProcs.length > 0 ? storeProcs : (consultation.procedures || []),
      investigations: storeLabs.length > 0 ? storeLabs : (consultation.investigations || []),
      vitals: storeVitals || consultation.vitals || null,
    };
  }

  static async saveDraft(caseId: string, data: Partial<ConsultationEncounter>): Promise<any> {
    const now = new Date().toISOString();
    const id = data.id || `cons-${Date.now()}`;

    if (isPostgresAvailable()) {
      try {
        const existing = await query('SELECT id FROM consultations WHERE case_id = $1', [caseId]);
        if (existing.rows.length > 0) {
          const sql = `
            UPDATE consultations SET
              chief_complaints = $1, hpi = $2, past_medical_history = $3,
              physical_examination = $4, provisional_diagnosis = $5,
              final_diagnosis = $6, icd10_codes = $7, clinical_notes = $8,
              investigation_advice = $9, return_interval_days = $10,
              return_date = $11, doctor_directives = $12, status = $13,
              updated_at = $14
            WHERE case_id = $15 RETURNING *;
          `;
          const res = await query(sql, [
            JSON.stringify(data.chief_complaints || []), data.hpi || '',
            data.past_medical_history || '', JSON.stringify(data.physical_examination || {}),
            data.provisional_diagnosis || '', data.final_diagnosis || '',
            JSON.stringify(data.icd10_codes || []), data.clinical_notes || '',
            data.investigation_advice || '', data.return_interval_days || null,
            data.return_date || null, data.doctor_directives || '',
            data.status || 'IN_PROGRESS', now, caseId
          ]);
          return res.rows[0];
        } else {
          const sql = `
            INSERT INTO consultations (
              id, case_id, patient_id, queue_id, doctor_id, doctor_name,
              status, chief_complaints, hpi, past_medical_history,
              physical_examination, provisional_diagnosis, final_diagnosis,
              icd10_codes, clinical_notes, investigation_advice,
              return_interval_days, return_date, doctor_directives,
              started_at, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
            RETURNING *;
          `;
          const res = await query(sql, [
            id, caseId, data.patient_id || '', data.queue_id || null,
            data.doctor_id || 'usr-doc-1', data.doctor_name || 'Dr. Arvind Shah',
            data.status || 'IN_PROGRESS', JSON.stringify(data.chief_complaints || []),
            data.hpi || '', data.past_medical_history || '',
            JSON.stringify(data.physical_examination || {}),
            data.provisional_diagnosis || '', data.final_diagnosis || '',
            JSON.stringify(data.icd10_codes || []), data.clinical_notes || '',
            data.investigation_advice || '', data.return_interval_days || null,
            data.return_date || null, data.doctor_directives || '',
            now, now, now
          ]);
          return res.rows[0];
        }
      } catch (e: any) {
        console.warn('[ConsultationService] Postgres saveDraft failed:', e.message);
      }
    }

    const store = getFallbackStore();
    const consultations = store.consultations || [];
    const idx = consultations.findIndex((c: any) => c.case_id === caseId);
    const existingRecord = idx >= 0 ? consultations[idx] : null;
    const isCompleted = data.status === 'COMPLETED' || data.status === 'LOCKED';

    const record = {
      id: existingRecord?.id || id,
      case_id: caseId,
      patient_id: data.patient_id || existingRecord?.patient_id || '',
      queue_id: data.queue_id ?? existingRecord?.queue_id,
      doctor_id: data.doctor_id || existingRecord?.doctor_id || 'usr-doc-1',
      doctor_name: data.doctor_name || existingRecord?.doctor_name || 'Dr. Arvind Shah',
      department: data.department || existingRecord?.department || 'Dermatology',
      status: data.status || existingRecord?.status || 'IN_PROGRESS',
      chief_complaints: data.chief_complaints ?? existingRecord?.chief_complaints ?? [],
      hpi: data.hpi ?? existingRecord?.hpi ?? '',
      past_medical_history: data.past_medical_history ?? existingRecord?.past_medical_history ?? '',
      physical_examination: data.physical_examination ?? existingRecord?.physical_examination ?? {},
      provisional_diagnosis: data.provisional_diagnosis ?? existingRecord?.provisional_diagnosis ?? '',
      final_diagnosis: data.final_diagnosis ?? existingRecord?.final_diagnosis ?? '',
      icd10_codes: data.icd10_codes ?? existingRecord?.icd10_codes ?? [],
      clinical_notes: data.clinical_notes ?? existingRecord?.clinical_notes ?? '',
      investigation_advice: data.investigation_advice ?? existingRecord?.investigation_advice ?? '',
      return_interval_days: data.return_interval_days ?? existingRecord?.return_interval_days,
      return_date: data.return_date ?? existingRecord?.return_date,
      doctor_directives: data.doctor_directives ?? existingRecord?.doctor_directives ?? '',
      vitals: data.vitals ?? existingRecord?.vitals ?? null,
      prescriptions: data.prescriptions ?? existingRecord?.prescriptions ?? [],
      procedures: data.procedures ?? existingRecord?.procedures ?? [],
      investigations: data.investigations ?? existingRecord?.investigations ?? [],
      started_at: existingRecord?.started_at || now,
      completed_at: isCompleted ? (data.completed_at || existingRecord?.completed_at || now) : existingRecord?.completed_at,
      created_at: existingRecord?.created_at || now,
      updated_at: now,
    };

    if (idx >= 0) {
      consultations[idx] = { ...consultations[idx], ...record, updated_at: now };
    } else {
      consultations.push(record);
    }
    store.consultations = consultations;
    saveFallbackStore(store);
    return record;
  }

  static async completeEncounter(caseId: string, completionData: any): Promise<any> {
    const now = new Date().toISOString();
    const saved = await this.saveDraft(caseId, { ...completionData, status: 'COMPLETED', completed_at: now });

    // Also update completed_at in PostgreSQL when active
    if (isPostgresAvailable()) {
      try {
        await query('UPDATE consultations SET status = $1, completed_at = $2, updated_at = $2 WHERE case_id = $3', ['COMPLETED', now, caseId]);
      } catch (e: any) {
        console.warn('[ConsultationService] Postgres completeEncounter timestamp update failed:', e.message);
      }
    }

    // Advance queue status (COMPLETED when explicitly finalized from doctor Complete button, otherwise BILLING_PENDING)
    const nextQueueStatus = completionData?.queue_status === 'COMPLETED' ? 'COMPLETED' : 'BILLING_PENDING';
    await QueueService.updateStatus(caseId, nextQueueStatus);

    return { success: true, caseId, status: 'COMPLETED', completed_at: now, consultation: saved };
  }
}
