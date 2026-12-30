// Per-user interface language: each account keeps its own choice, and one user's change never reaches another.
// Starts its own server on a temporary data directory.
import { chromium } from '@playwright/test';
import { launchBrowser } from './browser.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';

const PORT = 3371, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-lang-'));
const ADMIN = 'admin@test.example', PASS = 'correct-horse-battery';
const NADIA = 'nadia@test.example', NADIA_PASS = 'long-enough-password-1';
await assertPortFree(3371);
const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: PASS }, stdio: 'ignore' });
// Wait until the server answers (and has created the first admin) instead of sleeping a fixed time.
for (let i = 0; i < 100; i++) {
  try { if ((await fetch(`${base}/api/session`)).ok) break; } catch { /* not listening yet */ }
  await new Promise(r => setTimeout(r, 150));
}

const out = [];
const check = (ok, m) => out.push(`${ok ? 'PASS' : 'FAIL'} ${m}`);

async function api(method, path, body, cookie) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const m = (res.headers.get('set-cookie') || '').match(/arcada_session=([^;]+)/);
  return { status: res.status, json: await res.json().catch(() => ({})), cookie: m ? `arcada_session=${m[1]}` : null };
}
const setLang = (cookie, language) => api('PUT', '/api/me/language', { language }, cookie);
const sessionLang = async cookie => (await api('GET', '/api/session', null, cookie)).json.user?.language;

const browser = await launchBrowser();
try {
  // --- API ---
  const adminLogin = await api('POST', '/api/login', { email: ADMIN, password: PASS });
  const admin = adminLogin.cookie;
  check((await setLang(null, 'ar')).status === 401, 'unsigned-in callers cannot set a language');
  check((await setLang(admin, 'fr')).status === 400, 'unsupported language values are refused');
  check((await sessionLang(admin)) === 'en', 'a new account starts in English');
  check((await setLang(admin, 'ar')).status === 200, 'admin saves Arabic');
  check((await sessionLang(admin)) === 'ar', 'the admin session reports Arabic at once');

  await api('POST', '/api/users', { name: 'Nadia', email: NADIA, role: 'Employee', employeeId: 'EMP-1001', password: NADIA_PASS }, admin);
  const nadia = (await api('POST', '/api/login', { email: NADIA, password: NADIA_PASS })).cookie;
  check((await sessionLang(nadia)) === 'en', 'Nadia (another user) still sees English while admin uses Arabic');
  await setLang(nadia, 'ar');
  check((await sessionLang(admin)) === 'ar', 'Nadia choosing Arabic leaves the admin choice unchanged');
  await setLang(nadia, 'en');
  check((await sessionLang(admin)) === 'ar', 'Nadia switching back leaves the admin choice unchanged');

  const usersFile = JSON.parse(readFileSync(join(dir, 'users.json'), 'utf8'));
  const stored = Object.fromEntries(usersFile.map(u => [u.email, u.language]));
  check(stored[ADMIN] === 'ar' && stored[NADIA] === 'en', `each choice is stored on its own user record (admin=${stored[ADMIN]}, nadia=${stored[NADIA]}, users=${usersFile.length})`);
  check((await api('POST', '/api/login', { email: ADMIN, password: PASS })).json.user?.language === 'ar', 'a fresh sign-in restores the saved language');

  // --- Browser ---
  const lang = page => page.evaluate(() => document.documentElement.lang);
  const signIn = async (page, email, password) => {
    await page.goto(`${base}/`); await page.waitForTimeout(400);
    await page.fill('input[name="email"]', email); await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]'); await page.waitForSelector('.workspace-main, .self-space', { timeout: 15000 });
    await page.waitForTimeout(500);
  };
  const signOut = async page => {
    await page.evaluate(() => fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' }));
    await page.goto(`${base}/`); await page.waitForTimeout(400);
  };

  await setLang(admin, 'en'); // start the browser checks from a fresh English account
  // One device, two accounts in turn: admin switches to Arabic, signs out; Nadia signs in and sees English.
  const device = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const dp = await device.newPage();
  await signIn(dp, ADMIN, PASS);
  check(await lang(dp) === 'en', 'browser: admin starts in English on a fresh device');
  await dp.locator('.topbar-lang').click(); await dp.waitForTimeout(600);
  check(await lang(dp) === 'ar', 'browser: admin switches to Arabic');
  await dp.reload(); await dp.waitForSelector('.workspace-main, .self-space', { timeout: 15000 }); await dp.waitForTimeout(500);
  check(await lang(dp) === 'ar', 'browser: admin keeps Arabic after reload');
  await signOut(dp);
  await signIn(dp, NADIA, NADIA_PASS);
  check(await lang(dp) === 'en', 'browser: Nadia on the same device signs in and gets English, not admin\'s Arabic');
  await signOut(dp);
  await signIn(dp, ADMIN, PASS);
  check(await lang(dp) === 'ar', 'browser: admin signs back in and gets Arabic from the account');

  // Another device, at the same time: Nadia's session never shows admin's language.
  const other = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const op = await other.newPage();
  await signIn(op, NADIA, NADIA_PASS);
  check(await lang(op) === 'en', 'browser (other device): Nadia shows English while admin uses Arabic');
  await other.close();
  await device.close();
} catch (e) {
  out.push('ERR ' + e.message.slice(0, 400));
} finally {
  await browser.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
const failed = out.filter(l => !l.startsWith('PASS')).length;
console.log(out.join('\n'));
console.log(`\n${out.length - failed} of ${out.length} language checks passed.`);
process.exitCode = failed ? 1 : 0;
