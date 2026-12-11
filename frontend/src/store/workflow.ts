import {
  useAdminStore, useAppointmentStore, useBillingStore, useConsultationStore,
  useInventoryStore, useLabOrderStore, usePatientStore, usePharmacyStore,
  useProcedureCatalogStore, useQueueStore, useUIStore,
  type BillItem, type BillRecord, type PaymentMode, type QueueEntry
} from './index';
import { atomic } from './persistence';
import { billingApi, queueApi } from '@/services/apiClient';

export const generateClientId = (): string => Date.now().toString() + Math.random().toString(36).substring(2);

export const money = (value: number) => {
  if (!Number.isFinite(value) || value < 0) throw new Error('Amount must be a finite, non-negative number.');
  const minor = Math.round((value + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(minor)) throw new Error('Amount is too large.');
  return minor;
};
export interface Payment {
  id: string; requestId: string; billId: string; encounterId: string;
  amount: number; mode: PaymentMode; reference: string; provider: string; date: string; receivedBy: string;
}
export interface BillAudit { id: string; billId: string; action: string; reason: string; user: string; date: string }
export interface Tender { amount: number; mode: PaymentMode; reference?: string; provider?: string }
export function totals(bill: BillRecord) {
  const gross = bill.items.reduce((sum, item) => sum + money(item.total), 0);
  const discount = money(bill.discountAmount || 0);
  const foc = money(bill.focAdjustment || 0);
  const net = Math.max(0, gross - discount - foc);
  const paid = (useBillingStore.getState().payments || []).filter(p => p.billId === bill.id).reduce((sum, p) => sum + money(p.amount), 0);
  return { gross: gross / 100, discount: discount / 100, foc: foc / 100, net: net / 100, paid: paid / 100, outstanding: Math.max(0, net - paid) / 100 };
}
function derived(bill: BillRecord): BillRecord {
  const t = totals(bill);
  return { ...bill, netAmount: t.net, collectedAmount: t.paid, balance: t.outstanding, status: t.outstanding ? (t.paid ? 'PARTIAL' : 'PENDING') : (t.foc ? 'FOC' : 'PAID') };
}
function item(sourceType: string, sourceId: string, name: string, price: number, quantity = 1): BillItem {
  const safeQty = Math.max(1, Math.round(Number(quantity) || 1));
  const safePrice = Number.isFinite(Number(price)) && Number(price) >= 0 ? Number(price) : 0;
  const total = money(safePrice) * safeQty / 100;
  return { id: `${sourceType}:${sourceId}`, sourceType, sourceId, name, unitPrice: money(safePrice) / 100, quantity: safeQty, discount: 0, taxableAmount: total, tax: 0, total };
}
const PHARMACY_SOURCE_TYPES = new Set(['PHARMACY', 'TOPICAL', 'SUPPLY', 'PROCEDURE_SUPPLY']);

export function isPatientFoc(patientId?: string, encounterId?: string): boolean {
  if (patientId) {
    const p = usePatientStore.getState().getPatientById(patientId);
    if (p) {
      if (p.isFoc !== undefined) return Boolean(p.isFoc);
      if (Array.isArray(p.tags) && p.tags.includes('FOC')) return true;
    }
  }
  if (encounterId) {
    const q = useQueueStore.getState().queue.find(entry => entry.caseNumber === encounterId);
    if (q?.patientId) {
      const qp = usePatientStore.getState().getPatientById(q.patientId);
      if (qp && qp.isFoc !== undefined) return Boolean(qp.isFoc);
    }
    const consultState = useConsultationStore.getState();
    const sess =
      consultState.sessions[encounterId] ||
      (consultState.activeSession?.caseId === encounterId ? consultState.activeSession : undefined);
    if (sess?.billing?.isFoc) return true;
    if (q?.isFoc) return true;
  }
  return false;
}

export function isPharmacyRequestCompleted(encounterId?: string): boolean {
  if (!encounterId) return false;
  const key = encounterId.trim().toLowerCase();
  const pharmState = usePharmacyStore.getState();
  const req = (pharmState.pharmacyRequests || []).find(
    r => (r.caseId || '').trim().toLowerCase() === key
  );
  if (req) return req.status === 'COMPLETED';
  const legacyRx = (pharmState.prescriptions || []).find(
    p => (p.caseId || '').trim().toLowerCase() === key
  );
  return legacyRx?.status === 'DISPENSED';
}

export function generateBill(encounterId: string): BillRecord {
  const q = useQueueStore.getState().queue.find(q => q.caseNumber === encounterId);
  const state = useBillingStore.getState();
  const existing = state.bills.find(b => b.encounterId === encounterId);
  if (existing?.lifecycle === 'FINALIZED') return existing;

  const consultState = useConsultationStore.getState();
  const session =
    consultState.sessions[encounterId] ||
    (consultState.activeSession?.caseId === encounterId ? consultState.activeSession : undefined);

  const pharmState = usePharmacyStore.getState();
  const matchedPharmReq = (pharmState.pharmacyRequests || []).find(
    r => (r.caseId || '').trim().toLowerCase() === encounterId.trim().toLowerCase()
  );
  const pharmacyCompleted = isPharmacyRequestCompleted(encounterId);

  const targetPatientId = q?.patientId || existing?.patientId || session?.patientId || matchedPharmReq?.patientId || '';
  const patient = targetPatientId ? usePatientStore.getState().getPatientById(targetPatientId) : undefined;
  const patientName = patient
    ? `${patient.firstName} ${patient.lastName}`.trim()
    : (q?.patientName || session?.patientName || existing?.patientName || matchedPharmReq?.patientName || 'Patient');
  const mrdNumber = patient?.mrdNumber || session?.mrdNumber || existing?.mrdNumber || matchedPharmReq?.mrdNumber || '—';
  const doctorName = q?.doctorName || session?.doctorName || existing?.doctorName || matchedPharmReq?.doctorName || 'Consulting Doctor';

  const adminState = useAdminStore.getState();
  const inventory = useInventoryStore.getState().inventory || [];
  const procCatalog = useProcedureCatalogStore.getState().catalog || [];
  const adminProcs = (adminState as any).procedures || [];

  const existingConsultItem = (existing?.items || []).find(i => i.sourceType === 'CONSULTATION');
  const focWaived = isPatientFoc(targetPatientId, encounterId);
  const standardFee =
    (existingConsultItem?.unitPrice && existingConsultItem.unitPrice > 0 ? existingConsultItem.unitPrice : undefined) ??
    (q?.consultationFee && q.consultationFee > 0 ? q.consultationFee : undefined) ??
    (session?.billing?.consultationFee && session.billing.consultationFee > 0 ? session.billing.consultationFee : undefined) ??
    (adminState.settings?.consultationFee && adminState.settings.consultationFee > 0 ? adminState.settings.consultationFee : undefined) ??
    500;
  const fee = focWaived ? 0 : standardFee;
  const consultLabel = focWaived
    ? 'Consultation (FOC — Waived)'
    : (existingConsultItem?.name && !/FOC/i.test(existingConsultItem.name) ? existingConsultItem.name : 'Consultation');
  const items: BillItem[] = [item('CONSULTATION', encounterId, consultLabel, fee, 1)];

  // 1. Lab Investigations (from session.investigations + useLabOrderStore)
  const seenLabNames = new Set<string>();
  (session?.investigations || [])
    .filter(i => i.location !== 'EXTERNAL')
    .forEach((i, idx) => {
      const key = (i.testName || '').trim().toLowerCase();
      if (!key || seenLabNames.has(key)) return;
      seenLabNames.add(key);
      items.push(item('INVESTIGATION', i.id || i.testId || `inv-${idx}`, i.testName, Number(i.price || 0), Number(i.quantity || 1)));
    });

  const labOrders = useLabOrderStore.getState().orders || [];
  labOrders
    .filter(ord => ord.consultationId === encounterId || (targetPatientId && ord.patientId === targetPatientId && ord.consultationId === encounterId))
    .forEach(ord => {
      (ord.items || []).forEach((it, idx) => {
        const key = (it.testName || '').trim().toLowerCase();
        if (!key || seenLabNames.has(key)) return;
        seenLabNames.add(key);
        items.push(item('INVESTIGATION', it.id || `${ord.id}-${idx}`, it.testName, Number(it.price || 0), 1));
      });
    });

  // 2. Clinical Procedures & Treatment Protocol (all recorded procedures, plus consumables)
  const seenProcIds = new Set<string>();
  const seenProcNames = new Set<string>();
  (session?.procedures || []).forEach((p, idx) => {
    if (!p?.procedureName) return;
    const pid = p.id || `proc-${idx}`;
    seenProcIds.add(pid);
    const procRate = Number(
      (p as any).afterDiscountPrice ??
      p.price ??
      (p as any).actualPrice ??
      0
    );
    const label = p.sessionNumber
      ? `${p.procedureName} (Session ${p.sessionNumber}${p.sessionsCount ? `/${p.sessionsCount}` : ''})`
      : p.procedureName;
    seenProcNames.add(label.trim().toLowerCase());
    items.push(item('PROCEDURE', pid, label, procRate, 1));
    (p.consumables || []).forEach((c, ci) => {
      items.push(item('CONSUMABLE', `${pid}:${c.id || ci}`, c.name, Number(c.unitPrice || 0), Number(c.quantity || 1)));
    });
  });

  if (seenProcIds.size === 0 && session?.treatmentProtocol?.procedureName) {
    const tp = session.treatmentProtocol;
    const tpPrice = Number(
      tp.billingMode === 'session_wise'
        ? (tp.ratePerSession || tp.afterDiscountPrice || tp.actualPrice || 0)
        : (tp.afterDiscountPrice || tp.total || tp.actualPrice || 0)
    );
    seenProcNames.add(tp.procedureName.trim().toLowerCase());
    items.push(item('PROCEDURE', tp.id || `proto-${encounterId}`, tp.procedureName, tpPrice, 1));
  }

  // Preserve non-pharmacy items synced from PostgreSQL (e.g. when Reception/Pharmacy runs in a separate browser without local consultation session)
  (existing?.items || []).forEach((exItem, idx) => {
    const src = (exItem.sourceType || '').toUpperCase();
    if (src === 'CONSULTATION' || PHARMACY_SOURCE_TYPES.has(src)) return;
    const cleanName = (exItem.name || '').replace(/^(Lab|Proc):\s*/i, '').trim().toLowerCase();
    if (src === 'INVESTIGATION' && seenLabNames.has(cleanName)) return;
    if (src === 'PROCEDURE' && (seenProcNames.has(cleanName) || seenProcNames.has((exItem.name || '').trim().toLowerCase()))) return;
    if (src === 'INVESTIGATION') seenLabNames.add(cleanName);
    if (src === 'PROCEDURE') seenProcNames.add(cleanName);
    items.push(item(src || 'SERVICE', exItem.sourceId || exItem.id || `ex-${idx}`, exItem.name, Number(exItem.unitPrice || 0), Number(exItem.quantity || 1)));
  });

  // 3 & 4. Procedure Supplies & Prescribed Medicines — ONLY calculated into billing after Pharmacy marks the request Completed
  if (pharmacyCompleted) {
    const seenSupplyNames = new Set<string>();
    const addSupplyItem = (sup: any, idx: number, prefix: string) => {
      const supName = (sup.itemName || sup.name || '').trim();
      if (!supName) return;
      const key = supName.toLowerCase();
      if (seenSupplyNames.has(key)) return;
      seenSupplyNames.add(key);
      const matchAdminProc = adminProcs.find((p: any) => p.id === sup.procedureId || p.name?.toLowerCase() === key);
      const matchCatalogProc = procCatalog.find((p: any) => p.id === sup.procedureId || p.name?.toLowerCase() === key);
      const matchDrug = inventory.find(d => d.id === sup.drugId || d.name?.toLowerCase() === key);
      const unitRate = Number(
        sup.unitPrice ??
        sup.price ??
        matchAdminProc?.price ??
        matchCatalogProc?.price ??
        matchDrug?.unitPrice ??
        0
      );
      items.push(item('SUPPLY', sup.id || `${prefix}-${idx}`, supName, unitRate, Number(sup.quantity || 1)));
    };

    (matchedPharmReq?.procedureSupplies || []).forEach((sup, idx) => addSupplyItem(sup, idx, 'preq-sup'));
    ((session as any)?.procedurePrescriptions || []).forEach((sup: any, idx: number) => addSupplyItem(sup, idx, 'sup'));

    const seenMedNames = new Set<string>();
    const addMedItem = (p: any, idx: number, prefix: string) => {
      const medName = (p.brandName || p.drugName || p.generic || '').trim();
      if (!medName) return;
      const key = medName.toLowerCase();
      if (seenMedNames.has(key)) return;
      seenMedNames.add(key);
      const invMatch = inventory.find(d => d.id === p.drugId || d.name?.toLowerCase() === key || d.brandName?.toLowerCase() === key);
      const parsedExplicit = Number(p.unitPrice);
      const parsedLegacy = Number(p.price);
      const unitRate =
        (Number.isFinite(parsedExplicit) && parsedExplicit > 0)
          ? parsedExplicit
          : Number(invMatch?.unitPrice || 0) || (Number.isFinite(parsedLegacy) && parsedLegacy > 0 ? parsedLegacy : 0);
      const qty = Math.max(1, Math.round(Number(p.quantity ?? p.totalQty ?? p.prescribedQty ?? 1)));
      items.push(item(p.topical ? 'TOPICAL' : 'PHARMACY', p.id || `${prefix}-${idx}`, medName, unitRate, qty));
    };

    (matchedPharmReq?.medicines || []).forEach((m, idx) => addMedItem(m, idx, 'preq-rx'));
    (session?.prescriptions || []).forEach((p: any, idx: number) => addMedItem(p, idx, 'rx'));

    const pharmacyPrescriptions = pharmState.prescriptions || [];
    pharmacyPrescriptions
      .filter(prx => prx.caseId?.toLowerCase() === encounterId.toLowerCase())
      .forEach(prx => {
        (prx.items || []).forEach((it, idx) => addMedItem(it, idx, prx.id));
      });
  }

  const bill = derived({
    ...(existing || {}),
    id: existing?.id || generateClientId(),
    encounterId,
    invoiceNumber: existing?.invoiceNumber || `INV-${new Date().getFullYear()}-${encounterId.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}`,
    patientId: targetPatientId,
    patientName,
    mrdNumber,
    doctorName,
    date: existing?.date || new Date().toISOString().slice(0, 10),
    lifecycle: 'DRAFT',
    items,
    netAmount: 0,
    collectedAmount: 0,
    balance: 0,
    status: 'PENDING',
  });
  useBillingStore.setState({ bills: [...state.bills.filter(b => b.id !== bill.id), bill] });
  return bill;
}

export function syncBillAfterPharmacyCompletion(encounterId: string): BillRecord | null {
  if (!encounterId) return null;
  const updated = generateBill(encounterId);
  if (!updated || updated.lifecycle === 'FINALIZED' || !updated.patientId) return updated;
  const t = totals(updated);
  billingApi.create({
    id: updated.id,
    invoice_number: updated.invoiceNumber || `INV-${new Date().getFullYear()}-${encounterId.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}`,
    case_id: encounterId,
    patient_id: updated.patientId,
    patient_name: updated.patientName,
    doctor_name: updated.doctorName,
    gross_amount: t.gross,
    discount_amount: t.discount,
    tax_amount: 0,
    net_amount: t.net,
    paid_amount: t.paid,
    balance_amount: t.outstanding,
    payment_status: t.outstanding > 0 ? (t.paid > 0 ? 'PARTIAL' : 'PENDING') : 'PENDING',
    payment_mode: updated.paymentMode || 'CASH',
    items: updated.items || [],
  }).catch(() => {});
  return updated;
}

export function syncBillAfterFocDeclared(encounterId: string): BillRecord | null {
  return syncBillAfterPharmacyCompletion(encounterId);
}
export function receivePayment(billId: string, tenders: Tender[], requestId: string): BillRecord {
  return atomic(() => {
    const state = useBillingStore.getState();
    const bill = state.bills.find(b => b.id === billId);
    if (!bill?.encounterId) throw new Error('Select an encounter bill.');
    if (!requestId.trim()) throw new Error('Payment request ID is required.');
    if ((state.payments || []).some(p => p.requestId === requestId)) {
      if ((state.payments || []).some(p => p.requestId === requestId && p.billId !== billId)) throw new Error('Request ID already used for another bill.');
      return bill;
    }
    if (bill.lifecycle === 'FINALIZED') throw new Error('Finalized bills are read-only.');
    if (!tenders.length) throw new Error('Enter at least one payment.');
    const receivedBy = useUIStore.getState().currentUser.name;
    if (!receivedBy.trim()) throw new Error('A receiving user is required.');
    const payments = tenders.map(t => {
      if (!['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'REMOTE_PAYMENT'].includes(t.mode) || money(t.amount) <= 0) throw new Error('Select a valid payment mode and amount greater than zero.');
      const autoRef = t.mode !== 'CASH' ? `${t.mode}-${Date.now().toString().slice(-6)}` : '';
      const autoProvider = t.mode !== 'CASH' ? (t.mode === 'UPI' ? 'MedFlow UPI' : t.mode === 'CARD' ? 'POS Terminal' : 'Bank Transfer') : '';
      return { id: generateClientId(), requestId, billId, encounterId: bill.encounterId!, amount: money(t.amount) / 100,
        mode: t.mode, reference: t.reference?.trim() || autoRef, provider: t.provider?.trim() || autoProvider, date: new Date().toISOString().slice(0, 10), receivedBy };
    });
    if (payments.reduce((sum, p) => sum + money(p.amount), 0) > money(totals(bill).outstanding)) throw new Error('Payment exceeds the outstanding balance.');
    useBillingStore.setState({ payments: [...(state.payments || []), ...payments] });
    const updated = derived(bill);
    useBillingStore.setState({ bills: state.bills.map(b => b.id === billId ? updated : b) });
    return updated;
  });
}
export function adjustBill(billId: string, kind: 'AMOUNT' | 'PERCENT' | 'FOC', amount: number, reason: string) {
  const user = useUIStore.getState().currentUser;
  if (!['admin', 'administrator', 'reception', 'receptionist', 'doctor'].includes((user.role || '').toLowerCase())) {
    throw new Error('Only authorized clinic staff can apply billing adjustments.');
  }
  if (kind === 'FOC' && (user.role || '').toLowerCase() !== 'doctor') {
    throw new Error('FOC can only be selected from the Doctor panel.');
  }
  if (!reason.trim()) throw new Error('An authorization reason is required.');
  const state = useBillingStore.getState(); const bill = state.bills.find(b => b.id === billId);
  if (!bill || bill.lifecycle === 'FINALIZED') throw new Error('Select an editable draft bill.');
  const t = totals(bill);
  if (kind === 'PERCENT' && amount > 100) throw new Error('Percentage cannot exceed 100.');
  const discount = kind === 'PERCENT' ? Math.round(money(t.gross) * amount / 100) / 100 : amount;
  if (kind !== 'FOC' && money(discount) > money(t.gross - t.paid)) throw new Error('Discount exceeds the unpaid amount.');
  if (kind === 'FOC' && t.paid > 0) throw new Error('Refund existing payments before applying FOC.');
  const updated = derived({ ...bill, discountAmount: kind === 'FOC' ? 0 : discount, focAdjustment: kind === 'FOC' ? t.gross : 0 });
  useBillingStore.setState({ bills: state.bills.map(b => b.id === billId ? updated : b),
    audit: [...(state.audit || []), { id: generateClientId(), billId, action: kind === 'FOC' ? 'FOC Applied' : `Discount ${kind}`, reason, user: user.name, date: new Date().toISOString() }] });
}
export function settleAndFinalize(billId: string, tenders: Tender[], requestId: string) {
  return atomic(() => {
    let bill = useBillingStore.getState().bills.find(b => b.id === billId);
    if (!bill) throw new Error('Bill not found.');
    if (bill.lifecycle === 'FINALIZED') return bill;
    if (tenders.length) bill = receivePayment(billId, tenders, requestId);
    if (money(totals(bill).outstanding) !== 0) throw new Error('Settle the entire outstanding balance before finalization.');
    const settings = useAdminStore.getState().settings;
    const clinicSnapshot = {
      ...settings,
      name: settings?.name?.trim() || 'MedFlow Dermatology & OPD Clinic',
      address: settings?.address?.trim() || 'Surat Central Outpatient Department, Gujarat',
      gstNumber: settings?.gstNumber?.trim() || '',
    };
    const patientObj = bill.patientId ? usePatientStore.getState().getPatientById(bill.patientId) : undefined;
    const finalBill: BillRecord = {
      ...bill,
      lifecycle: 'FINALIZED',
      status: 'PAID',
      finalizedAt: new Date().toISOString(),
      dischargedAt: new Date().toISOString(),
      invoiceNumber: bill.invoiceNumber || `INV-${new Date().getFullYear()}-${generateClientId().slice(-8).toUpperCase()}`,
      clinicSnapshot,
      patientSnapshot: patientObj ? { ...patientObj } : bill.patientSnapshot,
    };
    useBillingStore.setState({ bills: useBillingStore.getState().bills.map(b => b.id === billId ? finalBill : b) });

    // Update queue entry billing status & close patient request
    const queueState = useQueueStore.getState();
    const matchingQueue = queueState.queue.find(
      q => (bill.encounterId && q.caseNumber === bill.encounterId) || (bill.patientId && q.patientId === bill.patientId)
    );
    if (matchingQueue) {
      queueState.updateQueueEntry(matchingQueue.id, {
        billingStatus: 'PAID',
        status: 'COMPLETED',
        stage: 'COMPLETED',
        closedAt: new Date().toISOString(),
      });
      queueApi.updateStatus(matchingQueue.id, 'COMPLETED').catch(() => {});
    }

    // Persist finalized PAID invoice to PostgreSQL so all Reception/Doctor devices stay in sync
    billingApi.create({
      id: finalBill.id,
      invoice_number: finalBill.invoiceNumber,
      case_id: finalBill.encounterId || '',
      patient_id: finalBill.patientId,
      patient_name: finalBill.patientName,
      doctor_name: finalBill.doctorName,
      gross_amount: finalBill.netAmount + (finalBill.discountAmount || 0),
      discount_amount: finalBill.discountAmount || 0,
      tax_amount: 0,
      net_amount: finalBill.netAmount,
      paid_amount: finalBill.collectedAmount || finalBill.netAmount,
      balance_amount: 0,
      payment_status: 'PAID',
      payment_mode: finalBill.paymentMode || 'CASH',
      items: finalBill.items || [],
    }).catch(() => {});

    return finalBill;
  });
}
export function checkIn(entry: Omit<QueueEntry, 'id'>, tenders: Tender[] = [], requestId = generateClientId()) {
  return atomic(() => {
    const queue = useQueueStore.getState().addToQueue(entry);
    let bill = generateBill(queue.caseNumber);
    if (tenders.length && totals(bill).outstanding > 0) {
      bill = receivePayment(bill.id, tenders, requestId);
    }
    const t = totals(bill);
    const payStatus =
      bill.status === 'FOC' || (entry.isFoc && t.net === 0)
        ? 'FOC'
        : t.outstanding === 0
          ? 'PAID'
          : t.paid > 0
            ? 'PARTIAL'
            : 'PENDING';
    billingApi.create({
      id: bill.id,
      invoice_number: bill.invoiceNumber,
      case_id: queue.caseNumber,
      patient_id: bill.patientId,
      patient_name: bill.patientName,
      doctor_id: entry.doctorId,
      doctor_name: bill.doctorName,
      gross_amount: t.gross,
      discount_amount: t.discount,
      tax_amount: 0,
      net_amount: t.net,
      paid_amount: t.paid,
      balance_amount: t.outstanding,
      payment_status: payStatus,
      payment_mode: tenders[0]?.mode || (payStatus === 'FOC' ? 'FOC' : 'CASH'),
      items: bill.items || [],
    }).catch(() => {});
    return queue;
  });
}
export function endConsultation(encounterId: string) {
  return atomic(() => {
    const session = useConsultationStore.getState().sessions[encounterId];
    if (!session) throw new Error('Consultation not found.');
    if (!session.complaints.presentComplaint.trim() || !(session.diagnosis.finalDiagnosis || session.diagnosis.provisional).trim()) throw new Error('Record the chief complaint and diagnosis before ending consultation.');
    if (session.isFinalized) return;
    for (const p of session.procedures) {
      if (p.consentRequired && (p.completedInClinic || p.status === 'Done') && !session.consents?.some(c => c.procedureId === p.id && c.signature && c.content)) throw new Error('Signed consent is required for ' + p.procedureName + '.');
    }
    useConsultationStore.getState().loadSession(encounterId);
    useConsultationStore.getState().finalizeConsultation();
    generateBill(encounterId);
    useQueueStore.getState().endSessionAndSendToBilling(encounterId);
    const date = session.diagnosis.followUpDate;
    if (date && !useAppointmentStore.getState().appointments.some(a => a.sourceEncounterId === encounterId)) {
      useAppointmentStore.getState().addAppointment({ patientId: session.patientId, patientName: session.patientName, doctorId: session.doctorId,
        doctorName: session.doctorName, date, time: '', visitType: 'Follow-Up', status: 'SCHEDULED', sourceEncounterId: encounterId });
    }
  });
}
export function discharge(encounterId: string) {
  const billingState = useBillingStore.getState();
  const bill = billingState.bills.find(b => b.encounterId === encounterId || b.id === encounterId);
  if (!bill || (bill.lifecycle !== 'FINALIZED' && totals(bill).outstanding > 0) || totals(bill).outstanding > 0) {
    throw new Error('Finalize and settle the bill before discharge.');
  }
  const nowIso = new Date().toISOString();
  const queueState = useQueueStore.getState();
  const entry =
    queueState.queue.find(q => q.caseNumber === encounterId || q.id === encounterId) ||
    (bill.encounterId ? queueState.queue.find(q => q.caseNumber === bill.encounterId || q.id === bill.encounterId) : undefined) ||
    (bill.patientId ? queueState.queue.find(q => q.patientId === bill.patientId && q.status !== 'COMPLETED') : undefined) ||
    (bill.patientId ? queueState.queue.find(q => q.patientId === bill.patientId) : undefined);

  if (entry) {
    queueState.updateQueueEntry(entry.id, {
      status: 'COMPLETED',
      stage: 'COMPLETED',
      closedAt: nowIso,
      billingStatus: 'PAID',
    });
    queueApi.updateStatus(entry.id, 'COMPLETED').catch(() => {});
  }

  useBillingStore.setState({
    bills: billingState.bills.map(b =>
      b.id === bill.id ? { ...b, lifecycle: 'FINALIZED', dischargedAt: b.dischargedAt || nowIso } : b
    ),
  });
}

export function dispensePrescription(encounterId: string, prescriptionId: string) {
  return atomic(() => {
    const state = useConsultationStore.getState(); const session = state.sessions[encounterId];
    const rx = session?.prescriptions.find(p => p.id === prescriptionId);
    if (!session?.isFinalized || !rx) throw new Error('Select a prescription from a completed consultation.');
    if (rx.dispensed) return;
    if (useBillingStore.getState().bills.some(b => b.encounterId === encounterId && b.lifecycle === 'FINALIZED')) throw new Error('Finalized bills cannot accept dispensing charges.');
    const inventory = useInventoryStore.getState().inventory;
    const drug = inventory.find(d => d.id === rx.drugId);
    const quantity = Number(rx.totalQty);
    if (!drug || !Number.isInteger(quantity) || quantity < 1 || quantity > drug.stock) throw new Error('Select a configured medicine with sufficient stock and a positive quantity.');
    useInventoryStore.setState({ inventory: inventory.map(d => d.id === drug.id ? { ...d, stock: d.stock - quantity } : d) });
    const updated = { ...session, prescriptions: session.prescriptions.map(p => p.id === prescriptionId ? { ...p, dispensed: true, price: drug.unitPrice } : p) };
    useConsultationStore.setState({ sessions: { ...state.sessions, [encounterId]: updated }, activeSession: state.activeSession?.caseId === encounterId ? updated : state.activeSession });
    generateBill(encounterId);
  });
}
