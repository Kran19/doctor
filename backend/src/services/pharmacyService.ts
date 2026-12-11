import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore, withTransaction } from '../config/database';

export interface InventoryItem {
  id: string;
  item_code: string;
  drug_name: string;
  generic_name?: string;
  category?: string;
  dosage_form?: string;
  strength?: string;
  unit: string;
  cost_price: number;
  selling_price: number;
  reorder_level: number;
  total_stock: number;
  hsn_code?: string;
  batches?: any[];
}

export interface PharmacyRequestRecord {
  id: string;
  caseId: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  doctorName: string;
  medicines: any[];
  procedureSupplies: any[];
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  requestedAt: string;
  updatedAt: string;
}

let requestsTableEnsured = false;

export class PharmacyService {
  static async ensureRequestsTable(): Promise<void> {
    if (requestsTableEnsured || !isPostgresAvailable()) return;
    try {
      await query(`
        CREATE TABLE IF NOT EXISTS pharmacy_requests (
          id VARCHAR(64) PRIMARY KEY,
          case_id VARCHAR(64) UNIQUE NOT NULL,
          patient_id VARCHAR(64),
          patient_name VARCHAR(255) NOT NULL,
          mrd_number VARCHAR(64),
          doctor_name VARCHAR(255),
          medicines JSONB DEFAULT '[]'::jsonb,
          procedure_supplies JSONB DEFAULT '[]'::jsonb,
          status VARCHAR(30) DEFAULT 'PENDING',
          requested_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      requestsTableEnsured = true;
    } catch (e: any) {
      console.warn('[PharmacyService] ensureRequestsTable warning:', e.message);
    }
  }

  private static mapRequestRow(r: any): PharmacyRequestRecord {
    return {
      id: r.id,
      caseId: r.case_id || r.caseId || '',
      patientId: r.patient_id || r.patientId || '',
      patientName: r.patient_name || r.patientName || 'Patient',
      mrdNumber: r.mrd_number || r.mrdNumber || '—',
      doctorName: r.doctor_name || r.doctorName || 'Dr. Raj Valaki',
      medicines: Array.isArray(r.medicines) ? r.medicines : [],
      procedureSupplies: Array.isArray(r.procedure_supplies)
        ? r.procedure_supplies
        : (Array.isArray(r.procedureSupplies) ? r.procedureSupplies : []),
      status: (r.status === 'IN_PROGRESS' || r.status === 'COMPLETED' ? r.status : 'PENDING'),
      requestedAt: r.requested_at || r.requestedAt || new Date().toISOString(),
      updatedAt: r.updated_at || r.updatedAt || new Date().toISOString(),
    };
  }

  static async getRequests(): Promise<PharmacyRequestRecord[]> {
    if (isPostgresAvailable()) {
      try {
        await this.ensureRequestsTable();
        const res = await query(
          'SELECT * FROM pharmacy_requests ORDER BY updated_at DESC, requested_at DESC'
        );
        return res.rows.map(r => this.mapRequestRow(r));
      } catch (e: any) {
        console.warn('[PharmacyService] Postgres getRequests fallback:', e.message);
      }
    }

    const store = getFallbackStore();
    const list: any[] = store.pharmacy_requests || [];
    return list
      .map(r => this.mapRequestRow(r))
      .sort((a, b) => new Date(b.updatedAt || b.requestedAt || 0).getTime() - new Date(a.updatedAt || a.requestedAt || 0).getTime());
  }

  static async upsertRequest(payload: any): Promise<PharmacyRequestRecord> {
    const now = new Date().toISOString();
    const caseId = String(payload.caseId || payload.case_id || '').trim();
    if (!caseId) {
      throw new Error('caseId is required to create a pharmacy request.');
    }
    const id = payload.id || `preq-${caseId}`;
    const patientId = payload.patientId || payload.patient_id || '';
    const patientName = payload.patientName || payload.patient_name || 'Patient';
    const mrdNumber = payload.mrdNumber || payload.mrd_number || '—';
    const doctorName = payload.doctorName || payload.doctor_name || 'Dr. Raj Valaki';
    const medicines = Array.isArray(payload.medicines) ? payload.medicines : [];
    const procedureSupplies = Array.isArray(payload.procedureSupplies)
      ? payload.procedureSupplies
      : (Array.isArray(payload.procedure_supplies) ? payload.procedure_supplies : []);
    const status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' =
      payload.status === 'IN_PROGRESS' || payload.status === 'COMPLETED' ? payload.status : 'PENDING';

    if (isPostgresAvailable()) {
      try {
        await this.ensureRequestsTable();
        const res = await query(
          `INSERT INTO pharmacy_requests (
             id, case_id, patient_id, patient_name, mrd_number, doctor_name,
             medicines, procedure_supplies, status, requested_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT (case_id) DO UPDATE SET
             patient_id = COALESCE(NULLIF(EXCLUDED.patient_id, ''), pharmacy_requests.patient_id),
             patient_name = EXCLUDED.patient_name,
             mrd_number = COALESCE(NULLIF(EXCLUDED.mrd_number, ''), pharmacy_requests.mrd_number),
             doctor_name = EXCLUDED.doctor_name,
             medicines = EXCLUDED.medicines,
             procedure_supplies = EXCLUDED.procedure_supplies,
             status = EXCLUDED.status,
             updated_at = EXCLUDED.updated_at
           RETURNING *`,
          [
            id,
            caseId,
            patientId,
            patientName,
            mrdNumber,
            doctorName,
            JSON.stringify(medicines),
            JSON.stringify(procedureSupplies),
            status,
            payload.requestedAt || now,
            now,
          ]
        );
        return this.mapRequestRow(res.rows[0]);
      } catch (e: any) {
        console.warn('[PharmacyService] Postgres upsertRequest fallback:', e.message);
      }
    }

    const store = getFallbackStore();
    const list: any[] = store.pharmacy_requests || [];
    const record: PharmacyRequestRecord = {
      id,
      caseId,
      patientId,
      patientName,
      mrdNumber,
      doctorName,
      medicines,
      procedureSupplies,
      status,
      requestedAt: payload.requestedAt || now,
      updatedAt: now,
    };
    const idx = list.findIndex(r => (r.caseId || r.case_id) === caseId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...record };
    } else {
      list.unshift(record);
    }
    store.pharmacy_requests = list;
    saveFallbackStore(store);
    return record;
  }

  static async updateRequestStatus(
    caseId: string,
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
  ): Promise<PharmacyRequestRecord | null> {
    const now = new Date().toISOString();
    const safeStatus: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' =
      status === 'IN_PROGRESS' || status === 'COMPLETED' ? status : 'PENDING';

    if (isPostgresAvailable()) {
      try {
        await this.ensureRequestsTable();
        const res = await query(
          `UPDATE pharmacy_requests
           SET status = $1, updated_at = $2
           WHERE LOWER(case_id) = LOWER($3) OR id = $3
           RETURNING *`,
          [safeStatus, now, caseId]
        );
        if (res.rows.length > 0) {
          return this.mapRequestRow(res.rows[0]);
        }
      } catch (e: any) {
        console.warn('[PharmacyService] Postgres updateRequestStatus fallback:', e.message);
      }
    }

    const store = getFallbackStore();
    const list: any[] = store.pharmacy_requests || [];
    const idx = list.findIndex(r => (r.caseId || r.case_id) === caseId || r.id === caseId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], status: safeStatus, updatedAt: now };
      store.pharmacy_requests = list;
      saveFallbackStore(store);
      return this.mapRequestRow(list[idx]);
    }
    return null;
  }

  static async getInventory(search?: string): Promise<InventoryItem[]> {
    if (isPostgresAvailable()) {
      try {
        let sql = `
          SELECT i.*, 
            COALESCE(
              json_agg(
                json_build_object(
                  'id', b.id,
                  'batch_number', b.batch_number,
                  'expiry_date', b.expiry_date,
                  'quantity', b.quantity,
                  'mrp', b.mrp
                )
              ) FILTER (WHERE b.id IS NOT NULL), '[]'::json
            ) as batches
          FROM pharmacy_inventory i
          LEFT JOIN pharmacy_batches b ON i.id = b.inventory_id
          WHERE 1=1
        `;
        const params: any[] = [];
        if (search && search.trim()) {
          params.push(`%${search.trim()}%`);
          sql += ` AND (i.drug_name ILIKE $1 OR i.generic_name ILIKE $1 OR i.item_code ILIKE $1)`;
        }
        sql += ' GROUP BY i.id ORDER BY i.drug_name ASC';
        const res = await query(sql, params);
        return res.rows;
      } catch (e: any) {}
    }

    const store = getFallbackStore();
    let items = store.pharmacy_inventory || [];
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter((i: any) =>
        (i.drug_name && i.drug_name.toLowerCase().includes(q)) ||
        (i.item_code && i.item_code.toLowerCase().includes(q))
      );
    }
    return items;
  }

  static async dispense(dispenseData: any): Promise<any> {
    const { caseId, patientId, doctorId, items, dispensedBy } = dispenseData;
    const now = new Date().toISOString();
    const id = `disp-${Date.now()}`;

    const record = {
      id,
      case_id: caseId,
      patient_id: patientId,
      doctor_id: doctorId,
      dispensed_items: items,
      total_amount: (items || []).reduce((acc: number, i: any) => acc + (Number(i.total) || (Number(i.price) * (Number(i.quantity) || 1))), 0),
      dispensed_by: dispensedBy || 'Pharmacist',
      dispensed_at: now,
      status: 'COMPLETED',
    };

    if (isPostgresAvailable()) {
      try {
        await withTransaction(async (client) => {
          if (Array.isArray(items)) {
            for (const item of items) {
              const qty = Number(item.quantity) || 1;
              if (item.inventoryId) {
                await client.query(
                  'UPDATE pharmacy_inventory SET total_stock = GREATEST(0, total_stock - $1), updated_at = NOW() WHERE id = $2',
                  [qty, item.inventoryId]
                );
              }
            }
          }
          await client.query(`
            INSERT INTO pharmacy_dispensing (id, case_id, patient_id, doctor_id, dispensed_items, total_amount, dispensed_by, dispensed_at, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `, [record.id, record.case_id, record.patient_id, record.doctor_id, JSON.stringify(record.dispensed_items), record.total_amount, record.dispensed_by, record.dispensed_at, record.status]);
        });
        return record;
      } catch (e: any) {
        console.warn('[PharmacyService] Postgres dispense transaction fallback:', e.message);
      }
    }

    const store = getFallbackStore();
    store.pharmacy_dispensing = [record, ...(store.pharmacy_dispensing || [])];
    saveFallbackStore(store);
    return record;
  }
}
