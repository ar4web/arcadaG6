// RBAC checks for the Vendor (client company) role and the staff side of the client portal.
// Starts its own server on a temporary data directory, seeds two days of punches, and checks what each role
// can and cannot reach. Run with: npm run test:rbac
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';

const PORT = 3391, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-rbac-'));
const PW = 'rbac-password-12345';
const addOne = iso => new Date(Date.parse(iso + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
const ADMIN = 'admin@rbac.example', ADMIN_PW = 'rbac-admin-password-1';
const out = [];
const check = (ok, m) => out.push(`${ok ? 'PASS' : 'FAIL'} ${m}`);
let server = null;

// Keys that must never reach a client-facing response (agency payroll, bank, location, device, review notes).
const FORBIDDEN_KEYS = new Set([
  'iban', 'bank', 'bankaccount', 'salary', 'basic', 'housing', 'allowance', 'gosi', 'payroll', 'payslip',
  'lat', 'lng', 'latitude', 'longitude', 'accuracy', 'ip', 'device', 'useragent', 'passwordhash',
  'nationalid', 'iqama', 'twofactor', 'secret', 'reviewnote', 'flagged', 'photo', 'selfie', 'geofence',
]);
function forbiddenKeysIn(value, path = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => forbiddenKeysIn(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => {
      const hit = FORBIDDEN_KEYS.has(k.toLowerCase()) ? [`${path}.${k}`] : [];
      return [...hit, ...forbiddenKeysIn(v, `${path}.${k}`)];
    });
  }
  return [];
}

function seedAttendance() {
  // Raw punches as the attendance log stores them. Includes GPS, IP, and device fields that must not leak.
  const pin = (employeeId, type, at, status) => ({ employeeId, date: '2026-12-10', type, at, status, lat: 24.7, lng: 46.7, accuracy: 12, ip: '10.1.2.3', device: 'phone-x', flagged: 0 });
  const records = [
    pin('EMP-1001', 'in', '2026-12-10T05:05:00.000Z', 'On time'),
    pin('EMP-1001', 'out', '2026-12-10T14:02:00.000Z', 'On time'),
    pin('EMP-1002', 'in', '2026-12-10T05:40:00.000Z', 'Late'),
    pin('EMP-1002', 'out', '2026-12-10T14:05:00.000Z', 'On time'),
    pin('EMP-1003', 'in', '2026-12-10T05:00:00.000Z', 'On time'),
    pin('EMP-1003', 'out', '2026-12-10T14:00:00.000Z', 'On time'),
  ].map((r, i) => ({ ...r, seq: i + 1 }));
  writeFileSync(join(dir, 'attendance-log.json'), JSON.stringify({ seq: records.length, records }));
}

async function start(extraEnv = {}) {
await assertPortFree(3391);
  server = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: ADMIN_PW, ARCADA_TEST_ACCOUNTS: '1', ARCADA_TEST_PASSWORD: PW, ...extraEnv },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i++) {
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

// A session is the cookie the server sets at sign-in. Each role gets its own.
async function signIn(email, password = PW) {
  const res = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const body = await res.json().catch(() => ({}));
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
  return { status: res.status, user: body.user ?? null, cookie };
}
async function api(method, path, session, body) {
  const headers = {};
  if (session?.cookie) headers.Cookie = session.cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

try {
  seedAttendance();
  await start();

  const vendor = await signIn('test.vendor@arcada.example');
  const admin = await signIn(ADMIN, ADMIN_PW);
  const manager = await signIn('test.manager@arcada.example');
  const viewer = await signIn('test.viewer@arcada.example');
  const finance = await signIn('test.finance@arcada.example');
  const employee = await signIn('test.employee@arcada.example');

  // 1. Sign-in and identity
  check(vendor.status === 200 && vendor.user?.role === 'Vendor', 'vendor test account signs in with the Vendor role');
  check(vendor.user?.clientId === 'CLI-1001' && !vendor.user?.employeeId, 'vendor session is linked to its client company only (CLI-1001)');

  // 2. The Vendor never gets the full workspace or any staff-only route
  const vs = await api('GET', '/api/state', vendor);
  check(vs.status === 403, `vendor: /api/state is refused (got ${vs.status})`);
  const staffRoutes = [
    ['GET', '/api/users'],
    ['GET', '/api/attendance/records'],
    ['GET', '/api/attendance/summary'],
    ['GET', '/api/zatca/status'],
    ['GET', '/api/address/search?q=riyadh'],
    ['GET', '/api/client-portal/inbox'],
  ];
  for (const [m, p] of staffRoutes) {
    const r = await api(m, p, vendor);
    check(r.status === 403, `vendor: ${m} ${p.split('?')[0]} is refused (got ${r.status})`);
  }
  const anon = await api('GET', '/api/vendor/portal?month=2026-12', null);
  check(anon.status === 401, `anonymous: /api/vendor/portal requires sign-in (got ${anon.status})`);

  // 3. Portal scope: own workers, own contracts and invoices, no other client, no sensitive fields
  const portal = await api('GET', '/api/vendor/portal?month=2026-12', vendor);
  check(portal.status === 200 && portal.json?.client?.id === 'CLI-1001', 'vendor: portal loads for its own client');
  const workerIds = (portal.json?.workers ?? []).map(w => w.id).sort();
  check(JSON.stringify(workerIds) === JSON.stringify(['EMP-1001', 'EMP-1002', 'EMP-1005']), `vendor: sees only its own workers (${workerIds.join(', ')})`);
  const raw = JSON.stringify(portal.json ?? {});
  check(!raw.includes('CLI-1002') && !raw.includes('EMP-1003') && !raw.includes('EMP-1006') && !raw.includes('Eastern Hospitality'), 'vendor: no data from another client company');
  check(!raw.includes('INV-2026-11-002') && !raw.includes('CTR-2026-02'), 'vendor: other client invoices and contracts are absent');
  check((portal.json?.contracts ?? []).every(c => c.id.startsWith('CTR-2026-01') || c.id.startsWith('QUO-2027-01')), 'vendor: contracts and quotations are its own');
  check((portal.json?.billing ?? []).length === 2 && portal.json.billing.every(b => b.number.startsWith('INV-')), 'vendor: its own invoices are listed');
  const leaked = forbiddenKeysIn(portal.json);
  check(leaked.length === 0, `vendor: no payroll, bank, location, device, or review fields in the portal${leaked.length ? ' (found ' + leaked.slice(0, 3).join(', ') + ')' : ''}`);
  const rows = portal.json?.timesheets ?? [];
  check(rows.some(r => r.employeeId === 'EMP-1001' && r.date === '2026-12-10'), 'vendor: timesheet rows are present for its worker');
  check(!rows.some(r => r.employeeId === 'EMP-1003'), 'vendor: timesheets for other clients\' workers are absent');

  // 4. Decisions on timesheets
  const day = { employeeId: 'EMP-1001', date: '2026-12-10' };
  const bad1 = await api('POST', '/api/vendor/decisions', vendor, { ...day, decision: 'maybe' });
  check(bad1.status === 400, `vendor: an unknown decision is refused (got ${bad1.status})`);
  const bad2 = await api('POST', '/api/vendor/decisions', vendor, { ...day, decision: 'disputed', note: 'no' });
  check(bad2.status === 400, `vendor: a dispute needs a reason of at least 5 characters (got ${bad2.status})`);
  const bad3 = await api('POST', '/api/vendor/decisions', vendor, { employeeId: 'EMP-1003', date: '2026-12-10', decision: 'approved' });
  check(bad3.status === 403, `vendor: cannot decide on another client's worker (got ${bad3.status})`);
  const bad4 = await api('POST', '/api/vendor/decisions', vendor, { employeeId: 'EMP-1001', date: '2026-12-11', decision: 'approved' });
  check(bad4.status === 400, `vendor: no decision on a day without attendance (got ${bad4.status})`);
  const ok1 = await api('POST', '/api/vendor/decisions', vendor, { ...day, decision: 'approved' });
  check(ok1.status === 200 && ok1.json?.decision?.status === 'approved', `vendor: approves a worked day (got ${ok1.status})`);
  const ok2 = await api('POST', '/api/vendor/decisions', vendor, { employeeId: 'EMP-1002', date: '2026-12-10', decision: 'disputed', note: 'Arrived 05:40, shift starts 08:00 per roster' });
  check(ok2.status === 200 && ok2.json?.decision?.status === 'disputed', `vendor: disputes a day with a reason (got ${ok2.status})`);
  const after = await api('GET', '/api/vendor/portal?month=2026-12', vendor);
  const row = (after.json?.timesheets ?? []).find(r => r.employeeId === 'EMP-1002');
  check(row?.decision?.status === 'disputed' && row.decision.note.startsWith('Arrived'), 'vendor: the saved dispute is shown on the timesheet');
  check(forbiddenKeysIn(after.json).length === 0, 'vendor: decisions do not add forbidden fields');

  // 5. Requests
  const r1 = await api('POST', '/api/vendor/requests', vendor, { kind: 'incident', details: 'Forklift damaged a pallet rack' });
  check(r1.status === 201 && r1.json?.request?.kind === 'incident', `vendor: sends an incident request (got ${r1.status})`);
  const r2 = await api('POST', '/api/vendor/requests', vendor, { kind: 'replacement', details: 'Need cover for the night shift' });
  check(r2.status === 400, `vendor: a replacement names the worker to replace (got ${r2.status})`);
  const r3 = await api('POST', '/api/vendor/requests', vendor, { kind: 'incident', employeeId: 'EMP-1003', details: 'Wrong worker on site' });
  check(r3.status === 403, `vendor: cannot raise a request about another client's worker (got ${r3.status})`);
  const r4 = await api('POST', '/api/vendor/requests', vendor, { kind: 'incident', details: 'hi' });
  check(r4.status === 400, `vendor: a request needs a description (got ${r4.status})`);
  const r5 = await api('POST', '/api/vendor/requests', vendor, { kind: 'replacement', employeeId: 'EMP-1002', details: 'Worker unable to attend' });
  check(r5.status === 201, `vendor: sends a replacement request for its own worker (got ${r5.status})`);

  // 6. Staff side: who can read the inbox and resolve requests
  const inbox = await api('GET', '/api/client-portal/inbox', admin);
  check(inbox.status === 200 && (inbox.json?.requests ?? []).length >= 2, 'admin: reads client requests');
  check((inbox.json?.disputes ?? []).some(d => d.employeeId === 'EMP-1002' && d.clientName === 'Gulf Logistics Co.'), 'admin: sees the dispute with the client company name');
  check((await api('GET', '/api/client-portal/inbox', manager)).status === 200, 'manager: reads client requests');
  check((await api('GET', '/api/client-portal/inbox', viewer)).status === 403, 'viewer: cannot read client requests');
  check((await api('GET', '/api/client-portal/inbox', finance)).status === 403, 'finance: cannot read client requests');
  check((await api('GET', '/api/client-portal/inbox', employee)).status === 403, 'employee: cannot read client requests');
  check((await api('GET', '/api/vendor/portal?month=2026-12', admin)).status === 403, 'admin: is not a client portal account (portal refused)');
  const reqId = r1.json.request.id;
  check((await api('PATCH', `/api/client-portal/requests/${reqId}`, vendor, { resolution: 'Closed by vendor' })).status === 403, 'vendor: cannot resolve its own request');
  check((await api('PATCH', `/api/client-portal/requests/${reqId}`, manager, { resolution: 'x' })).status === 400, 'manager: a resolution needs at least 3 characters');
  const res1 = await api('PATCH', `/api/client-portal/requests/${reqId}`, manager, { resolution: 'Rack repaired, pallet replaced' });
  check(res1.status === 200, `manager: resolves a client request (got ${res1.status})`);
  const vAfter = await api('GET', '/api/vendor/portal?month=2026-12', vendor);
  check((vAfter.json?.requests ?? []).some(r => r.id === reqId && r.resolution.startsWith('Rack')), 'vendor: sees the resolution of its request');

  // 7. Creating a Vendor account needs a valid client company
  const noClient = await api('POST', '/api/users', admin, { name: 'New Client', email: 'client.new@rbac.example', role: 'Vendor', password: PW });
  check(noClient.status === 400, `admin: a Vendor account needs a client company (got ${noClient.status})`);
  const badClient = await api('POST', '/api/users', admin, { name: 'New Client', email: 'client.new@rbac.example', role: 'Vendor', password: PW, clientId: 'CLI-9999' });
  check(badClient.status === 400, `admin: an unknown client company is refused (got ${badClient.status})`);
  const goodClient = await api('POST', '/api/users', admin, { name: 'Eastern Client', email: 'client.east@rbac.example', role: 'Vendor', password: PW, clientId: 'CLI-1002' });
  check(goodClient.status === 201 && goodClient.json?.ok === true, `admin: creates a Vendor linked to CLI-1002 (got ${goodClient.status})`);
  const east = await signIn('client.east@rbac.example');
  const eastPortal = await api('GET', '/api/vendor/portal?month=2026-12', east);
  const eastWorkers = (eastPortal.json?.workers ?? []).map(w => w.id).sort();
  check(JSON.stringify(eastWorkers) === JSON.stringify(['EMP-1003', 'EMP-1006']), `new vendor: sees only CLI-1002 workers (${eastWorkers.join(', ')})`);
  check(!JSON.stringify(eastPortal.json ?? {}).includes('Gulf Logistics'), 'new vendor: cannot see the other client company');
  const eastDec = await api('POST', '/api/vendor/decisions', east, { employeeId: 'EMP-1001', date: '2026-12-10', decision: 'approved' });
  check(eastDec.status === 403, `new vendor: cannot decide on a CLI-1001 worker (got ${eastDec.status})`);

  // 8. Reassignment keeps history. EMP-1002 moves from Gulf (CLI-1001) to Eastern (CLI-1002) on today's date.
  // Days before the move stay with Gulf; days from the move onward belong to Eastern.
  const today = new Date().toISOString().slice(0, 10);
  check(today > '2026-12-10', `precondition: the sandbox date (${today}) is after the seeded attendance day 2026-12-10`);
  const people = (await api('GET', '/api/state', admin)).json['arcada-people-v1'];
  const moved = people.map(x => (x.id === 'EMP-1002' ? { ...x, clientId: 'CLI-1002', siteId: 'SITE-DMM-1' } : x));
  const put = await api('PUT', '/api/state/arcada-people-v1', admin, { value: moved, force: true });
  check(put.status === 200, `admin: moves EMP-1002 to CLI-1002 with a normal workspace save (got ${put.status})`);
  const forgedHistory = await api('PUT', '/api/state/arcada-client-assignments-v1', admin, { value: [], force: true });
  check(forgedHistory.status === 403, `admin: the assignment history cannot be written by hand (got ${forgedHistory.status})`);
  const gulfMoved = await api('GET', '/api/vendor/portal?month=2026-12', vendor);
  check(!(gulfMoved.json?.workers ?? []).some(w => w.id === 'EMP-1002'), 'gulf: EMP-1002 is no longer a current worker');
  check((gulfMoved.json?.timesheets ?? []).some(r => r.employeeId === 'EMP-1002' && r.date === '2026-12-10'), 'gulf: keeps the 2026-12-10 timesheet from before the move');
  check(!(gulfMoved.json?.timesheets ?? []).some(r => r.employeeId === 'EMP-1002' && r.date >= today), 'gulf: no days from the move onward');
  const eastMoved = await api('GET', '/api/vendor/portal?month=2026-12', east);
  check((eastMoved.json?.workers ?? []).some(w => w.id === 'EMP-1002'), 'eastern: EMP-1002 is a current worker');
  check(!(eastMoved.json?.timesheets ?? []).some(r => r.employeeId === 'EMP-1002' && r.date === '2026-12-10'), 'eastern: does not see the 2026-12-10 day that belonged to Gulf');
  const eastOld = await api('POST', '/api/vendor/decisions', east, { employeeId: 'EMP-1002', date: '2026-12-10', decision: 'approved' });
  check(eastOld.status === 403, `eastern: cannot decide on a day before the move (got ${eastOld.status})`);
  const gulfOld = await api('POST', '/api/vendor/decisions', vendor, { employeeId: 'EMP-1002', date: '2026-12-10', decision: 'approved' });
  check(gulfOld.status === 200, `gulf: can still decide on its own historical day (got ${gulfOld.status})`);

  // 8. Staff roles never receive the Vendor role's pages by mistake
  check((await api('POST', '/api/vendor/decisions', manager, { employeeId: 'EMP-1001', date: '2026-12-10', decision: 'approved' })).status === 403, 'manager: the vendor decision endpoint is not open to staff');
  // 9. Worker reassignment and transfer: Admin and Manager only; the other roles get 403 on every route
  const riyadhToday = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  const inSevenDays = new Date(Date.parse(riyadhToday + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
  const clientsNow = (await api('GET', '/api/state', admin)).json?.['arcada-clients-v1'] ?? [];
  const gulfSite = (clientsNow.find(c => c.id === 'CLI-1001')?.sites ?? [])[0]?.id ?? '';
  const easternSite = (clientsNow.find(c => c.id === 'CLI-1002')?.sites ?? [])[0]?.id ?? '';
  const livePeople = (await api('GET', '/api/state', admin)).json?.['arcada-people-v1'] ?? [];
  const movedWorker = livePeople.find(p => p.id === 'EMP-1002');
  const toClient = movedWorker?.clientId === 'CLI-1002' ? 'CLI-1001' : 'CLI-1002';
  const toSite = toClient === 'CLI-1001' ? gulfSite : easternSite;
  const gulfWorker = livePeople.find(p => p.clientId === 'CLI-1001' && p.status !== 'Exited')?.id ?? '';
  const transferBody = { employeeIds: ['EMP-1002'], clientId: toClient, siteId: toSite, effectiveDate: inSevenDays, reason: 'RBAC transfer check' };
  for (const [name, session] of [['employee', employee], ['viewer', viewer], ['finance', finance], ['vendor', vendor]]) {
    const pv = await api('POST', '/api/client-assignments/preview', session, transferBody);
    const tr = await api('POST', '/api/client-assignments/transfer', session, transferBody);
    const tl = await api('GET', '/api/client-assignments/EMP-1002', session);
    check(pv.status === 403 && tr.status === 403 && tl.status === 403, `${name}: preview, transfer and timeline are refused with 403 (got ${pv.status}, ${tr.status}, ${tl.status})`);
    const st = await api('GET', '/api/state', session);
    const leaked = st.json && Object.prototype.hasOwnProperty.call(st.json, 'arcada-client-assignments-v1');
    check(!leaked, `${name}: the state response does not carry the assignment history (rates and reasons)`);
  }
  check((await api('GET', '/api/state', manager)).json?.['arcada-client-assignments-v1'] !== undefined, 'manager: the state response carries the assignment history');
  const pvOk = await api('POST', '/api/client-assignments/preview', manager, transferBody);
  check(pvOk.status === 200 && pvOk.json?.ready === true && pvOk.json?.rows?.[0]?.status === 'change', `manager: preview shows the change (got ${pvOk.status})`);
  check(pvOk.json?.rows?.[0]?.closesOn === new Date(Date.parse(inSevenDays + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10), 'manager: preview shows the old period closing the day before the effective date');
  const badDate = await api('POST', '/api/client-assignments/preview', manager, { ...transferBody, effectiveDate: '2026-02-30' });
  check(badDate.status === 400 && badDate.json?.code === 'bad_date', `manager: an impossible date is refused (got ${badDate.status})`);
  const tlMgr = await api('GET', '/api/client-assignments/EMP-1002', manager);
  check(tlMgr.status === 200 && Array.isArray(tlMgr.json?.timeline), `manager: timeline is readable (got ${tlMgr.status})`);
  const tlNone = await api('GET', '/api/client-assignments/EMP-9999', manager);
  check(tlNone.status === 404, `manager: timeline for an unknown worker is 404 (got ${tlNone.status})`);
  const applied = await api('POST', '/api/client-assignments/transfer', admin, transferBody);
  check(applied.status === 200 && applied.json?.applied === 1, `admin: a scheduled transfer is applied (got ${applied.status})`);
  const again = await api('POST', '/api/client-assignments/transfer', admin, transferBody);
  check(again.status === 200 && again.json?.applied === 0, `admin: repeating the same transfer changes nothing (got ${again.status}, applied ${again.json?.applied})`);
  const vendorOK = await api('POST', '/api/vendor/requests', vendor, { kind: 'transfer', employeeId: gulfWorker, siteId: gulfSite, details: 'Please move this worker to our Riyadh site' });
  check(vendorOK.status === 201 && vendorOK.json?.request?.kind === 'transfer', `vendor: sends a transfer request to its own site (got ${vendorOK.status})`);
  const vendorForeign = await api('POST', '/api/vendor/requests', vendor, { kind: 'transfer', employeeId: gulfWorker, siteId: easternSite, details: 'Move to a site of another company' });
  check(vendorForeign.status === 400, `vendor: a transfer request cannot name another company's site (got ${vendorForeign.status})`);
  const vendorNoWorker = await api('POST', '/api/vendor/requests', vendor, { kind: 'transfer', siteId: gulfSite, details: 'Transfer without naming a worker' });
  check(vendorNoWorker.status === 400, `vendor: a transfer request needs a worker (got ${vendorNoWorker.status})`);
  const vendorView = await api('GET', '/api/vendor/portal', vendor);
  const txt = JSON.stringify(vendorView.json ?? {});
  check(!txt.includes('RBAC transfer check') && !txt.includes('"reason"') && !txt.includes('arcada-client-assignments'), 'vendor: the portal never shows transfer reasons, rates, or the assignment history');
} catch (e) {
  out.push(`FAIL harness error: ${e.message}`);
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}

for (const line of out) console.log(line);
const failed = out.filter(l => l.startsWith('FAIL')).length;
console.log(`\nRBAC: ${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
