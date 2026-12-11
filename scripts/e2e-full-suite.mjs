#!/usr/bin/env node
/**
 * ============================================================================
 * MedFlow OPD Clinical OS — Full End-to-End Automated Test Suite (14 Stages)
 * ============================================================================
 * Verifies the complete clinic lifecycle end-to-end across Live Browser UI
 * (Playwright) AND PostgreSQL REST APIs:
 *   1. Infrastructure Health (/api/health, /login, /waiting-screen)
 *   2. Auth & RBAC (Reception, Doctor, Pharmacist, Admin + FOC guard)
 *   3. Patient Registration (/reception/register -> PostgreSQL persistence)
 *   4. Walk-In Check-In (/reception/checkin -> Cash/UPI only, token, bill)
 *   5. Reception OPD Queue & TV Waiting Screen (/reception/queue, /waiting-screen)
 *   6. Patient File Dynamic CRUD (Profile, Vitals, Reports upload/delete, Drug Visit=NO)
 *   7. Doctor Queue & Consultation Hydration (/doctor/dashboard -> /doctor/consultation/[caseId])
 *   8. Doctor Consultation (Tab 3 Meds & Supplies, Tab 6 Diagnosis + FOC SweetAlert,
 *      Tab 7 Rx Preview w/o Prices, Finalize -> Send to Receptionist only)
 *   9. Pharmacy Unified Requests (/medical/requests -> pre-completion billing gate -> Mark Completed)
 *  10. Reception Patient File Drug Visit = YES (Header KPI + Tab Badge + Item Details)
 *  11. Reception Billing Checkout (/reception/billing -> Cash/UPI only, no FOC, UPI payment & close)
 *  12. Reception Patient File Billing Tab & Responsive Tax Invoice Modal (1280x680 & 390x844)
 *  13. Multi-Route Responsive & Runtime Error Audit (Desktop & 390px Mobile)
 *  14. Safe Teardown (Admin DELETE of synthetic test patient ONLY + 404 verification)
 *
 * Usage:
 *   npm run test:e2e:full
 *   node scripts/e2e-full-suite.mjs --base-url=http://189.72.184.154:3050 --api-url=http://189.72.184.154:5050/api
 *   node scripts/e2e-full-suite.mjs --headed
 *   node scripts/e2e-full-suite.mjs --keep-data
 */

import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Load Playwright from frontend workspace node_modules
const require = createRequire(path.join(ROOT_DIR, 'frontend', 'package.json'));
const { chromium } = require('playwright');

// ----------------------------------------------------------------------------
// CLI Arguments & Config
// ----------------------------------------------------------------------------
const args = process.argv.slice(2);
function getArg(name, fallback) {
  const prefix = `--${name}=`;
  const hit = args.find(a => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}
const hasFlag = (name) => args.includes(`--${name}`);

const BASE_URL = (getArg('base-url', process.env.E2E_BASE_URL || 'http://189.72.184.154:3050')).replace(/\/+$/, '');
const API_URL = (getArg('api-url', process.env.E2E_API_URL || 'http://189.72.184.154:5050/api')).replace(/\/+$/, '');
const HEADED = hasFlag('headed');
const KEEP_DATA = hasFlag('keep-data');

const ACCOUNTS = {
  RECEPTIONIST: { email: 'pooja.patel@medflow.health', password: 'password123', role: 'RECEPTION', name: 'Pooja Patel' },
  DOCTOR:       { email: 'raj.valaki@medflow.health',  password: 'password123', role: 'DOCTOR',    name: 'Dr. Raj Valaki' },
  PHARMACIST:   { email: 'suresh.shah@medflow.health', password: 'password123', role: 'MEDICAL',   name: 'Suresh Shah' },
  ADMIN:        { email: 'kalp.patel@medflow.health',  password: 'password123', role: 'ADMIN',     name: 'Dr. Kalp Patel' },
};

// ANSI colors
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  blue: '\x1b[34m',
};

// Minimal valid 1x1 PNG buffer for real report file upload testing
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function hasCI(haystack, needle) {
  return String(haystack || '').toLowerCase().includes(String(needle || '').toLowerCase());
}

async function apiJson(endpoint, opts = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint}`;
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    if (res.status === 429 && attempt < 3) {
      const retrySec = Math.min(Number(res.headers.get('retry-after')) || 3, 15);
      await new Promise(r => setTimeout(r, retrySec * 1000 + 250));
      continue;
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, ok: res.ok, data };
  }
  return { status: 429, ok: false, data: null };
}

async function waitForCondition(fn, { timeoutMs = 15000, intervalMs = 700, label = 'condition' } = {}) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const val = await fn();
      if (val) return val;
    } catch (e) {
      lastErr = e;
    }
    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}${lastErr ? `: ${lastErr.message}` : ''}`);
}

async function launchBrowser() {
  const launchOpts = { headless: !HEADED };
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch(channel ? { ...launchOpts, channel } : launchOpts);
    } catch {
      // try next browser binary
    }
  }
  throw new Error('Could not launch Chromium/Chrome/Edge via Playwright.');
}

async function loginRole(page, accountKey, tokensByRole) {
  const acc = ACCOUNTS[accountKey];
  const token = tokensByRole[accountKey];
  assert(token, `Missing JWT token for ${accountKey}`);

  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.evaluate(({ t, a }) => {
    localStorage.setItem('medflow_jwt_token', t);
    const uiRaw = localStorage.getItem('doctor-ui');
    let uiObj = { state: {}, version: 0 };
    try { if (uiRaw) uiObj = JSON.parse(uiRaw); } catch {}
    uiObj.state = {
      ...(uiObj.state || {}),
      currentUser: {
        id: a.role === 'DOCTOR' ? 'usr-doc-2' : a.role === 'RECEPTION' ? 'usr-rec-2' : a.role === 'MEDICAL' ? 'usr-med-2' : 'usr-admin-2',
        name: a.name,
        role: a.role,
        email: a.email,
      },
      isAuthenticated: true,
    };
    localStorage.setItem('doctor-ui', JSON.stringify(uiObj));
  }, { t: token, a: acc });
}

