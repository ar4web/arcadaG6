// Client (vendor) portal. A client company sees only its own workers, their timesheets, its contracts and its billing.
// It can approve or dispute timesheets and raise incident or replacement requests. Everything else is hidden.
// Pure functions plus a small server-owned store (client-portal.json). Vendor actions never touch the workspace state.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { summarizeDay } from './attendance-log.mjs';

export const VENDOR_DECISIONS = ['approved', 'disputed'];
export const REQUEST_KINDS = ['incident', 'replacement', 'transfer'];
const MONTH = /^\d{4}-\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Fields a client may see about a worker. Pay, bank, personal ID, contact and review details are never included. */
export function clientWorker(person, sites) {
  const site = (sites ?? []).find(s => s.id === person.siteId);
  return {
    id: person.id, name: person.name, title: person.title ?? '', status: person.status ?? '',
    siteId: person.siteId ?? '', siteName: site ? site.name : '',
  };
}

export function clientRecord(state, clientId) {
  const list = Array.isArray(state['arcada-clients-v1']) ? state['arcada-clients-v1'] : [];
  return list.find(c => c.id === clientId) ?? null;
}

/** Workers assigned to this client, shown with their site. */
export function clientWorkers(state, clientId) {
  const client = clientRecord(state, clientId);
  if (!client) return [];
  const people = Array.isArray(state['arcada-people-v1']) ? state['arcada-people-v1'] : [];
  return people.filter(p => p.clientId === clientId).map(p => clientWorker(p, client.sites));
}

// ---- Assignment history --------------------------------------------------------------------------------------------
// A worker's client can change. Each period a worker belonged to a client is kept as a row:
// { employeeId, clientId, siteId, from, to }. "from" is inclusive, "to" is exclusive (null = still assigned).
// Days before a change keep showing for the client that was responsible on that day.
export const ASSIGNMENTS_KEY = 'arcada-client-assignments-v1';
export const EARLIEST = '1970-01-01';

export function assignmentHistory(state) {
  return Array.isArray(state[ASSIGNMENTS_KEY]) ? state[ASSIGNMENTS_KEY] : [];
}

/**
 * Workers that already had a client before any history was recorded are treated as assigned from the start.
 * This is read-only: the stored history is only changed by recordAssignments on a people save.
 */
export function effectiveHistory(history, people) {
  const out = [...history];
  for (const p of people ?? []) {
    if (p.clientId && !history.some(a => a.employeeId === p.id)) {
      out.push({ employeeId: p.id, clientId: p.clientId, siteId: p.siteId ?? '', from: EARLIEST, to: null });
    }
  }
  return out;
}

export function isAssignedOn(history, employeeId, clientId, date) {
  return history.some(a => a.employeeId === employeeId && a.clientId === clientId && a.from <= date && (!a.to || date < a.to));
}

/**
 * Work out the new history after a people save. Reassigning closes the previous period (the old client keeps
 * those days) and opens a new one from the change date. Pure: returns a new array.
 */
export function recordAssignments(prevPeople, nextPeople, history, today) {
  const out = history.map(a => ({ ...a }));
  const prevBy = new Map((prevPeople ?? []).map(p => [p.id, p.clientId ?? '']));
  for (const p of nextPeople ?? []) {
    const next = p.clientId ?? '';
    const site = p.siteId ?? '';
    const prev = prevBy.has(p.id) ? prevBy.get(p.id) : null;
    if (prev === next && (!next || out.some(a => a.employeeId === p.id && !a.to && a.siteId === site))) continue;
    if (prev === null && !next) continue;
    const open = out.find(a => a.employeeId === p.id && !a.to);
    if (open) open.to = today;
    if (next) out.push({ employeeId: p.id, clientId: next, siteId: site, from: today, to: null });
  }
  return out;
}

/** Workers shown on a client's timesheets: current workers plus anyone who worked for it before. */
export function clientTimesheetWorkers(state, clientId, history) {
  const client = clientRecord(state, clientId);
  if (!client) return [];
  const people = Array.isArray(state['arcada-people-v1']) ? state['arcada-people-v1'] : [];
  const ids = new Set(history.filter(a => a.clientId === clientId).map(a => a.employeeId));
  return people.filter(p => p.clientId === clientId || ids.has(p.id)).map(p => clientWorker(p, client.sites));
}

/**
 * Timesheet rows for the workers of this client in one month, from the punch log. Only the totals a client needs:
 * no coordinates, IP, device, or internal review notes. Only days on which the worker was assigned to this client.
 */
export function timesheetRows({ workers, month, recordsFor, decisions, clientId, history }) {
  const rows = [];
  for (const w of workers) {
    const byDate = new Map();
    for (const r of recordsFor(w.id)) {
      if (!r.date || !r.date.startsWith(`${month}-`)) continue;
      if (!isAssignedOn(history, w.id, clientId, r.date)) continue;
      if (!byDate.has(r.date)) byDate.set(r.date, []);
      byDate.get(r.date).push(r);
    }
    for (const date of [...byDate.keys()].sort()) {
      const s = summarizeDay(byDate.get(date));
      const decision = decisions[`${w.id}|${date}`] ?? null;
      rows.push({
        employeeId: w.id, name: w.name, siteName: w.siteName, date,
        firstIn: s.firstIn, lastOut: s.lastOut, minutesWorked: s.minutesWorked,
        lateCount: s.lateCount, openSession: s.openSession, underReview: s.flagged > 0,
        decision: decision ? { status: decision.status, note: decision.note, at: decision.at, by: decision.by } : null,
      });
    }
  }
  return rows;
}

