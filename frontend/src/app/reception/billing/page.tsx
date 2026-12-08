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
  adjustBill, generateBill, settleAndFinalize,
  totals, generateClientId, type Tender
} from '@/store/workflow';
import Pagination from '@/components/Pagination';

const UPI_ID = 'medflow@upi';

const formatINR = (val: number) => {
  const num = Number(val) || 0;
  const hasDecimals = Math.abs(num % 1) > 0.001;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
};

const SOURCE_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  CONSULTATION: { label: 'Consultation', bg: '#EFF6FF', color: '#1D4ED8' },
  INVESTIGATION: { label: 'Lab Test', bg: '#F0F9FF', color: '#0369A1' },
  PROCEDURE: { label: 'Procedure', bg: '#F5F3FF', color: '#6D28D9' },
  SUPPLY: { label: 'Supply', bg: '#FFFBEB', color: '#B45309' },
  PHARMACY: { label: 'Medicine', bg: '#FFF7ED', color: '#C2410C' },
};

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
  queueId?: string;
  bill?: BillRecord;
}

export default function BillingPage() {
  const { bills, payments, audit } = useBillingStore();
  const { queue } = useQueueStore();
  const { currentUser } = useUIStore();
  const { sessions, activeSession } = useConsultationStore();
  const { orders: labOrders } = useLabOrderStore();
  const { prescriptions: pharmacyPrescriptions } = usePharmacyStore();
  const { inventory } = useInventoryStore();
  const { catalog: procCatalog } = useProcedureCatalogStore();
  const { doctors } = useDoctorStore();
  const { procedures: adminProcedures } = useAdminStore() as any;

  const [selectedBillId, setSelectedBillId] = useState<string>('');
  const [remoteSession, setRemoteSession] = useState<any>(null);
  const [remoteProtocol, setRemoteProtocol] = useState<any>(null);
  const [detailsTab, setDetailsTab] = useState<'CHARGES' | 'LABS' | 'PROCEDURES' | 'SUPPLIES' | 'MEDICINES' | 'CLINICAL'>('CHARGES');
  const [showDiscountBox, setShowDiscountBox] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tenders, setTenders] = useState<Tender[]>([{ mode: 'CASH', amount: 0 }]);
  const [kind, setKind] = useState<'AMOUNT' | 'PERCENT' | 'FOC'>('AMOUNT');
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

  // Keep draft bill charges synced automatically when doctor adds labs, procedures, supplies, or medicines
  useEffect(() => {
    if (!bill?.encounterId || bill.lifecycle === 'FINALIZED') return;
    try {
      generateBill(bill.encounterId);
    } catch {}
  }, [
    bill?.encounterId,
    bill?.lifecycle,
    sessions,
    activeSession,
    labOrders,
    pharmacyPrescriptions,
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
            queueId: q.id,
            bill: matchedBill,
          });
        } else {
          const fee = Number(q.consultationFee || 500);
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
        queueId: q?.id,
        bill: b,
      });
    });

    return rows;
  }, [bills, queue]);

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

    // 3. Procedure Supplies (Tab 3: Procedure Supplies + SUPPLY bill items)
    const supplies: Array<{ id: string; name: string; code?: string; category?: string; quantity: number; unit: string; unitPrice: number; total: number }> = [];
    (session?.procedurePrescriptions || []).forEach((sup: any, idx: number) => {
      const supName = sup.itemName || sup.name;
      if (!supName) return;
      const matchAdmin = (adminProcedures || []).find((p: any) => p.id === sup.procedureId || p.name?.toLowerCase() === supName.toLowerCase());
      const matchCat = (procCatalog || []).find((p: any) => p.id === sup.procedureId || p.name?.toLowerCase() === supName.toLowerCase());
      const matchInv = (inventory || []).find(d => d.id === sup.drugId || d.name?.toLowerCase() === supName.toLowerCase());
      const qty = Math.max(1, Number(sup.quantity || 1));
      const rate = Number(sup.unitPrice ?? sup.price ?? matchAdmin?.price ?? matchCat?.price ?? matchInv?.unitPrice ?? 0);
      supplies.push({
        id: sup.id || `sup-${idx}`,
        name: supName,
        code: sup.idCode || sup.code,
        category: sup.category || 'Procedure Supply',
        quantity: qty,
        unit: sup.unit || 'Nos',
        unitPrice: rate,
        total: rate * qty,
      });
    });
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

    // 4. Medicines / Prescriptions (real session + pharmacy store + bill items)
    const medicines: Array<{ id: string; drugName: string; genericName?: string; dosage: string; frequency: string; duration: string; totalQty: number | string; instructions: string; dispensed: boolean; price: number }> = [];
    (session?.prescriptions || []).forEach((rx: any, idx: number) => {
      const medName = rx.brandName || rx.drugName || rx.generic || '';
      if (!medName) return;
      const invMatch = (inventory || []).find(d => d.id === rx.drugId || d.name?.toLowerCase() === medName.toLowerCase());
      const rate = Number(rx.price || invMatch?.unitPrice || 0);
      medicines.push({
        id: rx.id || `rx-${idx}`,
        drugName: medName,
        genericName: rx.genericName || rx.generic,
        dosage: rx.dosage || rx.dose || '—',
        frequency: rx.frequency || rx.freq || '—',
        duration: rx.durationDays ? `${rx.durationDays}d` : (rx.day || '—'),
        totalQty: rx.totalQty || 1,
        instructions: rx.instructions || rx.timing || rx.note || '—',
        dispensed: Boolean(rx.dispensed),
        price: rate * Math.max(1, Number(rx.totalQty || 1)),
      });
    });
    pharmacyPrescriptions
      .filter(prx => (bill.encounterId && prx.caseId === bill.encounterId) || (qEntry && prx.caseId === qEntry.caseNumber))
      .forEach(prx => {
        (prx.items || []).forEach((it, idx) => {
          if (!medicines.some(x => x.drugName.toLowerCase() === it.drugName.toLowerCase())) {
            const invMatch = (inventory || []).find(d => d.id === it.drugId || d.name?.toLowerCase() === it.drugName.toLowerCase());
            const rate = Number(it.unitPrice || invMatch?.unitPrice || 0);
            medicines.push({
              id: `${prx.id}-${idx}`,
              drugName: it.drugName,
              dosage: it.dosage || '—',
              frequency: it.frequency || '—',
              duration: it.durationDays ? `${it.durationDays}d` : '—',
              totalQty: it.prescribedQty || 1,
              instructions: it.instructions || '—',
              dispensed: prx.status === 'DISPENSED',
              price: rate * Math.max(1, Number(it.prescribedQty || 1)),
            });
          }
        });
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
    };
  }, [bill, sessions, activeSession, remoteSession, remoteProtocol, queue, doctors, labOrders, pharmacyPrescriptions, inventory, procCatalog, adminProcedures]);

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
      setDetailsTab('CHARGES');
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
        setDetailsTab('CHARGES');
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
        setDetailsTab('CHARGES');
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

  return (
    <main className="page-container" style={{ maxWidth: 1360, margin: '0 auto', paddingBottom: 48 }}>
      {/* Flash Feedback */}
      {error && (
        <div role="alert" style={{
          background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B',
          padding: '10px 16px', borderRadius: 10, marginBottom: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13, fontWeight: 700
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} /> <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991B1B' }}><X size={15} /></button>
        </div>
      )}
      {notice && (
        <div role="status" style={{
          background: '#ECFDF5', border: '1px solid #6EE7B7', color: '#065F46',
          padding: '10px 16px', borderRadius: 10, marginBottom: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13, fontWeight: 700
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} /> <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065F46' }}><X size={15} /></button>
        </div>
      )}

      {/* ====================================================================
          VIEW 2: MODERN BILLING & CHECKOUT DETAIL WORKSPACE
         ==================================================================== */}
      {bill && total ? (
        <div data-testid="billing-detail-view">
          {/* Top Breadcrumb & Utility Bar */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 10, marginBottom: 14
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setSelectedBillId('')}
                className="btn btn-outline btn-sm"
                style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 8, background: '#FFFFFF', borderColor: '#E2E8F0', color: '#0F172A' }}
              >
                <ArrowLeft size={14} /> All Bills
              </button>
              <ChevronRight size={14} color="#94A3B8" />
              <span style={{ fontSize: 12.5, fontFamily: 'monospace', fontWeight: 700, color: '#0F172A' }}>
                {bill.invoiceNumber || bill.encounterId || 'Draft Invoice'}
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
                      setTenders([{ mode: 'CASH', amount: totals(refreshed).outstanding }]);
                      setNotice('Synced latest charges from doctor consultation.');
                    })
                  }
                  className="btn btn-outline btn-sm"
                  style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5, background: '#FFFFFF', borderColor: '#E2E8F0' }}
                >
                  <RefreshCw size={13} /> Sync Charges
                </button>
              )}
              <Link
                href={`/reception/billing/invoice/${bill.id}`}
                className="btn btn-outline btn-sm"
                style={{ fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, background: '#FFFFFF', borderColor: '#E2E8F0', color: '#0F172A' }}
              >
                <Printer size={14} /> Print Invoice
              </Link>
            </div>
          </div>

          {/* Unified Patient & Financial Hero Banner */}
          <div
            data-testid="billing-hero-card"
            style={{
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 16,
              boxShadow: '0 4px 18px rgba(15, 23, 42, 0.04)',
              marginBottom: 20,
              overflow: 'hidden'
            }}
          >
            <div style={{
              padding: '20px 24px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 18
            }}>
              {/* Patient Identity */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 15, minWidth: 0 }}>
                <div style={{
                  width: 52, height: 52, borderRadius: 14,
                  background: 'linear-gradient(135deg, #0F172A 0%, #0369A1 100%)',
                  color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 900, fontSize: 19, flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(3, 105, 161, 0.2)'
                }}>
                  {bill.patientName.split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'P'}
                </div>

                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h1 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#0F172A', letterSpacing: '-0.015em' }}>
                      {bill.patientName}
                    </h1>
                    {bill.mrdNumber && (
                      <span style={{
                        fontSize: 11.5, fontFamily: 'monospace', fontWeight: 700,
                        color: '#0369A1', background: '#F0F9FF', border: '1px solid #BAE6FD',
                        padding: '2px 8px', borderRadius: 6
                      }}>
                        {bill.mrdNumber}
                      </span>
                    )}
                    <span style={{
                      fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 999,
                      background: bill.lifecycle === 'FINALIZED' ? '#ECFDF5' : total.outstanding > 0 ? '#FEF2F2' : '#FFFBEB',
                      color: bill.lifecycle === 'FINALIZED' ? '#047857' : total.outstanding > 0 ? '#B91C1C' : '#B45309',
                      border: `1px solid ${bill.lifecycle === 'FINALIZED' ? '#A7F3D0' : total.outstanding > 0 ? '#FECACA' : '#FDE68A'}`
                    }}>
                      {bill.lifecycle === 'FINALIZED' ? 'Paid & Request Closed' : total.outstanding > 0 ? 'Payment Pending' : 'Ready to Confirm'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6, fontSize: 12.5, color: '#64748B' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Stethoscope size={13} color="#0369A1" />
                      <strong style={{ color: '#334155' }}>{bill.doctorName || 'Consulting Physician'}</strong>
                    </span>
                    <span style={{ color: '#CBD5E1' }}>•</span>
                    <span>Case <strong style={{ fontFamily: 'monospace', color: '#334155' }}>{bill.encounterId || '—'}</strong></span>
                    <span style={{ color: '#CBD5E1' }}>•</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Calendar size={12.5} /> {bill.date}
                    </span>
                  </div>
                </div>
              </div>

              {/* Hero Balance Due Block */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap',
                background: total.outstanding > 0 ? '#FFF7ED' : '#ECFDF5',
                border: `1px solid ${total.outstanding > 0 ? '#FED7AA' : '#A7F3D0'}`,
                borderRadius: 12, padding: '12px 18px'
              }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: total.outstanding > 0 ? '#C2410C' : '#047857' }}>
                    {total.outstanding > 0 ? 'Balance Payable' : 'Total Settled'}
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', color: total.outstanding > 0 ? '#9A3412' : '#065F46', marginTop: 2 }}>
                    {formatINR(total.outstanding > 0 ? total.outstanding : total.paid || total.net)}
                  </div>
                </div>

                {total.outstanding > 0 && bill.lifecycle !== 'FINALIZED' && (
                  <button
                    type="button"
                    onClick={() => handleOpenSettleModal(bill)}
                    className="btn btn-primary"
                    style={{
                      background: '#059669', borderColor: '#059669', fontWeight: 800,
                      padding: '10px 16px', borderRadius: 10, fontSize: 13,
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)'
                    }}
                  >
                    <QrCode size={15} /> Quick UPI / Cash
                  </button>
                )}
              </div>
            </div>

            {/* Clean 4-Metric Financial Summary Bar */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              borderTop: '1px solid #F1F5F9',
              background: '#F8FAFC',
              padding: '12px 24px',
              gap: 14
            }}>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Gross Charges</div>
                <div style={{ fontSize: 15.5, fontWeight: 800, color: '#0F172A', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{formatINR(total.gross)}</div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Discount / FOC</div>
                <div style={{ fontSize: 15.5, fontWeight: 800, color: total.discount + total.foc > 0 ? '#D97706' : '#64748B', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  {total.discount + total.foc > 0 ? `-${formatINR(total.discount + total.foc)}` : '₹0'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Paid So Far</div>
                <div style={{ fontSize: 15.5, fontWeight: 800, color: '#059669', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{formatINR(total.paid)}</div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Balance Due</div>
                <div style={{ fontSize: 15.5, fontWeight: 900, color: total.outstanding > 0 ? '#DC2626' : '#059669', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  {formatINR(total.outstanding)}
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Checkout Workspace */}
          <div className="billing-checkout-grid">
            {/* LEFT COLUMN: Clean Tabbed Invoice & Clinical Details */}
            <div style={{
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 16,
              overflow: 'hidden',
              boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)'
            }}>
              {/* Segmented Tab Header */}
              <div style={{
                display: 'flex', gap: 4, padding: '10px 14px',
                background: '#F8FAFC', borderBottom: '1px solid #E2E8F0',
                overflowX: 'auto'
              }}>
                {[
                  { key: 'CHARGES', label: 'Itemized Bill', icon: <FileText size={13.5} />, count: bill.items.length },
                  { key: 'MEDICINES', label: 'Medicines', icon: <Pill size={13.5} />, count: encounterDetails?.medicines.length || 0 },
                  { key: 'LABS', label: 'Lab Tests', icon: <TestTube2 size={13.5} />, count: encounterDetails?.labs.length || 0 },
                  { key: 'PROCEDURES', label: 'Procedures', icon: <Syringe size={13.5} />, count: encounterDetails?.procedures.length || 0 },
                  { key: 'SUPPLIES', label: 'Supplies', icon: <Scissors size={13.5} />, count: encounterDetails?.supplies.length || 0 },
                  { key: 'CLINICAL', label: 'Clinical Notes', icon: <Stethoscope size={13.5} />, count: null },
                ].map(t => {
                  const active = detailsTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      data-testid={`billing-detail-tab-${t.key.toLowerCase()}`}
                      onClick={() => setDetailsTab(t.key as any)}
                      style={{
                        border: 'none',
                        padding: '7px 12px',
                        borderRadius: 8,
                        fontSize: 12.5,
                        fontWeight: active ? 700 : 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: active ? '#0F172A' : 'transparent',
                        color: active ? '#FFFFFF' : '#475569',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {t.icon}
                      <span>{t.label}</span>
                      {t.count !== null && (
                        <span style={{
                          background: active ? 'rgba(255,255,255,0.2)' : '#E2E8F0',
                          color: active ? '#FFFFFF' : '#334155',
                          padding: '1px 6px', borderRadius: 999, fontSize: 10.5, fontWeight: 800
                        }}>
                          {t.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div style={{ padding: 20 }}>
                {/* TAB 1: Itemized Service Charges (Clean Invoice Table + Totals Footer) */}
                {detailsTab === 'CHARGES' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0F172A' }}>
                          Invoice Breakdown
                        </h2>
                        <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                          All billable consultation, lab, procedure, supply, and medicine charges
                        </div>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', background: '#F1F5F9', padding: '4px 10px', borderRadius: 999 }}>
                        {bill.items.length} {bill.items.length === 1 ? 'Item' : 'Items'}
                      </span>
                    </div>

                    <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, overflowX: 'auto' }}>
                      <table style={{ width: '100%', minWidth: 460, borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            <th style={{ padding: '10px 14px' }}>Service / Description</th>
                            <th style={{ padding: '10px 12px', textAlign: 'center', width: 64 }}>Qty</th>
                            <th style={{ padding: '10px 12px', textAlign: 'right', width: 105 }}>Unit Rate</th>
                            <th style={{ padding: '10px 14px', textAlign: 'right', width: 115 }}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bill.items.length === 0 ? (
                            <tr>
                              <td colSpan={4} style={{ padding: 28, textAlign: 'center', color: '#64748B' }}>
                                No billable items recorded yet.
                              </td>
                            </tr>
                          ) : (
                            bill.items.map(i => {
                              const badge = SOURCE_BADGE[i.sourceType || ''] || { label: i.sourceType || 'Charge', bg: '#F1F5F9', color: '#475569' };
                              return (
                                <tr key={i.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                  <td style={{ padding: '12px 14px' }}>
                                    <div style={{ fontWeight: 700, color: '#0F172A', lineHeight: 1.35 }}>{i.name}</div>
                                    <span style={{
                                      display: 'inline-block', marginTop: 4, fontSize: 10.5, fontWeight: 700,
                                      background: badge.bg, color: badge.color, padding: '1px 7px', borderRadius: 5
                                    }}>
                                      {badge.label}
                                    </span>
                                  </td>
                                  <td style={{ padding: '12px 12px', textAlign: 'center', fontWeight: 700, color: '#334155' }}>
                                    ×{i.quantity}
                                  </td>
                                  <td style={{ padding: '12px 12px', textAlign: 'right', color: '#64748B', fontVariantNumeric: 'tabular-nums' }}>
                                    {formatINR(i.unitPrice)}
                                  </td>
                                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                                    {formatINR(i.total)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Clean Totals Summary Footer */}
                    <div style={{
                      marginTop: 14,
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: 12,
                      padding: '14px 18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                      fontSize: 13
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                        <span>Subtotal</span>
                        <strong style={{ color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>{formatINR(total.gross)}</strong>
                      </div>
                      {total.discount + total.foc > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#D97706' }}>
                          <span>Discount / FOC</span>
                          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>-{formatINR(total.discount + total.foc)}</strong>
                        </div>
                      )}
                      {total.paid > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669' }}>
                          <span>Amount Paid</span>
                          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>-{formatINR(total.paid)}</strong>
                        </div>
                      )}
                      <div style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        paddingTop: 9, marginTop: 3, borderTop: '1px dashed #CBD5E1',
                        fontSize: 15.5, fontWeight: 900, color: total.outstanding > 0 ? '#0F172A' : '#059669'
                      }}>
                        <span>{total.outstanding > 0 ? 'Net Balance Due' : 'Balance Due (Settled)'}</span>
                        <span style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums', color: total.outstanding > 0 ? '#DC2626' : '#059669' }}>
                          {formatINR(total.outstanding)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: Lab Tests */}
                {detailsTab === 'LABS' && encounterDetails && (
                  <div>
                    <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 7 }}>
                      <TestTube2 size={16} color="#0284C7" /> Lab Diagnostics ({encounterDetails.labs.length})
                    </h2>
                    {encounterDetails.labs.length === 0 ? (
                      <div style={{ padding: 28, textAlign: 'center', background: '#F8FAFC', borderRadius: 10, border: '1px dashed #CBD5E1', color: '#64748B', fontSize: 13 }}>
                        No laboratory tests ordered for this visit.
                      </div>
                    ) : (
                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                          <thead>
                            <tr style={{ background: '#F0F9FF', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#0369A1' }}>
                              <th style={{ padding: '9px 12px' }}>Test</th>
                              <th style={{ padding: '9px 12px' }}>Category</th>
                              <th style={{ padding: '9px 12px', textAlign: 'center' }}>Status</th>
                              <th style={{ padding: '9px 12px', textAlign: 'right' }}>Rate</th>
                            </tr>
                          </thead>
                          <tbody>
                            {encounterDetails.labs.map(lab => (
                              <tr key={lab.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>{lab.name}</td>
                                <td style={{ padding: '10px 12px', color: '#475569' }}>{lab.category}</td>
                                <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                  <span className={`badge ${lab.status === 'COMPLETED' ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: 10.5 }}>
                                    {lab.status}
                                  </span>
                                </td>
                                <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800 }}>{formatINR(lab.price)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: Procedures */}
                {detailsTab === 'PROCEDURES' && encounterDetails && (
                  <div>
                    <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Syringe size={16} color="#7C3AED" /> Procedures ({encounterDetails.procedures.length})
                    </h2>
                    {encounterDetails.procedures.length === 0 ? (
                      <div style={{ padding: 28, textAlign: 'center', background: '#F8FAFC', borderRadius: 10, border: '1px dashed #CBD5E1', color: '#64748B', fontSize: 13 }}>
                        No clinical procedures recorded for this visit.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                        {encounterDetails.procedures.map(p => (
                          <div key={p.id} style={{ background: '#FAF5FF', border: '1px solid #E9D5FF', borderRadius: 10, padding: '12px 15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                            <div>
                              <div style={{ fontWeight: 800, fontSize: 13.5, color: '#4C1D95' }}>{p.name}</div>
                              <div style={{ fontSize: 12, color: '#6D28D9', marginTop: 2 }}>
                                {[p.sessions, p.status, p.notes].filter(Boolean).join(' • ')}
                              </div>
                            </div>
                            <div style={{ fontWeight: 900, fontSize: 15, color: '#4C1D95', fontVariantNumeric: 'tabular-nums' }}>{formatINR(p.price)}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: Procedure Supplies */}
                {detailsTab === 'SUPPLIES' && encounterDetails && (
                  <div>
                    <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Scissors size={16} color="#D97706" /> Procedure Supplies ({encounterDetails.supplies.length})
                    </h2>
                    {encounterDetails.supplies.length === 0 ? (
                      <div style={{ padding: 28, textAlign: 'center', background: '#F8FAFC', borderRadius: 10, border: '1px dashed #CBD5E1', color: '#64748B', fontSize: 13 }}>
                        No procedure supplies recorded for this visit.
                      </div>
                    ) : (
                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                          <thead>
                            <tr style={{ background: '#FFFBEB', borderBottom: '1px solid #FDE68A', textAlign: 'left', color: '#92400E' }}>
                              <th style={{ padding: '9px 12px' }}>Supply Item</th>
                              <th style={{ padding: '9px 12px' }}>Code / Category</th>
                              <th style={{ padding: '9px 12px', textAlign: 'center' }}>Qty</th>
                              <th style={{ padding: '9px 12px', textAlign: 'right' }}>Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {encounterDetails.supplies.map(sup => (
                              <tr key={sup.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>{sup.name}</td>
                                <td style={{ padding: '10px 12px', color: '#475569' }}>{[sup.code, sup.category].filter(Boolean).join(' • ') || '—'}</td>
                                <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 700 }}>{sup.quantity} {sup.unit}</td>
                                <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800 }}>{formatINR(sup.total)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: Prescribed Medicines */}
                {detailsTab === 'MEDICINES' && encounterDetails && (
                  <div>
                    <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Pill size={16} color="#EA580C" /> Prescribed Medicines ({encounterDetails.medicines.length})
                    </h2>
                    {encounterDetails.medicines.length === 0 ? (
                      <div style={{ padding: 28, textAlign: 'center', background: '#F8FAFC', borderRadius: 10, border: '1px dashed #CBD5E1', color: '#64748B', fontSize: 13 }}>
                        No medicines recorded for this visit.
                      </div>
                    ) : (
                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                          <thead>
                            <tr style={{ background: '#FFF7ED', borderBottom: '1px solid #FED7AA', textAlign: 'left', color: '#9A3412' }}>
                              <th style={{ padding: '9px 12px' }}>Medicine</th>
                              <th style={{ padding: '9px 12px' }}>Dosage / Freq</th>
                              <th style={{ padding: '9px 12px', textAlign: 'center' }}>Qty</th>
                              <th style={{ padding: '9px 12px', textAlign: 'right' }}>Price</th>
                            </tr>
                          </thead>
                          <tbody>
                            {encounterDetails.medicines.map(rx => (
                              <tr key={rx.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>{rx.drugName}</td>
                                <td style={{ padding: '10px 12px', color: '#475569' }}>{rx.dosage} • {rx.frequency}</td>
                                <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 700 }}>{rx.totalQty}</td>
                                <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800 }}>{formatINR(rx.price)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 6: Clinical Notes */}
                {detailsTab === 'CLINICAL' && encounterDetails && (
                  <div>
                    <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Stethoscope size={16} color="#059669" /> Clinical Summary
                    </h2>
                    <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 14.5, color: '#0F172A' }}>{encounterDetails.consultant.name}</div>
                          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                            {[encounterDetails.consultant.specialization, encounterDetails.consultant.qualification, encounterDetails.consultant.room].filter(Boolean).join(' • ')}
                          </div>
                        </div>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0369A1', background: '#E0F2FE', padding: '3px 10px', borderRadius: 999 }}>
                          {encounterDetails.visitType}
                        </span>
                      </div>

                      {encounterDetails.complaint && (
                        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '9px 12px', fontSize: 12.5, color: '#78350F' }}>
                          <strong>Chief Complaint:</strong> {encounterDetails.complaint}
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
                            <div key={vt.k} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '6px 10px', fontSize: 12 }}>
                              <span style={{ color: '#64748B', fontWeight: 600 }}>{vt.k}: </span>
                              <strong style={{ color: '#0F172A' }}>{vt.v}</strong>
                            </div>
                          ))}
                        </div>
                      )}

                      {encounterDetails.diagnosis && (
                        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px', fontSize: 12.5 }}>
                          <strong>Diagnosis:</strong> {encounterDetails.diagnosis}
                          {encounterDetails.icd10 && (
                            <span style={{ marginLeft: 8, fontSize: 11, fontFamily: 'monospace', color: '#0369A1', fontWeight: 700 }}>
                              ({encounterDetails.icd10})
                            </span>
                          )}
                          {encounterDetails.advice && (
                            <div style={{ color: '#475569', marginTop: 5 }}><strong>Advice:</strong> {encounterDetails.advice}</div>
                          )}
                          {encounterDetails.followUpDate && (
                            <div style={{ color: '#0369A1', fontWeight: 700, marginTop: 5, display: 'flex', alignItems: 'center', gap: 5 }}>
                              <Calendar size={12} /> Follow-Up: {encounterDetails.followUpDate}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Sticky Payment Checkout & Ledger */}
            <div className="billing-checkout-sidebar" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {bill.lifecycle === 'FINALIZED' ? (
                <div style={{
                  background: 'linear-gradient(135deg, #ECFDF5 0%, #F0FDF4 100%)',
                  border: '1.5px solid #86EFAC',
                  borderRadius: 16,
                  padding: 20,
                  textAlign: 'center',
                  boxShadow: '0 4px 14px rgba(5, 150, 105, 0.08)'
                }}>
                  <div style={{
                    width: 48, height: 48, borderRadius: '50%', background: '#059669', color: '#FFFFFF',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px'
                  }}>
                    <CheckCircle2 size={26} />
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#065F46' }}>Payment Confirmed &amp; Closed</div>
                  <div style={{ fontSize: 12.5, color: '#047857', marginTop: 4 }}>
                    Total collected: <strong>{formatINR(total.paid || total.net)}</strong>
                  </div>
                  <Link
                    href={`/reception/billing/invoice/${bill.id}`}
                    className="btn btn-primary"
                    style={{
                      marginTop: 14, width: '100%', justifyContent: 'center', textDecoration: 'none',
                      background: '#059669', borderColor: '#059669', fontWeight: 800,
                      display: 'inline-flex', alignItems: 'center', gap: 6
                    }}
                  >
                    <Printer size={15} /> Print Official Invoice
                  </Link>
                </div>
              ) : (
                <div style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 16,
                  padding: 20,
                  boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0F172A' }}>
                        Collect Payment
                      </h3>
                      <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                        Select method &amp; confirm to close visit
                      </div>
                    </div>
                    {total.outstanding > 0 && (
                      <button
                        type="button"
                        onClick={() => handleOpenSettleModal(bill)}
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: 11.5, fontWeight: 700, borderColor: '#BAE6FD', background: '#F0F9FF', color: '#0369A1', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <QrCode size={13} /> UPI QR
                      </button>
                    )}
                  </div>

                  {/* Quick Payment Mode Pills for Single-Tender Flow */}
                  {tenders.length === 1 && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 12 }}>
                      {([
                        { mode: 'CASH' as PaymentMode, label: 'Cash', Icon: Banknote },
                        { mode: 'UPI' as PaymentMode, label: 'UPI', Icon: Smartphone },
                        { mode: 'CARD' as PaymentMode, label: 'Card', Icon: CreditCard },
                        { mode: 'BANK_TRANSFER' as PaymentMode, label: 'Bank', Icon: Building2 },
                      ]).map(({ mode, label, Icon }) => {
                        const active = tenders[0].mode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setTenders([{ ...tenders[0], mode }])}
                            style={{
                              padding: '8px 6px',
                              borderRadius: 9,
                              border: active ? '2px solid #0F172A' : '1px solid #E2E8F0',
                              background: active ? '#0F172A' : '#F8FAFC',
                              color: active ? '#FFFFFF' : '#475569',
                              fontWeight: 700,
                              fontSize: 11.5,
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: 4
                            }}
                          >
                            <Icon size={15} />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Tender Inputs */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                    {tenders.map((t, index) => (
                      <div key={index} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          {tenders.length > 1 && (
                            <select
                              aria-label={`Payment mode ${index + 1}`}
                              value={t.mode}
                              onChange={e => setTenders(tenders.map((v, i) => (i === index ? { ...v, mode: e.target.value as PaymentMode } : v)))}
                              className="form-select"
                              style={{ flex: 1, height: 36, fontSize: 12.5, fontWeight: 700 }}
                            >
                              {(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'REMOTE_PAYMENT'] as PaymentMode[]).map(m => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                          )}
                          <div style={{ position: 'relative', flex: 1 }}>
                            <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontWeight: 800, color: '#64748B', fontSize: 13.5 }}>₹</span>
                            <input
                              aria-label={`Payment amount ${index + 1}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={t.amount}
                              onChange={e => setTenders(tenders.map((v, i) => (i === index ? { ...v, amount: Number(e.target.value) } : v)))}
                              className="form-input"
                              style={{ width: '100%', paddingLeft: 24, height: 38, fontSize: 15, fontWeight: 800, background: '#FFFFFF' }}
                              placeholder="0"
                            />
                          </div>
                          {tenders.length === 1 && total.outstanding > 0 && (
                            <button
                              type="button"
                              onClick={() => setTenders([{ ...t, amount: total.outstanding }])}
                              style={{
                                height: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #BAE6FD',
                                background: '#F0F9FF', color: '#0369A1', fontSize: 11.5, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap'
                              }}
                            >
                              Full Due
                            </button>
                          )}
                          {tenders.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setTenders(tenders.filter((_, i) => i !== index))}
                              style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', padding: 4 }}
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
                            style={{ height: 34, fontSize: 12, background: '#FFFFFF' }}
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <button
                      type="button"
                      onClick={() => setTenders([...tenders, { mode: 'UPI', amount: 0 }])}
                      style={{ background: 'none', border: 'none', color: '#0369A1', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0 }}
                    >
                      <Plus size={13} /> Split Payment
                    </button>
                    {bill.encounterId && (
                      <button
                        type="button"
                        onClick={() => setShowDiscountBox(v => !v)}
                        style={{ background: 'none', border: 'none', color: '#475569', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, padding: 0 }}
                      >
                        <ShieldCheck size={13} color="#0369A1" />
                        {showDiscountBox ? 'Hide Discount' : 'Discount / FOC'}
                      </button>
                    )}
                  </div>

                  {showDiscountBox && bill.encounterId && (
                    <div style={{ marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 8, background: '#F8FAFC', padding: 12, borderRadius: 10, border: '1px solid #E2E8F0' }}>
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
                          <option value="FOC">FOC (Free)</option>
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
                          disabled={kind === 'FOC'}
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
                        Apply Adjustment
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="confirm-payment-close-btn"
                    disabled={busy}
                    onClick={settleMultiSplit}
                    className="btn btn-primary"
                    style={{
                      width: '100%', fontWeight: 800, padding: '12px 16px', borderRadius: 10,
                      fontSize: 13.5, justifyContent: 'center', display: 'inline-flex', alignItems: 'center', gap: 7,
                      background: '#059669', borderColor: '#059669',
                      boxShadow: '0 4px 12px rgba(5, 150, 105, 0.24)'
                    }}
                  >
                    <CheckCircle2 size={16} />
                    {busy
                      ? 'Processing...'
                      : total.outstanding > 0
                        ? `Confirm ${formatINR(total.outstanding)} & Close Request`
                        : 'Confirm Payment & Close Request'}
                  </button>
                </div>
              )}

              {/* Payment History Ledger */}
              <div style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 16,
                padding: 18,
                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
              }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Receipt size={15} color="#0369A1" /> Payment Ledger
                </h3>
                {payments.filter(p => p.billId === bill.id).length === 0 ? (
                  <div style={{ fontSize: 12.5, color: '#64748B', padding: '10px 12px', background: '#F8FAFC', borderRadius: 8, border: '1px dashed #E2E8F0' }}>
                    No payments recorded yet.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {payments.filter(p => p.billId === bill.id).map(p => (
                      <div key={p.id} style={{ padding: '10px 12px', background: '#F8FAFC', borderRadius: 10, border: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13.5, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(p.amount)} · {p.mode}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                            {p.date} • {p.reference || 'Cash'} • {p.receivedBy}
                          </div>
                        </div>
                        <span className="badge badge-success" style={{ fontSize: 10, fontWeight: 800 }}>PAID</span>
                      </div>
                    ))}
                  </div>
                )}

                {audit.filter(a => a.billId === bill.id).length > 0 && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #F1F5F9' }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                      Activity Log
                    </div>
                    {audit.filter(a => a.billId === bill.id).map(a => (
                      <div key={a.id} style={{ padding: '7px 10px', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 11.5, color: '#475569', marginBottom: 5 }}>
                        <strong style={{ color: '#0F172A' }}>{a.action}</strong> — {a.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <style jsx>{`
            .billing-checkout-grid {
              display: grid;
              grid-template-columns: minmax(0, 1.55fr) minmax(330px, 1fr);
              gap: 20px;
              align-items: start;
            }
            .billing-checkout-sidebar {
              position: sticky;
              top: 72px;
            }
            @media (max-width: 1024px) {
              .billing-checkout-grid {
                grid-template-columns: 1fr;
              }
              .billing-checkout-sidebar {
                position: static;
              }
            }
          `}</style>
        </div>
      ) : (
        /* ====================================================================
           VIEW 1: CLEAN LIST-WISE BILLING ROSTER (Click any row for all details)
           ==================================================================== */
        <div>
          {/* Clean Page Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
            <div>
              <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
                <Wallet size={25} color="var(--primary)" /> OPD Billing
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748B' }}>
                Click any patient row to view full charges, labs, procedures, medicines, and collect payment.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {queue.length > 0 && (
                <select
                  aria-label="Generate bill from queue"
                  className="form-select"
                  defaultValue=""
                  onChange={e => {
                    handleSelectEncounterFromDropdown(e.target.value);
                    e.target.value = '';
                  }}
                  style={{ height: 38, fontSize: 12.5, fontWeight: 700, minWidth: 240 }}
                >
                  <option value="">+ Generate Bill from Queue...</option>
                  {queue.map(q => (
                    <option key={q.id} value={q.caseNumber}>
                      {q.tokenDisplay} — {q.patientName} ({q.caseNumber})
                    </option>
                  ))}
                </select>
              )}

              <Link
                href="/reception/billing/history"
                className="btn btn-outline btn-sm"
                style={{ height: 38, fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <History size={14} /> Billing History
              </Link>
            </div>
          </div>

          {/* Compact 4-Metric KPI Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 18 }}>
            <div className="stat-card primary" style={{ padding: '13px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="stat-label">Collected Today</div>
                  <div className="stat-value" style={{ fontSize: '1.35rem', marginTop: 2 }}>
                    {formatINR(totalCollectedToday)}
                  </div>
                </div>
                <TrendingUp size={20} color="#4338CA" />
              </div>
            </div>

            <div
              className="stat-card warning"
              style={{ padding: '13px 16px', cursor: 'pointer' }}
              onClick={() => setStatusFilter('PENDING')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="stat-label">Pending Billing</div>
                  <div className="stat-value" style={{ fontSize: '1.35rem', marginTop: 2, color: '#D97706' }}>
                    {counts.pending} Patients
                  </div>
                </div>
                <Activity size={20} color="#D97706" />
              </div>
            </div>

            <div className="stat-card danger" style={{ padding: '13px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="stat-label">Outstanding Due</div>
                  <div className="stat-value" style={{ fontSize: '1.35rem', marginTop: 2, color: '#DC2626' }}>
                    {formatINR(totalOutstandingAll)}
                  </div>
                </div>
                <Receipt size={20} color="#DC2626" />
              </div>
            </div>

            <div className="stat-card purple" style={{ padding: '13px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="stat-label">Total Bills</div>
                  <div className="stat-value" style={{ fontSize: '1.35rem', marginTop: 2, color: '#7C3AED' }}>
                    {counts.all} Records
                  </div>
                </div>
                <FileText size={20} color="#7C3AED" />
              </div>
            </div>
          </div>

          {/* Unified List Card */}
          <section className="card" style={{ padding: 0, overflow: 'hidden', borderRadius: 14 }}>
            {/* Filter Tabs + Search Bar */}
            <div style={{
              padding: '14px 18px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
            }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {[
                  { id: 'ALL', label: `All (${counts.all})` },
                  { id: 'PENDING', label: `Pending (${counts.pending})` },
                  { id: 'SETTLED', label: `Paid (${counts.settled})` },
                  { id: 'FINALIZED', label: `Finalized (${counts.finalized})` },
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id as any)}
                    className={`chip ${statusFilter === tab.id ? 'active' : ''}`}
                    style={{ padding: '6px 13px', fontSize: 12.5, fontWeight: 700 }}
                  >
                    {tab.label}
                  </button>
                ))}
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

              <div style={{ position: 'relative', width: 290, maxWidth: '100%' }}>
                <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  placeholder="Search patient, case, invoice, MRD..."
                  value={searchFilter}
                  onChange={e => setSearchFilter(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', paddingLeft: 32, height: 36, fontSize: 12.5 }}
                />
              </div>
            </div>

            {/* Clean List Table */}
            {filteredRows.length === 0 ? (
              <div style={{ padding: '48px 20px', textAlign: 'center', color: '#64748B' }}>
                <Receipt size={34} color="#CBD5E1" style={{ margin: '0 auto 10px' }} />
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A' }}>No billing records found</div>
                <div style={{ fontSize: 12.5, marginTop: 4 }}>
                  When doctors finalize consultations or bills are generated from the queue, they appear in this list.
                </div>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ background: '#FFFFFF', borderBottom: '1.5px solid #E2E8F0', textAlign: 'left', color: '#475569', fontSize: 12 }}>
                      <th style={{ padding: '12px 18px' }}>Patient</th>
                      <th style={{ padding: '12px 14px' }}>Case / Invoice</th>
                      <th style={{ padding: '12px 14px' }}>Doctor</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right' }}>Total</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right' }}>Paid</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right' }}>Due</th>
                      <th style={{ padding: '12px 14px', textAlign: 'center' }}>Status</th>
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
                          {/* Patient */}
                          <td style={{ padding: '13px 18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={{
                                width: 34, height: 34, borderRadius: 8,
                                background: row.isFromDoctorHandover && hasDue ? '#FFEDD5' : '#EEF2FF',
                                color: row.isFromDoctorHandover && hasDue ? '#C2410C' : '#4338CA',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontWeight: 900, fontSize: 13.5, flexShrink: 0
                              }}>
                                {row.patientName.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <strong style={{ color: '#0F172A', fontSize: 13.5 }}>{row.patientName}</strong>
                                  {row.isFromDoctorHandover && hasDue && (
                                    <span style={{ fontSize: 9.5, fontWeight: 900, background: '#EA580C', color: '#FFFFFF', padding: '1px 6px', borderRadius: 4 }}>
                                      FROM DOCTOR
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 11.5, fontFamily: 'monospace', color: '#64748B', marginTop: 1 }}>
                                  {row.mrdNumber}{row.tokenDisplay ? ` • ${row.tokenDisplay}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Case / Invoice */}
                          <td style={{ padding: '13px 14px' }}>
                            <div style={{ fontWeight: 800, fontFamily: 'monospace', color: '#4338CA', fontSize: 12.5 }}>
                              {row.invoiceNumber}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
                              {row.caseId} • {row.date}
                            </div>
                          </td>

                          {/* Doctor */}
                          <td style={{ padding: '13px 14px', fontWeight: 600, color: '#334155', fontSize: 13 }}>
                            {row.doctorName}
                          </td>

                          {/* Gross */}
                          <td style={{ padding: '13px 14px', textAlign: 'right', fontWeight: 700, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(row.gross)}
                          </td>

                          {/* Paid */}
                          <td style={{ padding: '13px 14px', textAlign: 'right', fontWeight: 700, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(row.paid)}
                          </td>

                          {/* Due */}
                          <td style={{ padding: '13px 14px', textAlign: 'right', fontWeight: 900, color: hasDue ? '#DC2626' : '#059669', fontVariantNumeric: 'tabular-nums' }}>
                            {formatINR(row.outstanding)}
                          </td>

                          {/* Status */}
                          <td style={{ padding: '13px 14px', textAlign: 'center' }}>
                            <span
                              className={`badge ${row.status === 'FINALIZED' ? 'badge-success' : hasDue ? 'badge-danger' : 'badge-warning'}`}
                              style={{ fontSize: 10.5, fontWeight: 800, padding: '3px 9px' }}
                            >
                              {row.status}
                            </span>
                          </td>

                          {/* Click indicator */}
                          <td style={{ padding: '13px 18px', textAlign: 'right' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 800, color: '#4338CA' }}>
                              Details <ChevronRight size={15} />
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

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 16 }}>
                    {[
                      { key: 'UPI', label: 'UPI / QR', icon: <Smartphone size={15} /> },
                      { key: 'CASH', label: 'Cash', icon: <Banknote size={15} /> },
                      { key: 'CARD', label: 'Card', icon: <CreditCard size={15} /> },
                      { key: 'BANK_TRANSFER', label: 'Bank', icon: <Building2 size={15} /> },
                    ].map(m => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setSettleMethod(m.key as any)}
                        className={`btn ${settleMethod === m.key ? 'btn-primary' : 'btn-ghost'}`}
                        style={{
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
                  setSelectedBillId('');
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
