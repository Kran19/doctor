-- ====================================================================
-- MedFlow Clinical OS — Enterprise PostgreSQL Relational Database Schema
-- Multi-department Clinic & Outpatient Management System
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- --------------------------------------------------------------------
-- 1. Staff & User Authentication
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_users (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('DOCTOR', 'NURSE', 'RECEPTIONIST', 'PHARMACIST', 'ADMIN')),
    department VARCHAR(100),
    cabin VARCHAR(50),
    phone VARCHAR(50),
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_role ON staff_users(role);
CREATE INDEX IF NOT EXISTS idx_staff_email ON staff_users(email);

-- --------------------------------------------------------------------
-- 2. Patients Master Directory (MRD)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patients (
    id VARCHAR(64) PRIMARY KEY,
    mrd_number VARCHAR(50) UNIQUE NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    last_name VARCHAR(100),
    name VARCHAR(255) NOT NULL,
    age INTEGER NOT NULL CHECK (age >= 0 AND age <= 130),
    gender VARCHAR(20) NOT NULL CHECK (gender IN ('M', 'F', 'Other')),
    phone VARCHAR(50) NOT NULL,
    email VARCHAR(255),
    blood_group VARCHAR(10),
    marital_status VARCHAR(50),
    occupation VARCHAR(150),
    language VARCHAR(50) DEFAULT 'English',
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    pincode VARCHAR(20),
    emergency_contact_name VARCHAR(255),
    emergency_contact_phone VARCHAR(50),
    emergency_contact_relation VARCHAR(50),
    allergies JSONB DEFAULT '[]'::jsonb,
    chronic_conditions JSONB DEFAULT '[]'::jsonb,
    medical_history TEXT,
    special_notes JSONB DEFAULT '[]'::jsonb,
    tags JSONB DEFAULT '[]'::jsonb,
    is_foc BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patients_mrd ON patients(mrd_number);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(name);

-- --------------------------------------------------------------------
-- 3. Real-time OPD Queue & Token Flow
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opd_queue (
    id VARCHAR(64) PRIMARY KEY,
    token_number VARCHAR(20) NOT NULL,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64),
    doctor_name VARCHAR(255),
    doctor_cabin VARCHAR(50),
    priority VARCHAR(20) DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'URGENT', 'EMERGENCY')),
    status VARCHAR(30) DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'CALLING', 'IN_SESSION', 'ON_HOLD', 'BILLING_PENDING', 'COMPLETED', 'CANCELLED', 'SKIPPED', 'NO_SHOW', 'MISSED')),
    visit_type VARCHAR(50) DEFAULT 'Consultation' CHECK (visit_type IN ('Consultation', 'Follow-Up', 'Procedure', 'Emergency', 'MR Visit')),
    vitals_recorded BOOLEAN DEFAULT FALSE,
    complaints_recorded BOOLEAN DEFAULT FALSE,
    check_in_time TIMESTAMPTZ DEFAULT NOW(),
    called_time TIMESTAMPTZ,
    session_start_time TIMESTAMPTZ,
    session_end_time TIMESTAMPTZ,
    triage_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_queue_status ON opd_queue(status);
CREATE INDEX IF NOT EXISTS idx_queue_doctor ON opd_queue(doctor_id);
CREATE INDEX IF NOT EXISTS idx_queue_patient ON opd_queue(patient_id);
CREATE INDEX IF NOT EXISTS idx_queue_case ON opd_queue(case_id);
CREATE INDEX IF NOT EXISTS idx_queue_token ON opd_queue(token_number);

