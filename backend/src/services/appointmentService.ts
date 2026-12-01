import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';

export interface Appointment {
  id: string;
  patient_id: string;
  patient_name?: string;
  doctor_id?: string;
  doctor_name?: string;
  appointment_date: string;
  time_slot: string;
  visit_type: string;
  status: 'SCHEDULED' | 'ARRIVED' | 'COMPLETED' | 'CANCELLED' | 'RESCHEDULED' | 'MISSED';
  reason?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export class AppointmentService {
  static async getAll(date?: string, doctorId?: string): Promise<Appointment[]> {
    if (isPostgresAvailable()) {
      try {
        let sql = 'SELECT * FROM appointments WHERE 1=1';
        const params: any[] = [];
        if (date) {
          params.push(date);
          sql += ` AND appointment_date = $${params.length}`;
        }
        if (doctorId) {
          params.push(doctorId);
          sql += ` AND doctor_id = $${params.length}`;
        }
        sql += ' ORDER BY appointment_date ASC, time_slot ASC';
        const res = await query(sql, params);
        return res.rows;
      } catch (e) {}
    }

    const store = getFallbackStore();
    let appts = store.appointments || [];
    if (date) appts = appts.filter((a: any) => a.appointment_date === date);
    if (doctorId) appts = appts.filter((a: any) => a.doctor_id === doctorId);
    return appts;
  }

  static async create(data: Partial<Appointment>): Promise<Appointment> {
    const id = data.id || `apt-${Date.now()}`;
    const now = new Date().toISOString();

    const appt: Appointment = {
      id,
      patient_id: data.patient_id || '',
      patient_name: data.patient_name || '',
      doctor_id: data.doctor_id || 'usr-doc-1',
      doctor_name: data.doctor_name || 'Dr. Arvind Shah',
      appointment_date: data.appointment_date || new Date().toISOString().split('T')[0],
      time_slot: data.time_slot || '10:00 AM',
      visit_type: data.visit_type || 'Consultation',
      status: data.status || 'SCHEDULED',
      reason: data.reason || '',
      notes: data.notes || '',
      created_at: now,
      updated_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        const sql = `
          INSERT INTO appointments (id, patient_id, patient_name, doctor_id, doctor_name, appointment_date, time_slot, visit_type, status, reason, notes, created_at, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          RETURNING *;
        `;
        const res = await query(sql, [
          appt.id, appt.patient_id, appt.patient_name, appt.doctor_id,
          appt.doctor_name, appt.appointment_date, appt.time_slot,
          appt.visit_type, appt.status, appt.reason, appt.notes,
          appt.created_at, appt.updated_at
        ]);
        return res.rows[0];
      } catch (e: any) {}
    }

    const store = getFallbackStore();
    store.appointments = [appt, ...(store.appointments || [])];
    saveFallbackStore(store);
    return appt;
  }

  static async updateStatus(id: string, status: Appointment['status']): Promise<Appointment | null> {
    const now = new Date().toISOString();
    if (isPostgresAvailable()) {
      try {
        const res = await query('UPDATE appointments SET status = $1, updated_at = $2 WHERE id = $3 RETURNING *', [status, now, id]);
        return res.rows[0] || null;
      } catch (e) {}
    }

    const store = getFallbackStore();
    const idx = (store.appointments || []).findIndex((a: any) => a.id === id);
    if (idx === -1) return null;
    store.appointments[idx] = { ...store.appointments[idx], status, updated_at: now };
    saveFallbackStore(store);
    return store.appointments[idx];
  }
}
