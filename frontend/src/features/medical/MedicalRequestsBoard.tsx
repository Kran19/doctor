'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ClipboardList, Pill, Scissors, Search, CheckCircle2, Clock, Stethoscope,
  RefreshCw, Printer, PackageCheck
} from 'lucide-react';
import {
  useConsultationStore,
  usePharmacyStore,
  useQueueStore,
  usePatientStore,
  useUIStore,
  CURRENT_TAB_ID,
  type PharmacyPatientRequest,
  type PharmacyRequestMedicineItem,
  type PharmacyRequestSupplyItem,
} from '@/store';
import { pharmacyApi } from '@/services/apiClient';
import { syncBillAfterPharmacyCompletion } from '@/store/workflow';

type RequestStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

const STATUS_STORAGE_KEY = 'medflow_medical_request_statuses_v2';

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

function formatDateTime(raw?: string) {
  if (!raw) return '';
  const ts = Date.parse(raw);
  if (isNaN(ts)) return raw;
  const d = new Date(ts);
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} · ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
}

export default function MedicalRequestsBoard() {
  const { sessions: consultationSessions, activeSession } = useConsultationStore();
  const {
    pharmacyRequests,
    prescriptions: pharmacyPrescriptions,
    upsertPharmacyRequest,
    updatePharmacyRequestStatus,
    mergePharmacyRequests,
  } = usePharmacyStore();
  const { queue } = useQueueStore();
  const { patients } = usePatientStore();
  const { addNotification } = useUIStore();

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'MEDICINES' | 'SUPPLIES'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [localStatuses, setLocalStatuses] = useState<Record<string, RequestStatus>>({});
  const [syncTick, setSyncTick] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchRemoteRequests = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await pharmacyApi.getRequests();
      if (res?.success && Array.isArray(res.data)) {
        mergePharmacyRequests(res.data);
      }
    } catch {
      // Fallback gracefully to local Zustand / cross-tab cache
    } finally {
      setIsRefreshing(false);
    }
  }, [mergePharmacyRequests]);

  useEffect(() => {
    setLocalStatuses(loadSavedStatuses());
    fetchRemoteRequests();
  }, [fetchRemoteRequests]);

  // Real-time cross-tab listener so doctor finalizations appear immediately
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
            fetchRemoteRequests();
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
  }, [fetchRemoteRequests]);

  // Merge unified patient requests across backend pharmacyRequests + active consultation sessions + legacy prescriptions
  const requests = useMemo<PharmacyPatientRequest[]>(() => {
    const byCase = new Map<string, PharmacyPatientRequest>();

    const lookupPatient = (pId?: string, caseNo?: string) => {
      const p = pId ? patients.find(x => x.id === pId) : undefined;
      const q = caseNo ? queue.find(x => x.caseNumber === caseNo) : undefined;
      return {
        name: p ? `${p.firstName} ${p.lastName}`.trim() : (q?.patientName || 'Patient'),
        mrd: p?.mrdNumber || '—',
        doctor: q?.doctorName || 'Dr. Raj Valaki',
      };
    };

    // 1. Persisted / finalized unified requests (highest priority — PostgreSQL + Store)
    (pharmacyRequests || []).forEach(req => {
      if (!req?.caseId) return;
      const meds = Array.isArray(req.medicines) ? req.medicines : [];
      const supplies = Array.isArray(req.procedureSupplies) ? req.procedureSupplies : [];
      if (meds.length === 0 && supplies.length === 0) return;

      const patInfo = lookupPatient(req.patientId, req.caseId);
      const key = req.caseId.toLowerCase();
      byCase.set(key, {
        ...req,
        patientName: req.patientName || patInfo.name,
        mrdNumber: req.mrdNumber && req.mrdNumber !== '—' ? req.mrdNumber : patInfo.mrd,
        doctorName: req.doctorName || patInfo.doctor,
        medicines: meds,
        procedureSupplies: supplies,
        status: localStatuses[key] || req.status || 'PENDING',
      });
    });

    // 2. Local consultation sessions (live Tab 3 Medicines & Procedure Supplies)
    const sessionMap = new Map<string, any>();
    Object.values(consultationSessions || {}).forEach(s => {
      if (s?.caseId) sessionMap.set(s.caseId, s);
    });
    if (activeSession?.caseId) {
      sessionMap.set(activeSession.caseId, activeSession);
    }

    sessionMap.forEach((sess, cId) => {
      const rxs = Array.isArray(sess.prescriptions) ? sess.prescriptions : [];
      const sups = Array.isArray(sess.procedurePrescriptions) ? sess.procedurePrescriptions : [];
      if (rxs.length === 0 && sups.length === 0) return;

      const key = cId.toLowerCase();
      const existing = byCase.get(key);
      const patInfo = lookupPatient(sess.patientId, cId);

      const mappedMeds: PharmacyRequestMedicineItem[] = rxs.map((rx: any, idx: number) => ({
        id: rx.id || `med-${cId}-${idx + 1}`,
        drugName: rx.brandName || rx.drugName || rx.generic || 'Medicine',
        genericName: rx.generic || '',
        brandName: rx.brandName || rx.drugName || '',
        manufacturer: rx.manufacturer || rx.company || '',
        dosage: rx.dosage || rx.dose || '',
        frequency: rx.frequency || rx.freq || '',
        duration: rx.durationDays ? `${rx.durationDays}d` : (rx.day || ''),
        quantity: rx.totalQty || 1,
        instructions: rx.instructions || rx.note || '',
        batchNo: rx.slotNo || rx.price || '',
      }));

      const mappedSupplies: PharmacyRequestSupplyItem[] = sups.map((sup: any, idx: number) => ({
        id: sup.id || `sup-${cId}-${idx + 1}`,
        name: sup.itemName || sup.name || 'Procedure Supply',
        code: sup.idCode || sup.code || '',
        category: sup.category || '',
        quantity: Number(sup.quantity) || 1,
        unit: sup.unit || 'Nos',
        notes: sup.instructions || sup.notes || '',
      }));

      if (existing) {
        byCase.set(key, {
          ...existing,
          medicines: existing.medicines.length > 0 ? existing.medicines : mappedMeds,
          procedureSupplies: existing.procedureSupplies.length > 0 ? existing.procedureSupplies : mappedSupplies,
        });
      } else {
        const matchedPharm = (pharmacyPrescriptions || []).find(p => p.caseId?.toLowerCase() === key);
        const derivedStatus: RequestStatus =
          matchedPharm?.status === 'DISPENSED'
            ? 'COMPLETED'
            : matchedPharm?.status === 'IN_PROGRESS'
              ? 'IN_PROGRESS'
              : 'PENDING';

        byCase.set(key, {
          id: `preq-${cId}`,
          caseId: cId,
          patientId: sess.patientId || '',
          patientName: sess.patientName || patInfo.name,
          mrdNumber: sess.mrdNumber || patInfo.mrd,
          doctorName: sess.doctorName || patInfo.doctor,
          medicines: mappedMeds,
          procedureSupplies: mappedSupplies,
          status: localStatuses[key] || derivedStatus,
          requestedAt: sess.startTime || new Date().toISOString(),
        });
      }
    });

    // 3. Legacy pharmacyPrescriptions not already covered
    (pharmacyPrescriptions || []).forEach(prx => {
      if (!prx?.caseId || !prx.items || prx.items.length === 0) return;
      const key = prx.caseId.toLowerCase();
      if (byCase.has(key)) return;

      const derivedStatus: RequestStatus =
        prx.status === 'DISPENSED'
          ? 'COMPLETED'
          : prx.status === 'IN_PROGRESS'
            ? 'IN_PROGRESS'
            : 'PENDING';

      byCase.set(key, {
        id: prx.id,
        caseId: prx.caseId,
        patientId: prx.patientId || '',
        patientName: prx.patientName || 'Patient',
        mrdNumber: prx.mrdNumber || '—',
        doctorName: prx.doctorName || 'Dr. Raj Valaki',
        medicines: prx.items.map((it, idx) => ({
          id: it.id || `prx-${idx}`,
          drugName: it.drugName,
          dosage: it.dosage,
          frequency: it.frequency,
          duration: it.durationDays ? `${it.durationDays}d` : '',
          quantity: it.prescribedQty || 1,
          instructions: it.instructions,
        })),
        procedureSupplies: [],
        status: localStatuses[key] || derivedStatus,
        requestedAt: prx.consultationDate || new Date().toISOString(),
      });
    });

    return Array.from(byCase.values()).sort((a, b) => {
      const aDone = a.status === 'COMPLETED' ? 1 : 0;
      const bDone = b.status === 'COMPLETED' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const ta = Date.parse(a.updatedAt || a.requestedAt || '') || 0;
      const tb = Date.parse(b.updatedAt || b.requestedAt || '') || 0;
      return tb - ta;
    });
  }, [pharmacyRequests, consultationSessions, activeSession, pharmacyPrescriptions, queue, patients, localStatuses, syncTick]);

  const handleSetStatus = (req: PharmacyPatientRequest, nextStatus: RequestStatus) => {
    if (req.status === 'COMPLETED') return;
    const key = req.caseId.toLowerCase();
    const updatedMap = { ...localStatuses, [key]: nextStatus };
    setLocalStatuses(updatedMap);
    saveStatuses(updatedMap);

    // Ensure record exists in unified store + PostgreSQL and update status
    const existsInStore = (pharmacyRequests || []).some(r => r.caseId.toLowerCase() === key);
    if (!existsInStore) {
      const payload: PharmacyPatientRequest = { ...req, status: nextStatus, updatedAt: new Date().toISOString() };
      upsertPharmacyRequest(payload);
      pharmacyApi.upsertRequest(payload).catch(() => {});
    } else {
      updatePharmacyRequestStatus(req.caseId, nextStatus);
      const fallbackPayload: PharmacyPatientRequest = { ...req, status: nextStatus, updatedAt: new Date().toISOString() };
      pharmacyApi.updateRequestStatus(req.caseId, nextStatus)
        .then(res => {
          if (!res?.data) {
            pharmacyApi.upsertRequest(fallbackPayload).catch(() => {});
          }
        })
        .catch(() => {
          pharmacyApi.upsertRequest(fallbackPayload).catch(() => {});
        });
    }

    // Keep legacy prescription status aligned if present
    usePharmacyStore.setState(s => ({
      prescriptions: (s.prescriptions || []).map(p =>
        p.caseId.toLowerCase() === key
          ? {
              ...p,
              status: nextStatus === 'COMPLETED' ? 'DISPENSED' : nextStatus === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'PHARMACY_PENDING',
            }
          : p
      ),
    }));

    // Once Pharmacy marks Completed, recalculate & push updated bill (including Medicines & Procedure Supplies) to Receptionist Billing
    if (nextStatus === 'COMPLETED') {
      try {
        syncBillAfterPharmacyCompletion(req.caseId);
      } catch {}
    }

    addNotification({
      type: nextStatus === 'COMPLETED' ? 'success' : 'info',
      message: nextStatus === 'COMPLETED'
        ? `Request for ${req.patientName} (${req.caseId}) marked Completed ✓ and added to Receptionist Billing.`
        : `Request for ${req.patientName} (${req.caseId}) marked ${nextStatus === 'IN_PROGRESS' ? 'In Progress' : 'Pending'}.`,
    });
  };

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
      if (typeFilter === 'MEDICINES' && req.medicines.length === 0) return false;
      if (typeFilter === 'SUPPLIES' && req.procedureSupplies.length === 0) return false;

      if (q) {
        const hitHeader =
          req.patientName.toLowerCase().includes(q) ||
          req.mrdNumber.toLowerCase().includes(q) ||
          req.caseId.toLowerCase().includes(q) ||
          req.doctorName.toLowerCase().includes(q);
        const hitMed = req.medicines.some(
          m => m.drugName.toLowerCase().includes(q) || (m.genericName || '').toLowerCase().includes(q)
        );
        const hitSup = req.procedureSupplies.some(
          s => s.name.toLowerCase().includes(q) || (s.code || '').toLowerCase().includes(q)
        );
        return hitHeader || hitMed || hitSup;
      }
      return true;
    });
  }, [requests, statusFilter, typeFilter, searchQuery]);

  return (
    <div className="page-container" style={{ maxWidth: 1320, margin: '0 auto', paddingBottom: 56 }}>
      {/* Clean Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#0F172A', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 9 }}>
            <ClipboardList size={22} color="#059669" /> Requests
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748B' }}>
            Patient medicines and procedure supplies requests sent from doctor consultations.
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => {
              setSyncTick(Date.now());
              fetchRemoteRequests();
            }}
            style={{
              height: 36, padding: '0 13px', borderRadius: 8, border: '1px solid #CBD5E1',
              background: '#FFFFFF', color: '#0F172A', fontSize: 12.5, fontWeight: 700,
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6
            }}
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              height: 36, padding: '0 13px', borderRadius: 8, border: '1px solid #CBD5E1',
              background: '#FFFFFF', color: '#0F172A', fontSize: 12.5, fontWeight: 700,
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6
            }}
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      {/* Compact KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 18 }}>
        {[
          { label: 'Pending Requests', value: counts.pending, color: '#D97706', bg: '#FFFBEB', Icon: Clock },
          { label: 'In Progress', value: counts.inProgress, color: '#0284C7', bg: '#F0F9FF', Icon: PackageCheck },
          { label: 'Completed', value: counts.completed, color: '#059669', bg: '#ECFDF5', Icon: CheckCircle2 },
          { label: 'Total Requests', value: counts.total, color: '#0F172A', bg: '#F1F5F9', Icon: ClipboardList },
        ].map(({ label, value, color, bg, Icon }) => (
          <div
            key={label}
            style={{
              background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12,
              padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)'
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#0F172A', marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
            </div>
            <div style={{ width: 36, height: 36, borderRadius: 9, background: bg, color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon size={18} />
            </div>
          </div>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div
        className="no-print"
        style={{
          background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12,
          padding: '12px 16px', marginBottom: 18,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {([
            { id: 'ALL', label: `All (${counts.total})` },
            { id: 'PENDING', label: `Pending (${counts.pending + counts.inProgress})` },
            { id: 'COMPLETED', label: `Completed (${counts.completed})` },
          ] as const).map(tab => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  padding: '6px 12px', fontSize: 12, fontWeight: 700, borderRadius: 8, cursor: 'pointer',
                  border: active ? '1px solid #0F172A' : '1px solid #E2E8F0',
                  background: active ? '#0F172A' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#475569'
                }}
              >
                {tab.label}
              </button>
            );
          })}

          <span style={{ width: 1, height: 20, background: '#E2E8F0', margin: '0 4px' }} />

          {([
            { id: 'ALL', label: 'All Types' },
            { id: 'MEDICINES', label: 'Medicines' },
            { id: 'SUPPLIES', label: 'Procedure Supplies' },
          ] as const).map(ft => {
            const active = typeFilter === ft.id;
            return (
              <button
                key={ft.id}
                type="button"
                onClick={() => setTypeFilter(ft.id)}
                style={{
                  padding: '6px 11px', fontSize: 12, fontWeight: 700, borderRadius: 8, cursor: 'pointer',
                  border: active ? '1px solid #059669' : '1px solid #E2E8F0',
                  background: active ? '#ECFDF5' : '#FFFFFF',
                  color: active ? '#047857' : '#64748B'
                }}
              >
                {ft.label}
              </button>
            );
          })}
        </div>

        <div style={{ position: 'relative', width: 280, maxWidth: '100%' }}>
          <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search patient, case, medicine, supply..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ width: '100%', paddingLeft: 32, height: 35, fontSize: 12.5, borderRadius: 8 }}
          />
        </div>
      </div>

      {/* Patient Requests Feed */}
      {filteredRequests.length === 0 ? (
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 14, padding: '52px 24px', textAlign: 'center', color: '#64748B' }}>
          <PackageCheck size={36} color="#CBD5E1" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontSize: 15, fontWeight: 800, color: '#0F172A' }}>No pharmacy requests found</div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>
            When a doctor finalizes a consultation with Medicines or Procedure Supplies, the patient&apos;s request appears here automatically.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredRequests.map(req => {
            const isCompleted = req.status === 'COMPLETED';
            const isInProgress = req.status === 'IN_PROGRESS';
            const medsCount = req.medicines.length;
            const suppliesCount = req.procedureSupplies.length;

            return (
              <section
                key={req.caseId}
                data-testid={`pharmacy-request-card-${req.caseId}`}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderLeft: `4px solid ${isCompleted ? '#059669' : isInProgress ? '#0284C7' : '#EA580C'}`,
                  borderRadius: 14,
                  overflow: 'hidden',
                  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
                }}
              >
                {/* Patient Identity & Status Header */}
                <div style={{
                  padding: '14px 18px',
                  background: isCompleted ? '#F0FDF4' : '#FAFBFC',
                  borderBottom: '1px solid #E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: 10,
                      background: isCompleted ? '#DCFCE7' : '#ECFDF5',
                      border: `1px solid ${isCompleted ? '#86EFAC' : '#A7F3D0'}`,
                      color: '#047857',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 900, fontSize: 15, flexShrink: 0
                    }}>
                      {(req.patientName || 'P').charAt(0).toUpperCase()}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 15.5, color: '#0F172A', fontWeight: 900 }}>{req.patientName}</strong>
                        <span style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 700, color: '#334155', background: '#F1F5F9', padding: '2px 7px', borderRadius: 5 }}>
                          {req.mrdNumber}
                        </span>
                        <span style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 700, color: '#0369A1', background: '#F0F9FF', border: '1px solid #BAE6FD', padding: '2px 7px', borderRadius: 5 }}>
                          {req.caseId}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 3, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#334155', fontWeight: 600 }}>
                          <Stethoscope size={12} color="#64748B" /> {req.doctorName}
                        </span>
                        {req.requestedAt && (
                          <>
                            <span style={{ color: '#CBD5E1' }}>•</span>
                            <span>{formatDateTime(req.requestedAt)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    {medsCount > 0 && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
                        background: '#F0FDFA', color: '#0F766E', border: '1px solid #99F6E4'
                      }}>
                        <Pill size={12} /> Medicines ({medsCount})
                      </span>
                    )}
                    {suppliesCount > 0 && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
                        background: '#FFF7ED', color: '#C2410C', border: '1px solid #FED7AA'
                      }}>
                        <Scissors size={12} /> Procedure Supplies ({suppliesCount})
                      </span>
                    )}
                    <span style={{
                      fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 999,
                      background: isCompleted ? '#DCFCE7' : isInProgress ? '#E0F2FE' : '#FEF3C7',
                      color: isCompleted ? '#15803D' : isInProgress ? '#0369A1' : '#92400E',
                      border: `1px solid ${isCompleted ? '#86EFAC' : isInProgress ? '#BAE6FD' : '#FDE68A'}`
                    }}>
                      {isCompleted ? 'Completed ✓' : isInProgress ? 'In Progress' : 'Pending'}
                    </span>
                  </div>
                </div>

                {/* Request Items Body */}
                <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Medicines Section */}
                  {medsCount > 0 && (
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: '#0F766E', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Pill size={13} /> Prescribed Medicines ({medsCount})
                      </div>
                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 9, overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11, textTransform: 'uppercase' }}>
                              <th style={{ padding: '8px 12px', width: 36 }}>#</th>
                              <th style={{ padding: '8px 12px' }}>Medicine</th>
                              <th style={{ padding: '8px 12px' }}>Dosage / Schedule</th>
                              <th style={{ padding: '8px 12px', textAlign: 'center', width: 80 }}>Qty</th>
                              <th style={{ padding: '8px 12px' }}>Instructions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {req.medicines.map((med, idx) => (
                              <tr key={med.id || idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ padding: '9px 12px', color: '#64748B', fontWeight: 700 }}>{idx + 1}</td>
                                <td style={{ padding: '9px 12px' }}>
                                  <div style={{ fontWeight: 800, color: '#0F172A' }}>{med.drugName}</div>
                                  {(med.genericName && med.genericName !== med.drugName) && (
                                    <div style={{ fontSize: 11, color: '#64748B' }}>{med.genericName}</div>
                                  )}
                                </td>
                                <td style={{ padding: '9px 12px', color: '#334155', fontWeight: 600 }}>
                                  {[med.dosage, med.frequency, med.duration].filter(Boolean).join(' • ') || '—'}
                                </td>
                                <td style={{ padding: '9px 12px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 800, color: '#0F172A' }}>
                                  {med.quantity || 1}
                                </td>
                                <td style={{ padding: '9px 12px', color: '#475569' }}>{med.instructions || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Procedure Supplies Section */}
                  {suppliesCount > 0 && (
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: '#C2410C', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Scissors size={13} /> Procedure Supplies ({suppliesCount})
                      </div>
                      <div style={{ border: '1px solid #E2E8F0', borderRadius: 9, overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                          <thead>
                            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11, textTransform: 'uppercase' }}>
                              <th style={{ padding: '8px 12px', width: 36 }}>#</th>
                              <th style={{ padding: '8px 12px' }}>Supply / Instrument</th>
                              <th style={{ padding: '8px 12px', width: 140 }}>Code / ID</th>
                              <th style={{ padding: '8px 12px', textAlign: 'center', width: 95 }}>Qty</th>
                              <th style={{ padding: '8px 12px' }}>Notes</th>
                            </tr>
                          </thead>
                          <tbody>
                            {req.procedureSupplies.map((sup, idx) => (
                              <tr key={sup.id || idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                <td style={{ padding: '9px 12px', color: '#64748B', fontWeight: 700 }}>{idx + 1}</td>
                                <td style={{ padding: '9px 12px', fontWeight: 800, color: '#0F172A' }}>{sup.name}</td>
                                <td style={{ padding: '9px 12px', fontFamily: 'monospace', fontWeight: 700, color: '#0369A1' }}>{sup.code || '—'}</td>
                                <td style={{ padding: '9px 12px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 800, color: '#0F172A' }}>
                                  {sup.quantity || 1} {sup.unit || 'Nos'}
                                </td>
                                <td style={{ padding: '9px 12px', color: '#475569' }}>{[sup.category, sup.notes].filter(Boolean).join(' • ') || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
                    <Link
                      href="/medical/stock"
                      style={{ fontSize: 12, fontWeight: 700, color: '#475569', textDecoration: 'none' }}
                    >
                      Check Stock Inventory →
                    </Link>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!isCompleted && !isInProgress && (
                        <button
                          type="button"
                          onClick={() => handleSetStatus(req, 'IN_PROGRESS')}
                          style={{
                            padding: '7px 13px', borderRadius: 8, border: '1px solid #0284C7',
                            background: '#FFFFFF', color: '#0369A1', fontSize: 12.5, fontWeight: 700,
                            cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5
                          }}
                        >
                          <Clock size={13} /> Start Preparing
                        </button>
                      )}
                      {!isCompleted ? (
                        <button
                          type="button"
                          onClick={() => handleSetStatus(req, 'COMPLETED')}
                          style={{
                            padding: '7px 14px', borderRadius: 8, border: 'none',
                            background: '#059669', color: '#FFFFFF', fontSize: 12.5, fontWeight: 800,
                            cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5
                          }}
                        >
                          <CheckCircle2 size={14} /> Mark Completed ✓
                        </button>
                      ) : (
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          fontSize: 12, fontWeight: 800, color: '#15803D',
                          background: '#DCFCE7', border: '1px solid #86EFAC',
                          padding: '6px 12px', borderRadius: 8
                        }}>
                          <CheckCircle2 size={14} /> Fulfilled
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
