// Expiry tracking for Iqama, passport, work permit and client contracts. Pure functions, no I/O.
// Windows: expired (before today), then 30, 60 and 90 days. Anything further out is not shown.
export const DOCUMENT_KINDS = [
  { id: 'iqama', label: 'Iqama / residency', match: /iqama|residency/i },
  { id: 'passport', label: 'Passport', match: /passport/i },
  { id: 'work-permit', label: 'Work permit', match: /work permit/i },
];

export function daysBetween(fromIso, toIso) {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function levelFor(days) {
  if (days < 0) return 'expired';
  if (days <= 30) return '30';
  if (days <= 60) return '60';
  if (days <= 90) return '90';
  return null;
}

/** Items that expire within 90 days or have already expired, soonest first. */
export function complianceItems({ people = [], documents = [], contracts = [], clients = [], today }) {
  const byId = new Map(people.map(p => [p.id, p]));
  const clientName = Object.fromEntries(clients.map(c => [c.id, c.name]));
  const items = [];
  for (const d of documents) {
    const kind = DOCUMENT_KINDS.find(k => k.match.test(String(d.type ?? '')));
    const person = byId.get(d.employeeId);
    if (!kind || !person || person.status === 'Exited' || person.status === 'Runaway') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.expiryDate ?? ''))) continue;
    const days = daysBetween(today, d.expiryDate);
    const level = levelFor(days);
    if (level) items.push({ id: d.id, kind: 'document', docKind: kind.id, label: kind.label, employeeId: person.id, name: person.name, expiry: d.expiryDate, days, level });
  }
  for (const c of contracts) {
    if (c.status !== 'Active' || !/^\d{4}-\d{2}-\d{2}$/.test(String(c.endDate ?? ''))) continue;
    const days = daysBetween(today, c.endDate);
    const level = levelFor(days);
    if (level) items.push({ id: c.id, kind: 'contract', docKind: 'contract', label: c.title || 'Client contract', clientId: c.clientId, clientName: clientName[c.clientId] ?? c.clientId, expiry: c.endDate, days, level });
  }
  return items.sort((x, y) => x.days - y.days || x.id.localeCompare(y.id));
}
