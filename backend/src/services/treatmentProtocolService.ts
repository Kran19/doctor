import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';

export interface TreatmentProtocolRecord {
  caseId: string;
  patientId?: string;
  protocol: Record<string, unknown>;
  sessions: Array<Record<string, unknown>>;
  updatedAt: string;
}

export class TreatmentProtocolService {
  static async getAll(): Promise<TreatmentProtocolRecord[]> {
    if (isPostgresAvailable()) {
      try {
        const res = await query(
          'SELECT * FROM treatment_protocols ORDER BY updated_at DESC'
        );
        return res.rows.map((r: any) => ({
          caseId: r.case_id,
          patientId: r.patient_id || undefined,
          protocol: r.protocol || {},
          sessions: Array.isArray(r.sessions) ? r.sessions : [],
          updatedAt: r.updated_at,
        }));
      } catch (err: any) {
        console.warn('[TreatmentProtocolService] Postgres getAll fallback:', err.message);
      }
    }

    const store = getFallbackStore();
    const list: TreatmentProtocolRecord[] = store.treatment_protocols || [];
    return [...list].sort(
      (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
    );
  }

  static async getByPatientId(patientId: string): Promise<TreatmentProtocolRecord[]> {
    if (!patientId) return [];

    if (isPostgresAvailable()) {
      try {
        const res = await query(
          'SELECT * FROM treatment_protocols WHERE patient_id = $1 ORDER BY updated_at DESC',
          [patientId]
        );
        return res.rows.map((r: any) => ({
          caseId: r.case_id,
          patientId: r.patient_id || undefined,
          protocol: r.protocol || {},
          sessions: Array.isArray(r.sessions) ? r.sessions : [],
          updatedAt: r.updated_at,
        }));
      } catch (err: any) {
        console.warn('[TreatmentProtocolService] Postgres getByPatientId fallback:', err.message);
      }
    }

    const store = getFallbackStore();
    const list: TreatmentProtocolRecord[] = store.treatment_protocols || [];
    return list
      .filter(item => item.patientId === patientId || (item.protocol as any)?.patientId === patientId)
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
  }

  static async getByCaseId(caseId: string): Promise<TreatmentProtocolRecord | null> {
    if (isPostgresAvailable()) {
      try {
        const res = await query('SELECT * FROM treatment_protocols WHERE case_id = $1 LIMIT 1', [caseId]);
        if (res.rows.length > 0) {
          const r = res.rows[0];
          return {
            caseId: r.case_id,
            patientId: r.patient_id || undefined,
            protocol: r.protocol || {},
            sessions: r.sessions || [],
            updatedAt: r.updated_at,
          };
        }
      } catch (err: any) {
        console.warn('[TreatmentProtocolService] Postgres getByCaseId fallback:', err.message);
      }
    }

    const store = getFallbackStore();
    const list: TreatmentProtocolRecord[] = store.treatment_protocols || [];
    return list.find(item => item.caseId === caseId) || null;
  }

  static async upsert(
    caseId: string,
    payload: { patientId?: string; protocol?: Record<string, unknown>; sessions?: Array<Record<string, unknown>> }
  ): Promise<TreatmentProtocolRecord> {
    const now = new Date().toISOString();
    const id = `tp-${Date.now()}`;

    if (isPostgresAvailable()) {
      try {
        const res = await query(
          `INSERT INTO treatment_protocols (id, case_id, patient_id, protocol, sessions, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (case_id) DO UPDATE SET
             patient_id = COALESCE(EXCLUDED.patient_id, treatment_protocols.patient_id),
             protocol = treatment_protocols.protocol || EXCLUDED.protocol,
             sessions = EXCLUDED.sessions,
             updated_at = EXCLUDED.updated_at
           RETURNING *`,
          [
            id,
            caseId,
            payload.patientId || null,
            JSON.stringify({ ...(payload.protocol || {}), caseId, updatedAt: now }),
            JSON.stringify(Array.isArray(payload.sessions) ? payload.sessions : []),
            now,
            now,
          ]
        );
        const r = res.rows[0];
        return {
          caseId: r.case_id,
          patientId: r.patient_id || undefined,
          protocol: r.protocol || {},
          sessions: r.sessions || [],
          updatedAt: r.updated_at,
        };
      } catch (err: any) {
        console.warn('[TreatmentProtocolService] Postgres upsert fallback:', err.message);
      }
    }

    const store = getFallbackStore();
    const list: TreatmentProtocolRecord[] = store.treatment_protocols || [];
    const idx = list.findIndex(item => item.caseId === caseId);

    if (idx >= 0) {
      const updated: TreatmentProtocolRecord = {
        ...list[idx],
        patientId: payload.patientId || list[idx].patientId,
        protocol: payload.protocol ? { ...list[idx].protocol, ...payload.protocol, updatedAt: now } : list[idx].protocol,
        sessions: Array.isArray(payload.sessions) ? payload.sessions : list[idx].sessions,
        updatedAt: now,
      };
      list[idx] = updated;
      store.treatment_protocols = list;
      saveFallbackStore(store);
      return updated;
    }

    const created: TreatmentProtocolRecord = {
      caseId,
      patientId: payload.patientId,
      protocol: { ...(payload.protocol || {}), caseId, updatedAt: now },
      sessions: Array.isArray(payload.sessions) ? payload.sessions : [],
      updatedAt: now,
    };
    store.treatment_protocols = [created, ...list];
    saveFallbackStore(store);
    return created;
  }
}
