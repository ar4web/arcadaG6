// Client (vendor) portal. A client company sees only its own workers, their timesheets, its contracts and its billing.
// It can approve or dispute timesheets and raise incident or replacement requests. Everything else is hidden.
// Pure functions plus a small server-owned store (client-portal.json). Vendor actions never touch the workspace state.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { summarizeDay } from './attendance-log.mjs';

export const VENDOR_DECISIONS = ['approved', 'disputed'];
export const REQUEST_KINDS = ['incident', 'replacement'];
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

/**
 * Timesheet rows for every worker of this client in one month, from the punch log. Only the totals a client needs:
 * no coordinates, IP, device, or internal review notes.
 */
export function timesheetRows({ workers, month, recordsFor, decisions }) {
  const rows = [];
  for (const w of workers) {
    const byDate = new Map();
    for (const r of recordsFor(w.id)) {
      if (!r.date || !r.date.startsWith(`${month}-`)) continue;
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
  const workers = clientWorkers(state, clientId);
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
    timesheets: timesheetRows({ workers, month, recordsFor, decisions }),
    contracts,
    billing,
    requests: requests.filter(r => r.clientId === clientId).map(publicRequest),
  };
}

export function publicRequest(r) {
  return { id: r.id, kind: r.kind, employeeId: r.employeeId ?? '', details: r.details, status: r.status, createdAt: r.createdAt, resolution: r.resolution ?? '' };
}

/** Check a timesheet decision from the client. Returns { ok, error } and the cleaned values. */
export function checkDecision(body, { workers, recordsFor }) {
  const decision = body?.decision;
  if (!VENDOR_DECISIONS.includes(decision)) return { ok: false, status: 400, error: 'Choose approve or dispute.' };
  const employeeId = String(body?.employeeId ?? '');
  const date = String(body?.date ?? '');
  const note = String(body?.note ?? '').trim().slice(0, 300);
  if (!workers.some(w => w.id === employeeId)) return { ok: false, status: 403, error: 'That worker is not assigned to your company.' };
  if (!DATE.test(date) || !recordsFor(employeeId).some(r => r.date === date)) {
    return { ok: false, status: 400, error: 'There is no attendance for that worker on that day.' };
  }
  if (decision === 'disputed' && note.length < 5) return { ok: false, status: 400, error: 'Say what is wrong with this day (at least 5 characters).' };
  return { ok: true, employeeId, date, decision, note };
}

/** Check an incident or replacement request from the client. */
export function checkRequest(body, { workers }) {
  const kind = body?.kind;
  if (!REQUEST_KINDS.includes(kind)) return { ok: false, status: 400, error: 'Choose incident or replacement.' };
  const details = String(body?.details ?? '').trim().slice(0, 1000);
  if (details.length < 5) return { ok: false, status: 400, error: 'Describe the request (at least 5 characters).' };
  const employeeId = String(body?.employeeId ?? '');
  if (kind === 'replacement' && !employeeId) return { ok: false, status: 400, error: 'Choose the worker to replace.' };
  if (employeeId && !workers.some(w => w.id === employeeId)) return { ok: false, status: 403, error: 'That worker is not assigned to your company.' };
  return { ok: true, kind, details, employeeId };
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
    addRequest({ clientId, kind, employeeId, details, by }) {
      const data = load();
      const row = { id: `REQ-${randomUUID().slice(0, 8).toUpperCase()}`, clientId, kind, employeeId: employeeId || '', details, status: 'open', createdAt: new Date().toISOString(), by, resolution: '' };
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
