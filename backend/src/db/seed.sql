-- ====================================================================
-- MedFlow Clinical OS — Initial Seed Data
-- Realistic Clinical Data for OPD, Doctors, Nurses, Reception, Pharmacy
-- ====================================================================

-- 1. Staff Users
INSERT INTO staff_users (id, email, password_hash, full_name, role, department, cabin, phone) VALUES
('usr-doc-1', 'dr.shah@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Dr. Arvind Shah', 'DOCTOR', 'Dermatology & Cosmetology', 'Cabin 1', '+91 98201 11223'),
('usr-doc-2', 'dr.mehta@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Dr. Priya Mehta', 'DOCTOR', 'General Medicine', 'Cabin 2', '+91 98201 22334'),
('usr-doc-3', 'dr.verma@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Dr. Rajesh Verma', 'DOCTOR', 'Orthopedics', 'Cabin 3', '+91 98201 33445'),
('usr-doc-4', 'dr.kapoor@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Dr. Ananya Kapoor', 'DOCTOR', 'Pediatrics', 'Cabin 4', '+91 98201 44556'),
('usr-nurse-1', 'sister.mary@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Sister Mary D''souza', 'NURSE', 'Nursing & Triage', 'Triage Desk', '+91 98201 55667'),
('usr-rec-1', 'reception@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Rohan Sharma', 'RECEPTIONIST', 'Front Desk', 'Reception 1', '+91 98201 66778'),
('usr-pharm-1', 'pharmacy@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Kavita Patel', 'PHARMACIST', 'Dispensary', 'Pharmacy Bay', '+91 98201 77889'),
('usr-admin-1', 'admin@medflow.clinic', '$2b$10$w8TqLz9x6Rz78g...mockhash', 'Administrator', 'ADMIN', 'Hospital Administration', 'Admin Office', '+91 98201 88990')
ON CONFLICT (id) DO NOTHING;

-- 2. Patients Master Directory
INSERT INTO patients (id, mrd_number, first_name, last_name, name, age, gender, phone, email, blood_group, address, city, state, pincode, emergency_contact_name, emergency_contact_phone, emergency_contact_relation, allergies, chronic_conditions, medical_history) VALUES
('pat-1', 'MRD-2026-0001', 'Sunita', 'Sharma', 'Sunita Sharma', 42, 'F', '+91 98201 55432', 'sunita.sharma@example.com', 'B+', '402 Sunrise Heights, MG Road', 'Mumbai', 'Maharashtra', '400001', 'Rajesh Sharma', '+91 98201 55430', 'Spouse', '["Penicillin", "Sulfa drugs"]'::jsonb, '["Hypertension"]'::jsonb, 'Known case of mild hypertension on Telmisartan 40mg once daily. Presented with eczema on left forearm.'),
('pat-2', 'MRD-2026-0002', 'Amit', 'Patel', 'Amit Patel', 35, 'M', '+91 98765 43210', 'amit.patel@example.com', 'O+', 'Flat 12, Krishna Garden, Andheri', 'Mumbai', 'Maharashtra', '400053', 'Nita Patel', '+91 98765 43211', 'Spouse', '[]'::jsonb, '[]'::jsonb, 'No prior chronic conditions. Complains of cystic acne and recurrent facial eruptions for 3 months.'),
('pat-3', 'MRD-2026-0003', 'Rajesh', 'Kumar', 'Rajesh Kumar', 58, 'M', '+91 97654 32109', 'rajesh.kumar@example.com', 'A+', 'Plot 88, Sector 17, Vashi', 'Navi Mumbai', 'Maharashtra', '400703', 'Suman Kumar', '+91 97654 32108', 'Spouse', '["NSAIDs"]'::jsonb, '["Type 2 Diabetes", "Dyslipidemia"]'::jsonb, 'Type 2 diabetic on Metformin 500mg BD. Chronic plaque psoriasis on both knees and elbows.'),
('pat-4', 'MRD-2026-0004', 'Pooja', 'Verma', 'Pooja Verma', 28, 'F', '+91 96543 21098', 'pooja.verma@example.com', 'AB+', 'B-304 Lake View Apartments, Powai', 'Mumbai', 'Maharashtra', '400076', 'Vikram Verma', '+91 96543 21099', 'Brother', '[]'::jsonb, '[]'::jsonb, 'Presents for chemical peel session and follow-up evaluation for post-inflammatory hyperpigmentation.'),
('pat-5', 'MRD-2026-0005', 'Vikram', 'Malhotra', 'Vikram Malhotra', 50, 'M', '+91 95432 10987', 'vikram.m@example.com', 'O-', 'Penthouse 9, Ocean Palms, Worli', 'Mumbai', 'Maharashtra', '400018', 'Anita Malhotra', '+91 95432 10988', 'Spouse', '["Aspirin"]'::jsonb, '["Hypertension"]'::jsonb, 'Severe seborrheic dermatitis on scalp with pruritus.')
ON CONFLICT (id) DO NOTHING;

