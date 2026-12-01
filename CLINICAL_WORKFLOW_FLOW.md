# MedFlow Clinical OS — Complete Patient Flow & Operational Guide

This document provides complete, step-by-step operational documentation of how a patient moves through **MedFlow Clinical OS** from physical clinic arrival to discharge and post-visit recall.

---

## 🗺️ High-Level Clinical Journey Overview

```mermaid
flowchart TD
    A["Patient Physical Arrival at Clinic"] --> B["1. Receptionist Desk\n(/reception/register & checkin)"]
    B -->|Generates MRD & Token C00X| C["2. Waiting Lounge TV Display\n(/waiting-screen)"]
    B -->|Queued for Triage| D["3. Nursing Station\n(/nursing/vitals)"]
    D -->|Records Vitals, BMI, MAP| E["OPD Queue: vitals_recorded = true"]
    E --> F["4. Doctor Consultation Room\n(/doctor/queue)"]
    F -->|Doctor clicks 'Call Patient'| G["TV Screen: Audio Chime + 'Calling to Cabin 1'"]
    G -->|Patient enters Cabin| H["5. Doctor In-Session Consultation\n(/doctor/consultation/:caseId)"]
    
    subgraph DoctorSteps ["Doctor Consultation — 7 Clinical Tabs"]
        H1["Tab 1: Chief Complaints & HPI"]
        H2["Tab 2: Lab & Diagnostic Investigations"]
        H3["Tab 3: Prescriptions / E-Rx"]
        H4["Tab 4: Clinical Procedures & Digital Consent"]
        H5["Tab 5: Clinical Photography / Lesion Log"]
        H6["Tab 6: Diagnosis & Outbound Recall Setup"]
        H7["Tab 7: Consultation Summary & Directives"]
        H1 --> H2 --> H3 --> H4 --> H5 --> H6 --> H7
    end
    H --> DoctorSteps
    
    DoctorSteps -->|Doctor Finalizes Encounter| I["Queue Status: BILLING_PENDING"]
    I --> J["6. Pharmacy Station\n(/medical/dispensing)"]
    J -->|Dispenses Drugs, Decrements Batch Stock| K["7. Cashier / Billing Desk\n(/reception/billing)"]
    K -->|Collects Payment: UPI/Cash/Card| L["Queue Status: COMPLETED\nReceipt Generated"]
    L --> M["8. Follow-up Recall Management\n(/doctor/followup-call-list)"]
    M -->|Day 7 Outbound Nurse Call Logged| N["Patient Journey Concluded"]
```

---

## 🏥 Stage-by-Stage Operational Walkthrough

### 1. Receptionist Desk: Patient Arrival & Registration
- **Panel URL**: `/reception/register` & `/reception/checkin`
- **User Role**: Receptionist / Front-Desk Staff
- **Workflow**:
  1. Patient walks into the clinic.
  2. Receptionist opens `/reception/register`:
     - Checks if patient already has an existing MRD by searching name or mobile number.
     - For new patients, system calls `GET /api/patients/next-mrd` and generates an auto-incremented Medical Record Number (e.g. `MRD-2026-0006`).
     - Fills Demographics: Full Name, Age, Gender, Mobile, Email, Blood Group, Address, Emergency Contact.
     - Captures Clinical Warnings: Drug Allergies (e.g. *Penicillin, Aspirin*), Chronic Conditions (e.g. *Type 2 Diabetes, Hypertension*), Past Medical/Surgical History.
     - Submits form -> `POST /api/patients`.
  3. Receptionist navigates to `/reception/checkin`:
     - Selects Doctor (e.g. *Dr. Arvind Shah*) and Doctor Cabin (e.g. *Cabin 1*).
     - Selects Visit Type: *Consultation / Follow-up / Procedure*.
     - Sets Priority: *NORMAL / URGENT / EMERGENCY*.
     - Adds Front-Desk Triage notes.
     - Submits check-in -> `POST /api/queue/checkin`.
     - System creates a unique Token (e.g. `C006`) and Encounter Case ID (e.g. `case-2026-748`).

---

### 2. Waiting Lounge TV Display
- **Panel URL**: `/waiting-screen`
- **User Role**: Public Display / Patients in Waiting Hall
- **Workflow**:
  1. Fullscreen display with high-contrast UI for readability across the waiting room.
  2. Subscribed to live queue updates (`GET /api/queue?status=WAITING`).
  3. Displays:
     - **Currently Calling**: Patient Token, Patient Name, Assigned Cabin with visual pulsating highlight.
     - **Waiting List**: Token sequence, estimated wait time, assigned Doctor.
  4. Audio chime announces whenever a doctor clicks **Call Patient**.

