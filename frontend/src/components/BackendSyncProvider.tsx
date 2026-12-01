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
        // 1. Sync Patients (map backend snake_case -> frontend Patient interface)
        const patRes = await patientApi.getAll().catch(() => null);
        if (patRes && patRes.success && Array.isArray(patRes.data) && patRes.data.length > 0) {
          const mappedPatients: Patient[] = patRes.data.map((p: any) => {
            const fullName = (p.name || `${p.first_name || p.firstName || ''} ${p.last_name || p.lastName || ''}`).trim();
            const parts = fullName.split(/\s+/);
            const firstName = p.firstName || p.first_name || parts[0] || 'Patient';
            const lastName = p.lastName ?? p.last_name ?? (parts.length > 1 ? parts.slice(1).join(' ') : '');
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

          usePatientStore.setState((state) => ({
            ...state,
            patients: mappedPatients,
            searchResults: mappedPatients,
          }));
        }

        // 2. Sync OPD Queue (map backend snake_case -> frontend QueueEntry interface)
        const qRes = await queueApi.getAll().catch(() => null);
        if (qRes && qRes.success && Array.isArray(qRes.data) && qRes.data.length > 0) {
          const mappedQueue: QueueEntry[] = qRes.data.map((item: any) => {
            const tokenDisplay = item.tokenDisplay || item.token_number || item.tokenNumber || `T-${String(item.id || '').slice(-3)}`;
            const caseNumber = item.caseNumber || item.case_id || item.caseId || `${tokenDisplay}-${item.id}`;
            const rawTime = item.checkInTime || item.check_in_time;
            const formattedTime = rawTime && !isNaN(Date.parse(rawTime))
              ? new Date(rawTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
              : (rawTime || 'Walk-in');

            return {
              id: item.id,
              caseNumber,
              tokenDisplay,
              patientId: item.patientId || item.patient_id || '',
              patientName: item.patientName || item.patient?.name || 'Patient',
              doctorId: item.doctorId || item.doctor_id || 'doc-1',
              doctorName: item.doctorName || item.doctor_name || 'Dr. Arvind Shah',
              visitType: item.visitType || item.visit_type || 'Consultation',
              priority: item.priority || 'NORMAL',
              appointmentTime: item.appointmentTime || formattedTime,
              checkInTime: formattedTime,
              age: Number(item.patient?.age ?? item.age) || 30,
              gender: (item.patient?.gender || item.gender || 'M') as any,
              city: item.patient?.city || item.city || 'Surat',
              billingStatus: item.billingStatus || item.billing_status || 'PENDING',
              status: item.status || 'WAITING',
              bookingChannel: item.bookingChannel || 'WALK_IN',
              arrivalStatus: item.arrivalStatus || 'ARRIVED',
              vitalsRecorded: Boolean(item.vitals_recorded ?? item.vitalsRecorded ?? false),
              complaintsRecorded: Boolean(item.complaintsRecorded ?? item.complaints_recorded ?? false),
              complaintNotes: item.triage_notes || item.complaintNotes || '',
            };
          });

          useQueueStore.setState((state) => ({
            ...state,
            queue: mappedQueue,
          }));
        }

        // 3. Sync Billing Invoices (map backend snake_case -> frontend BillRecord interface)
        const billRes = await billingApi.getAll().catch(() => null);
        if (billRes && billRes.success && Array.isArray(billRes.data) && billRes.data.length > 0) {
          const mappedBills: BillRecord[] = billRes.data.map((inv: any) => ({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber || inv.invoice_number || `INV-${inv.id}`,
            encounterId: inv.encounterId || inv.case_id || inv.caseId,
            patientId: inv.patientId || inv.patient_id || '',
            patientName: inv.patientName || inv.patient_name || 'Patient',
            mrdNumber: inv.mrdNumber || inv.mrd_number || '',
            doctorName: inv.doctorName || inv.doctor_name || 'Dr. Arvind Shah',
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

          useBillingStore.setState((state) => ({
            ...state,
            bills: mappedBills,
          }));
        }

        // 4. Sync Pharmacy Inventory (map backend snake_case -> frontend DrugInventoryItem[])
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

        // 5. Sync Appointments (map backend snake_case -> frontend Appointment interface)
        const apptRes = await appointmentApi.getAll().catch(() => null);
        if (apptRes && apptRes.success && Array.isArray(apptRes.data) && apptRes.data.length > 0) {
          const mappedAppointments: Appointment[] = apptRes.data.map((appt: any) => ({
            id: appt.id,
            patientId: appt.patientId || appt.patient_id || '',
            patientName: appt.patientName || appt.patient_name || 'Patient',
            doctorId: appt.doctorId || appt.doctor_id || 'doc-1',
            doctorName: appt.doctorName || appt.doctor_name || 'Dr. Arvind Shah',
            date: appt.date || appt.appointment_date || new Date().toISOString().split('T')[0],
            time: appt.time || appt.time_slot || '10:00',
            status: appt.status || 'SCHEDULED',
            visitType: appt.visitType || appt.visit_type || 'Consultation',
            remarks: appt.remarks || appt.reason || '',
          }));

          useAppointmentStore.setState((state) => ({
            ...state,
            appointments: mappedAppointments,
          }));
        }
      } catch (err) {
        console.warn('[BackendSyncProvider] Initial sync warning:', err);
      }
    }

    syncFromBackend();
  }, []);

  return <>{children}</>;
}
