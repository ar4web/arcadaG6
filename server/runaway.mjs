// Runaway / absconded workers. Pure rules: the server applies them and writes the audit event.
// The incident date is the first day the worker is no longer on site. The client placement ends before that date.
import { rowActiveOn } from './assignments.mjs';

export const RUNAWAY_BACKDATE_DAYS = 31;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(iso) {
  return DATE.test(iso) && new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso;
}

export function checkRunawayInput({ people, employeeId, date, today, minDate }) {
  if (!isRealDate(String(date ?? ''))) return { ok: false, status: 400, code: 'bad_date', error: 'Use a real date like 2026-12-31.' };
  if (date > today) return { ok: false, status: 400, code: 'future_date', error: 'The incident date cannot be in the future.' };
  if (date < minDate) return { ok: false, status: 400, code: 'date_too_early', error: `The incident date can be at most ${RUNAWAY_BACKDATE_DAYS} days back.` };
  const person = people.find(p => p.id === employeeId);
  if (!person) return { ok: false, status: 404, code: 'unknown_worker', error: 'Worker not found.' };
  if (person.status === 'Exited' || person.status === 'Runaway') return { ok: false, status: 409, code: 'already_closed', error: 'This worker is already closed.' };
  return { ok: true, person };
}

/**
 * Close the client placement on the incident date. Periods that started on or after that date are removed
 * (they never began); a period running on that date ends the day before it (to is exclusive).
 * Periods before the date are kept unchanged, so earlier timesheets still belong to the client that had them.
 */
export function closePlacement(history, employeeId, date) {
  let closed = null;
  let removed = 0;
  const next = [];
  for (const row of history) {
    if (row.employeeId !== employeeId) { next.push({ ...row }); continue; }
    if (row.from >= date) { removed += 1; continue; }
    if (rowActiveOn([row], employeeId, date)) {
      closed = { clientId: row.clientId, siteId: row.siteId, from: row.from };
      next.push({ ...row, to: date });
      continue;
    }
    next.push({ ...row });
  }
  return { history: next, closed, removed };
}

/** Payroll runs from the incident month onward that still include the worker (adjustments or a frozen snapshot). */
export function payrollConflicts(runs, employeeId, date) {
  const month = date.slice(0, 7);
  return (Array.isArray(runs) ? runs : []).filter(run => {
    if (!run || String(run.month) < month) return false;
    const inAdjustments = Object.prototype.hasOwnProperty.call(run.adjustments ?? {}, employeeId);
    const inSnapshot = (run.snapshot ?? []).some(p => p.employeeId === employeeId);
    return inAdjustments || inSnapshot;
  });
}