---

### 3. Nursing Station: Triage & Vitals
- **Panel URL**: `/nursing/vitals`
- **User Role**: Staff Nurse / Triage Officer
- **Workflow**:
  1. Nurse calls patient to the triage booth before doctor consultation.
  2. Measures and records baseline hemodynamic vitals:
     - Systolic Blood Pressure (SBP) & Diastolic Blood Pressure (DBP) (mmHg)
     - Pulse Rate (bpm)
     - Oral / Tympanic Body Temperature (°F)
     - Oxygen Saturation (SpO2 %)
     - Respiratory Rate (breaths/min)
     - Weight (kg) & Height (cm)
     - Blood Glucose (mg/dL) & Pain Score (0–10 Numeric Rating Scale)
  3. System automatically calculates clinical indices on input change:
     $$\text{BMI} = \frac{\text{Weight (kg)}}{(\text{Height (m)})^2}$$
     $$\text{MAP} = \text{DBP} + \frac{\text{SBP} - \text{DBP}}{3}$$
  4. Nurse clicks **Save Vitals** -> `POST /api/vitals`.
  5. The queue item automatically flags `vitals_recorded = true`.

---

### 4. Doctor Station: Queue Management
- **Panel URL**: `/doctor/queue`
- **User Role**: Attending Physician / Specialist
- **Workflow**:
  1. Doctor sees real-time list of waiting patients assigned to their cabin.
  2. Triage vitals status badge (`Vitals Done` / `Pending`) is visibly indicated.
  3. Doctor clicks **Call Patient**:
     - System updates queue status: `PATCH /api/queue/:id/status` -> `CALLING`.
     - The TV Waiting Screen triggers audio notification chime: *"Token C006, please proceed to Cabin 1"*.
  4. When patient steps into Cabin, Doctor clicks **Start Consultation**:
     - Status updates to `IN_SESSION`.
     - Active session lock prevents concurrent edits.
     - Automatically opens the consultation workspace for that Case ID.

---

### 5. Doctor Station: Consultation Workspace (7 Clinical Tabs)
- **Panel URL**: `/doctor/consultation/[caseId]`
- **User Role**: Attending Physician / Specialist

The consultation panel is partitioned into 7 modular, autosaving clinical tabs:

#### 🔹 Tab 1: Chief Complaints & HPI (History of Present Illness)
- **Symptoms & Duration**: Enter symptoms, onset, duration, and severity (e.g. *Severe pruritic vesicular lesions on anterior neck x 2 days*).
- **HPI Narrative**: Detailed clinical narrative of the illness progression.
- **Review of Systems & Past History**: View pre-populated allergies and comorbidities from patient registration.

#### 🔹 Tab 2: Lab & Diagnostic Investigations
- **Order Tests**: Complete Blood Count (CBC), Serum IgE, KOH Skin Scraping, Allergy Patch Tests.
- **Specimen Instructions**: Fasting status, sample collection notes, urgent turnaround requests.

#### 🔹 Tab 3: Prescriptions / E-Rx
- **Medication Search**: Search formulary by brand name or generic name (e.g. *Levocetirizine 5mg, Mometasone 0.1% Cream*).
- **Dosage & Route**: Dosage (e.g. 1 Tab), Frequency (OD/BD/TDS/SOS), Duration (days), Route (Oral/Topical).
- **Safety Checks**: Automatic cross-check against patient recorded drug allergies (e.g. flags alert if Penicillin is prescribed to Penicillin-allergic patient).

#### 🔹 Tab 4: Clinical Procedures & Digital Consent
- **Procedure Scheduling**: Minor surgeries, biopsy, cryotherapy, wound debridement, laser session.
- **Digital Informed Consent**:
  - Interactive HTML canvas for on-screen digital signature by patient or legal guardian.
  - Pre-procedure risk disclosure checklist (e.g. anesthesia risks, scarring, post-op infection).
  - Witness identification and digital timestamping.
  - Submits -> `POST /api/procedures/case/:caseId`.

#### 🔹 Tab 5: Clinical Photography & Lesion Log
- **Visual Medical Documentation**: Upload or camera-capture lesion / surgical site images before and after procedure.
- **Orientation Tagging**: Anatomical location tagging (e.g. *Anterior cervical triangle, bilateral forearms*).

