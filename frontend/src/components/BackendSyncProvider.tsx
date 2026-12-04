'use client';

import { useEffect, useRef } from 'react';
import { patientApi, queueApi, billingApi, appointmentApi, pharmacyApi } from '@/services/apiClient';
import {
  usePatientStore,
  useQueueStore,
  useBillingStore,
  useAppointmentStore,
  useInventoryStore,
  type Patient,
  type QueueEntry,
  type BillRecord,
  type Appointment,
  type DrugInventoryItem,
} from '@/store';

export function BackendSyncProvider({ children }: { children: React.ReactNode }) {
  const hasSynced = useRef(false);

  useEffect(() => {
    if (hasSynced.current) return;
    hasSynced.current = true;

    async function syncFromBackend() {
      try {
        const patientNameById = new Map<string, string>();
        for (const p of usePatientStore.getState().patients || []) {
          const full = `${p.firstName || ''} ${p.lastName || ''}`.trim();
          if (p.id && full) patientNameById.set(p.id, full);
        }

        // 1. Sync Patients (non-destructive merge preserving freshly created local records)
        const patRes = await patientApi.getAll().catch(() => null);
        if (patRes && patRes.success && Array.isArray(patRes.data)) {
          const mappedPatients: Patient[] = patRes.data.map((p: any) => {
            const fullName = (p.name || `${p.first_name || p.firstName || ''} ${p.last_name || p.lastName || ''}`).trim();
            const parts = fullName.split(/\s+/);
            const firstName = p.firstName || p.first_name || parts[0] || 'Patient';
            const lastName = p.lastName ?? p.last_name ?? (parts.length > 1 ? parts.slice(1).join(' ') : '');
            if (p.id && fullName) patientNameById.set(p.id, fullName);
            return {
              id: p.id,
              mrdNumber: p.mrdNumber || p.mrd_number || `MRD-${p.id}`,
              firstName,
              lastName,
              mobile: p.mobile || p.phone || '',
              age: Number(p.age) || 30,
              ageMonths: Number(p.ageMonths) || 0,
              ageDays: Number(p.ageDays) || 0,
              gender: (p.gender === 'M' || p.gender === 'F' || p.gender === 'Other') ? p.gender : 'M',
              language: p.language || 'English',
              bloodGroup: p.bloodGroup || p.blood_group || '',
              city: p.city || 'Surat',
              state: p.state || '',
              pincode: p.pincode || '',
              address: p.address || '',
              email: p.email || '',
              emergencyContact: p.emergencyContact || p.emergency_contact_phone || p.emergency_contact_name || '',
              allergies: Array.isArray(p.allergies) ? p.allergies.join(', ') : (p.allergies || ''),
              specialNotes: Array.isArray(p.specialNotes)
                ? p.specialNotes
                : (Array.isArray(p.special_notes) ? p.special_notes : []),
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
                  ...remote,
                  allergies: remote.allergies || localP.allergies,
                  bloodGroup: remote.bloodGroup || localP.bloodGroup,
                  address: remote.address || localP.address,
                  emergencyContact: remote.emergencyContact || localP.emergencyContact,
                  tags: (remote.tags && remote.tags.length > 0) ? remote.tags : localP.tags,
                });
              }
            }
            const merged = Array.from(byId.values());
            return {
              ...state,
              patients: merged,
              searchResults: merged,
            };
          });
        }

        // 2. Sync OPD Queue (map snake_case patient_name + preserve rich local clinical/vitals state)
        const qRes = await queueApi.getAll().catch(() => null);
        if (qRes && qRes.success && Array.isArray(qRes.data)) {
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
                billingStatus: existing?.billingStatus === 'PAID'
                  ? 'PAID'
                  : (item.billingStatus || item.billing_status || existing?.billingStatus || 'PENDING'),
                status: item.status || existing?.status || 'WAITING',
                bookingChannel: item.bookingChannel || existing?.bookingChannel || 'WALK_IN',
                arrivalStatus: item.arrivalStatus || existing?.arrivalStatus || 'ARRIVED',
                vitalsRecorded: Boolean(existing?.vitalsRecorded || item.vitals_recorded || item.vitalsRecorded),
                complaintsRecorded: Boolean(existing?.complaintsRecorded || item.complaintsRecorded || item.complaints_recorded),
                complaintNotes: existing?.complaintNotes || item.triage_notes || item.complaintNotes || '',
                vitals: existing?.vitals,
                stage: existing?.stage,
              };
            });

            for (const q of mappedQueue) {
              mergedByKey.set(q.caseNumber || q.id, q);
            }
            for (const localQ of state.queue || []) {
              const key = localQ.caseNumber || localQ.id;
              if (!mergedByKey.has(key)) {
                mergedByKey.set(key, localQ);
              }
            }

            return {
              ...state,
              queue: Array.from(mergedByKey.values()),
            };
          });
        }

        // 3. Sync Billing Invoices (non-destructive merge so local finalized/draft bills are never wiped)
        const billRes = await billingApi.getAll().catch(() => null);
        if (billRes && billRes.success && Array.isArray(billRes.data) && billRes.data.length > 0) {
          const mappedBills: BillRecord[] = billRes.data.map((inv: any) => ({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber || inv.invoice_number || `INV-${inv.id}`,
            encounterId: inv.encounterId || inv.case_id || inv.caseId,
            patientId: inv.patientId || inv.patient_id || '',
            patientName: inv.patientName || inv.patient_name || 'Patient',
            mrdNumber: inv.mrdNumber || inv.mrd_number || '',
            doctorName: inv.doctorName || inv.doctor_name || 'Dr. Raj Valaki',
            date: inv.date || (inv.invoice_date || inv.created_at || new Date().toISOString()).split('T')[0],
            netAmount: Number(inv.netAmount ?? inv.net_amount) || 0,
            collectedAmount: Number(inv.collectedAmount ?? inv.paid_amount ?? inv.paidAmount) || 0,
            balance: Number(inv.balance ?? inv.balance_amount ?? inv.balanceAmount) || 0,
            discountAmount: Number(inv.discountAmount ?? inv.discount_amount) || 0,
            status: inv.payment_status || inv.status || 'PENDING',
            paymentMode: inv.payment_mode || inv.paymentMode || 'CASH',
            items: Array.isArray(inv.items)
              ? inv.items.map((it: any, idx: number) => ({
                  id: it.id || `item-${idx}`,
                  name: it.name || it.description || 'Service',
                  unitPrice: Number(it.unitPrice ?? it.unit_price) || 0,
                  quantity: Number(it.quantity) || 1,
                  discount: Number(it.discount) || 0,
                  total: Number(it.total) || 0,
                }))
              : [],
            notes: inv.notes || '',
          }));

          useBillingStore.setState((state) => {
            const byKey = new Map<string, BillRecord>();
            for (const b of mappedBills) {
              byKey.set(b.id, b);
            }
            for (const localB of state.bills || []) {
              const existing = byKey.get(localB.id);
              if (!existing) {
                // Avoid duplicating same encounter if backend assigned a different id
                const dupByCase = localB.encounterId
                  ? Array.from(byKey.values()).find(x => x.encounterId && x.encounterId === localB.encounterId)
                  : undefined;
                if (!dupByCase) {
                  byKey.set(localB.id, localB);
                } else if (localB.lifecycle === 'FINALIZED' || (localB.items?.length || 0) > (dupByCase.items?.length || 0)) {
                  byKey.set(dupByCase.id, { ...dupByCase, ...localB });
                }
              } else {
                byKey.set(localB.id, {
                  ...existing,
                  ...localB,
                  items: (localB.items && localB.items.length > 0) ? localB.items : existing.items,
                });
              }
            }
            return {
              ...state,
              bills: Array.from(byKey.values()),
            };
          });
        }

        // 4. Sync Pharmacy Inventory
        const pharmRes = await pharmacyApi.getInventory().catch(() => null);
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

        // 5. Sync Appointments (non-destructive merge)
        const apptRes = await appointmentApi.getAll().catch(() => null);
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
      } catch (err) {
        console.warn('[BackendSyncProvider] Initial sync warning:', err);
      }
    }

    syncFromBackend();
  }, []);

  return <>{children}</>;
}
