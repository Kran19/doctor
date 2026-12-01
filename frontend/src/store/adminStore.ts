import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeStorage, notifyTabSync } from './storage';
import {
  INITIAL_STAFF, INITIAL_ATTENDANCE, INITIAL_PROCEDURES, INITIAL_LAB_TESTS, INITIAL_LAB_ORDERS,
  INITIAL_CONSENT_TEMPLATES, INITIAL_EXPENSES, INITIAL_SECURITY_SESSIONS, INITIAL_SECURITY_EVENTS,
  INITIAL_NOTIFICATION_TEMPLATES, INITIAL_CLINIC_SETTINGS, INITIAL_HOLIDAYS,
  type StaffMember, type AttendanceRecord, type ProcedureMaster, type LabTestParameter,
  type LabTest, type LabTestMaster, type LabOrderItem, type LabOrder, type ConsentTemplate,
  type ExpenseCategory, type ClinicExpense, type SecuritySession, type SecurityEvent,
  type NotificationTemplate, type ClinicSettings, type HolidaySchedule
} from './adminSeedData';
import { useInvestigationCatalogStore } from './catalogStores';

interface AdminState {
  staff: StaffMember[];
  attendance: AttendanceRecord[];
  procedures: ProcedureMaster[];
  labTests: LabTestMaster[];
  consentTemplates: ConsentTemplate[];
  expenses: ClinicExpense[];
  sessions: SecuritySession[];
  securityEvents: SecurityEvent[];
  notifications: NotificationTemplate[];
  settings: ClinicSettings;
  holidays: HolidaySchedule[];
  isPanicLockdown: boolean;

  // Staff & HRMS
  addStaff: (member: Omit<StaffMember, 'id' | 'joinedDate'>) => void;
  updateStaff: (id: string, updates: Partial<StaffMember>) => void;
  toggleStaffStatus: (id: string) => void;
  logAttendance: (record: Omit<AttendanceRecord, 'id'>) => void;

  // Procedures
  addProcedure: (proc: Omit<ProcedureMaster, 'id'>) => void;
  updateProcedure: (id: string, updates: Partial<ProcedureMaster>) => void;
  deleteProcedure: (id: string) => void;
  toggleProcedureStatus: (id: string) => void;

  // Lab Tests (Single Source of Truth Catalog)
  addLabTest: (test: Omit<LabTestMaster, 'id'>) => LabTestMaster;
  updateLabTest: (id: string, updates: Partial<LabTestMaster>) => void;
  deleteLabTest: (id: string) => void;
  toggleLabTestStatus: (id: string) => void;
  toggleLabTestOrderable: (id: string) => void;
  addLabTestParameter: (labTestId: string, param: Omit<LabTestParameter, 'id' | 'labTestId'>) => void;
  updateLabTestParameter: (labTestId: string, paramId: string, updates: Partial<LabTestParameter>) => void;
  removeLabTestParameter: (labTestId: string, paramId: string) => void;

  // Expenses
  addExpense: (expense: Omit<ClinicExpense, 'id'>) => void;
  updateExpense: (id: string, partial: Partial<ClinicExpense>) => void;
  deleteExpense: (id: string) => void;
  toggleExpenseStatus: (id: string) => void;
  seedExpenses: (force?: boolean) => void;

  // Consent & Notifications
  updateConsentTemplate: (id: string, content: string) => void;
  toggleNotificationTemplate: (id: string) => void;

  // Settings & Security
  updateSettings: (settings: Partial<ClinicSettings>) => void;
  terminateSession: (sessionId: string) => void;
  triggerPanicLockdown: (activate: boolean) => void;

  // Holidays
  addHoliday: (holiday: Omit<HolidaySchedule, 'id'>) => void;
  removeHoliday: (id: string) => void;
}

