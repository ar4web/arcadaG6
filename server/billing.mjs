// Client billing: rate cards, draft invoices from approved timesheet days, VAT, and the issue and paid steps.
// Pure functions. The server route checks roles, saves the result and writes the audit event.
//
// Rules (confirmed):
// - A day is billable when the Vendor approved it, it is inside the worker's period with that client,
//   and approved attendance exists (minutes worked > 0).
// - Monthly rate cards: daily equivalent = monthly rate / 30, times approved days.
// - Assignment-level rate override is entered per hour; its daily equivalent = hourly rate x standard hours.
// - Overtime hours are entered by Finance per worker per period. Hourly = daily equivalent / standard hours,
//   billed at the overtime multiplier.
// - VAT is 15% of the subtotal, rounded to halalas.
import { rowActiveOn } from './assignments.mjs';

export const VAT_RATE = 0.15;
export const MONTH_DAYS = 30;
export const DEFAULT_STANDARD_HOURS = 8;
export const DEFAULT_OT_MULTIPLIER = 1.5;
export const DUE_DAYS = 30;
export const MAX_OVERTIME_HOURS = 744;

export const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysOfMonth(period) {
  const [y, m] = period.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${period}-${String(i + 1).padStart(2, '0')}`);
}

const dailyEquivalent = (basis, rate) => (basis === 'monthly' ? rate / MONTH_DAYS : rate);

/** The rate card for a client: the first active card for that client, or null. */
export function cardFor(rateCards, clientId) {
  return (rateCards ?? []).find(c => c.clientId === clientId && c.active !== false) ?? null;
}

/**
 * Daily rate for one worker on one client. Order: assignment override (hourly, converted), then a tier whose
 * title matches the worker's title, then the card's base rate.
 */
export function dailyRateFor({ card, title = '', assignmentRate = null }) {
  const hours = Number(card.standardHours) || DEFAULT_STANDARD_HOURS;
  if (assignmentRate !== null && assignmentRate !== undefined) {
    return { daily: round2(Number(assignmentRate) * hours), source: 'assignment' };
  }
  const tier = (card.tiers ?? []).find(t => String(t.match ?? '').trim().toLowerCase() === String(title).trim().toLowerCase() && String(title).trim() !== '');
  if (tier) return { daily: round2(dailyEquivalent(card.basis, Number(tier.rate))), source: 'tier', tier: tier.name || tier.match };
  return { daily: round2(dailyEquivalent(card.basis, Number(card.rate))), source: 'card' };
}

/** Validate a rate card before saving it. Returns a list of problems (empty when valid). */
export function rateCardProblems(card) {
  const problems = [];
  if (!card.clientId) problems.push('Choose a client company.');
  if (!['daily', 'monthly'].includes(card.basis)) problems.push('Choose a daily or monthly basis.');
  if (!(Number(card.rate) > 0 && Number(card.rate) <= 100000)) problems.push('The rate must be above 0 and at most 100000.');
  const hours = Number(card.standardHours ?? DEFAULT_STANDARD_HOURS);
  if (!(hours > 0 && hours <= 24)) problems.push('Standard hours must be between 0 and 24.');
  const mult = Number(card.overtimeMultiplier ?? DEFAULT_OT_MULTIPLIER);
  if (!(mult >= 1 && mult <= 3)) problems.push('The overtime multiplier must be between 1 and 3.');
  for (const t of card.tiers ?? []) {
    if (!String(t.match ?? '').trim()) problems.push('Each tier needs a title to match.');
    if (!(Number(t.rate) > 0 && Number(t.rate) <= 100000)) problems.push('Each tier rate must be above 0 and at most 100000.');
  }
  return problems;
}

/**
 * Build the draft for one client and period.
 * Returns { ok: true, lines, subtotal, vat, total, billedDays } or { ok: false, status, code, error }.
 */
export function buildDraft({ clientId, period, people = [], history = [], decisions = {}, summaries = [], rateCards = [], overtime = {}, clients = [] }) {
  const card = cardFor(rateCards, clientId);
  const days = daysOfMonth(period);
  const minutes = new Map(summaries.map(s => [`${s.employeeId}|${s.date}`, Number(s.minutesWorked) || 0]));
  const lines = [];
  let billedDays = 0;

  for (const person of people) {
    const byRate = new Map(); // assignment rate (or '') -> { rate, days: [] }
    for (const date of days) {
      const decision = decisions[`${person.id}|${date}`];
      if (!decision || decision.status !== 'approved' || decision.clientId !== clientId) continue;
      const row = rowActiveOn(history, person.id, date);
      if (!row || row.clientId !== clientId) continue;
      if (!(minutes.get(`${person.id}|${date}`) > 0)) continue;
      const key = row.rate === undefined || row.rate === null ? '' : String(row.rate);
      if (!byRate.has(key)) byRate.set(key, { rate: row.rate ?? null, days: [] });
      byRate.get(key).days.push(date);
    }
    if (byRate.size === 0) continue;
    if (!card && !([...byRate.values()].every(g => g.rate !== null))) {
      return { ok: false, status: 409, code: 'no_rate_card', error: 'This client has no active rate card. Add one before generating a draft.' };
    }
    let primary = null;
    for (const group of byRate.values()) {
      const priced = card ? dailyRateFor({ card, title: person.title, assignmentRate: group.rate }) : { daily: round2(Number(group.rate) * DEFAULT_STANDARD_HOURS), source: 'assignment' };
      const qty = group.days.length;
      billedDays += qty;
      const amount = round2(qty * priced.daily);
      const line = {
        id: `${person.id}-D${lines.length + 1}`, employeeId: person.id, name: person.name, kind: 'regular',
        description: `Regular days (${group.days[0]} to ${group.days[group.days.length - 1]})`,
        quantity: qty, unit: 'day', rate: priced.daily, amount, rateSource: priced.source,
      };
      lines.push(line);
      if (!primary || qty > primary.qty) primary = { qty, daily: priced.daily };
    }
    const hours = Number(overtime[person.id] ?? 0);
    if (hours > 0) {
      const std = card ? Number(card.standardHours) || DEFAULT_STANDARD_HOURS : DEFAULT_STANDARD_HOURS;
      const mult = card ? Number(card.overtimeMultiplier) || DEFAULT_OT_MULTIPLIER : DEFAULT_OT_MULTIPLIER;
      const hourly = primary.daily / std;
      lines.push({
        id: `${person.id}-OT`, employeeId: person.id, name: person.name, kind: 'overtime',
        description: `Overtime (${mult}x)`, quantity: round2(hours), unit: 'hour',
        rate: round2(hourly * mult), amount: round2(hours * hourly * mult), rateSource: 'overtime',
      });
    }
  }
  if (billedDays === 0) return { ok: false, status: 409, code: 'no_approved_days', error: 'No approved days for this client in that month.' };
  for (const [id, hours] of Object.entries(overtime)) {
    const n = Number(hours);
    if (n > 0 && !lines.some(l => l.employeeId === id)) {
      return { ok: false, status: 400, code: 'overtime_without_days', error: 'Overtime was entered for a worker with no approved days this month.' };
    }
  }
  const subtotal = round2(lines.reduce((s, l) => s + l.amount, 0));
  const vat = round2(subtotal * VAT_RATE);
  return { ok: true, lines, subtotal, vat, total: round2(subtotal + vat), billedDays, clientName: clients.find(c => c.id === clientId)?.name ?? clientId };
}

/** Next invoice number for a period, e.g. INV-2026-12-004. */
export function nextInvoiceNumber(invoices, period) {
  const prefix = `INV-${period}-`;
  const used = (invoices ?? []).map(i => String(i.number ?? '')).filter(n => n.startsWith(prefix)).map(n => Number(n.slice(prefix.length))).filter(Number.isFinite);
  return `${prefix}${String((used.length ? Math.max(...used) : 0) + 1).padStart(3, '0')}`;
}

/** Draft-to-issued transition. Refuses anything that is not a draft. */
export function issueInvoice(invoice, today) {
  if (invoice.status !== 'Draft') return { ok: false, status: 409, code: 'not_draft', error: 'Only a draft can be issued.' };
  return { ok: true, invoice: { ...invoice, status: 'Issued', issuedOn: today, dueOn: addDays(today, DUE_DAYS) } };
}

/** Issued-to-paid transition. */
export function markPaid(invoice, today) {
  if (invoice.status !== 'Issued') return { ok: false, status: 409, code: 'not_issued', error: 'Only an issued invoice can be marked paid.' };
  return { ok: true, invoice: { ...invoice, status: 'Paid', paidOn: today } };
}

/** What a Vendor may see: issued and paid invoices only, with billed lines and no internal rate source. */
export function vendorView(invoices, clientId) {
  return (invoices ?? [])
    .filter(i => i.clientId === clientId && i.status !== 'Draft')
    .map(i => ({
      id: i.id, number: i.number, period: i.period, issuedOn: i.issuedOn ?? '', dueOn: i.dueOn ?? '',
      amount: i.amount, vat: i.vat, total: i.total, status: i.status,
      lines: (i.lines ?? []).map(l => ({ id: l.id, name: l.name, kind: l.kind, description: l.description, quantity: l.quantity, unit: l.unit, rate: l.rate, amount: l.amount })),
    }));
}
