// Operations checks: invoice math and VAT, Vendor isolation, runaway auto-closure, expiry windows,
// the audit log, session survival across a restart, and RBAC for billing, runaway and audit access.
// Part 1 is pure logic. Part 2 starts the real server on a temporary data folder. Node built-ins only.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildDraft, vendorView, issueInvoice, markPaid, nextInvoiceNumber, rateCardProblems, VAT_RATE,
} from '../server/billing.mjs';
import { complianceItems } from '../server/compliance.mjs';
import { checkRunawayInput, closePlacement } from '../server/runaway.mjs';
import { createAuditLog } from '../server/audit-log.mjs';
import { createSessions } from '../server/auth.mjs';
import { assertPortFree } from './port-check.mjs';

const results = [];
const check = (ok, label) => { if (!ok) throw new Error(`FAILED: ${label}`); results.push(`PASS ${label}`); };
const near = (a, b) => Math.abs(a - b) < 0.005;

// ---------- Part 1: pure logic ----------

// Invoice math: monthly 9,000 ÷ 30 = 300 per day; 10 approved days = 3,000; 4 overtime hours at
// (300 ÷ 8) × 1.5 = 56.25 each = 225. Subtotal 3,225; VAT 15% = 483.75; total 3,708.75.
{
  const days = Array.from({ length: 10 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
  const decisions = Object.fromEntries(days.map(d => [`E1|${d}`, { status: 'approved', clientId: 'C1' }]));
  const summaries = days.map(d => ({ employeeId: 'E1', date: d, minutesWorked: 480 }));
  const history = [{ employeeId: 'E1', clientId: 'C1', from: '2026-11-01', to: '', rate: null }];
  const card = { id: 'RC-C1', clientId: 'C1', basis: 'monthly', rate: 9000, standardHours: 8, overtimeMultiplier: 1.5, tiers: [], active: true };
  const built = buildDraft({
    clientId: 'C1', period: '2026-12', people: [{ id: 'E1', name: 'Worker One', title: 'Guard' }], history, decisions, summaries,
    rateCards: [card], overtime: { E1: 4 }, clients: [{ id: 'C1', name: 'Client One' }],
  });
  check(built.ok, 'billing: a draft builds from approved days');
  check(VAT_RATE === 0.15, 'billing: VAT rate is 15%');
  check(near(built.lines[0].rate, 300) && near(built.lines[0].amount, 3000), 'billing: monthly rate prorates as monthly ÷ 30 × approved days');
  check(near(built.lines[1].rate, 56.25) && near(built.lines[1].amount, 225), 'billing: overtime is hourly × multiplier × hours');
  check(near(built.subtotal, 3225), 'billing: subtotal sums regular and overtime lines');
  check(near(built.vat, 483.75), 'billing: 15% VAT on the subtotal');
  check(near(built.total, 3708.75), 'billing: total is subtotal plus VAT');
  check(built.billedDays === 10, 'billing: billed day count is 10');
  check(built.clientName === 'Client One', 'billing: draft carries the client name');

  // Overtime for a worker with no approved days is refused.
  const noDays = buildDraft({ clientId: 'C1', period: '2026-12', people: [{ id: 'E1', name: 'W', title: '' }], history, decisions, summaries, rateCards: [card], overtime: { E1: 2 } });
  check(noDays.ok && noDays.lines.length >= 1, 'billing: a worker with days still builds');
  const onlyOt = buildDraft({ clientId: 'C1', period: '2026-12', people: [{ id: 'E2', name: 'X', title: '' }], history, decisions, summaries, rateCards: [card], overtime: { E2: 2 } });
  check(!onlyOt.ok && onlyOt.code === 'no_approved_days', 'billing: no approved days for the client is refused');
  const orphan = buildDraft({ clientId: 'C1', period: '2026-12', people: [{ id: 'E1', name: 'W', title: '' }, { id: 'E9', name: 'Z', title: '' }], history, decisions, summaries, rateCards: [card], overtime: { E9: 2 } });
  check(!orphan.ok && orphan.code === 'overtime_without_days', 'billing: overtime for a worker with no approved days is refused');

  // Daily basis with an assignment-level hourly override: 100 × 8 = 800 per day, 5 days = 4,000.
  const daily = buildDraft({
    clientId: 'C1', period: '2026-12', people: [{ id: 'E1', name: 'W', title: '' }],
    history: [{ employeeId: 'E1', clientId: 'C1', from: '2026-11-01', to: '', rate: 100 }],
    decisions: Object.fromEntries(days.slice(0, 5).map(d => [`E1|${d}`, { status: 'approved', clientId: 'C1' }])),
    summaries: summaries.slice(0, 5), rateCards: [{ ...card, basis: 'daily', rate: 500 }], overtime: {},
  });
  check(daily.ok && near(daily.subtotal, 4000) && daily.lines[0].rateSource === 'assignment', 'billing: assignment-level rate overrides the card');

  // Pending or rejected days are not billed.
  const pending = buildDraft({
    clientId: 'C1', period: '2026-12', people: [{ id: 'E1', name: 'W', title: '' }], history, summaries,
    decisions: { 'E1|2026-12-01': { status: 'pending', clientId: 'C1' } }, rateCards: [card], overtime: {},
  });
  check(!pending.ok, 'billing: a day that is not vendor-approved is not billed');

  // Invoice numbers and transitions.
  check(nextInvoiceNumber([{ number: 'INV-2026-12-001' }, { number: 'INV-2026-12-002' }], '2026-12') === 'INV-2026-12-003', 'billing: invoice numbers increase per month');
  const draft = { id: 'INV-2026-12-001', status: 'Draft', total: 100 };
  const issued = issueInvoice(draft, '2026-12-24');
  check(issued.ok && issued.invoice.status === 'Issued' && issued.invoice.dueOn === '2027-01-23', 'billing: issuing sets the due date 30 days on');
  check(!issueInvoice(issued.invoice, '2026-12-24').ok, 'billing: an issued invoice cannot be issued again');
  check(!markPaid(draft, '2026-12-24').ok, 'billing: a draft cannot be marked paid');
  check(markPaid(issued.invoice, '2026-12-30').invoice.status === 'Paid', 'billing: an issued invoice can be marked paid');

  // Rate card validation.
  check(rateCardProblems({ clientId: 'C1', basis: 'daily', rate: 0 }).length > 0, 'billing: a zero rate is refused');
  check(rateCardProblems({ clientId: 'C1', basis: 'monthly', rate: 5000, overtimeMultiplier: 0.5 }).length > 0, 'billing: an overtime multiplier below 1 is refused');
  check(rateCardProblems({ clientId: 'C1', basis: 'monthly', rate: 5000 }).length === 0, 'billing: a valid rate card has no problems');

  // Vendor isolation: drafts, rate sources and other clients never reach a Vendor.
  const invoices = [
    { id: 'A', number: 'INV-A', clientId: 'C1', period: '2026-11', status: 'Issued', amount: 1, vat: 0.15, total: 1.15, lines: [{ id: 'l', name: 'W', kind: 'regular', description: 'd', quantity: 1, unit: 'day', rate: 1, amount: 1, rateSource: 'card' }] },
    { id: 'B', number: 'INV-B', clientId: 'C1', period: '2026-12', status: 'Draft', amount: 1, vat: 0.15, total: 1.15, lines: [] },
    { id: 'C', number: 'INV-C', clientId: 'C2', period: '2026-11', status: 'Paid', amount: 9, vat: 1, total: 10, lines: [] },
  ];
  const view = vendorView(invoices, 'C1');
  check(view.length === 1 && view[0].number === 'INV-A', 'vendor: only issued or paid invoices for its own company');
  check(!JSON.stringify(view).includes('rateSource') && !JSON.stringify(view).includes('INV-B') && !JSON.stringify(view).includes('INV-C'), 'vendor: no drafts, rate sources or other companies in the view');
}

// Runaway: input checks and placement closure.
{
  const people = [{ id: 'E1', name: 'Worker One', status: 'Active' }, { id: 'E2', name: 'Gone', status: 'Exited' }];
  const base = { people, today: '2026-12-24', minDate: '2026-11-23' };
  check(!checkRunawayInput({ ...base, employeeId: 'E1', date: '2026-12-25' }).ok, 'runaway: a future incident date is refused');
  check(!checkRunawayInput({ ...base, employeeId: 'E1', date: '2026-11-01' }).ok, 'runaway: a date more than 31 days back is refused');
  check(!checkRunawayInput({ ...base, employeeId: 'E1', date: '2026-02-30' }).ok, 'runaway: an impossible date is refused');
  check(!checkRunawayInput({ ...base, employeeId: 'E2', date: '2026-12-20' }).ok, 'runaway: a worker who already left is refused');
  check(checkRunawayInput({ ...base, employeeId: 'E1', date: '2026-12-20' }).ok, 'runaway: a valid recent date is accepted');

  const history = [
    { employeeId: 'E1', clientId: 'C1', siteId: 'S1', from: '2026-11-01', to: '' },
    { employeeId: 'E1', clientId: 'C2', siteId: 'S2', from: '2026-12-20', to: '' },
    { employeeId: 'E3', clientId: 'C1', siteId: 'S1', from: '2026-11-01', to: '' },
  ];
  const closed = closePlacement(history, 'E1', '2026-12-15');
  const e1 = closed.history.filter(r => r.employeeId === 'E1');
  check(closed.closed && closed.closed.clientId === 'C1', 'runaway: the active placement is identified');
  check(e1.length === 1 && e1[0].clientId === 'C1' && e1[0].to === '2026-12-15', 'runaway: the placement closes on the incident date and later placements are removed');
  check(closed.removed === 1, 'runaway: one future placement is removed');
  check(closed.history.some(r => r.employeeId === 'E3' && r.to === ''), 'runaway: other workers are untouched');
  check(history[0].to === '', 'runaway: the input history is not mutated');
}

// Expiry windows: expired, 30, 60, 90 days. Runaway and exited workers are excluded. Contracts count only when Active.
{
  const people = [
    { id: 'E1', name: 'Active One', status: 'Active' },
    { id: 'E2', name: 'Runaway Two', status: 'Runaway' },
  ];
  const documents = [
    { id: 'D1', employeeId: 'E1', type: 'Passport', expiryDate: '2026-12-01' },
    { id: 'D2', employeeId: 'E1', type: 'Iqama / residency', expiryDate: '2027-02-01' },
    { id: 'D3', employeeId: 'E1', type: 'Work permit / GOSI certificate', expiryDate: '2027-06-01' },
    { id: 'D4', employeeId: 'E2', type: 'Passport', expiryDate: '2026-12-01' },
  ];
  const contracts = [
    { id: 'K1', clientId: 'C1', title: 'Main', status: 'Active', endDate: '2027-01-20' },
    { id: 'K2', clientId: 'C1', title: 'Draft', status: 'Draft', endDate: '2027-01-20' },
  ];
  const items = complianceItems({ people, documents, contracts, clients: [{ id: 'C1', name: 'Client One' }], today: '2026-12-24' });
  const level = id => items.find(i => i.id === id)?.level;
  check(level('D1') === 'expired', 'expiry: a passport past its date is expired');
  check(level('D2') === '60', 'expiry: an Iqama 40 days out falls in the 60-day window');
  check(!items.some(i => i.id === 'D3'), 'expiry: a work permit beyond 90 days is not listed');
  check(!items.some(i => i.id === 'D4'), 'expiry: a runaway worker is excluded');
  check(level('K1') === '30', 'expiry: an active contract ending in 27 days is in the 30-day window');
  check(!items.some(i => i.id === 'K2'), 'expiry: a contract that is not Active is excluded');
  check(items[0].days <= items[items.length - 1].days, 'expiry: items are sorted soonest first');
}

// Audit log: append-only, unknown actions refused, filters work.
{
  const dir = mkdtempSync(join(tmpdir(), 'arcada-audit-unit-'));
  try {
    const log = createAuditLog(dir);
    log.record({ actor: 'Ann', role: 'Admin', action: 'auth.sign-in', target: 'ann@x.example' });
    log.record({ actor: 'Bob', role: 'Manager', action: 'worker.runaway', target: 'EMP-1005 Test' });
    let threw = false;
    try { log.record({ actor: 'x', action: 'not.an.action' }); } catch { threw = true; }
    check(threw, 'audit: an action outside the fixed list is refused');
    const all = log.query({});
    check(all.length === 2 && all[0].action === 'worker.runaway', 'audit: events are returned newest first');
    check(log.query({ action: 'auth.sign-in' }).length === 1, 'audit: filter by action');
    check(log.query({ actor: 'bob' }).length === 1, 'audit: filter by actor, case-insensitive');
    check(log.query({ target: 'EMP-1005' }).length === 1, 'audit: filter by target');
    check(log.query({ from: '2999-01-01' }).length === 0, 'audit: a date range that excludes everything returns nothing');
    const raw = readFileSync(join(dir, 'audit-log.jsonl'), 'utf8').trim().split('\n');
    check(raw.length === 2 && raw.every(l => JSON.parse(l).id), 'audit: one JSON line per event on disk');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// Sessions: a session written by one store is still valid in a new store (a restart), and the file holds no raw token.
{
  const dir = mkdtempSync(join(tmpdir(), 'arcada-sess-unit-'));
  try {
    const file = join(dir, 'sessions.json');
    const first = createSessions(file);
    const token = first.create({ email: 'a@x.example', role: 'Admin', name: 'A' });
    const second = createSessions(file);
    check(second.get(token)?.email === 'a@x.example', 'sessions: a session survives a restart');
    check(!readFileSync(file, 'utf8').includes(token), 'sessions: the file stores hashed tokens, not raw tokens');
    check(createSessions(file).get('not-a-token') === null, 'sessions: an unknown token is refused');
    const badFile = join(dir, 'broken.json');
    writeFileSync(badFile, '{not json');
    check(createSessions(badFile).count() === 0, 'sessions: an unreadable session file signs everyone out');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ---------- Part 2: the real server ----------

const PORT = 3395;
const base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arcada-ops-'));
const ADMIN = 'admin@ops.example';
const PASS = 'correct-horse-battery';
const PW = 'ops-test-password-1';
const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: PASS };
let server = null;
let serverLog = '';

await assertPortFree(3395); // once, before the first start
function start() {
  server = spawn(process.execPath, ['server/index.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', d => { serverLog += d; });
  server.stderr.on('data', d => { serverLog += d; });
}
async function stop() {
  if (!server) return;
  const done = new Promise(resolve => server.once('exit', resolve));
  server.kill('SIGTERM');
  await done;
  server = null;
}
async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try { await fetch(`${base}/api/session`); return; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  throw new Error(`server did not start: ${serverLog}`);
}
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
  return { status: res.status, json, text, cookie: match && match[1] ? `arcada_session=${match[1]}` : null };
}

try {
  start();
  await waitForServer();

  // Accounts for each role. The Vendor is tied to CLI-1002; the Employee to EMP-1002.
  let r = await call('POST', '/api/login', { email: ADMIN, password: PASS });
  const admin = r.cookie;
  check(r.status === 200 && admin, 'admin signs in');
  const made = [
    ['manager@ops.example', 'Manager', 'Ops Manager', {}],
    ['finance@ops.example', 'Finance', 'Ops Finance', {}],
    ['viewer@ops.example', 'Viewer', 'Ops Viewer', {}],
    ['vendor@ops.example', 'Vendor', 'Ops Vendor', { clientId: 'CLI-1002' }],
    ['employee@ops.example', 'Employee', 'Ops Employee', { employeeId: 'EMP-1002' }],
  ];
  for (const [email, role, name, extra] of made) {
    r = await call('POST', '/api/users', { email, role, name, password: PW, ...extra }, admin);
    check(r.status === 201, `admin creates the ${role} account`);
  }
  const cookies = {};
  for (const [role, email] of [['Manager', 'manager@ops.example'], ['Finance', 'finance@ops.example'], ['Viewer', 'viewer@ops.example'], ['Vendor', 'vendor@ops.example'], ['Employee', 'employee@ops.example']]) {
    r = await call('POST', '/api/login', { email, password: PW });
    check(r.status === 200 && r.cookie, `${role} signs in`);
    cookies[role] = r.cookie;
  }
  cookies.Admin = admin;

  // ----- Billing RBAC -----
  for (const role of ['Viewer', 'Employee', 'Vendor']) {
    r = await call('GET', '/api/billing/invoices', undefined, cookies[role]);
    check(r.status === 403, `billing: ${role} cannot read invoices`);
  }
  r = await call('GET', '/api/billing/invoices', undefined, cookies.Manager);
  check(r.status === 200 && Array.isArray(r.json.invoices), 'billing: Manager can view invoices');
  r = await call('POST', '/api/billing/drafts', { clientId: 'CLI-1002', period: '2026-01', overtime: {} }, cookies.Manager);
  check(r.status === 403, 'billing: Manager cannot generate a draft');
  r = await call('POST', '/api/billing/drafts', { clientId: 'CLI-1002', period: '2026-01', overtime: {} }, cookies.Viewer);
  check(r.status === 403, 'billing: Viewer cannot generate a draft');
  r = await call('POST', '/api/billing/drafts', { clientId: 'CLI-9999', period: '2026-12', overtime: {} }, cookies.Finance);
  check(r.status === 400, 'billing: an unknown client is refused');
  r = await call('POST', '/api/billing/drafts', { clientId: 'CLI-1002', period: '2026-01', overtime: {} }, cookies.Finance);
  check(r.status === 409 && r.json.code === 'no_approved_days', 'billing: a month with no approved days makes no draft');
  r = await call('POST', '/api/billing/drafts', { clientId: 'CLI-1002', period: '2026-12', overtime: { 'EMP-1002': -3 } }, cookies.Finance);
  check(r.status === 400, 'billing: negative overtime is refused');
  r = await call('POST', '/api/billing/invoices/INV-2026-11-001/issue', undefined, cookies.Finance);
  check(r.status === 409 && r.json.code === 'not_draft', 'billing: an issued invoice cannot be issued again');
  r = await call('POST', '/api/billing/invoices/INV-2026-11-002/paid', undefined, cookies.Manager);
  check(r.status === 403, 'billing: Manager cannot mark an invoice paid');
  r = await call('POST', '/api/billing/invoices/INV-2026-11-002/paid', undefined, cookies.Finance);
  check(r.status === 200 && r.json.invoice.status === 'Paid', 'billing: Finance marks an issued invoice paid');
  r = await call('POST', '/api/billing/invoices/INV-2026-11-002/paid', undefined, cookies.Admin);
  check(r.status === 409, 'billing: an invoice cannot be marked paid twice');
  r = await call('PUT', '/api/state/arcada-client-billing-v1', { value: [], base: 0 }, cookies.Finance);
  check(r.status === 403, 'billing: invoices cannot be written through the generic state route, even by Finance');
  r = await call('PUT', '/api/state/arcada-client-billing-v1', { value: [], base: 0 }, cookies.Admin);
  check(r.status === 403, 'billing: not even Admin can write invoices through the generic state route');

  // State read: billing and rate cards are hidden from roles that may not see them.
  r = await call('GET', '/api/state', undefined, cookies.Viewer);
  check(r.status === 200 && !('arcada-client-billing-v1' in r.json) && !('arcada-rate-cards-v1' in r.json), 'billing: Viewer does not receive invoices or rate cards');
  r = await call('GET', '/api/state', undefined, cookies.Manager);
  check(r.status === 200 && 'arcada-client-billing-v1' in r.json, 'billing: Manager receives invoices');
  r = await call('GET', '/api/state', undefined, cookies.Employee);
  check(r.status === 403, 'billing: Employee gets no workspace state');

  // Vendor isolation over the portal route: only its own issued invoices.
  r = await call('GET', '/api/vendor/portal', undefined, cookies.Vendor);
  check(r.status === 200, 'vendor: portal loads');
  const vendorInvoices = r.json.billing ?? [];
  check(vendorInvoices.every(i => i.status !== 'Draft'), 'vendor: no drafts in the portal');
  check(!vendorInvoices.some(i => i.number === 'INV-2026-11-001' || i.number === 'INV-2026-10-001'), 'vendor: invoices of another company are not shown');
  check(!r.text.includes('rateSource'), 'vendor: no internal rate sources in the portal');

  // ----- Compliance expiries RBAC -----
  r = await call('GET', '/api/compliance/expiries', undefined, cookies.Manager);
  check(r.status === 200 && Array.isArray(r.json.items), 'compliance: Manager sees the expiry dashboard');
  r = await call('GET', '/api/compliance/expiries', undefined, cookies.Admin);
  check(r.status === 200, 'compliance: Admin sees the expiry dashboard');
  r = await call('GET', '/api/compliance/expiries', undefined, cookies.Finance);
  check(r.status === 403, 'compliance: Finance cannot see the expiry dashboard');
  r = await call('GET', '/api/compliance/expiries', undefined, cookies.Viewer);
  check(r.status === 403, 'compliance: Viewer cannot see the expiry dashboard');

  // ----- Runaway -----
  r = await call('GET', '/api/state', undefined, cookies.Admin);
  const people = r.json['arcada-people-v1'];
  const target = people.find(p => p.status === 'Active' && p.clientId && p.id !== 'EMP-1002');
  check(Boolean(target), 'runaway: a target worker with an active client placement exists');
  check(Boolean(target.clientId), 'runaway: the target has an open client placement before filing');
  const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const inDays = n => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

  r = await call('POST', `/api/people/${target.id}/runaway`, { date: today }, cookies.Finance);
  check(r.status === 403, 'runaway: Finance cannot file a runaway');
  r = await call('POST', `/api/people/${target.id}/runaway`, { date: today }, cookies.Viewer);
  check(r.status === 403, 'runaway: Viewer cannot file a runaway');
  r = await call('POST', `/api/people/${target.id}/runaway`, { date: inDays(3) }, cookies.Manager);
  check(r.status === 400, 'runaway: a future date is refused');
  r = await call('POST', `/api/people/${target.id}/runaway`, { date: inDays(-40) }, cookies.Manager);
  check(r.status === 400, 'runaway: a date more than 31 days back is refused');

  // Link an Employee account to the target before filing, so the punch block can be tested afterwards.
  r = await call('POST', '/api/users', { email: 'runaway@ops.example', role: 'Employee', name: 'Runaway Test', password: PW, employeeId: target.id }, admin);
  check(r.status === 201, 'runaway: an employee account is linked to the target');
  r = await call('POST', '/api/login', { email: 'runaway@ops.example', password: PW });
  const runawayCookie = r.cookie;
  check(runawayCookie, 'runaway: the linked employee signs in before filing');

  r = await call('POST', `/api/people/${target.id}/runaway`, { date: inDays(-2), note: 'Left site, did not return' }, cookies.Manager);
  check(r.status === 200 && r.json.ok === true, 'runaway: Manager files a runaway two days back');

  r = await call('GET', '/api/state', undefined, cookies.Admin);
  const after = r.json['arcada-people-v1'].find(p => p.id === target.id);
  check(after && after.status === 'Runaway' && after.exitDate === inDays(-2), 'runaway: the profile is archived with status Runaway and the incident date');
  const placementsAfter = (r.json['arcada-client-assignments-v1'] ?? []).filter(a => a.employeeId === target.id);
  check(!placementsAfter.some(a => !a.to), 'runaway: no placement is left open');
  check(placementsAfter.some(a => a.to === inDays(-2)), 'runaway: the placement closes on the incident date');
  check(after.clientId === '' && after.siteId === '', 'runaway: the worker is detached from the client and site');
  check(r.json['arcada-people-v1'].some(p => p.id === target.id), 'runaway: the profile is kept, not deleted');

  r = await call('POST', `/api/people/${target.id}/runaway`, { date: inDays(-1) }, cookies.Manager);
  check(r.status === 409, 'runaway: a closed worker cannot be filed again');

  r = await call('POST', '/api/me/attendance', {}, runawayCookie);
  check(r.status === 403, 'runaway: punches are blocked for the archived worker');

  // Audit: the filing is recorded and only Admin reads the log.
  r = await call('GET', '/api/audit-log?action=worker.runaway', undefined, cookies.Admin);
  check(r.status === 200 && r.json.events.some(e => e.target.includes(target.id)), 'audit: the runaway filing is in the log');
  for (const role of ['Manager', 'Finance', 'Viewer', 'Employee', 'Vendor']) {
    r = await call('GET', '/api/audit-log', undefined, cookies[role]);
    check(r.status === 403, `audit: ${role} cannot read the audit log`);
  }
  r = await call('GET', '/api/audit-log?action=auth.sign-in', undefined, cookies.Admin);
  check(r.status === 200 && r.json.events.length >= 1, 'audit: sign-ins are recorded');
  r = await call('GET', '/api/audit-log?action=nope', undefined, cookies.Admin);
  check(r.status === 400, 'audit: an unknown action filter is refused');
  r = await call('GET', '/api/audit-log?from=2999-01-01', undefined, cookies.Admin);
  check(r.status === 200 && r.json.events.length === 0, 'audit: the date filter works');
  r = await call('GET', '/api/audit-log?actor=Ops%20Vendor', undefined, cookies.Admin);
  check(r.status === 200 && Array.isArray(r.json.events), 'audit: the actor filter works');

  // ----- Session survival across a restart -----
  r = await call('GET', '/api/session', undefined, admin);
  check(r.json?.user?.email === ADMIN, 'sessions: the admin is signed in before restart');
  const sessionsFile = join(dir, 'sessions.json');
  check(existsSync(sessionsFile), 'sessions: the session file is written under ARCADA_DATA_DIR');
  const token = decodeURIComponent(admin.replace('arcada_session=', ''));
  check(!readFileSync(sessionsFile, 'utf8').includes(token), 'sessions: no raw token is stored on disk');
  await stop();
  start();
  await waitForServer();
  r = await call('GET', '/api/session', undefined, admin);
  check(r.json?.user?.email === ADMIN, 'sessions: the admin is still signed in after a restart');
  r = await call('GET', '/api/session', undefined, cookies.Manager);
  check(r.json?.user?.role === 'Manager', 'sessions: other roles survive a restart too');

  // Sign-out ends the session, and it stays ended after a restart.
  r = await call('POST', '/api/logout', {}, cookies.Viewer);
  await stop();
  start();
  await waitForServer();
  r = await call('GET', '/api/session', undefined, cookies.Viewer);
  check(r.json?.user === null, 'sessions: a signed-out session stays ended after a restart');

  console.log(results.join('\n'));
  console.log(`\nOperations: ${results.length} checks passed.`);
} catch (error) {
  console.error(results.join('\n'));
  console.error(error instanceof Error ? error.message : error);
  console.error(serverLog.slice(-2000));
  process.exitCode = 1;
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