export const useAdminStore = create<AdminState>()(
  persist(
    (set) => ({
      staff: INITIAL_STAFF,
      attendance: INITIAL_ATTENDANCE,
      procedures: INITIAL_PROCEDURES,
      labTests: INITIAL_LAB_TESTS,
      consentTemplates: INITIAL_CONSENT_TEMPLATES,
      expenses: INITIAL_EXPENSES,
      sessions: INITIAL_SECURITY_SESSIONS,
      securityEvents: INITIAL_SECURITY_EVENTS,
      notifications: INITIAL_NOTIFICATION_TEMPLATES,
      settings: INITIAL_CLINIC_SETTINGS,
      holidays: INITIAL_HOLIDAYS,
      isPanicLockdown: false,

      addStaff: (member) => {
        const newMember: StaffMember = {
          ...member,
          id: `st-${Date.now()}`,
          joinedDate: new Date().toISOString().split('T')[0]
        };
        set(s => ({ staff: [newMember, ...s.staff] }));
        notifyTabSync('doctor-admin');
      },

      updateStaff: (id, updates) => {
        set(s => ({ staff: s.staff.map(m => m.id === id ? { ...m, ...updates } : m) }));
        notifyTabSync('doctor-admin');
      },

      toggleStaffStatus: (id) => {
        set(s => ({
          staff: s.staff.map(m => m.id === id ? {
            ...m,
            status: m.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
          } : m)
        }));
        notifyTabSync('doctor-admin');
      },

      logAttendance: (record) => {
        const newRecord: AttendanceRecord = {
          ...record,
          id: `att-${Date.now()}`
        };
        set(s => ({ attendance: [newRecord, ...s.attendance] }));
        notifyTabSync('doctor-admin');
      },

      addProcedure: (proc) => {
        const newProc: ProcedureMaster = {
          ...proc,
          id: `proc-${Date.now()}`,
          isActive: proc.isActive !== undefined ? proc.isActive : true
        };
        set(s => ({ procedures: [newProc, ...s.procedures] }));
        notifyTabSync('doctor-admin');
      },

      updateProcedure: (id, updates) => {
        set(s => ({ procedures: s.procedures.map(p => p.id === id ? { ...p, ...updates } : p) }));
        notifyTabSync('doctor-admin');
      },

      deleteProcedure: (id) => {
        set(s => ({ procedures: s.procedures.filter(p => p.id !== id) }));
        notifyTabSync('doctor-admin');
      },

      toggleProcedureStatus: (id) => {
        set(s => ({
          procedures: s.procedures.map(p => p.id === id ? { ...p, isActive: p.isActive === false ? true : false } : p)
        }));
        notifyTabSync('doctor-admin');
      },

      addLabTest: (test) => {
        const newTest: LabTestMaster = {
          ...test,
          id: `lab-${Date.now()}`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        set(s => ({ labTests: [newTest, ...s.labTests] }));
        notifyTabSync('doctor-admin');
        try {
          if (newTest.isActive && newTest.isOrderable) {
            useInvestigationCatalogStore.getState().addTest({
              id: newTest.id,
              name: newTest.name,
              category: newTest.category as any,
              price: newTest.price,
              unit: newTest.unit || 'Standard',
              normalRange: newTest.normalRange || 'Standard',
              specimenTube: newTest.container || newTest.specimenTube,
              instructions: newTest.instructions
            });
          }
        } catch {}
        return newTest;
      },

      updateLabTest: (id, updates) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === id ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      deleteLabTest: (id) => {
        set(s => ({ labTests: s.labTests.filter(t => t.id !== id) }));
        notifyTabSync('doctor-admin');
        try {
          useInvestigationCatalogStore.getState().deleteTest(id);
        } catch {}
      },

      toggleLabTestStatus: (id) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === id ? { ...t, isActive: !t.isActive, updatedAt: new Date().toISOString() } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      toggleLabTestOrderable: (id) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === id ? { ...t, isOrderable: !t.isOrderable, updatedAt: new Date().toISOString() } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      addLabTestParameter: (labTestId, param) => {
        const newParam: LabTestParameter = {
          ...param,
          id: `p-${Date.now()}`,
          labTestId,
          displayOrder: param.displayOrder ?? 99,
          isActive: param.isActive ?? true
        };
        set(s => ({
          labTests: s.labTests.map(t => t.id === labTestId ? {
            ...t,
            parameters: [...(t.parameters || []), newParam],
            updatedAt: new Date().toISOString()
          } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      updateLabTestParameter: (labTestId, paramId, updates) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === labTestId ? {
            ...t,
            parameters: (t.parameters || []).map(p => p.id === paramId ? { ...p, ...updates } : p),
            updatedAt: new Date().toISOString()
          } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      removeLabTestParameter: (labTestId, paramId) => {
        set(s => ({
          labTests: s.labTests.map(t => t.id === labTestId ? {
            ...t,
            parameters: (t.parameters || []).filter(p => p.id !== paramId),
            updatedAt: new Date().toISOString()
          } : t)
        }));
        notifyTabSync('doctor-admin');
      },

      addExpense: (expense) => {
        const newExpense: ClinicExpense = {
          ...expense,
          id: `exp-${Date.now()}`,
          status: expense.status || 'PAID'
        };
        set(s => ({ expenses: [newExpense, ...s.expenses] }));
        notifyTabSync('doctor-admin');
      },

      updateExpense: (id, partial) => {
        set(s => ({
          expenses: s.expenses.map(e => e.id === id ? { ...e, ...partial } : e)
        }));
        notifyTabSync('doctor-admin');
      },

      deleteExpense: (id) => {
        set(s => ({
          expenses: s.expenses.filter(e => e.id !== id)
        }));
        notifyTabSync('doctor-admin');
      },

      toggleExpenseStatus: (id) => {
        set(s => ({
          expenses: s.expenses.map(e => {
            if (e.id !== id) return e;
            const nextStatus = e.status === 'PENDING' ? 'PAID' : 'PENDING';
            return { ...e, status: nextStatus };
          })
        }));
        notifyTabSync('doctor-admin');
      },

      seedExpenses: (force = false) => {
        set(s => {
          if (force || !s.expenses || s.expenses.length < INITIAL_EXPENSES.length) {
            // Merge or replace
            const existingIds = new Set((s.expenses || []).map(e => e.id));
            const missing = INITIAL_EXPENSES.filter(ie => !existingIds.has(ie.id));
            if (force) return { expenses: INITIAL_EXPENSES };
            return { expenses: [...(s.expenses || []), ...missing] };
          }
          return s;
        });
        notifyTabSync('doctor-admin');
      },

      updateConsentTemplate: (id, content) => {
        set(s => ({
          consentTemplates: s.consentTemplates.map(c => c.id === id ? {
            ...c,
            content,
            lastUpdated: new Date().toISOString().split('T')[0]
          } : c)
        }));
        notifyTabSync('doctor-admin');
      },

      toggleNotificationTemplate: (id) => {
        set(s => ({
          notifications: s.notifications.map(n => n.id === id ? {
            ...n,
            isEnabled: !n.isEnabled
          } : n)
        }));
        notifyTabSync('doctor-admin');
      },

      updateSettings: (newSettings) => {
        set(s => ({ settings: { ...s.settings, ...newSettings } }));
        notifyTabSync('doctor-admin');
      },

      terminateSession: (sessionId) => {
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        set(s => ({
          sessions: s.sessions.map(sess => sess.id === sessionId ? { ...sess, status: 'TERMINATED' } : sess),
          securityEvents: [
            {
              id: `ev-${Date.now()}`,
              timestamp: nowTime,
              eventType: 'THREAT_BLOCKED',
              severity: 'HIGH',
              sourceIp: s.sessions.find(x => x.id === sessionId)?.ipAddress || '0.0.0.0',
              description: `Superadmin manually terminated session ${sessionId} (${s.sessions.find(x => x.id === sessionId)?.userName})`,
              actionTaken: 'JWT Token Revoked & Socket Disconnected'
            },
            ...s.securityEvents
          ]
        }));
        notifyTabSync('doctor-admin');
      },

      triggerPanicLockdown: (activate) => {
        const nowTime = `${new Date().toLocaleDateString('en-GB')} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
        set(s => ({
          isPanicLockdown: activate,
          securityEvents: [
            {
              id: `ev-${Date.now()}`,
              timestamp: nowTime,
              eventType: 'ANOMALOUS_ACCESS',
              severity: 'CRITICAL',
              sourceIp: '127.0.0.1 (Admin Console)',
              description: activate
                ? 'GLOBAL PANIC LOCKDOWN INITIATED: Non-admin sessions frozen, database switched to READ-ONLY.'
                : 'GLOBAL PANIC LOCKDOWN LIFTED: Clinical terminals resumed normal operations.',
              actionTaken: activate ? 'All Active Tokens Invalidate Except Superadmin' : 'Normal Operations Restored'
            },
            ...s.securityEvents
          ]
        }));
        notifyTabSync('doctor-admin');
      },

      addHoliday: (holiday) => {
        const newHol: HolidaySchedule = {
          ...holiday,
          id: `hol-${Date.now()}`
        };
        set(s => ({ holidays: [...s.holidays, newHol] }));
        notifyTabSync('doctor-admin');
      },

      removeHoliday: (id) => {
        set(s => ({ holidays: s.holidays.filter(h => h.id !== id) }));
        notifyTabSync('doctor-admin');
      }
    }),
    {
      name: 'doctor-admin',
      storage: safeStorage,
    }
  )
);

export interface LabOrderState {
  orders: LabOrder[];
  createLabOrder: (order: Omit<LabOrder, 'id' | 'orderNumber' | 'orderedAt'>) => LabOrder;
  updateOrderStatus: (orderId: string, status: LabOrder['status']) => void;
  updateOrderItemStatus: (orderId: string, itemId: string, status: LabOrderItem['status']) => void;
  getOrdersByConsultation: (consultationId: string) => LabOrder[];
  getOrdersByPatient: (patientId: string) => LabOrder[];
}

export const useLabOrderStore = create<LabOrderState>()(
  persist(
    (set, get) => ({
      orders: INITIAL_LAB_ORDERS,
      createLabOrder: (order) => {
        const orderNumber = `LAB-ORD-${Date.now().toString().slice(-5)}`;
        const newOrder: LabOrder = {
          ...order,
          id: `ord-${Date.now()}`,
          orderNumber,
          orderedAt: new Date().toISOString(),
          items: order.items.map((item, idx) => ({
            ...item,
            id: item.id || `item-${Date.now()}-${idx}`
          }))
        };
        set(s => ({ orders: [newOrder, ...s.orders] }));
        notifyTabSync('doctor-lab-orders');
        return newOrder;
      },
      updateOrderStatus: (orderId, status) => {
        set(s => ({
          orders: s.orders.map(o => o.id === orderId ? { ...o, status } : o)
        }));
        notifyTabSync('doctor-lab-orders');
      },
      updateOrderItemStatus: (orderId, itemId, status) => {
        set(s => ({
          orders: s.orders.map(o => o.id === orderId ? {
            ...o,
            items: o.items.map(i => i.id === itemId ? { ...i, status } : i)
          } : o)
        }));
        notifyTabSync('doctor-lab-orders');
      },
      getOrdersByConsultation: (consultationId) => {
        return get().orders.filter(o => o.consultationId === consultationId);
      },
      getOrdersByPatient: (patientId) => {
        return get().orders.filter(o => o.patientId === patientId);
      }
    }),
    {
      name: 'doctor-lab-orders',
      storage: safeStorage,
    }
  )
);
