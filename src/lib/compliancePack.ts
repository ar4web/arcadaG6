// Compliance pack: one printable report for a monthly compliance run. Pure functions so the
// figures can be unit-tested. Every figure reuses the calculation engine in ksa.ts and labour.ts.
import type { Employee, EmployeeDocument, TransferRequest } from './data.ts';
import { totalWage } from './data.ts';
import { gosi, gosiTrackFor, eosb, documentStatus, saudization, wpsSummary } from './ksa.ts';
import { CLOSED_STATUSES } from './status.ts';

export type PackRow = (string | number)[];
export interface PackSection { title: string; headers: string[]; rows: PackRow[]; note?: string }
export interface CompliancePack {
  companyName: string;
  referenceDate: string;
  totals: { headcount: number; payroll: number; gosiEmployee: number; gosiEmployer: number; eosbLiability: number; leaveLiability: number; wpsBankCaptured: number };
  sections: PackSection[];
}

const yearsBetween = (start: string, end: string) =>
  Math.max(0, (new Date(`${end}T12:00:00`).getTime() - new Date(`${start}T12:00:00`).getTime()) / 31557600000);

export function buildCompliancePack(
  companyName: string,
  employees: Employee[],
  documents: EmployeeDocument[],
  transfers: TransferRequest[],
  referenceDate: string,
): CompliancePack {
  const paid = employees.map(e => ({ ...e, wage: totalWage(e) }));
  const active = paid.filter(e => !CLOSED_STATUSES.includes(e.status));
  const authenticated = new Set(documents.filter(d => d.qiwaAuthenticated).map(d => d.employeeId));

  const gosiRows = active.map(e => {
    const g = gosi(e.wage, e.nationality, gosiTrackFor(e.startDate));
    return { e, g, track: gosiTrackFor(e.startDate) };
  });
  const gosiEmployee = gosiRows.reduce((s, r) => s + r.g.employee, 0);
  const gosiEmployer = gosiRows.reduce((s, r) => s + r.g.employer, 0);
  const payroll = active.reduce((s, e) => s + e.wage, 0);
  const leaveLiability = active.reduce((s, e) => s + (e.leaveBalance * e.wage) / 30, 0);
  const eosbRows = active.map(e => {
    const years = yearsBetween(e.startDate, referenceDate);
    const award = eosb(years, e.salary, 'article84');
    return { e, years, award: award.award };
  });
  const eosbLiability = eosbRows.reduce((s, r) => s + r.award, 0);
  const wps = wpsSummary(active.map(e => ({ id: e.id, name: e.name, nationality: e.nationality, salary: e.wage, bankAccount: e.bankIban, status: e.status })));
  const nitaqat = saudization(paid, authenticated);

  const sections: PackSection[] = [
    {
      title: 'Summary',
      headers: ['Measure', 'Value'],
      rows: [
        ['Active headcount', active.length],
        ['Monthly payroll (basic + allowances), riyals', Math.round(payroll)],
        ['GOSI employee share, riyals per month', Math.round(gosiEmployee)],
        ['GOSI employer share, riyals per month', Math.round(gosiEmployer)],
        ['End-of-service liability if all leave today, riyals', Math.round(eosbLiability)],
        ['Leave liability (unused days at daily wage), riyals', Math.round(leaveLiability)],
        ['Employees with a bank IBAN', `${wps.bankCaptured} of ${wps.employees}`],
      ],
      note: 'Planning figures. Confirm against GOSI, WPS and EOSB rules before paying or filing.',
    },
    {
      title: 'Payroll and GOSI by employee',
      headers: ['Employee', 'Nationality', 'Wage (riyals)', 'GOSI track', 'GOSI employee', 'GOSI employer'],
      rows: gosiRows.map(r => [r.e.name, r.e.nationality, Math.round(r.e.wage), r.track, Math.round(r.g.employee), Math.round(r.g.employer)]),
    },
    {
      title: 'End-of-service liability',
      headers: ['Employee', 'Years of service', 'Basic (riyals)', 'Award (riyals)'],
      rows: eosbRows.map(r => [r.e.name, Number(r.years.toFixed(2)), Math.round(r.e.salary), Math.round(r.award)]),
      note: 'Article 84 award for an employee leaving today without resignation.',
    },
    {
      title: 'Leave liability',
      headers: ['Employee', 'Unused days', 'Daily wage (riyals)', 'Value (riyals)'],
      rows: active.map(e => [e.name, e.leaveBalance, Math.round(e.wage / 30), Math.round((e.leaveBalance * e.wage) / 30)]),
    },
    {
      title: 'Nitaqat estimate',
      headers: ['Measure', 'Value'],
      rows: [['Saudization rate', `${nitaqat.rate}%`], ['Saudi employees', nitaqat.saudi], ['Expatriate employees', nitaqat.expat], ['Weighted headcount', nitaqat.weighted]],
      note: 'Estimate only. The official Nitaqat calculation at the time governs.',
    },
    {
      title: 'Bank accounts for WPS',
      headers: ['Employee', 'IBAN captured'],
      rows: active.map(e => [e.name, e.bankIban ? 'Yes' : 'No']),
    },
    {
      title: 'Document expiries',
      headers: ['Employee', 'Document', 'Expiry', 'Status'],
      rows: documents
        .map(d => {
          const emp = employees.find(e => e.id === d.employeeId);
          const st = documentStatus(d.expiryDate, referenceDate);
          return { emp, d, st };
        })
        .filter(r => r.emp && !CLOSED_STATUSES.includes(r.emp.status) && r.st.status !== 'Valid')
        .map(r => [r.emp!.name, r.d.type, r.d.expiryDate, r.st.status]),
    },
    {
      title: 'Pending transfers',
      headers: ['Employee', 'From', 'To', 'Effective'],
      rows: transfers.filter(t => t.status === 'Pending').map(t => {
        const emp = employees.find(e => e.id === t.employeeId);
        return [emp?.name ?? t.employeeId, t.fromDepartment, t.toDepartment, t.effectiveDate];
      }),
    },
  ];

  return {
    companyName,
    referenceDate,
    totals: { headcount: active.length, payroll, gosiEmployee, gosiEmployer, eosbLiability, leaveLiability, wpsBankCaptured: wps.bankCaptured },
    sections,
  };
}

