# MedFlow Clinical OS — In-Depth System Documentation & Architecture Guide

> **Version:** 1.0.0 (Production-Ready)  
> **Core Framework:** Next.js 16.3.5 (Webpack Mode) | React 19.2.8 | TypeScript 5 | Zustand 5.0.15 | Tailwind CSS 4  
> **Deployment Target:** Windows / Linux Node.js V22+ Environment  

---

## 1. Executive System Overview

**MedFlow Clinical OS** is a unified, multi-department enterprise clinic management system designed for outpatient departments (OPD), specialty clinics, multi-doctor consultation centers, and day-care surgical facilities.

The platform provides end-to-end integration across **five distinct clinical roles** without breaking workflow continuity:

```mermaid
flowchart LR
    A["Front Desk / Reception\n(/reception)"] -->|"Token & Check-In"| B["Nursing & Triage\n(/nursing)"]
    B -->|"Vitals Recorded"| C["Doctor Consultation\n(/doctor)"]
    C -->|"Rx Prescription"| D["Pharmacy Dispensary\n(/medical)"]
    C -->|"Investigation Orders"| E["In-Clinic Lab\n(/reception/lab-upload)"]
    C -->|"Procedures & Consents"| F["Procedure Bay\n(In-Session Tabs)"]
    C -->|"Discharge & Billing"| G["Billing & Cashier\n(/reception/billing)"]
    C -->|"Recall Task"| H["Follow-Up Calls\n(/doctor/followup-call-list)"]
    A -.->|"Live OPD Queue Sync"| I["TV Display Signage\n(/waiting-screen)"]
```

---

## 2. Core Architectural Principles ("No Flow Break")

Every department operates on **shared reactive Zustand stores** backed by localStorage persistence via `PersistenceGate.tsx`. 

1. **Zero Data Loss on Refresh**: All queue changes, vitals entries, consultation notes, prescription drafts, inventory adjustments, and billing ledger entries are instantly saved to persistent state.
2. **Asynchronous Cross-Department Handoffs**:
   - Reception checking in a patient immediately notifies the Doctor and Nursing queues.
   - Nursing recording vitals updates the Doctor's queue card with green indicators.
   - Doctor finalizing Rx immediately sends the prescription to the Pharmacy dispensing queue.
   - Doctor generating invoice items automatically updates the Reception Cashier billing queue.
3. **Responsive Header Immunity**: Header bars use `flex-shrink: 0` on branding and profile sections, preventing viewport overflow, clipping, or lost action controls across laptops, tablets, and phones.

---

## 3. End-to-End Clinical Workflows

### 3.1 Patient Arrival & Reception Workflow
```mermaid
sequenceDiagram
    autonumber
    actor Patient
    actor Reception as Front Desk
    participant Store as useQueueStore / usePatientStore
    participant TV as Waiting TV (/waiting-screen)
    actor Doctor

    Patient->>Reception: Arrives at Clinic (Walk-in or Booked)
    Reception->>Store: Search Patient or Register New (MRD generated)
    Reception->>Store: Check-In -> Assign Doctor & Token (e.g., C001)
    Store->>TV: Chime + Display "Token C001 Assigned to Cabin 1"
    Store->>Doctor: Queue Card appears under "Arrived / Waiting"
```

1. **Registration & MRD**: Unique Medical Record Number (`MRD-YYYY-XXXX`) generated with demographic details, contact info, blood group, allergies, and emergency contact.
2. **Walk-in Check-in**: Patient assigned to specific Doctor Cabin (1 to 4) with token format `C00X`.
3. **Queue Channeling**: Online booking vs. walk-in patients tagged appropriately with priority status (`NORMAL`, `URGENT`, `EMERGENCY`).

---

### 3.2 Nursing Triage & Vitals Entry
```mermaid
sequenceDiagram
    autonumber
    actor Nurse
    participant Store as useQueueStore / usePatientStore
    actor Doctor

    Nurse->>Store: Open /nursing/vitals
    Nurse->>Store: Enter BP, Pulse, Temp, SpO2, Weight, Height, BMI
    Store->>Store: vitalsRecorded = true, calculate BMI & MAP
    Store-->>Doctor: OPD Queue Card turns green with recorded vitals
```

