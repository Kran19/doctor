import { query, isPostgresAvailable, getFallbackStore, saveFallbackStore, withTransaction } from '../config/database';
import { QueueService } from './queueService';

export interface BillingInvoice {
  id: string;
  invoice_number: string;
  case_id?: string;
  patient_id: string;
  patient_name?: string;
  doctor_id?: string;
  doctor_name?: string;
  gross_amount: number;
  discount_amount: number;
  tax_amount: number;
  net_amount: number;
  paid_amount: number;
  balance_amount: number;
  payment_status: 'PAID' | 'PARTIAL' | 'PENDING' | 'FOC';
  payment_mode?: string;
  items: any[];
  notes?: string;
  invoice_date?: string;
  created_at?: string;
  updated_at?: string;
}

export class BillingService {
  static async getAll(status?: string): Promise<BillingInvoice[]> {
    if (isPostgresAvailable()) {
      try {
        let sql = 'SELECT * FROM billing_invoices';
        const params: any[] = [];
        if (status) {
          sql += ' WHERE payment_status = $1';
          params.push(status);
        }
        sql += ' ORDER BY created_at DESC';
        const res = await query(sql, params);
        return res.rows;
      } catch (e: any) {}
    }

    const store = getFallbackStore();
    let invoices = store.billing_invoices || [];
    if (status) invoices = invoices.filter((i: any) => i.payment_status === status);
    return invoices;
  }

  static async getByCaseId(caseId: string): Promise<BillingInvoice | null> {
    if (isPostgresAvailable()) {
      try {
        const res = await query('SELECT * FROM billing_invoices WHERE case_id = $1 LIMIT 1', [caseId]);
        if (res.rows.length > 0) return res.rows[0];
      } catch (e) {}
    }

    const store = getFallbackStore();
    return (store.billing_invoices || []).find((i: any) => i.case_id === caseId) || null;
  }

