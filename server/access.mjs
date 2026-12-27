// Access rules for workspace data: which roles may read or write which keys, what is hidden from
// each role, and the employee self-service views. Pure functions, so scripts/api.mjs can test them.

export const STAFF_WRITE_ROLES = ['Admin', 'Manager', 'Finance'];
export const PAYROLL_ROLES = ['Admin', 'Finance'];
export const PAYROLL_KEYS = ['arcada-payroll-runs-v1', 'arcada-payroll-settings-v1', 'arcada-finance-v1'];
export const PAY_FIELDS = ['salary', 'allowances'];
export const BANK_FIELDS = ['bankIban'];
export const LEAVE_TYPES = ['Annual leave', 'Personal leave', 'Sick leave'];
const WEEKEND = [5, 6]; // Friday and Saturday (Saudi weekend)
const DAY_MS = 86400000;

const clone = value => JSON.parse(JSON.stringify(value));

/**
 * Copy of the workspace with what this role may not see removed.
 * - Viewer: no pay or bank details, no payroll or expense data.
 * - Manager: no payroll or expense data (their pages do not include them).
 * - Admin and Finance: everything.
 * Viewers cannot save, so removing fields from their copy cannot overwrite stored data.
 */
/** Billing: invoices and rate cards (internal margins). Only these roles may read them. */
export const BILLING_KEYS = ['arcada-client-billing-v1', 'arcada-rate-cards-v1'];
export const BILLING_VIEW_ROLES = ['Admin', 'Finance', 'Manager'];

export function redactStateFor(role, state) {
  const out = clone(state);
  if (!PAYROLL_ROLES.includes(role)) for (const key of PAYROLL_KEYS) delete out[key];
  if (!BILLING_VIEW_ROLES.includes(role)) for (const key of BILLING_KEYS) delete out[key];
  if (role === 'Viewer' && Array.isArray(out['arcada-people-v1'])) {
    out['arcada-people-v1'] = out['arcada-people-v1'].map(e => {
      const copy = { ...e };
      for (const f of [...PAY_FIELDS, ...BANK_FIELDS]) delete copy[f];
      return copy;
    });
  }
  if (out.__revisions && !PAYROLL_ROLES.includes(role)) for (const key of PAYROLL_KEYS) delete out.__revisions[key];
  if (out.__revisions && !BILLING_VIEW_ROLES.includes(role)) for (const key of BILLING_KEYS) delete out.__revisions[key];
  return out;
}

/** Whole calendar days in [start, end] that are not Friday or Saturday. Dates are YYYY-MM-DD. */
export function workingDays(start, end) {
  const from = Date.parse(`${start}T00:00:00Z`);
  const to = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return 0;
  let count = 0;
  for (let t = from; t <= to; t += DAY_MS) if (!WEEKEND.includes(new Date(t).getUTCDay())) count++;
  return count;
}

const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`));

/** The employee record linked to a signed-in Employee account, or null. */
export function linkedEmployee(state, employeeId) {
  if (!employeeId || !Array.isArray(state['arcada-people-v1'])) return null;
  return state['arcada-people-v1'].find(e => e.id === employeeId) ?? null;
}

/** Profile the employee may see about themselves. No other employees, no bank number in full. */
export function employeeProfile(employee) {
  const iban = String(employee.bankIban ?? '');
  return {
    id: employee.id, name: employee.name, email: employee.email, department: employee.department,
    title: employee.title, location: employee.location, startDate: employee.startDate,
    status: employee.status, leaveBalance: employee.leaveBalance, nationality: employee.nationality,
    bankAccount: iban ? `•••• ${iban.replace(/\s+/g, '').slice(-4)}` : '',
  };
}

/** Approved or paid payroll lines for this employee only. */
export function employeePayslips(state, employeeId) {
  const runs = Array.isArray(state['arcada-payroll-runs-v1']) ? state['arcada-payroll-runs-v1'] : [];
  return runs
    .filter(run => (run.status === 'Approved' || run.status === 'Paid') && Array.isArray(run.snapshot))
    .map(run => {
      const line = run.snapshot.find(p => p.employeeId === employeeId);
      return line ? { month: run.month, status: run.status, paidAt: run.paidAt ?? null, line } : null;
    })
    .filter(Boolean);
}

export function employeeLeave(state, employeeId) {
  const requests = Array.isArray(state['arcada-leave-v1']) ? state['arcada-leave-v1'] : [];
  return requests.filter(r => r.employeeId === employeeId);
}

/**
 * Check a leave request from an employee. Returns { ok: true, days } or { ok: false, error }.
 * Rules: valid dates in order; a known leave type; no overlap with the employee's own pending or
 * approved leave; annual leave not more than the balance left after pending annual requests.
 */
export function validateLeave(state, employee, input) {
  const type = input?.type;
  const start = input?.start;
  const end = input?.end;
  if (!LEAVE_TYPES.includes(type)) return { ok: false, error: 'Choose a leave type.' };
  if (!isDate(start) || !isDate(end) || end < start) return { ok: false, error: 'Enter a start date and an end date in order.' };
  const days = workingDays(start, end);
  if (days === 0) return { ok: false, error: 'The dates contain no working days.' };
  const mine = employeeLeave(state, employee.id).filter(r => r.status !== 'Declined');
  if (mine.some(r => r.start <= end && r.end >= start)) return { ok: false, error: 'These dates overlap leave you already requested.' };
  if (type === 'Annual leave') {
    const pendingAnnual = mine.filter(r => r.type === 'Annual leave' && r.status === 'Pending').reduce((sum, r) => sum + Number(r.days || 0), 0);
    const available = Number(employee.leaveBalance || 0) - pendingAnnual;
    if (days > available) return { ok: false, error: 'Not enough annual leave left for these dates.' };
  }
  return { ok: true, days };
}

/** A new pending request with a server-made ID. */
export function newLeaveRequest(employeeId, type, start, end, days) {
  return { id: `LV-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase(), employeeId, type, start, end, days, status: 'Pending' };
}