-- 3. OPD Queue & Tokens
INSERT INTO opd_queue (id, token_number, case_id, patient_id, doctor_id, doctor_name, doctor_cabin, priority, status, visit_type, vitals_recorded, check_in_time) VALUES
('q-101', 'C001', 'case-2026-101', 'pat-1', 'usr-doc-1', 'Dr. Arvind Shah', 'Cabin 1', 'NORMAL', 'IN_SESSION', 'Consultation', TRUE, NOW() - INTERVAL '45 minutes'),
('q-102', 'C002', 'case-2026-102', 'pat-2', 'usr-doc-1', 'Dr. Arvind Shah', 'Cabin 1', 'NORMAL', 'WAITING', 'Consultation', TRUE, NOW() - INTERVAL '30 minutes'),
('q-103', 'C003', 'case-2026-103', 'pat-3', 'usr-doc-1', 'Dr. Arvind Shah', 'Cabin 1', 'URGENT', 'CALLING', 'Follow-Up', TRUE, NOW() - INTERVAL '20 minutes'),
('q-104', 'C004', 'case-2026-104', 'pat-4', 'usr-doc-1', 'Dr. Arvind Shah', 'Cabin 1', 'NORMAL', 'WAITING', 'Procedure', FALSE, NOW() - INTERVAL '10 minutes'),
('q-105', 'C005', 'case-2026-105', 'pat-5', 'usr-doc-1', 'Dr. Arvind Shah', 'Cabin 1', 'NORMAL', 'WAITING', 'Consultation', FALSE, NOW() - INTERVAL '5 minutes')
ON CONFLICT (id) DO NOTHING;

-- 4. Vitals Data
INSERT INTO vitals (id, patient_id, queue_id, case_id, bp_systolic, bp_diastolic, pulse_rate, temperature_f, spo2_percent, respiratory_rate, weight_kg, height_cm, bmi, mean_arterial_pressure, pain_score, recorded_by) VALUES
('vit-1', 'pat-1', 'q-101', 'case-2026-101', 124, 82, 74, 98.4, 99, 16, 64.5, 162.0, 24.6, 96.0, 2, 'Sister Mary D''souza'),
('vit-2', 'pat-2', 'q-102', 'case-2026-102', 118, 76, 70, 98.6, 98, 16, 72.0, 175.0, 23.5, 90.0, 1, 'Sister Mary D''souza'),
('vit-3', 'pat-3', 'q-103', 'case-2026-103', 136, 88, 80, 98.8, 97, 18, 81.0, 168.0, 28.7, 104.0, 4, 'Sister Mary D''souza')
ON CONFLICT (id) DO NOTHING;

-- 5. Consultations
INSERT INTO consultations (id, case_id, patient_id, queue_id, doctor_id, doctor_name, status, chief_complaints, hpi, provisional_diagnosis, final_diagnosis, icd10_codes, clinical_notes, return_interval_days, doctor_directives) VALUES
('cons-101', 'case-2026-101', 'pat-1', 'q-101', 'usr-doc-1', 'Dr. Arvind Shah', 'IN_PROGRESS', 
 '[{"complaint": "Itching and redness on left forearm", "duration": "2 weeks", "severity": "Moderate"}]'::jsonb,
 'Patient reports erythematous dry scaly patch over the flexor aspect of the left forearm with intense nocturnal itching.',
 'Subacute atopic eczema with mild xerosis',
 'Atopic Dermatitis (L20.9)',
 '["L20.9 - Atopic dermatitis, unspecified", "L85.3 - Xerosis cutis"]'::jsonb,
 'Advised mild soap-free cleanser, twice daily emollient application, and mild topical corticosteroid for 7 days.',
 7, 'Apply moisturiser immediately within 3 minutes of bathing. Review after 1 week.')