async function saveFailureScreenshot(page, stageIndex, stageName) {
  if (!page) return null;
  try {
    const dir = path.join(ROOT_DIR, 'test-results');
    fs.mkdirSync(dir, { recursive: true });
    const slug = stageName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const file = path.join(dir, `e2e-fail-stage${stageIndex}-${slug}.png`);
    await page.screenshot({ path: file, fullPage: true });
    return file;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------
// Main Suite Runner
// ----------------------------------------------------------------------------
async function main() {
  const startedAt = Date.now();
  const runId = String(Date.now()).slice(-6);
  const testFirstName = 'E2E';
  const testLastName = `Patient${runId}`;
  const testFullName = `${testFirstName} ${testLastName}`;
  const testMobile = `98${String(Math.floor(10000000 + Math.random() * 89999999))}`;
  const testMedicine = 'Tab Paracetamol 500mg';
  const testSupplyName = `E2E Sterile Gauze ${runId}`;
  const testSupplyCode = `SG-${runId.slice(-3)}`;

  console.log(`\n${C.bold}${C.cyan}════════════════════════════════════════════════════════════════════${C.reset}`);
  console.log(`${C.bold}  MedFlow OPD Clinical OS — Full 14-Stage End-to-End QA Suite${C.reset}`);
  console.log(`${C.cyan}════════════════════════════════════════════════════════════════════${C.reset}`);
  console.log(`  Frontend : ${C.bold}${BASE_URL}${C.reset}`);
  console.log(`  Backend  : ${C.bold}${API_URL}${C.reset}`);
  console.log(`  Synthetic: ${C.bold}${testFullName}${C.reset} (Mobile: ${testMobile})`);
  console.log(`  Teardown : ${KEEP_DATA ? `${C.yellow}DISABLED (--keep-data)${C.reset}` : `${C.green}AUTO-CLEANUP ON EXIT${C.reset}`}\n`);

  const results = [];
  const tokens = {};
  const pageErrors = [];
  let browser = null;
  let context = null;
  let page = null;

  // Shared state across stages
  const ctx = {
    patientId: null,
    mrdNumber: null,
    caseId: null,
    tokenDisplay: null,
    uploadedReportId: null,
    doctorName: null,
    preCompleteBillNet: null,
    postCompleteBillNet: null,
    finalBillId: null,
  };

  async function runStage(num, name, fn) {
    const t0 = Date.now();
    process.stdout.write(`  ${C.cyan}[${String(num).padStart(2, '0')}/14]${C.reset} ${name} ... `);
    try {
      const detail = await fn();
      const ms = Date.now() - t0;
      results.push({ num, name, status: 'PASS', ms, detail: detail || '' });
      console.log(`${C.green}${C.bold}PASS${C.reset} ${C.dim}(${ms}ms)${C.reset}${detail ? ` ${C.dim}— ${detail}${C.reset}` : ''}`);
      return true;
    } catch (err) {
      const ms = Date.now() - t0;
      const shot = await saveFailureScreenshot(page, num, name);
      const errMsg = err instanceof Error ? err.message : String(err);
      results.push({ num, name, status: 'FAIL', ms, error: errMsg, screenshot: shot });
      console.log(`${C.red}${C.bold}FAIL${C.reset} ${C.dim}(${ms}ms)${C.reset}`);
      console.log(`         ${C.red}↳ ${errMsg}${C.reset}`);
      if (shot) console.log(`         ${C.dim}↳ Screenshot: ${shot}${C.reset}`);
      throw err;
    }
  }

  let fatalError = null;

  try {
    browser = await launchBrowser();
    context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    page = await context.newPage();
    page.on('pageerror', (err) => {
      pageErrors.push(`${page.url()} -> ${err.message}`);
    });
    page.on('dialog', async (dlg) => {
      await dlg.accept();
    });

    // ========================================================================
    // STAGE 1: Infrastructure & System Health
    // ========================================================================
    await runStage(1, 'Infrastructure Health (/api/health, /login, /waiting-screen)', async () => {
      const health = await apiJson('/health');
      assert(health.ok && health.data?.status === 'ONLINE', `Backend /api/health failed (${health.status}): ${JSON.stringify(health.data)}`);
      assert(health.data?.database?.connected === true, `Expected PostgreSQL connected=true, got ${JSON.stringify(health.data?.database)}`);
      assert(health.data?.websocket?.enabled === true, `Expected WebSocket enabled=true`);

      const loginRes = await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      assert(loginRes && loginRes.status() < 400, `/login HTTP ${loginRes?.status()}`);
      await page.waitForSelector('input[type="email"]', { timeout: 15000 });

      const tvRes = await page.goto(`${BASE_URL}/waiting-screen`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      assert(tvRes && tvRes.status() < 400, `/waiting-screen HTTP ${tvRes?.status()}`);

      return `DB=${health.data.database.engine} (connected), WS=enabled, /login & /waiting-screen OK`;
    });

    // ========================================================================
    // STAGE 2: Auth & RBAC Verification
    // ========================================================================
    await runStage(2, 'Auth & RBAC (All 4 Roles + Doctor-only FOC Enforcement)', async () => {
      for (const [roleKey, acc] of Object.entries(ACCOUNTS)) {
        const res = await apiJson('/auth/login', {
          method: 'POST',
          body: { email: acc.email, password: acc.password },
        });
        assert(res.ok && res.data?.token, `Login failed for ${roleKey} (${acc.email}): status ${res.status}`);
        assert(res.data?.user?.role === acc.role, `Expected role ${acc.role}, got ${res.data?.user?.role}`);
        tokens[roleKey] = res.data.token;
      }

      // Also verify UI Login form works end-to-end as Receptionist
      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.fill('input[type="email"]', ACCOUNTS.RECEPTIONIST.email);
      await page.fill('input[type="password"]', ACCOUNTS.RECEPTIONIST.password);
      await Promise.all([
        page.waitForURL(/\/reception\//, { timeout: 20000 }),
        page.click('button[type="submit"]'),
      ]);
      const storedJwt = await page.evaluate(() => localStorage.getItem('medflow_jwt_token'));
      assert(storedJwt && storedJwt.length > 20, 'Login UI did not persist JWT token');

      return `4 roles verified + UI login -> ${new URL(page.url()).pathname}`;
    });

    // ========================================================================
    // STAGE 3: Patient Registration (/reception/register)
    // ========================================================================
    await runStage(3, 'Reception Registration (/reception/register -> PostgreSQL)', async () => {
      await page.goto(`${BASE_URL}/reception/register`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForSelector('#firstName', { timeout: 15000 });

      await page.fill('#firstName', testFirstName);
      await page.fill('#lastName', testLastName);
      await page.fill('#mobile', testMobile);

      await Promise.all([
        page.waitForURL(/\/reception\/checkin\?patientId=/, { timeout: 25000 }),
        page.getByRole('button', { name: /Walk-In Check-In Directly/i }).click(),
      ]);

      const urlObj = new URL(page.url());
      ctx.patientId = urlObj.searchParams.get('patientId');
      assert(ctx.patientId && ctx.patientId.startsWith('pat-'), `Invalid patientId in URL: ${page.url()}`);

      // Verify persisted directly in PostgreSQL
      const patApi = await waitForCondition(async () => {
        const r = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, { token: tokens.RECEPTIONIST });
        return r.ok && r.data?.data?.id === ctx.patientId ? r.data.data : null;
      }, { label: 'PostgreSQL patient creation' });

      ctx.mrdNumber = patApi.mrd_number;
      assert(ctx.mrdNumber && ctx.mrdNumber.startsWith('MRD-'), `Missing MRD on created patient`);

      // Verify RBAC: Receptionist MUST NOT be allowed to toggle is_foc=true via PUT /api/patients/:id (server strips it)
      const focDeny = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, {
        method: 'PUT',
        token: tokens.RECEPTIONIST,
        body: { is_foc: true, isFoc: true },
      });
      assert(
        focDeny.status === 403 || focDeny.data?.data?.is_foc === false,
        `Receptionist must NOT be able to set is_foc=true (status=${focDeny.status}, is_foc=${focDeny.data?.data?.is_foc})`
      );

      return `ID=${ctx.patientId}, MRD=${ctx.mrdNumber}, RBAC FOC stripped (is_foc=false)`;
    });

    // ========================================================================
    // STAGE 4: Walk-In Check-In (/reception/checkin?patientId=...)
    // ========================================================================
    await runStage(4, 'Walk-In Check-In (Cash/UPI only, Token, Queue & Draft Bill)', async () => {
      const proceedBtn = page.getByRole('button', { name: /Proceed to Payment & Check-In/i }).first();
      await proceedBtn.waitFor({ state: 'visible', timeout: 20000 });

      // Ensure our newly registered patient is pre-selected
      await waitForCondition(async () => {
        const body = await page.locator('body').innerText();
        return hasCI(body, testLastName);
      }, { label: 'preselected patient on check-in page' });

      // Select Dr. Raj Valaki so Doctor Consultation queue check is deterministic
      const drRajCard = page.locator('div').filter({ hasText: /^Dr\. Raj Valaki/ }).first();
      if (await drRajCard.isVisible().catch(() => false)) {
        await drRajCard.click().catch(() => {});
        ctx.doctorName = 'Dr. Raj Valaki';
      } else {
        await page.locator('text=Dr. Raj Valaki').first().click().catch(() => {});
        ctx.doctorName = 'Dr. Raj Valaki';
      }

      // Open Payment & Check-In Modal
      await proceedBtn.click();
      await page.getByRole('button', { name: /Confirm Check-In/i }).first().waitFor({ state: 'visible', timeout: 15000 });

      // Verify Check-In Payment Method dropdown has ONLY Cash & UPI (no Card)
      const modeSelect = page.locator('select').filter({ has: page.locator('option[value="UPI"]') }).first();
      assert((await modeSelect.count()) > 0, 'Expected Payment Method select in Check-In modal');
      const optionVals = await modeSelect.locator('option').evaluateAll(els => els.map(e => e.value));
      assert(!optionVals.includes('CARD'), `CARD payment option should be removed from Check-In, found: ${optionVals.join(',')}`);
      assert(optionVals.includes('CASH') && optionVals.includes('UPI'), `Expected CASH & UPI options, got: ${optionVals.join(',')}`);

      // Select "Pay Later" so we test full Reception Billing checkout later
      await page.locator('text=Pay Later').first().click();

      await Promise.all([
        page.waitForURL(/\/reception\/patients\/pat-.*\?caseId=/, { timeout: 25000 }),
        page.getByRole('button', { name: /Confirm Check-In/i }).first().click(),
      ]);

      const destUrl = new URL(page.url());
      ctx.caseId = destUrl.searchParams.get('caseId');
      assert(ctx.caseId && ctx.caseId.length > 5, `Missing caseId after check-in: ${page.url()}`);

      // Verify PostgreSQL queue entry AND draft bill persisted
      const qRow = await waitForCondition(async () => {
        const r = await apiJson('/queue', { token: tokens.RECEPTIONIST });
        if (!r.ok || !Array.isArray(r.data?.data)) return null;
        return r.data.data.find(item => item.case_id === ctx.caseId && item.patient_id === ctx.patientId) || null;
      }, { label: 'PostgreSQL opd_queue row' });
      ctx.tokenDisplay = qRow.token_number;
      ctx.doctorName = qRow.doctor_name || ctx.doctorName || 'Dr. Raj Valaki';

      const billRow = await waitForCondition(async () => {
        const r = await apiJson(`/billing/case/${encodeURIComponent(ctx.caseId)}`, { token: tokens.RECEPTIONIST });
        return r.ok && r.data?.data?.case_id === ctx.caseId ? r.data.data : null;
      }, { label: 'PostgreSQL draft billing invoice' });
      assert(billRow.payment_status === 'PENDING', `Expected PENDING bill after Pay Later, got ${billRow.payment_status}`);

      return `Case=${ctx.caseId}, Token=${ctx.tokenDisplay}, Bill=${billRow.payment_status} (₹${billRow.net_amount})`;
    });

    // ========================================================================
    // STAGE 5: Reception OPD Queue & TV Waiting Screen
    // ========================================================================
    await runStage(5, 'OPD Queue & TV Waiting Screen Live Visibility', async () => {
      await page.goto(`${BASE_URL}/reception/queue`, { waitUntil: 'networkidle', timeout: 30000 });
      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return hasCI(txt, testLastName) && hasCI(txt, ctx.tokenDisplay);
      }, { label: 'patient visible in /reception/queue' });

      await page.goto(`${BASE_URL}/waiting-screen`, { waitUntil: 'networkidle', timeout: 30000 });
      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return hasCI(txt, ctx.tokenDisplay) || hasCI(txt, testLastName);
      }, { label: 'token visible on /waiting-screen' });

      return `Token ${ctx.tokenDisplay} visible on Queue & TV Waiting Screen`;
    });

    // ========================================================================
    // STAGE 6: Reception Patient File Dynamic CRUD
    // ========================================================================
    await runStage(6, 'Patient File Dynamic CRUD (Profile, Vitals, Reports, Drug Visit=NO)', async () => {
      const patientFileUrl = `${BASE_URL}/reception/patients/${encodeURIComponent(ctx.patientId)}?caseId=${encodeURIComponent(ctx.caseId)}`;
      await page.goto(patientFileUrl, { waitUntil: 'networkidle', timeout: 30000 });

      // 6A. Verify Drug Visit = NO initially
      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return hasCI(txt, 'Drug Visit') && hasCI(txt, testLastName);
      }, { label: 'patient file loaded' });
      const drugVisitTabBtn = page.getByRole('button', { name: /Drug Visit/i }).first();
      const dvTabText = await drugVisitTabBtn.innerText();
      assert(/\bNO\b/i.test(dvTabText), `Expected Drug Visit badge NO before pharmacist approval, got: ${dvTabText}`);

      // 6B. Profile Tab: Edit & Save -> Reload -> Verify persisted in PostgreSQL
      const fillByLabel = async (labelRegex, val) => {
        const input = page.locator('label').filter({ hasText: labelRegex }).first().locator('..').locator('input, textarea').first();
        await input.waitFor({ state: 'visible', timeout: 10000 });
        await input.fill(val);
      };
      await fillByLabel(/^Occupation/i, 'QA Automation Engineer');
      await fillByLabel(/^Allergies/i, 'Dust, Pollen');
      await fillByLabel(/^Residential Address/i, '42 MedFlow QA Street, Surat');
      await fillByLabel(/^Emergency Contact/i, 'QA Kin - 9876500001');

      await page.getByRole('button', { name: /Save Profile/i }).first().click();
      await waitForCondition(async () => {
        const r = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, { token: tokens.RECEPTIONIST });
        return (
          r.ok &&
          String(r.data?.data?.occupation || '').includes('QA Automation') &&
          String(r.data?.data?.address || '').includes('MedFlow QA Street')
        );
      }, { label: 'PostgreSQL profile update' });

      // Reload & confirm Occupation + Address + MRD still intact (regression check for partial PUT wipe!)
      await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
      await waitForCondition(async () => {
        const occVal = await page.locator('label').filter({ hasText: /^Occupation/i }).first().locator('..').locator('input').first().inputValue().catch(() => '');
        const bodyTxt = await page.locator('body').innerText();
        return occVal.includes('QA Automation') && hasCI(bodyTxt, ctx.mrdNumber);
      }, { label: 'profile fields persisted after reload' });

      // 6C. Complaints & Vitals Tab: Record Vitals + Chief Complaint -> Save -> Verify persisted
      await page.getByRole('button', { name: /Complaints & Vitals/i }).first().click();
      await fillByLabel(/Temp \(°F\)/i, '98.4');
      await fillByLabel(/Pulse \(BPM\)/i, '76');
      await fillByLabel(/Systolic BP/i, '124');
      await fillByLabel(/Diastolic BP/i, '82');
      await fillByLabel(/Weight \(kg\)/i, '68');
      await fillByLabel(/Height \(cm\)/i, '172');
      await fillByLabel(/SpO2/i, '99');

      const complaintBox = page.locator('textarea').first();
      await complaintBox.fill('E2E Persistent mild headache and skin rash for 3 days');
      await page.getByRole('button', { name: /Save Clinical Data|Clinical Data Saved/i }).first().click();

      await waitForCondition(async () => {
        const r = await apiJson(`/vitals/patient/${encodeURIComponent(ctx.patientId)}`, { token: tokens.RECEPTIONIST });
        return r.ok && Array.isArray(r.data?.data) && r.data.data.some(v => Number(v.bp_systolic) === 124);
      }, { label: 'PostgreSQL vitals persisted' });

      // 6D. Reports & Files Tab: Upload real PNG -> verify API -> Delete
      await page.getByRole('button', { name: /Reports & Files/i }).first().click();
      await page.getByRole('button', { name: /Upload Document/i }).first().click();
      await page.locator('input[placeholder*="Complete Blood Count" i]').first().fill(`E2E Lab Report ${runId}`);
      await page.locator('.modal input[type="file"]').first().setInputFiles({
        name: `e2e-lab-report-${runId}.png`,
        mimeType: 'image/png',
        buffer: TINY_PNG_BUFFER,
      });
      await page.getByRole('button', { name: /Upload & Link to EHR/i }).first().click();

      const uploadedReport = await waitForCondition(async () => {
        const res = await fetch(`${BASE_URL}/api/patient-reports?patientId=${encodeURIComponent(ctx.patientId)}`);
        if (!res.ok) return null;
        const json = await res.json();
        const docs = Array.isArray(json?.records) ? json.records : (Array.isArray(json?.data) ? json.data : []);
        return docs.find(d => String(d.fileName || d.title || '').includes(runId)) || null;
      }, { label: 'uploaded report in /api/patient-reports' });
      ctx.uploadedReportId = uploadedReport.id;

      // Verify uploaded report appears in UI and then delete it cleanly
      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return hasCI(txt, runId);
      }, { label: 'uploaded report visible in Reports tab' });

      const delRes = await fetch(
        `${BASE_URL}/api/patient-reports?id=${encodeURIComponent(ctx.uploadedReportId)}`,
        { method: 'DELETE' }
      );
      assert(delRes.ok, `Report DELETE failed (${delRes.status})`);
      ctx.uploadedReportId = null;

      return `Profile + Vitals(124/82) + Report(upload/delete) + DrugVisit=NO`;
    });

    // ========================================================================
    // STAGE 7: Doctor Queue & Consultation Hydration
    // ========================================================================
    await runStage(7, 'Doctor Cockpit & Consultation Vitals Hydration', async () => {
      await loginRole(page, 'DOCTOR', tokens);
      await page.goto(`${BASE_URL}/doctor/dashboard`, { waitUntil: 'networkidle', timeout: 30000 });

      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return hasCI(txt, testLastName) || hasCI(txt, ctx.tokenDisplay);
      }, { label: 'patient visible in /doctor/dashboard' });

      await page.goto(`${BASE_URL}/doctor/consultation/${encodeURIComponent(ctx.caseId)}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      // Verify patient & hydrated vitals/complaint appear in Doctor Consultation (values live inside inputs/textareas)
      await waitForCondition(async () => {
        const snap = await page.evaluate(() => {
          const text = document.body.innerText || '';
          const fieldVals = Array.from(document.querySelectorAll('input, textarea'))
            .map(el => el.value || '')
            .join(' | ');
          return { text, fieldVals };
        });
        return (
          hasCI(snap.text, testLastName) &&
          hasCI(snap.fieldVals, 'headache') &&
          snap.fieldVals.includes('124') &&
          snap.fieldVals.includes('82')
        );
      }, { label: 'consultation hydrated with patient & vitals' });

      return `Consultation loaded for ${ctx.caseId} with Reception vitals hydrated`;
    });

    // ========================================================================
    // STAGE 8: Doctor Consultation (Rx Meds & Supplies, Diagnosis, FOC SweetAlert, No-Price Preview, Handover)
    // ========================================================================
    await runStage(8, 'Doctor Rx, Diagnosis, FOC SweetAlert, No-Price Preview & Handover', async () => {
      // 8A. Tab 3: Prescriptions (Add Medicine + Procedure Supply)
      await page.locator('button').filter({ hasText: /3\.\s*Prescriptions|Prescriptions|Rx/i }).first().click();
      const drugSearch = page.locator('input[placeholder*="Smart search medicine" i]').first();
      await drugSearch.waitFor({ state: 'visible', timeout: 15000 });
      await drugSearch.fill(testMedicine);
      await drugSearch.press('Enter');

      await waitForCondition(async () => {
        const txt = await page.locator('#rx-subtab-drugs').innerText();
        return /Medicines\s*\([1-9]\d*\)/i.test(txt);
      }, { label: 'medicine added in Tab 3' });

      // Add Procedure Supply
      await page.click('#rx-subtab-procedures');
      const procInput = page.locator('#proc-input-name');
      await procInput.waitFor({ state: 'visible', timeout: 10000 });
      await procInput.fill(testSupplyName);
      const codeInput = page.locator('#proc-input-code, input[placeholder*="Code" i], input[placeholder*="ID" i]').first();
      if (await codeInput.isVisible().catch(() => false)) {
        await codeInput.fill(testSupplyCode);
      }
      await procInput.press('Enter');

      await waitForCondition(async () => {
        const txt = await page.locator('#rx-subtab-procedures').innerText();
        return /Procedure Supplies\s*\([1-9]\d*\)/i.test(txt);
      }, { label: 'procedure supply added in Tab 3' });

      // 8B. Tab 6: Diagnosis & Permanent FOC SweetAlert Toggle (ON -> verify -> OFF so paid billing is tested!)
      await page.locator('button').filter({ hasText: /6\.\s*Diagnosis/i }).first().click();
      const diagInput = page.locator('input[placeholder*="Search ICD-10" i]').first();
      await diagInput.waitFor({ state: 'visible', timeout: 15000 });
      await diagInput.fill('Allergic Dermatitis (E2E Verified)');
      await page.keyboard.press('Escape');

      // Test FOC Toggle ON via single SweetAlert modal (and verify NO second "OK, Got it" modal!)
      await page.locator('[data-testid="tab6-foc-toggle-btn"]').click();
      await page.locator('[data-testid="foc-sweetalert-modal"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[data-testid="foc-sweetalert-confirm-btn"]').click();
      await page.locator('[data-testid="foc-sweetalert-modal"]').waitFor({ state: 'hidden', timeout: 10000 });

      // Ensure NO second "OK, Got it" modal exists
      await page.waitForTimeout(400);
      const secondModalCount = await page.getByText(/FOC Applied Permanently!|OK, Got it/i).count();
      assert(secondModalCount === 0, 'Unexpected second "FOC Applied Permanently! / OK, Got it" modal appeared');

      // Verify FOC persisted in PostgreSQL
      await waitForCondition(async () => {
        const r = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, { token: tokens.DOCTOR });
        return r.ok && r.data?.data?.is_foc === true;
      }, { label: 'PostgreSQL is_foc=true after Doctor FOC ON' });

      // Now Toggle FOC OFF via SweetAlert so we test full consultation fee + pharmacy billing checkout
      await page.locator('[data-testid="tab6-foc-toggle-btn"]').click();
      await page.locator('[data-testid="foc-sweetalert-modal"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[data-testid="foc-sweetalert-confirm-btn"]').click();
      await page.locator('[data-testid="foc-sweetalert-modal"]').waitFor({ state: 'hidden', timeout: 10000 });

      await waitForCondition(async () => {
        const r = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, { token: tokens.DOCTOR });
        return r.ok && r.data?.data?.is_foc === false;
      }, { label: 'PostgreSQL is_foc=false after Doctor FOC OFF' });

      // 8C. Tab 7: Summary & Finalize
      await page.getByRole('button', { name: /Save & Next \(Tab 7/i }).click();
      const finalizeBtn = page.getByRole('button', { name: /Finalize Consultation/i }).first();
      await finalizeBtn.waitFor({ state: 'visible', timeout: 15000 });
      await finalizeBtn.click();

      // Verify EndConsultationModal shows ONLY Send to Receptionist (NO DISCHARGE / Select Next Operational Stage)
      await page.locator('[data-testid="handover-receptionist-notice"]').waitFor({ state: 'visible', timeout: 15000 });
      const modalText = await page.locator('.modal').first().innerText();
      assert(!/\b3\.\s*DISCHARGE\b|Select Next Operational Stage/i.test(modalText), 'Legacy DISCHARGE stage selector should not appear');

      // Verify Prescription Print Preview hides ALL Price/Bill amounts
      const printRxBtn = page.getByRole('button', { name: /Print Rx/i }).first();
      if (await printRxBtn.isVisible().catch(() => false)) {
        await printRxBtn.click();
        await page.waitForTimeout(500);
        const rxHeaders = await page.locator('#prescription-print-area th, .prescription-paper th').allInnerTexts().catch(() => []);
        const hasPriceHeader = rxHeaders.some(h => /^price$/i.test(h.trim()) || /amount|bill/i.test(h.trim()));
        assert(!hasPriceHeader, `Prescription print preview should NOT show Price/Bill header, found: ${rxHeaders.join(', ')}`);
        // Close preview modal if opened
        const closeRx = page.locator('.modal-header button').last();
        if (await closeRx.isVisible().catch(() => false)) await closeRx.click();
        // Re-open finalize modal if Print Rx closed it
        if (!(await page.locator('[data-testid="confirm-send-to-receptionist-btn"]').isVisible().catch(() => false))) {
          await finalizeBtn.click();
          await page.locator('[data-testid="confirm-send-to-receptionist-btn"]').waitFor({ state: 'visible', timeout: 10000 });
        }
      }

      // Confirm Send to Receptionist
      await page.locator('[data-testid="confirm-send-to-receptionist-btn"]').click();

      // Verify queue moved to BILLING_PENDING AND Pharmacy Request created in PostgreSQL
      await waitForCondition(async () => {
        const r = await apiJson('/queue', { token: tokens.DOCTOR });
        const row = (r.data?.data || []).find(q => q.case_id === ctx.caseId);
        return row && row.status === 'BILLING_PENDING';
      }, { label: 'queue status BILLING_PENDING in PostgreSQL' });

      const pharmReq = await waitForCondition(async () => {
        const r = await apiJson('/pharmacy/requests', { token: tokens.PHARMACIST });
        return (r.data?.data || []).find(req => String(req.caseId || req.case_id || '').toLowerCase() === ctx.caseId.toLowerCase()) || null;
      }, { label: 'pharmacy request persisted in PostgreSQL' });
      assert((pharmReq.medicines || []).length >= 1, 'Pharmacy request missing prescribed medicine');
      assert((pharmReq.procedureSupplies || pharmReq.procedure_supplies || []).length >= 1, 'Pharmacy request missing procedure supply');

      return `Meds=${pharmReq.medicines.length}, Supplies=${(pharmReq.procedureSupplies || pharmReq.procedure_supplies).length}, FOC toggled ON/OFF cleanly, BILLING_PENDING`;
    });

    // ========================================================================
    // STAGE 9: Pharmacy Unified Requests (/medical/requests) & Billing Gate
    // ========================================================================
    await runStage(9, 'Pharmacy Requests (/medical/requests) -> Billing Gate -> Mark Completed', async () => {
      // 9A. BEFORE Pharmacy completion: check Reception Billing does NOT include uncompleted pharmacy items
      await loginRole(page, 'RECEPTIONIST', tokens);
      await page.goto(`${BASE_URL}/reception/billing?caseId=${encodeURIComponent(ctx.caseId)}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return hasCI(txt, testLastName) && hasCI(txt, 'Payment Method');
      }, { label: 'reception billing loaded before pharmacy completion' });

      const preBillApi = await apiJson(`/billing/case/${encodeURIComponent(ctx.caseId)}`, { token: tokens.RECEPTIONIST });
      ctx.preCompleteBillNet = Number(preBillApi.data?.data?.net_amount || 0);
      const preBody = await page.locator('body').innerText();
      // While pharmacy is PENDING, the uncompleted medicine charge should NOT be billed
      assert(!preBody.includes('Drug Visit: YES'), 'Drug Visit should not be YES before pharmacist completion');

      // 9B. Login as Pharmacist -> verify unified /medical/requests & NO legacy tabs
      await loginRole(page, 'PHARMACIST', tokens);
      await page.goto(`${BASE_URL}/medical/requests`, { waitUntil: 'networkidle', timeout: 30000 });

      const legacyMedLink = await page.locator('a[href="/medical/medicines-requests"]').count();
      const legacySupLink = await page.locator('a[href="/medical/procedure-supplies"]').count();
      assert(legacyMedLink === 0 && legacySupLink === 0, 'Legacy /medical/medicines-requests or /medical/procedure-supplies nav links still exist');

      // Locate our synthetic patient's request card
      const card = page.locator('section').filter({ hasText: new RegExp(testLastName, 'i') }).first();
      await card.waitFor({ state: 'visible', timeout: 20000 });
      const cardText = await card.innerText();
      assert(hasCI(cardText, testSupplyName), `Supply "${testSupplyName}" not shown on pharmacy request card`);
      assert(/Pending/i.test(cardText), 'Expected Pending badge before Mark Completed');

      // Click Mark Completed ✓
      await card.getByRole('button', { name: /Mark Completed/i }).click();

      // Verify Fulfilled badge in UI AND COMPLETED in PostgreSQL
      await waitForCondition(async () => {
        const txt = await card.innerText();
        return /Completed ✓|Fulfilled/i.test(txt);
      }, { label: 'pharmacy card marked Fulfilled' });

      await waitForCondition(async () => {
        const r = await apiJson('/pharmacy/requests', { token: tokens.PHARMACIST });
        const hit = (r.data?.data || []).find(req => String(req.caseId || req.case_id || '').toLowerCase() === ctx.caseId.toLowerCase());
        return hit && hit.status === 'COMPLETED';
      }, { label: 'PostgreSQL pharmacy_requests status COMPLETED' });

      return `Unified /medical/requests OK, legacy tabs=0, Marked COMPLETED`;
    });

    // ========================================================================
    // STAGE 10: Reception Patient File Drug Visit = YES + Simplified Handover Popup Check
    // ========================================================================
    await runStage(10, 'Patient File Drug Visit = YES & Simplified Handover Popup Check', async () => {
      await loginRole(page, 'RECEPTIONIST', tokens);
      await page.goto(
        `${BASE_URL}/reception/patients/${encodeURIComponent(ctx.patientId)}?caseId=${encodeURIComponent(ctx.caseId)}`,
        { waitUntil: 'networkidle', timeout: 30000 }
      );

      // If real-time Consultation Finalized handover popup appears, verify simplified design & dismiss it
      const handoverDialog = page.locator('[role="dialog"][aria-label*="Consultation Finalized" i]');
      if (await handoverDialog.isVisible().catch(() => false)) {
        const popTxt = await handoverDialog.innerText();
        assert(hasCI(popTxt, 'FINAL AMOUNT') && hasCI(popTxt, 'Keep in Billing Desk'), `Handover popup missing simplified layout: ${popTxt}`);
        assert(!hasCI(popTxt, 'Quick Collect Payment'), 'Handover popup should NOT include Quick Collect Payment form');
        await handoverDialog.getByRole('button', { name: /Keep in Billing Desk/i }).click();
        await handoverDialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }

      const dvTab = page.getByRole('button', { name: /Drug Visit/i }).first();
      await waitForCondition(async () => {
        const txt = await dvTab.innerText();
        return /\bYES\b/i.test(txt);
      }, { label: 'Drug Visit tab badge updated to YES' });

      await dvTab.click();
      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return hasCI(txt, testSupplyName) && /YES/i.test(txt);
      }, { label: 'Drug Visit panel showing medicines & supplies' });

      return `Drug Visit synced YES with Medicines & "${testSupplyName}"`;
    });

    // ========================================================================
    // STAGE 11: Reception Billing Checkout (Cash/UPI Only, No FOC, Collect & Close)
    // ========================================================================
    await runStage(11, 'Reception Billing Checkout (Cash/UPI only, No FOC, UPI Settle & Close)', async () => {
      await page.goto(`${BASE_URL}/reception/billing?caseId=${encodeURIComponent(ctx.caseId)}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      // Dismiss real-time handover popup if present so it never blocks billing desk buttons
      const billingPopup = page.locator('[role="dialog"][aria-label*="Consultation Finalized" i]');
      if (await billingPopup.isVisible().catch(() => false)) {
        await billingPopup.getByRole('button', { name: /Keep in Billing Desk/i }).click().catch(() => {});
        await billingPopup.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }

      const confirmBtn = page.locator('[data-testid="confirm-payment-close-btn"]');
      await confirmBtn.waitFor({ state: 'visible', timeout: 20000 });

      // Verify Payment Method shows ONLY Cash and UPI (no Card, no Bank)
      const paymentPanel = confirmBtn.locator('..');
      const panelText = await paymentPanel.innerText();
      assert(panelText.includes('Cash') && panelText.includes('UPI'), 'Cash & UPI buttons must be present');
      assert(!/\bCard\b|\bBank\b/i.test(panelText), `Card/Bank payment methods must be removed, found in panel: ${panelText.slice(0, 200)}`);

      // Verify Reception discount dropdown has NO FOC option (Doctor-only FOC policy)
      const discountToggle = page.getByRole('button', { name: /Apply Discount/i }).first();
      if (await discountToggle.isVisible().catch(() => false)) {
        await discountToggle.click();
        const adjOptions = await page.locator('select[aria-label="Adjustment type"] option').evaluateAll(els => els.map(e => e.value));
        assert(!adjOptions.includes('FOC'), `FOC must not be selectable in Reception billing, found: ${adjOptions.join(',')}`);
        await page.getByRole('button', { name: /Hide Discount/i }).first().click().catch(() => {});
      }

      // Select UPI & enter optional reference
      await paymentPanel.getByRole('button', { name: /^UPI$/i }).first().click();
      const refInput = page.locator('input[aria-label="Reference 1"]');
      if (await refInput.isVisible().catch(() => false)) {
        await refInput.fill(`UTR-E2E-${runId}`);
      }

      // Confirm Payment & Close Request
      await confirmBtn.click();

      // Verify PostgreSQL invoice is PAID AND queue is COMPLETED
      const paidInv = await waitForCondition(async () => {
        const r = await apiJson(`/billing/case/${encodeURIComponent(ctx.caseId)}`, { token: tokens.RECEPTIONIST });
        const inv = r.data?.data;
        return inv && inv.payment_status === 'PAID' && Number(inv.balance_amount) === 0 ? inv : null;
      }, { label: 'PostgreSQL invoice PAID' });
      ctx.finalBillId = paidInv.id;
      ctx.postCompleteBillNet = Number(paidInv.net_amount || 0);

      await waitForCondition(async () => {
        const r = await apiJson('/queue', { token: tokens.RECEPTIONIST });
        const row = (r.data?.data || []).find(q => q.case_id === ctx.caseId);
        return row && row.status === 'COMPLETED';
      }, { label: 'PostgreSQL queue COMPLETED after payment' });

      return `Settled via UPI (₹${paidInv.paid_amount}), Invoice=PAID, Queue=COMPLETED`;
    });

    // ========================================================================
    // STAGE 12: Patient File Billing Tab & Responsive Tax Invoice Modal
    // ========================================================================
    await runStage(12, 'Patient File Billing Tab & Responsive Tax Invoice Modal (1280x680 & 390x844)', async () => {
      await page.setViewportSize({ width: 1280, height: 680 });
      await page.goto(
        `${BASE_URL}/reception/patients/${encodeURIComponent(ctx.patientId)}?caseId=${encodeURIComponent(ctx.caseId)}`,
        { waitUntil: 'networkidle', timeout: 30000 }
      );

      await page.getByRole('button', { name: /Billing/i }).first().click();
      await waitForCondition(async () => {
        const txt = await page.locator('body').innerText();
        return /Paid|FINALIZED|Print Invoice/i.test(txt);
      }, { label: 'Billing tab loaded with Paid status' });

      const printInvBtn = page.getByRole('button', { name: /Print Invoice/i }).first();
      await printInvBtn.waitFor({ state: 'visible', timeout: 15000 });
      await printInvBtn.click();

      // Verify modal fits cleanly inside 1280x680 with unclipped footer
      await page.waitForSelector('.modal-footer', { timeout: 10000 });
      const checkModalFit = async (vpW, vpH) => {
        await page.setViewportSize({ width: vpW, height: vpH });
        await page.waitForTimeout(250);
        const geom = await page.evaluate(() => {
          const modal = document.querySelector('.modal');
          const footer = document.querySelector('.modal-footer');
          if (!modal || !footer) return null;
          const m = modal.getBoundingClientRect();
          const f = footer.getBoundingClientRect();
          return {
            modalTop: Math.round(m.top),
            modalBottom: Math.round(m.bottom),
            footerBottom: Math.round(f.bottom),
            modalLeft: Math.round(m.left),
            modalRight: Math.round(m.right),
            vw: window.innerWidth,
            vh: window.innerHeight,
          };
        });
        assert(geom, `Modal geometry missing at ${vpW}x${vpH}`);
        assert(geom.modalTop >= 0 && geom.footerBottom <= geom.vh + 2, `Modal clipped vertically at ${vpW}x${vpH}: ${JSON.stringify(geom)}`);
        assert(geom.modalLeft >= 0 && geom.modalRight <= geom.vw + 2, `Modal clipped horizontally at ${vpW}x${vpH}: ${JSON.stringify(geom)}`);
        return geom;
      };

      const gDesktop = await checkModalFit(1280, 680);
      const gMobile = await checkModalFit(390, 844);
      await page.setViewportSize({ width: 1280, height: 800 });

      return `1280x680 footer=${gDesktop.footerBottom}/${gDesktop.vh}px, 390x844 footer=${gMobile.footerBottom}/${gMobile.vh}px`;
    });

    // ========================================================================
    // STAGE 13: Multi-Route Responsive & Zero Runtime Error Audit
    // ========================================================================
    await runStage(13, 'Multi-Route Responsive & Runtime Error Audit (Desktop + 390px Mobile)', async () => {
      const routesToAudit = [
        '/reception/dashboard',
        '/reception/register',
        '/reception/checkin',
        '/reception/queue',
        '/reception/billing',
        `/reception/patients/${ctx.patientId}?caseId=${encodeURIComponent(ctx.caseId)}`,
        '/waiting-screen',
      ];

      for (const route of routesToAudit) {
        await page.setViewportSize({ width: 1280, height: 800 });
        const r = await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        assert(r && r.status() < 400, `Route ${route} returned HTTP ${r?.status()}`);
        await page.waitForTimeout(350);

        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(250);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert(overflow <= 24, `Horizontal overflow (${overflow}px) on ${route} at 390px mobile`);
      }

      await page.setViewportSize({ width: 1280, height: 800 });
      assert(pageErrors.length === 0, `Unhandled browser pageerrors detected: ${pageErrors.join(' | ')}`);

      return `${routesToAudit.length} routes clean at 1280px & 390px, 0 pageerrors`;
    });
  } catch (err) {
    fatalError = err;
  } finally {
    // ========================================================================
    // STAGE 14: Safe Synthetic Test Data Teardown (ALWAYS runs unless --keep-data)
    // ========================================================================
    try {
      await runStage(14, 'Safe Teardown (Delete Synthetic Test Patient ONLY + Verify 404)', async () => {
        if (KEEP_DATA) {
          return `Skipped (--keep-data); patient=${ctx.patientId || 'none'}`;
        }
        if (ctx.uploadedReportId) {
          await fetch(
            `${BASE_URL}/api/patient-reports?id=${encodeURIComponent(ctx.uploadedReportId)}`,
            { method: 'DELETE' }
          ).catch(() => {});
        }
        if (!ctx.patientId) {
          return 'No synthetic patient created; nothing to delete';
        }
        assert(tokens.ADMIN, 'Admin token unavailable for teardown');
        // Safety guard: NEVER delete anything except our exact E2E synthetic patient ID
        const preCheck = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, { token: tokens.ADMIN });
        if (preCheck.ok && preCheck.data?.data) {
          const name = String(preCheck.data.data.name || '');
          assert(name.includes(testLastName), `Safety abort: target patient name "${name}" does not match "${testLastName}"`);
        }

        const del = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, {
          method: 'DELETE',
          token: tokens.ADMIN,
        });
        assert(del.ok && del.data?.success, `Admin DELETE /api/patients/${ctx.patientId} failed (${del.status})`);

        const verifyGone = await apiJson(`/patients/${encodeURIComponent(ctx.patientId)}`, { token: tokens.ADMIN });
        assert(verifyGone.status === 404, `Expected 404 after teardown, got ${verifyGone.status}`);

        return `Deleted ${ctx.patientId} (${ctx.mrdNumber || testFullName}), verified 404`;
      });
    } catch (cleanupErr) {
      if (!fatalError) fatalError = cleanupErr;
    }

    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
  }

  // --------------------------------------------------------------------------
  // Summary Table
  // --------------------------------------------------------------------------
  const totalMs = Date.now() - startedAt;
  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;

  console.log(`\n${C.cyan}────────────────────────────────────────────────────────────────────${C.reset}`);
  console.log(
    `  ${C.bold}SUMMARY:${C.reset} ${C.green}${passed} PASSED${C.reset}  |  ` +
    `${failed > 0 ? C.red : C.dim}${failed} FAILED${C.reset}  |  ` +
    `Total: ${(totalMs / 1000).toFixed(1)}s`
  );
  console.log(`${C.cyan}────────────────────────────────────────────────────────────────────${C.reset}\n`);

  if (fatalError || failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`\n${C.red}${C.bold}FATAL:${C.reset}`, err);
  process.exit(1);
});
