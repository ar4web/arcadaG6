// Arcada server: serves the built app and a small API for sign-in and workspace storage.
// Run: npm run build && npm start. First run needs ARCADA_ADMIN_EMAIL and ARCADA_ADMIN_PASSWORD.
import { withValues } from './state-batch.mjs';
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { join, extname, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAFF_WRITE_ROLES, PAYROLL_KEYS, PAYROLL_ROLES, redactStateFor, linkedEmployee, employeeProfile, employeePayslips, employeeLeave, validateLeave, newLeaveRequest } from './access.mjs';
import { randomUUID } from 'node:crypto';
import { ATTENDANCE_RECORDS_KEY, ATTENDANCE_SETTINGS_KEY, evaluateCheck, cleanSites, riyadhClock } from './attendance.mjs';
import { createAttendanceLog } from './attendance-log.mjs';
import { buildCsp, zatcaMode, publicConfig } from './config.mjs';
import { createAddressLookup } from './addressLookup.mjs';
import { ensureTestAccounts } from './test-accounts.mjs';
import { vendorPortal, checkDecision, checkRequest, createClientPortalStore, clientWorkers, clientRecord, publicRequest, MONTH, ASSIGNMENTS_KEY, assignmentHistory, effectiveHistory, isAssignedOn, recordAssignments, clientTimesheetWorkers } from './vendor.mjs';
import { createAuditLog, AUDIT_ACTIONS } from './audit-log.mjs';
import { buildDraft, cardFor, nextInvoiceNumber, issueInvoice, markPaid, vendorView, rateCardProblems, addDays, MAX_OVERTIME_HOURS } from './billing.mjs';
import { complianceItems } from './compliance.mjs';
import { checkRunawayInput, closePlacement, payrollConflicts, RUNAWAY_BACKDATE_DAYS } from './runaway.mjs';
import { ASSIGN_ROLES, checkTransferInput, planTransfer, applyTransfer, syncPeopleToToday, timelineFor, todayRiyadh } from './assignments.mjs';

const addressLookup = createAddressLookup();

// Content Security Policy, built once from the environment (adds the map tile host only when configured).
const CSP = buildCsp();

