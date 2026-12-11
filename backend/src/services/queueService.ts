import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';

export interface QueueItem {
  id: string;
  token_number: string;
  case_id?: string;
  patient_id: string;
  doctor_id?: string;
  doctor_name?: string;
  doctor_cabin?: string;
  priority: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  status: 'WAITING' | 'CALLING' | 'IN_SESSION' | 'ON_HOLD' | 'BILLING_PENDING' | 'COMPLETED' | 'CANCELLED' | 'MISSED';
  visit_type: string;
  vitals_recorded: boolean;
  check_in_time?: string;
  called_time?: string;
  session_start_time?: string;
  session_end_time?: string;
  triage_notes?: string;
  created_at?: string;
  updated_at?: string;
  // Hydrated join fields
  patient?: any;
}

export class QueueService {
  static async getQueue(doctorId?: string, status?: string): Promise<QueueItem[]> {
    if (isPostgresAvailable()) {
      try {
        let sql = `
          SELECT q.*, 
            json_build_object(
              'id', p.id,
              'mrd_number', p.mrd_number,
              'name', p.name,
              'age', p.age,
              'gender', p.gender,
              'phone', p.phone,
              'allergies', p.allergies,
              'is_foc', p.is_foc
            ) as patient
          FROM opd_queue q
          LEFT JOIN patients p ON q.patient_id = p.id
          WHERE 1=1
        `;
        const params: any[] = [];
        if (doctorId) {
          params.push(doctorId);
          sql += ` AND q.doctor_id = $${params.length}`;
        }
        if (status) {
          params.push(status);
          sql += ` AND q.status = $${params.length}`;
        }
        sql += ' ORDER BY CASE q.priority WHEN \'EMERGENCY\' THEN 1 WHEN \'URGENT\' THEN 2 ELSE 3 END, q.check_in_time ASC';
        const res = await query(sql, params);
        return res.rows;
      } catch (e: any) {
        console.warn('[QueueService] Postgres query failed, falling back:', e.message);
      }
    }

    const store = getFallbackStore();
    let queue = store.opd_queue || [];
    const patients = store.patients || [];

    if (doctorId) {
      queue = queue.filter((q: any) => q.doctor_id === doctorId);
    }
    if (status) {
      queue = queue.filter((q: any) => q.status === status);
    }

    // Hydrate patient details
    return queue.map((q: any) => ({
      ...q,
      patient: patients.find((p: any) => p.id === q.patient_id) || null
    }));
  }