-- --------------------------------------------------------------------
-- 4. Clinical Triage & Vital Signs
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vitals (
    id VARCHAR(64) PRIMARY KEY,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    queue_id VARCHAR(64) REFERENCES opd_queue(id) ON DELETE SET NULL,
    case_id VARCHAR(64),
    bp_systolic INTEGER,
    bp_diastolic INTEGER,
    pulse_rate INTEGER,
    temperature_f NUMERIC(4, 1),
    spo2_percent INTEGER,
    respiratory_rate INTEGER,
    weight_kg NUMERIC(5, 2),
    height_cm NUMERIC(5, 2),
    bmi NUMERIC(4, 1),
    mean_arterial_pressure NUMERIC(5, 1),
    pain_score INTEGER DEFAULT 0,
    blood_glucose_mgdl INTEGER,
    notes TEXT,
    recorded_by VARCHAR(255),
    recorded_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vitals_patient ON vitals(patient_id);
CREATE INDEX IF NOT EXISTS idx_vitals_case ON vitals(case_id);

-- --------------------------------------------------------------------
-- 5. Doctor Consultations (7-Tab Clinical Encounters)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS consultations (
    id VARCHAR(64) PRIMARY KEY,
    case_id VARCHAR(64) UNIQUE NOT NULL,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    queue_id VARCHAR(64) REFERENCES opd_queue(id) ON DELETE SET NULL,
    doctor_id VARCHAR(64),
    doctor_name VARCHAR(255),
    status VARCHAR(30) DEFAULT 'IN_PROGRESS' CHECK (status IN ('DRAFT', 'IN_PROGRESS', 'COMPLETED', 'LOCKED')),
    chief_complaints JSONB DEFAULT '[]'::jsonb,
    hpi TEXT,
    past_medical_history TEXT,
    physical_examination JSONB DEFAULT '{}'::jsonb,
    provisional_diagnosis TEXT,
    final_diagnosis TEXT,
    icd10_codes JSONB DEFAULT '[]'::jsonb,
    clinical_notes TEXT,
    investigation_advice TEXT,
    return_interval_days INTEGER,
    return_date DATE,
    doctor_directives TEXT,
    started_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consultation_case ON consultations(case_id);
CREATE INDEX IF NOT EXISTS idx_consultation_patient ON consultations(patient_id);
CREATE INDEX IF NOT EXISTS idx_consultation_doctor ON consultations(doctor_id);

-- --------------------------------------------------------------------
-- 6. Prescriptions (Formulary & Dispensing Orders)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS prescriptions (
    id VARCHAR(64) PRIMARY KEY,
    consultation_id VARCHAR(64) REFERENCES consultations(id) ON DELETE CASCADE,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64),
    drug_name VARCHAR(255) NOT NULL,
    generic_name VARCHAR(255),
    dosage VARCHAR(100),
    frequency VARCHAR(100),
    duration VARCHAR(100),
    route VARCHAR(50) DEFAULT 'Oral',
    food_relation VARCHAR(100),
    instructions TEXT,
    quantity INTEGER DEFAULT 1,
    is_dispensed BOOLEAN DEFAULT FALSE,
    dispensed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_case ON prescriptions(case_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON prescriptions(patient_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_dispensed ON prescriptions(is_dispensed);

-- --------------------------------------------------------------------
-- 7. Lab Investigations & Diagnostic Orders
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lab_investigations (
    id VARCHAR(64) PRIMARY KEY,
    consultation_id VARCHAR(64) REFERENCES consultations(id) ON DELETE SET NULL,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    test_code VARCHAR(50),
    test_name VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    price NUMERIC(10, 2) DEFAULT 0,
    is_urgent BOOLEAN DEFAULT FALSE,
    instructions TEXT,
    status VARCHAR(30) DEFAULT 'ORDERED' CHECK (status IN ('ORDERED', 'COLLECTED', 'PROCESSING', 'COMPLETED', 'CANCELLED')),
    specimen_type VARCHAR(100),
    collected_at TIMESTAMPTZ,
    result_summary TEXT,
    report_file_url TEXT,
    ordered_by VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lab_patient ON lab_investigations(patient_id);
CREATE INDEX IF NOT EXISTS idx_lab_case ON lab_investigations(case_id);
CREATE INDEX IF NOT EXISTS idx_lab_status ON lab_investigations(status);

-- --------------------------------------------------------------------
-- 8. Clinical Procedures & Consent Documents
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS clinical_procedures (
    id VARCHAR(64) PRIMARY KEY,
    consultation_id VARCHAR(64) REFERENCES consultations(id) ON DELETE SET NULL,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    procedure_name VARCHAR(255) NOT NULL,
    procedure_code VARCHAR(50),
    category VARCHAR(100),
    cost NUMERIC(10, 2) DEFAULT 0,
    notes TEXT,
    complications TEXT,
    performed_by VARCHAR(255),
    consent_signed BOOLEAN DEFAULT FALSE,
    consent_signed_at TIMESTAMPTZ,
    consent_signature_data TEXT,
    consent_form_data JSONB DEFAULT '{}'::jsonb,
    sessions JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proc_case ON clinical_procedures(case_id);
CREATE INDEX IF NOT EXISTS idx_proc_patient ON clinical_procedures(patient_id);

-- --------------------------------------------------------------------
-- 9. Procedure & Lesion Photography Records
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS procedure_images (
    id VARCHAR(64) PRIMARY KEY,
    procedure_id VARCHAR(64) REFERENCES clinical_procedures(id) ON DELETE CASCADE,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    image_type VARCHAR(50) DEFAULT 'LESION',
    image_url TEXT NOT NULL,
    body_site VARCHAR(100),
    notes TEXT,
    captured_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_images_case ON procedure_images(case_id);
CREATE INDEX IF NOT EXISTS idx_images_patient ON procedure_images(patient_id);

-- --------------------------------------------------------------------
-- 10. Appointments & Future Schedules
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
    id VARCHAR(64) PRIMARY KEY,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    patient_name VARCHAR(255),
    doctor_id VARCHAR(64),
    doctor_name VARCHAR(255),
    appointment_date DATE NOT NULL,
    time_slot VARCHAR(50) NOT NULL,
    visit_type VARCHAR(50) DEFAULT 'Consultation',
    status VARCHAR(30) DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'ARRIVED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED', 'MISSED')),
    reason TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments(doctor_id);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);

-- --------------------------------------------------------------------
-- 11. Billing Invoices & Financial Ledgers
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS billing_invoices (
    id VARCHAR(64) PRIMARY KEY,
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    patient_name VARCHAR(255),
    doctor_id VARCHAR(64),
    doctor_name VARCHAR(255),
    gross_amount NUMERIC(10, 2) DEFAULT 0,
    discount_amount NUMERIC(10, 2) DEFAULT 0,
    tax_amount NUMERIC(10, 2) DEFAULT 0,
    net_amount NUMERIC(10, 2) DEFAULT 0,
    paid_amount NUMERIC(10, 2) DEFAULT 0,
    balance_amount NUMERIC(10, 2) DEFAULT 0,
    payment_status VARCHAR(30) DEFAULT 'PENDING' CHECK (payment_status IN ('PAID', 'PARTIAL', 'PENDING', 'FOC')),
    payment_mode VARCHAR(50),
    items JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    invoice_date TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_invoice_num ON billing_invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_billing_patient ON billing_invoices(patient_id);
CREATE INDEX IF NOT EXISTS idx_billing_case ON billing_invoices(case_id);
CREATE INDEX IF NOT EXISTS idx_billing_status ON billing_invoices(payment_status);

-- --------------------------------------------------------------------
-- 12. Billing Payment Transactions & Receipts
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS billing_payments (
    id VARCHAR(64) PRIMARY KEY,
    invoice_id VARCHAR(64) NOT NULL REFERENCES billing_invoices(id) ON DELETE CASCADE,
    receipt_number VARCHAR(50) UNIQUE NOT NULL,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE SET NULL,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    payment_mode VARCHAR(50) NOT NULL CHECK (payment_mode IN ('CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'INSURANCE')),
    transaction_reference VARCHAR(100),
    received_by VARCHAR(255),
    payment_date TIMESTAMPTZ DEFAULT NOW(),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_invoice ON billing_payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_receipt ON billing_payments(receipt_number);

-- --------------------------------------------------------------------
-- 13. Pharmacy Formulary & Drug Inventory
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pharmacy_inventory (
    id VARCHAR(64) PRIMARY KEY,
    item_code VARCHAR(50) UNIQUE NOT NULL,
    drug_name VARCHAR(255) NOT NULL,
    generic_name VARCHAR(255),
    category VARCHAR(100),
    dosage_form VARCHAR(100),
    strength VARCHAR(100),
    unit VARCHAR(50) DEFAULT 'Strips',
    cost_price NUMERIC(10, 2) DEFAULT 0,
    selling_price NUMERIC(10, 2) DEFAULT 0,
    reorder_level INTEGER DEFAULT 10,
    total_stock INTEGER DEFAULT 0,
    hsn_code VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_code ON pharmacy_inventory(item_code);
CREATE INDEX IF NOT EXISTS idx_inventory_name ON pharmacy_inventory(drug_name);

-- --------------------------------------------------------------------
-- 14. Pharmacy FIFO Batches & Expiry Dates
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pharmacy_batches (
    id VARCHAR(64) PRIMARY KEY,
    inventory_id VARCHAR(64) NOT NULL REFERENCES pharmacy_inventory(id) ON DELETE CASCADE,
    batch_number VARCHAR(100) NOT NULL,
    expiry_date DATE NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    purchase_price NUMERIC(10, 2) DEFAULT 0,
    mrp NUMERIC(10, 2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batches_inventory ON pharmacy_batches(inventory_id);
CREATE INDEX IF NOT EXISTS idx_batches_expiry ON pharmacy_batches(expiry_date);

-- --------------------------------------------------------------------
-- 15. Pharmacy Dispensing Log
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pharmacy_dispensing (
    id VARCHAR(64) PRIMARY KEY,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64),
    dispensed_items JSONB DEFAULT '[]'::jsonb,
    total_amount NUMERIC(10, 2) DEFAULT 0,
    dispensed_by VARCHAR(255),
    dispensed_at TIMESTAMPTZ DEFAULT NOW(),
    status VARCHAR(30) DEFAULT 'COMPLETED',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispensing_case ON pharmacy_dispensing(case_id);
CREATE INDEX IF NOT EXISTS idx_dispensing_patient ON pharmacy_dispensing(patient_id);

-- --------------------------------------------------------------------
-- 16. Outbound Follow-up Recalls & Directives
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS follow_up_tasks (
    id VARCHAR(64) PRIMARY KEY,
    consultation_id VARCHAR(64) REFERENCES consultations(id) ON DELETE CASCADE,
    case_id VARCHAR(64),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id VARCHAR(64),
    doctor_name VARCHAR(255),
    due_date DATE NOT NULL,
    return_interval VARCHAR(50),
    doctor_directives TEXT,
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CALLED', 'RESCHEDULED', 'MISSED', 'COMPLETED')),
    priority VARCHAR(20) DEFAULT 'NORMAL',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_followup_due ON follow_up_tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_followup_status ON follow_up_tasks(status);

-- --------------------------------------------------------------------
-- 17. Follow-Up Call Logs
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS follow_up_call_logs (
    id VARCHAR(64) PRIMARY KEY,
    task_id VARCHAR(64) NOT NULL REFERENCES follow_up_tasks(id) ON DELETE CASCADE,
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    caller_name VARCHAR(255),
    call_outcome VARCHAR(50) NOT NULL,
    patient_response TEXT,
    new_followup_date DATE,
    notes TEXT,
    called_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_logs_task ON follow_up_call_logs(task_id);

-- --------------------------------------------------------------------
-- 18. Audit Trails & System Logs
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64),
    user_name VARCHAR(255),
    action VARCHAR(100) NOT NULL,
    resource VARCHAR(100) NOT NULL,
    resource_id VARCHAR(64),
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_resource ON audit_logs(resource, resource_id);

-- --------------------------------------------------------------------
-- 19. Treatment Protocols & Multi-Session Plans
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS treatment_protocols (
    id VARCHAR(64) PRIMARY KEY,
    case_id VARCHAR(64) UNIQUE NOT NULL,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE CASCADE,
    protocol JSONB DEFAULT '{}'::jsonb,
    sessions JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_protocols_case ON treatment_protocols(case_id);
CREATE INDEX IF NOT EXISTS idx_protocols_patient ON treatment_protocols(patient_id);

-- --------------------------------------------------------------------
-- 20. Unified Pharmacy & Procedure Supplies Requests (Doctor -> Pharmacy)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pharmacy_requests (
    id VARCHAR(64) PRIMARY KEY,
    case_id VARCHAR(64) UNIQUE NOT NULL,
    patient_id VARCHAR(64),
    patient_name VARCHAR(255) NOT NULL,
    mrd_number VARCHAR(64),
    doctor_name VARCHAR(255),
    medicines JSONB DEFAULT '[]'::jsonb,
    procedure_supplies JSONB DEFAULT '[]'::jsonb,
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED')),
    requested_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pharmacy_requests_case ON pharmacy_requests(case_id);
CREATE INDEX IF NOT EXISTS idx_pharmacy_requests_status ON pharmacy_requests(status);