ON CONFLICT (id) DO NOTHING;

-- 6. Prescriptions
INSERT INTO prescriptions (id, consultation_id, case_id, patient_id, doctor_id, drug_name, generic_name, dosage, frequency, duration, route, food_relation, instructions, quantity) VALUES
('rx-1', 'cons-101', 'case-2026-101', 'pat-1', 'usr-doc-1', 'Mometasone Furoate 0.1% Cream', 'Mometasone Furoate', 'Apply thin film', '0-0-1', '7 days', 'Topical', 'Night', 'Apply thin layer on affected forearm lesion only at night', 1),
('rx-2', 'cons-101', 'case-2026-101', 'pat-1', 'usr-doc-1', 'Cetirizine 10mg Tablet', 'Cetirizine Hydrochloride', '10 mg', '0-0-1', '5 days', 'Oral', 'After Food', 'Take at bedtime for pruritus relief', 5),
('rx-3', 'cons-101', 'case-2026-101', 'pat-1', 'usr-doc-1', 'Ceramide Barrier Repair Lotion', 'Ceramides + Hyaluronic Acid', 'Liberal application', '1-0-1', '30 days', 'Topical', 'Anytime', 'Apply over body after shower while skin is damp', 1)
ON CONFLICT (id) DO NOTHING;

-- 7. Pharmacy Inventory
INSERT INTO pharmacy_inventory (id, item_code, drug_name, generic_name, category, dosage_form, strength, unit, cost_price, selling_price, reorder_level, total_stock, hsn_code) VALUES
('inv-1', 'DRUG-001', 'Paracetamol 650mg', 'Paracetamol', 'Analgesic', 'Tablet', '650mg', 'Strip (15 Tab)', 18.00, 32.50, 20, 250, '30049060'),
('inv-2', 'DRUG-002', 'Amoxicillin + Clavulanate 625mg', 'Amoxicillin & Potassium Clavulanate', 'Antibiotic', 'Tablet', '625mg', 'Strip (10 Tab)', 110.00, 185.00, 15, 80, '30041010'),
('inv-3', 'DRUG-003', 'Cetirizine 10mg', 'Cetirizine HCl', 'Antihistamine', 'Tablet', '10mg', 'Strip (10 Tab)', 8.50, 18.00, 25, 320, '30049099'),
('inv-4', 'DRUG-004', 'Mometasone Furoate 0.1% Cream 15g', 'Mometasone', 'Dermatology Topical', 'Cream', '0.1% w/w', 'Tube 15g', 95.00, 175.00, 10, 45, '30043200'),
('inv-5', 'DRUG-005', 'Ceramide Barrier Lotion 200ml', 'Ceramide Complex', 'Skin Care', 'Lotion', '200ml', 'Bottle', 280.00, 499.00, 8, 30, '33049990'),
('inv-6', 'DRUG-006', 'Pantoprazole 40mg', 'Pantoprazole Sodium', 'Gastrointestinal', 'Tablet', '40mg', 'Strip (10 Tab)', 45.00, 85.00, 20, 150, '30049099'),
('inv-7', 'DRUG-007', 'Telmisartan 40mg', 'Telmisartan', 'Cardiovascular', 'Tablet', '40mg', 'Strip (15 Tab)', 60.00, 115.00, 15, 90, '30049099'),
('inv-8', 'DRUG-008', 'Doxycycline 100mg', 'Doxycycline Hyclate', 'Antibiotic', 'Capsule', '100mg', 'Strip (10 Cap)', 35.00, 68.00, 12, 110, '30042099')
ON CONFLICT (id) DO NOTHING;

