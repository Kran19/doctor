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

export class PharmacyService {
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
