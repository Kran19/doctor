import { Pool, PoolClient, PoolConfig } from 'pg';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/medflow_db';

const poolConfig: PoolConfig = {
  connectionString,
  ssl: process.env.DB_SSL === 'true'
    ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
    : undefined,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 3000,
};

export const pool = new Pool(poolConfig);

let isPgConnected = false;
let hasCheckedPg = false;

// Fallback in-memory / JSON store for zero-downtime resilience when Postgres is offline
function getFallbackStorePath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data/medflow_db/fallback_state.json'),
    path.resolve(process.cwd(), '../data/medflow_db/fallback_state.json'),
    path.resolve(__dirname, '../../../data/medflow_db/fallback_state.json'),
    path.resolve(__dirname, '../../../../data/medflow_db/fallback_state.json')
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.dirname(c))) return c;
  }
  return candidates[0];
}

const fallbackStorePath = getFallbackStorePath();


function getFallbackStore(): Record<string, any[]> {
  try {
    if (fs.existsSync(fallbackStorePath)) {
      const content = fs.readFileSync(fallbackStorePath, 'utf-8');
      return JSON.parse(content);
    }
  } catch {}
  return {
    staff_users: [],
    patients: [],
    opd_queue: [],
    vitals: [],
    consultations: [],
    prescriptions: [],
    lab_investigations: [],
    clinical_procedures: [],
    procedure_images: [],
    appointments: [],
    billing_invoices: [],
    billing_payments: [],
    pharmacy_inventory: [],
    pharmacy_batches: [],
    pharmacy_dispensing: [],
    follow_up_tasks: [],
    follow_up_call_logs: [],
    audit_logs: [],
  };
}

function saveFallbackStore(data: Record<string, any[]>): void {
  try {
    const dir = path.dirname(fallbackStorePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fallbackStorePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[FallbackStore] Failed to save fallback data:', err);
  }
}

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    isPgConnected = true;
    hasCheckedPg = true;
    return true;
  } catch (err: any) {
    isPgConnected = false;
    hasCheckedPg = true;
    return false;
  }
}

export function isPostgresAvailable(): boolean {
  return isPgConnected;
}

export async function query(text: string, params: any[] = []): Promise<{ rows: any[]; rowCount: number }> {
  try {
    const raw: any = await pool.query(text, params);
    const res = Array.isArray(raw) ? raw[raw.length - 1] : raw;
    const rows = Array.isArray(res?.rows) ? res.rows : [];
    isPgConnected = true;
    return { rows, rowCount: res?.rowCount ?? rows.length };
  } catch (err: any) {
    if (!hasCheckedPg || !isPgConnected) {
      console.warn(`[Database] PostgreSQL query bypassed (${err.message}). Using local store handler.`);
    } else {
      console.error('[Database] Query execution error:', err.message);
    }
    throw err;
  }
}

/**
 * Executes a callback inside an atomic PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export { getFallbackStore, saveFallbackStore };
