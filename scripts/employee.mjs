import { chromium } from '@playwright/test';
import { launchBrowser } from './browser.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';
const PORT = 3331, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-emp-'));
const ADMIN = 'admin@test.example', PASS = 'correct-horse-battery';
await assertPortFree(3331);
const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: PASS }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const out = [];
const check = (ok, m) => out.push(`${ok ? 'PASS' : 'FAIL'} ${m}`);
async function api(method, path, body, cookie) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const m = (res.headers.get('set-cookie') || '').match(/arcada_session=([^;]+)/);
  return { status: res.status, json: await res.json().catch(() => ({})), cookie: m ? `arcada_session=${m[1]}` : null };
}
const browser = await launchBrowser();
try {
  const a = await api('POST', '/api/login', { email: ADMIN, password: PASS });
  const admin = a.cookie;
  const people = [
    { id: 'EMP-1', name: 'Nadia Saud', email: 'nadia@test.example', department: 'Ops', title: 'Analyst', location: 'Riyadh', status: 'Active', startDate: '2021-03-01', engagement: 3, performance: 3, leaveBalance: 21, nationality: 'Saudi', salary: 12000, allowances: 1000, bankIban: 'SA0380000000608010167519' },
    { id: 'EMP-2', name: 'Omar Hadi', email: 'omar@test.example', department: 'Sales', title: 'Rep', location: 'Jeddah', status: 'Active', startDate: '2022-01-10', engagement: 3, performance: 3, leaveBalance: 10, nationality: 'Expat', salary: 9000, allowances: 0, bankIban: 'SA0380000000608010000001' }];
  await api('PUT', '/api/state/arcada-people-v1', { value: people, base: 0 }, admin);
  const line = (id, name, net) => ({ employeeId: id, name, nationality: 'Saudi', iban: 'SA0380000000608010167519', month: '2026-11', basic: 12000, allowances: 0, weekdayOt: 0, restDayOt: 0, overtime: 0, bonus: 0, unpaidDays: 0, unpaidDeduction: 0, gross: 12000, gosiWage: 12000, gosiTrack: 'legacy', gosiEmployee: 1170, gosiEmployer: 1440, loan: 0, other: 0, totalDeductions: 1170, net, blocking: [], warnings: [] });
  await api('PUT', '/api/state/arcada-payroll-runs-v1', { value: [{ id: 'PR-1', month: '2026-11', ramadan: false, status: 'Paid', adjustments: {}, createdAt: '2026-11-30T00:00:00Z', paidAt: '2026-11-30T10:00:00Z', snapshot: [line('EMP-1', 'Nadia Saud', 10830), line('EMP-2', 'Omar Hadi', 1)] }], base: 0 }, admin);
  await api('POST', '/api/users', { name: 'Nadia', email: 'nadia@test.example', role: 'Employee', employeeId: 'EMP-1', password: 'long-enough-password-1' }, admin);

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(base + '/'); await page.waitForTimeout(900);
  await page.fill('input[name=email]', 'nadia@test.example'); await page.fill('input[name=password]', 'long-enough-password-1');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: 'My space.' }).waitFor({ timeout: 10000 });
  check(true, 'employee lands on My space');
  check(await page.locator('.main-navigation').count() === 0, 'employee has no admin navigation');
  const body = await page.locator('body').innerText();
  check(!body.includes('Omar Hadi') && !body.includes('EMP-2'), 'employee screen shows no other employee');
  await page.getByRole('tab', { name: 'Leave', exact: true }).click();
  await page.locator('input[name=start]').fill('2027-02-14');
  await page.locator('input[name=end]').fill('2027-02-14');
  await page.getByRole('button', { name: 'Send request', exact: true }).click();
  await page.waitForTimeout(800);
  await page.getByText('Request sent. Your manager will review it.').waitFor({ timeout: 8000 });
  check(true, 'leave request accepted');
  check(await page.getByRole('row').filter({ hasText: '2027-02-14' }).count() >= 1, 'request appears in the list');
  await page.getByRole('tab', { name: 'Payslips', exact: true }).click();
  const slipText = await page.locator('.self-panel').innerText();
  check(slipText.includes('10,830.00') || slipText.includes('10830'), 'employee sees own net pay');
  check(await page.locator('.self-slip').filter({ hasText: '2026-11' }).count() === 1, 'one payslip card for own month');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).first().click();
  const file = await dl; check(file.suggestedFilename() === 'payslip-2026-11.html', 'payslip downloads for own month');
  await page.setViewportSize({ width: 390, height: 844 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'employee screen has no overflow at 390px');
  await page.getByRole('button', { name: /العربية/ }).click();
  await page.waitForTimeout(400);
  check(await page.evaluate(() => document.documentElement.dir) === 'rtl', 'employee can switch to Arabic');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Arabic employee screen has no overflow at 390px');
  check(errs.filter(e => !/Failed to fetch/.test(e)).length === 0, 'no page errors for employee');

  // Admin sees the role preview hidden in server mode
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const ap = await actx.newPage();
  await ap.goto(base + '/#/dashboard'); await ap.waitForTimeout(600);
  await ap.fill('input[name=email]', ADMIN); await ap.fill('input[name=password]', PASS);
  await ap.getByRole('button', { name: 'Sign in', exact: true }).click();
  await ap.getByRole('heading', { name: /Your people|Dashboard/ }).first().waitFor({ timeout: 10000 }).catch(() => {});
  await ap.waitForTimeout(800);
  await ap.getByRole('button', { name: 'Profile and role preview', exact: true }).click();
  check(await ap.locator('.role-option').count() === 0, 'admin in server mode sees no role preview');
  check(await ap.getByText('Sarah Lindqvist').count() === 0, 'admin profile shows the signed-in name, not the demo name');
} catch (e) { out.push('ERR ' + e.message.slice(0, 400)); } finally { await browser.close(); server.kill(); rmSync(dir, { recursive: true, force: true }); }
console.log(out.join('\n'));
