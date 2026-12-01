import fs from 'fs';
import path from 'path';
import { pool, checkDatabaseConnection } from '../config/database';

export async function runMigrations() {
  console.log('[Migration] Checking PostgreSQL database connection...');
  const connected = await checkDatabaseConnection();

  if (!connected) {
    console.warn('[Migration] ⚠️  PostgreSQL server is not reachable on configured port (e.g. 5432).');
    console.warn('[Migration] When PostgreSQL is running, run "npm run db:migrate" to apply schema.');
    return false;
  }

  let schemaPath = path.resolve(__dirname, 'schema.sql');
  if (!fs.existsSync(schemaPath)) {
    schemaPath = path.resolve(__dirname, '../db/schema.sql');
  }
  if (!fs.existsSync(schemaPath)) {
    schemaPath = path.resolve(__dirname, '../../src/db/schema.sql');
  }
  if (!fs.existsSync(schemaPath)) {
    console.error(`[Migration] Schema file not found at ${schemaPath}`);
    return false;
  }

  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  console.log('[Migration] Executing schema.sql on PostgreSQL...');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schemaSql);
    await client.query('COMMIT');
    console.log('[Migration] ✅ PostgreSQL schema migrated successfully! All 18 tables and indexes ready.');
    return true;
  } catch (error: any) {
    await client.query('ROLLBACK');
    console.error('[Migration] ❌ Error executing migration:', error.message);
    throw error;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  runMigrations().then(() => process.exit(0)).catch(() => process.exit(1));
}
