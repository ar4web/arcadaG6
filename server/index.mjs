// Arcada server: serves the built app and a small API for sign-in and workspace storage.
// Run: npm run build && npm start. First run needs ARCADA_ADMIN_EMAIL and ARCADA_ADMIN_PASSWORD.
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { join, extname, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAFF_WRITE_ROLES, PAYROLL_KEYS, PAYROLL_ROLES, redactStateFor, linkedEmployee, employeeProfile, employeePayslips, employeeLeave, validateLeave, newLeaveRequest } from './access.mjs';
import { randomUUID } from 'node:crypto';
import { ATTENDANCE_RECORDS_KEY, ATTENDANCE_SETTINGS_KEY, evaluateCheck, cleanSites, riyadhClock } from './attendance.mjs';
import { ROLES, hashPassword, verifyPassword, validEmail, validPassword, createUserStore, createSessions, createLoginLimiter, newTotpSecret, matchTotp, otpauthUri } from './auth.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dist = join(root, 'dist');
const dataDir = process.env.ARCADA_DATA_DIR || join(root, 'data');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
const secureCookies = process.env.ARCADA_SECURE_COOKIES === '1';
const STATE_FILE = join(dataDir, 'state.json');
const KEY_PATTERN = /^arcada-[a-z0-9-]+-v1$/;
const MAX_BODY = 1024 * 1024;
const MAX_VALUE = 2 * 1024 * 1024;

mkdirSync(dataDir, { recursive: true });
const users = createUserStore(join(dataDir, 'users.json'));
const sessions = createSessions();
const limiter = createLoginLimiter();
// Used when the email is unknown, so both failure paths take the same time (no account probing).
const DUMMY_HASH = hashPassword('not-a-real-account-placeholder');

// First admin: created from environment variables once, never from a default password.
if (users.count() === 0) {
  const email = process.env.ARCADA_ADMIN_EMAIL;
  const password = process.env.ARCADA_ADMIN_PASSWORD;
  if (!validEmail(email) || !validPassword(password)) {
    console.error('No users yet. Set ARCADA_ADMIN_EMAIL and ARCADA_ADMIN_PASSWORD (12+ characters) and start again.');
    process.exit(1);
  }
  users.add({ email, name: process.env.ARCADA_ADMIN_NAME || 'Administrator', role: 'Admin', passwordHash: hashPassword(password) });
  console.log(`Created the first admin account for ${email}.`);
}