const esc = (v: string | number) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

/** Printable HTML report. Save as a file and print to PDF from any browser. */
export function packToHtml(pack: CompliancePack): string {
  const sections = pack.sections.map(s => `
  <section>
    <h2>${esc(s.title)}</h2>
    ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
    <table><thead><tr>${s.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${s.rows.length ? s.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${s.headers.length}">None for this period.</td></tr>`}</tbody></table>
  </section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Compliance pack ${esc(pack.companyName)} ${esc(pack.referenceDate)}</title>
<style>body{font-family:Arial,sans-serif;color:#1d222a;margin:32px;font-size:13px}h1{color:#1d417a;margin:0 0 4px}h2{font-size:16px;margin:26px 0 6px;border-bottom:1px solid #dbdde4;padding-bottom:4px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #dbdde4;padding:6px 8px;text-align:left}th{background:#e8edf3}.note{color:#4f545b;font-size:12px;margin:0 0 6px}.foot{margin-top:28px;font-size:11px;color:#4f545b}@media print{body{margin:14mm}}</style>
</head><body>
<h1>Compliance pack</h1>
<p>${esc(pack.companyName)} · Reference date ${esc(pack.referenceDate)}</p>
${sections}
<p class="foot">Planning aid, not a legal or tax determination. Confirm with qualified counsel and the official portals (GOSI, Mudad, Qiwa, ZATCA) before acting.</p>
</body></html>`;
}

