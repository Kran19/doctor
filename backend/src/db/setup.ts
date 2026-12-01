import { runMigrations } from './migrate';
import { runSeed } from './seed';

async function setup() {
  console.log('=== Starting MedFlow Database Setup ===');
  await runMigrations();
  await runSeed();
  console.log('=== MedFlow Database Setup Complete ===');
}

setup().catch((err) => {
  console.error('Setup failed:', err);
  process.exit(1);
});
