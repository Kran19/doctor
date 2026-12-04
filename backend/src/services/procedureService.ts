import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';

export class ProcedureService {
  static async getAll(): Promise<any[]> {
    if (isPostgresAvailable()) {
      try {
        const res = await query('SELECT * FROM clinical_procedures ORDER BY created_at DESC LIMIT 200');
        return res.rows;
      } catch (e) {}
    }

    const store = getFallbackStore();
    return store.clinical_procedures || [];
  }

  static async getByCaseId(caseId: string): Promise<any[]> {
    if (isPostgresAvailable()) {
      try {
        const res = await query('SELECT * FROM clinical_procedures WHERE case_id = $1 ORDER BY created_at DESC', [caseId]);
        return res.rows;
      } catch (e) {}
    }

    const store = getFallbackStore();
    return (store.clinical_procedures || []).filter((p: any) => p.case_id === caseId);
  }

  static async saveProcedure(caseId: string, data: any): Promise<any> {
    const id = data.id || `proc-${Date.now()}`;
    const now = new Date().toISOString();

    const record = {
      id,
      case_id: caseId,
      patient_id: data.patient_id || '',
      procedure_name: data.procedure_name || data.name || 'Clinical Procedure',
      procedure_code: data.procedure_code || data.code || 'PROC-001',
      category: data.category || 'General',
      cost: Number(data.cost) || 0,
      notes: data.notes || '',
      complications: data.complications || '',
      performed_by: data.performed_by || 'Dr. Arvind Shah',
      consent_signed: data.consent_signed || false,
      consent_signed_at: data.consent_signed ? now : null,
      consent_signature_data: data.consent_signature_data || '',
      consent_form_data: data.consent_form_data || {},
      sessions: data.sessions || [],
      created_at: now,
      updated_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        const sql = `
          INSERT INTO clinical_procedures (
            id, case_id, patient_id, procedure_name, procedure_code, category,
            cost, notes, complications, performed_by, consent_signed,
            consent_signed_at, consent_signature_data, consent_form_data, sessions,
            created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
          ON CONFLICT (id) DO UPDATE SET
            procedure_name = EXCLUDED.procedure_name,
            notes = EXCLUDED.notes,
            consent_signed = EXCLUDED.consent_signed,
            consent_signature_data = EXCLUDED.consent_signature_data,
            sessions = EXCLUDED.sessions,
            updated_at = EXCLUDED.updated_at
          RETURNING *;
        `;
        const res = await query(sql, [
          record.id, record.case_id, record.patient_id, record.procedure_name,
          record.procedure_code, record.category, record.cost, record.notes,
          record.complications, record.performed_by, record.consent_signed,
          record.consent_signed_at, record.consent_signature_data,
          JSON.stringify(record.consent_form_data), JSON.stringify(record.sessions),
          record.created_at, record.updated_at
        ]);
        return res.rows[0];
      } catch (e: any) {
        console.warn('[ProcedureService] Postgres save error:', e.message);
      }
    }

    const store = getFallbackStore();
    const list = store.clinical_procedures || [];
    const idx = list.findIndex((p: any) => p.id === id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...record };
    } else {
      list.push(record);
    }
    store.clinical_procedures = list;
    saveFallbackStore(store);
    return record;
  }
}