// Who may see and review attendance, and who may read monthly summaries for payroll.
const ATTENDANCE_STAFF = ['Admin', 'Manager'];
const BILLING_KEY = 'arcada-client-billing-v1';
const RATE_CARDS_KEY = 'arcada-rate-cards-v1';
const BILLING_WRITE_ROLES = ['Admin', 'Finance'];
const BILLING_READ_ROLES = ['Admin', 'Finance', 'Manager'];
const COMPLIANCE_ROLES = ['Admin', 'Manager'];
const AUDIT_ROLES = ['Admin'];
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ATTENDANCE_SUMMARY_ROLES = ['Admin', 'Manager', 'Finance'];
// Behind a reverse proxy, set ARCADA_TRUST_PROXY=1 so the real client address is read from X-Forwarded-For.
function clientIp(req) {
  if (process.env.ARCADA_TRUST_PROXY === '1') {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || 'unknown';
}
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
const sessions = createSessions(join(dataDir, 'sessions.json'));
const audit = createAuditLog(dataDir);
const actorOf = session => ({ actor: session.name, role: session.role });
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
// Development and staging test accounts (ARCADA_TEST_ACCOUNTS=1). Runs on every start so a data reset keeps them.
ensureTestAccounts(users);
const clientStore = createClientPortalStore(dataDir);

const REVISIONS = '__revisions';
// The parsed state is kept between reads and reloaded only when the file changes on disk (size or modified time).
// Callers that change the object must copy it first (structuredClone); writeState drops the cache.
let stateCache = null;
let stateCacheKey = '';
const readState = () => {
  if (!existsSync(STATE_FILE)) return {};
  const info = statSync(STATE_FILE);
  const key = `${info.size}:${info.mtimeMs}`;
  if (!stateCache || key !== stateCacheKey) {
    stateCache = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    stateCacheKey = key;
  }
  return stateCache;
};
const writeState = state => {
  const tmp = `${STATE_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(state));
  renameSync(tmp, STATE_FILE);
  stateCache = null;
};

// Attendance punches live in their own server-only log (see server/attendance-log.mjs).
const attendanceLog = createAttendanceLog({ dir: dataDir, retentionDays: Number(process.env.ARCADA_ATTENDANCE_RETENTION_DAYS) || 365 });
// Punches saved in the shared state by earlier versions are moved to the log once. Nothing is dropped.
function moveAttendanceFromState() {
  const state = structuredClone(readState());
  if (!Array.isArray(state[ATTENDANCE_RECORDS_KEY])) return 0;
  const moved = attendanceLog.importRecords(state[ATTENDANCE_RECORDS_KEY]);
  delete state[ATTENDANCE_RECORDS_KEY];
  if (state[REVISIONS]) delete state[REVISIONS][ATTENDANCE_RECORDS_KEY];
  writeState(state);
  return moved;
}
const movedPunches = moveAttendanceFromState();
if (movedPunches) console.log(`Moved ${movedPunches} attendance punches from the shared state to the attendance log.`);
// Retention: raw punches older than ARCADA_ATTENDANCE_RETENTION_DAYS (default 365) are archived; summaries stay.
const runRetention = () => {
  const archived = attendanceLog.archiveOld(riyadhClock(new Date()).date);
  if (archived) console.log(`Archived ${archived} raw attendance punches (summaries kept).`);
};
runRetention();
setInterval(runRetention, 24 * 60 * 60 * 1000).unref();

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
const publicUser = user => ({ email: user.email, name: user.name, role: user.role, language: user.language === 'ar' ? 'ar' : 'en', ...(user.employeeId ? { employeeId: user.employeeId } : {}), ...(user.clientId ? { clientId: user.clientId } : {}) });
const maskIban = iban => (iban ? `•••• ${String(iban).replace(/\s+/g, '').slice(-4)}` : '');

/** Save a value only if the client saw the latest revision (or forces the save). Returns a result object. */
// Keep people.clientId and siteId equal to the assignment that applies today, so a scheduled transfer takes effect on its date.
function syncAssignments() {
  const state = readState();
  const people = Array.isArray(state['arcada-people-v1']) ? state['arcada-people-v1'] : null;
  if (!people) return;
  const sync = syncPeopleToToday(people, effectiveHistory(assignmentHistory(state), people), todayRiyadh(new Date()));
  if (sync.changed) saveValue('arcada-people-v1', sync.people, undefined, true);
}

// Several keys in one write: both land or neither does.
function saveValues(updates) {
  writeState(withValues(readState(), updates));
}

function saveValue(key, value, base, force) {
  const state = structuredClone(readState());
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
    if (!passwordOk) { audit.record({ actor: email || 'unknown', action: 'auth.sign-in-failed', detail: 'Wrong email or password' }); return send(res, 401, { error: 'Email or password is not correct.' }); }
    if (user.totpSecret) {
      const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
      if (!code) return send(res, 401, { error: 'Enter the 6-digit code from your authenticator app.', needsCode: true });
      const step = matchTotp(user.totpSecret, code, user.totpLastStep ?? -1);
      if (step === null) { audit.record({ actor: user.email, action: 'auth.sign-in-failed', detail: 'Wrong authenticator code' }); return send(res, 401, { error: 'The code is not correct. Check the time on your phone and try again.', needsCode: true }); }
      users.update(user.email, { totpLastStep: step });
    }
    limiter.reset(ip);
    const token = sessions.create(user);
    audit.record({ actor: user.name, role: user.role, action: 'auth.sign-in', target: user.email });
    return send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': `arcada_session=${encodeURIComponent(token)}; ${cookieFlags()}; Max-Age=28800` });
  }

  if (path === '/api/logout' && req.method === 'POST') {
    if (session) audit.record({ ...actorOf(session), action: 'auth.sign-out', target: session.email });
    sessions.drop(cookieValue(req, 'arcada_session'));
    return send(res, 200, { ok: true }, { 'Set-Cookie': `arcada_session=; ${cookieFlags()}; Max-Age=0` });
  }

  if (!session) return send(res, 401, { error: 'Sign in first.' });

  // ---- Compliance expiries (Admin and Manager) ----
  if (path === '/api/compliance/expiries' && req.method === 'GET') {
    if (!COMPLIANCE_ROLES.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can see expiries.' });
    const state = readState();
    const today = riyadhClock(new Date()).date;
    const items = complianceItems({
      people: Array.isArray(state['arcada-people-v1']) ? state['arcada-people-v1'] : [],
      documents: Array.isArray(state['arcada-documents-v1']) ? state['arcada-documents-v1'] : [],
      contracts: Array.isArray(state['arcada-client-contracts-v1']) ? state['arcada-client-contracts-v1'] : [],
      clients: Array.isArray(state['arcada-clients-v1']) ? state['arcada-clients-v1'] : [],
      today,
    });
    return send(res, 200, { today, items });
  }

  // ---- Runaway / absconded (Admin and Manager) ----
  const runawayMatch = path.match(/^\/api\/people\/([^/]+)\/runaway$/);
  if (runawayMatch && req.method === 'POST') {
    if (!ATTENDANCE_STAFF.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can record a runaway.' });
    const employeeId = decodeURIComponent(runawayMatch[1]);
    const body = await readJson(req, 8 * 1024);
    const state = readState();
    const people = Array.isArray(state['arcada-people-v1']) ? state['arcada-people-v1'] : [];
    const today = riyadhClock(new Date()).date;
    const check = checkRunawayInput({ people, employeeId, date: body.date, today, minDate: addDays(today, -RUNAWAY_BACKDATE_DAYS) });
    if (!check.ok) return send(res, check.status, { error: check.error, code: check.code });
    const date = String(body.date);
    const note = String(body.note ?? '').trim().slice(0, 300);
    const history = effectiveHistory(assignmentHistory(state), people);
    const closedPlacement = closePlacement(history, employeeId, date);
    const nextPeople = people.map(p => (p.id === employeeId ? { ...p, status: 'Runaway', exitDate: date, exitReason: 'Runaway / absconded', runawayOn: date, runawayNote: note, clientId: '', siteId: '' } : p));
    saveValues([[ASSIGNMENTS_KEY, closedPlacement.history], ['arcada-people-v1', nextPeople]]);
    audit.record({ ...actorOf(session), action: 'worker.runaway', target: `${employeeId} ${check.person.name}`, detail: `Incident ${date}; placement closed: ${closedPlacement.closed?.clientId ?? 'none'}; scheduled removed: ${closedPlacement.removed}` });
    return send(res, 200, { ok: true, date, closedClient: closedPlacement.closed?.clientId ?? null, removedScheduled: closedPlacement.removed });
  }

  // ---- Client billing: Finance and Admin write; Manager reads ----
  if (path.startsWith('/api/billing/')) {
    if (!BILLING_READ_ROLES.includes(session.role)) return send(res, 403, { error: 'Only finance, managers and administrators can see billing.' });
    if (req.method === 'GET' && path === '/api/billing/invoices') {
      const invoices = readState()[BILLING_KEY];
      return send(res, 200, { invoices: Array.isArray(invoices) ? invoices : [] });
    }
    if (!BILLING_WRITE_ROLES.includes(session.role)) return send(res, 403, { error: 'Only finance and administrators can change billing.' });
    const state = readState();
    const invoices = Array.isArray(state[BILLING_KEY]) ? state[BILLING_KEY] : [];
    if (req.method === 'POST' && path === '/api/billing/drafts') {
      const body = await readJson(req, 16 * 1024);
      const clientId = String(body.clientId ?? '');
      const period = String(body.period ?? '');
      if (!MONTH.test(period)) return send(res, 400, { error: 'Month must look like 2026-12.' });
      if (!clientRecord(state, clientId)) return send(res, 400, { error: 'Choose a client company.' });
      const overtime = {};
      for (const [id, raw] of Object.entries(body.overtime ?? {})) {
        const hours = Number(raw);
        if (raw === '' || raw === null || raw === undefined || hours === 0) continue;
        if (!Number.isFinite(hours) || hours < 0 || hours > MAX_OVERTIME_HOURS) return send(res, 400, { error: `Overtime hours must be between 0 and ${MAX_OVERTIME_HOURS}.` });
        overtime[id] = Math.round(hours * 100) / 100;
      }
      if (invoices.some(i => i.clientId === clientId && i.period === period && i.status !== 'Draft')) {
        return send(res, 409, { error: 'An invoice for this client and month is already issued, so a new draft cannot be made.', code: 'already_issued' });
      }
      const people = Array.isArray(state['arcada-people-v1']) ? state['arcada-people-v1'] : [];
      const built = buildDraft({
        clientId, period, people,
        history: effectiveHistory(assignmentHistory(state), people),
        decisions: clientStore.decisions(),
        summaries: attendanceLog.summaries(period),
        rateCards: Array.isArray(state[RATE_CARDS_KEY]) ? state[RATE_CARDS_KEY] : [],
        overtime,
        clients: Array.isArray(state['arcada-clients-v1']) ? state['arcada-clients-v1'] : [],
      });
      if (!built.ok) return send(res, built.status, { error: built.error, code: built.code });
      const number = nextInvoiceNumber(invoices, period);
      const invoice = {
        id: number, clientId, number, period, status: 'Draft', issuedOn: '', dueOn: '',
        amount: built.subtotal, vat: built.vat, total: built.total, lines: built.lines, billedDays: built.billedDays,
        overtime, createdAt: new Date().toISOString(), createdBy: session.name,
      };
      // A new draft replaces an older draft for the same client and month. Issued invoices are never replaced.
      saveValue(BILLING_KEY, [...invoices.filter(i => !(i.clientId === clientId && i.period === period && i.status === 'Draft')), invoice], undefined, true);
      audit.record({ ...actorOf(session), action: 'billing.draft-generated', target: number, detail: `${built.clientName} ${period}; ${built.lines.length} lines; total ${built.total}` });
      return send(res, 201, { invoice });
    }
    const invoiceMatch = path.match(/^\/api\/billing\/invoices\/([^/]+)\/(issue|paid)$/);
    if (invoiceMatch && req.method === 'POST') {
      const id = decodeURIComponent(invoiceMatch[1]);
      const index = invoices.findIndex(i => i.id === id);
      if (index < 0) return send(res, 404, { error: 'Invoice not found.' });
      const today = riyadhClock(new Date()).date;
      const result = invoiceMatch[2] === 'issue' ? issueInvoice(invoices[index], today) : markPaid(invoices[index], today);
      if (!result.ok) return send(res, result.status, { error: result.error, code: result.code });
      const next = invoices.map((i, n) => (n === index ? result.invoice : i));
      saveValue(BILLING_KEY, next, undefined, true);
      audit.record({ ...actorOf(session), action: invoiceMatch[2] === 'issue' ? 'billing.issued' : 'billing.paid', target: id, detail: `total ${result.invoice.total}` });
      return send(res, 200, { invoice: result.invoice });
    }
    return send(res, 404, { error: 'Not found.' });
  }

  // ---- Audit log: Admin only, read-only, append-only on disk ----
  if (path === '/api/audit-log' && req.method === 'GET') {
    if (!AUDIT_ROLES.includes(session.role)) return send(res, 403, { error: 'Only administrators can read the audit log.' });
    const q = url.searchParams;
    const action = q.get('action') || '';
    const from = q.get('from') || '';
    const to = q.get('to') || '';
    if (action && !AUDIT_ACTIONS.includes(action)) return send(res, 400, { error: 'Unknown action.' });
    if ((from && !DATE_ONLY.test(from)) || (to && !DATE_ONLY.test(to))) return send(res, 400, { error: 'Dates must look like 2026-12-31.' });
    const limit = Math.min(500, Math.max(1, Number(q.get('limit')) || 200));
    const events = audit.query({ actor: (q.get('actor') || '').slice(0, 100), action, from, to, target: (q.get('target') || '').slice(0, 100), limit });
    return send(res, 200, { events, actions: AUDIT_ACTIONS });
  }

  // Client (vendor) portal: a client company sees and acts only on its own workers. Nothing else is reachable.
  // Worker reassignment and transfer: Admin and Manager only. The timeline holds billing rates and reasons,
  // so no other role receives it.
  if (path.startsWith('/api/client-assignments')) {
    if (!ASSIGN_ROLES.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can reassign workers.', code: 'forbidden' });
    syncAssignments();
    const state = readState();
    const people = Array.isArray(state['arcada-people-v1']) ? state['arcada-people-v1'] : [];
    const clients = Array.isArray(state['arcada-clients-v1']) ? state['arcada-clients-v1'] : [];
    const today = todayRiyadh(new Date());
    const history = effectiveHistory(assignmentHistory(state), people);
    if (path === '/api/client-assignments' && req.method === 'GET') {
      // Directory for the transfer form: client companies with their sites, and every worker with the client and site they are on today.
      const clientsOut = clients.map(c => ({ id: c.id, name: c.name, sites: (c.sites ?? []).map(x => ({ id: x.id, name: x.name, city: x.city ?? '' })) }));
      const names = Object.fromEntries(clients.map(c => [c.id, c.name]));
      const siteNames = Object.fromEntries(clients.flatMap(c => (c.sites ?? []).map(x => [x.id, x.name])));
      const workers = people.map(p => ({ id: p.id, name: p.name, title: p.title ?? '', status: p.status ?? '', clientId: p.clientId ?? '', clientName: names[p.clientId] ?? '', siteId: p.siteId ?? '', siteName: siteNames[p.siteId] ?? '' }));
      return send(res, 200, { today, clients: clientsOut, workers });
    }
    const timelineMatch = path.match(/^\/api\/client-assignments\/([^/]+)$/);
    if (timelineMatch && req.method === 'GET') {
      const id = decodeURIComponent(timelineMatch[1]);
      if (!people.some(p => p.id === id)) return send(res, 404, { error: 'Worker not found.', code: 'unknown_worker' });
      return send(res, 200, { employeeId: id, today, timeline: timelineFor(history, id, today, clients) });
    }
    const isPreview = path === '/api/client-assignments/preview';
    const isTransfer = path === '/api/client-assignments/transfer';
    if ((isPreview || isTransfer) && req.method === 'POST') {
      const body = await readJson(req, 16 * 1024);
      const check = checkTransferInput(body, { clients, today });
      if (!check.ok) return send(res, check.status, { error: check.error, code: check.code });
      const value = check.value;
      const rows = planTransfer({ people, history, decisions: clientStore.decisions(), value, today });
      if (isPreview) {
        return send(res, 200, { effectiveDate: value.effective, today, rows, ready: rows.some(r => r.status === 'change') && !rows.some(r => r.status === 'blocked') });
      }
      if (rows.some(r => r.status === 'blocked')) return send(res, 409, { error: 'Some workers cannot be moved yet. Nothing was saved.', code: 'blocked', rows });
      const changes = rows.filter(r => r.status === 'change');
      if (changes.length === 0) return send(res, 200, { ok: true, applied: 0, rows });
      const nextHistory = applyTransfer({ history, plan: rows, value, at: new Date().toISOString(), by: session.name });
      const sync = syncPeopleToToday(people, nextHistory, today);
      const updates = [[ASSIGNMENTS_KEY, nextHistory]];
      if (sync.changed) updates.push(['arcada-people-v1', sync.people]);
      saveValues(updates);
      for (const r of changes) audit.record({ ...actorOf(session), action: 'worker.reassigned', target: `${r.employeeId} ${r.name}`, detail: `to ${value.clientId} ${value.siteId} from ${value.effective}` });
      return send(res, 200, { ok: true, applied: changes.length, rows });
    }
    return send(res, 404, { error: 'Not found.', code: 'not_found' });
  }

  if (path.startsWith('/api/vendor/')) {
    if (session.role !== 'Vendor') return send(res, 403, { error: 'Client accounts only.' });
    syncAssignments();
    const state = readState();
    const clientId = session.clientId;
    if (!clientRecord(state, clientId)) return send(res, 403, { error: 'This account is not linked to a client company.' });
    const workers = clientWorkers(state, clientId);
    const history = effectiveHistory(assignmentHistory(state), state['arcada-people-v1']);
    const timesheetWorkers = clientTimesheetWorkers(state, clientId, history);
    const isAssigned = (id, date) => isAssignedOn(history, id, clientId, date);
    const recordsFor = id => attendanceLog.forEmployee(id, 100000);
    if (path === '/api/vendor/portal' && req.method === 'GET') {
      const month = url.searchParams.get('month') || riyadhClock(new Date()).date.slice(0, 7);
      if (!MONTH.test(month)) return send(res, 400, { error: 'Month must look like 2026-12.' });
      return send(res, 200, vendorPortal({ state, clientId, month, recordsFor, decisions: clientStore.decisions(), requests: clientStore.requests() }));
    }
    if (path === '/api/vendor/decisions' && req.method === 'POST') {
      const body = await readJson(req, 8 * 1024);
      const check = checkDecision(body, { workers: timesheetWorkers, recordsFor, isAssigned });
      if (!check.ok) return send(res, check.status, { error: check.error });
      const row = clientStore.setDecision({ employeeId: check.employeeId, date: check.date, status: check.decision, note: check.note, at: new Date().toISOString(), by: session.name, clientId });
      audit.record({ actor: session.name, role: 'Vendor', action: 'vendor.decision', target: `${check.employeeId} ${check.date}`, detail: `${check.decision} for ${clientId}` });
      return send(res, 200, { decision: { employeeId: row.employeeId, date: row.date, status: row.status, note: row.note, at: row.at, by: row.by } });
    }
    if (path === '/api/vendor/requests' && req.method === 'POST') {
      const body = await readJson(req, 8 * 1024);
      const check = checkRequest(body, { workers, client: clientRecord(state, clientId) });
      if (!check.ok) return send(res, check.status, { error: check.error });
      const row = clientStore.addRequest({ clientId, kind: check.kind, employeeId: check.employeeId, siteId: check.siteId, details: check.details, by: session.name });
      return send(res, 201, { request: publicRequest(row) });
    }
    return send(res, 404, { error: 'Not found.' });
  }

  // Staff inbox for client requests and disputed timesheets (Admin and Manager).
  if (path === '/api/client-portal/inbox' && req.method === 'GET') {
    if (!ATTENDANCE_STAFF.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can see client requests.' });
    const names = Object.fromEntries((readState()['arcada-clients-v1'] ?? []).map(c => [c.id, c.name]));
    const requests = clientStore.requests().map(r => ({ ...publicRequest(r), clientId: r.clientId, clientName: names[r.clientId] ?? r.clientId, by: r.by })).reverse();
    const disputes = Object.values(clientStore.decisions())
      .filter(d => d.status === 'disputed')
      .map(d => ({ employeeId: d.employeeId, date: d.date, note: d.note, at: d.at, by: d.by, clientName: names[d.clientId] ?? d.clientId }))
      .sort((a, b) => b.at.localeCompare(a.at));
    return send(res, 200, { requests, disputes });
  }
  const requestMatch = path.match(/^\/api\/client-portal\/requests\/([^/]+)$/);
  if (requestMatch && req.method === 'PATCH') {
    if (!ATTENDANCE_STAFF.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can resolve client requests.' });
    const body = await readJson(req, 4 * 1024);
    const resolution = String(body.resolution ?? '').trim();
    if (resolution.length < 3) return send(res, 400, { error: 'Write how the request was resolved (at least 3 characters).' });
    const row = clientStore.resolveRequest(decodeURIComponent(requestMatch[1]), resolution, session.name);
    if (!row) return send(res, 404, { error: 'Request not found.' });
    audit.record({ ...actorOf(session), action: 'vendor.request-resolved', target: row.id, detail: resolution.slice(0, 120) });
    return send(res, 200, { request: publicRequest(row) });
  }

  // Interface language belongs to the user, not the workspace. Any signed-in role can set its own.
  if (path === '/api/me/language' && req.method === 'PUT') {
    const body = await readJson(req, 1024);
    if (body.language !== 'en' && body.language !== 'ar') return send(res, 400, { error: 'Choose English or Arabic.' });
    users.update(session.email, { language: body.language });
    session.language = body.language;
    return send(res, 200, { user: publicUser(session) });
  }

  if (path === '/api/state' && req.method === 'GET') {
    // Employees use /api/me. Other roles get only the keys and fields their role may see.
    if (session.role === 'Employee') return send(res, 403, { error: 'Employees see only their own records.' });
    if (session.role === 'Vendor') return send(res, 403, { error: 'Client accounts see only their own portal.' });
    syncAssignments();
    const out = redactStateFor(session.role, readState());
    // Assignment rows carry billing rates and internal reasons: only Admin and Manager receive them.
    if (!ASSIGN_ROLES.includes(session.role)) { delete out[ASSIGNMENTS_KEY]; if (out[REVISIONS]) delete out[REVISIONS][ASSIGNMENTS_KEY]; }
    return send(res, 200, out);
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

  // Optional services: public flags only (no secrets). Features stay off until built and configured.
  if (path === '/api/config' && req.method === 'GET') return send(res, 200, publicConfig());
  // National Address: staff look up an address to fill a site. Manual entry is always available.
  if (path === '/api/address/search' && req.method === 'GET') {
    if (!ATTENDANCE_STAFF.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can look up addresses.' });
    return send(res, 200, await addressLookup.search(url.searchParams.get('q') ?? ''));
  }
  // ZATCA: live steps (CSID onboarding, signing, clearance) stay behind the mode gate until credentials exist.
  if (path.startsWith('/api/zatca/')) {
    if (session.role !== 'Admin') return send(res, 403, { error: 'Only administrators can use e-invoicing.' });
    if (req.method === 'GET' && path === '/api/zatca/status') return send(res, 200, { mode: zatcaMode(), live: false });
    if (zatcaMode() === 'off') return send(res, 503, { error: 'E-invoicing is off. Add ZATCA credentials and set ARCADA_ZATCA_MODE to sandbox to turn it on.' });
    return send(res, 501, { error: 'Live e-invoicing steps are not built yet. They need the Fatoora API documentation and your credentials.' });
  }
  // Attendance: an employee checks in or out from their own device. The server decides (geofence,
  // accuracy, Riyadh clock, one open session at a time). Read the state after the body (see leave).
  if (path === '/api/me/attendance' && req.method === 'POST') {
    if (session.role !== 'Employee') return send(res, 403, { error: 'Employees only.' });
    const body = await readJson(req, 8 * 1024);
    const state = readState();
    const employee = linkedEmployee(state, session.employeeId);
    if (!employee) return send(res, 403, { error: 'No employee record is linked to this account.' });
    if (employee.status === 'Runaway') return send(res, 403, { error: 'This account is closed. Contact your administrator.' });
    const result = evaluateCheck({
      employeeId: employee.id,
      input: body,
      sites: state[ATTENDANCE_SETTINGS_KEY]?.sites,
      rules: state[ATTENDANCE_SETTINGS_KEY]?.rules,
      records: attendanceLog.forEmployee(employee.id, 50),
      now: new Date(),
      id: randomUUID(),
      ip: clientIp(req),
      deviceId: typeof body.deviceId === 'string' ? body.deviceId : null,
    });
    if (!result.ok) return send(res, result.status, { error: result.error, requiresReason: Boolean(result.requiresReason) });
    const saved = attendanceLog.append(result.record);
    return send(res, 201, { ok: true, record: saved });
  }
  if (path === '/api/me/attendance' && req.method === 'GET') {
    if (session.role !== 'Employee') return send(res, 403, { error: 'Employees only.' });
    const state = readState();
    const employee = linkedEmployee(state, session.employeeId);
    if (!employee) return send(res, 403, { error: 'No employee record is linked to this account.' });
    const today = riyadhClock(new Date()).date;
    const mine = attendanceLog.forEmployee(employee.id, 60);
    const todays = mine.filter(r => r.date === today);
    return send(res, 200, { today, records: mine, checkedIn: todays[todays.length - 1]?.type === 'in', sitesReady: cleanSites(state[ATTENDANCE_SETTINGS_KEY]?.sites).length > 0 });
  }
  // Staff view: pages of punches. First load is the newest page; afterSeq returns only new punches (polling).
  if (path === '/api/attendance/records' && req.method === 'GET') {
    if (!ATTENDANCE_STAFF.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can see attendance.' });
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
    const afterParam = url.searchParams.get('afterSeq');
    const page = afterParam !== null
      ? attendanceLog.page({ afterSeq: Math.max(0, Number(afterParam) || 0), limit })
      : attendanceLog.latest(limit);
    return send(res, 200, page);
  }
  // Staff decision on a flagged punch: approve or reject. Only pending punches can be decided.
  const reviewMatch = path.match(/^\/api\/attendance\/records\/([^/]+)$/);
  if (reviewMatch && req.method === 'PATCH') {
    if (!ATTENDANCE_STAFF.includes(session.role)) return send(res, 403, { error: 'Only managers and administrators can review attendance.' });
    const body = await readJson(req, 4 * 1024);
    if (body.review !== 'approved' && body.review !== 'rejected') return send(res, 400, { error: 'Choose approved or rejected.' });
    const row = attendanceLog.setReview(decodeURIComponent(reviewMatch[1]), { review: body.review, note: body.note, reviewer: publicUser(session).name });
    if (!row) return send(res, 404, { error: 'Record not found, or it has already been reviewed.' });
    return send(res, 200, { ok: true, record: row });
  }
  // Monthly employee-day summaries (payroll reads these; raw punches may be archived).
  if (path === '/api/attendance/summary' && req.method === 'GET') {
    if (!ATTENDANCE_SUMMARY_ROLES.includes(session.role)) return send(res, 403, { error: 'Not allowed to read attendance summaries.' });
    const month = url.searchParams.get('month') || riyadhClock(new Date()).date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) return send(res, 400, { error: 'Month must look like 2026-12.' });
    return send(res, 200, { month, summaries: attendanceLog.summaries(month) });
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
    // Client assignment history is written by the server only, when a worker's client changes.
    if (key === ASSIGNMENTS_KEY) return send(res, 403, { error: 'Client assignments are recorded automatically.' });
    // Invoices change only through the billing routes (draft, issue, paid), so each step is checked and audited.
    if (key === BILLING_KEY) return send(res, 403, { error: 'Invoices are created and changed through the billing routes only.' });
    const body = await readJson(req, MAX_VALUE);
    if (!('value' in body)) return send(res, 400, { error: 'Missing value.' });
    const base = Number.isInteger(body.base) ? body.base : undefined;
    // Billing: rate cards and invoices are changed by Finance and Admin only, through the billing routes where possible.
    if (key === RATE_CARDS_KEY && !BILLING_WRITE_ROLES.includes(session.role)) return send(res, 403, { error: 'Only finance and administrators can change rate cards.' });
    if (key === RATE_CARDS_KEY && Array.isArray(body.value)) {
      for (const card of body.value) {
        const problems = rateCardProblems(card ?? {});
        if (problems.length) return send(res, 400, { error: problems[0] });
      }
    }
    // A worker marked as runaway stays closed. Their status cannot be changed back by a people save.
    if (key === 'arcada-people-v1' && Array.isArray(body.value)) {
      const current = readState()['arcada-people-v1'];
      for (const prev of Array.isArray(current) ? current : []) {
        if (prev.status !== 'Runaway') continue;
        const next = body.value.find(p => p && p.id === prev.id);
        if (next && next.status !== 'Runaway') return send(res, 409, { error: `${prev.name} was marked as runaway. Use the runaway record to change this, not a people save.` });
      }
    }
    // Payroll: a run cannot newly include a runaway worker from the incident month onward.
    if (key === 'arcada-payroll-runs-v1' && Array.isArray(body.value)) {
      const people = readState()['arcada-people-v1'];
      const previousRuns = readState()['arcada-payroll-runs-v1'];
      const keysOf = runs => new Set((Array.isArray(runs) ? runs : []).flatMap(run => (Array.isArray(people) ? people : []).filter(p => p.status === 'Runaway' && p.runawayOn).flatMap(p => payrollConflicts([run], p.id, p.runawayOn).map(() => `${run.id}|${p.id}`))));
      const before = keysOf(previousRuns);
      const after = keysOf(body.value);
      for (const k of after) if (!before.has(k)) {
        const [, employeeId] = k.split('|');
        const worker = (Array.isArray(people) ? people : []).find(p => p.id === employeeId);
        return send(res, 409, { error: `${worker?.name ?? employeeId} was marked as runaway on ${worker?.runawayOn}. Remove that worker from payroll runs from that month onward.` });
      }
    }
    // Read the previous people list before saving, so a change of client can be recorded against its date.
    const before = key === 'arcada-people-v1' ? readState() : null;
    const result = saveValue(key, body.value, base, body.force === true);
    if (result.conflict) return send(res, 409, { error: 'This was changed by someone else.', rev: result.rev, current: result.current });
    if (key === RATE_CARDS_KEY) audit.record({ ...actorOf(session), action: 'billing.rate-cards-saved', target: 'rate cards', detail: `${Array.isArray(body.value) ? body.value.length : 0} cards` });
    if (before && Array.isArray(body.value)) {
      const prevPeople = Array.isArray(before['arcada-people-v1']) ? before['arcada-people-v1'] : [];
      const history = effectiveHistory(assignmentHistory(before), prevPeople);
      const next = recordAssignments(prevPeople, body.value, history, riyadhClock(new Date()).date);
      if (JSON.stringify(next) !== JSON.stringify(assignmentHistory(before))) saveValue(ASSIGNMENTS_KEY, next, undefined, true);
    }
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
    // A Vendor (client) account must point at one client company, so it sees only that company.
    let clientId;
    if (body.role === 'Vendor') {
      clientId = typeof body.clientId === 'string' ? body.clientId : '';
      if (!clientRecord(readState(), clientId)) return send(res, 400, { error: 'Choose the client company this account belongs to.' });
    }
    // An Employee account must point at one employee record, so it sees only that person.
    let employeeId;
    if (body.role === 'Employee') {
      employeeId = typeof body.employeeId === 'string' ? body.employeeId : '';
      if (!linkedEmployee(readState(), employeeId)) return send(res, 400, { error: 'Choose the employee record this account belongs to.' });
    }
    try {
      users.add({ email: body.email.trim(), name: body.name.trim().slice(0, 100), role: body.role, passwordHash: hashPassword(body.password), ...(employeeId ? { employeeId } : {}), ...(clientId ? { clientId } : {}) });
    } catch {
      return send(res, 409, { error: 'That email already has an account.' });
    }
    audit.record({ ...actorOf(session), action: 'user.created', target: body.email.trim(), detail: `Role ${body.role}` });
    return send(res, 201, { ok: true });
  }

  // Admin: set a new password for an account (there is no email, so an admin resets it) and end its sessions.
  if (path === '/api/users/reset-password' && req.method === 'POST') {
    if (session.role !== 'Admin') return send(res, 403, { error: 'Admins only.' });
    const body = await readJson(req, 8 * 1024);
    if (!validEmail(body.email) || !validPassword(body.password)) return send(res, 400, { error: 'Enter an email and a password of 12+ characters.' });
    if (!users.update(body.email, { passwordHash: hashPassword(body.password) })) return send(res, 404, { error: 'No account with that email.' });
    audit.record({ ...actorOf(session), action: 'user.password-reset', target: body.email });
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
    audit.record({ ...actorOf(session), action: 'user.two-factor-off', target: body.email });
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
  const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': CSP };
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
    if (status !== 500) return send(res, status, { error: error.message });
    // Server error: keep the detail in the log, give the user a short reference to quote, and never the stack.
    const reference = randomUUID().slice(0, 8);
    console.error(`[${reference}] ${req.method} ${url.pathname}`, error);
    return send(res, 500, { error: 'Something went wrong.', reference });
  }
});

server.listen(port, host, () => console.log(`Arcada server on http://${host}:${port}`));
