import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';
import { QueueService } from './queueService';

export interface VitalsRecord {
  id: string;
  patient_id: string;
  queue_id?: string;
  case_id?: string;
  bp_systolic?: number;
  bp_diastolic?: number;
  pulse_rate?: number;
  temperature_f?: number;
  spo2_percent?: number;
  respiratory_rate?: number;
  weight_kg?: number;
  height_cm?: number;
  bmi?: number;
  mean_arterial_pressure?: number;
  pain_score?: number;
  blood_glucose_mgdl?: number;
  notes?: string;
  recorded_by?: string;
  recorded_at?: string;
  created_at?: string;
}

export class VitalsService {
  static calculateBmi(weightKg?: number, heightCm?: number): number | undefined {
    if (!weightKg || !heightCm || heightCm <= 0) return undefined;
    const heightM = heightCm / 100;
    return parseFloat((weightKg / (heightM * heightM)).toFixed(1));
  }

  static calculateMap(sbp?: number, dbp?: number): number | undefined {
    if (!sbp || !dbp) return undefined;
    return parseFloat((dbp + (sbp - dbp) / 3).toFixed(1));
  }

  static async record(data: Partial<VitalsRecord>): Promise<VitalsRecord> {
    const id = data.id || `vit-${Date.now()}`;
    const now = new Date().toISOString();
    const bmi = data.bmi || this.calculateBmi(data.weight_kg, data.height_cm);
    const map = data.mean_arterial_pressure || this.calculateMap(data.bp_systolic, data.bp_diastolic);

    const record: VitalsRecord = {
      id,
      patient_id: data.patient_id || '',
      queue_id: data.queue_id || '',
      case_id: data.case_id || '',
      bp_systolic: data.bp_systolic,
      bp_diastolic: data.bp_diastolic,
      pulse_rate: data.pulse_rate,
      temperature_f: data.temperature_f,
      spo2_percent: data.spo2_percent,
      respiratory_rate: data.respiratory_rate,
      weight_kg: data.weight_kg,
      height_cm: data.height_cm,
      bmi,
      mean_arterial_pressure: map,
      pain_score: data.pain_score || 0,
      blood_glucose_mgdl: data.blood_glucose_mgdl,
      notes: data.notes || '',
      recorded_by: data.recorded_by || 'Staff Nurse',
      recorded_at: now,
      created_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        const sql = `
          INSERT INTO vitals (
            id, patient_id, queue_id, case_id, bp_systolic, bp_diastolic,
            pulse_rate, temperature_f, spo2_percent, respiratory_rate,
            weight_kg, height_cm, bmi, mean_arterial_pressure, pain_score,
            blood_glucose_mgdl, notes, recorded_by, recorded_at, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
          RETURNING *;
        `;
        const res = await query(sql, [
          record.id, record.patient_id, record.queue_id, record.case_id,
          record.bp_systolic, record.bp_diastolic, record.pulse_rate,
          record.temperature_f, record.spo2_percent, record.respiratory_rate,
          record.weight_kg, record.height_cm, record.bmi,
          record.mean_arterial_pressure, record.pain_score, record.blood_glucose_mgdl,
          record.notes, record.recorded_by, record.recorded_at, record.created_at
        ]);
        await QueueService.markVitalsRecorded(record.patient_id, record.case_id);
        return res.rows[0];
      } catch (e: any) {
        console.warn('[VitalsService] Postgres insert failed, fallback:', e.message);
      }
    }

    const store = getFallbackStore();
    store.vitals = [record, ...(store.vitals || [])];
    saveFallbackStore(store);

    await QueueService.markVitalsRecorded(record.patient_id, record.case_id);
    return record;
  }

  static async getByPatientId(patientId: string): Promise<VitalsRecord[]> {
    if (isPostgresAvailable()) {
      try {
        const res = await query('SELECT * FROM vitals WHERE patient_id = $1 ORDER BY recorded_at DESC', [patientId]);
        return res.rows;
      } catch (e) {}
    }

    const store = getFallbackStore();
    return (store.vitals || []).filter((v: any) => v.patient_id === patientId);
  }

  static async getByCaseId(caseId: string): Promise<VitalsRecord | null> {
    if (isPostgresAvailable()) {
      try {
        const res = await query('SELECT * FROM vitals WHERE case_id = $1 ORDER BY recorded_at DESC LIMIT 1', [caseId]);
        if (res.rows.length > 0) return res.rows[0];
      } catch (e) {}
    }

    const store = getFallbackStore();
    return (store.vitals || []).find((v: any) => v.case_id === caseId) || null;
  }
}