  static async createInvoice(data: Partial<BillingInvoice>): Promise<BillingInvoice> {
    const id = data.id || `inv-${Date.now()}`;
    const year = new Date().getFullYear();
    const suffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`;
    const invoiceNumber = data.invoice_number || `INV-${year}-${suffix}`;
    const now = new Date().toISOString();

    const computedItemsGross = (data.items || []).reduce((acc: number, item: any) => acc + (Number(item.total) || Number(item.unitPrice) * (Number(item.quantity) || 1) || 0), 0);
    const gross = data.gross_amount !== undefined && Number.isFinite(Number(data.gross_amount))
      ? Number(data.gross_amount)
      : computedItemsGross;
    const discount = Number(data.discount_amount) || 0;
    const tax = Number(data.tax_amount) || 0;
    const net = gross - discount + tax;
    const paid = Number(data.paid_amount) || 0;
    const balance = net - paid;
    const status = paid >= net ? 'PAID' : (paid > 0 ? 'PARTIAL' : 'PENDING');

    const invoice: BillingInvoice = {
      id,
      invoice_number: invoiceNumber,
      case_id: data.case_id,
      patient_id: data.patient_id || '',
      patient_name: data.patient_name || '',
      doctor_id: data.doctor_id || 'usr-doc-1',
      doctor_name: data.doctor_name || 'Dr. Arvind Shah',
      gross_amount: gross,
      discount_amount: discount,
      tax_amount: tax,
      net_amount: net,
      paid_amount: paid,
      balance_amount: balance,
      payment_status: data.payment_status || status,
      payment_mode: data.payment_mode || 'CASH',
      items: data.items || [],
      notes: data.notes || '',
      invoice_date: now,
      created_at: now,
      updated_at: now,
    };

    if (isPostgresAvailable()) {
      try {
        // Upsert by id or existing case_id so Doctor handover & Reception settlement always update the same live bill
        const existingRes = invoice.case_id
          ? await query('SELECT id, invoice_number FROM billing_invoices WHERE id = $1 OR case_id = $2 LIMIT 1', [invoice.id, invoice.case_id])
          : await query('SELECT id, invoice_number FROM billing_invoices WHERE id = $1 LIMIT 1', [invoice.id]);

        if (existingRes.rows.length > 0) {
          const existingId = existingRes.rows[0].id;
          const keepInvoiceNo = data.invoice_number || existingRes.rows[0].invoice_number || invoice.invoice_number;
          const updSql = `
            UPDATE billing_invoices SET
              invoice_number = $1,
              patient_name = COALESCE(NULLIF($2, ''), patient_name),
              doctor_id = COALESCE(NULLIF($3, ''), doctor_id),
              doctor_name = COALESCE(NULLIF($4, ''), doctor_name),
              gross_amount = $5,
              discount_amount = $6,
              tax_amount = $7,
              net_amount = $8,
              paid_amount = $9,
              balance_amount = $10,
              payment_status = $11,
              payment_mode = $12,
              items = $13,
              notes = $14,
              updated_at = $15
            WHERE id = $16
            RETURNING *;
          `;
          const updRes = await query(updSql, [
            keepInvoiceNo, invoice.patient_name, invoice.doctor_id, invoice.doctor_name,
            invoice.gross_amount, invoice.discount_amount, invoice.tax_amount,
            invoice.net_amount, invoice.paid_amount, invoice.balance_amount,
            invoice.payment_status, invoice.payment_mode, JSON.stringify(invoice.items),
            invoice.notes, now, existingId
          ]);
          return updRes.rows[0];
        }

        const sql = `
          INSERT INTO billing_invoices (
            id, invoice_number, case_id, patient_id, patient_name,
            doctor_id, doctor_name, gross_amount, discount_amount,
            tax_amount, net_amount, paid_amount, balance_amount,
            payment_status, payment_mode, items, notes, invoice_date,
            created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
          RETURNING *;
        `;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await query(sql, [
              invoice.id, invoice.invoice_number, invoice.case_id, invoice.patient_id,
              invoice.patient_name, invoice.doctor_id, invoice.doctor_name,
              invoice.gross_amount, invoice.discount_amount, invoice.tax_amount,
              invoice.net_amount, invoice.paid_amount, invoice.balance_amount,
              invoice.payment_status, invoice.payment_mode, JSON.stringify(invoice.items),
              invoice.notes, invoice.invoice_date, invoice.created_at, invoice.updated_at
            ]);
            return res.rows[0];
          } catch (insertErr: any) {
            if (insertErr?.code === '23505' && String(insertErr?.detail || insertErr?.message || '').includes('invoice_number') && attempt === 0) {
              invoice.invoice_number = `INV-${year}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
              continue;
            }
            throw insertErr;
          }
        }
      } catch (e: any) {
        console.warn('[BillingService] Postgres createInvoice failed, fallback:', e.message);
      }
    }

    const store = getFallbackStore();
    store.billing_invoices = [invoice, ...(store.billing_invoices || [])];
    saveFallbackStore(store);
    return invoice;
  }

  static async recordPayment(invoiceId: string, paymentData: any): Promise<any> {
    const amount = Number(paymentData.amount) || 0;
    const mode = paymentData.payment_mode || 'CASH';
    const now = new Date().toISOString();
    const receiptNum = `REC-${Date.now().toString().slice(-6)}`;

    if (isPostgresAvailable()) {
      try {
        const txResult = await withTransaction(async (client) => {
          const invRes = await client.query('SELECT * FROM billing_invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
          if (invRes.rows.length === 0) return null;

          const inv = invRes.rows[0];
          const newPaid = Number(inv.paid_amount) + amount;
          const newBal = Math.max(0, Number(inv.net_amount) - newPaid);
          const newStatus = newBal === 0 ? 'PAID' : 'PARTIAL';

          await client.query(`
            INSERT INTO billing_payments (id, invoice_id, receipt_number, patient_id, amount, payment_mode, transaction_reference, received_by, payment_date, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          `, [`pay-${Date.now()}`, invoiceId, receiptNum, inv.patient_id, amount, mode, paymentData.transaction_reference || '', paymentData.received_by || 'Cashier', now, now]);

          const updated = await client.query(`
            UPDATE billing_invoices SET paid_amount = $1, balance_amount = $2, payment_status = $3, payment_mode = $4, updated_at = $5 WHERE id = $6 RETURNING *
          `, [newPaid, newBal, newStatus, mode, now, invoiceId]);

          return { invoice: updated.rows[0], caseId: inv.case_id, newStatus };
        });

        if (txResult) {
          if (txResult.caseId && txResult.newStatus === 'PAID') {
            await QueueService.updateStatus(txResult.caseId, 'COMPLETED');
          }
          return { success: true, invoice: txResult.invoice, receiptNumber: receiptNum };
        }
      } catch (e: any) {
        console.warn('[BillingService] Postgres recordPayment transaction failed:', e.message);
      }
    }

    const store = getFallbackStore();
    const inv = (store.billing_invoices || []).find((i: any) => i.id === invoiceId);
    if (!inv) throw new Error('Invoice not found');

    inv.paid_amount = (Number(inv.paid_amount) || 0) + amount;
    inv.balance_amount = Math.max(0, Number(inv.net_amount) - inv.paid_amount);
    inv.payment_status = inv.balance_amount === 0 ? 'PAID' : 'PARTIAL';
    inv.payment_mode = mode;
    inv.updated_at = now;

    saveFallbackStore(store);

    if (inv.case_id && inv.payment_status === 'PAID') {
      await QueueService.updateStatus(inv.case_id, 'COMPLETED');
    }

    return { success: true, invoice: inv, receiptNumber: receiptNum };
  }
}
