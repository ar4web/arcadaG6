// API checks: starts the real server on a temporary data folder and tests sign-in, two-step
// sign-in, password change, admin reset, and save conflicts. Node built-ins only.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { matchTotp, totpCode } from '../server/auth.mjs';

const PORT = 3310;
const base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arcada-api-'));
const ADMIN = 'admin@test.example';
const PASS = 'correct-horse-battery';
const results = [];
const check = (ok, label) => { if (!ok) throw new Error(`FAILED: ${label}`); results.push(`PASS ${label}`); };

const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: PASS },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', d => { serverLog += d; });
server.stderr.on('data', d => { serverLog += d; });

async function call(method, path, body, cookie) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/arcada_session=([^;]+)/);
  return { status: res.status, json, cookie: match && match[1] ? `arcada_session=${match[1]}` : null };
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { await fetch(base + '/api/session'); return; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  throw new Error('server did not start: ' + serverLog);
}

try {
  await waitForServer();

  // Sign-in basics
  let r = await call('POST', '/api/login', { email: ADMIN, password: 'wrong-password-x' });
  check(r.status === 401, 'wrong password is refused');
  r = await call('POST', '/api/login', { email: 'nobody@test.example', password: 'wrong-password-x' });
  check(r.status === 401 && r.json.error === 'Email or password is not correct.', 'unknown email gets the same message');
  r = await call('POST', '/api/login', { email: ADMIN, password: PASS });
  check(r.status === 200 && r.cookie, 'admin signs in');
  const admin = r.cookie;
  check(!('passwordHash' in (await call('GET', '/api/users', undefined, admin)).json.users[0]), 'user list has no password data');

  // Two-step sign-in
  r = await call('POST', '/api/account/2fa/setup', {}, admin);
  check(r.status === 200 && r.json.secret.length === 32 && r.json.uri.startsWith('otpauth://totp/'), 'two-step setup returns a key and an otpauth link');
  const secret = r.json.secret;
  r = await call('POST', '/api/account/2fa/enable', { code: '000000' }, admin);
  check(r.status === 400, 'a wrong code does not turn two-step sign-in on');
  const now = Date.now();
  const step = Math.floor(now / 30000);
  const code = totpCode(secret, step);
  r = await call('POST', '/api/account/2fa/enable', { code }, admin);
  check(r.status === 200 && r.json.twoFactor === true, 'correct code turns two-step sign-in on');
  r = await call('POST', '/api/login', { email: ADMIN, password: PASS });
  check(r.status === 401 && r.json.needsCode === true, 'sign-in now asks for the code');
  r = await call('POST', '/api/login', { email: ADMIN, password: PASS, code: '123456' });
  check(r.status === 401 && r.json.needsCode === true, 'a wrong code is refused');
  r = await call('POST', '/api/login', { email: ADMIN, password: PASS, code });
  check(r.status === 401, 'the code used to turn two-step sign-in on cannot sign in again');
  const nextCode = totpCode(secret, step + 1);
  r = await call('POST', '/api/login', { email: ADMIN, password: PASS, code: nextCode });
  check(r.status === 200 && r.cookie, 'the next code signs in');
  const adminWithCode = r.cookie;
  r = await call('POST', '/api/login', { email: ADMIN, password: PASS, code: nextCode });
  check(r.status === 401, 'the same code cannot be used twice');
  check(matchTotp(secret, nextCode, step + 1) === null, 'a used time step is refused by the matcher');

  // Saves and conflicts
  const key = 'arcada-language-v1';
  r = await call('PUT', `/api/state/${key}`, { value: 'en', base: 0 }, adminWithCode);
  check(r.status === 200 && r.json.rev === 1, 'first save is revision 1');
  r = await call('PUT', `/api/state/${key}`, { value: 'ar', base: 0 }, adminWithCode);
  check(r.status === 409 && r.json.current === 'en' && r.json.rev === 1, 'stale save is refused with the latest value');
  r = await call('PUT', `/api/state/${key}`, { value: 'ar', base: 1 }, adminWithCode);
  check(r.status === 200 && r.json.rev === 2, 'save on the latest revision succeeds');
  r = await call('PUT', `/api/state/${key}`, { value: 'en', base: 1, force: true }, adminWithCode);
  check(r.status === 200 && r.json.rev === 3, 'forced save overrides a conflict');
  r = await call('GET', '/api/state', undefined, adminWithCode);
  check(r.json[key] === 'en' && r.json.__revisions[key] === 3, 'state carries the revision numbers');

  // Admin accounts: add a manager, reset their password, sessions end
  r = await call('POST', '/api/users', { email: 'manager@test.example', name: 'Manager', role: 'Manager', password: 'manager-password-1' }, adminWithCode);
  check(r.status === 201, 'admin adds a manager');
  r = await call('POST', '/api/login', { email: 'manager@test.example', password: 'manager-password-1' });
  check(r.status === 200, 'manager signs in');
  const manager = r.cookie;
  r = await call('POST', '/api/account/password', { current: 'manager-password-1', new: 'manager-password-2' }, manager);
  check(r.status === 200 && r.json.signedOut === true, 'manager changes own password and is signed out');
  check((await call('GET', '/api/session', undefined, manager)).json.user === null, 'old session is gone after password change');
  r = await call('POST', '/api/login', { email: 'manager@test.example', password: 'manager-password-2' });
  check(r.status === 200, 'new password works');
  const manager2 = r.cookie;
  r = await call('POST', '/api/users/reset-password', { email: 'manager@test.example', password: 'manager-password-3' }, manager2);
  check(r.status === 403, 'non-admin cannot reset passwords');
  r = await call('POST', '/api/users/reset-password', { email: 'manager@test.example', password: 'manager-password-3' }, adminWithCode);
  check(r.status === 200, 'admin resets a password');
  check((await call('GET', '/api/session', undefined, manager2)).json.user === null, 'admin reset ends the account sessions');
  r = await call('POST', '/api/login', { email: 'manager@test.example', password: 'manager-password-2' });
  check(r.status === 401, 'old password no longer works');
  r = await call('POST', '/api/login', { email: 'manager@test.example', password: 'manager-password-3' });
  check(r.status === 200, 'reset password works');

  // Turn two-step sign-in off for the admin with an admin action
  r = await call('POST', '/api/users/two-factor-off', { email: ADMIN }, adminWithCode);
  check(r.status === 200, 'admin turns off two-step sign-in for an account');
  r = await call('POST', '/api/login', { email: ADMIN, password: PASS });
  check(r.status === 200, 'account signs in again without a code');

  console.log(results.join('\n'));
  console.log(`\n${results.length} API checks passed.`);
} catch (error) {
  console.error(results.join('\n'));
  console.error(error);
  console.error('server log:', serverLog);
  process.exitCode = 1;
} finally {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
