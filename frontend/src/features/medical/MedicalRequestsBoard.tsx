'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  Pill, Scissors, Search, CheckCircle2, Clock, Stethoscope,
  RefreshCw, Printer, PackageCheck, ArrowRight
} from 'lucide-react';
import {
  useConsultationStore,
  usePharmacyStore,
  useQueueStore,
  usePatientStore,
  useUIStore,
  CURRENT_TAB_ID
} from '@/store';

type RequestStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

interface MedicalRequestCard {
  id: string;
  kind: 'MEDICINE' | 'SUPPLY';
  caseId: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  doctorName: string;
  priority: 'Urgent' | 'Routine';
  title: string;
  subtitle?: string;
  status: RequestStatus;
  rawPharmacyRxId?: string;
  createdAt: string;
  items: Array<{
    name: string;
    code?: string;
    qty?: string;
    detail?: string;
  }>;
}

const STATUS_STORAGE_KEY = 'medflow_medical_request_statuses_v1';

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

export interface MedicalRequestsBoardProps {
  mode: 'medicines' | 'supplies';
}

export default function MedicalRequestsBoard({ mode }: MedicalRequestsBoardProps) {
  const { sessions: consultationSessions, activeSession } = useConsultationStore();
  const { prescriptions: pharmacyPrescriptions } = usePharmacyStore();
  const { queue } = useQueueStore();
  const { patients } = usePatientStore();
  const { addNotification } = useUIStore();

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [localStatuses, setLocalStatuses] = useState<Record<string, RequestStatus>>({});
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    setLocalStatuses(loadSavedStatuses());
  }, []);

  // Real-time cross-tab listener so doctor Consultation Tab 3 additions appear immediately
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('doctor_medflow_sync');
        bc.onmessage = (event) => {
          if (event.data?.tabId === CURRENT_TAB_ID) return;
          if (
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

  const setRequestStatus = (req: MedicalRequestCard, nextStatus: RequestStatus) => {
    const updated = { ...localStatuses, [req.id]: nextStatus };
    setLocalStatuses(updated);
    saveStatuses(updated);

    addNotification({
      type: nextStatus === 'COMPLETED' ? 'success' : 'info',
      message: `${req.title} for ${req.patientName} marked ${
        nextStatus === 'COMPLETED'
          ? mode === 'medicines' ? 'Dispensed ✓' : 'Issued / Delivered ✓'
          : nextStatus === 'IN_PROGRESS'
            ? 'In Progress'
            : 'Pending'
      }.`
    });
  };

  // Build live list scoped to mode ('medicines' or 'supplies')
  const requests = useMemo<MedicalRequestCard[]>(() => {
    const list: MedicalRequestCard[] = [];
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

      if (mode === 'medicines') {
        const rxs = Array.isArray(sess.prescriptions) ? sess.prescriptions : [];
        if (rxs.length > 0) {
          rxCasesCaptured.add(cId);
          const id = `med-sess-${cId}`;
          const matchedPharm = (pharmacyPrescriptions || []).find(p => p.caseId === cId);
          const defaultStatus: RequestStatus =
            matchedPharm?.status === 'DISPENSED'
              ? 'COMPLETED'
              : matchedPharm?.status === 'IN_PROGRESS'
                ? 'IN_PROGRESS'
                : 'PENDING';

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
            subtitle: `Prescribed in Doctor Consultation • Case ${cId}`,
            status: localStatuses[id] || defaultStatus,
            rawPharmacyRxId: matchedPharm?.id,
            createdAt: sess.startTime || new Date().toISOString(),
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
      }

      if (mode === 'supplies') {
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
            subtitle: `Consumables / procedure tray supplies • Case ${cId}`,
            status: localStatuses[id] || 'PENDING',
            createdAt: sess.startTime || new Date().toISOString(),
            items: supplies.map((sup: any) => ({
              name: sup.itemName || sup.name || 'Procedure Supply',
              code: sup.idCode || sup.code || undefined,
              qty: `Qty: ${sup.quantity || 1} ${sup.unit || 'Nos'}`,
              detail: [
                sup.category,
                sup.unitPrice ? `₹${sup.unitPrice}/unit` : '',
                sup.instructions || sup.notes
              ].filter(Boolean).join(' • ')
            }))
          });
        }
      }
    });

    // Also include finalized Pharmacy prescriptions not yet in consultationSessions (medicines mode)
    if (mode === 'medicines') {
      (pharmacyPrescriptions || []).forEach(prx => {
        if (prx.caseId && rxCasesCaptured.has(prx.caseId)) return;
        const id = `med-pharm-${prx.id}`;
        const defaultStatus: RequestStatus =
          prx.status === 'DISPENSED'
            ? 'COMPLETED'
            : prx.status === 'IN_PROGRESS'
              ? 'IN_PROGRESS'
              : 'PENDING';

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
          subtitle: `Finalized Rx • Case ${prx.caseId}`,
          status: localStatuses[id] || defaultStatus,
          rawPharmacyRxId: prx.id,
          createdAt: prx.consultationDate || new Date().toISOString(),
          items: prx.items.map(it => ({
            name: it.drugName,
            qty: `Qty: ${it.prescribedQty}`,
            detail: [it.dosage, it.frequency, `${it.durationDays}d`, it.instructions].filter(Boolean).join(' • ')
          }))
        });
      });
    }

    return list;
  }, [mode, consultationSessions, activeSession, pharmacyPrescriptions, queue, patients, localStatuses, syncTick]);

  const counts = useMemo(() => ({
    total: requests.length,
    pending: requests.filter(r => r.status === 'PENDING').length,
    inProgress: requests.filter(r => r.status === 'IN_PROGRESS').length,
    completed: requests.filter(r => r.status === 'COMPLETED').length,
  }), [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter(req => {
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
  }, [requests, statusFilter, searchQuery]);

  const isMedicines = mode === 'medicines';
  const accent = isMedicines ? '#0D9488' : '#EA580C';
  const badgeBg = isMedicines ? '#F0FDFA' : '#FFF7ED';
  const badgeColor = isMedicines ? '#0F766E' : '#C2410C';
  const badgeBorder = isMedicines ? '#99F6E4' : '#FED7AA';
  const HeaderIcon = isMedicines ? Pill : Scissors;

  return (
    <div className="page-container" style={{ maxWidth: 1380, margin: '0 auto', paddingBottom: 60 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
            <span style={{
              background: badgeBg, color: badgeColor, border: `1px solid ${badgeBorder}`,
              borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 800,
              textTransform: 'uppercase', letterSpacing: '0.05em'
            }}>
              {isMedicines ? 'Pharmacy Medicines Desk' : 'Medical Procedure Supplies Desk'}
            </span>
            <span style={{ fontSize: 12, color: '#64748B' }}>
              • Live Sync from Doctor Consultation (Tab 3: Prescriptions)
            </span>
          </div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <HeaderIcon size={26} color={accent} />{' '}
            {isMedicines ? 'Medicines Requests' : 'Procedure Supplies Requests'}
          </h1>
          <p className="page-subtitle">
            {isMedicines
              ? 'Live medication prescriptions placed by doctors in Consultation Tab 3 (Medicines). Pack, dispense, and confirm delivery.'
              : 'Live procedure consumables and sterile supplies requested by doctors in Consultation Tab 3 (Procedure Supplies). Prepare tray items and confirm issue.'}
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {isMedicines ? (
            <Link
              href="/medical/procedure-supplies"
              className="btn btn-outline btn-sm"
              style={{ fontWeight: 700, textDecoration: 'none' }}
            >
              <Scissors size={14} /> View Procedure Supplies →
            </Link>
          ) : (
            <Link
              href="/medical/medicines-requests"
              className="btn btn-outline btn-sm"
              style={{ fontWeight: 700, textDecoration: 'none' }}
            >
              <Pill size={14} /> View Medicines Requests →
            </Link>
          )}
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
        <div className="stat-card" style={{ borderLeft: `4px solid ${accent}` }}>
          <div className="stat-label">{isMedicines ? 'Pending Medicines' : 'Pending Supply Orders'}</div>
          <div className="stat-value" style={{ color: accent }}>{counts.pending}</div>
          <div className="stat-meta">{counts.total} total requests</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #0284C7' }}>
          <div className="stat-label">{isMedicines ? 'Packing / Preparing' : 'Preparing Tray'}</div>
          <div className="stat-value" style={{ color: '#0284C7' }}>{counts.inProgress}</div>
          <div className="stat-meta">Currently being fulfilled</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #059669' }}>
          <div className="stat-label">{isMedicines ? 'Dispensed' : 'Issued / Delivered'}</div>
          <div className="stat-value" style={{ color: '#059669' }}>{counts.completed}</div>
          <div className="stat-meta">{isMedicines ? 'Handed over to patient' : 'Delivered to procedure room'}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card no-print" style={{ marginBottom: 18 }}>
        <div className="card-body" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: badgeColor, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <HeaderIcon size={16} />{' '}
            {isMedicines ? `Active Medicine Requests (${filteredRequests.length})` : `Active Procedure Supply Requests (${filteredRequests.length})`}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', minWidth: 240 }}>
              <Search size={14} color="#64748B" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                className="form-input"
                placeholder={isMedicines ? 'Search patient, case, medicine...' : 'Search patient, case, supply item...'}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 32, height: 34, fontSize: 12.5 }}
              />
            </div>

            <select
              className="form-select"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              style={{ height: 34, fontSize: 12, fontWeight: 700, minWidth: 140 }}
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
              {isMedicines ? 'No medicines requests yet' : 'No procedure supplies requests yet'}
            </div>
            <div style={{ fontSize: 12.5 }}>
              {isMedicines
                ? 'When a doctor prescribes Medicines in Consultation Tab 3, the request will appear here automatically.'
                : 'When a doctor adds Procedure Supplies in Consultation Tab 3, the request will appear here automatically.'}
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredRequests.map(req => {
            const isCompleted = req.status === 'COMPLETED';
            const isInProgress = req.status === 'IN_PROGRESS';

            return (
              <div
                key={req.id}
                className="card"
                style={{
                  borderLeft: `5px solid ${isCompleted ? '#10B981' : accent}`,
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
                      background: badgeBg,
                      color: badgeColor,
                      border: `1px solid ${badgeBorder}`,
                      padding: '3px 10px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5
                    }}>
                      <HeaderIcon size={13} /> {isMedicines ? 'Medicines' : 'Procedure Supplies'}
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
                      {isCompleted ? (isMedicines ? '✓ Dispensed' : '✓ Issued') : isInProgress ? 'In Progress' : 'Pending'}
                    </span>
                  </div>
                </div>

                <div className="card-body" style={{ padding: '14px 18px' }}>
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0F172A' }}>{req.title}</div>
                    {req.subtitle && <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>{req.subtitle}</div>}
                  </div>

                  {/* Items Table */}
                  <div style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                      <thead>
                        <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                          <th style={{ padding: '7px 12px', width: 36 }}>#</th>
                          <th style={{ padding: '7px 12px' }}>{isMedicines ? 'Medicine Name' : 'Supply / Consumable Name'}</th>
                          <th style={{ padding: '7px 12px' }}>Code / Qty</th>
                          <th style={{ padding: '7px 12px' }}>{isMedicines ? 'Dosage • Frequency • Instructions' : 'Category • Details'}</th>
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

                  {/* Medical / Pharmacy Action Bar */}
                  <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      {isMedicines && req.rawPharmacyRxId && (
                        <Link
                          href={`/medical/dispensing/${encodeURIComponent(req.caseId)}`}
                          style={{ fontSize: 12, fontWeight: 700, color: '#0D9488', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          Open Dispensing POS <ArrowRight size={12} />
                        </Link>
                      )}
                      <Link
                        href="/medical/stock"
                        style={{ fontSize: 12, fontWeight: 700, color: '#475569', textDecoration: 'none' }}
                      >
                        Check Stock Inventory →
                      </Link>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!isCompleted && !isInProgress && (
                        <button
                          type="button"
                          onClick={() => setRequestStatus(req, 'IN_PROGRESS')}
                          className="btn btn-outline btn-sm"
                          style={{ borderColor: '#0284C7', color: '#0369A1', fontWeight: 700 }}
                        >
                          <Clock size={13} /> {isMedicines ? 'Packing Medicines' : 'Preparing Supplies'}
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
                          {isMedicines ? 'Mark Dispensed ✓' : 'Mark Supplies Issued ✓'}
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
