import fs from 'fs';
import path from 'path';
import { pool, checkDatabaseConnection, getFallbackStore, saveFallbackStore } from '../config/database';

export async function runSeed() {
  console.log('[Seed] Checking PostgreSQL database connection...');
  const connected = await checkDatabaseConnection();

  let seedSqlPath = path.resolve(__dirname, 'seed.sql');
  if (!fs.existsSync(seedSqlPath)) {
    seedSqlPath = path.resolve(__dirname, '../../src/db/seed.sql');
  }

  if (connected && fs.existsSync(seedSqlPath)) {
    const seedSql = fs.readFileSync(seedSqlPath, 'utf-8');
    console.log('[Seed] Executing seed.sql on PostgreSQL database...');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(seedSql);
      await client.query('COMMIT');
      console.log('[Seed] ✅ PostgreSQL clinical seed data populated successfully!');
    } catch (error: any) {
      await client.query('ROLLBACK');
      console.error('[Seed] ❌ Error executing seed:', error.message);
    } finally {
      client.release();
    }
  } else {
    console.warn('[Seed] ⚠️  PostgreSQL is not reachable. Initializing fallback dataset for resilient dev mode.');
  }

  // Also seed fallback store for resilience
  initializeFallbackData();
}

function initializeFallbackData() {
  const store = getFallbackStore();
  if (store.patients && store.patients.length > 0) {
    console.log('[Seed] Fallback dataset already initialized.');
    return;
  }

  const initialPatients = [
    {
      id: 'pat-1',
      mrd_number: 'MRD-2026-0001',
      first_name: 'Sunita',
      last_name: 'Sharma',
      name: 'Sunita Sharma',
      age: 42,
      gender: 'F',
      phone: '+91 98201 55432',
      email: 'sunita.sharma@example.com',
      blood_group: 'B+',
      address: '402 Sunrise Heights, MG Road',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400001',
      emergency_contact_name: 'Rajesh Sharma',
      emergency_contact_phone: '+91 98201 55430',
      emergency_contact_relation: 'Spouse',
      allergies: ['Penicillin', 'Sulfa drugs'],
      chronic_conditions: ['Hypertension'],
      medical_history: 'Known case of mild hypertension on Telmisartan 40mg once daily.',
      special_notes: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'pat-2',
      mrd_number: 'MRD-2026-0002',
      first_name: 'Amit',
      last_name: 'Patel',
      name: 'Amit Patel',
      age: 35,
      gender: 'M',
      phone: '+91 98765 43210',
      email: 'amit.patel@example.com',
      blood_group: 'O+',
      address: 'Flat 12, Krishna Garden, Andheri',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400053',
      emergency_contact_name: 'Nita Patel',
      emergency_contact_phone: '+91 98765 43211',
      emergency_contact_relation: 'Spouse',
      allergies: [],
      chronic_conditions: [],
      medical_history: 'Cystic acne and recurrent facial eruptions for 3 months.',
      special_notes: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'pat-3',
      mrd_number: 'MRD-2026-0003',
      first_name: 'Rajesh',
      last_name: 'Kumar',
      name: 'Rajesh Kumar',
      age: 58,
      gender: 'M',
      phone: '+91 97654 32109',
      email: 'rajesh.kumar@example.com',
      blood_group: 'A+',
      address: 'Plot 88, Sector 17, Vashi',
      city: 'Navi Mumbai',
      state: 'Maharashtra',
      pincode: '400703',
      emergency_contact_name: 'Suman Kumar',
      emergency_contact_phone: '+91 97654 32108',
      emergency_contact_relation: 'Spouse',
      allergies: ['NSAIDs'],
      chronic_conditions: ['Type 2 Diabetes', 'Dyslipidemia'],
      medical_history: 'Type 2 diabetic on Metformin 500mg BD. Chronic plaque psoriasis.',
      special_notes: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];

  const initialQueue = [
    {
      id: 'q-101',
      token_number: 'C001',
      case_id: 'case-2026-101',
      patient_id: 'pat-1',
      doctor_id: 'usr-doc-1',
      doctor_name: 'Dr. Arvind Shah',
      doctor_cabin: 'Cabin 1',
      priority: 'NORMAL',
      status: 'IN_SESSION',
      visit_type: 'Consultation',
      vitals_recorded: true,
      check_in_time: new Date(Date.now() - 45 * 60000).toISOString(),
    },
    {
      id: 'q-102',
      token_number: 'C002',
      case_id: 'case-2026-102',
      patient_id: 'pat-2',
      doctor_id: 'usr-doc-1',
      doctor_name: 'Dr. Arvind Shah',
      doctor_cabin: 'Cabin 1',
      priority: 'NORMAL',
      status: 'WAITING',
      visit_type: 'Consultation',
      vitals_recorded: true,
      check_in_time: new Date(Date.now() - 30 * 60000).toISOString(),
    },
    {
      id: 'q-103',
      token_number: 'C003',
      case_id: 'case-2026-103',
      patient_id: 'pat-3',
      doctor_id: 'usr-doc-1',
      doctor_name: 'Dr. Arvind Shah',
      doctor_cabin: 'Cabin 1',
      priority: 'URGENT',
      status: 'CALLING',
      visit_type: 'Follow-Up',
      vitals_recorded: true,
      check_in_time: new Date(Date.now() - 20 * 60000).toISOString(),
    },
  ];

  const initialVitals = [
    {
      id: 'vit-1',
      patient_id: 'pat-1',
      queue_id: 'q-101',
      case_id: 'case-2026-101',
      bp_systolic: 124,
      bp_diastolic: 82,
      pulse_rate: 74,
      temperature_f: 98.4,
      spo2_percent: 99,
      respiratory_rate: 16,
      weight_kg: 64.5,
      height_cm: 162.0,
      bmi: 24.6,
      mean_arterial_pressure: 96.0,
      pain_score: 2,
      recorded_by: "Sister Mary D'souza",
      recorded_at: new Date().toISOString(),
    },
    {
      id: 'vit-2',
      patient_id: 'pat-2',
      queue_id: 'q-102',
      case_id: 'case-2026-102',
      bp_systolic: 118,
      bp_diastolic: 76,
      pulse_rate: 70,
      temperature_f: 98.6,
      spo2_percent: 98,
      respiratory_rate: 16,
      weight_kg: 72.0,
      height_cm: 175.0,
      bmi: 23.5,
      mean_arterial_pressure: 90.0,
      pain_score: 1,
      recorded_by: "Sister Mary D'souza",
      recorded_at: new Date().toISOString(),
    },
  ];

  const initialInventory = [
    { id: 'inv-1', item_code: 'DRUG-001', drug_name: 'Paracetamol 650mg', generic_name: 'Paracetamol', category: 'Analgesic', dosage_form: 'Tablet', strength: '650mg', unit: 'Strip (15 Tab)', cost_price: 18, selling_price: 32.5, reorder_level: 20, total_stock: 250 },
    { id: 'inv-2', item_code: 'DRUG-002', drug_name: 'Amoxicillin + Clavulanate 625mg', generic_name: 'Amoxicillin & Clavulanate', category: 'Antibiotic', dosage_form: 'Tablet', strength: '625mg', unit: 'Strip (10 Tab)', cost_price: 110, selling_price: 185, reorder_level: 15, total_stock: 80 },
    { id: 'inv-3', item_code: 'DRUG-003', drug_name: 'Cetirizine 10mg', generic_name: 'Cetirizine HCl', category: 'Antihistamine', dosage_form: 'Tablet', strength: '10mg', unit: 'Strip (10 Tab)', cost_price: 8.5, selling_price: 18, reorder_level: 25, total_stock: 320 },
    { id: 'inv-4', item_code: 'DRUG-004', drug_name: 'Mometasone Furoate 0.1% Cream 15g', generic_name: 'Mometasone', category: 'Dermatology Topical', dosage_form: 'Cream', strength: '0.1% w/w', unit: 'Tube 15g', cost_price: 95, selling_price: 175, reorder_level: 10, total_stock: 45 },
  ];

  const initialInvoices = [
    {
      id: 'inv-101',
      invoice_number: 'INV-2026-0091',
      case_id: 'case-2026-091',
      patient_id: 'pat-3',
      patient_name: 'Rajesh Kumar',
      doctor_id: 'usr-doc-1',
      doctor_name: 'Dr. Arvind Shah',
      gross_amount: 1250,
      discount_amount: 0,
      tax_amount: 0,
      net_amount: 1250,
      paid_amount: 1250,
      balance_amount: 0,
      payment_status: 'PAID',
      payment_mode: 'UPI',
      items: [
        { id: 'item-1', name: 'Specialist Consultation Fee', unitPrice: 800, quantity: 1, total: 800 },
        { id: 'item-2', name: 'Skin Scraping & KOH Mount', unitPrice: 450, quantity: 1, total: 450 }
      ],
      created_at: new Date().toISOString(),
    }
  ];

  store.patients = initialPatients;
  store.opd_queue = initialQueue;
  store.vitals = initialVitals;
  store.pharmacy_inventory = initialInventory;
  store.billing_invoices = initialInvoices;

  saveFallbackStore(store);
  console.log('[Seed] ✅ Fallback store initialized with realistic OPD seed data.');
}

if (require.main === module) {
  runSeed().then(() => process.exit(0)).catch(() => process.exit(1));
}
