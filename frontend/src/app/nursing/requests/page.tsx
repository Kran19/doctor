'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  ClipboardList, FlaskConical, Pill, Scissors, Search,
  CheckCircle2, Clock, AlertCircle, User, Stethoscope,
  RefreshCw, Printer, ArrowRight, Check, PackageCheck
} from 'lucide-react';
import {
  useLabOrderStore,
  useConsultationStore,
  usePharmacyStore,
  useQueueStore,
  usePatientStore,
  useUIStore,
  CURRENT_TAB_ID
} from '@/store';

type RequestKind = 'LAB' | 'MEDICINE' | 'SUPPLY';
type RequestStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

interface UnifiedNursingRequest {
  id: string;
  kind: RequestKind;
  caseId: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  doctorName: string;
  priority: 'STAT' | 'Urgent' | 'Routine';
  title: string;
  subtitle?: string;
  notes?: string;
  status: RequestStatus;
  rawLabOrderId?: string;
  createdAt: string;
  items: Array<{
    name: string;
    detail?: string;
    qty?: string | number;
    code?: string;
    status?: string;
  }>;
}

const STATUS_STORAGE_KEY = 'medflow_nursing_request_statuses_v1';

function loadSavedStatuses(): Record<string, RequestStatus> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STATUS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStatuses(map: Record<string, RequestStatus>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export default function NursingRequestsPage() {
  const { orders: labOrders, updateOrderStatus } = useLabOrderStore();
  const { sessions: consultationSessions, activeSession } = useConsultationStore();
  const { prescriptions: pharmacyPrescriptions } = usePharmacyStore();
  const { queue, updateQueueEntry } = useQueueStore();
  const { patients } = usePatientStore();
  const { addNotification } = useUIStore();

  const [activeCategory, setActiveCategory] = useState<'ALL' | RequestKind>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [localStatuses, setLocalStatuses] = useState<Record<string, RequestStatus>>({});
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    setLocalStatuses(loadSavedStatuses());
  }, []);

  // Real-time cross-tab listener so doctor orders appear immediately on Nursing Requests
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('doctor_medflow_sync');
        bc.onmessage = (event) => {
          if (event.data?.tabId === CURRENT_TAB_ID) return;
          if (
            event.data?.key === 'doctor-lab-orders' ||
            event.data?.key === 'doctor-consultation' ||
            event.data?.key === 'doctor-pharmacy' ||
            event.data?.key === 'doctor-queue'
          ) {
            setSyncTick(Date.now());
          }
        };
      }
    } catch {}

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === 'doctor-lab-orders' ||
        e.key === 'doctor-consultation' ||
        e.key === 'doctor-pharmacy' ||
        e.key === STATUS_STORAGE_KEY
      ) {
        if (e.key === STATUS_STORAGE_KEY) {
          setLocalStatuses(loadSavedStatuses());
        }
        setSyncTick(Date.now());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      try { bc?.close(); } catch {}
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setRequestStatus = (req: UnifiedNursingRequest, nextStatus: RequestStatus) => {
    // 1. Update LabOrder store directly if this is a LabOrder
    if (req.kind === 'LAB' && req.rawLabOrderId) {
      const mappedLabStatus =
        nextStatus === 'COMPLETED' ? 'COMPLETED' :
        nextStatus === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'ORDERED';
      updateOrderStatus(req.rawLabOrderId, mappedLabStatus);
    }

    // 2. If lab order marked COMPLETED, flag patient's queue entry as labReady = true so Doctor sees it
    if (req.kind === 'LAB' && nextStatus === 'COMPLETED') {
      const qEntry = queue.find(q => q.caseNumber === req.caseId || (req.patientId && q.patientId === req.patientId));
      if (qEntry) {
        updateQueueEntry(qEntry.id, { labReady: true });
      }
    }

    // 3. Persist local fulfillment state
    const updated = { ...localStatuses, [req.id]: nextStatus };
    setLocalStatuses(updated);
    saveStatuses(updated);

    addNotification({
      type: nextStatus === 'COMPLETED' ? 'success' : 'info',
      message: `${req.title} for ${req.patientName} marked ${nextStatus === 'COMPLETED' ? 'Completed ✓' : nextStatus === 'IN_PROGRESS' ? 'In Progress' : 'Pending'}.`
    });
  };

  // Build unified live list of Lab Orders, Medicines, and Procedure Supplies across all cases
  const allRequests = useMemo<UnifiedNursingRequest[]>(() => {
    const list: UnifiedNursingRequest[] = [];
    const labCasesCaptured = new Set<string>();
    const rxCasesCaptured = new Set<string>();

    const lookupPatient = (pId?: string, caseNo?: string) => {
      const p = pId ? patients.find(x => x.id === pId) : undefined;
      const q = caseNo ? queue.find(x => x.caseNumber === caseNo) : undefined;
      return {
        name: p ? `${p.firstName} ${p.lastName}`.trim() : (q?.patientName || 'Patient'),
        mrd: p?.mrdNumber || '—',
        doctor: q?.doctorName || 'Dr. Raj Valaki',
      };
    };

    // 1A. Lab Orders from useLabOrderStore (placed via Tab 2 -> Place Lab Order)
    (labOrders || []).forEach(ord => {
      const patInfo = lookupPatient(ord.patientId, ord.consultationId);
      const id = `lab-${ord.id}`;
      const derivedStatus: RequestStatus =
        localStatuses[id] ||
        (ord.status === 'COMPLETED' ? 'COMPLETED' :
         ord.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'PENDING');

      if (ord.consultationId) labCasesCaptured.add(ord.consultationId);

      list.push({
        id,
        kind: 'LAB',
        caseId: ord.consultationId || ord.orderNumber,
        patientId: ord.patientId,
        patientName: ord.patientName || patInfo.name,
        mrdNumber: patInfo.mrd,
        doctorName: ord.doctorName || patInfo.doctor,
        priority: (ord.priority as any) || 'Routine',
        title: `Lab Order #${ord.orderNumber}`,
        subtitle: `${ord.items.length} diagnostic test${ord.items.length === 1 ? '' : 's'} ordered`,
        notes: ord.clinicalNotes,
        status: derivedStatus,
        rawLabOrderId: ord.id,
        createdAt: ord.orderedAt || new Date().toISOString(),
        items: ord.items.map(it => ({
          name: it.testName,
          code: it.code,
          detail: [it.category, it.specimen, it.instructions].filter(Boolean).join(' • '),
          status: it.status
        }))
      });
    });

    // Gather all unique consultation sessions (including activeSession)
    const sessionMap = new Map<string, any>();
    Object.values(consultationSessions || {}).forEach(s => {
      if (s?.caseId) sessionMap.set(s.caseId, s);
    });
    if (activeSession?.caseId) {
      sessionMap.set(activeSession.caseId, activeSession);
    }

    sessionMap.forEach((sess, cId) => {
      const patInfo = lookupPatient(sess.patientId, cId);
      const patientName = sess.patientName || patInfo.name;
      const mrdNumber = sess.mrdNumber || patInfo.mrd;
      const doctorName = sess.doctorName || patInfo.doctor;

      // 1B. Investigations in consultation session not yet in useLabOrderStore
      const invs = Array.isArray(sess.investigations) ? sess.investigations : [];
      if (invs.length > 0 && !labCasesCaptured.has(cId)) {
        const id = `lab-sess-${cId}`;
        list.push({
          id,
          kind: 'LAB',
          caseId: cId,
          patientId: sess.patientId || '',
          patientName,
          mrdNumber,
          doctorName,
          priority: 'Routine',
          title: `Lab Requisition (${cId})`,
          subtitle: `${invs.length} investigation${invs.length === 1 ? '' : 's'}`,
          status: localStatuses[id] || (invs.every((i: any) => i.status === 'COMPLETED') ? 'COMPLETED' : 'PENDING'),
          createdAt: new Date().toISOString(),
          items: invs.map((i: any) => ({
            name: i.testName,
            detail: [i.category, i.specimenTube, i.notes].filter(Boolean).join(' • '),
            status: i.status || 'ORDERED'
          }))
        });
      }

      // 2A. Medicines prescribed in Tab 3 (consultationStore.sessions[].prescriptions)
      const rxs = Array.isArray(sess.prescriptions) ? sess.prescriptions : [];
      if (rxs.length > 0) {
        rxCasesCaptured.add(cId);
        const id = `med-sess-${cId}`;
        list.push({
          id,
          kind: 'MEDICINE',
          caseId: cId,
          patientId: sess.patientId || '',
          patientName,
          mrdNumber,
          doctorName,
          priority: 'Routine',
          title: `Medicines Request (${rxs.length} item${rxs.length === 1 ? '' : 's'})`,
          subtitle: `Prescribed in Case ${cId}`,
          status: localStatuses[id] || 'PENDING',
          createdAt: new Date().toISOString(),
          items: rxs.map((rx: any) => ({
            name: rx.brandName || rx.drugName || rx.generic || 'Medicine',
            code: rx.slotNo || undefined,
            qty: rx.totalQty ? `Qty: ${rx.totalQty}` : undefined,
            detail: [
              rx.generic && rx.generic !== rx.brandName ? rx.generic : '',
              rx.dosage || rx.dose,
              rx.frequency || rx.freq,
              rx.durationDays ? `${rx.durationDays}d` : rx.day,
              rx.instructions || rx.note
            ].filter(Boolean).join(' • ')
          }))
        });
      }

      // 3. Procedure Supplies prescribed in Tab 3 (consultationStore.sessions[].procedurePrescriptions)
      const supplies = Array.isArray(sess.procedurePrescriptions) ? sess.procedurePrescriptions : [];
      if (supplies.length > 0) {
        const id = `supply-sess-${cId}`;
        list.push({
          id,
          kind: 'SUPPLY',
          caseId: cId,
          patientId: sess.patientId || '',
          patientName,
          mrdNumber,
          doctorName,
          priority: 'Urgent',
          title: `Procedure Supplies Request (${supplies.length} item${supplies.length === 1 ? '' : 's'})`,
          subtitle: `Consumables / tray preparation for Case ${cId}`,
          status: localStatuses[id] || 'PENDING',
          createdAt: new Date().toISOString(),
          items: supplies.map((sup: any) => ({
            name: sup.itemName,
            code: sup.idCode,
            qty: `Qty: ${sup.quantity || 1} ${sup.unit || 'Nos'}`,
            detail: [sup.category, sup.instructions].filter(Boolean).join(' • ')
          }))
        });
      }
    });

    // 2B. Medicines already dispatched to Pharmacy Store (if not already captured from consultationStore)
    (pharmacyPrescriptions || []).forEach(prx => {
      if (prx.caseId && rxCasesCaptured.has(prx.caseId)) return;
      const id = `med-pharm-${prx.id}`;
      list.push({
        id,
        kind: 'MEDICINE',
        caseId: prx.caseId,
        patientId: prx.patientId,
        patientName: prx.patientName,
        mrdNumber: prx.mrdNumber || '—',
        doctorName: prx.doctorName || 'Dr. Raj Valaki',
        priority: 'Routine',
        title: `Medicines Request (${prx.items.length} item${prx.items.length === 1 ? '' : 's'})`,
        subtitle: `Case ${prx.caseId}`,
        status: localStatuses[id] || (prx.status === 'DISPENSED' ? 'COMPLETED' : 'PENDING'),
        createdAt: prx.consultationDate || new Date().toISOString(),
        items: prx.items.map(it => ({
          name: it.drugName,
          qty: `Qty: ${it.prescribedQty}`,
          detail: [it.dosage, it.frequency, `${it.durationDays}d`, it.instructions].filter(Boolean).join(' • ')
        }))
      });
    });

    return list;
  }, [labOrders, consultationSessions, activeSession, pharmacyPrescriptions, queue, patients, localStatuses, syncTick]);

  const counts = useMemo(() => {
    const labAll = allRequests.filter(r => r.kind === 'LAB');
    const medAll = allRequests.filter(r => r.kind === 'MEDICINE');
    const supAll = allRequests.filter(r => r.kind === 'SUPPLY');
    return {
      total: allRequests.length,
      pendingTotal: allRequests.filter(r => r.status !== 'COMPLETED').length,
      lab: labAll.length,
      labPending: labAll.filter(r => r.status !== 'COMPLETED').length,
      med: medAll.length,
      medPending: medAll.filter(r => r.status !== 'COMPLETED').length,
      supply: supAll.length,
      supplyPending: supAll.filter(r => r.status !== 'COMPLETED').length,
    };
  }, [allRequests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRequests.filter(req => {
      if (activeCategory !== 'ALL' && req.kind !== activeCategory) return false;
      if (statusFilter === 'PENDING' && req.status === 'COMPLETED') return false;
      if (statusFilter === 'COMPLETED' && req.status !== 'COMPLETED') return false;
      if (q) {
        const hitHeader =
          req.patientName.toLowerCase().includes(q) ||
          req.mrdNumber.toLowerCase().includes(q) ||
          req.caseId.toLowerCase().includes(q) ||
          req.doctorName.toLowerCase().includes(q) ||
          req.title.toLowerCase().includes(q);
        const hitItems = req.items.some(
          it => it.name.toLowerCase().includes(q) || (it.code || '').toLowerCase().includes(q)
        );
        return hitHeader || hitItems;
      }
      return true;
    });
  }, [allRequests, activeCategory, statusFilter, searchQuery]);

  const kindBadge = (kind: RequestKind) => {
    if (kind === 'LAB') {
      return { label: 'Lab Order', bg: '#EEF2FF', color: '#4338CA', border: '#C7D2FE', icon: FlaskConical };
    }
    if (kind === 'MEDICINE') {
      return { label: 'Medicines', bg: '#ECFDF5', color: '#047857', border: '#A7F3D0', icon: Pill };
    }
    return { label: 'Procedure Supplies', bg: '#FFF7ED', color: '#C2410C', border: '#FED7AA', icon: Scissors };
  };

  return (
    <div className="page-container" style={{ maxWidth: 1380, margin: '0 auto', paddingBottom: 60 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{
              background: '#ECFDF5', color: '#047857', border: '1px solid #A7F3D0',
              borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 800,
              textTransform: 'uppercase', letterSpacing: '0.05em'
            }}>
              Nursing Clinical Desk
            </span>
            <span style={{ fontSize: 12, color: '#64748B' }}>
              • Live Doctor Orders Sync (Lab Tests, Medicines &amp; Procedure Supplies)
            </span>
          </div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ClipboardList size={26} color="#059669" /> Clinical Requests &amp; Orders
          </h1>
          <p className="page-subtitle">
            Track and fulfill Lab Orders, prescribed Medicines, and Procedure Supplies placed by doctors in consultation.
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setSyncTick(Date.now())}
            className="btn btn-outline btn-sm"
            style={{ fontWeight: 700 }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-outline btn-sm"
            style={{ fontWeight: 700 }}
          >
            <Printer size={14} /> Print Sheet
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div className="stat-card" style={{ borderLeft: '4px solid #059669' }}>
          <div className="stat-label">Total Pending Requests</div>
          <div className="stat-value" style={{ color: '#059669' }}>{counts.pendingTotal}</div>
          <div className="stat-meta">{counts.total} total requests recorded</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #4F46E5' }}>
          <div className="stat-label">Lab Orders</div>
          <div className="stat-value" style={{ color: '#4F46E5' }}>{counts.labPending}</div>
          <div className="stat-meta">{counts.lab} total lab requisitions</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #0D9488' }}>
          <div className="stat-label">Medicines Requests</div>
          <div className="stat-value" style={{ color: '#0D9488' }}>{counts.medPending}</div>
          <div className="stat-meta">{counts.med} total medicine orders</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #EA580C' }}>
          <div className="stat-label">Procedure Supplies</div>
          <div className="stat-value" style={{ color: '#EA580C' }}>{counts.supplyPending}</div>
          <div className="stat-meta">{counts.supply} total supply requisitions</div>
        </div>
      </div>

      {/* Category Tabs + Search + Status Filter */}
      <div className="card no-print" style={{ marginBottom: 18 }}>
        <div className="card-body" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([
              { id: 'ALL', label: `All Requests (${counts.total})` },
              { id: 'LAB', label: `Lab Orders (${counts.lab})` },
              { id: 'MEDICINE', label: `Medicines (${counts.med})` },
              { id: 'SUPPLY', label: `Procedure Supplies (${counts.supply})` },
            ] as const).map(tab => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className="btn btn-sm"
                  style={{
                    background: active ? '#059669' : '#F1F5F9',
                    color: active ? '#FFFFFF' : '#334155',
                    border: active ? '1px solid #059669' : '1px solid #CBD5E1',
                    fontWeight: 800,
                    fontSize: 12,
                    borderRadius: 8
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', minWidth: 220 }}>
              <Search size={14} color="#64748B" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                className="form-input"
                placeholder="Search patient, case, test, supply..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 32, height: 34, fontSize: 12.5 }}
              />
            </div>

            <select
              className="form-select"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              style={{ height: 34, fontSize: 12, fontWeight: 700, minWidth: 135 }}
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending Only</option>
              <option value="COMPLETED">Completed Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Requests List */}
      {filteredRequests.length === 0 ? (
        <div className="card">
          <div className="card-body" style={{ padding: '48px 24px', textAlign: 'center', color: '#64748B' }}>
            <PackageCheck size={36} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
            <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', marginBottom: 4 }}>
              No clinical requests found
            </div>
            <div style={{ fontSize: 12.5 }}>
              When a doctor places a <strong>Lab Order</strong>, <strong>Medicine</strong>, or <strong>Procedure Supply</strong> in consultation, it will appear here automatically.
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredRequests.map(req => {
            const badge = kindBadge(req.kind);
            const BadgeIcon = badge.icon;
            const isCompleted = req.status === 'COMPLETED';
            const isInProgress = req.status === 'IN_PROGRESS';

            return (
              <div
                key={req.id}
                className="card"
                style={{
                  borderLeft: `5px solid ${isCompleted ? '#10B981' : badge.color}`,
                  overflow: 'hidden'
                }}
              >
                <div style={{
                  padding: '12px 18px',
                  background: isCompleted ? '#F0FDF4' : '#F8FAFC',
                  borderBottom: '1px solid #E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{
                      background: badge.bg,
                      color: badge.color,
                      border: `1px solid ${badge.border}`,
                      padding: '3px 10px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5
                    }}>
                      <BadgeIcon size={13} /> {badge.label}
                    </span>

                    <strong style={{ fontSize: 14, color: '#0F172A' }}>{req.patientName}</strong>
                    <span style={{ fontSize: 11.5, fontFamily: 'monospace', fontWeight: 700, color: '#0369A1' }}>
                      {req.mrdNumber}
                    </span>
                    <span style={{ fontSize: 11.5, color: '#64748B' }}>
                      • Case: <strong style={{ fontFamily: 'monospace', color: '#334155' }}>{req.caseId}</strong>
                    </span>
                    <span style={{ fontSize: 11.5, color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Stethoscope size={12} /> {req.doctorName}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {req.priority === 'STAT' && (
                      <span className="badge badge-danger" style={{ fontSize: 10.5, fontWeight: 900 }}>STAT</span>
                    )}
                    {req.priority === 'Urgent' && (
                      <span className="badge badge-warning" style={{ fontSize: 10.5, fontWeight: 800 }}>URGENT</span>
                    )}
                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 10px',
                      borderRadius: 999,
                      background: isCompleted ? '#DCFCE7' : isInProgress ? '#E0F2FE' : '#FEF3C7',
                      color: isCompleted ? '#15803D' : isInProgress ? '#0369A1' : '#92400E',
                      border: `1px solid ${isCompleted ? '#86EFAC' : isInProgress ? '#BAE6FD' : '#FDE68A'}`
                    }}>
                      {isCompleted ? '✓ Completed' : isInProgress ? 'In Progress' : 'Pending'}
                    </span>
                  </div>
                </div>

                <div className="card-body" style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 10 }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0F172A' }}>{req.title}</div>
                      {req.subtitle && <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>{req.subtitle}</div>}
                    </div>
                  </div>

                  {/* Ordered Items Table */}
                  <div style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                      <thead>
                        <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                          <th style={{ padding: '7px 12px', width: 36 }}>#</th>
                          <th style={{ padding: '7px 12px' }}>Item / Test Name</th>
                          <th style={{ padding: '7px 12px' }}>Code / Qty</th>
                          <th style={{ padding: '7px 12px' }}>Details / Instructions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {req.items.map((it, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                            <td style={{ padding: '8px 12px', color: '#64748B', fontWeight: 700 }}>{idx + 1}</td>
                            <td style={{ padding: '8px 12px', fontWeight: 800, color: '#0F172A' }}>{it.name}</td>
                            <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontSize: 11.5, color: '#0369A1', fontWeight: 700 }}>
                              {[it.code, it.qty].filter(Boolean).join(' • ') || '—'}
                            </td>
                            <td style={{ padding: '8px 12px', color: '#475569' }}>{it.detail || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {req.notes && (
                    <div style={{
                      background: '#FFFBEB',
                      border: '1px solid #FDE68A',
                      borderRadius: 6,
                      padding: '8px 12px',
                      fontSize: 12,
                      color: '#92400E',
                      marginBottom: 12
                    }}>
                      <strong>Doctor Clinical Notes:</strong> {req.notes}
                    </div>
                  )}

                  {/* Nursing Action Bar */}
                  <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {req.patientId && (
                        <Link href={`/nursing/patients/${req.patientId}`} style={{ fontSize: 12, fontWeight: 700, color: '#059669', textDecoration: 'none' }}>
                          Open Patient Triage File →
                        </Link>
                      )}
                      {req.kind === 'LAB' && (
                        <Link href="/nursing/lab-reports" style={{ fontSize: 12, fontWeight: 700, color: '#4F46E5', textDecoration: 'none' }}>
                          Upload Lab Report →
                        </Link>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!isCompleted && !isInProgress && (
                        <button
                          type="button"
                          onClick={() => setRequestStatus(req, 'IN_PROGRESS')}
                          className="btn btn-outline btn-sm"
                          style={{ borderColor: '#0284C7', color: '#0369A1', fontWeight: 700 }}
                        >
                          <Clock size={13} /> {req.kind === 'LAB' ? 'Sample Collected' : req.kind === 'SUPPLY' ? 'Preparing Tray' : 'In Progress'}
                        </button>
                      )}
                      {!isCompleted ? (
                        <button
                          type="button"
                          onClick={() => setRequestStatus(req, 'COMPLETED')}
                          className="btn btn-primary btn-sm"
                          style={{ background: '#059669', borderColor: '#059669', fontWeight: 800 }}
                        >
                          <CheckCircle2 size={14} />{' '}
                          {req.kind === 'LAB'
                            ? 'Mark Lab Ready ✓'
                            : req.kind === 'SUPPLY'
                              ? 'Mark Supplies Delivered ✓'
                              : 'Mark Issued / Administered ✓'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRequestStatus(req, 'PENDING')}
                          className="btn btn-ghost btn-sm"
                          style={{ color: '#64748B', fontWeight: 700 }}
                        >
                          Reopen as Pending
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
