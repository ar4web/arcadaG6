// Worker reassignment rules. Pure functions: no files, no HTTP. Used by the transfer endpoints and by the tests.
//
// A client assignment period is { employeeId, clientId, siteId, from, to, rate?, shift?, reason?, by?, at? }.
// "from" is inclusive, "to" is exclusive (null = still open). All dates are Riyadh calendar dates (YYYY-MM-DD).
//
// A transfer with effective date E:
//   - the old period ends at E (its last day is E - 1), so timesheets before E stay with the old client;
//   - the new period starts at E (its first day is E), so timesheets from E belong to the new client;
//   - periods that start on or after E are replaced (they were scheduled and are superseded);
//   - if any decision (approve or dispute) exists for the worker on or after E for another client, the transfer is
//     blocked, so no client loses or gains a decision it already made. The whole batch is refused in that case.

import { randomUUID } from 'node:crypto';
import { EARLIEST, effectiveHistory, isAssignedOn } from './vendor.mjs';
import { riyadhClock } from './attendance.mjs';

export const ASSIGN_ROLES = ['Admin', 'Manager'];
export const BACKDATE_DAYS = 31;
export const FUTURE_DAYS = 365;
export const MAX_WORKERS = 100;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const todayRiyadh = (now = new Date()) => riyadhClock(now).date;

/** Add whole days to a YYYY-MM-DD date (calendar arithmetic, no time zone effects). */
export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The period of this worker that covers the date, or null. */
export function rowActiveOn(history, employeeId, date) {
  return history.find(a => a.employeeId === employeeId && a.from <= date && (!a.to || date < a.to)) ?? null;
}

/** True for a YYYY-MM-DD string that is a real calendar day (rejects 2026-02-30). */
function isRealDate(iso) {
  if (!DATE.test(iso)) return false;
  return new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso;
}

const fail = (status, code, error) => ({ ok: false, status, code, error });

/** Validate a transfer request. Returns { ok, value } or { ok: false, status, code, error }. */
export function checkTransferInput(body, { clients, today }) {
  const ids = Array.isArray(body?.employeeIds) ? [...new Set(body.employeeIds.map(String).filter(Boolean))] : [];
  if (ids.length === 0) return fail(400, 'no_workers', 'Choose at least one worker.');
  if (ids.length > MAX_WORKERS) return fail(400, 'too_many_workers', `Choose up to ${MAX_WORKERS} workers at a time.`);
  const client = clients.find(c => c.id === body?.clientId);
  if (!client) return fail(400, 'unknown_client', 'Choose a client company.');
  const site = (client.sites ?? []).find(s => s.id === body?.siteId);
  if (!site) return fail(400, 'unknown_site', 'Choose a site of that client company.');
  const effective = body.effectiveDate ? String(body.effectiveDate) : today;
  if (!isRealDate(effective)) return fail(400, 'bad_date', 'Use a real date like 2026-12-31.');
  if (effective < addDays(today, -BACKDATE_DAYS)) return fail(400, 'date_too_early', `Backdating is limited to ${BACKDATE_DAYS} days.`);
  if (effective > addDays(today, FUTURE_DAYS)) return fail(400, 'date_too_late', `Schedule at most ${FUTURE_DAYS} days ahead.`);
  const reason = String(body.reason ?? '').trim().slice(0, 300);
  if (reason.length < 5) return fail(400, 'reason_short', 'Write the reason for the transfer (at least 5 characters).');
  let rate = null;
  if (body.rate !== undefined && body.rate !== null && body.rate !== '') {
    rate = Number(body.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100000) return fail(400, 'bad_rate', 'The billing rate must be between 0 and 100000.');
  }
  let shift = null;
  if (body.shiftStart || body.shiftEnd) {
    if (!HHMM.test(String(body.shiftStart ?? '')) || !HHMM.test(String(body.shiftEnd ?? ''))) return fail(400, 'bad_shift', 'Enter both shift times as HH:MM.');
    shift = { start: body.shiftStart, end: body.shiftEnd };
  }
  return {
    ok: true,
    value: { employeeIds: ids, clientId: client.id, clientName: client.name, siteId: site.id, siteName: site.name, effective, reason, rate, shift },
  };
}

/**
 * Work out what each worker's transfer would do. history must already include the implicit records
 * (use effectiveHistory). Each row has a status: change, unchanged, or blocked (with a code and any conflicts).
 */