const REVISIONS = '__revisions';
const readState = () => (existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {});
const writeState = state => {
  const tmp = `${STATE_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(state));
  renameSync(tmp, STATE_FILE);
};

// Demo data: on the first start with no saved state, load the demo workspace (server/demo-data.json).
// It is written once and never overwrites saved data. Set ARCADA_DEMO_DATA=0 to start empty.
if (process.env.ARCADA_DEMO_DATA !== '0' && !existsSync(STATE_FILE)) {
  const demo = JSON.parse(readFileSync(join(here, 'demo-data.json'), 'utf8'));
  writeState(demo);
  console.log('Loaded the demo workspace (set ARCADA_DEMO_DATA=0 to start empty).');
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...headers });
  res.end(payload);
}

function cookieValue(req, name) {
  const found = String(req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(`${name}=`));
  return found ? decodeURIComponent(found.slice(name.length + 1)) : '';
}

function sessionFor(req) {
  return sessions.get(cookieValue(req, 'arcada_session'));
}

function readJson(req, limit = MAX_BODY) {
  return new Promise((resolveBody, reject) => {
    if (!String(req.headers['content-type'] || '').includes('application/json')) return reject(Object.assign(new Error('Send JSON'), { status: 415 }));
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolveBody(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('Bad JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}

const cookieFlags = () => `HttpOnly; SameSite=Strict; Path=/${secureCookies ? '; Secure' : ''}`;
const publicUser = user => ({ email: user.email, name: user.name, role: user.role, ...(user.employeeId ? { employeeId: user.employeeId } : {}) });
const maskIban = iban => (iban ? `•••• ${String(iban).replace(/\s+/g, '').slice(-4)}` : '');

/** Save a value only if the client saw the latest revision (or forces the save). Returns a result object. */
function saveValue(key, value, base, force) {
  const state = readState();
  const revisions = state[REVISIONS] || {};
  const current = revisions[key] || 0;
  if (!force && base !== undefined && base !== current) {
    return { conflict: true, rev: current, current: state[key] };
  }
  state[key] = value;
  revisions[key] = current + 1;
  state[REVISIONS] = revisions;
  writeState(state);
  return { conflict: false, rev: current + 1 };
}

async function api(req, res, url) {
  const path = url.pathname;
  const session = sessionFor(req);

  if (path === '/api/session' && req.method === 'GET') {
    return session ? send(res, 200, { user: publicUser(session) }) : send(res, 200, { user: null });
  }

  if (path === '/api/login' && req.method === 'POST') {
    const ip = req.socket.remoteAddress || 'unknown';
    if (!limiter.allow(ip)) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
    const body = await readJson(req, 8 * 1024);
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const user = email ? users.find(email) : undefined;
    const password = typeof body.password === 'string' ? body.password : '';
    const passwordOk = verifyPassword(password, user ? user.passwordHash : DUMMY_HASH) && Boolean(user) && password.length > 0;
    if (!passwordOk) return send(res, 401, { error: 'Email or password is not correct.' });
    if (user.totpSecret) {
      const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
      if (!code) return send(res, 401, { error: 'Enter the 6-digit code from your authenticator app.', needsCode: true });
      const step = matchTotp(user.totpSecret, code, user.totpLastStep ?? -1);
      if (step === null) return send(res, 401, { error: 'The code is not correct. Check the time on your phone and try again.', needsCode: true });
      users.update(user.email, { totpLastStep: step });
    }
    limiter.reset(ip);
    const token = sessions.create(user);
    return send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': `arcada_session=${encodeURIComponent(token)}; ${cookieFlags()}; Max-Age=28800` });
  }

  if (path === '/api/logout' && req.method === 'POST') {
    sessions.drop(cookieValue(req, 'arcada_session'));
    return send(res, 200, { ok: true }, { 'Set-Cookie': `arcada_session=; ${cookieFlags()}; Max-Age=0` });
  }

  if (!session) return send(res, 401, { error: 'Sign in first.' });

  if (path === '/api/state' && req.method === 'GET') {
    // Employees use /api/me. Other roles get only the keys and fields their role may see.
    if (session.role === 'Employee') return send(res, 403, { error: 'Employees see only their own records.' });
    return send(res, 200, redactStateFor(session.role, readState()));
  }

  // Employee self-service: the linked employee's own profile, payslips and leave. Nothing about anyone else.
  if (path === '/api/me' && req.method === 'GET') {
    if (session.role !== 'Employee') return send(res, 403, { error: 'Employees only.' });
    const state = readState();
    const employee = linkedEmployee(state, session.employeeId);
    if (!employee) return send(res, 403, { error: 'No employee record is linked to this account.' });
    const payslips = employeePayslips(state, employee.id).map(p => ({ ...p, line: { ...p.line, iban: maskIban(p.line.iban) } }));
    return send(res, 200, { profile: employeeProfile(employee), leave: employeeLeave(state, employee.id), payslips });
  }

  // Attendance: an employee checks in or out from their own device. The server decides (geofence,
  // accuracy, Riyadh clock, one open session at a time). Read the state after the body (see leave).
  if (path === '/api/me/attendance' && req.method === 'POST') {
    if (session.role !== 'Employee') return send(res, 403, { error: 'Employees only.' });
    const body = await readJson(req, 8 * 1024);
    const state = readState();
    const employee = linkedEmployee(state, session.employeeId);
    if (!employee) return send(res, 403, { error: 'No employee record is linked to this account.' });
    const records = Array.isArray(state[ATTENDANCE_RECORDS_KEY]) ? state[ATTENDANCE_RECORDS_KEY] : [];
    const result = evaluateCheck({
      employeeId: employee.id,
      input: body,
      sites: state[ATTENDANCE_SETTINGS_KEY]?.sites,
      rules: state[ATTENDANCE_SETTINGS_KEY]?.rules,
      records,
      now: new Date(),
      id: randomUUID(),
    });
    if (!result.ok) return send(res, result.status, { error: result.error, requiresReason: Boolean(result.requiresReason) });
    saveValue(ATTENDANCE_RECORDS_KEY, [...records, result.record], undefined, true);
    return send(res, 201, { ok: true, record: result.record });
  }
  if (path === '/api/me/attendance' && req.method === 'GET') {
    if (session.role !== 'Employee') return send(res, 403, { error: 'Employees only.' });
    const state = readState();
    const employee = linkedEmployee(state, session.employeeId);
    if (!employee) return send(res, 403, { error: 'No employee record is linked to this account.' });
    const today = riyadhClock(new Date()).date;
    const mine = (Array.isArray(state[ATTENDANCE_RECORDS_KEY]) ? state[ATTENDANCE_RECORDS_KEY] : []).filter(r => r.employeeId === employee.id);
    const todays = mine.filter(r => r.date === today).sort((a, b) => a.at.localeCompare(b.at));
    return send(res, 200, { today, records: mine.slice(-60), checkedIn: todays[todays.length - 1]?.type === 'in', sitesReady: cleanSites(state[ATTENDANCE_SETTINGS_KEY]?.sites).length > 0 });
  }
  if (path === '/api/me/leave' && req.method === 'POST') {
    if (session.role !== 'Employee') return send(res, 403, { error: 'Employees only.' });
    // Read the body first, then the state: reading before the await could lose a request saved meanwhile.
    const body = await readJson(req, 8 * 1024);
    const state = readState();
    const employee = linkedEmployee(state, session.employeeId);
    if (!employee) return send(res, 403, { error: 'No employee record is linked to this account.' });
    const check = validateLeave(state, employee, body);
    if (!check.ok) return send(res, 400, { error: check.error });
    const created = newLeaveRequest(employee.id, body.type, body.start, body.end, check.days);
    const requests = Array.isArray(state['arcada-leave-v1']) ? state['arcada-leave-v1'] : [];
    saveValue('arcada-leave-v1', [...requests, created], undefined, true);
    return send(res, 201, { ok: true, request: created });
  }

  const stateMatch = path.match(/^\/api\/state\/([^/]+)$/);
  if (stateMatch && req.method === 'PUT') {
    const key = decodeURIComponent(stateMatch[1]);
    if (!KEY_PATTERN.test(key)) return send(res, 400, { error: 'Unknown storage key.' });
    if (session.role === 'Viewer') return send(res, 403, { error: 'Viewers can read but not change the workspace.' });
    if (!STAFF_WRITE_ROLES.includes(session.role)) return send(res, 403, { error: 'Only staff roles can change the workspace.' });
    if (PAYROLL_KEYS.includes(key) && !PAYROLL_ROLES.includes(session.role)) return send(res, 403, { error: 'Only payroll roles can change payroll data.' });
    // Check-in records are written only by the check-in route, so no one can edit a record by hand.
    if (key === ATTENDANCE_RECORDS_KEY) return send(res, 403, { error: 'Attendance records are written by check-in only.' });
    if (key === ATTENDANCE_SETTINGS_KEY && session.role !== 'Admin') return send(res, 403, { error: 'Only administrators can change check-in sites and rules.' });
    const body = await readJson(req, MAX_VALUE);
    if (!('value' in body)) return send(res, 400, { error: 'Missing value.' });
    const base = Number.isInteger(body.base) ? body.base : undefined;
    const result = saveValue(key, body.value, base, body.force === true);
    if (result.conflict) return send(res, 409, { error: 'This was changed by someone else.', rev: result.rev, current: result.current });
    return send(res, 200, { ok: true, rev: result.rev });
  }

  // Own account: change password, and two-step sign-in with an authenticator app.
  if (path === '/api/account/password' && req.method === 'POST') {
    const body = await readJson(req, 8 * 1024);
    const user = users.find(session.email);
    if (!user || typeof body.current !== 'string' || !verifyPassword(body.current, user.passwordHash)) {
      return send(res, 400, { error: 'The current password is not correct.' });
    }
    if (!validPassword(body.new)) return send(res, 400, { error: 'The new password needs 12 to 256 characters.' });
    users.update(user.email, { passwordHash: hashPassword(body.new) });
    sessions.dropEmail(user.email);
    return send(res, 200, { ok: true, signedOut: true }, { 'Set-Cookie': `arcada_session=; ${cookieFlags()}; Max-Age=0` });
  }

  if (path === '/api/account/2fa/setup' && req.method === 'POST') {
    const secret = newTotpSecret();
    users.update(session.email, { totpPending: secret });
    return send(res, 200, { secret, uri: otpauthUri(session.email, secret) });
  }

  if (path === '/api/account/2fa/enable' && req.method === 'POST') {
    const body = await readJson(req, 8 * 1024);
    const user = users.find(session.email);
    const step = user?.totpPending ? matchTotp(user.totpPending, String(body.code ?? '').replace(/\s/g, ''), -1) : null;
    if (step === null) return send(res, 400, { error: 'The code is not correct. Set up again if the key was lost.' });
    users.update(user.email, { totpSecret: user.totpPending, totpPending: undefined, totpLastStep: step });
    return send(res, 200, { ok: true, twoFactor: true });
  }

  if (path === '/api/account/2fa/disable' && req.method === 'POST') {
    const body = await readJson(req, 8 * 1024);
    const user = users.find(session.email);
    if (!user || typeof body.password !== 'string' || !verifyPassword(body.password, user.passwordHash)) {
      return send(res, 400, { error: 'The password is not correct.' });
    }
    users.update(user.email, { totpSecret: undefined, totpPending: undefined, totpLastStep: undefined });
    return send(res, 200, { ok: true, twoFactor: false });
  }

  if (path === '/api/users' && req.method === 'GET') {
    if (session.role !== 'Admin') return send(res, 403, { error: 'Admins only.' });
    return send(res, 200, { users: users.list() });
  }

  if (path === '/api/users' && req.method === 'POST') {
    if (session.role !== 'Admin') return send(res, 403, { error: 'Admins only.' });
    const body = await readJson(req, 8 * 1024);
    if (!validEmail(body.email) || !validPassword(body.password) || !ROLES.includes(body.role) || typeof body.name !== 'string' || !body.name.trim()) {
      return send(res, 400, { error: 'Enter a name, a valid email, a role, and a password of 12+ characters.' });
    }
    // An Employee account must point at one employee record, so it sees only that person.
    let employeeId;
    if (body.role === 'Employee') {
      employeeId = typeof body.employeeId === 'string' ? body.employeeId : '';
      if (!linkedEmployee(readState(), employeeId)) return send(res, 400, { error: 'Choose the employee record this account belongs to.' });
    }
    try {
      users.add({ email: body.email.trim(), name: body.name.trim().slice(0, 100), role: body.role, passwordHash: hashPassword(body.password), ...(employeeId ? { employeeId } : {}) });
    } catch {
      return send(res, 409, { error: 'That email already has an account.' });
    }
    return send(res, 201, { ok: true });
  }

  // Admin: set a new password for an account (there is no email, so an admin resets it) and end its sessions.
  if (path === '/api/users/reset-password' && req.method === 'POST') {
    if (session.role !== 'Admin') return send(res, 403, { error: 'Admins only.' });
    const body = await readJson(req, 8 * 1024);
    if (!validEmail(body.email) || !validPassword(body.password)) return send(res, 400, { error: 'Enter an email and a password of 12+ characters.' });
    if (!users.update(body.email, { passwordHash: hashPassword(body.password) })) return send(res, 404, { error: 'No account with that email.' });
    sessions.dropEmail(body.email);
    return send(res, 200, { ok: true });
  }

  // Admin: turn off two-step sign-in for an account that lost its phone.
  if (path === '/api/users/two-factor-off' && req.method === 'POST') {
    if (session.role !== 'Admin') return send(res, 403, { error: 'Admins only.' });
    const body = await readJson(req, 8 * 1024);
    if (!validEmail(body.email) || !users.update(body.email, { totpSecret: undefined, totpPending: undefined, totpLastStep: undefined })) {
      return send(res, 404, { error: 'No account with that email.' });
    }
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'Not found.' });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

function serveStatic(req, res, url) {
  if (!existsSync(dist)) return send(res, 503, 'Build the app first: npm run build', { 'Content-Type': 'text/plain' });
  let decoded;
  try { decoded = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'Bad request path.', { 'Content-Type': 'text/plain' }); }
  const safe = normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  let file = join(dist, safe);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  const type = MIME[extname(file)] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self'; connect-src 'self'; script-src 'self'" };
  res.writeHead(200, headers);
  res.end(readFileSync(file));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, url);
  } catch (error) {
    const status = error.status || 500;
    if (status === 500) console.error(error);
    return send(res, status, { error: status === 500 ? 'Something went wrong.' : error.message });
  }
});

server.listen(port, host, () => console.log(`Arcada server on http://${host}:${port}`));