/** The whole portal view for one client and month. Other clients' data is never read into it. */
export function vendorPortal({ state, clientId, month, recordsFor, decisions, requests }) {
  const client = clientRecord(state, clientId);
  if (!client) return null;
  const history = effectiveHistory(assignmentHistory(state), state['arcada-people-v1']);
  const workers = clientWorkers(state, clientId);
  const timesheetWorkers = clientTimesheetWorkers(state, clientId, history);
  const contracts = (Array.isArray(state['arcada-client-contracts-v1']) ? state['arcada-client-contracts-v1'] : [])
    .filter(c => c.clientId === clientId)
    .map(c => ({ id: c.id, kind: c.kind, title: c.title, status: c.status, startDate: c.startDate, endDate: c.endDate, value: c.value }));
  const billing = (Array.isArray(state['arcada-client-billing-v1']) ? state['arcada-client-billing-v1'] : [])
    .filter(b => b.clientId === clientId)
    .map(b => ({ id: b.id, number: b.number, period: b.period, issuedOn: b.issuedOn, dueOn: b.dueOn, amount: b.amount, vat: b.vat, total: b.total, status: b.status }));
  return {
    client: { id: client.id, name: client.name, sites: (client.sites ?? []).map(s => ({ id: s.id, name: s.name, city: s.city ?? '' })) },
    month,
    workers,
    timesheets: timesheetRows({ workers: timesheetWorkers, month, recordsFor, decisions, clientId, history }),
    contracts,
    billing,
    requests: requests.filter(r => r.clientId === clientId).map(publicRequest),
  };
}

export function publicRequest(r) {
  return { id: r.id, kind: r.kind, employeeId: r.employeeId ?? '', siteId: r.siteId ?? '', details: r.details, status: r.status, createdAt: r.createdAt, resolution: r.resolution ?? '' };
}

/** Check a timesheet decision from the client. Returns { ok, error } and the cleaned values. */
export function checkDecision(body, { workers, recordsFor, isAssigned }) {
  const decision = body?.decision;
  if (!VENDOR_DECISIONS.includes(decision)) return { ok: false, status: 400, error: 'Choose approve or dispute.' };
  const employeeId = String(body?.employeeId ?? '');
  const date = String(body?.date ?? '');
  const note = String(body?.note ?? '').trim().slice(0, 300);
  if (!workers.some(w => w.id === employeeId)) return { ok: false, status: 403, error: 'That worker is not assigned to your company.' };
  if (!DATE.test(date) || !recordsFor(employeeId).some(r => r.date === date)) {
    return { ok: false, status: 400, error: 'There is no attendance for that worker on that day.' };
  }
  if (isAssigned && !isAssigned(employeeId, date)) return { ok: false, status: 403, error: 'That worker was not assigned to your company on that day.' };
  if (decision === 'disputed' && note.length < 5) return { ok: false, status: 400, error: 'Say what is wrong with this day (at least 5 characters).' };
  return { ok: true, employeeId, date, decision, note };
}

/** Check an incident or replacement request from the client. */
export function checkRequest(body, { workers, client }) {
  const kind = body?.kind;
  if (!REQUEST_KINDS.includes(kind)) return { ok: false, status: 400, error: 'Choose incident, replacement, or transfer.' };
  const details = String(body?.details ?? '').trim().slice(0, 1000);
  if (details.length < 5) return { ok: false, status: 400, error: 'Describe the request (at least 5 characters).' };
  const employeeId = String(body?.employeeId ?? '');
  if (kind === 'replacement' && !employeeId) return { ok: false, status: 400, error: 'Choose the worker to replace.' };
  if (employeeId && !workers.some(w => w.id === employeeId)) return { ok: false, status: 403, error: 'That worker is not assigned to your company.' };
  // A transfer asks to move one of your workers to another of your own sites. You cannot choose another company.
  let siteId = '';
  if (kind === 'transfer') {
    if (!employeeId) return { ok: false, status: 400, error: 'Choose the worker to move.' };
    siteId = String(body?.siteId ?? '');
    if (!(client?.sites ?? []).some(x => x.id === siteId)) return { ok: false, status: 400, error: 'Choose one of your company sites.' };
  }
  return { ok: true, kind, details, employeeId, siteId };
}

/**
 * Server-owned store for client decisions and requests, kept in client-portal.json under the data directory.
 * Writes are atomic (temp file, then rename). Missing or unreadable files start empty.
 */
export function createClientPortalStore(dir) {
  const file = join(dir, 'client-portal.json');
  const load = () => {
    try {
      const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
      return { decisions: data.decisions ?? {}, requests: Array.isArray(data.requests) ? data.requests : [] };
    } catch {
      return { decisions: {}, requests: [] };
    }
  };
  const save = data => {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    renameSync(tmp, file);
  };
  return {
    decisions: () => load().decisions,
    requests: () => load().requests,
    setDecision({ employeeId, date, status, note, at, by, clientId }) {
      const data = load();
      data.decisions[`${employeeId}|${date}`] = { employeeId, date, status, note, at, by, clientId };
      save(data);
      return data.decisions[`${employeeId}|${date}`];
    },
    addRequest({ clientId, kind, employeeId, siteId, details, by }) {
      const data = load();
      const row = { id: `REQ-${randomUUID().slice(0, 8).toUpperCase()}`, clientId, kind, employeeId: employeeId || '', siteId: siteId || '', details, status: 'open', createdAt: new Date().toISOString(), by, resolution: '' };
      data.requests.push(row);
      save(data);
      return row;
    },
    resolveRequest(id, resolution, by) {
      const data = load();
      const row = data.requests.find(r => r.id === id);
      if (!row) return null;
      Object.assign(row, { status: 'resolved', resolution: String(resolution ?? '').slice(0, 300), resolvedBy: by, resolvedAt: new Date().toISOString() });
      save(data);
      return row;
    },
  };
}

export { MONTH };