export function planTransfer({ people, history, decisions, value, today }) {
  const eff = value.effective;
  const before = addDays(eff, -1);
  const decisionList = Object.values(decisions ?? {});
  return value.employeeIds.map(id => {
    const person = people.find(p => p.id === id);
    if (!person) return { employeeId: id, name: id, status: 'blocked', code: 'unknown_worker', conflicts: [] };
    const base = { employeeId: id, name: person.name };
    if (person.status === 'Exited' || person.status === 'Runaway') return { ...base, status: 'blocked', code: 'worker_exited', conflicts: [] };
    const endsOn = rowActiveOn(history, id, before);
    const onDate = rowActiveOn(history, id, eff);
    const scheduledAfter = history.some(a => a.employeeId === id && a.from > eff);
    const sameAsRequested = onDate && onDate.clientId === value.clientId && onDate.siteId === value.siteId;
    if (sameAsRequested && !scheduledAfter && value.rate === null && value.shift === null) {
      return { ...base, status: 'unchanged', code: 'already_assigned', from: { clientId: onDate.clientId, clientName: '', siteId: onDate.siteId, siteName: '' }, conflicts: [] };
    }
    const conflicts = decisionList
      .filter(d => d.employeeId === id && d.date >= eff && d.clientId !== value.clientId)
      .map(d => ({ date: d.date, status: d.status, clientId: d.clientId }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (conflicts.length) return { ...base, status: 'blocked', code: 'decisions_exist', conflicts };
    return {
      ...base,
      status: 'change',
      from: endsOn ? { clientId: endsOn.clientId, siteId: endsOn.siteId } : null,
      to: { clientId: value.clientId, siteId: value.siteId },
      closesOn: endsOn ? before : null,
      opensOn: eff,
      scheduled: eff > today,
      backdated: eff < today,
      conflicts: [],
    };
  });
}

/**
 * New history after a batch of changes. Only workers with status "change" move. The history passed in must be the
 * effective history, so implicit periods are written out explicitly.
 */
export function applyTransfer({ history, plan, value, at, by }) {
  const moving = new Set(plan.filter(r => r.status === 'change').map(r => r.employeeId));
  const eff = value.effective;
  const out = [];
  for (const a of history) {
    if (!moving.has(a.employeeId)) { out.push({ ...a }); continue; }
    if (a.from >= eff) continue; // scheduled or same-day periods are replaced by the new one
    out.push({ ...a, to: a.to && a.to < eff ? a.to : eff });
  }
  for (const id of moving) {
    out.push({
      id: `ASG-${randomUUID().slice(0, 8).toUpperCase()}`,
      employeeId: id, clientId: value.clientId, siteId: value.siteId, from: eff, to: null,
      rate: value.rate, shift: value.shift, reason: value.reason, by, at,
    });
  }
  return out;
}

/**
 * Set each worker's current client and site from the history for today. Returns { changed, people }.
 * This keeps people.clientId correct when a scheduled transfer reaches its date, without anyone editing the record.
 */
export function syncPeopleToToday(people, history, today) {
  let changed = false;
  const out = (people ?? []).map(p => {
    const active = rowActiveOn(history, p.id, today);
    const clientId = active ? active.clientId : '';
    const siteId = active ? active.siteId : '';
    if ((p.clientId ?? '') === clientId && (p.siteId ?? '') === siteId) return p;
    if (!clientId && !p.clientId) return p;
    changed = true;
    return { ...p, clientId, siteId };
  });
  return { changed, people: out };
}

/** Timeline entries for one worker, oldest first. Dates are inclusive: "to" is the last day, not the exclusive end. */
export function timelineFor(history, employeeId, today, clients) {
  const nameOf = (list, id) => list.find(x => x.id === id)?.name ?? id;
  const siteOf = (clientId, siteId) => {
    const c = clients.find(x => x.id === clientId);
    return (c?.sites ?? []).find(s => s.id === siteId)?.name ?? siteId;
  };
  return history
    .filter(a => a.employeeId === employeeId)
    .sort((a, b) => a.from.localeCompare(b.from))
    .map(a => ({
      id: a.id ?? '',
      clientId: a.clientId,
      clientName: nameOf(clients, a.clientId),
      siteId: a.siteId,
      siteName: siteOf(a.clientId, a.siteId),
      from: a.from === EARLIEST ? null : a.from,
      to: a.to ? addDays(a.to, -1) : null,
      status: a.from > today ? 'upcoming' : a.to && a.to <= today ? 'past' : 'current',
      rate: a.rate ?? null,
      shift: a.shift ?? null,
      reason: a.reason ?? '',
      by: a.by ?? '',
      at: a.at ?? '',
    }));
}

export { effectiveHistory, isAssignedOn };
