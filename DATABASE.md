# MedFlow Clinical OS — PostgreSQL Database Architecture & Design

## 1. Relational Database Overview

MedFlow Clinical OS uses an enterprise-grade **PostgreSQL 16** relational database schema designed to support high-throughput, multi-department outpatient clinics and day-care surgical facilities.

### Key Architectural Strengths:
- **ACID Compliance**: Full transactional guarantees for billing, pharmacy inventory batch decrement (FIFO), and appointment booking.
- **Relational Integrity**: Foreign key constraints ensure cascading cleanups (e.g., patient removal cascaded to opd queue, vitals, prescriptions).
- **Hybrid Relational + JSONB**: Structured relational tables for core queries, combined with PostgreSQL `JSONB` for flexible clinical constructs (e.g., ICD-10 code lists, chief complaints, physical examination matrices, digital consent signatures, and itemized invoice records).
- **Performance Optimized**: B-Tree indices on frequently queried clinical fields (`mrd_number`, `token_number`, `phone`, `status`, `doctor_id`, `patient_id`, `created_at`).

---

## 2. Entity-Relationship (ER) Architecture

```mermaid
erDiagram
    STAFF_USERS ||--o{ OPD_QUEUE : "handles"
    STAFF_USERS ||--o{ CONSULTATIONS : "conducts"
    PATIENTS ||--o{ OPD_QUEUE : "joins"
    PATIENTS ||--o{ VITALS : "has"
    PATIENTS ||--o{ CONSULTATIONS : "attends"
    PATIENTS ||--o{ APPOINTMENTS : "books"
    PATIENTS ||--o{ BILLING_INVOICES : "billed_to"
    PATIENTS ||--o{ FOLLOW_UP_TASKS : "recalled_for"

    OPD_QUEUE ||--o| VITALS : "records"
    OPD_QUEUE ||--o| CONSULTATIONS : "initiates"

    CONSULTATIONS ||--o{ PRESCRIPTIONS : "generates"
    CONSULTATIONS ||--o{ LAB_INVESTIGATIONS : "orders"
    CONSULTATIONS ||--o{ CLINICAL_PROCEDURES : "performs"
    CONSULTATIONS ||--o| BILLING_INVOICES : "creates"
    CONSULTATIONS ||--o{ FOLLOW_UP_TASKS : "triggers"

    CLINICAL_PROCEDURES ||--o{ PROCEDURE_IMAGES : "stores"
    BILLING_INVOICES ||--o{ BILLING_PAYMENTS : "settled_by"

    PHARMACY_INVENTORY ||--o{ PHARMACY_BATCHES : "contains"
    FOLLOW_UP_TASKS ||--o{ FOLLOW_UP_CALL_LOGS : "logs"
```

---

## 3. Database Tables Reference

| Table Name | Primary Key | Description | Key Foreign Keys |
| :--- | :--- | :--- | :--- |
| `staff_users` | `id` (VARCHAR) | Clinic doctors, nurses, cashiers, pharmacists, admins | None |
| `patients` | `id` (VARCHAR) | Demographics, MRD numbers, phone, allergies, history | None |
| `opd_queue` | `id` (VARCHAR) | Live token queue, priority, doctor cabin assignment | `patient_id` -> `patients(id)` |
| `vitals` | `id` (VARCHAR) | Nursing triage metrics (BP, Pulse, SpO2, BMI, MAP) | `patient_id`, `queue_id` |
| `consultations`| `id` (VARCHAR) | 7-tab doctor encounters, clinical notes, ICD-10 | `patient_id`, `queue_id` |
| `prescriptions`| `id` (VARCHAR) | Rx drug formulary, dosage, frequency, food relation | `consultation_id`, `patient_id` |
| `lab_investigations` | `id` (VARCHAR) | In-clinic & external lab orders & status | `consultation_id`, `patient_id` |
| `clinical_procedures` | `id` (VARCHAR) | Clinical procedures, costs, notes, digital consent | `consultation_id`, `patient_id` |
| `procedure_images` | `id` (VARCHAR) | Lesion photography & procedural comparison logs | `procedure_id`, `patient_id` |
| `appointments` | `id` (VARCHAR) | Future schedules, calendar slots, visit reasons | `patient_id` -> `patients(id)` |
| `billing_invoices` | `id` (VARCHAR) | Itemized patient bills, tax, discounts, balance | `patient_id`, `case_id` |
| `billing_payments` | `id` (VARCHAR) | Payment receipts (Cash, Card, UPI, Insurance) | `invoice_id` -> `billing_invoices`|
| `pharmacy_inventory` | `id` (VARCHAR) | Drug formulary master, stock, reorder levels | None |
| `pharmacy_batches` | `id` (VARCHAR) | FIFO batch tracking, expiry dates, quantities | `inventory_id` -> `pharmacy_inventory` |
| `pharmacy_dispensing`| `id` (VARCHAR) | Prescriptions fulfilled by dispensary officer | `patient_id` -> `patients(id)` |
| `follow_up_tasks`| `id` (VARCHAR) | Recall lists, doctor review intervals | `consultation_id`, `patient_id` |
| `follow_up_call_logs` | `id` (VARCHAR) | Outbound nursing call logs and patient responses | `task_id` -> `follow_up_tasks` |
| `audit_logs` | `id` (VARCHAR) | HIPAA / DISHA security audit event trail | None |

---

## 4. Connection & Environment Configuration

```ini
# PostgreSQL Connection String
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/medflow_db

# Specific Connection Parameters (Alternative)
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=medflow_db
DB_SSL=false
```

---

## 5. Migration & Seeding Commands

```bash
# Initialize schema and seed database
npm run db:setup

# Run schema migrations only
npm run db:migrate

# Seed sample clinical data
npm run db:seed
```
