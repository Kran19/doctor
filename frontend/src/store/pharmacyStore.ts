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

export const INITIAL_DRUG_BATCHES: DrugBatch[] = [
  { id: 'b-1', drugId: 'd-1', drugName: 'Amoxicillin 500mg', batchNumber: 'BAT-2601', expiryDate: '2026-10-15', stockQuantity: 8, unitCost: 9.5, supplier: 'Sun Pharma Distributors' },
  { id: 'b-2', drugId: 'd-1', drugName: 'Amoxicillin 500mg', batchNumber: 'BAT-2602', expiryDate: '2027-08-31', stockQuantity: 0, unitCost: 9.5, supplier: 'Sun Pharma Distributors' },
  { id: 'b-3', drugId: 'd-2', drugName: 'Paracetamol 650mg (Dolo)', batchNumber: 'BAT-2605', expiryDate: '2026-11-20', stockQuantity: 12, unitCost: 2.1, supplier: 'Micro Labs Logistics' },
  { id: 'b-4', drugId: 'd-3', drugName: 'Mometasone 0.1% Cream', batchNumber: 'BAT-2590', expiryDate: '2027-05-15', stockQuantity: 45, unitCost: 110, supplier: 'Glenmark Pharmaceuticals' },
  { id: 'b-5', drugId: 'd-4', drugName: 'Bilastine 20mg (Bilaxten)', batchNumber: 'BAT-2580', expiryDate: '2027-12-31', stockQuantity: 35, unitCost: 14, supplier: 'Zydus Healthcare' },
  { id: 'b-6', drugId: 'd-5', drugName: 'Levocetirizine 5mg', batchNumber: 'BAT-2575', expiryDate: '2026-12-10', stockQuantity: 80, unitCost: 3.5, supplier: 'Cipla Medpro' },
  { id: 'b-7', drugId: 'd-6', drugName: 'Telmisartan 40mg', batchNumber: 'BAT-2560', expiryDate: '2028-02-28', stockQuantity: 40, unitCost: 6.8, supplier: 'Torrent Pharmaceuticals' },
  { id: 'b-8', drugId: 'd-7', drugName: 'Nitrofurantoin SR 100mg', batchNumber: 'BAT-2550', expiryDate: '2026-08-30', stockQuantity: 0, unitCost: 12, supplier: 'Alkem Laboratories', isQuarantined: true },
  { id: 'b-9', drugId: 'd-8', drugName: 'Diacerein 50mg + Glucosamine', batchNumber: 'BAT-2540', expiryDate: '2027-09-30', stockQuantity: 50, unitCost: 16.5, supplier: "Dr. Reddy's Lab" },
  { id: 'b-10', drugId: 'd-9', drugName: 'Emollient Moisturizer Lotion', batchNumber: 'BAT-2530', expiryDate: '2028-01-31', stockQuantity: 30, unitCost: 210, supplier: 'Galderma India' },
];

export const INITIAL_STOCK_MOVEMENTS: StockMovement[] = [
  { id: 'sm-1', drugId: 'd-1', drugName: 'Amoxicillin 500mg', movementType: 'DISPENSE', quantity: -10, batchNumber: 'BAT-2601', reference: 'CASE-987110', date: '2026-09-19 09:45 AM', performedBy: 'Suresh Shah' },
  { id: 'sm-2', drugId: 'd-3', drugName: 'Mometasone 0.1% Cream', movementType: 'RECEIVE', quantity: 50, batchNumber: 'BAT-2590', reference: 'Invoice INV-9844', date: '2026-09-18 04:20 PM', performedBy: 'Suresh Shah' },
  { id: 'sm-3', drugId: 'd-2', drugName: 'Paracetamol 650mg (Dolo)', movementType: 'DISPENSE', quantity: -18, batchNumber: 'BAT-2605', reference: 'CASE-986920', date: '2026-09-18 11:15 AM', performedBy: 'Suresh Shah' },
  { id: 'sm-4', drugId: 'd-7', drugName: 'Nitrofurantoin SR 100mg', movementType: 'DISPOSAL', quantity: -5, batchNumber: 'BAT-2550', reference: 'Expired Quarantine Write-Off', date: '2026-09-17 02:00 PM', performedBy: 'Suresh Shah' },
  { id: 'sm-5', drugId: 'd-4', drugName: 'Bilastine 20mg (Bilaxten)', movementType: 'RETURN', quantity: 5, batchNumber: 'BAT-2580', reference: 'Adverse rash reaction (CASE-98650)', date: '2026-09-16 03:40 PM', performedBy: 'Suresh Shah' },
];

export const INITIAL_PRESCRIPTIONS: PrescriptionFulfillment[] = [
  {
    id: 'rx-c003-1',
    caseId: 'C003-001-190926',
    patientId: 'pat-1',
    patientName: 'Mahesh Kumar',
    mrdNumber: 'MRD-2026-0001',
    age: 45,
    gender: 'M',
    mobile: '9825100001',
    doctorName: 'Dr. Raj Valaki',
    consultationDate: '19/09/2026',
    allergies: ['Penicillin (Severe urticaria/anaphylactoid)', 'Sulfa drugs (Mild rash)'],
    status: 'PHARMACY_PENDING',
    items: [
      {
        id: 'rxi-1',
        drugId: 'd-1',
        drugName: 'Amoxicillin 500mg',
        formulation: 'Capsule',
        dosage: '1 Cap TDS',
        frequency: '1-1-1',
        durationDays: 5,
        prescribedQty: 15,
        dispensedQty: 15,
        unitPrice: 12,
        instructions: 'Take with food, full 5-day course',
        isDispensed: false
      },
      {
        id: 'rxi-2',
        drugId: 'd-2',
        drugName: 'Paracetamol 650mg (Dolo)',
        formulation: 'Tablet',
        dosage: '1 Tab SOS',
        frequency: '1-0-1',
        durationDays: 3,
        prescribedQty: 6,
        dispensedQty: 6,
        unitPrice: 3.5,
        instructions: 'After meals for discomfort',
        isDispensed: false
      }
    ],
    billing: {
      subtotal: 201,
      tax: 10.05,
      totalPayable: 211.05
    }
  }
];

interface PharmacyState {
  prescriptions: PrescriptionFulfillment[];
  batches: DrugBatch[];
  movements: StockMovement[];
  getPrescriptionByCaseId: (caseId: string) => PrescriptionFulfillment | undefined;
  addPrescription: (prescription: PrescriptionFulfillment) => void;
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
