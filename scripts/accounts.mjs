// End-to-end check for the test accounts: they sign in, survive a workspace reset, come back after the users file is
// removed, and never appear when ARCADA_DEMO_DATA=0. Starts its own server on a temporary data directory.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, existsSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';

const PORT = 3381, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-accounts-'));
const TEST_PW = 'test-password-12345';
const ADMIN = 'admin@test.example', ADMIN_PW = 'correct-horse-battery';
const out = [];
const check = (ok, m) => out.push(`${ok ? 'PASS' : 'FAIL'} ${m}`);
let server = null;

async function start(extraEnv = {}) {
await assertPortFree(3381);
  server = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: ADMIN_PW, ...extraEnv },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`${base}/api/session`); return; } catch { await new Promise(r => setTimeout(r, 150)); }
  }
  throw new Error('server did not start');
}
async function stop() {
  if (!server) return;
  server.kill();
  await new Promise(r => server.once('exit', r));
  server = null;
}
async function login(email, password) {
  const res = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, user: body.user ?? null };
}
const testEnv = { ARCADA_TEST_ACCOUNTS: '1', ARCADA_TEST_PASSWORD: TEST_PW };

try {
  // 1. Development start: all test accounts sign in with their roles.
  await start(testEnv);
  const first = await login('test.admin@arcada.example', TEST_PW);
  check(first.status === 200 && first.user?.role === 'Admin', 'dev: test admin signs in with the Admin role');
  const emp = await login('test.employee@arcada.example', TEST_PW);
  check(emp.status === 200 && emp.user?.role === 'Employee' && emp.user?.employeeId === 'EMP-1001', 'dev: test employee signs in, linked to EMP-1001');
  for (const [email, role] of [['test.manager@arcada.example', 'Manager'], ['test.finance@arcada.example', 'Finance'], ['test.viewer@arcada.example', 'Viewer']]) {
    const r = await login(email, TEST_PW);
    check(r.status === 200 && r.user?.role === role, `dev: ${email} signs in as ${role}`);
  }
  await stop();

  // 2. Workspace reset: delete the saved workspace (state.json). Accounts and demo records come back, accounts still sign in.
  unlinkSync(join(dir, 'state.json'));
  await start(testEnv);
  check((await login('test.admin@arcada.example', TEST_PW)).status === 200, 'reset: test admin still signs in after the workspace is reset');
  check((await login('test.employee@arcada.example', TEST_PW)).status === 200, 'reset: test employee still signs in after the workspace is reset');
  check(existsSync(join(dir, 'state.json')), 'reset: demo workspace is written again');
  await stop();

  // 3. Full data loss of accounts: delete users.json. The first admin comes back from the environment; test accounts are recreated.
  unlinkSync(join(dir, 'users.json'));
  await start(testEnv);
  check((await login(ADMIN, ADMIN_PW)).status === 200, 'users lost: the environment admin is recreated');
  check((await login('test.employee@arcada.example', TEST_PW)).status === 200, 'users lost: test accounts are recreated on the next start');
  await stop();

  // 4. Production mode: a fresh directory with ARCADA_DEMO_DATA=0 never gets test accounts, even with the flag set.
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await start({ ...testEnv, ARCADA_DEMO_DATA: '0' });
  check((await login(ADMIN, ADMIN_PW)).status === 200, 'production: the environment admin still works');
  check((await login('test.admin@arcada.example', TEST_PW)).status === 401, 'production: no test account exists with ARCADA_DEMO_DATA=0');
  await stop();

  // 5. Flag off in development: no test accounts.
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await start({});
  check((await login('test.admin@arcada.example', TEST_PW)).status === 401, 'flag off: no test accounts are created');
} catch (e) {
  out.push('ERR ' + e.message.slice(0, 300));
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
const failed = out.filter(l => !l.startsWith('PASS')).length;
console.log(out.join('\n'));
console.log(`\n${out.length - failed} of ${out.length} account checks passed.`);
process.exitCode = failed ? 1 : 0;

