// MedFlow Clinical OS — Modular Store Barrel (100% backward-compatible exports)
import { CURRENT_TAB_ID } from './storage';
import {
  usePatientStore, useQueueStore, useAppointmentStore, useDoctorStore,
  useBillingStore, useUIStore, useLabStore, useClinicalStore
} from './clinicStores';
import {
  useInventoryStore, useInvestigationCatalogStore, useProcedureCatalogStore
} from './catalogStores';
import { useConsultationStore } from './consultationStore';
import { usePharmacyStore } from './pharmacyStore';
import { useAdminStore, useLabOrderStore } from './adminStore';

export * from './storage';
export * from './types';
export * from './seedData';
export * from './adminSeedData';
export * from './clinicStores';
export * from './catalogStores';
export * from './consultationStore';
export * from './pharmacyStore';
export * from './adminStore';

// Cross-Tab & Cross-Window State Synchronization
if (typeof window !== 'undefined') {
  const syncStore = (key?: string | null) => {
    try {
      if (!key || key === 'doctor-patients') (usePatientStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-queue') (useQueueStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-appointments') (useAppointmentStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-billing') (useBillingStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-consultation') (useConsultationStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-pharmacy') (usePharmacyStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-clinical') (useClinicalStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-lab') (useLabStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-lab-orders') (useLabOrderStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-inventory') (useInventoryStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-investigation-catalog') (useInvestigationCatalogStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-procedure-catalog') (useProcedureCatalogStore as any).persist?.rehydrate?.();
      if (!key || key === 'doctor-admin') (useAdminStore as any).persist?.rehydrate?.();
    } catch {}
  };

  window.addEventListener('storage', (e) => {
    if (e.key) syncStore(e.key);
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('doctor_medflow_sync');
      bc.onmessage = (e) => {
        if (e.data?.tabId === CURRENT_TAB_ID) return;
        if (e.data?.key) syncStore(e.data.key);
        if (e.data?.eventData && e.data?.key === 'doctor-queue') {
          useQueueStore.setState({ lastEvent: e.data.eventData });
        }
      };
    } catch {}
  }
}

export const resetAllStoresToDefault = () => {
  if (typeof window !== 'undefined') {
    const keys = [
      'doctor-patients', 'doctor-queue', 'doctor-appointments',
      'doctor-billing', 'doctor-clinical', 'doctor-lab', 'doctor-lab-orders',
      'doctor-inventory', 'doctor-investigation-catalog',
      'doctor-procedure-catalog', 'doctor-followup', 'doctor-leaves',
      'doctor-chat', 'doctor-consultation', 'doctor-pharmacy',
      'doctor-admin'
    ];
    keys.forEach(k => {
      try { localStorage.removeItem(k); } catch {}
    });
    window.location.reload();
  }
};
