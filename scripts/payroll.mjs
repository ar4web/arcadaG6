import { chromium } from '@playwright/test';
import { launchBrowser } from './browser.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';
const PORT = 3361, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-pay-'));
const ADMIN = 'admin@test.example', PASS = 'correct-horse-battery';
await assertPortFree(3361);
const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: PASS }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const out = []; const check = (ok, m) => { out.push(`${ok ? 'PASS' : 'FAIL'} ${m}`); console.log(out[out.length-1]); };
async function api(method, path, body, cookie) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})), cookie: ((res.headers.get('set-cookie') || '').match(/arcada_session=[^;]+/) || [null])[0] };
}
const browser = await launchBrowser();
try {
  const admin = (await api('POST', '/api/login', { email: ADMIN, password: PASS })).cookie;
  const people = [
    { id: 'EMP-1', personalId: '2000000001', name: 'Nadia Saud', email: 'n@test.example', department: 'Ops', title: 'Analyst', location: 'Riyadh', status: 'Active', startDate: '2021-03-01', engagement: 3, performance: 3, leaveBalance: 21, nationality: 'Saudi', salary: 12000, allowances: 1000, bankIban: 'SA0380000000608010167519' },
    { id: 'EMP-2', personalId: '2000000002', name: 'Omar Hadi', email: 'o@test.example', department: 'Sales', title: 'Rep', location: 'Jeddah', status: 'Active', startDate: '2022-01-10', engagement: 3, performance: 3, leaveBalance: 10, nationality: 'Expat', salary: 9000, allowances: 0, bankIban: '' }];
  await api('PUT', '/api/state/arcada-people-v1', { value: people, base: 0 }, admin);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '/'); await p.waitForTimeout(800);
  await p.fill('input[name=email]', ADMIN); await p.fill('input[name=password]', PASS);
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p.waitForTimeout(1200);
  await p.goto(base + '/#/payroll'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Start or open this month' }).click();
  await p.getByText('Payroll run created').waitFor({ timeout: 8000 }).catch(() => {});
  await p.getByRole('button', { name: 'Approve and lock' }).waitFor({ timeout: 8000 });
  const blockedVal = await p.locator('div').filter({ has: p.locator('span', { hasText: /^Blocked lines$/ }) }).last().innerText().catch(() => '');
  check(/Blocked lines\s*1/.test(blockedVal.replace(/\n/g, ' ')), `run starts with one blocked line (no IBAN) [${blockedVal.replace(/\n/g,' ').slice(0,40)}]`);
  await p.getByRole('button', { name: 'Approve and lock' }).click();
  await p.getByText('Fix the lines marked as blocking before you approve.').waitFor({ timeout: 5000 }).then(() => check(true, 'approval refused while a line is blocked'), () => check(false, 'approval refused while a line is blocked'));
  // Fix the IBAN through the API, reload, and approve
  await api('PUT', '/api/state/arcada-people-v1', { value: people.map(e => e.id === 'EMP-2' ? { ...e, bankIban: 'SA7380000000608010000001' } : e), base: 1, force: true }, admin);
  const srv = await api('GET', '/api/state', undefined, admin);
  await p.reload(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Start or open this month' }).click(); await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Approve and lock' }).click();
  await p.getByText('Payroll approved. The figures are now locked.').waitFor({ timeout: 8000 }).then(() => check(true, 'approval succeeds once blocked lines are fixed'), () => check(false, 'approval succeeds once blocked lines are fixed'));
  await p.getByLabel('Establishment number (Mudad)').fill('1234567890'); await p.getByLabel('Establishment ID at the bank (10 digits)').fill('0123456789'); await p.getByLabel('Bank SARIE ID (4 letters)').fill('RJHI'); await p.getByLabel('Company IBAN (SA, 24 characters)').fill('SA7380000000608010000001');
  const dl = p.waitForEvent('download', { timeout: 8000 });
  await p.getByRole('button', { name: 'Bank file (WPS)' }).click();
  const bank = await dl.catch(() => null); if (!bank) { check(false, 'bank file download starts'); } else check(/^WPS_1234567890_\d{14}\.txt$/.test(bank.suggestedFilename()), `bank file downloads as ${bank.suggestedFilename()}`);
  const dl2 = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Payslips (printable)' }).click();
  const slips = await dl2; check(/\.html$/.test(slips.suggestedFilename()), `payslips download as ${slips.suggestedFilename()}`);
  await p.getByRole('button', { name: 'Mark as paid' }).click();
  await p.getByText('Marked as paid. Keep the bank confirmation with this run.').waitFor({ timeout: 8000 }).then(() => check(true, 'mark as paid records the run'), () => check(false, 'mark as paid records the run'));
  check(errs.filter(e => !/Failed to fetch/.test(e)).length === 0, 'no page errors during payroll run');
  // Employee cannot see the payroll page
  const ectx = await browser.newContext(); const e = await ectx.newPage();
  await api('POST', '/api/users', { name: 'Nadia', email: 'n@test.example', role: 'Employee', employeeId: 'EMP-1', password: 'long-enough-password-1' }, admin);
  await e.goto(base + '/'); await e.waitForTimeout(600);
  await e.fill('input[name=email]', 'n@test.example'); await e.fill('input[name=password]', 'long-enough-password-1');
  await e.getByRole('button', { name: 'Sign in', exact: true }).click();
  await e.getByRole('heading', { name: 'My space.' }).waitFor({ timeout: 8000 }).then(() => check(true, 'employee lands on My space, not the payroll run'), () => check(false, 'employee lands on My space'));
  await ectx.close();
} catch (err) { out.push('ERR ' + err.message.slice(0, 300)); } finally { await browser.close(); server.kill(); rmSync(dir, { recursive: true, force: true }); }
console.log(out.join('\n'));
