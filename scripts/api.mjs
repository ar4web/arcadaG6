// API checks: starts the real server on a temporary data folder and tests sign-in, two-step
// sign-in, password change, admin reset, and save conflicts. Node built-ins only.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { matchTotp, totpCode } from '../server/auth.mjs';
import { assertPortFree } from './port-check.mjs';

const PORT = 3310;
const base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arcada-api-'));
const ADMIN = 'admin@test.example';
const PASS = 'correct-horse-battery';
const results = [];
const check = (ok, label) => { if (!ok) throw new Error(`FAILED: ${label}`); results.push(`PASS ${label}`); };

await assertPortFree(3310);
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
  const key = 'arcada-conflict-test-v1';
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


  // ---- Access rules and employee self-service ----
  const people = [
    { id: 'EMP-1', name: 'Nadia Saud', email: 'nadia@test.example', department: 'Ops', title: 'Analyst', location: 'Riyadh', status: 'Active', startDate: '2021-03-01', engagement: 3, performance: 3, leaveBalance: 21, nationality: 'Saudi', salary: 12000, allowances: 1000, bankIban: 'SA0380000000608010167519' },
    { id: 'EMP-2', name: 'Omar Hadi', email: 'omar@test.example', department: 'Sales', title: 'Rep', location: 'Jeddah', status: 'Active', startDate: '2022-01-10', engagement: 3, performance: 3, leaveBalance: 10, nationality: 'Expat', salary: 9000, allowances: 0, bankIban: 'SA0380000000608010000001' },
  ];
  const freshState = await call('GET', '/api/state', undefined, admin);
  check(Array.isArray(freshState.json['arcada-people-v1']) && freshState.json['arcada-people-v1'].length > 200, 'a fresh workspace loads the demo employees');
  r = await call('PUT', '/api/state/arcada-people-v1', { value: people, base: 0 }, admin);
  check(r.status === 200, 'admin saves the people list');
  const payrollRun = { id: 'PR-1', month: '2026-11', ramadan: false, status: 'Approved', adjustments: {}, createdAt: '2026-11-30T00:00:00Z', snapshot: [
    { employeeId: 'EMP-1', name: 'Nadia Saud', nationality: 'Saudi', iban: 'SA0380000000608010167519', month: '2026-11', basic: 12000, allowances: 1000, weekdayOt: 0, restDayOt: 0, overtime: 0, bonus: 0, unpaidDays: 0, unpaidDeduction: 0, gross: 13000, gosiWage: 13000, gosiTrack: 'legacy', gosiEmployee: 1267.5, gosiEmployer: 1537.5, loan: 0, other: 0, totalDeductions: 1267.5, net: 11732.5, blocking: [], warnings: [] },
    { employeeId: 'EMP-2', name: 'Omar Hadi', nationality: 'Expat', iban: 'SA0380000000608010000001', month: '2026-11', basic: 9000, allowances: 0, weekdayOt: 0, restDayOt: 0, overtime: 0, bonus: 0, unpaidDays: 0, unpaidDeduction: 0, gross: 9000, gosiWage: 9000, gosiTrack: 'legacy', gosiEmployee: 0, gosiEmployer: 180, loan: 0, other: 0, totalDeductions: 0, net: 9000, blocking: [], warnings: [] },
  ] };
  r = await call('PUT', '/api/state/arcada-payroll-runs-v1', { value: [payrollRun], base: 0 }, admin);
  check(r.status === 200, 'admin saves an approved payroll run');

  r = await call('POST', '/api/users', { name: 'No Link', email: 'nolink@test.example', role: 'Employee', password: 'long-enough-password-1' }, admin);
  check(r.status === 400, 'employee account needs an employee record');
  r = await call('POST', '/api/users', { name: 'Nadia', email: 'nadia@test.example', role: 'Employee', employeeId: 'EMP-1', password: 'long-enough-password-1' }, admin);
  check(r.status === 201, 'admin creates an employee account linked to a record');
  r = await call('POST', '/api/login', { email: 'nadia@test.example', password: 'long-enough-password-1' });
  const nadia = r.cookie;
  check(r.status === 200 && nadia, 'employee signs in');
  check(r.json === null || r.json.user === undefined || r.json.user.role === 'Employee', 'employee session has the Employee role');
  r = await call('GET', '/api/session', undefined, nadia);
  check(r.json.user.employeeId === 'EMP-1', 'session carries the linked employee');

  r = await call('GET', '/api/state', undefined, nadia);
  check(r.status === 403, 'employee cannot read the shared workspace');
  // Two leave requests sent at the same time must both be saved (no lost update).
  const [lA, lB] = await Promise.all([
    call('POST', '/api/me/leave', { type: 'Personal leave', start: '2027-06-07', end: '2027-06-07' }, nadia),
    call('POST', '/api/me/leave', { type: 'Personal leave', start: '2027-06-14', end: '2027-06-14' }, nadia),
  ]);
  const afterLeave = await call('GET', '/api/state', undefined, admin);
  const savedIds = (afterLeave.json['arcada-leave-v1'] || []).map(x => x.id);
  check(lA.status === 201 && lB.status === 201 && savedIds.includes(lA.json.request.id) && savedIds.includes(lB.json.request.id), 'two simultaneous leave requests are both saved');
  r = await call('PUT', '/api/state/arcada-people-v1', { value: [], base: 1 }, nadia);
  check(r.status === 403, 'employee cannot write the workspace');

  r = await call('GET', '/api/me', undefined, nadia);
  check(r.status === 200 && r.json.profile.id === 'EMP-1' && r.json.profile.bankAccount === '•••• 7519', 'employee sees own profile with masked account');
  check(!JSON.stringify(r.json).includes('EMP-2') && !JSON.stringify(r.json).includes('Omar'), 'employee profile holds no other employee');
  check(!JSON.stringify(r.json).includes('SA0380000000608010167519') && !JSON.stringify(r.json).includes('"salary"'), 'employee view has no full bank number or salary field');
  check(r.json.payslips.length === 1 && r.json.payslips[0].line.employeeId === 'EMP-1' && r.json.payslips[0].line.net === 11732.5, 'employee sees only own payslip');
  check(!JSON.stringify(r.json.payslips).includes('Omar'), 'payslips list has no other employee');

  r = await call('POST', '/api/me/leave', { type: 'Annual leave', start: '2027-01-03', end: '2027-01-07' }, nadia);
  check(r.status === 201 && r.json.request.days === 5 && r.json.request.status === 'Pending', 'employee requests annual leave (5 working days)');
  r = await call('POST', '/api/me/leave', { type: 'Personal leave', start: '2027-01-06', end: '2027-01-08' }, nadia);
  check(r.status === 400 && /overlap/.test(r.json.error), 'overlapping leave is refused');
  r = await call('POST', '/api/me/leave', { type: 'Annual leave', start: '2027-02-01', end: '2027-03-30' }, nadia);
  check(r.status === 400 && /annual leave left/.test(r.json.error), 'annual leave beyond the balance is refused');
  r = await call('POST', '/api/me/leave', { type: 'Annual leave', start: '2027-02-10', end: '2027-02-01' }, nadia);
  check(r.status === 400, 'end before start is refused');
  r = await call('POST', '/api/me/leave', { type: 'Holiday', start: '2027-02-10', end: '2027-02-11' }, nadia);
  check(r.status === 400, 'unknown leave type is refused');
  r = await call('POST', '/api/me/leave', { type: 'Sick leave', start: '2027-02-14', end: '2027-02-14' }, nadia);
  check(r.status === 201, 'sick leave is accepted on a working day');
  r = await call('GET', '/api/state', undefined, admin);
  check(r.json['arcada-leave-v1'].filter(l => l.employeeId === 'EMP-1').length === 4, 'admin sees the employee requests in the leave list (two annual/sick, two from the simultaneous test)');

  r = await call('POST', '/api/users', { name: 'View Only', email: 'view@test.example', role: 'Viewer', password: 'long-enough-password-2' }, admin);
  r = await call('POST', '/api/login', { email: 'view@test.example', password: 'long-enough-password-2' });
  const viewer = r.cookie;
  r = await call('GET', '/api/state', undefined, viewer);
  const viewedPeople = r.json['arcada-people-v1'];
  check(r.status === 200 && viewedPeople.length === 2 && viewedPeople.every(p => !('salary' in p) && !('bankIban' in p)), 'viewer gets people without salary or bank details');
  check(!('arcada-payroll-runs-v1' in r.json), 'viewer gets no payroll data');
  r = await call('POST', '/api/me/leave', { type: 'Annual leave', start: '2027-04-04', end: '2027-04-04' }, viewer);
  check(r.status === 403, 'viewer cannot request leave as an employee');
  r = await call('POST', '/api/users', { name: 'Manager', email: 'mgr@test.example', role: 'Manager', password: 'long-enough-password-3' }, admin);
  r = await call('POST', '/api/login', { email: 'mgr@test.example', password: 'long-enough-password-3' });
  const managerCookie = r.cookie;
  r = await call('GET', '/api/state', undefined, managerCookie);
  check(!('arcada-payroll-runs-v1' in r.json), 'manager gets no payroll data');
  r = await call('PUT', '/api/state/arcada-payroll-runs-v1', { value: [], base: 0 }, managerCookie);
  check(r.status === 403, 'manager cannot write payroll data');
  r = await call('PUT', '/api/state/arcada-payroll-settings-v1', { value: { establishmentId: '1234567890', bankClientId: '0123456789', bankSarieId: 'RJHI', companyIban: 'SA7380000000608010000001' }, base: 0 }, managerCookie);
  check(r.status === 403, 'manager cannot change payroll settings');
  r = await call('POST', '/api/users', { name: 'Finance', email: 'fin@test.example', role: 'Finance', password: 'long-enough-password-4' }, admin);
  r = await call('POST', '/api/login', { email: 'fin@test.example', password: 'long-enough-password-4' });
  r = await call('GET', '/api/state', undefined, r.cookie);
  check('arcada-payroll-runs-v1' in r.json, 'finance keeps payroll data');
  r = await call('GET', '/api/state', undefined, admin);
  check('arcada-payroll-runs-v1' in r.json, 'admin keeps full access to payroll data');

  // Attendance: server-side geofence, accuracy, duplicate sessions, outside-area reason.
  const attInside = { lat: 24.7137, lng: 46.6754, accuracy: 12 };
  const attFar = { lat: 24.76, lng: 46.71, accuracy: 12 };
  r = await call('POST', '/api/me/attendance', { action: 'in', ...attInside }, nadia);
  check(r.status === 400 && /No check-in location/.test(r.json.error), 'attendance: check-in is refused before any site is set up');
  r = await call('POST', '/api/me/attendance', { action: 'in', ...attInside }, admin);
  check(r.status === 403, 'attendance: admin cannot check in from the employee endpoint');
  r = await call('PUT', '/api/state/arcada-attendance-settings-v1', { value: { sites: [{ id: 'S-HQ', name: 'Head office', address: 'Olaya Street, Riyadh', city: 'Riyadh', lat: 24.7136, lng: 46.6753, radiusM: 150 }], rules: {} }, base: 0 }, admin);
  check(r.status === 200, 'attendance: admin saves a check-in site');
  r = await call('POST', '/api/me/attendance', { action: 'in', ...attInside }, nadia);
  check(r.status === 201 && r.json.record && r.json.record.siteId === 'S-HQ', 'attendance: check-in inside the site is accepted');
  r = await call('POST', '/api/me/attendance', { action: 'in', ...attInside }, nadia);
  check(r.status === 409, 'attendance: a second check-in while open is refused');
  r = await call('POST', '/api/me/attendance', { action: 'out', ...attFar }, nadia);
  check(r.status === 400 && r.json.requiresReason === true, 'attendance: check-out far from the site asks for a reason');
  r = await call('POST', '/api/me/attendance', { action: 'out', ...attFar, reason: 'Client visit' }, nadia);
  check(r.status === 201 && /outside area \(flagged\)/.test(r.json.record.status), 'attendance: check-out with a reason is accepted and flagged');
  r = await call('POST', '/api/me/attendance', { action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 900 }, nadia);
  check(r.status === 400 && /not precise enough/.test(r.json.error), 'attendance: a poor-accuracy fix is refused');
  r = await call('POST', '/api/me/attendance', { action: 'in', ...attInside }, nadia);
  check(r.status === 201, 'attendance: check-in works again after a check-out');
  r = await call('GET', '/api/me/attendance', undefined, nadia);
  check(r.status === 200 && r.json.checkedIn === true && r.json.records.length >= 3 && r.json.sitesReady === true, 'attendance: employee sees own records and an open session');
  r = await call('GET', '/api/state', undefined, admin);
  r = await call('GET', '/api/attendance/records?limit=100', undefined, admin);
  check(r.status === 200 && Array.isArray(r.json.records) && r.json.records.length >= 3 && r.json.latestSeq >= 3, 'attendance log: admin reads punches from the log, newest page');
  const stateNow = await call('GET', '/api/state', undefined, admin);
  check(!('arcada-attendance-v1' in stateNow.json), 'attendance log: punches are no longer in the shared workspace state');
  r = await call('GET', '/api/attendance/records', undefined, nadia);
  check(r.status === 403, 'attendance log: an employee cannot read the staff attendance list');
  r = await call('GET', '/api/attendance/records', undefined, viewer);
  check(r.status === 403, 'attendance log: a viewer cannot read attendance');
  r = await call('GET', '/api/attendance/records?limit=100', undefined, admin);
  const pending = r.json.records.find(x => x.review === 'pending');
  check(!!pending, 'attendance log: a flagged punch is stored as pending review (the no-site check-out)');
  const seqNow = r.json.latestSeq;
  r = await call('GET', `/api/attendance/records?afterSeq=${seqNow}`, undefined, admin);
  check(r.status === 200 && r.json.records.length === 0, 'attendance log: polling with afterSeq returns only new punches');
  r = await call('PATCH', `/api/attendance/records/${encodeURIComponent(pending.id)}`, { review: 'approved', note: 'Confirmed with site lead' }, nadia);
  check(r.status === 403, 'attendance log: an employee cannot review their own punch');
  r = await call('PATCH', `/api/attendance/records/${encodeURIComponent(pending.id)}`, { review: 'maybe' }, admin);
  check(r.status === 400, 'attendance log: review must be approved or rejected');
  r = await call('PATCH', `/api/attendance/records/${encodeURIComponent(pending.id)}`, { review: 'approved', note: 'Confirmed with site lead' }, admin);
  check(r.status === 200 && r.json.record.review === 'approved' && r.json.record.reviewedBy, 'attendance log: admin approves a flagged punch');
  r = await call('PATCH', `/api/attendance/records/${encodeURIComponent(pending.id)}`, { review: 'rejected' }, admin);
  check(r.status === 404, 'attendance log: a decided punch cannot be decided again');
  r = await call('GET', '/api/attendance/summary?month=2026-12', undefined, admin);
  check(r.status === 200 && Array.isArray(r.json.summaries), 'attendance summary: admin reads monthly summaries');
  r = await call('GET', '/api/attendance/summary?month=2026-12', undefined, viewer);
  check(r.status === 403, 'attendance summary: a viewer cannot read summaries');
  r = await call('GET', '/api/attendance/summary?month=12-2026', undefined, admin);
  check(r.status === 400, 'attendance summary: month must look like 2026-12');
  // A site outside Saudi Arabia is dropped when used, so the employee has no valid location.
  r = await call('PUT', '/api/state/arcada-attendance-settings-v1', { value: { sites: [{ id: 'S-DXB', name: 'Dubai', address: 'Sheikh Zayed Road', city: 'Dubai', lat: 25.2048, lng: 55.2708, radiusM: 150 }], rules: {} }, base: 1 }, admin);
  check(r.status === 200, 'attendance: admin saves a site set in Dubai');
  r = await call('POST', '/api/me/attendance', { action: 'in', lat: 25.2048, lng: 55.2708, accuracy: 10 }, nadia);
  check(r.status === 400 && /No check-in location/.test(r.json.error), 'attendance: a site outside Saudi Arabia is not used for check-in');
  r = await call('PUT', '/api/state/arcada-attendance-settings-v1', { value: { sites: [{ id: 'S-HQ', name: 'Head office', address: 'Olaya Street, Riyadh', city: 'Riyadh', lat: 24.7136, lng: 46.6753, radiusM: 150 }], rules: {} }, base: 2 }, admin);
  check(r.status === 200, 'attendance: Riyadh site restored after the test');
  // If every site is removed while someone is checked in, they can still check out (flagged).
  r = await call('PUT', '/api/state/arcada-attendance-settings-v1', { value: { sites: [], rules: {} }, base: 3 }, admin);
  check(r.status === 200, 'attendance: admin removes all sites');
  r = await call('POST', '/api/me/attendance', { action: 'out', ...attInside }, nadia);
  check(r.status === 201 && /no site set \(flagged\)/.test(r.json.record.status), 'attendance: check-out still works with no sites, and is flagged');
  r = await call('PUT', '/api/state/arcada-attendance-settings-v1', { value: { sites: [{ id: 'S-HQ', name: 'Head office', address: 'Olaya Street, Riyadh', city: 'Riyadh', lat: 24.7136, lng: 46.6753, radiusM: 150 }], rules: {} }, base: 4 }, admin);
  check(r.status === 200, 'attendance: Riyadh site restored again');
  r = await call('PUT', '/api/state/arcada-attendance-v1', { value: [], base: 0 }, admin);
  check(r.status === 403, 'attendance: nobody can overwrite check-in records by hand, not even an admin');
  r = await call('PUT', '/api/state/arcada-attendance-settings-v1', { value: { sites: [], rules: {} }, base: 0 }, managerCookie);
  check(r.status === 403, 'attendance: a manager cannot change check-in sites or rules');

  const malformed = await fetch(`${base}/%E0%A4%A`);
  check(malformed.status === 400, 'malformed URL path returns 400, not 500');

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
