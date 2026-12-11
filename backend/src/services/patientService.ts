import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore } from '../config/database';

export interface Patient {
  id: string;
  mrd_number: string;
  first_name: string;
  middle_name?: string;
  last_name?: string;
  name: string;
  age: number;
  gender: 'M' | 'F' | 'Other';
  phone: string;
  email?: string;
  blood_group?: string;
  marital_status?: string;
  occupation?: string;
  language?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relation?: string;
  allergies?: string[];
  chronic_conditions?: string[];
  medical_history?: string;
  special_notes?: string[];
  tags?: string[];
  is_foc?: boolean;
  isFoc?: boolean;
  created_at?: string;
  updated_at?: string;
}

let profileColumnsEnsured = false;

function normalizeStringArray(val: unknown): string[] | undefined {
  if (val === undefined) return undefined;
  if (Array.isArray(val)) {
    return val.map(v => String(v ?? '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    return trimmed.split(',').map(v => v.trim()).filter(Boolean);
  }
  return [];
}

function normalizePatientPatch(raw: Record<string, any>): Partial<Patient> {
  const out: Partial<Patient> = {};
  if (raw.first_name !== undefined || raw.firstName !== undefined) {
    out.first_name = String(raw.first_name ?? raw.firstName ?? '').trim();
  }
  if (raw.middle_name !== undefined || raw.middleName !== undefined) {
    out.middle_name = String(raw.middle_name ?? raw.middleName ?? '').trim();
  }
  if (raw.last_name !== undefined || raw.lastName !== undefined) {
    out.last_name = String(raw.last_name ?? raw.lastName ?? '').trim();
  }
  if (raw.name !== undefined) {
    out.name = String(raw.name ?? '').trim();
  }
  if (raw.age !== undefined) {
    const parsedAge = Number(raw.age);
    if (Number.isFinite(parsedAge) && parsedAge >= 0 && parsedAge <= 130) {
      out.age = Math.round(parsedAge);
    }
  }
  if (raw.gender !== undefined) {
    const g = String(raw.gender).trim();
    if (g === 'M' || g === 'F' || g === 'Other') out.gender = g;
  }
  if (raw.phone !== undefined || raw.mobile !== undefined) {
    out.phone = String(raw.phone ?? raw.mobile ?? '').trim();
  }
  if (raw.email !== undefined) out.email = String(raw.email ?? '').trim();
  if (raw.blood_group !== undefined || raw.bloodGroup !== undefined) {
    const bg = String(raw.blood_group ?? raw.bloodGroup ?? '').trim();
    out.blood_group = bg === '--' ? '' : bg;
  }
  if (raw.marital_status !== undefined || raw.maritalStatus !== undefined) {
    out.marital_status = String(raw.marital_status ?? raw.maritalStatus ?? '').trim();
  }
  if (raw.occupation !== undefined) out.occupation = String(raw.occupation ?? '').trim();
  if (raw.language !== undefined) out.language = String(raw.language ?? '').trim() || 'English';
  if (raw.address !== undefined) out.address = String(raw.address ?? '').trim();
  if (raw.city !== undefined) out.city = String(raw.city ?? '').trim();
  if (raw.state !== undefined) out.state = String(raw.state ?? '').trim();
  if (raw.pincode !== undefined) out.pincode = String(raw.pincode ?? '').trim();
  if (raw.emergency_contact_name !== undefined) {
    out.emergency_contact_name = String(raw.emergency_contact_name ?? '').trim();
  }
  if (raw.emergency_contact_phone !== undefined || raw.emergencyContact !== undefined) {
    out.emergency_contact_phone = String(raw.emergency_contact_phone ?? raw.emergencyContact ?? '').trim();
  }
  if (raw.emergency_contact_relation !== undefined) {
    out.emergency_contact_relation = String(raw.emergency_contact_relation ?? '').trim();
  }
  const normAllergies = normalizeStringArray(raw.allergies);
  if (normAllergies !== undefined) out.allergies = normAllergies;
  const normChronic = normalizeStringArray(raw.chronic_conditions ?? raw.chronicConditions);
  if (normChronic !== undefined) out.chronic_conditions = normChronic;
  if (raw.medical_history !== undefined || raw.medicalHistory !== undefined) {
    out.medical_history = String(raw.medical_history ?? raw.medicalHistory ?? '').trim();
  }
  const normNotes = normalizeStringArray(raw.special_notes ?? raw.specialNotes);
  if (normNotes !== undefined) out.special_notes = normNotes;
  const normTags = normalizeStringArray(raw.tags);
  if (normTags !== undefined) out.tags = normTags;
  if (raw.is_foc !== undefined || raw.isFoc !== undefined) {
    out.is_foc = Boolean(raw.is_foc ?? raw.isFoc);
  }
  return out;
}

export class PatientService {
  static async ensureFocColumn(): Promise<void> {
    if (profileColumnsEnsured || !isPostgresAvailable()) return;
    try {
      await query(`
        ALTER TABLE patients ADD COLUMN IF NOT EXISTS is_foc BOOLEAN DEFAULT FALSE;
        ALTER TABLE patients ADD COLUMN IF NOT EXISTS middle_name VARCHAR(100);
        ALTER TABLE patients ADD COLUMN IF NOT EXISTS marital_status VARCHAR(50);
        ALTER TABLE patients ADD COLUMN IF NOT EXISTS occupation VARCHAR(150);
        ALTER TABLE patients ADD COLUMN IF NOT EXISTS language VARCHAR(50) DEFAULT 'English';
        ALTER TABLE patients ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb;
      `);
      profileColumnsEnsured = true;
    } catch (e: any) {
      console.warn('[PatientService] ensureProfileColumns warning:', e.message);
    }
  }

  static async getAll(search?: string): Promise<Patient[]> {
    if (isPostgresAvailable()) {
      try {
        await this.ensureFocColumn();
        let sql = 'SELECT * FROM patients';
        const params: any[] = [];
        if (search && search.trim()) {
          sql += ' WHERE name ILIKE $1 OR mrd_number ILIKE $1 OR phone ILIKE $1';
          params.push(`%${search.trim()}%`);
        }
        sql += ' ORDER BY created_at DESC';
        const result = await query(sql, params);
        return result.rows;
      } catch (e) {
        console.warn('[PatientService] Postgres query failed, falling back to local store');
      }
    }

    const store = getFallbackStore();
    let patients = store.patients || [];
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      patients = patients.filter((p: any) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.mrd_number && p.mrd_number.toLowerCase().includes(q)) ||
        (p.phone && p.phone.toLowerCase().includes(q))
      );
    }
    return patients;
  }

  static async getById(id: string): Promise<Patient | null> {
    if (isPostgresAvailable()) {
      try {
        await this.ensureFocColumn();
        const res = await query('SELECT * FROM patients WHERE id = $1 OR mrd_number = $1 LIMIT 1', [id]);
        if (res.rows.length > 0) return res.rows[0];
      } catch (e) {}
    }

    const store = getFallbackStore();
    return (store.patients || []).find((p: any) => p.id === id || p.mrd_number === id) || null;
  }

  static async getNextMrd(): Promise<string> {
    const year = new Date().getFullYear();
    let maxSeq = 0;
    if (isPostgresAvailable()) {
      try {
        const res = await query(
          `SELECT COALESCE(MAX(CAST(SUBSTRING(mrd_number FROM '([0-9]+)$') AS INTEGER)), 0) AS max_seq
           FROM patients
           WHERE mrd_number LIKE $1`,
          [`MRD-${year}-%`]
        );
        maxSeq = parseInt(res.rows[0]?.max_seq, 10) || 0;
      } catch (e) {}
    } else {
      const store = getFallbackStore();
      const list = store.patients || [];
      for (const p of list) {
        const match = String(p.mrd_number || '').match(/(\d+)$/);
        if (match) {
          const seq = parseInt(match[1], 10);
          if (seq > maxSeq) maxSeq = seq;
        }
      }
    }
    return `MRD-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
  }

  static async create(rawData: Record<string, any>): Promise<Patient> {
    const data = normalizePatientPatch(rawData);
    const id = rawData.id || `pat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const mrd = rawData.mrd_number || rawData.mrdNumber || await this.getNextMrd();
    const firstName = data.first_name || (data.name ? data.name.split(' ')[0] : 'Unknown');
    const middleName = data.middle_name || '';
    const lastName = data.last_name ?? (data.name ? data.name.split(' ').slice(1).join(' ') : '');
    const name = data.name || [firstName, middleName, lastName].filter(Boolean).join(' ').trim() || 'Patient';
    const now = new Date().toISOString();
    const parsedAge = data.age !== undefined && Number.isFinite(Number(data.age)) ? Number(data.age) : 0;

    const newPatient: Patient = {
      id,
      mrd_number: mrd,
      first_name: firstName,
      middle_name: middleName,
      last_name: lastName,
      name,
      age: parsedAge,
      gender: data.gender || 'M',
      phone: data.phone || '',
      email: data.email || '',
      blood_group: data.blood_group || '',
      marital_status: data.marital_status || '',
      occupation: data.occupation || '',
      language: data.language || 'English',
      address: data.address || '',
      city: data.city || 'Surat',
      state: data.state || 'Gujarat',
      pincode: data.pincode || '',
      emergency_contact_name: data.emergency_contact_name || '',
      emergency_contact_phone: data.emergency_contact_phone || '',
      emergency_contact_relation: data.emergency_contact_relation || '',
      allergies: Array.isArray(data.allergies) ? data.allergies : [],
      chronic_conditions: Array.isArray(data.chronic_conditions) ? data.chronic_conditions : [],
      medical_history: data.medical_history || '',
      special_notes: Array.isArray(data.special_notes) ? data.special_notes : [],
      tags: Array.isArray(data.tags) ? data.tags : [],
      is_foc: Boolean(data.is_foc),
      created_at: now,
      updated_at: now,
    };

    if (isPostgresAvailable()) {
      await this.ensureFocColumn();
      const sql = `
        INSERT INTO patients (
          id, mrd_number, first_name, middle_name, last_name, name, age, gender, phone, email,
          blood_group, marital_status, occupation, language, address, city, state, pincode,
          emergency_contact_name, emergency_contact_phone, emergency_contact_relation, allergies,
          chronic_conditions, medical_history, special_notes, tags, is_foc, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18,
          $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29
        ) RETURNING *;
      `;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const values = [
            newPatient.id, newPatient.mrd_number, newPatient.first_name, newPatient.middle_name,
            newPatient.last_name, newPatient.name, newPatient.age, newPatient.gender, newPatient.phone,
            newPatient.email, newPatient.blood_group, newPatient.marital_status, newPatient.occupation,
            newPatient.language, newPatient.address, newPatient.city, newPatient.state, newPatient.pincode,
            newPatient.emergency_contact_name, newPatient.emergency_contact_phone,
            newPatient.emergency_contact_relation, JSON.stringify(newPatient.allergies),
            JSON.stringify(newPatient.chronic_conditions), newPatient.medical_history,
            JSON.stringify(newPatient.special_notes), JSON.stringify(newPatient.tags),
            Boolean(newPatient.is_foc), newPatient.created_at, newPatient.updated_at
          ];
          const res = await query(sql, values);
          return res.rows[0];
        } catch (e: any) {
          // Handle MRD uniqueness collision cleanly by generating the next live sequence number
          if (e?.code === '23505' && String(e?.detail || e?.message || '').includes('mrd_number') && attempt < 2) {
            newPatient.mrd_number = await this.getNextMrd();
            continue;
          }
          console.warn('[PatientService] Postgres insert failed, writing to fallback store:', e.message);
          break;
        }
      }
    }

    const store = getFallbackStore();
    store.patients = [newPatient, ...(store.patients || [])];
    saveFallbackStore(store);
    return newPatient;
  }

  static async update(id: string, rawUpdates: Record<string, any>): Promise<Patient | null> {
    const now = new Date().toISOString();
    const updates = normalizePatientPatch(rawUpdates);
    const hasExplicitFoc = rawUpdates.is_foc !== undefined || rawUpdates.isFoc !== undefined;
    const explicitFocValue = Boolean(rawUpdates.is_foc ?? rawUpdates.isFoc);

    if (isPostgresAvailable()) {
      try {
        await this.ensureFocColumn();
        const existing = await this.getById(id);
        if (!existing) return null;
        // Persist permanent FOC status unless explicitly toggled ON/OFF by Doctor
        const nextFoc = hasExplicitFoc ? explicitFocValue : Boolean(existing.is_foc);
        const merged = { ...existing, ...updates, is_foc: nextFoc, updated_at: now };
        if (updates.first_name !== undefined || updates.middle_name !== undefined || updates.last_name !== undefined) {
          merged.name = [merged.first_name, merged.middle_name, merged.last_name].filter(Boolean).join(' ').trim() || merged.name;
        }
        const sql = `
          UPDATE patients SET
            first_name = $1, middle_name = $2, last_name = $3, name = $4, age = $5, gender = $6,
            phone = $7, email = $8, blood_group = $9, marital_status = $10, occupation = $11,
            language = $12, address = $13, city = $14, state = $15, pincode = $16,
            emergency_contact_name = $17, emergency_contact_phone = $18, emergency_contact_relation = $19,
            allergies = $20, chronic_conditions = $21, medical_history = $22,
            special_notes = $23, tags = $24, is_foc = $25, updated_at = $26
          WHERE id = $27 RETURNING *;
        `;
        const values = [
          merged.first_name, merged.middle_name || '', merged.last_name || '', merged.name,
          merged.age, merged.gender, merged.phone, merged.email || '', merged.blood_group || '',
          merged.marital_status || '', merged.occupation || '', merged.language || 'English',
          merged.address || '', merged.city || '', merged.state || '', merged.pincode || '',
          merged.emergency_contact_name || '', merged.emergency_contact_phone || '',
          merged.emergency_contact_relation || '',
          JSON.stringify(Array.isArray(merged.allergies) ? merged.allergies : normalizeStringArray(merged.allergies) || []),
          JSON.stringify(Array.isArray(merged.chronic_conditions) ? merged.chronic_conditions : normalizeStringArray(merged.chronic_conditions) || []),
          merged.medical_history || '',
          JSON.stringify(Array.isArray(merged.special_notes) ? merged.special_notes : normalizeStringArray(merged.special_notes) || []),
          JSON.stringify(Array.isArray(merged.tags) ? merged.tags : normalizeStringArray(merged.tags) || []),
          nextFoc, now, existing.id
        ];
        const res = await query(sql, values);
        return res.rows[0];
      } catch (e: any) {
        console.warn('[PatientService] Postgres update failed, updating fallback store:', e.message);
      }
    }

    const store = getFallbackStore();
    const idx = (store.patients || []).findIndex((p: any) => p.id === id);
    if (idx === -1) return null;
    const nextFoc = hasExplicitFoc
      ? explicitFocValue
      : Boolean(store.patients[idx].is_foc || store.patients[idx].isFoc);
    const merged = { ...store.patients[idx], ...updates, is_foc: nextFoc, updated_at: now };
    if (updates.first_name !== undefined || updates.middle_name !== undefined || updates.last_name !== undefined) {
      merged.name = [merged.first_name, merged.middle_name, merged.last_name].filter(Boolean).join(' ').trim() || merged.name;
    }
    store.patients[idx] = merged;
    saveFallbackStore(store);
    return store.patients[idx];
  }

  static async deleteById(id: string): Promise<{ id: string; mrd_number?: string; name?: string } | null> {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;

    if (isPostgresAvailable()) {
      try {
        await query('DELETE FROM pharmacy_requests WHERE patient_id = $1', [cleanId]).catch(() => {});
        const res = await query(
          'DELETE FROM patients WHERE id = $1 RETURNING id, mrd_number, name',
          [cleanId]
        );
        if (res.rows.length > 0) return res.rows[0];
        return null;
      } catch (e: any) {
        console.warn('[PatientService] Postgres deleteById failed, checking fallback store:', e.message);
      }
    }

    const store = getFallbackStore();
    const list: any[] = store.patients || [];
    const target = list.find((p: any) => p.id === cleanId);
    if (!target) return null;
    store.patients = list.filter((p: any) => p.id !== cleanId);
    if (Array.isArray(store.opd_queue)) store.opd_queue = store.opd_queue.filter((q: any) => q.patient_id !== cleanId);
    if (Array.isArray(store.billing_invoices)) store.billing_invoices = store.billing_invoices.filter((b: any) => b.patient_id !== cleanId);
    if (Array.isArray(store.consultations)) store.consultations = store.consultations.filter((c: any) => c.patient_id !== cleanId);
    if (Array.isArray(store.vitals)) store.vitals = store.vitals.filter((v: any) => v.patient_id !== cleanId);
    if (Array.isArray(store.pharmacy_requests)) store.pharmacy_requests = store.pharmacy_requests.filter((r: any) => (r.patientId || r.patient_id) !== cleanId);
    saveFallbackStore(store);
    return { id: target.id, mrd_number: target.mrd_number, name: target.name };
  }
}
