#!/usr/bin/env node
/**
 * MedFlow OPD — One-Command Local-to-VPS Deployment Helper
 *
 * Connected scripts in package.json:
 *   npm run deploy            -> push main to origin + run /home/opd/deploy.sh on VPS
 *   npm run deploy:nocache    -> push main + run /home/opd/deploy.sh --no-cache
 *   npm run deploy:status     -> inspect live OPD containers & HTTP health on VPS
 *   npm run deploy:logs       -> view recent OPD backend & frontend logs from VPS
 */

import { execFileSync } from 'child_process';

const VPS_HOST = process.env.OPD_VPS_HOST || 'root@189.72.184.154';
const REMOTE = process.env.OPD_GIT_REMOTE || 'origin';
const BRANCH = process.env.OPD_GIT_BRANCH || 'main';
const args = process.argv.slice(2);
const mode = args[0] || 'deploy';

function run(cmd, cmdArgs) {
  console.log(`\n> ${cmd} ${cmdArgs.join(' ')}`);
  execFileSync(cmd, cmdArgs, { stdio: 'inherit' });
}

try {
  if (mode === 'status') {
    run('ssh', [
      '-o', 'BatchMode=yes',
      VPS_HOST,
      "docker ps --filter 'name=opd_' --format 'table {{.Names}}\\t{{.Ports}}\\t{{.Status}}' && echo '' && curl -s -o /dev/null -w 'Backend  :5050 -> HTTP %{http_code}\\n' http://127.0.0.1:5050/api/health && curl -s -o /dev/null -w 'Frontend :3050 -> HTTP %{http_code}\\n' http://127.0.0.1:3050/login && curl -s -o /dev/null -w 'TV Board :3050 -> HTTP %{http_code}\\n' http://127.0.0.1:3050/waiting-screen"
    ]);
    process.exit(0);
  }

  if (mode === 'logs') {
    run('ssh', [
      '-o', 'BatchMode=yes',
      VPS_HOST,
      "echo '=== opd_backend_prod ===' && docker logs --tail 30 opd_backend_prod && echo '' && echo '=== opd_frontend_prod ===' && docker logs --tail 30 opd_frontend_prod"
    ]);
    process.exit(0);
  }

  const noCacheFlag = args.includes('--no-cache') || mode === 'nocache' ? '--no-cache' : '';

  console.log('============================================================');
  console.log('  MedFlow OPD — Deploying Local Project to Live VPS');
  console.log(`  Target : ${VPS_HOST}:/home/opd`);
  console.log(`  Branch : ${REMOTE}/${BRANCH}`);
  console.log('============================================================');

  // 1. Push latest committed branch to GitHub
  run('git', ['push', REMOTE, `${BRANCH}:${BRANCH}`]);

  // 2. Run isolated /home/opd/deploy.sh on the VPS
  const remoteCmd = `/home/opd/deploy.sh ${REMOTE} ${BRANCH} ${noCacheFlag}`.trim();
  run('ssh', ['-o', 'BatchMode=yes', VPS_HOST, remoteCmd]);
} catch (err) {
  console.error('\nDeployment failed:', err.message);
  process.exit(1);
}
