'use client';
import { useRef, useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  Wallet, CreditCard, Receipt, Printer, CheckCircle2,
  AlertCircle, ShieldCheck, UserCheck, Plus,
  Trash2, Search, RotateCcw, ArrowLeft,
  FileText, Building2, ChevronRight,
  TrendingUp, Banknote, Smartphone, Activity,
  Calendar, Layers, X, QrCode,
  Copy, Maximize2, CheckCheck, Stethoscope, TestTube2,
  Syringe, Pill, HeartPulse, ClipboardList, History, Scissors, RefreshCw
} from 'lucide-react';
import {
  useBillingStore, useQueueStore, usePatientStore, useUIStore, useAdminStore,
  useConsultationStore, useLabOrderStore, usePharmacyStore, useDoctorStore,
  useInventoryStore, useProcedureCatalogStore,
  type PaymentMode, type BillRecord
} from '@/store';
import { billingApi, consultationApi, queueApi } from '@/services/apiClient';
import {
  adjustBill, generateBill, settleAndFinalize, isPharmacyRequestCompleted, isPatientFoc,
  totals, generateClientId, type Tender
} from '@/store/workflow';
import Pagination from '@/components/Pagination';

const UPI_ID = 'medflow@upi';

interface UnifiedListRow {
  rowKey: string;
  billId?: string;
  caseId: string;
  invoiceNumber: string;
  date: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  tokenDisplay?: string;
  doctorName: string;
  gross: number;
  paid: number;
  outstanding: number;
  status: 'PENDING' | 'PARTIAL' | 'FINALIZED' | 'DRAFT';
  isFromDoctorHandover: boolean;
  isFoc?: boolean;
  queueId?: string;
  bill?: BillRecord;
}