-- 8. Pharmacy Batches
INSERT INTO pharmacy_batches (id, inventory_id, batch_number, expiry_date, quantity, purchase_price, mrp) VALUES
('bat-1', 'inv-1', 'PCM-26B01', '2028-06-30', 250, 18.00, 35.00),
('bat-2', 'inv-2', 'AMC-26A09', '2027-12-31', 80, 110.00, 195.00),
('bat-3', 'inv-3', 'CTZ-26C12', '2028-04-30', 320, 8.50, 20.00),
('bat-4', 'inv-4', 'MMT-26D04', '2027-08-31', 45, 95.00, 180.00),
('bat-5', 'inv-5', 'CRM-26E02', '2027-11-30', 30, 280.00, 520.00)
ON CONFLICT (id) DO NOTHING;

-- 9. Billing Invoices
INSERT INTO billing_invoices (id, invoice_number, case_id, patient_id, patient_name, doctor_id, doctor_name, gross_amount, discount_amount, tax_amount, net_amount, paid_amount, balance_amount, payment_status, payment_mode, items) VALUES
('inv-101', 'INV-2026-0091', 'case-2026-091', 'pat-3', 'Rajesh Kumar', 'usr-doc-1', 'Dr. Arvind Shah', 1250.00, 0.00, 0.00, 1250.00, 1250.00, 0.00, 'PAID', 'UPI', 
 '[{"id": "item-1", "name": "Specialist Consultation Fee", "unitPrice": 800, "quantity": 1, "total": 800}, {"id": "item-2", "name": "Skin Scraping & KOH Mount", "unitPrice": 450, "quantity": 1, "total": 450}]'::jsonb),
('inv-102', 'INV-2026-0092', 'case-2026-092', 'pat-4', 'Pooja Verma', 'usr-doc-1', 'Dr. Arvind Shah', 2500.00, 250.00, 0.00, 2250.00, 2250.00, 0.00, 'PAID', 'CARD',
 '[{"id": "item-3", "name": "Glycolic Acid 35% Chemical Peel", "unitPrice": 2500, "quantity": 1, "total": 2500}]'::jsonb),
('inv-103', 'INV-2026-0093', 'case-2026-101', 'pat-1', 'Sunita Sharma', 'usr-doc-1', 'Dr. Arvind Shah', 800.00, 0.00, 0.00, 800.00, 0.00, 800.00, 'PENDING', NULL,
 '[{"id": "item-4", "name": "Standard Consultation Fee", "unitPrice": 800, "quantity": 1, "total": 800}]'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- 10. Appointments
INSERT INTO appointments (id, patient_id, patient_name, doctor_id, doctor_name, appointment_date, time_slot, visit_type, status, reason) VALUES
('apt-1', 'pat-1', 'Sunita Sharma', 'usr-doc-1', 'Dr. Arvind Shah', CURRENT_DATE + INTERVAL '7 days', '10:30 AM', 'Follow-Up', 'SCHEDULED', 'Follow-up for eczema response to topical mometasone'),
('apt-2', 'pat-4', 'Pooja Verma', 'usr-doc-1', 'Dr. Arvind Shah', CURRENT_DATE + INTERVAL '14 days', '11:00 AM', 'Procedure', 'SCHEDULED', 'Repeat Chemical Peel Session 2'),
('apt-3', 'pat-2', 'Amit Patel', 'usr-doc-1', 'Dr. Arvind Shah', CURRENT_DATE + INTERVAL '21 days', '11:30 AM', 'Follow-Up', 'SCHEDULED', 'Evaluate oral antibiotic response for cystic acne')
ON CONFLICT (id) DO NOTHING;

-- 11. Follow-Up Recalls
INSERT INTO follow_up_tasks (id, consultation_id, case_id, patient_id, doctor_id, doctor_name, due_date, return_interval, doctor_directives, status, priority) VALUES
('task-1', 'cons-101', 'case-2026-101', 'pat-1', 'usr-doc-1', 'Dr. Arvind Shah', CURRENT_DATE + INTERVAL '7 days', '7 days', 'Check eczema flare reduction and skin hydration status', 'PENDING', 'NORMAL'),
('task-2', 'cons-101', 'case-2026-091', 'pat-3', 'usr-doc-1', 'Dr. Arvind Shah', CURRENT_DATE + INTERVAL '3 days', '14 days', 'Review fasting blood sugar and psoriasis PASI score', 'PENDING', 'URGENT')
ON CONFLICT (id) DO NOTHING;