- Nursing staff records vital signs before the doctor consultation.
- Automatic calculations:
  $$\text{BMI} = \frac{\text{Weight (kg)}}{(\text{Height (m)})^2}$$
  $$\text{MAP (Mean Arterial Pressure)} = \text{DBP} + \frac{\text{SBP} - \text{DBP}}{3}$$
- Abnormal vitals trigger visual alert tags on the doctor's queue dashboard.

---

### 3.3 Doctor Consultation — 7-Tab Workspace
The doctor encounter workspace at `/doctor/consultation/[caseId]` contains 7 specialized clinical tabs:

| Tab | Name | Primary Functions | Data Outputs |
| :--- | :--- | :--- | :--- |
| **Tab 1** | **Vitals & Triage** | Review nursing vitals, record re-check vitals, pain score, allergy flags | Updated encounter vitals object |
| **Tab 2** | **Clinical Notes & EHR** | Chief complaints, duration, HPI, past history, physical exam, provisional & final ICD-10 diagnosis | Clinical summary document |
| **Tab 3** | **Rx & Prescriptions** | Drug formulary search, dosage, frequency (`1-0-1`), duration, route, food relation, interaction checking | Prescription order record |
| **Tab 4** | **Lab & Diagnostics** | In-clinic & external lab investigation catalog selection, urgent specimen flags | Lab order with requisition ID |
| **Tab 5** | **Procedures & Consent** | Clinical procedure selection, lesion photography upload, pre/post procedure comparison, digital consent sign | Digital consent PDF & image logs |
| **Tab 6** | **Follow-Up Scheduling** | Recall date calculation, return intervals (`7d`, `14d`, `30d`), outbound nursing call directives | Follow-up task in call list |
| **Tab 7** | **Billing & Encounter** | Consultation fee, procedure charges, consumable items, payment mode, pharmacy handoff | Final bill invoice & pharmacy Rx |

```mermaid
stateDiagram-v2
    [*] --> Tab1_Vitals
    Tab1_Vitals --> Tab2_Notes: Next
    Tab2_Notes --> Tab3_Prescription: Next
    Tab3_Prescription --> Tab4_Investigations: Next
    Tab4_Investigations --> Tab5_Procedures: Next
    Tab5_Procedures --> Tab6_FollowUp: Next
    Tab6_FollowUp --> Tab7_Billing: Complete Encounter
    Tab7_Billing --> [*]: Finalize & Discharge
```

---

### 3.4 Pharmacy & Dispensary Workflow
1. Prescription automatically routes to `/medical/dispensing`.
2. Pharmacy officer reviews prescribed drugs, dosage totals, and available batch inventory.
3. System matches FIFO batches, checks expiry, and calculates dispense subtotals.
4. Completing dispense decrements stock quantities in `useInventoryStore` and updates batch ledgers in `usePharmacyStore`.

---

### 3.5 Billing & Cashier Desk Workflow
1. Case moves to `BILLING_PENDING` status.
2. Reception Cashier reviews itemized bill:
   - Doctor Consultation Fee
   - Procedure Fees (from Tab 5)
   - Pharmacy Prescriptions (from Tab 3/Dispensary)
   - Lab Investigations (from Tab 4)
3. Supports Partial, Full, or FOC (Free of Cost) waivers.
4. Generates standard 80mm thermal receipt or A4 printable tax invoice.

---

### 3.6 Follow-up Call & Recall Workflow
1. Doctor schedules recall in Tab 6 with due date and directives.
2. Appears on `/doctor/followup-call-list` and `/nursing/followup`.
3. Outbound calls logged with timestamp, agent note, and outcome:
   - `CALLED` (Confirmed attending)
   - `RESCHEDULED` (Patient requested new date)
   - `NO_SHOW` (Missed appointment)
   - `COMPLETED` (Follow-up completed)

---

## 4. State Management Architecture (Zustand)

All stores reside in `src/store/index.ts`:

