-- ====================================================================
-- MedFlow Clinical OS — Production Clean Seed
-- Contains only baseline clinic staff accounts (zero demo patient data)
-- ====================================================================

INSERT INTO staff_users (id, email, password_hash, full_name, role, department, cabin, phone) VALUES
('usr-admin-1', 'admin@medflow.health', 'scrypt:medflow_static_seed_salt_v1:0000000000000000', 'Clinic Administrator', 'ADMIN', 'Hospital Administration', 'Admin Office', '')
ON CONFLICT (id) DO NOTHING;
