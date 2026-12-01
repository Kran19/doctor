import { getFallbackStore, saveFallbackStore } from '../config/database';

export interface TreatmentProtocolRecord {
  caseId: string;
  patientId?: string;
  protocol: Record<string, unknown>;
  sessions: Array<Record<string, unknown>>;
  updatedAt: string;
}

export class TreatmentProtocolService {
  static async getByCaseId(caseId: string): Promise<TreatmentProtocolRecord | null> {
    const store = getFallbackStore();
    const list: TreatmentProtocolRecord[] = store.treatment_protocols || [];
    return list.find(item => item.caseId === caseId) || null;
  }

  static async upsert(
    caseId: string,
    payload: { patientId?: string; protocol?: Record<string, unknown>; sessions?: Array<Record<string, unknown>> }
  ): Promise<TreatmentProtocolRecord> {
    const store = getFallbackStore();
    const list: TreatmentProtocolRecord[] = store.treatment_protocols || [];
    const now = new Date().toISOString();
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