| Store Hook | State Managed | Key Actions |
| :--- | :--- | :--- |
| `usePatientStore` | Patient demographic master directory | `addPatient`, `updatePatient`, `getPatientById` |
| `useQueueStore` | Real-time OPD queue & token state | `addToQueue`, `updateStatus`, `setCallingEntry`, `resumeFromHold` |
| `useConsultationStore` | Active 7-tab encounter session | `initSession`, `updateTab`, `completeSession` |
| `useAppointmentStore` | Scheduled future bookings | `bookAppointment`, `cancelAppointment`, `reschedule` |
| `useBillingStore` | Invoices, payments, receipts, ledger | `createBill`, `updateBill`, `recordPayment` |
| `useInventoryStore` | Drug stock, reorder levels, batches | `adjustStock`, `deductBatch`, `checkLowStock` |
| `usePharmacyStore` | Dispensary orders & batch tracking | `dispensePrescription`, `quarantineBatch` |
| `useFollowUpStore` | Recalls, outbound call logs | `addTask`, `addCallLog`, `updateStatus` |
| `useAdminStore` | Staff HRMS, security, audit trail | `logSecurityEvent`, `managePermissions` |
| `useLabStore` | Investigation catalog & reports | `uploadReport`, `linkReportToCase` |

---

## 5. Portal Layouts & Responsive Design

Each portal utilizes a dedicated layout component styled to match its clinical focus:

```
src/components/
├── DoctorLayout.tsx     → Doctor Portal (#036d92 Clinical Blue)
├── ReceptionLayout.tsx  → Front Desk Portal (#EA580C Orange)
├── NursingLayout.tsx    → Nursing & Triage (#059669 Emerald)
├── MedicalLayout.tsx    → Pharmacy & Dispensary (#059669 Teal)
└── AdminLayout.tsx      → Medical Director (#1E1B4B Indigo)
```

### 5.1 Responsive Header Architecture
To ensure headers never overflow on standard 1366×768 or 1280×800 laptops:
- **Large Desktop (≥ 1240px)**: Displays all primary and secondary navigation links.
- **Laptop / Compact Desktop (1025px – 1239px)**:
  - Secondary tabs collapse into a **"MORE ▾"** dropdown with active link indicator.
  - Doctor subtitle (`Dermatology • Room 1`) hides, leaving name and avatar.
  - Right profile section (`.doctor-header-right`) enforces `flex-shrink: 0`.
- **Tablets & iPads (≤ 1024px)**:
  - Horizontal menu hides.
  - Hamburger button (`.doctor-mobile-menu-btn`) toggles slide-out off-canvas drawer.
- **Mobile Phones (≤ 640px)**:
  - Compact header (54px), avatar-only profile pill, fullscreen toggle hidden.

---

## 6. Interface Modifications & Streamlining Log

During recent refinements, several non-essential widgets and redundant columns were removed to streamline clinic speed:

1. **Floating Staff Chat Widgets Completely Removed**:
   - Removed floating toggle buttons and chat drawers from `DoctorLayout`, `ReceptionLayout`, `NursingLayout`, `MedicalLayout`, and `AdminLayout`.
   - Eliminates background UI clutter and unneeded websocket polling.
2. **Doctor Dashboard Stock Alert Banner Removed**:
   - Removed `doctor-stock-alert` banner from `/doctor/dashboard` to prioritize patient queue visibility.
3. **Emergency & On-Hold Banners Removed**:
   - Removed redundant duplicate emergency arrival alert and on-hold banners from `/doctor/dashboard`; emergency triage is handled directly within the live OPD queue.
4. **Follow-Up Call List Table Columns Streamlined**:
   - Removed `PRIORITY` and `STATUS` columns from the `/doctor/followup-call-list` table; status is already organized via top filter tabs (`All Due`, `Today's Due`, `Pending`, `Missed`, `Completed`).

---

## 7. Verification & Production Build Status

The application compiles cleanly with zero TypeScript errors and zero bundle warnings:

```bash
npm run build
# Output:
# ▲ Next.js 16.3.5 (webpack)
# ✓ Compiled successfully
# ✓ Finished TypeScript
# ✓ Generating static pages (61/61)
# Route (app): 61 routes (static + dynamic) compiled cleanly
```

---

## 8. Development & Maintenance Commands

```bash
# Start Development Server
npm run dev

# Production Build
npm run build

# Start Production Server
npm run start

# Run E2E Test Suite (Playwright)
npm run test:e2e
```
