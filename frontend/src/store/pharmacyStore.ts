import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeStorage, notifyTabSync } from './storage';
import type { Gender, PaymentMode } from './types';
import { usePatientStore, useQueueStore } from './clinicStores';
import { useInventoryStore, type DrugInventoryItem } from './catalogStores';

// ============================================================
// Pharmacy & Dispensary Module (FEFO Engine & POS Cashiering)
// ============================================================

export interface DrugBatch {
  id: string;
  drugId: string;
  drugName: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  stockQuantity: number;
  unitCost: number;
  supplier: string;
  isQuarantined?: boolean;
}

export interface StockMovement {
  id: string;
  drugId: string;
  drugName: string;
  movementType: 'DISPENSE' | 'RECEIVE' | 'RETURN' | 'ADJUSTMENT' | 'DISPOSAL';
  quantity: number;
  batchNumber: string;
  reference: string;
  date: string;
  performedBy: string;
}

export interface PrescriptionFulfillmentItem {
  id: string;
  drugId: string;
  drugName: string;
  formulation: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  prescribedQty: number;
  dispensedQty: number;
  unitPrice: number;
  instructions: string;
  isDispensed: boolean;
  batchAllocations?: Array<{ batchNumber: string; qty: number }>;
}

export interface PrescriptionFulfillment {
  id: string;
  caseId: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  age: number;
  gender: Gender;
  mobile: string;
  doctorName: string;
  consultationDate: string;
  allergies: string[];
  status: 'PHARMACY_PENDING' | 'IN_PROGRESS' | 'DISPENSED' | 'CANCELLED';
  items: PrescriptionFulfillmentItem[];
  billing: {
    subtotal: number;
    tax: number;
    totalPayable: number;
    paymentMode?: 'CASH' | 'CARD_UPI';
    invoiceNumber?: string;
    dispensedAt?: string;
    dispensedBy?: string;
  };
}

export interface PharmacyRequestMedicineItem {
  id: string;
  drugId?: string;
  drugName: string;
  genericName?: string;
  brandName?: string;
  manufacturer?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  quantity: number | string;
  unitPrice?: number;
  instructions?: string;
  batchNo?: string;
}

export interface PharmacyRequestSupplyItem {
  id: string;
  name: string;
  code?: string;
  category?: string;
  quantity: number;
  unit?: string;
  unitPrice?: number;
  notes?: string;
}

export interface PharmacyPatientRequest {
  id: string;
  caseId: string;
  patientId: string;
  patientName: string;
  mrdNumber: string;
  doctorName: string;
  medicines: PharmacyRequestMedicineItem[];
  procedureSupplies: PharmacyRequestSupplyItem[];
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  requestedAt: string;
  updatedAt?: string;
}

export const INITIAL_DRUG_BATCHES: DrugBatch[] = [];

export const INITIAL_STOCK_MOVEMENTS: StockMovement[] = [];

export const INITIAL_PRESCRIPTIONS: PrescriptionFulfillment[] = [];

export const INITIAL_PHARMACY_REQUESTS: PharmacyPatientRequest[] = [];