  static async getNextToken(): Promise<string> {
    let maxNum = 0;
    if (isPostgresAvailable()) {
      try {
        const res = await query(
          `SELECT COALESCE(MAX(CAST(SUBSTRING(token_number FROM '([0-9]+)$') AS INTEGER)), 0) AS max_num
           FROM opd_queue
           WHERE created_at >= CURRENT_DATE`
        );
        maxNum = parseInt(res.rows[0]?.max_num, 10) || 0;
      } catch (e) {}
    } else {
      const store = getFallbackStore();
      for (const q of store.opd_queue || []) {
        const m = String(q.token_number || '').match(/(\d+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
    }
    return `C${String(maxNum + 1).padStart(3, '0')}`;
  }

  static async checkIn(data: Partial<QueueItem>): Promise<QueueItem> {
    const id = data.id || `q-${Date.now()}`;
    const token = data.token_number || await this.getNextToken();
    const caseId = data.case_id || `case-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date().toISOString();

    const newItem: QueueItem = {
      id,
      token_number: token,
      case_id: caseId,
      patient_id: data.patient_id || '',
      doctor_id: data.doctor_id || 'usr-doc-1',
      doctor_name: data.doctor_name || 'Dr. Arvind Shah',
      doctor_cabin: data.doctor_cabin || 'Cabin 1',
      priority: data.priority || 'NORMAL',
      status: data.status || 'WAITING',
      visit_type: data.visit_type || 'Consultation',
      vitals_recorded: data.vitals_recorded || false,
      check_in_time: now,
      triage_notes: data.triage_notes || '',
      created_at: now,
      updated_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        const sql = `
          INSERT INTO opd_queue (
            id, token_number, case_id, patient_id, doctor_id, doctor_name,
            doctor_cabin, priority, status, visit_type, vitals_recorded,
            check_in_time, triage_notes, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          RETURNING *;
        `;
        const res = await query(sql, [
          newItem.id, newItem.token_number, newItem.case_id, newItem.patient_id,
          newItem.doctor_id, newItem.doctor_name, newItem.doctor_cabin,
          newItem.priority, newItem.status, newItem.visit_type, newItem.vitals_recorded,
          newItem.check_in_time, newItem.triage_notes, newItem.created_at, newItem.updated_at
        ]);
        return res.rows[0];
      } catch (e: any) {
        console.warn('[QueueService] Postgres checkIn failed, fallback to store:', e.message);
      }
    }

    const store = getFallbackStore();
    store.opd_queue = [...(store.opd_queue || []), newItem];
    saveFallbackStore(store);
    return newItem;
  }

  private static readonly ALLOWED_UPDATE_COLUMNS = new Set([
    'status',
    'priority',
    'doctor_id',
    'doctor_name',
    'doctor_cabin',
    'vitals_recorded',
    'complaints_recorded',
    'triage_notes',
    'called_time',
    'session_start_time',
    'session_end_time',
    'updated_at',
  ]);

  static async updateStatus(id: string, status: QueueItem['status'], extra?: Partial<QueueItem>): Promise<QueueItem | null> {
    const now = new Date().toISOString();
    const rawUpdates: Record<string, unknown> = { status, updated_at: now, ...(extra || {}) };

    if (status === 'CALLING') rawUpdates.called_time = now;
    if (status === 'IN_SESSION') rawUpdates.session_start_time = now;
    if (status === 'COMPLETED' || status === 'BILLING_PENDING') rawUpdates.session_end_time = now;

    // Strictly allowlist column names to eliminate any SQL injection vector via req.body keys
    const safeUpdates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawUpdates)) {
      if (this.ALLOWED_UPDATE_COLUMNS.has(key) && value !== undefined) {
        safeUpdates[key] = value;
      }
    }

    if (isPostgresAvailable()) {
      try {
        const fields = Object.keys(safeUpdates);
        const setSql = fields.map((f, i) => `"${f}" = $${i + 1}`).join(', ');
        const values = Object.values(safeUpdates);
        values.push(id);
        const res = await query(
          `UPDATE opd_queue SET ${setSql} WHERE id = $${values.length} OR case_id = $${values.length} RETURNING *;`,
          values
        );
        return res.rows[0] || null;
      } catch (e: any) {
        console.warn('[QueueService] Postgres updateStatus failed:', e.message);
      }
    }

    const store = getFallbackStore();
    const idx = (store.opd_queue || []).findIndex((q: any) => q.id === id || q.case_id === id);
    if (idx === -1) return null;
    store.opd_queue[idx] = { ...store.opd_queue[idx], ...safeUpdates };
    saveFallbackStore(store);
    return store.opd_queue[idx];
  }

  static async markVitalsRecorded(patientId: string, caseId?: string): Promise<void> {
    if (isPostgresAvailable()) {
      try {
        await query(
          "UPDATE opd_queue SET vitals_recorded = TRUE, updated_at = NOW() WHERE patient_id = $1 OR case_id = $2",
          [patientId, caseId || '']
        );
        return;
      } catch (e) {}
    }

    const store = getFallbackStore();
    store.opd_queue = (store.opd_queue || []).map((q: any) => {
      if (q.patient_id === patientId || q.case_id === caseId) {
        return { ...q, vitals_recorded: true, updated_at: new Date().toISOString() };
      }
      return q;
    });
    saveFallbackStore(store);
  }
}
