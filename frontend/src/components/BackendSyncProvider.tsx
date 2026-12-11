'use client';

import { useEffect, useRef } from 'react';
import { patientApi, queueApi, billingApi, appointmentApi, pharmacyApi, getWebSocketUrl } from '@/services/apiClient';
import {
  usePatientStore,
  useQueueStore,
  useBillingStore,
  useAppointmentStore,
  useInventoryStore,
  usePharmacyStore,
  useDoctorStore,
  type Patient,
  type QueueEntry,
  type BillRecord,
  type Appointment,
  type DrugInventoryItem,
  type SSEEvent,
} from '@/store';

const FALLBACK_POLL_DISCONNECTED_MS = 4000;
const RECONCILE_POLL_CONNECTED_MS = 30000;

export function BackendSyncProvider({ children }: { children: React.ReactNode }) {
  const inFlightRef = useRef(false);
  const pendingResyncRef = useRef(false);
  const pendingFullRef = useRef(false);
  const initialSyncedRef = useRef(false);
  const prevStatusByCaseRef = useRef<Map<string, string>>(new Map());
  const wsConnectedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let reconnectAttempt = 0;

    const setWsStatus = (status: 'connected' | 'reconnecting' | 'disconnected') => {
      wsConnectedRef.current = status === 'connected';
      if (typeof window !== 'undefined') {
        (window as any).__MEDFLOW_WS_STATUS__ = status;
        window.dispatchEvent(new CustomEvent('medflow-ws-status', { detail: { status } }));
      }
    };

    async function syncFromBackend(fullSync = false) {
      if (cancelled) return;
      if (inFlightRef.current) {
        pendingResyncRef.current = true;
        if (fullSync) pendingFullRef.current = true;
        return;
      }
      inFlightRef.current = true;

      try {
        const isFirstRun = !initialSyncedRef.current;
        const shouldSyncCatalogs = isFirstRun || fullSync;

        const patientNameById = new Map<string, string>();
        const patientFocById = new Map<string, boolean>();
        for (const p of usePatientStore.getState().patients || []) {
          const full = `${p.firstName || ''} ${p.lastName || ''}`.trim();
          if (p.id && full) patientNameById.set(p.id, full);
          if (p.id && p.isFoc) patientFocById.set(p.id, true);
        }

        const [patRes, qRes, billRes, pharmReqRes, pharmRes, apptRes, docsRes, queueOrderRes] = await Promise.all([
          patientApi.getAll().catch(() => null),
          queueApi.getAll().catch(() => null),
          billingApi.getAll().catch(() => null),
          pharmacyApi.getRequests().catch(() => null),
          shouldSyncCatalogs ? pharmacyApi.getInventory().catch(() => null) : Promise.resolve(null),
          shouldSyncCatalogs ? appointmentApi.getAll().catch(() => null) : Promise.resolve(null),
          shouldSyncCatalogs ? fetch('/api/doctors', { cache: 'no-store' }).then(r => r.json()).catch(() => null) : Promise.resolve(null),
          shouldSyncCatalogs ? fetch('/api/queue-order', { cache: 'no-store' }).then(r => r.json()).catch(() => null) : Promise.resolve(null),
        ]);

        if (cancelled) return;

        // 1. Sync Patients (non-destructive merge)
        if (patRes && patRes.success && Array.isArray(patRes.data)) {
          const mappedPatients: Patient[] = patRes.data.map((p: any) => {
            const fullName = (p.name || `${p.first_name || p.firstName || ''} ${p.last_name || p.lastName || ''}`).trim();
            const parts = fullName.split(/\s+/);
            const firstName = p.firstName || p.first_name || parts[0] || 'Patient';
            const lastName = p.lastName ?? p.last_name ?? (parts.length > 1 ? parts.slice(1).join(' ') : '');
            if (p.id && fullName) patientNameById.set(p.id, fullName);
            const remoteFoc = Boolean(p.isFoc || p.is_foc);
            if (p.id) patientFocById.set(p.id, remoteFoc);
            return {
              id: p.id,
              mrdNumber: p.mrdNumber || p.mrd_number || `MRD-${p.id}`,
              firstName,
              middleName: p.middleName || p.middle_name || '',
              lastName,
              mobile: p.mobile || p.phone || '',
              age: p.age !== undefined && p.age !== null && Number.isFinite(Number(p.age)) ? Number(p.age) : 0,
              ageMonths: Number(p.ageMonths) || 0,
              ageDays: Number(p.ageDays) || 0,
              gender: (p.gender === 'M' || p.gender === 'F' || p.gender === 'Other') ? p.gender : 'M',
              language: (p.language === 'Gujarati' || p.language === 'Hindi' || p.language === 'English') ? p.language : 'English',
              bloodGroup: p.bloodGroup || p.blood_group || '',
              maritalStatus: p.maritalStatus || p.marital_status || '',
              occupation: p.occupation || '',
              city: p.city || '',
              state: p.state || '',
              pincode: p.pincode || '',
              address: p.address || '',
              email: p.email || '',
              emergencyContact: p.emergencyContact || p.emergency_contact_phone || p.emergency_contact_name || '',
              allergies: Array.isArray(p.allergies) ? p.allergies.join(', ') : (p.allergies || ''),
              tags: Array.isArray(p.tags) ? p.tags : [],
              specialNotes: Array.isArray(p.specialNotes)
                ? p.specialNotes
                : (Array.isArray(p.special_notes) ? p.special_notes : []),
              isFoc: remoteFoc,
              createdAt: p.createdAt || p.created_at || new Date().toISOString().split('T')[0],
            };
          });

          usePatientStore.setState((state) => {
            const byId = new Map<string, Patient>();
            for (const p of mappedPatients) byId.set(p.id, p);
            for (const localP of state.patients || []) {
              if (!byId.has(localP.id)) {
                byId.set(localP.id, localP);
              } else {
                const remote = byId.get(localP.id)!;
                byId.set(localP.id, {
                  ...localP,
                  ...remote,
                  isFoc: Boolean(remote.isFoc),
                });
                patientFocById.set(localP.id, Boolean(remote.isFoc));
              }
            }
            const merged = Array.from(byId.values());
            let maxSeq = 0;
            for (const pt of merged) {
              const parts = String(pt.mrdNumber || '').split('-');
              if (parts.length >= 3) {
                const seq = parseInt(parts[2], 10);
                if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
              }
            }
            const year = new Date().getFullYear();
            return {
              ...state,
              patients: merged,
              searchResults: merged,
              nextMrd: `MRD-${year}-${String(maxSeq + 1).padStart(4, '0')}`,
            };
          });
        }

        // 2. Sync Billing Invoices BEFORE Queue events so Reception Payment Popup gets live totals immediately
        if (billRes && billRes.success && Array.isArray(billRes.data) && billRes.data.length > 0) {
          const mappedBills: BillRecord[] = billRes.data.map((inv: any) => {
            const payStatus = inv.payment_status || inv.status || 'PENDING';
            const netAmt = Number(inv.netAmount ?? inv.net_amount) || 0;
            const paidAmt = Number(inv.collectedAmount ?? inv.paid_amount ?? inv.paidAmount) || 0;
            const balAmt = Number(inv.balance ?? inv.balance_amount ?? inv.balanceAmount) || 0;
            return {
              id: inv.id,
              invoiceNumber: inv.invoiceNumber || inv.invoice_number || `INV-${inv.id}`,
              encounterId: inv.encounterId || inv.case_id || inv.caseId,
              patientId: inv.patientId || inv.patient_id || '',
              patientName: inv.patientName || inv.patient_name || patientNameById.get(inv.patient_id || '') || 'Patient',
              mrdNumber: inv.mrdNumber || inv.mrd_number || '',
              doctorName: inv.doctorName || inv.doctor_name || 'Dr. Raj Valaki',
              date: inv.date || (inv.invoice_date || inv.created_at || new Date().toISOString()).split('T')[0],
              netAmount: netAmt,
              collectedAmount: paidAmt,
              balance: balAmt,
              discountAmount: Number(inv.discountAmount ?? inv.discount_amount) || 0,
              status: payStatus,
              lifecycle: payStatus === 'PAID' ? 'FINALIZED' : 'DRAFT',
              paymentMode: inv.payment_mode || inv.paymentMode || 'CASH',
              items: Array.isArray(inv.items)
                ? inv.items.map((it: any, idx: number) => ({
                    id: it.id || `item-${idx}`,
                    sourceType: it.sourceType || it.source_type,
                    name: it.name || it.description || 'Service',
                    unitPrice: Number(it.unitPrice ?? it.unit_price) || 0,
                    quantity: Number(it.quantity) || 1,
                    discount: Number(it.discount) || 0,
                    total: Number(it.total) || 0,
                  }))
                : [],
              notes: inv.notes || '',
            };
          });

          useBillingStore.setState((state) => {
            const byKey = new Map<string, BillRecord>();
            for (const b of mappedBills) {
              byKey.set(b.id, b);
            }
            for (const localB of state.bills || []) {
              const existing = byKey.get(localB.id);
              if (!existing) {
                const dupByCase = localB.encounterId
                  ? Array.from(byKey.values()).find(x => x.encounterId && x.encounterId === localB.encounterId)
                  : undefined;
                if (!dupByCase) {
                  byKey.set(localB.id, localB);
                } else {
                  const remoteIsPaid = dupByCase.status === 'PAID' || dupByCase.lifecycle === 'FINALIZED';
                  const localIsPaid = localB.status === 'PAID' || localB.lifecycle === 'FINALIZED';
                  if (remoteIsPaid && !localIsPaid) {
                    byKey.set(dupByCase.id, { ...localB, ...dupByCase, id: dupByCase.id });
                  } else if (localIsPaid && !remoteIsPaid) {
                    byKey.set(dupByCase.id, { ...dupByCase, ...localB });
                  } else {
                    byKey.set(dupByCase.id, {
                      ...localB,
                      ...dupByCase,
                      items: (dupByCase.items && dupByCase.items.length >= (localB.items?.length || 0))
                        ? dupByCase.items
                        : localB.items,
                    });
                  }
                }
              } else {
                const remoteIsPaid = existing.status === 'PAID' || existing.lifecycle === 'FINALIZED';
                const localIsPaid = localB.status === 'PAID' || localB.lifecycle === 'FINALIZED';
                byKey.set(localB.id, {
                  ...localB,
                  ...existing,
                  ...(localIsPaid && !remoteIsPaid ? localB : {}),
                  items: (existing.items && existing.items.length >= (localB.items?.length || 0))
                    ? existing.items
                    : localB.items,
                });
              }
            }
            return {
              ...state,
              bills: Array.from(byKey.values()),
            };
          });
        }

        // 3. Sync OPD Queue + Emit Real-Time Handover & Calling Events
        if (qRes && qRes.success && Array.isArray(qRes.data)) {
          let detectedEvent: SSEEvent | null = null;

          useQueueStore.setState((state) => {
            const localById = new Map<string, QueueEntry>();
            const localByCase = new Map<string, QueueEntry>();
            for (const lq of state.queue || []) {
              if (lq.id) localById.set(lq.id, lq);
              if (lq.caseNumber) localByCase.set(lq.caseNumber, lq);
            }

            const mergedByKey = new Map<string, QueueEntry>();
            const mappedQueue: QueueEntry[] = qRes.data.map((item: any) => {
              const tokenDisplay = item.tokenDisplay || item.token_number || item.tokenNumber || `T-${String(item.id || '').slice(-3)}`;
              const caseNumber = item.caseNumber || item.case_id || item.caseId || `${tokenDisplay}-${item.id}`;
              const existing = localById.get(item.id) || localByCase.get(caseNumber);
              const rawTime = item.checkInTime || item.check_in_time;
              const formattedTime = rawTime && !isNaN(Date.parse(rawTime))
                ? new Date(rawTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                : (rawTime || existing?.checkInTime || 'Walk-in');
              const pid = item.patientId || item.patient_id || existing?.patientId || '';
              const resolvedName =
                item.patientName ||
                item.patient_name ||
                item.patient?.name ||
                existing?.patientName ||
                patientNameById.get(pid) ||
                'Patient';

              const nextStatus = (item.status || existing?.status || 'WAITING') as QueueEntry['status'];
              const prevKnownStatus = prevStatusByCaseRef.current.get(caseNumber) ?? existing?.status;

              if (!isFirstRun && prevKnownStatus !== nextStatus) {
                if (nextStatus === 'BILLING_PENDING') {
                  detectedEvent = {
                    type: 'SESSION_ENDED',
                    id: item.id,
                    caseId: caseNumber,
                    token: tokenDisplay,
                    patientName: resolvedName,
                    doctorId: item.doctorId || item.doctor_id || existing?.doctorId,
                    doctorName: item.doctorName || item.doctor_name || existing?.doctorName || 'Dr. Raj Valaki',
                    status: 'BILLING_PENDING',
                    nextStage: 'BILLING',
                    timestamp: Date.now(),
                  };
                } else if (nextStatus === 'CALLING') {
                  detectedEvent = {
                    type: 'STATUS_CHANGED',
                    id: item.id,
                    caseId: caseNumber,
                    token: tokenDisplay,
                    patientName: resolvedName,
                    doctorId: item.doctorId || item.doctor_id || existing?.doctorId,
                    doctorName: item.doctorName || item.doctor_name || existing?.doctorName || 'Dr. Raj Valaki',
                    room: item.doctor_cabin || existing?.doctorName || 'Consultation Cabin',
                    status: 'CALLING',
                    timestamp: Date.now(),
                  };
                }
              }

              prevStatusByCaseRef.current.set(caseNumber, nextStatus);

              const derivedStage =
                nextStatus === 'BILLING_PENDING'
                  ? 'BILLING'
                  : nextStatus === 'COMPLETED'
                    ? 'COMPLETED'
                    : existing?.stage;

              return {
                ...(existing || {}),
                id: item.id,
                caseNumber,
                tokenDisplay,
                patientId: pid,
                patientName: resolvedName,
                doctorId: item.doctorId || item.doctor_id || existing?.doctorId || 'doc-1',
                doctorName: item.doctorName || item.doctor_name || existing?.doctorName || 'Dr. Raj Valaki',
                visitType: item.visitType || item.visit_type || existing?.visitType || 'Consultation',
                priority: item.priority || existing?.priority || 'NORMAL',
                appointmentTime: item.appointmentTime || existing?.appointmentTime || formattedTime,
                checkInTime: formattedTime,
                age: Number(item.patient?.age ?? item.age ?? existing?.age) || 30,
                gender: (item.patient?.gender || item.gender || existing?.gender || 'M') as any,
                city: item.patient?.city || item.city || existing?.city || 'Surat',
                billingStatus: nextStatus === 'COMPLETED'
                  ? 'PAID'
                  : (existing?.billingStatus === 'PAID'
                      ? 'PAID'
                      : (item.billingStatus || item.billing_status || existing?.billingStatus || 'PENDING')),
                isFoc: patientFocById.has(pid) ? Boolean(patientFocById.get(pid)) : Boolean(item.isFoc || existing?.isFoc),
                status: nextStatus,
                bookingChannel: item.bookingChannel || existing?.bookingChannel || 'WALK_IN',
                arrivalStatus: item.arrivalStatus || existing?.arrivalStatus || 'ARRIVED',
                vitalsRecorded: Boolean(existing?.vitalsRecorded || item.vitals_recorded || item.vitalsRecorded),
                complaintsRecorded: Boolean(existing?.complaintsRecorded || item.complaintsRecorded || item.complaints_recorded),
                complaintNotes: existing?.complaintNotes || item.triage_notes || item.complaintNotes || '',
                vitals: existing?.vitals,
                stage: derivedStage,
              };
            });

            for (const q of mappedQueue) {
              mergedByKey.set(q.caseNumber || q.id, q);
            }
            for (const localQ of state.queue || []) {
              const key = localQ.caseNumber || localQ.id;
              if (!mergedByKey.has(key)) {
                mergedByKey.set(key, localQ);
                if (localQ.caseNumber && !prevStatusByCaseRef.current.has(localQ.caseNumber)) {
                  prevStatusByCaseRef.current.set(localQ.caseNumber, localQ.status);
                }
              }
            }

            const serverOrder: string[] =
              queueOrderRes && queueOrderRes.success && Array.isArray(queueOrderRes.order) && queueOrderRes.order.length > 0
                ? queueOrderRes.order
                : (state.customOrderIds || []);
            const mergedList = Array.from(mergedByKey.values());
            const orderedQueue = serverOrder.length > 0
              ? (() => {
                  const rank = new Map<string, number>();
                  serverOrder.forEach((k, idx) => { if (!rank.has(k)) rank.set(k, idx); });
                  return [...mergedList].sort((a, b) => {
                    const ka = a.caseNumber || a.id;
                    const kb = b.caseNumber || b.id;
                    const ra = rank.has(ka) ? rank.get(ka)! : (rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER);
                    const rb = rank.has(kb) ? rank.get(kb)! : (rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER);
                    return ra - rb;
                  });
                })()
              : mergedList;

            return {
              ...state,
              queue: orderedQueue,
              customOrderIds: serverOrder,
              ...(detectedEvent ? { lastEvent: detectedEvent } : {}),
            };
          });
        }

        // 3b. Sync Unified Pharmacy Requests (Medicines + Procedure Supplies from Doctor Finalization)
        if (pharmReqRes && pharmReqRes.success && Array.isArray(pharmReqRes.data)) {
          usePharmacyStore.getState().mergePharmacyRequests(pharmReqRes.data);

          // Ensure unfinalized DRAFT bills exclude uncompleted pharmacy items and include newly completed ones
          const reqs = usePharmacyStore.getState().pharmacyRequests || [];
          const reqByCase = new Map<string, string>();
          reqs.forEach(r => {
            if (r?.caseId) reqByCase.set(r.caseId.toLowerCase(), r.status);
          });
          if (reqByCase.size > 0 || patientFocById.size > 0) {
            const { generateBill } = await import('@/store/workflow');
            const currentBills = useBillingStore.getState().bills || [];
            currentBills.forEach(b => {
              if (
                b.lifecycle !== 'FINALIZED' &&
                b.encounterId &&
                (reqByCase.has(b.encounterId.toLowerCase()) || (b.patientId && patientFocById.has(b.patientId)))
              ) {
                try {
                  generateBill(b.encounterId);
                } catch {}
              }
            });
          }
        }

        // 4. Sync Pharmacy Inventory
        if (pharmRes && pharmRes.success && Array.isArray(pharmRes.data) && pharmRes.data.length > 0) {
          const mappedInventory: DrugInventoryItem[] = pharmRes.data.map((item: any) => ({
            id: item.id,
            name: item.name || item.drug_name || 'Medicine',
            genericName: item.genericName || item.generic_name || item.drug_name || '',
            formulation: item.formulation || item.dosage_form || item.category || 'Tablet',
            stock: Number(item.stock ?? item.total_stock) || 0,
            reorderLevel: Number(item.reorderLevel ?? item.reorder_level) || 10,
            unitPrice: Number(item.unitPrice ?? item.selling_price) || 0,
            isActive: item.isActive !== undefined ? item.isActive : true,
          }));

          useInventoryStore.setState((state) => ({
            ...state,
            inventory: mappedInventory,
          }));
        }

        // 5. Sync Appointments
        if (apptRes && apptRes.success && Array.isArray(apptRes.data) && apptRes.data.length > 0) {
          const mappedAppointments: Appointment[] = apptRes.data.map((appt: any) => ({
            id: appt.id,
            patientId: appt.patientId || appt.patient_id || '',
            patientName: appt.patientName || appt.patient_name || 'Patient',
            doctorId: appt.doctorId || appt.doctor_id || 'doc-1',
            doctorName: appt.doctorName || appt.doctor_name || 'Dr. Raj Valaki',
            date: appt.date || appt.appointment_date || new Date().toISOString().split('T')[0],
            time: appt.time || appt.time_slot || '10:00',
            status: appt.status || 'SCHEDULED',
            visitType: appt.visitType || appt.visit_type || 'Consultation',
            remarks: appt.remarks || appt.reason || '',
          }));

          useAppointmentStore.setState((state) => {
            const byId = new Map<string, Appointment>();
            for (const a of mappedAppointments) byId.set(a.id, a);
            for (const localA of state.appointments || []) {
              if (!byId.has(localA.id)) byId.set(localA.id, localA);
            }
            return {
              ...state,
              appointments: Array.from(byId.values()),
            };
          });
        }

        // 6. Sync Admin-Managed Doctors Directory & Day-Wise Timings
        if (docsRes && docsRes.success && Array.isArray(docsRes.doctors) && docsRes.doctors.length > 0) {
          useDoctorStore.setState({ doctors: docsRes.doctors });
          useQueueStore.setState((state) => ({
            ...state,
            doctors: docsRes.doctors,
          }));
        }

        initialSyncedRef.current = true;
      } catch (err) {
        console.warn('[BackendSyncProvider] Live sync warning:', err);
      } finally {
        inFlightRef.current = false;
        if (pendingResyncRef.current && !cancelled) {
          const nextFull = pendingFullRef.current;
          pendingResyncRef.current = false;
          pendingFullRef.current = false;
          syncFromBackend(nextFull);
        }
      }
    }

    // Persistent Real-Time WebSocket Connection (sub-50ms push across all hospital devices)
    function connectWebSocket() {
      if (cancelled || typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
      try {
        const wsUrl = getWebSocketUrl();
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          reconnectAttempt = 0;
          setWsStatus('connected');
          // Sync immediately on reconnect in case events occurred while offline
          if (initialSyncedRef.current) {
            syncFromBackend(false);
          }
          if (pingTimer) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ type: 'PING' }));
              } catch {}
            }
          }, 20_000);
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (!msg?.type || msg.type === 'PONG' || msg.type === 'CONNECTED') return;

            const isCatalogEvent =
              msg.type === 'APPOINTMENT_UPDATED' || msg.type === 'PHARMACY_UPDATED';
            // Trigger immediate real-time fetch on ANY clinical WebSocket broadcast
            syncFromBackend(isCatalogEvent);
          } catch {}
        };

        ws.onerror = () => {
          // Handled cleanly by onclose reconnect loop
        };

        ws.onclose = () => {
          if (pingTimer) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (cancelled) return;
          setWsStatus('reconnecting');
          const delay = Math.min(10_000, 1000 * Math.pow(2, reconnectAttempt));
          reconnectAttempt += 1;
          reconnectTimer = window.setTimeout(connectWebSocket, delay);
        };
      } catch {
        setWsStatus('disconnected');
      }
    }

    // Initial bootstrap sync + open WebSocket channel
    syncFromBackend(true);
    connectWebSocket();

    // Safety-net fallback poll (4s only if WS is down; 30s gentle reconciliation when WS is live)
    let lastReconcileAt = Date.now();
    const fallbackTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (!wsConnectedRef.current) {
        lastReconcileAt = now;
        syncFromBackend(false);
      } else if (now - lastReconcileAt >= RECONCILE_POLL_CONNECTED_MS) {
        lastReconcileAt = now;
        syncFromBackend(false);
      }
    }, FALLBACK_POLL_DISCONNECTED_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncFromBackend(false);
        if (!ws || ws.readyState === WebSocket.CLOSED) {
          connectWebSocket();
        }
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('medflow_sync_bus');
        bc.onmessage = () => {
          syncFromBackend(false);
        };
      }
    } catch {}

    return () => {
      cancelled = true;
      setWsStatus('disconnected');
      window.clearInterval(fallbackTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (ws) {
        try { ws.close(); } catch {}
      }
      if (bc) {
        try { bc.close(); } catch {}
      }
    };
  }, []);

  return <>{children}</>;
}