interface PharmacyState {
  prescriptions: PrescriptionFulfillment[];
  pharmacyRequests: PharmacyPatientRequest[];
  batches: DrugBatch[];
  movements: StockMovement[];
  getPrescriptionByCaseId: (caseId: string) => PrescriptionFulfillment | undefined;
  addPrescription: (prescription: PrescriptionFulfillment) => void;
  upsertPharmacyRequest: (request: PharmacyPatientRequest) => void;
  updatePharmacyRequestStatus: (caseId: string, status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED') => void;
  mergePharmacyRequests: (remoteRequests: PharmacyPatientRequest[]) => void;
  dispensePrescription: (
    caseId: string,
    itemsToDispense: Array<{ itemId: string; dispensedQty: number }>,
    paymentMode: 'CASH' | 'CARD_UPI'
  ) => { invoiceNumber: string };
  addStock: (drugId: string, drugName: string, batchNumber: string, expiryDate: string, quantity: number, supplier: string) => void;
  addNewDrugMaster: (drug: Omit<DrugInventoryItem, 'id' | 'stock'> & { initialStock?: number; batchNumber?: string; expiryDate?: string; supplier?: string }) => void;
  processReturn: (caseId: string, drugId: string, batchNumber: string, quantity: number, reason: string) => void;
  disposeBatch: (batchId: string, reason: string) => void;
}

export const usePharmacyStore = create<PharmacyState>()(
  persist(
    (set, get) => ({
      prescriptions: INITIAL_PRESCRIPTIONS,
      pharmacyRequests: INITIAL_PHARMACY_REQUESTS,
      batches: INITIAL_DRUG_BATCHES,
      movements: INITIAL_STOCK_MOVEMENTS,

      getPrescriptionByCaseId: (caseId) => {
        return get().prescriptions.find(p => p.caseId.toLowerCase() === caseId.toLowerCase());
      },

      addPrescription: (prescription) => {
        set(s => {
          const existingIdx = s.prescriptions.findIndex(p => p.caseId.toLowerCase() === prescription.caseId.toLowerCase());
          if (existingIdx >= 0) {
            const updated = [...s.prescriptions];
            updated[existingIdx] = { ...updated[existingIdx], ...prescription };
            return { prescriptions: updated };
          }
          return { prescriptions: [prescription, ...s.prescriptions] };
        });
        notifyTabSync('doctor-pharmacy');
      },

      upsertPharmacyRequest: (request) => {
        set(s => {
          const list = s.pharmacyRequests || [];
          const existingIdx = list.findIndex(r => r.caseId.toLowerCase() === request.caseId.toLowerCase());
          if (existingIdx >= 0) {
            const updated = [...list];
            updated[existingIdx] = { ...updated[existingIdx], ...request, updatedAt: new Date().toISOString() };
            return { pharmacyRequests: updated };
          }
          return { pharmacyRequests: [request, ...list] };
        });
        notifyTabSync('doctor-pharmacy');
      },

      updatePharmacyRequestStatus: (caseId, status) => {
        set(s => ({
          pharmacyRequests: (s.pharmacyRequests || []).map(r =>
            r.caseId.toLowerCase() === caseId.toLowerCase() || r.id === caseId
              ? { ...r, status, updatedAt: new Date().toISOString() }
              : r
          )
        }));
        notifyTabSync('doctor-pharmacy');
      },

      mergePharmacyRequests: (remoteRequests) => {
        set(s => {
          const byCase = new Map<string, PharmacyPatientRequest>();
          for (const req of remoteRequests || []) {
            if (!req?.caseId) continue;
            byCase.set(req.caseId.toLowerCase(), req);
          }
          for (const localReq of s.pharmacyRequests || []) {
            if (!localReq?.caseId) continue;
            const key = localReq.caseId.toLowerCase();
            if (!byCase.has(key)) {
              byCase.set(key, localReq);
            } else {
              const remote = byCase.get(key)!;
              if (remote.status === 'COMPLETED' && localReq.status !== 'COMPLETED') {
                byCase.set(key, remote);
              } else {
                const localTs = new Date(localReq.updatedAt || localReq.requestedAt || 0).getTime();
                const remoteTs = new Date(remote.updatedAt || remote.requestedAt || 0).getTime();
                if (localTs > remoteTs) {
                  byCase.set(key, { ...remote, ...localReq });
                }
              }
            }
          }
          const merged = Array.from(byCase.values()).sort(
            (a, b) => new Date(b.updatedAt || b.requestedAt || 0).getTime() - new Date(a.updatedAt || a.requestedAt || 0).getTime()
          );
          return { pharmacyRequests: merged };
        });
      },

      dispensePrescription: (caseId, itemsToDispense, paymentMode) => {
        const state = get();
        const prescription = state.prescriptions.find(p => p.caseId.toLowerCase() === caseId.toLowerCase());
        const invoiceNumber = `INV-PHARM-${Math.floor(10000 + Math.random() * 90000)}`;
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

        let updatedBatches = [...state.batches];
        let newMovements: StockMovement[] = [];

        // Process each item with FEFO batch deduction
        const updatedItems = (prescription?.items || []).map(item => {
          const match = itemsToDispense.find(i => i.itemId === item.id);
          if (!match || match.dispensedQty <= 0) return item;

          let remainingToDeduct = match.dispensedQty;
          let batchAllocations: Array<{ batchNumber: string; qty: number }> = [];

          // FEFO Sort: Find active batches for this drug sorted by earliest expiry
          const drugBatches = updatedBatches
            .filter(b => b.drugId === item.drugId && !b.isQuarantined && b.stockQuantity > 0)
            .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());

          for (const batch of drugBatches) {
            if (remainingToDeduct <= 0) break;
            const deductFromThis = Math.min(batch.stockQuantity, remainingToDeduct);
            batch.stockQuantity -= deductFromThis;
            remainingToDeduct -= deductFromThis;
            batchAllocations.push({ batchNumber: batch.batchNumber, qty: deductFromThis });

            newMovements.push({
              id: `sm-${Date.now()}-${Math.random()}`,
              drugId: item.drugId,
              drugName: item.drugName,
              movementType: 'DISPENSE',
              quantity: -deductFromThis,
              batchNumber: batch.batchNumber,
              reference: caseId,
              date: nowTime,
              performedBy: 'Suresh Shah'
            });
          }

          // Sync overall inventory stock
          useInventoryStore.getState().updateStock(item.drugId, -match.dispensedQty);

          return {
            ...item,
            isDispensed: true,
            dispensedQty: match.dispensedQty,
            batchAllocations
          };
        });

        // Calculate subtotal, 5% GST tax, total
        const subtotal = updatedItems.reduce((sum, item) => sum + (item.isDispensed ? item.dispensedQty * item.unitPrice : 0), 0);
        const tax = parseFloat((subtotal * 0.05).toFixed(2));
        const totalPayable = parseFloat((subtotal + tax).toFixed(2));

        set(s => ({
          batches: updatedBatches,
          movements: [...newMovements, ...s.movements],
          prescriptions: s.prescriptions.map(p => p.caseId.toLowerCase() === caseId.toLowerCase() ? {
            ...p,
            status: 'DISPENSED',
            items: updatedItems,
            billing: {
              subtotal,
              tax,
              totalPayable,
              paymentMode,
              invoiceNumber,
              dispensedAt: nowTime,
              dispensedBy: 'Suresh Shah'
            }
          } : p)
        }));

        // Update queue entry stage to COMPLETED / BILLING_PENDING
        const queueStore = useQueueStore.getState();
        const entry = queueStore.queue.find(q => q.caseNumber.toLowerCase() === caseId.toLowerCase());
        if (entry) {
          queueStore.updateStatus(entry.id, 'COMPLETED');
        }

        notifyTabSync('doctor-pharmacy');
        return { invoiceNumber };
      },

      addStock: (drugId, drugName, batchNumber, expiryDate, quantity, supplier) => {
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const newBatch: DrugBatch = {
          id: `b-${Date.now()}`,
          drugId,
          drugName,
          batchNumber,
          expiryDate,
          stockQuantity: quantity,
          unitCost: 10,
          supplier
        };

        const newMovement: StockMovement = {
          id: `sm-${Date.now()}`,
          drugId,
          drugName,
          movementType: 'RECEIVE',
          quantity,
          batchNumber,
          reference: `Supplier Delivery (${supplier})`,
          date: nowTime,
          performedBy: 'Suresh Shah'
        };

        // Update inventory item stock
        useInventoryStore.getState().updateStock(drugId, quantity);

        set(s => ({
          batches: [newBatch, ...s.batches],
          movements: [newMovement, ...s.movements]
        }));
        notifyTabSync('doctor-pharmacy');
      },

      addNewDrugMaster: (drug) => {
        const newId = `d-${Date.now()}`;
        const initialQty = drug.initialStock || 0;

        const newDrugItem: DrugInventoryItem = {
          id: newId,
          name: drug.name,
          genericName: drug.genericName,
          brandName: (drug as any).brandName || drug.name,
          manufacturer: (drug as any).manufacturer || drug.supplier || 'Cipla pvt',
          slotNo: (drug as any).slotNo || drug.batchNumber || '',
          formulation: drug.formulation,
          stock: initialQty,
          reorderLevel: drug.reorderLevel,
          unitPrice: drug.unitPrice,
          defaultDose: (drug as any).defaultDose || '1 tab',
          defaultFreq: (drug as any).defaultFreq || '1-0-1',
          defaultDay: (drug as any).defaultDay || '5 day',
          defaultTotal: (drug as any).defaultTotal || '5',
          defaultNote: (drug as any).defaultNote || 'After food',
          isActive: (drug as any).isActive !== undefined ? (drug as any).isActive : true,
          alternatives: drug.alternatives || []
        };

        // Add to inventory store
        useInventoryStore.setState(s => ({
          inventory: [newDrugItem, ...s.inventory]
        }));

        if (initialQty > 0 && drug.batchNumber && drug.expiryDate) {
          get().addStock(newId, drug.name, drug.batchNumber, drug.expiryDate, initialQty, drug.supplier || 'Standard Distributor');
        }
        notifyTabSync('doctor-pharmacy');
        notifyTabSync('doctor-inventory');
      },

      processReturn: (caseId, drugId, batchNumber, quantity, reason) => {
        const state = get();
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const batch = state.batches.find(b => b.batchNumber === batchNumber);
        const drugName = batch?.drugName || 'Medication';

        // Re-credit batch
        const updatedBatches = state.batches.map(b => b.batchNumber === batchNumber ? { ...b, stockQuantity: b.stockQuantity + quantity } : b);

        // Update inventory item
        useInventoryStore.getState().updateStock(drugId, quantity);

        // Log return movement
        const returnMovement: StockMovement = {
          id: `sm-${Date.now()}`,
          drugId,
          drugName,
          movementType: 'RETURN',
          quantity,
          batchNumber,
          reference: `Return: ${caseId} (${reason})`,
          date: nowTime,
          performedBy: 'Suresh Shah'
        };

        // Auto-log Special Note to Patient Record
        const patientStore = usePatientStore.getState();
        const targetPrescription = state.prescriptions.find(p => p.caseId.toLowerCase() === caseId.toLowerCase());
        if (targetPrescription) {
          const patient = patientStore.patients.find(p => p.id === targetPrescription.patientId);
          if (patient) {
            const specialNote = `${new Date().toLocaleDateString('en-GB')}/Pharmacy Return: ${drugName} (Qty: ${quantity}) — ${reason}`;
            patientStore.updatePatient(patient.id, {
              specialNotes: [...(patient.specialNotes || []), specialNote]
            });
          }
        }

        set(s => ({
          batches: updatedBatches,
          movements: [returnMovement, ...s.movements]
        }));
        notifyTabSync('doctor-pharmacy');
      },

      disposeBatch: (batchId, reason) => {
        const state = get();
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const batch = state.batches.find(b => b.id === batchId);
        if (!batch) return;

        const disposedQty = batch.stockQuantity;
        useInventoryStore.getState().updateStock(batch.drugId, -disposedQty);

        const disposalMovement: StockMovement = {
          id: `sm-${Date.now()}`,
          drugId: batch.drugId,
          drugName: batch.drugName,
          movementType: 'DISPOSAL',
          quantity: -disposedQty,
          batchNumber: batch.batchNumber,
          reference: `Quarantine Write-Off (${reason})`,
          date: nowTime,
          performedBy: 'Suresh Shah'
        };

        set(s => ({
          batches: s.batches.map(b => b.id === batchId ? { ...b, isQuarantined: true, stockQuantity: 0 } : b),
          movements: [disposalMovement, ...s.movements]
        }));
        notifyTabSync('doctor-pharmacy');
      }
    }),
    {
      name: 'doctor-pharmacy',
      storage: safeStorage,
    }
  )
);