export default function BillingPage() {
  const { bills, payments, audit } = useBillingStore();
  const { patients } = usePatientStore();
  const { queue } = useQueueStore();
  const { currentUser } = useUIStore();
  const { sessions, activeSession } = useConsultationStore();
  const { orders: labOrders } = useLabOrderStore();
  const { prescriptions: pharmacyPrescriptions, pharmacyRequests } = usePharmacyStore();
  const { inventory } = useInventoryStore();
  const { catalog: procCatalog } = useProcedureCatalogStore();
  const { doctors } = useDoctorStore();
  const { procedures: adminProcedures } = useAdminStore() as any;

  const [selectedBillId, setSelectedBillId] = useState<string>('');
  const [remoteSession, setRemoteSession] = useState<any>(null);
  const [remoteProtocol, setRemoteProtocol] = useState<any>(null);
  const [detailsTab, setDetailsTab] = useState<'ALL' | 'CHARGES' | 'LABS' | 'PROCEDURES' | 'SUPPLIES' | 'MEDICINES' | 'CLINICAL'>('ALL');
  const [showDiscountBox, setShowDiscountBox] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tenders, setTenders] = useState<Tender[]>([{ mode: 'CASH', amount: 0 }]);
  const [kind, setKind] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'SETTLED' | 'FINALIZED'>('ALL');
  const [billingPage, setBillingPage] = useState(1);
  const [billingPageSize, setBillingPageSize] = useState(10);

  // Instant Settle Modal (UPI QR / Cash / Card / Bank)
  const [settleModalBill, setSettleModalBill] = useState<BillRecord | null>(null);
  const [settleMethod, setSettleMethod] = useState<'UPI' | 'CASH' | 'CARD' | 'BANK_TRANSFER'>('UPI');
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleRef, setSettleRef] = useState('');
  const [settleProvider, setSettleProvider] = useState('');
  const [cashTendered, setCashTendered] = useState<number>(0);
  const [showLargeQR, setShowLargeQR] = useState(false);
  const [copiedUPI, setCopiedUPI] = useState(false);
  const [settleDone, setSettleDone] = useState(false);
  const [settleResult, setSettleResult] = useState<{ invoiceNum: string; amount: number; mode: string } | null>(null);
  const [dischargeAlert, setDischargeAlert] = useState<{
    billId: string;
    patientName: string;
    caseId: string;
    invoiceNumber: string;
    paidAmount: number;
  } | null>(null);

  const lock = useRef(false);
  const request = useRef(generateClientId());

  const bill = useMemo(() => bills.find(b => b.id === selectedBillId) || null, [bills, selectedBillId]);
  const total = bill ? totals(bill) : null;

  // Dynamically hydrate consultation & treatment protocol from backend when viewing a bill
  useEffect(() => {
    const caseId = bill?.encounterId;
    if (!caseId) {
      setRemoteSession(null);
      setRemoteProtocol(null);
      return;
    }
    let cancelled = false;
    setRemoteSession(null);
    setRemoteProtocol(null);

    // Hydrate from backend consultation API
    consultationApi
      .getByCaseId(caseId)
      .then((res: any) => {
        if (cancelled) return;
        const data = res?.data || res;
        if (data && (data.caseId || data.investigations || data.prescriptions || data.procedures || data.complaints)) {
          setRemoteSession(data);
          // Sync into local consultation store if missing or empty so generateBill compiles all charges dynamically
          const cState = useConsultationStore.getState();
          const localSess = cState.sessions[caseId];
          if (!localSess) {
            useConsultationStore.setState({
              sessions: { ...cState.sessions, [caseId]: data },
            });
          }
        }
      })
      .catch(() => {});

    // Hydrate from treatment protocol API
    fetch(`/api/treatment-protocol/${encodeURIComponent(caseId)}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((json: any) => {
        if (cancelled || !json) return;
        if (json?.protocol || json?.sessions) {
          setRemoteProtocol(json);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [bill?.id, bill?.encounterId]);

  // Keep draft bill charges synced automatically when doctor adds labs/procedures or Pharmacy marks a request Completed
  useEffect(() => {
    if (!bill?.encounterId || bill.lifecycle === 'FINALIZED') return;
    try {
      const updated = generateBill(bill.encounterId);
      const nextOut = totals(updated).outstanding;
      setTenders(prev => (prev.length === 1 ? [{ ...prev[0], amount: nextOut }] : prev));
    } catch {}
  }, [
    bill?.encounterId,
    bill?.lifecycle,
    sessions,
    activeSession,
    labOrders,
    pharmacyPrescriptions,
    pharmacyRequests,
    patients,
  ]);

  // Auto-open details when arriving with ?caseId=... (e.g. from Doctor Finalize handover popup)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const targetCaseId = params.get('caseId');
    if (!targetCaseId || selectedBillId) return;

    const matched =
      bills.find(b => b.encounterId === targetCaseId) ||
      (() => {
        const q = queue.find(e => e.caseNumber === targetCaseId);
        return q ? bills.find(b => b.patientId === q.patientId) : undefined;
      })();

    if (matched) {
      setSelectedBillId(matched.id);
      setTenders([{ mode: 'CASH', amount: totals(matched).outstanding }]);
    } else {
      const q = queue.find(e => e.caseNumber === targetCaseId);
      if (q) {
        try {
          const created = generateBill(targetCaseId);
          if (created) {
            setSelectedBillId(created.id);
            setTenders([{ mode: 'CASH', amount: totals(created).outstanding }]);
          }
        } catch {}
      }
    }
  }, [bills, queue, selectedBillId]);

  useEffect(() => {
    setBillingPage(1);
  }, [statusFilter, searchFilter]);

  const act = (fn: () => void) => {
    setError('');
    setNotice('');
    try {
      fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    }
  };

  // Build ONE clean unified billing list (Doctor Handover pending items + all generated bills)
  const unifiedRows = useMemo<UnifiedListRow[]>(() => {
    const rows: UnifiedListRow[] = [];
    const billIdsSeen = new Set<string>();
    const casesSeen = new Set<string>();

    // 1. Doctor-finalized patients awaiting checkout first (highlighted at top of list)
    queue
      .filter(q => q.status === 'BILLING_PENDING')
      .forEach(q => {
        const matchedBill = bills.find(
          b => b.encounterId === q.caseNumber || (q.patientId && b.patientId === q.patientId && totals(b).outstanding > 0)
        );
        casesSeen.add(q.caseNumber);
        if (matchedBill) {
          billIdsSeen.add(matchedBill.id);
          const t = totals(matchedBill);
          rows.push({
            rowKey: `bill-${matchedBill.id}`,
            billId: matchedBill.id,
            caseId: matchedBill.encounterId || q.caseNumber,
            invoiceNumber: matchedBill.invoiceNumber || matchedBill.encounterId || 'Draft',
            date: matchedBill.date || new Date().toISOString().slice(0, 10),
            patientId: matchedBill.patientId,
            patientName: matchedBill.patientName,
            mrdNumber: matchedBill.mrdNumber || '—',
            tokenDisplay: q.tokenDisplay,
            doctorName: matchedBill.doctorName || q.doctorName || '—',
            gross: t.gross,
            paid: t.paid,
            outstanding: t.outstanding,
            status: matchedBill.lifecycle === 'FINALIZED' ? 'FINALIZED' : t.outstanding > 0 ? (t.paid > 0 ? 'PARTIAL' : 'PENDING') : 'DRAFT',
            isFromDoctorHandover: true,
            isFoc: isPatientFoc(matchedBill.patientId || q.patientId, matchedBill.encounterId || q.caseNumber),
            queueId: q.id,
            bill: matchedBill,
          });
        } else {
          const focRow = isPatientFoc(q.patientId, q.caseNumber);
          const fee = focRow ? 0 : Number(q.consultationFee || 500);
          rows.push({
            rowKey: `queue-${q.id}`,
            caseId: q.caseNumber,
            invoiceNumber: 'Pending Bill',
            date: new Date().toISOString().slice(0, 10),
            patientId: q.patientId,
            patientName: q.patientName,
            mrdNumber: '—',
            tokenDisplay: q.tokenDisplay,
            doctorName: q.doctorName || '—',
            gross: fee,
            paid: 0,
            outstanding: fee,
            status: 'PENDING',
            isFromDoctorHandover: true,
            isFoc: focRow,
            queueId: q.id,
          });
        }
      });

    // 2. All remaining billing records
    bills.forEach(b => {
      if (billIdsSeen.has(b.id)) return;
      const t = totals(b);
      const q = queue.find(e => e.caseNumber === b.encounterId || (b.patientId && e.patientId === b.patientId));
      rows.push({
        rowKey: `bill-${b.id}`,
        billId: b.id,
        caseId: b.encounterId || '—',
        invoiceNumber: b.invoiceNumber || b.encounterId || 'Draft',
        date: b.date || new Date().toISOString().slice(0, 10),
        patientId: b.patientId,
        patientName: b.patientName,
        mrdNumber: b.mrdNumber || '—',
        tokenDisplay: q?.tokenDisplay,
        doctorName: b.doctorName || q?.doctorName || '—',
        gross: t.gross,
        paid: t.paid,
        outstanding: t.outstanding,
        status: b.lifecycle === 'FINALIZED' ? 'FINALIZED' : t.outstanding > 0 ? (t.paid > 0 ? 'PARTIAL' : 'PENDING') : 'DRAFT',
        isFromDoctorHandover: Boolean(q?.status === 'BILLING_PENDING'),
        isFoc: isPatientFoc(b.patientId, b.encounterId),
        queueId: q?.id,
        bill: b,
      });
    });

    return rows;
  }, [bills, queue, patients]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return unifiedRows.filter(r => {
      if (statusFilter === 'PENDING' && r.outstanding <= 0 && !r.isFromDoctorHandover) return false;
      if (statusFilter === 'SETTLED' && (r.outstanding > 0 || r.paid === 0)) return false;
      if (statusFilter === 'FINALIZED' && r.status !== 'FINALIZED') return false;

      if (q) {
        return (
          r.patientName.toLowerCase().includes(q) ||
          r.invoiceNumber.toLowerCase().includes(q) ||
          r.caseId.toLowerCase().includes(q) ||
          r.mrdNumber.toLowerCase().includes(q) ||
          r.doctorName.toLowerCase().includes(q) ||
          (r.tokenDisplay || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [unifiedRows, statusFilter, searchFilter]);

  const paginatedRows = useMemo(() => {
    const start = (billingPage - 1) * billingPageSize;
    return filteredRows.slice(start, start + billingPageSize);
  }, [filteredRows, billingPage, billingPageSize]);

  // Real clinical & encounter details for selected bill (merged dynamically from local consultation, backend consultation, labs, procedures, supplies, and pharmacy)
  const encounterDetails = useMemo(() => {
    if (!bill) return null;

    let session: any = (bill.encounterId ? sessions[bill.encounterId] : null) || null;
    if (!session && activeSession && (activeSession.caseId === bill.encounterId || activeSession.patientId === bill.patientId)) {
      session = activeSession;
    }
    if (!session) {
      const qMatch = queue.find(q => q.caseNumber === bill.encounterId || q.patientId === bill.patientId);
      if (qMatch && sessions[qMatch.caseNumber]) {
        session = sessions[qMatch.caseNumber];
      }
    }
    // Merge remote backend consultation if present
    if (remoteSession) {
      session = {
        ...(remoteSession || {}),
        ...(session || {}),
        complaints: session?.complaints?.presentComplaint ? session.complaints : remoteSession?.complaints,
        vitals: session?.vitals?.bpSystolic ? session.vitals : remoteSession?.vitals,
        diagnosis: (session?.diagnosis?.finalDiagnosis || session?.diagnosis?.provisional) ? session.diagnosis : remoteSession?.diagnosis,
        investigations: (session?.investigations?.length ? session.investigations : remoteSession?.investigations) || [],
        procedures: (session?.procedures?.length ? session.procedures : remoteSession?.procedures) || [],
        procedurePrescriptions: (session?.procedurePrescriptions?.length ? session.procedurePrescriptions : remoteSession?.procedurePrescriptions) || [],
        prescriptions: (session?.prescriptions?.length ? session.prescriptions : remoteSession?.prescriptions) || [],
        treatmentProtocol: session?.treatmentProtocol?.procedureName ? session.treatmentProtocol : remoteSession?.treatmentProtocol,
      };
    }

    const doc = doctors.find(d => d.name === bill.doctorName || d.name === session?.doctorName || d.id === session?.doctorId);
    const qEntry = queue.find(q => q.caseNumber === bill.encounterId || q.patientId === bill.patientId);

    // 1. Lab items (real session + lab orders + bill items)
    const labs: Array<{ id: string; name: string; code?: string; category: string; specimen?: string; status: string; result?: string; price: number }> = [];
    (session?.investigations || []).forEach((inv: any, idx: number) => {
      if (!inv?.testName) return;
      labs.push({
        id: inv.id || inv.testId || `inv-${idx}`,
        name: inv.testName,
        category: inv.category || 'Laboratory',
        specimen: inv.specimenTube,
        status: inv.status || 'ORDERED',
        result: inv.resultValue,
        price: Number(inv.price || 0),
      });
    });
    labOrders
      .filter(
        o =>
          (bill.encounterId && o.consultationId === bill.encounterId) ||
          (qEntry && o.consultationId === qEntry.caseNumber) ||
          (bill.patientId && o.patientId === bill.patientId && (!o.consultationId || o.consultationId === bill.encounterId))
      )
      .forEach(ord => {
        ord.items.forEach(item => {
          if (!labs.some(x => x.name.toLowerCase() === item.testName.toLowerCase())) {
            labs.push({
              id: item.id,
              name: item.testName,
              code: item.code,
              category: item.category || 'Laboratory',
              specimen: item.specimen,
              status: item.status || ord.status || 'ORDERED',
              price: Number(item.price || 0),
            });
          }
        });
      });
    bill.items.filter(i => i.sourceType === 'INVESTIGATION').forEach(i => {
      if (!labs.some(x => x.name.toLowerCase() === i.name.toLowerCase())) {
        labs.push({
          id: i.id,
          name: i.name,
          category: 'Investigation',
          status: 'ORDERED',
          price: i.unitPrice,
        });
      }
    });

    // 2. Procedures & Treatment Protocol (real session + remote protocol + bill items)
    const procedures: Array<{ id: string; name: string; status: string; sessions?: string; notes?: string; price: number; consumables?: Array<{ name: string; quantity: number; unitPrice: number }> }> = [];
    const sourceProcs =
      (session?.procedures && session.procedures.length > 0)
        ? session.procedures
        : (Array.isArray(remoteProtocol?.sessions) ? remoteProtocol.sessions : []);

    sourceProcs.forEach((p: any, idx: number) => {
      if (!p?.procedureName) return;
      procedures.push({
        id: p.id || `proc-${idx}`,
        name: p.procedureName,
        status: p.completedInClinic ? 'Completed' : (p.status || 'Scheduled'),
        sessions: p.sessionNumber ? `Session ${p.sessionNumber}${p.sessionsCount ? ` of ${p.sessionsCount}` : ''}` : undefined,
        notes: p.notes || p.note,
        price: Number(p.afterDiscountPrice ?? p.price ?? p.actualPrice ?? 0),
        consumables: p.consumables?.map((c: any) => ({ name: c.name, quantity: c.quantity, unitPrice: c.unitPrice })),
      });
    });

    const activeProto = session?.treatmentProtocol?.procedureName ? session.treatmentProtocol : remoteProtocol?.protocol;
    if (procedures.length === 0 && activeProto?.procedureName) {
      procedures.push({
        id: activeProto.id || 'proto-1',
        name: activeProto.procedureName,
        status: activeProto.status || 'ACTIVE',
        sessions: activeProto.totalSessions ? `${activeProto.totalSessions} Sessions Protocol` : undefined,
        notes: activeProto.note || activeProto.bodyPart || undefined,
        price: Number(
          activeProto.billingMode === 'session_wise'
            ? (activeProto.ratePerSession || activeProto.afterDiscountPrice || activeProto.actualPrice || 0)
            : (activeProto.afterDiscountPrice || activeProto.total || activeProto.actualPrice || 0)
        ),
      });
    }

    bill.items.filter(i => i.sourceType === 'PROCEDURE').forEach(i => {
      if (!procedures.some(x => x.name.toLowerCase() === i.name.toLowerCase())) {
        procedures.push({
          id: i.id,
          name: i.name,
          status: 'Billed',
          price: i.unitPrice,
        });
      }
    });

    const matchedPharmReq = (pharmacyRequests || []).find(
      r => bill.encounterId && r.caseId?.toLowerCase() === bill.encounterId.toLowerCase()
    );
    const pharmacyCompleted = isPharmacyRequestCompleted(bill.encounterId);

    // 3. Procedure Supplies (Pharmacy request + Tab 3 Procedure Supplies + SUPPLY bill items)
    const supplies: Array<{ id: string; name: string; code?: string; category?: string; quantity: number; unit: string; unitPrice: number; total: number }> = [];
    const pushSupply = (sup: any, idx: number, prefix: string) => {
      const supName = (sup.itemName || sup.name || '').trim();
      if (!supName || supplies.some(x => x.name.toLowerCase() === supName.toLowerCase())) return;
      const matchAdmin = (adminProcedures || []).find((p: any) => p.id === sup.procedureId || p.name?.toLowerCase() === supName.toLowerCase());
      const matchCat = (procCatalog || []).find((p: any) => p.id === sup.procedureId || p.name?.toLowerCase() === supName.toLowerCase());
      const matchInv = (inventory || []).find(d => d.id === sup.drugId || d.name?.toLowerCase() === supName.toLowerCase());
      const qty = Math.max(1, Number(sup.quantity || 1));
      const rate = Number(sup.unitPrice ?? sup.price ?? matchAdmin?.price ?? matchCat?.price ?? matchInv?.unitPrice ?? 0);
      supplies.push({
        id: sup.id || `${prefix}-${idx}`,
        name: supName,
        code: sup.idCode || sup.code,
        category: sup.category || 'Procedure Supply',
        quantity: qty,
        unit: sup.unit || 'Nos',
        unitPrice: rate,
        total: rate * qty,
      });
    };
    (matchedPharmReq?.procedureSupplies || []).forEach((sup: any, idx: number) => pushSupply(sup, idx, 'preq-sup'));
    (session?.procedurePrescriptions || []).forEach((sup: any, idx: number) => pushSupply(sup, idx, 'sup'));
    bill.items.filter(i => i.sourceType === 'SUPPLY' || i.sourceType === 'CONSUMABLE').forEach(i => {
      if (!supplies.some(x => x.name.toLowerCase() === i.name.toLowerCase())) {
        supplies.push({
          id: i.id,
          name: i.name,
          category: i.sourceType,
          quantity: i.quantity,
          unit: 'Nos',
          unitPrice: i.unitPrice,
          total: i.total,
        });
      }
    });

    // 4. Medicines / Prescriptions (Pharmacy request + real session + pharmacy store + bill items)
    const medicines: Array<{ id: string; drugName: string; genericName?: string; dosage: string; frequency: string; duration: string; totalQty: number | string; instructions: string; dispensed: boolean; price: number }> = [];
    const pushMedicine = (rx: any, idx: number, prefix: string, dispensedFlag: boolean) => {
      const medName = (rx.brandName || rx.drugName || rx.generic || '').trim();
      if (!medName || medicines.some(x => x.drugName.toLowerCase() === medName.toLowerCase())) return;
      const invMatch = (inventory || []).find(d => d.id === rx.drugId || d.name?.toLowerCase() === medName.toLowerCase() || d.brandName?.toLowerCase() === medName.toLowerCase());
      const parsedExplicit = Number(rx.unitPrice);
      const parsedLegacy = Number(rx.price);
      const rate =
        (Number.isFinite(parsedExplicit) && parsedExplicit > 0)
          ? parsedExplicit
          : Number(invMatch?.unitPrice || 0) || (Number.isFinite(parsedLegacy) && parsedLegacy > 0 ? parsedLegacy : 0);
      const qty = Math.max(1, Number(rx.quantity ?? rx.totalQty ?? rx.prescribedQty ?? 1));
      medicines.push({
        id: rx.id || `${prefix}-${idx}`,
        drugName: medName,
        genericName: rx.genericName || rx.generic,
        dosage: rx.dosage || rx.dose || '—',
        frequency: rx.frequency || rx.freq || '—',
        duration: rx.duration || (rx.durationDays ? `${rx.durationDays}d` : (rx.day || '—')),
        totalQty: qty,
        instructions: rx.instructions || rx.timing || rx.note || '—',
        dispensed: dispensedFlag,
        price: rate * qty,
      });
    };
    (matchedPharmReq?.medicines || []).forEach((rx: any, idx: number) => pushMedicine(rx, idx, 'preq-rx', pharmacyCompleted));
    (session?.prescriptions || []).forEach((rx: any, idx: number) => pushMedicine(rx, idx, 'rx', pharmacyCompleted || Boolean(rx.dispensed)));
    pharmacyPrescriptions
      .filter(prx => (bill.encounterId && prx.caseId === bill.encounterId) || (qEntry && prx.caseId === qEntry.caseNumber))
      .forEach(prx => {
        (prx.items || []).forEach((it, idx) => pushMedicine(it, idx, prx.id, prx.status === 'DISPENSED'));
      });
    bill.items.filter(i => i.sourceType === 'PHARMACY' || i.sourceType === 'TOPICAL').forEach(i => {
      if (!medicines.some(x => x.drugName.toLowerCase() === i.name.toLowerCase())) {
        medicines.push({
          id: i.id,
          drugName: i.name,
          dosage: '—',
          frequency: 'As directed',
          duration: '—',
          totalQty: i.quantity,
          instructions: '—',
          dispensed: true,
          price: i.total,
        });
      }
    });

    return {
      consultant: {
        name: bill.doctorName || doc?.name || '—',
        specialization: doc?.specialization || 'Outpatient Consultant',
        qualification: doc?.qualification || '',
        room: doc?.room || '',
        fee: doc?.consultationFee || 500,
      },
      caseNumber: bill.encounterId || qEntry?.caseNumber || '—',
      visitType: qEntry?.visitType || 'OPD Consultation',
      complaint: session?.complaints?.presentComplaint || qEntry?.complaints?.filter(Boolean).join(', ') || qEntry?.complaintNotes || '',
      vitals: session?.vitals?.bpSystolic
        ? {
            bp: `${session.vitals.bpSystolic}/${session.vitals.bpDiastolic || '80'} mmHg`,
            pulse: session.vitals.pulse ? `${session.vitals.pulse} bpm` : '—',
            temp: session.vitals.temperature ? `${session.vitals.temperature} °F` : '—',
            spo2: session.vitals.spo2 ? `${session.vitals.spo2}%` : '—',
            weight: session.vitals.weight ? `${session.vitals.weight} kg` : '—',
          }
        : qEntry?.vitals && (qEntry.vitals.bloodPressure || qEntry.vitals.pulse || qEntry.vitals.temperature || qEntry.vitals.spo2)
          ? {
              bp: qEntry.vitals.bloodPressure ? `${qEntry.vitals.bloodPressure} mmHg` : '—',
              pulse: qEntry.vitals.pulse ? `${qEntry.vitals.pulse} bpm` : '—',
              temp: qEntry.vitals.temperature ? `${qEntry.vitals.temperature} °F` : '—',
              spo2: qEntry.vitals.spo2 ? `${qEntry.vitals.spo2}%` : '—',
              weight: qEntry.vitals.weight ? `${qEntry.vitals.weight} kg` : '—',
            }
          : null,
      diagnosis: session?.diagnosis?.finalDiagnosis || session?.diagnosis?.provisional || '',
      icd10: session?.diagnosis?.icd10Code || '',
      advice: session?.diagnosis?.patientAdvice || session?.diagnosis?.diagnosisNote || '',
      followUpDate: session?.diagnosis?.followUpDate || '',
      labs,
      procedures,
      supplies,
      medicines,
      pharmacyCompleted,
    };
  }, [bill, sessions, activeSession, remoteSession, remoteProtocol, queue, doctors, labOrders, pharmacyPrescriptions, pharmacyRequests, inventory, procCatalog, adminProcedures]);

  const handleBackToRoster = () => {
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', '/reception/billing');
    }
    setSelectedBillId('');
  };

  // Open row details (auto-generating / syncing draft bill from live doctor consultation)
  const handleOpenRowDetails = (row: UnifiedListRow) => {
    setError('');
    setNotice('');
    if (row.bill) {
      let targetBill = row.bill;
      if (row.bill.lifecycle !== 'FINALIZED' && row.caseId && row.caseId !== '—') {
        try {
          targetBill = generateBill(row.caseId);
        } catch {}
      }
      setSelectedBillId(targetBill.id);
      setDetailsTab('ALL');
      setShowDiscountBox(false);
      request.current = generateClientId();
      setTenders([{ mode: 'CASH', amount: totals(targetBill).outstanding }]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    act(() => {
      const created = generateBill(row.caseId);
      if (created) {
        setSelectedBillId(created.id);
        setDetailsTab('ALL');
        setShowDiscountBox(false);
        request.current = generateClientId();
        setTenders([{ mode: 'CASH', amount: totals(created).outstanding }]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  };

  const handleSelectEncounterFromDropdown = (caseNumber: string) => {
    if (!caseNumber) return;
    act(() => {
      let b = bills.find(x => x.encounterId === caseNumber);
      if (!b) {
        b = generateBill(caseNumber);
      }
      if (b) {
        setSelectedBillId(b.id);
        setDetailsTab('ALL');
        setShowDiscountBox(false);
        request.current = generateClientId();
        setTenders([{ mode: 'CASH', amount: totals(b).outstanding }]);
      }
    });
  };

  const handleOpenSettleModal = (targetBill: BillRecord) => {
    const t = totals(targetBill);
    setSettleModalBill(targetBill);
    setSettleAmount(t.outstanding);
    setCashTendered(t.outstanding);
    setSettleMethod('UPI');
    setSettleRef('');
    setSettleProvider('');
    setSettleDone(false);
    setSettleResult(null);
    setShowLargeQR(false);
    setCopiedUPI(false);
    setError('');
    setNotice('');
  };

  const handleCopyUPI = () => {
    navigator.clipboard?.writeText?.(UPI_ID);
    setCopiedUPI(true);
    setTimeout(() => setCopiedUPI(false), 2000);
  };

  const handleCompleteSettlement = () => {
    if (!settleModalBill) return;
    const targetBill = settleModalBill;
    const payAmount = Number(settleAmount) || totals(targetBill).outstanding;
    const payMode = settleMethod;

    act(() => {
      const state = useBillingStore.getState();
      const currentBill = state.bills.find(b => b.id === targetBill.id) || targetBill;
      const currentTotals = totals(currentBill);

      const paymentId = generateClientId();
      const refNumber = settleRef.trim() || `${payMode}-${Date.now().toString().slice(-6)}`;
      const providerName =
        settleProvider.trim() ||
        (payMode === 'UPI' ? 'MedFlow UPI QR' : payMode === 'CARD' ? 'HDFC POS' : 'Reception Cashier');

      const newPayment = {
        id: paymentId,
        requestId: generateClientId(),
        billId: currentBill.id,
        encounterId: currentBill.encounterId || '',
        amount: payAmount,
        mode: payMode as PaymentMode,
        reference: refNumber,
        provider: providerName,
        date: new Date().toISOString().slice(0, 10),
        receivedBy: currentUser?.name || 'Reception Cashier',
      };

      const updatedPayments = [...(state.payments || []), newPayment];
      const newPaid = (currentTotals.paid || 0) + payAmount;
      const newBalance = Math.max(0, currentTotals.gross - currentTotals.discount - currentTotals.foc - newPaid);
      const isNowFinalized = newBalance === 0;

      const invoiceNum =
        currentBill.invoiceNumber ||
        `INV-${new Date().getFullYear()}-${generateClientId().slice(-8).toUpperCase()}`;
      const adminSettings = useAdminStore.getState().settings;
      const patientObj = usePatientStore.getState().getPatientById(currentBill.patientId);

      const updatedBill: BillRecord = {
        ...currentBill,
        collectedAmount: newPaid,
        balance: newBalance,
        status: isNowFinalized ? 'PAID' : 'PARTIAL',
        paymentMode: payMode as PaymentMode,
        lifecycle: isNowFinalized ? 'FINALIZED' : (currentBill.lifecycle || 'DRAFT'),
        finalizedAt: isNowFinalized ? (currentBill.finalizedAt || new Date().toISOString()) : currentBill.finalizedAt,
        dischargedAt: isNowFinalized ? (currentBill.dischargedAt || new Date().toISOString()) : currentBill.dischargedAt,
        invoiceNumber: invoiceNum,
        clinicSnapshot: isNowFinalized ? (currentBill.clinicSnapshot || { ...adminSettings }) : currentBill.clinicSnapshot,
        patientSnapshot: isNowFinalized
          ? (currentBill.patientSnapshot || (patientObj ? { ...patientObj } : undefined))
          : currentBill.patientSnapshot,
      };

      const updatedBills = state.bills.map(b => (b.id === targetBill.id ? updatedBill : b));
      if (!state.bills.some(b => b.id === targetBill.id)) {
        updatedBills.push(updatedBill);
      }

      useBillingStore.setState({
        bills: updatedBills,
        payments: updatedPayments,
        audit: [
          ...(state.audit || []),
          {
            id: generateClientId(),
            billId: currentBill.id,
            action: isNowFinalized ? `Payment Confirmed & Request Closed (${payMode})` : `Payment Collected (${payMode})`,
            reason: `Cashier settlement of ₹${payAmount.toFixed(2)}. Ref: ${refNumber}`,
            user: currentUser?.name || 'Reception Cashier',
            date: new Date().toISOString(),
          },
        ],
      });

      const queueState = useQueueStore.getState();
      const matchingQueue = queueState.queue.find(
        q =>
          (currentBill.encounterId && q.caseNumber === currentBill.encounterId) ||
          (currentBill.patientId && q.patientId === currentBill.patientId)
      );
      if (matchingQueue) {
        queueState.updateQueueEntry(matchingQueue.id, {
          billingStatus: isNowFinalized ? 'PAID' : 'PARTIAL',
          ...(isNowFinalized
            ? { status: 'COMPLETED', stage: 'COMPLETED', closedAt: new Date().toISOString() }
            : {}),
        });
        if (isNowFinalized) {
          queueApi.updateStatus(matchingQueue.id, 'COMPLETED').catch(() => {});
        }
      }

      if (isNowFinalized) {
        billingApi.create({
          id: updatedBill.id,
          invoice_number: invoiceNum,
          case_id: updatedBill.encounterId || '',
          patient_id: updatedBill.patientId,
          patient_name: updatedBill.patientName,
          doctor_name: updatedBill.doctorName,
          gross_amount: currentTotals.gross,
          discount_amount: currentTotals.discount,
          tax_amount: 0,
          net_amount: updatedBill.netAmount,
          paid_amount: newPaid,
          balance_amount: 0,
          payment_status: 'PAID',
          payment_mode: payMode,
          items: updatedBill.items || [],
        }).catch(() => {});
      }

      setSettleResult({ invoiceNum, amount: payAmount, mode: payMode });
      setSettleDone(true);
      setNotice(
        isNowFinalized
          ? `Payment confirmed (₹${payAmount.toFixed(2)} via ${payMode}). Invoice ${invoiceNum} finalized and patient request closed.`
          : `Partial payment of ₹${payAmount.toFixed(2)} collected via ${payMode}. Balance remaining: ₹${newBalance.toFixed(2)}.`
      );
    });
  };

  const settleMultiSplit = () => {
    if (lock.current || !bill) return;
    lock.current = true;
    setBusy(true);
    act(() => {
      const finalized = settleAndFinalize(bill.id, tenders.filter(t => t.amount !== 0), request.current);
      setNotice('Payment confirmed, invoice finalized, and patient request closed.');
      setTenders([{ mode: 'CASH', amount: 0 }]);
      setDischargeAlert({
        billId: finalized.id,
        patientName: finalized.patientName,
        caseId: finalized.encounterId || '—',
        invoiceNumber: finalized.invoiceNumber || finalized.encounterId || 'INV',
        paidAmount: finalized.collectedAmount || finalized.netAmount || 0,
      });
    });
    lock.current = false;
    setBusy(false);
  };

  // Summary counts
  const totalCollectedToday = useMemo(() => (payments || []).reduce((acc, p) => acc + (p.amount || 0), 0), [payments]);
  const totalOutstandingAll = useMemo(() => unifiedRows.reduce((acc, r) => acc + r.outstanding, 0), [unifiedRows]);
  const counts = {
    all: unifiedRows.length,
    pending: unifiedRows.filter(r => r.outstanding > 0 || r.isFromDoctorHandover).length,
    settled: unifiedRows.filter(r => r.outstanding === 0 && r.paid > 0).length,
    finalized: unifiedRows.filter(r => r.status === 'FINALIZED').length,
  };

  const SvgQRCode = () => (
    <div
      style={{
        width: showLargeQR ? 230 : 156,
        height: showLargeQR ? 230 : 156,
        background: '#FFFFFF',
        border: '5px solid #0F172A',
        borderRadius: 12,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', cursor: 'pointer', transition: 'all 0.2s ease',
        position: 'relative', boxShadow: '0 4px 16px rgba(0,0,0,0.1)', margin: '0 auto'
      }}
      onClick={() => setShowLargeQR(!showLargeQR)}
      title="Click to enlarge / shrink QR"
    >
      <svg width="80%" height="80%" viewBox="0 0 100 100">
        <rect x="5" y="5" width="28" height="28" fill="none" stroke="#0F172A" strokeWidth="4" />
        <rect x="10" y="10" width="18" height="18" fill="#0F172A" />
        <rect x="67" y="5" width="28" height="28" fill="none" stroke="#0F172A" strokeWidth="4" />
        <rect x="72" y="10" width="18" height="18" fill="#0F172A" />
        <rect x="5" y="67" width="28" height="28" fill="none" stroke="#0F172A" strokeWidth="4" />
        <rect x="10" y="72" width="18" height="18" fill="#0F172A" />
        {[
          [0,1,0,1,1,0], [1,0,1,0,0,1], [0,1,1,0,1,0],
          [1,0,0,1,1,1], [0,1,0,1,0,1], [1,1,0,0,1,0]
        ].flatMap((row, i) =>
          row.map((val, j) =>
            val === 1 ? <rect key={`d-${i}-${j}`} x={36 + i * 5} y={5 + j * 5} width="4" height="4" fill="#0F172A" /> : null
          )
        )}
        {[
          [1,0,1,1,0,1,0,1], [0,1,0,0,1,1,1,0], [1,1,0,1,0,0,1,1],
          [0,1,1,0,1,0,0,1], [1,0,0,1,1,1,0,0], [0,1,0,1,0,1,1,0],
          [1,1,1,0,0,1,0,1], [0,0,1,1,0,0,1,1]
        ].flatMap((row, i) =>
          row.map((val, j) =>
            val === 1 ? <rect key={`b-${i}-${j}`} x={5 + i * 5} y={36 + j * 5} width="4" height="4" fill="#0F172A" /> : null
          )
        )}
      </svg>
      <div style={{ fontSize: 9, fontWeight: 800, color: '#0F172A', position: 'absolute', bottom: 4 }}>MEDFLOW UPI</div>
      <Maximize2 size={12} color="#64748B" style={{ position: 'absolute', top: 6, right: 6 }} />
    </div>
  );

  const formatNiceDate = (raw?: string) => {
    if (!raw) return '—';
    const trimmed = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      }
    }
    return trimmed;
  };

  const formatSourceLabel = (src?: string) => {
    switch (src) {
      case 'CONSULTATION': return { text: 'Consultation', bg: '#EFF6FF', color: '#1D4ED8' };
      case 'INVESTIGATION': return { text: 'Lab Test', bg: '#F0F9FF', color: '#0369A1' };
      case 'PROCEDURE': return { text: 'Procedure', bg: '#FAF5FF', color: '#6D28D9' };
      case 'PHARMACY': return { text: 'Medicine', bg: '#FFF7ED', color: '#C2410C' };
      case 'SUPPLY':
      case 'PROCEDURE_SUPPLY': return { text: 'Supply', bg: '#FEFCE8', color: '#A16207' };
      default: return { text: src || 'Service', bg: '#F1F5F9', color: '#475569' };
    }
  };

  return (
    <main className="page-container" style={{ maxWidth: 1320, margin: '0 auto', paddingBottom: 48 }}>
      {/* Flash Feedback */}
      {error && (
        <div role="alert" style={{
          background: '#FEF2F2', border: '1px solid #FECACA', borderLeft: '4px solid #DC2626', color: '#991B1B',
          padding: '10px 14px', borderRadius: 10, marginBottom: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13, fontWeight: 600
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} /> <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991B1B', display: 'flex' }}><X size={15} /></button>
        </div>
      )}
      {notice && (
        <div role="status" style={{
          background: '#ECFDF5', border: '1px solid #A7F3D0', borderLeft: '4px solid #059669', color: '#065F46',
          padding: '10px 14px', borderRadius: 10, marginBottom: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13, fontWeight: 600
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} /> <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065F46', display: 'flex' }}><X size={15} /></button>
        </div>
      )}

      {/* ====================================================================
          VIEW 2: EXECUTIVE CHECKOUT & INVOICE WORKSPACE
         ==================================================================== */}
      {bill && total ? (() => {
        const matchedQ = queue.find(
          q =>
            (bill.encounterId && (q.caseNumber === bill.encounterId || q.id === bill.encounterId)) ||
            (bill.patientId && q.patientId === bill.patientId)
        );
        const isClosed = Boolean(
          bill.lifecycle === 'FINALIZED' ||
          (total.outstanding === 0 && (bill.dischargedAt || matchedQ?.status === 'COMPLETED'))
        );
        const patientFocActive = isPatientFoc(bill.patientId, bill.encounterId);
        const waivedConsultFee = Number(encounterDetails?.consultant?.fee || 500);
        const primaryTender = tenders[0] || { mode: 'CASH' as PaymentMode, amount: total.outstanding };
        const tenderTotal = tenders.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
        const billPayments = payments.filter(p => p.billId === bill.id);
        const billAudits = audit.filter(a => a.billId === bill.id);
        const labsCount = encounterDetails?.labs.length || 0;
        const procsCount = encounterDetails?.procedures.length || 0;
        const suppliesCount = encounterDetails?.supplies.length || 0;
        const medsCount = encounterDetails?.medicines.length || 0;

        return (
          <div data-testid="billing-checkout-workspace">
            {/* Clean Breadcrumb & Utility Bar */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 16
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleBackToRoster}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid #E2E8F0',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)'
                  }}
                >
                  <ArrowLeft size={14} /> Billing Desk
                </button>
                <ChevronRight size={14} color="#94A3B8" />
                <span style={{ fontFamily: 'monospace', fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                  {bill.invoiceNumber || 'Draft Invoice'}
                </span>
                <span style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: isClosed ? '#ECFDF5' : total.outstanding > 0 ? '#FFFBEB' : '#F1F5F9',
                  color: isClosed ? '#047857' : total.outstanding > 0 ? '#B45309' : '#475569',
                  border: `1px solid ${isClosed ? '#A7F3D0' : total.outstanding > 0 ? '#FDE68A' : '#E2E8F0'}`
                }}>
                  {isClosed ? 'Paid & Closed ✓' : total.outstanding > 0 ? 'Pending Payment' : 'Draft'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {bill.lifecycle !== 'FINALIZED' && bill.encounterId && (
                  <button
                    type="button"
                    onClick={() =>
                      act(() => {
                        const refreshed = generateBill(bill.encounterId!);
                        setSelectedBillId(refreshed.id);
                        setTenders([{ mode: primaryTender.mode || 'CASH', amount: totals(refreshed).outstanding }]);
                        setNotice('Synced latest labs, procedures, supplies, and medicines from doctor consultation.');
                      })
                    }
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '7px 12px',
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      background: '#FFFFFF',
                      color: '#475569',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <RefreshCw size={13} /> Sync Consultation
                  </button>
                )}

                <Link
                  href={`/reception/billing/invoice/${bill.id}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '7px 13px',
                    borderRadius: 8,
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    fontSize: 12.5,
                    fontWeight: 700,
                    textDecoration: 'none'
                  }}
                >
                  <Printer size={14} /> Print Invoice
                </Link>
              </div>
            </div>

            {/* 2-Column Balanced POS Workspace */}
            <div
              className="grid-two-column"
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1.55fr) minmax(350px, 1fr)',
                gap: 20,
                alignItems: 'start'
              }}
            >
              {/* ============================================================
                  LEFT COLUMN — UNIFIED DIGITAL INVOICE SHEET
                 ============================================================ */}
              <section
                data-testid="billing-invoice-sheet"
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 14,
                  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
                  overflow: 'hidden'
                }}
              >
                {/* Patient & Visit Header Strip */}
                <div style={{
                  padding: '18px 22px',
                  borderBottom: '1px solid #F1F5F9',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 14
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                    <div style={{
                      width: 46,
                      height: 46,
                      borderRadius: 12,
                      background: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%)',
                      border: '1px solid #FED7AA',
                      color: '#C2410C',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 900,
                      fontSize: 18,
                      flexShrink: 0
                    }}>
                      {bill.patientName.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h1 style={{ margin: 0, fontSize: 19, fontWeight: 900, color: '#0F172A', letterSpacing: '-0.01em' }}>
                          {bill.patientName}
                        </h1>
                        <span style={{
                          fontSize: 11.5,
                          fontFamily: 'monospace',
                          fontWeight: 700,
                          color: '#334155',
                          background: '#F1F5F9',
                          padding: '2px 8px',
                          borderRadius: 6
                        }}>
                          {bill.mrdNumber || 'MRD'}
                        </span>
                        {matchedQ?.tokenDisplay && (
                          <span style={{
                            fontSize: 11,
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            color: '#C2410C',
                            background: '#FFF7ED',
                            border: '1px solid #FED7AA',
                            padding: '2px 7px',
                            borderRadius: 6
                          }}>
                            {matchedQ.tokenDisplay}
                          </span>
                        )}
                        {isPatientFoc(bill.patientId, bill.encounterId) && (
                          <span
                            data-testid="billing-patient-foc-badge"
                            style={{
                              fontSize: 11,
                              fontWeight: 900,
                              letterSpacing: '0.04em',
                              color: '#B45309',
                              background: '#FEF3C7',
                              border: '1px solid #F59E0B',
                              padding: '2px 8px',
                              borderRadius: 999
                            }}
                          >
                            FOC
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                        <span>Case <strong style={{ fontFamily: 'monospace', color: '#334155' }}>{bill.encounterId || '—'}</strong></span>
                        <span style={{ color: '#CBD5E1' }}>•</span>
                        <span>{formatNiceDate(bill.date)}</span>
                        <span style={{ color: '#CBD5E1' }}>•</span>
                        <span style={{ color: '#334155', fontWeight: 600 }}>{bill.doctorName || '—'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Clean Single-Row Underline Navigation Tabs */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  padding: '0 18px',
                  borderBottom: '1px solid #E2E8F0',
                  background: '#FAFBFC',
                  overflowX: 'auto'
                }}>
                  {[
                    { key: 'ALL', label: 'Invoice', count: bill.items.length },
                    { key: 'LABS', label: 'Lab Tests', count: labsCount },
                    { key: 'PROCEDURES', label: 'Procedures', count: procsCount },
                    { key: 'SUPPLIES', label: 'Supplies', count: suppliesCount },
                    { key: 'MEDICINES', label: 'Medicines', count: medsCount },
                    { key: 'CLINICAL', label: 'Clinical', count: null },
                  ].map(tab => {
                    const active = detailsTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setDetailsTab(tab.key as any)}
                        style={{
                          padding: '11px 12px',
                          background: 'transparent',
                          border: 'none',
                          borderBottom: active ? '2px solid #0F172A' : '2px solid transparent',
                          color: active ? '#0F172A' : '#64748B',
                          fontSize: 12.5,
                          fontWeight: active ? 800 : 600,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          marginBottom: -1,
                          transition: 'color 0.15s ease'
                        }}
                      >
                        <span>{tab.label}</span>
                        {tab.count !== null && tab.count > 0 && (
                          <span style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: active ? '#0F172A' : '#E2E8F0',
                            color: active ? '#FFFFFF' : '#475569'
                          }}>
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Invoice Content Body */}
                <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* 1. Itemized Service Charges + Clean Accounting Summary */}
                  {(detailsTab === 'ALL' || detailsTab === 'CHARGES') && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <h2 style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Itemized Charges
                        </h2>
                        <span style={{ fontSize: 12, color: '#64748B', fontWeight: 600 }}>
                          {bill.items.length} {bill.items.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>

                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              <th style={{ padding: '10px 14px', fontWeight: 700 }}>Description</th>
                              <th style={{ padding: '10px 12px', textAlign: 'center', width: 64, fontWeight: 700 }}>Qty</th>
                              <th style={{ padding: '10px 12px', textAlign: 'right', width: 105, fontWeight: 700 }}>Rate</th>
                              <th style={{ padding: '10px 14px', textAlign: 'right', width: 115, fontWeight: 700 }}>Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bill.items.length === 0 ? (
                              <tr>
                                <td colSpan={4} style={{ padding: 24, textAlign: 'center', color: '#64748B', fontSize: 13 }}>
                                  No charges added yet.
                                </td>
                              </tr>
                            ) : (
                              bill.items.map(i => {
                                const badge = formatSourceLabel(i.sourceType);
                                return (
                                  <tr key={i.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                    <td style={{ padding: '12px 14px' }}>
                                      <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 13.5 }}>{i.name}</div>
                                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                                        <span style={{
                                          display: 'inline-block',
                                          fontSize: 10.5,
                                          fontWeight: 700,
                                          color: badge.color,
                                          background: badge.bg,
                                          padding: '1px 7px',
                                          borderRadius: 5
                                        }}>
                                          {badge.text}
                                        </span>
                                        {i.sourceType === 'CONSULTATION' && i.total === 0 && (isPatientFoc(bill.patientId, bill.encounterId) || /FOC/i.test(i.name)) && (
                                          <span style={{
                                            display: 'inline-block',
                                            fontSize: 10,
                                            fontWeight: 800,
                                            color: '#B45309',
                                            background: '#FEF3C7',
                                            border: '1px solid #FDE68A',
                                            padding: '1px 7px',
                                            borderRadius: 5
                                          }}>
                                            FOC · Consultation Deducted
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td style={{ padding: '12px 12px', textAlign: 'center', fontWeight: 600, color: '#334155' }}>
                                      {i.quantity}
                                    </td>
                                    <td style={{ padding: '12px 12px', textAlign: 'right', color: '#64748B' }}>
                                      {i.sourceType === 'CONSULTATION' && i.total === 0 && (patientFocActive || /FOC/i.test(i.name)) ? (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                          <span style={{ textDecoration: 'line-through', color: '#94A3B8', fontSize: 11.5 }}>
                                            ₹{waivedConsultFee.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                          </span>
                                          <span style={{ color: '#059669', fontWeight: 700 }}>₹0.00</span>
                                        </span>
                                      ) : (
                                        <>₹{i.unitPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</>
                                      )}
                                    </td>
                                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: (i.sourceType === 'CONSULTATION' && i.total === 0 && (patientFocActive || /FOC/i.test(i.name))) ? '#059669' : '#0F172A' }}>
                                      ₹{i.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>

                        {/* Clean Right-Aligned Accounting Totals inside the Invoice */}
                        <div style={{
                          background: '#FAFBFC',
                          borderTop: '1px solid #E2E8F0',
                          padding: '14px 16px',
                          display: 'flex',
                          justifyContent: 'flex-end'
                        }}>
                          <div style={{ width: '100%', maxWidth: 290, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                              <span>Subtotal</span>
                              <span style={{ fontWeight: 700, color: '#0F172A' }}>₹{total.gross.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                            </div>
                            {patientFocActive && (
                              <div
                                data-testid="billing-foc-waiver-summary"
                                style={{ display: 'flex', justifyContent: 'space-between', color: '#B45309' }}
                              >
                                <span>Consultation Fee (FOC)</span>
                                <span style={{ fontWeight: 800 }}>Waived (-₹{waivedConsultFee.toLocaleString('en-IN', { minimumFractionDigits: 2 })})</span>
                              </div>
                            )}
                            {(total.discount + total.foc) > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#B45309' }}>
                                <span>Discount / FOC</span>
                                <span style={{ fontWeight: 700 }}>-₹{(total.discount + total.foc).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                              </div>
                            )}
                            {total.paid > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669' }}>
                                <span>Paid</span>
                                <span style={{ fontWeight: 700 }}>-₹{total.paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                              </div>
                            )}
                            <div style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              paddingTop: 8,
                              marginTop: 4,
                              borderTop: '1px solid #E2E8F0',
                              fontSize: 15,
                              fontWeight: 900,
                              color: total.outstanding > 0 ? '#0F172A' : '#059669'
                            }}>
                              <span>{total.outstanding > 0 ? 'Balance Due' : 'Total Settled'}</span>
                              <span>₹{(total.outstanding > 0 ? total.outstanding : total.net).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                            </div>
                          </div>
                        </div>
                        {/* Subtle Notice when Pharmacy Items Exist but Are Not Yet Marked Completed */}
                        {encounterDetails && !encounterDetails.pharmacyCompleted && (suppliesCount > 0 || medsCount > 0) && (
                          <div style={{
                            padding: '10px 14px',
                            background: '#FFFBEB',
                            borderTop: '1px solid #FDE68A',
                            color: '#92400E',
                            fontSize: 12,
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8
                          }}>
                            <AlertCircle size={14} color="#D97706" style={{ flexShrink: 0 }} />
                            <span>
                              {[
                                medsCount > 0 ? `${medsCount} Medicine${medsCount === 1 ? '' : 's'}` : '',
                                suppliesCount > 0 ? `${suppliesCount} Procedure Suppl${suppliesCount === 1 ? 'y' : 'ies'}` : '',
                              ].filter(Boolean).join(' & ')}{' '}
                              pending at Pharmacy — excluded from bill total until marked Completed.
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 2. Lab Diagnostics (Hidden on Invoice tab when 0 items — zero empty box clutter!) */}
                  {encounterDetails && ((detailsTab === 'ALL' && labsCount > 0) || detailsTab === 'LABS') && (
                    <div>
                      <h3 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 7 }}>
                        <TestTube2 size={15} color="#0369A1" /> Lab Diagnostics ({labsCount})
                      </h3>
                      {labsCount === 0 ? (
                        <div style={{ padding: '16px', background: '#F8FAFC', borderRadius: 10, color: '#64748B', fontSize: 13, textAlign: 'center' }}>
                          No laboratory tests ordered for this visit.
                        </div>
                      ) : (
                        <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                            <thead>
                              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11, textTransform: 'uppercase' }}>
                                <th style={{ padding: '8px 12px' }}>Test</th>
                                <th style={{ padding: '8px 12px' }}>Category</th>
                                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Status</th>
                                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Rate</th>
                              </tr>
                            </thead>
                            <tbody>
                              {encounterDetails.labs.map(lab => (
                                <tr key={lab.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>{lab.name}</td>
                                  <td style={{ padding: '10px 12px', color: '#64748B' }}>{lab.category}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                    <span className={`badge ${lab.status === 'COMPLETED' ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: 10.5 }}>
                                      {lab.status}
                                    </span>
                                  </td>
                                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>₹{lab.price.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. Procedures (Hidden on Invoice tab when 0 items) */}
                  {encounterDetails && ((detailsTab === 'ALL' && procsCount > 0) || detailsTab === 'PROCEDURES') && (
                    <div>
                      <h3 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Syringe size={15} color="#6D28D9" /> Clinical Procedures ({procsCount})
                      </h3>
                      {procsCount === 0 ? (
                        <div style={{ padding: '16px', background: '#F8FAFC', borderRadius: 10, color: '#64748B', fontSize: 13, textAlign: 'center' }}>
                          No clinical procedures recorded for this visit.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {encounterDetails.procedures.map(p => (
                            <div key={p.id} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                              <div>
                                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0F172A' }}>{p.name}</div>
                                <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                                  {[p.sessions, p.status, p.notes].filter(Boolean).join(' • ')}
                                </div>
                              </div>
                              <div style={{ fontWeight: 800, fontSize: 14, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>₹{p.price.toFixed(2)}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4. Procedure Supplies (Hidden on Invoice tab until Pharmacy completes) */}
                  {encounterDetails && ((detailsTab === 'ALL' && suppliesCount > 0 && encounterDetails.pharmacyCompleted) || detailsTab === 'SUPPLIES') && (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 7 }}>
                          <Scissors size={15} color="#B45309" /> Procedure Supplies ({suppliesCount})
                        </h3>
                        {suppliesCount > 0 && (
                          <span style={{
                            fontSize: 11, fontWeight: 800, padding: '2px 9px', borderRadius: 999,
                            background: encounterDetails.pharmacyCompleted ? '#ECFDF5' : '#FFFBEB',
                            color: encounterDetails.pharmacyCompleted ? '#047857' : '#B45309',
                            border: `1px solid ${encounterDetails.pharmacyCompleted ? '#A7F3D0' : '#FDE68A'}`
                          }}>
                            {encounterDetails.pharmacyCompleted ? 'Billed · Pharmacy Completed' : 'Not Billed · Pending Pharmacy'}
                          </span>
                        )}
                      </div>
                      {suppliesCount === 0 ? (
                        <div style={{ padding: '16px', background: '#F8FAFC', borderRadius: 10, color: '#64748B', fontSize: 13, textAlign: 'center' }}>
                          No procedure supplies requested for this visit.
                        </div>
                      ) : (
                        <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                            <thead>
                              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11, textTransform: 'uppercase' }}>
                                <th style={{ padding: '8px 12px' }}>Supply Item</th>
                                <th style={{ padding: '8px 12px' }}>Code / Category</th>
                                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Qty</th>
                                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {encounterDetails.supplies.map(sup => (
                                <tr key={sup.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>{sup.name}</td>
                                  <td style={{ padding: '10px 12px', color: '#64748B' }}>{[sup.code, sup.category].filter(Boolean).join(' • ') || '—'}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 600 }}>{sup.quantity} {sup.unit}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>₹{sup.total.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5. Prescribed Medicines (Hidden on Invoice tab until Pharmacy completes) */}
                  {encounterDetails && ((detailsTab === 'ALL' && medsCount > 0 && encounterDetails.pharmacyCompleted) || detailsTab === 'MEDICINES') && (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 7 }}>
                          <Pill size={15} color="#C2410C" /> Prescribed Medicines ({medsCount})
                        </h3>
                        {medsCount > 0 && (
                          <span style={{
                            fontSize: 11, fontWeight: 800, padding: '2px 9px', borderRadius: 999,
                            background: encounterDetails.pharmacyCompleted ? '#ECFDF5' : '#FFFBEB',
                            color: encounterDetails.pharmacyCompleted ? '#047857' : '#B45309',
                            border: `1px solid ${encounterDetails.pharmacyCompleted ? '#A7F3D0' : '#FDE68A'}`
                          }}>
                            {encounterDetails.pharmacyCompleted ? 'Billed · Pharmacy Completed' : 'Not Billed · Pending Pharmacy'}
                          </span>
                        )}
                      </div>
                      {medsCount === 0 ? (
                        <div style={{ padding: '16px', background: '#F8FAFC', borderRadius: 10, color: '#64748B', fontSize: 13, textAlign: 'center' }}>
                          No medicines prescribed for this visit.
                        </div>
                      ) : (
                        <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                            <thead>
                              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11, textTransform: 'uppercase' }}>
                                <th style={{ padding: '8px 12px' }}>Medicine</th>
                                <th style={{ padding: '8px 12px' }}>Dosage / Freq</th>
                                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Qty</th>
                                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {encounterDetails.medicines.map(rx => (
                                <tr key={rx.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>{rx.drugName}</td>
                                  <td style={{ padding: '10px 12px', color: '#64748B' }}>{rx.dosage} • {rx.frequency}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 600 }}>{rx.totalQty}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>₹{rx.price.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 6. Sleek Attending Doctor & Clinical Context Footer */}
                  {(detailsTab === 'ALL' || detailsTab === 'CLINICAL') && encounterDetails && (
                    <div style={{
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: 10,
                      padding: '14px 16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 32, height: 32, borderRadius: 8, background: '#FFFFFF', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0F172A' }}>
                            <Stethoscope size={15} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0F172A' }}>{encounterDetails.consultant.name}</div>
                            <div style={{ fontSize: 11.5, color: '#64748B' }}>
                              {[encounterDetails.consultant.specialization, encounterDetails.consultant.qualification, encounterDetails.consultant.room].filter(Boolean).join(' • ')}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '3px 10px', borderRadius: 999 }}>
                          {encounterDetails.visitType}
                        </span>
                      </div>

                      {encounterDetails.complaint && (
                        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '8px 12px', fontSize: 12.5, color: '#334155' }}>
                          <strong style={{ color: '#0F172A' }}>Chief Complaint:</strong> {encounterDetails.complaint}
                        </div>
                      )}

                      {encounterDetails.vitals && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {[
                            { k: 'BP', v: encounterDetails.vitals.bp },
                            { k: 'Pulse', v: encounterDetails.vitals.pulse },
                            { k: 'Temp', v: encounterDetails.vitals.temp },
                            { k: 'SpO2', v: encounterDetails.vitals.spo2 },
                            { k: 'Weight', v: encounterDetails.vitals.weight },
                          ].map(vt => (
                            <div key={vt.k} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 6, padding: '4px 10px', fontSize: 11.5 }}>
                              <span style={{ color: '#64748B', fontWeight: 600 }}>{vt.k}: </span>
                              <strong style={{ color: '#0F172A' }}>{vt.v}</strong>
                            </div>
                          ))}
                        </div>
                      )}

                      {encounterDetails.diagnosis && (
                        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '9px 12px', fontSize: 12.5, color: '#334155' }}>
                          <strong style={{ color: '#0F172A' }}>Diagnosis:</strong> {encounterDetails.diagnosis}
                          {encounterDetails.icd10 && (
                            <span style={{ marginLeft: 8, fontSize: 11, fontFamily: 'monospace', color: '#475569', background: '#F1F5F9', padding: '1px 6px', borderRadius: 4, fontWeight: 700 }}>
                              {encounterDetails.icd10}
                            </span>
                          )}
                          {encounterDetails.advice && (
                            <div style={{ color: '#475569', marginTop: 4 }}><strong style={{ color: '#0F172A' }}>Advice:</strong> {encounterDetails.advice}</div>
                          )}
                          {encounterDetails.followUpDate && (
                            <div style={{ color: '#0369A1', fontWeight: 700, marginTop: 5, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                              <Calendar size={12} /> Follow-Up: {encounterDetails.followUpDate}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* ============================================================
                  RIGHT COLUMN — STICKY PAYMENT TERMINAL & LEDGER
                 ============================================================ */}
              <aside style={{ display: 'flex', flexDirection: 'column', gap: 16, position: 'sticky', top: 76 }}>
                <div
                  data-testid="billing-payment-terminal"
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: 14,
                    boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
                    overflow: 'hidden'
                  }}
                >
                  {/* Hero Balance Summary Strip */}
                  <div style={{
                    padding: '18px 20px',
                    background: isClosed ? '#ECFDF5' : '#0F172A',
                    color: isClosed ? '#065F46' : '#FFFFFF'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.07em',
                        color: isClosed ? '#047857' : '#94A3B8'
                      }}>
                        {isClosed ? 'Payment Settled' : 'Amount To Collect'}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {patientFocActive && (
                          <span style={{
                            fontSize: 10.5,
                            fontWeight: 900,
                            letterSpacing: '0.04em',
                            background: isClosed ? '#FEF3C7' : 'rgba(245,158,11,0.22)',
                            color: isClosed ? '#B45309' : '#FDE68A',
                            border: isClosed ? '1px solid #F59E0B' : '1px solid rgba(251,191,36,0.45)',
                            padding: '2px 8px',
                            borderRadius: 999
                          }}>
                            FOC PATIENT
                          </span>
                        )}
                        {!isClosed && (total.discount + total.foc) > 0 && (
                          <span style={{ fontSize: 11, fontWeight: 700, background: 'rgba(245,158,11,0.2)', color: '#FDE68A', padding: '2px 8px', borderRadius: 999 }}>
                            Disc -₹{(total.discount + total.foc).toFixed(0)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{
                      fontSize: 32,
                      fontWeight: 900,
                      letterSpacing: '-0.02em',
                      marginTop: 4,
                      lineHeight: 1.1,
                      fontVariantNumeric: 'tabular-nums'
                    }}>
                      ₹{(isClosed ? total.paid : total.outstanding).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                    <div style={{
                      display: 'flex',
                      gap: 14,
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: isClosed ? '1px solid #A7F3D0' : '1px solid rgba(255,255,255,0.12)',
                      fontSize: 12,
                      color: isClosed ? '#047857' : '#CBD5E1',
                      fontVariantNumeric: 'tabular-nums'
                    }}>
                      <span>Gross: <strong style={{ color: isClosed ? '#065F46' : '#FFFFFF' }}>₹{total.gross.toFixed(0)}</strong></span>
                      <span>Paid: <strong style={{ color: isClosed ? '#065F46' : '#34D399' }}>₹{total.paid.toFixed(0)}</strong></span>
                      {!isClosed && (
                        <span>Due: <strong style={{ color: '#FBBF24' }}>₹{total.outstanding.toFixed(0)}</strong></span>
                      )}
                    </div>
                  </div>

                  {/* Interactive Payment Body */}
                  {bill.lifecycle !== 'FINALIZED' ? (
                    <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {/* One-Tap Payment Mode Tiles (for single tender) */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Payment Method
                          </span>
                          <button
                            type="button"
                            onClick={() => setTenders([...tenders, { mode: 'UPI', amount: 0 }])}
                            style={{ background: 'none', border: 'none', color: '#475569', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0 }}
                          >
                            <Plus size={12} /> Split Payment
                          </button>
                        </div>

                        <div style={{ display: 'flex', gap: 8 }}>
                          {([
                            { key: 'CASH', label: 'Cash', Icon: Banknote },
                            { key: 'UPI', label: 'UPI', Icon: QrCode },
                          ] as const).map(({ key, label, Icon }) => {
                            const active = primaryTender.mode === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  setTenders(prev =>
                                    prev.length === 0
                                      ? [{ mode: key, amount: total.outstanding }]
                                      : prev.map((v, i) => (i === 0 ? { ...v, mode: key } : v))
                                  )
                                }
                                style={{
                                  flex: '1 1 0',
                                  minWidth: 0,
                                  padding: '10px 12px',
                                  borderRadius: 9,
                                  border: active ? '1.5px solid #0F172A' : '1px solid #E2E8F0',
                                  background: active ? '#0F172A' : '#FFFFFF',
                                  color: active ? '#FFFFFF' : '#334155',
                                  fontWeight: 700,
                                  fontSize: 13,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 7,
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <Icon size={16} />
                                <span>{label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Inline Quick UPI QR Strip when UPI is selected */}
                      {primaryTender.mode === 'UPI' && (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '10px 12px',
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          borderRadius: 9
                        }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B' }}>CLINIC UPI ID</div>
                            <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 13, color: '#0F172A' }}>{UPI_ID}</div>
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={handleCopyUPI}
                              style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#334155', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              {copiedUPI ? <CheckCheck size={12} color="#059669" /> : <Copy size={12} />}
                              {copiedUPI ? 'Copied' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSettleModal(bill)}
                              style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #0F172A', background: '#0F172A', color: '#FFFFFF', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <QrCode size={12} /> Show QR
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Tender Amount Rows */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {tenders.map((t, index) => (
                          <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: tenders.length > 1 ? '10px' : 0, background: tenders.length > 1 ? '#F8FAFC' : 'transparent', borderRadius: 9, border: tenders.length > 1 ? '1px solid #E2E8F0' : 'none' }}>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              {tenders.length > 1 && (
                                <select
                                  aria-label={`Payment mode ${index + 1}`}
                                  value={t.mode}
                                  onChange={e => setTenders(tenders.map((v, i) => (i === index ? { ...v, mode: e.target.value as PaymentMode } : v)))}
                                  className="form-select"
                                  style={{ flex: 1, height: 38, fontSize: 12.5, fontWeight: 700 }}
                                >
                                  {(['CASH', 'UPI'] as PaymentMode[]).map(m => (
                                    <option key={m} value={m}>{m}</option>
                                  ))}
                                </select>
                              )}
                              <div style={{ position: 'relative', flex: 1 }}>
                                <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', fontSize: 14, fontWeight: 800, color: '#64748B' }}>₹</span>
                                <input
                                  aria-label={`Payment amount ${index + 1}`}
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={t.amount}
                                  onChange={e => setTenders(tenders.map((v, i) => (i === index ? { ...v, amount: Number(e.target.value) } : v)))}
                                  className="form-input"
                                  style={{ width: '100%', paddingLeft: 26, height: 38, fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
                                  placeholder="0.00"
                                />
                              </div>
                              {index === 0 && total.outstanding > 0 && Number(t.amount) !== total.outstanding && (
                                <button
                                  type="button"
                                  onClick={() => setTenders([{ ...t, amount: total.outstanding }])}
                                  style={{ padding: '0 10px', height: 38, borderRadius: 8, border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#0F172A', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                                >
                                  Full ₹{total.outstanding.toFixed(0)}
                                </button>
                              )}
                              {tenders.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setTenders(tenders.filter((_, i) => i !== index))}
                                  style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', padding: 4 }}
                                  title="Remove split"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>

                            {t.mode !== 'CASH' && (
                              <input
                                aria-label={`Reference ${index + 1}`}
                                placeholder={`${t.mode} Reference / UTR / Auth Code (optional)`}
                                value={t.reference || ''}
                                onChange={e => setTenders(tenders.map((v, i) => (i === index ? { ...v, reference: e.target.value } : v)))}
                                className="form-input"
                                style={{ height: 34, fontSize: 12 }}
                              />
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Single Unmistakable Primary Action Button */}
                      <button
                        type="button"
                        data-testid="confirm-payment-close-btn"
                        disabled={busy}
                        onClick={settleMultiSplit}
                        style={{
                          width: '100%',
                          padding: '12px 16px',
                          borderRadius: 10,
                          border: 'none',
                          background: '#059669',
                          color: '#FFFFFF',
                          fontSize: 14,
                          fontWeight: 800,
                          cursor: busy ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)',
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                        {busy
                          ? 'Processing...'
                          : tenderTotal > 0
                            ? `Confirm Payment (₹${tenderTotal.toLocaleString('en-IN')}) & Close Request`
                            : patientFocActive && total.outstanding === 0
                              ? 'Confirm FOC (₹0) & Close Request'
                              : 'Confirm Payment & Close Request'}
                      </button>

                      {/* Collapsible Discount (FOC can only be selected in Doctor panel) */}
                      {bill.encounterId && (
                        <div style={{ paddingTop: 10, borderTop: '1px solid #F1F5F9' }}>
                          <button
                            type="button"
                            onClick={() => setShowDiscountBox(v => !v)}
                            style={{ background: 'none', border: 'none', color: '#64748B', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, padding: 0 }}
                          >
                            <ShieldCheck size={14} color="#475569" />
                            {showDiscountBox ? 'Hide Discount' : 'Apply Discount'}
                          </button>

                          {showDiscountBox && (
                            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8, background: '#F8FAFC', padding: 12, borderRadius: 9, border: '1px solid #E2E8F0' }}>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                <select
                                  aria-label="Adjustment type"
                                  value={kind}
                                  onChange={e => setKind(e.target.value as typeof kind)}
                                  className="form-select"
                                  style={{ height: 34, fontSize: 12 }}
                                >
                                  <option value="AMOUNT">Amount (₹)</option>
                                  <option value="PERCENT">Percent (%)</option>
                                </select>
                                <input
                                  aria-label="Adjustment amount"
                                  type="number"
                                  min="0"
                                  value={amount}
                                  onChange={e => setAmount(Number(e.target.value))}
                                  className="form-input"
                                  style={{ height: 34, fontSize: 12 }}
                                  placeholder="Value"
                                />
                              </div>
                              <input
                                aria-label="Adjustment reason"
                                placeholder="Reason (e.g. Staff discount, Doctor courtesy)"
                                value={reason}
                                onChange={e => setReason(e.target.value)}
                                className="form-input"
                                style={{ height: 34, fontSize: 12 }}
                              />
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => act(() => adjustBill(bill.id, kind, amount, reason))}
                                style={{ fontWeight: 700 }}
                              >
                                Apply Discount
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>
                        Invoice <strong style={{ fontFamily: 'monospace', color: '#0F172A' }}>{bill.invoiceNumber}</strong> is finalized and this patient&apos;s request is closed.
                      </div>
                      <Link
                        href={`/reception/billing/invoice/${bill.id}`}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: 9,
                          background: '#0F172A',
                          color: '#FFFFFF',
                          fontSize: 13,
                          fontWeight: 700,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 7
                        }}
                      >
                        <Printer size={15} /> Print Official Invoice (A4)
                      </Link>
                    </div>
                  )}
                </div>

                {/* Compact Payment Ledger Card */}
                <div style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 14,
                  padding: '16px 18px',
                  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 13, fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Receipt size={14} color="#64748B" /> Payment History
                    </h3>
                    <span style={{ fontSize: 11.5, color: '#64748B', fontWeight: 600 }}>
                      {billPayments.length} {billPayments.length === 1 ? 'txn' : 'txns'}
                    </span>
                  </div>

                  {billPayments.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: '#94A3B8', padding: '6px 0' }}>
                      No payments recorded yet.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {billPayments.map(p => (
                        <div key={p.id} style={{ padding: '10px 12px', background: '#F8FAFC', borderRadius: 9, border: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 13.5, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
                              ₹{p.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · <span style={{ color: '#0F172A', fontSize: 12 }}>{p.mode}</span>
                            </div>
                            <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                              {formatNiceDate(p.date)} · {p.reference || 'Counter'} · {p.receivedBy}
                            </div>
                          </div>
                          <span style={{ fontSize: 10, fontWeight: 800, color: '#047857', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '2px 7px', borderRadius: 999 }}>
                            PAID
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {billAudits.length > 0 && (
                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #F1F5F9' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: 6 }}>Activity Log</div>
                      {billAudits.map(a => (
                        <div key={a.id} style={{ padding: '6px 10px', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 7, fontSize: 11.5, color: '#92400E', marginBottom: 5 }}>
                          <strong>{a.action}</strong> — {a.reason} ({a.user})
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        );
      })() : (
        /* ====================================================================
           VIEW 1: CLEAN BILLING DESK ROSTER (Harmonized Visual System)
           ==================================================================== */
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 900, color: '#0F172A', margin: 0, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 9 }}>
                <Wallet size={22} color="#EA580C" /> Billing Desk
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748B' }}>
                Select a patient to review itemized charges and confirm payment.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {queue.length > 0 && (
                <select
                  aria-label="Generate bill from queue"
                  className="form-select"
                  defaultValue=""
                  onChange={e => {
                    handleSelectEncounterFromDropdown(e.target.value);
                    e.target.value = '';
                  }}
                  style={{ height: 36, fontSize: 12.5, fontWeight: 600, width: 240, maxWidth: '100%', borderRadius: 8 }}
                >
                  <option value="">+ Open Bill from Queue...</option>
                  {queue.map(q => (
                    <option key={q.id} value={q.caseNumber}>
                      {q.tokenDisplay} — {q.patientName} ({q.caseNumber})
                    </option>
                  ))}
                </select>
              )}

              <Link
                href="/reception/billing/history"
                style={{
                  height: 36,
                  padding: '0 13px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  background: '#FFFFFF',
                  color: '#0F172A',
                  fontSize: 12.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <History size={14} /> History
              </Link>
            </div>
          </div>

          {/* Clean 4-Card KPI Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 18 }}>
            {[
              { label: 'Collected Today', value: `₹${totalCollectedToday.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, accent: '#059669', bg: '#ECFDF5', Icon: TrendingUp, onClick: undefined },
              { label: 'Pending Billing', value: `${counts.pending} ${counts.pending === 1 ? 'Patient' : 'Patients'}`, accent: '#D97706', bg: '#FFFBEB', Icon: Activity, onClick: () => setStatusFilter('PENDING') },
              { label: 'Outstanding Due', value: `₹${totalOutstandingAll.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, accent: '#DC2626', bg: '#FEF2F2', Icon: Receipt, onClick: () => setStatusFilter('PENDING') },
              { label: 'Total Invoices', value: `${counts.all}`, accent: '#0F172A', bg: '#F1F5F9', Icon: FileText, onClick: () => setStatusFilter('ALL') },
            ].map(({ label, value, accent, bg, Icon, onClick }) => (
              <div
                key={label}
                onClick={onClick}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 12,
                  padding: '14px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: onClick ? 'pointer' : 'default',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)'
                }}
              >
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#0F172A', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
                </div>
                <div style={{ width: 36, height: 36, borderRadius: 9, background: bg, color: accent, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={18} />
                </div>
              </div>
            ))}
          </div>

          {/* Unified Roster Card */}
          <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 14, overflow: 'hidden', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' }}>
            <div style={{
              padding: '12px 18px',
              background: '#FAFBFC',
              borderBottom: '1px solid #E2E8F0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12
            }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {[
                  { id: 'ALL', label: `All (${counts.all})` },
                  { id: 'PENDING', label: `Pending (${counts.pending})` },
                  { id: 'SETTLED', label: `Paid (${counts.settled})` },
                  { id: 'FINALIZED', label: `Closed (${counts.finalized})` },
                ].map(tab => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id as any)}
                      style={{
                        padding: '6px 12px',
                        fontSize: 12,
                        fontWeight: 700,
                        borderRadius: 8,
                        border: active ? '1px solid #0F172A' : '1px solid #E2E8F0',
                        background: active ? '#0F172A' : '#FFFFFF',
                        color: active ? '#FFFFFF' : '#475569',
                        cursor: 'pointer'
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
                {(statusFilter !== 'ALL' || searchFilter) && (
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('ALL'); setSearchFilter(''); }}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 12 }}
                  >
                    <RotateCcw size={13} /> Reset
                  </button>
                )}
              </div>

              <div style={{ position: 'relative', width: 280, maxWidth: '100%' }}>
                <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  placeholder="Search patient, case, invoice..."
                  value={searchFilter}
                  onChange={e => setSearchFilter(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', paddingLeft: 32, height: 35, fontSize: 12.5, borderRadius: 8 }}
                />
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <div style={{ padding: '48px 20px', textAlign: 'center', color: '#64748B' }}>
                <Receipt size={34} color="#CBD5E1" style={{ margin: '0 auto 10px' }} />
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A' }}>No billing records found</div>
                <div style={{ fontSize: 12.5, marginTop: 4 }}>
                  When doctors finalize consultations, bills appear here automatically.
                </div>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, fontVariantNumeric: 'tabular-nums' }}>
                  <thead>
                    <tr style={{ background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      <th style={{ padding: '12px 18px', fontWeight: 700 }}>Patient</th>
                      <th style={{ padding: '12px 14px', fontWeight: 700 }}>Case / Invoice</th>
                      <th style={{ padding: '12px 14px', fontWeight: 700 }}>Doctor</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700 }}>Total</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700 }}>Paid</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700 }}>Due</th>
                      <th style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 700 }}>Status</th>
                      <th style={{ padding: '12px 18px', textAlign: 'right' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRows.map(row => {
                      const hasDue = row.outstanding > 0;
                      return (
                        <tr
                          key={row.rowKey}
                          onClick={() => handleOpenRowDetails(row)}
                          style={{
                            borderBottom: '1px solid #F1F5F9',
                            cursor: 'pointer',
                            background: row.isFromDoctorHandover && hasDue ? '#FFFBF5' : '#FFFFFF',
                            transition: 'background 0.12s ease'
                          }}
                          className="hover:bg-slate-50"
                        >
                          <td style={{ padding: '13px 18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={{
                                width: 36, height: 36, borderRadius: 9,
                                background: row.isFromDoctorHandover && hasDue ? '#FFF7ED' : '#F1F5F9',
                                border: `1px solid ${row.isFromDoctorHandover && hasDue ? '#FED7AA' : '#E2E8F0'}`,
                                color: row.isFromDoctorHandover && hasDue ? '#C2410C' : '#334155',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontWeight: 800, fontSize: 13.5, flexShrink: 0
                              }}>
                                {row.patientName.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <strong style={{ color: '#0F172A', fontSize: 13.5 }}>{row.patientName}</strong>
                                  {row.isFoc && (
                                    <span style={{ fontSize: 9.5, fontWeight: 900, background: '#FEF3C7', color: '#B45309', border: '1px solid #F59E0B', padding: '1px 6px', borderRadius: 999 }}>
                                      FOC
                                    </span>
                                  )}
                                  {row.isFromDoctorHandover && hasDue && (
                                    <span style={{ fontSize: 9.5, fontWeight: 800, background: '#EA580C', color: '#FFFFFF', padding: '1px 6px', borderRadius: 4 }}>
                                      FROM DOCTOR
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 11.5, fontFamily: 'monospace', color: '#64748B', marginTop: 1 }}>
                                  {row.mrdNumber}{row.tokenDisplay ? ` · ${row.tokenDisplay}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td style={{ padding: '13px 14px' }}>
                            <div style={{ fontWeight: 700, fontFamily: 'monospace', color: '#0F172A', fontSize: 12.5 }}>
                              {row.invoiceNumber}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
                              {row.caseId} · {formatNiceDate(row.date)}
                            </div>
                          </td>

                          <td style={{ padding: '13px 14px', fontWeight: 600, color: '#334155', fontSize: 13 }}>
                            {row.doctorName}
                          </td>

                          <td style={{ padding: '13px 14px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                            ₹{row.gross.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          <td style={{ padding: '13px 14px', textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                            ₹{row.paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          <td style={{ padding: '13px 14px', textAlign: 'right', fontWeight: 800, color: hasDue ? '#DC2626' : '#059669' }}>
                            ₹{row.outstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          <td style={{ padding: '13px 14px', textAlign: 'center' }}>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 800,
                                padding: '3px 9px',
                                borderRadius: 999,
                                background: row.status === 'FINALIZED' ? '#ECFDF5' : hasDue ? '#FFFBEB' : '#F1F5F9',
                                color: row.status === 'FINALIZED' ? '#047857' : hasDue ? '#B45309' : '#475569',
                                border: `1px solid ${row.status === 'FINALIZED' ? '#A7F3D0' : hasDue ? '#FDE68A' : '#E2E8F0'}`
                              }}
                            >
                              {row.status === 'FINALIZED' ? 'CLOSED' : row.status}
                            </span>
                          </td>

                          <td style={{ padding: '13px 18px', textAlign: 'right' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, fontWeight: 700, color: '#0F172A' }}>
                              Open <ChevronRight size={14} />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <Pagination
                  currentPage={billingPage}
                  totalItems={filteredRows.length}
                  pageSize={billingPageSize}
                  onPageChange={setBillingPage}
                  onPageSizeChange={setBillingPageSize}
                  pageSizeOptions={[10, 20, 50]}
                />
              </div>
            )}
          </section>
        </div>
      )}

      {/* ====================================================================
          INSTANT UPI QR / CASH / CARD PAYMENT MODAL
         ==================================================================== */}
      {settleModalBill && (
        <div
          className="modal-overlay"
          onClick={() => setSettleModalBill(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', zIndex: 1100, padding: 16
          }}
        >
          <div
            className="modal"
            onClick={e => e.stopPropagation()}
            style={{
              background: '#FFFFFF', borderRadius: 14, width: '100%', maxWidth: 600,
              maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 24px 48px rgba(0,0,0,0.25)',
              border: '1px solid #CBD5E1', padding: 0
            }}
          >
            {settleDone && settleResult ? (
              <div style={{ padding: '36px 24px', textAlign: 'center' }}>
                <div style={{
                  width: 64, height: 64, background: '#DCFCE7', borderRadius: '50%',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 14px', color: '#16A34A'
                }}>
                  <CheckCircle2 size={36} />
                </div>
                <h2 style={{ fontSize: 20, fontWeight: 900, color: '#0F172A', margin: '0 0 6px' }}>Payment Settled!</h2>
                <p style={{ fontSize: 13.5, color: '#64748B', margin: '0 0 18px' }}>
                  Collected <strong>₹{settleResult.amount.toFixed(2)}</strong> via <strong>{settleResult.mode}</strong> for {settleModalBill.patientName} ({settleResult.invoiceNum}).
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Link href={`/reception/billing/invoice/${settleModalBill.id}`} className="btn btn-primary" style={{ fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Printer size={15} /> Print Invoice
                  </Link>
                  <button type="button" className="btn btn-outline" onClick={() => setSettleModalBill(null)}>
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div style={{
                  padding: '15px 20px', borderBottom: '1px solid #E2E8F0',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC'
                }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0F172A' }}>Collect Payment</h3>
                    <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                      {settleModalBill.patientName} ({settleModalBill.mrdNumber})
                    </div>
                  </div>
                  <button type="button" onClick={() => setSettleModalBill(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}>
                    <X size={18} />
                  </button>
                </div>

                <div style={{ padding: 20 }}>
                  <div style={{
                    background: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: 10,
                    padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16
                  }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#991B1B', textTransform: 'uppercase' }}>Balance Due</span>
                    <strong style={{ fontSize: 22, fontWeight: 900, color: '#DC2626' }}>₹{totals(settleModalBill).outstanding.toFixed(2)}</strong>
                  </div>

                  <div style={{ marginBottom: 14 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Amount (₹)</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        value={settleAmount}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setSettleAmount(val);
                          setCashTendered(val);
                        }}
                        className="form-input"
                        style={{ flex: 1, fontSize: 16, fontWeight: 800 }}
                      />
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          const full = totals(settleModalBill).outstanding;
                          setSettleAmount(full);
                          setCashTendered(full);
                        }}
                      >
                        Full Due
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                    {[
                      { key: 'UPI', label: 'UPI / QR', icon: <Smartphone size={15} /> },
                      { key: 'CASH', label: 'Cash', icon: <Banknote size={15} /> },
                    ].map(m => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setSettleMethod(m.key as any)}
                        className={`btn ${settleMethod === m.key ? 'btn-primary' : 'btn-ghost'}`}
                        style={{
                          flex: '1 1 0', minWidth: 0,
                          display: 'flex', flexDirection: 'column', alignItems: 'center',
                          padding: '9px 4px', gap: 5, fontSize: 12, fontWeight: 700,
                          border: settleMethod === m.key ? '1.5px solid var(--primary)' : '1px solid #CBD5E1'
                        }}
                      >
                        {m.icon} {m.label}
                      </button>
                    ))}
                  </div>

                  {settleMethod === 'UPI' && (
                    <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: 14, textAlign: 'center', marginBottom: 14 }}>
                      <SvgQRCode />
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#EEF2FF', padding: '5px 12px', borderRadius: 999, marginTop: 10 }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 12, color: '#4338CA' }}>{UPI_ID}</span>
                        <button type="button" onClick={handleCopyUPI} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4338CA', display: 'flex' }}>
                          {copiedUPI ? <CheckCheck size={14} color="#16A34A" /> : <Copy size={14} />}
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="UPI / UTR Reference (Optional)"
                        value={settleRef}
                        onChange={e => setSettleRef(e.target.value)}
                        className="form-input"
                        style={{ marginTop: 10, height: 34, fontSize: 12 }}
                      />
                    </div>
                  )}

                  {settleMethod === 'CASH' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: 14, marginBottom: 14 }}>
                      <div>
                        <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Cash Received (₹)</label>
                        <input
                          type="number"
                          value={cashTendered || ''}
                          onChange={e => setCashTendered(Number(e.target.value))}
                          className="form-input"
                          style={{ marginTop: 4, fontWeight: 800 }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>Change Return (₹)</label>
                        <div style={{ marginTop: 4, height: 38, display: 'flex', alignItems: 'center', padding: '0 12px', background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 8, fontWeight: 900, color: '#16A34A' }}>
                          ₹{Math.max(0, cashTendered - settleAmount).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  )}

                  {(settleMethod === 'CARD' || settleMethod === 'BANK_TRANSFER') && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: 14, marginBottom: 14 }}>
                      <input
                        type="text"
                        placeholder={settleMethod === 'CARD' ? 'POS Terminal / Bank' : 'Bank Name'}
                        value={settleProvider}
                        onChange={e => setSettleProvider(e.target.value)}
                        className="form-input"
                        style={{ height: 36, fontSize: 12 }}
                      />
                      <input
                        type="text"
                        placeholder={settleMethod === 'CARD' ? 'Auth Code' : 'UTR / Reference #'}
                        value={settleRef}
                        onChange={e => setSettleRef(e.target.value)}
                        className="form-input"
                        style={{ height: 36, fontSize: 12 }}
                      />
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                    <button type="button" className="btn btn-ghost" onClick={() => setSettleModalBill(null)}>Cancel</button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleCompleteSettlement}
                      style={{ background: '#16A34A', borderColor: '#16A34A', fontWeight: 800, padding: '10px 20px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <CheckCircle2 size={15} /> Confirm ₹{settleAmount.toFixed(2)}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          SWEETALERT-STYLE DISCHARGED & CLOSED CONFIRMATION POPUP
         ==================================================================== */}
      {dischargeAlert && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Successfully Completed — Discharged & Closed"
          onClick={() => setDischargeAlert(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 400,
              background: '#FFFFFF',
              borderRadius: 20,
              padding: '28px 24px 22px',
              textAlign: 'center',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
              border: '1px solid #E2E8F0',
              position: 'relative'
            }}
          >
            <button
              type="button"
              onClick={() => setDischargeAlert(null)}
              aria-label="Close modal"
              style={{
                position: 'absolute',
                top: 14,
                right: 14,
                background: 'none',
                border: 'none',
                color: '#94A3B8',
                cursor: 'pointer',
                padding: 4
              }}
            >
              <X size={17} />
            </button>

            {/* SweetAlert-style animated checkmark ring */}
            <div style={{
              width: 72,
              height: 72,
              borderRadius: '50%',
              background: '#ECFDF5',
              border: '4px solid #A7F3D0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <CheckCircle2 size={38} color="#059669" strokeWidth={2.4} />
            </div>

            <div style={{
              display: 'inline-block',
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#047857',
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              padding: '3px 10px',
              borderRadius: 999,
              marginBottom: 8
            }}>
              Payment Confirmed &amp; Request Closed
            </div>

            <h2 style={{ margin: '0 0 6px', fontSize: 21, fontWeight: 900, color: '#0F172A' }}>
              Request Closed!
            </h2>

            <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
              Payment for <strong style={{ color: '#0F172A' }}>{dischargeAlert.patientName}</strong> has been confirmed and the patient&apos;s request is now closed.
            </p>

            <div style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 12,
              padding: '10px 14px',
              marginBottom: 20,
              fontSize: 12,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10
            }}>
              <div style={{ textAlign: 'left' }}>
                <div style={{ color: '#64748B', fontWeight: 600 }}>Case / Invoice</div>
                <div style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0F172A', marginTop: 2 }}>
                  {dischargeAlert.caseId}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ color: '#64748B', fontWeight: 600 }}>Amount Paid</div>
                <div style={{ fontWeight: 900, color: '#059669', fontSize: 14, marginTop: 2 }}>
                  ₹{dischargeAlert.paidAmount.toFixed(2)}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <Link
                href={`/reception/billing/invoice/${dischargeAlert.billId}`}
                className="btn btn-outline"
                style={{
                  flex: 1,
                  textDecoration: 'none',
                  fontWeight: 700,
                  fontSize: 13,
                  borderRadius: 10,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <Printer size={14} /> Print Invoice
              </Link>
              <button
                type="button"
                onClick={() => {
                  setDischargeAlert(null);
                  handleBackToRoster();
                }}
                className="btn btn-primary"
                style={{
                  flex: 1,
                  background: '#059669',
                  borderColor: '#059669',
                  fontWeight: 800,
                  fontSize: 13,
                  borderRadius: 10
                }}
              >
                OK, Done
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