#### 🔹 Tab 6: Diagnosis & Outbound Recall Setup
- **Provisional & Final Diagnosis**: Search ICD-10 code catalog (e.g. *L23.9 — Allergic Contact Dermatitis*).
- **Return Interval**: Select follow-up timeframe (*3 days, 7 days, 14 days, 1 month*).
- **Doctor Directives**: Precise instructions for home care, medication taper, warning signs to visit emergency.

#### 🔹 Tab 7: Consultation Summary & Finalize Encounter
- **Review Summary**: Aggregated single-page review of all complaints, vitals, procedures, Rx, and diagnosis.
- **Print / PDF Generation**: Generate official Clinical Case Sheet with doctor digital signature.
- **Finalize Encounter**:
  - Doctor clicks **Finalize Consultation** -> `POST /api/consultations/:caseId/complete`.
  - Consultation status transitions to `COMPLETED`.
  - Queue status automatically advances to `BILLING_PENDING`.
  - Auto-routes medication orders to Pharmacy and billable items to Cashier.

---

### 6. Pharmacy Station: Dispensing & Inventory Control
- **Panel URL**: `/medical/dispensing`
- **User Role**: Pharmacist
- **Workflow**:
  1. Pharmacist opens active prescription queue.
  2. Finds case prescriptions sent directly from Doctor's Tab 3.
  3. Verifies dosage, selects batch number (e.g. `BATCH-LC-2026`), and inspects expiry dates.
  4. Clicks **Dispense Medications** -> `POST /api/pharmacy/dispense`.
  5. Inventory stock automatically decrements in the database.
  6. Prints label instructions for the patient.

---

### 7. Reception & Cashier Desk: Billing & Payment Settlement
- **Panel URL**: `/reception/billing`
- **User Role**: Cashier / Accounts Officer
- **Workflow**:
  1. Cashier sees patient in `BILLING_PENDING` queue.
  2. System auto-compiles an itemized invoice:
     - Consultation Fee (e.g. ₹500)
     - Procedure Charges (e.g. Punch Biopsy ₹1,500)
     - Dispensed Pharmacy Drugs (e.g. ₹249)
     - Gross Amount: ₹2,249 | Discount: ₹49 | Net Payable: ₹2,200
  3. Collects payment via **Cash**, **UPI QR**, or **Credit/Debit Card**:
     - Records payment transaction reference -> `POST /api/billing/:invoiceId/payment`.
  4. System marks invoice as `PAID` and generates official tax receipt (e.g. `REC-929763`).
  5. **Queue Completion**: System automatically marks patient OPD status as `COMPLETED`.

---

### 8. Follow-up Recall Management: Outbound Tele-Care
- **Panel URL**: `/doctor/followup-call-list`
- **User Role**: Staff Nurse / Tele-Coordinator
- **Workflow**:
  1. Due-date list lists all patients whose doctor-assigned return interval has arrived (e.g. Day 7).
  2. Nurse clicks on patient profile:
     - Views doctor directives and previous diagnosis.
     - Dials patient phone number.
  3. Nurse records outbound call outcome:
     - Status: `CALLED` / `RESCHEDULED` / `NO_ANSWER`.
     - Patient Response: Symptoms improvement, adverse reactions, appointment confirmation.
     - Submits log -> `POST /api/followup/:taskId/call-log`.

---

## ⚡ Automated Testing & Verification

The complete 8-stage clinical workflow can be tested and verified end-to-end at any time using the automated test suite:

```bash
# Run the complete clinical workflow test suite
npm run test:flow
```

### What `npm run test:flow` Validates:
1. System Health Probe & Database Status (`GET /api/health`).
2. Registration of patient with demographics & allergies (`POST /api/patients`).
3. Queue Check-In, token allocation, doctor cabin assignment (`POST /api/queue/checkin`).
4. Live TV Waiting screen queue presentation (`GET /api/queue?status=WAITING`).
5. Nursing triage vitals, automated BMI & MAP calculation (`POST /api/vitals`).
6. Doctor calls patient (`PATCH /api/queue/:id/status` -> `CALLING`).
7. Doctor starts session (`PATCH /api/queue/:id/status` -> `IN_SESSION`).
8. 7-Tab clinical encounter completion, digital consent signing, and encounter finalization (`POST /api/consultations/:caseId/complete`).
9. Pharmacy prescription dispensing & stock decrement (`POST /api/pharmacy/dispense`).
10. Cashier billing invoice generation, payment settlement, and automatic queue completion (`POST /api/billing/:id/payment`).
11. Outbound follow-up tele-recall scheduling & call logging (`POST /api/followup/:id/call-log`).
12. Multi-entity cross-table relational integrity audit across all 5 database records.
