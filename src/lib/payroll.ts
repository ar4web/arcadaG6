// Monthly payroll run: calculation, bank file and payslips.
// Rules follow the statute figures already used in ksa.ts (GOSI, Article 107 overtime).
// Money values are rounded to halalas (2 decimals) per line.
import { gosi, gosiTrackFor, overtimePay, type Nationality } from './ksa.ts';
import { validSaudiIban } from './labour.ts';
import type { Employee } from './data.ts';

export type Adjustments = {
  weekdayOtHours: number;
  restDayOtHours: number;
  unpaidDays: number;
  bonus: number;
  loanDeduction: number;
  otherDeduction: number;
};

export const noAdjustments: Adjustments = { weekdayOtHours: 0, restDayOtHours: 0, unpaidDays: 0, bonus: 0, loanDeduction: 0, otherDeduction: 0 };

export type RunStatus = 'Draft' | 'Approved' | 'Paid';

export type PayrollRun = {
  id: string;
  month: string; // YYYY-MM
  ramadan: boolean;
  status: RunStatus;
  adjustments: Record<string, Adjustments>;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  paidAt?: string;
  // Frozen figures once approved, so later edits to employees cannot change a paid run.
  snapshot?: Payslip[];
};

export type Payslip = {
  employeeId: string;
  name: string;
  nationality: Nationality;
  iban: string;
  month: string;
  basic: number;
  allowances: number;
  weekdayOt: number;
  restDayOt: number;
  overtime: number;
  bonus: number;
  unpaidDays: number;
  unpaidDeduction: number;
  gross: number;
  gosiWage: number;
  gosiTrack: string;
  gosiEmployee: number;
  gosiEmployer: number;
  loan: number;
  other: number;
  totalDeductions: number;
  net: number;
  // Blocking issues stop the bank file. Warnings do not.
  blocking: string[];
  warnings: string[];
};

const money = (value: number) => (Number.isFinite(value) ? Math.round(value * 100) / 100 : 0);
const nonNegative = (value: unknown, max = Infinity) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};

/** Clean user input: no negatives, unpaid days 0–30 in the month. */
export function cleanAdjustments(raw: Partial<Adjustments> | undefined): Adjustments {
  return {
    weekdayOtHours: nonNegative(raw?.weekdayOtHours, 744),
    restDayOtHours: nonNegative(raw?.restDayOtHours, 744),
    unpaidDays: nonNegative(raw?.unpaidDays, 30),
    bonus: nonNegative(raw?.bonus),
    loanDeduction: nonNegative(raw?.loanDeduction),
    otherDeduction: nonNegative(raw?.otherDeduction),
  };
}

/** Who is paid in a run: everyone not exited (on-leave staff stay on payroll). */
export const payrollEmployees = (employees: Employee[]) => employees.filter(e => e.status !== 'Exited');

/** Employer choice: whether overtime counts towards the GOSI contributory wage. Default: no. */
export type PayrollOptions = { gosiIncludesOvertime?: boolean };

export function computePayslip(emp: Employee, adjRaw: Partial<Adjustments> | undefined, ramadan: boolean, month: string, options: PayrollOptions = {}): Payslip {
  const adj = cleanAdjustments(adjRaw);
  const basic = money(nonNegative(emp.salary));
  const allowances = money(nonNegative(emp.allowances));
  const wage = basic + allowances;
  const weekday = overtimePay(basic, adj.weekdayOtHours, 'weekday', ramadan, allowances);
  const restDay = overtimePay(basic, adj.restDayOtHours, 'rest-day', ramadan, allowances);
  const overtime = money(weekday.pay + restDay.pay);
  // Unpaid absence: one thirtieth of the monthly wage per day.
  const unpaidDeduction = money((wage / 30) * adj.unpaidDays);
  const gross = money(wage + overtime + adj.bonus - unpaidDeduction);
  // Contributory wage: basic plus allowances, plus overtime only when the employer has chosen that
  // in the payroll settings. The GOSI definition of wage should be confirmed before go-live.
  const track = gosiTrackFor(emp.startDate);
  const gosiBase = options.gosiIncludesOvertime ? wage + overtime : wage;
  const g = gosi(gosiBase, emp.nationality, track);
  const gosiEmployee = money(g.employee);
  const loan = money(adj.loanDeduction);
  const other = money(adj.otherDeduction);
  const totalDeductions = money(gosiEmployee + loan + other);
  const net = money(gross - totalDeductions);
  const iban = (emp.bankIban ?? '').replace(/\s+/g, '').toUpperCase();

  const blocking: string[] = [];
  const warnings: string[] = [];
  if (!iban) blocking.push('Missing IBAN');
  else if (!validSaudiIban(iban)) blocking.push('IBAN is not a valid Saudi IBAN');
  if (net < 0) blocking.push('Net pay is negative');
  if (wage <= 0) warnings.push('No basic salary set');
  if (adj.unpaidDays >= 30) warnings.push('Unpaid for the whole month');

  return {
    employeeId: emp.id, name: emp.name, nationality: emp.nationality, iban, month,
    basic, allowances, weekdayOt: money(weekday.pay), restDayOt: money(restDay.pay), overtime,
    bonus: money(adj.bonus), unpaidDays: adj.unpaidDays, unpaidDeduction, gross,
    gosiWage: money(gosiBase), gosiTrack: track, gosiEmployee, gosiEmployer: money(g.employer),
    loan, other, totalDeductions, net, blocking, warnings,
  };
}

export function buildRun(employees: Employee[], run: Pick<PayrollRun, 'month' | 'ramadan' | 'adjustments'>, options: PayrollOptions = {}): Payslip[] {
  return payrollEmployees(employees).map(e => computePayslip(e, run.adjustments[e.id], run.ramadan, run.month, options));
}

export function runTotals(lines: Payslip[]) {
  const sum = (pick: (p: Payslip) => number) => money(lines.reduce((a, p) => a + pick(p), 0));
  return {
    count: lines.length,
    gross: sum(p => p.gross),
    gosiEmployee: sum(p => p.gosiEmployee),
    gosiEmployer: sum(p => p.gosiEmployer),
    net: sum(p => p.net),
    blocked: lines.filter(p => p.blocking.length > 0).length,
  };
}

/** Last calendar day of YYYY-MM, used as the pay date. */
export function payDate(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, '0')}`;
}

export const BANK_FILE_HEADER = ['Employee ID', 'Employee name', 'IBAN', 'Net pay (SAR)', 'Month', 'Pay date'];

/**
 * Bank transfer rows. The column layout is an internal draft: the bank's and Mudad's
 * WPS file specification has not been confirmed yet, so the file must be checked against
 * it before any upload. Blocked lines are excluded by the caller.
 */
export function bankFileRows(lines: Payslip[]): (string | number)[][] {
  return [BANK_FILE_HEADER, ...lines.filter(p => p.blocking.length === 0).map(p => [p.employeeId, p.name, p.iban, p.net.toFixed(2), p.month, payDate(p.month)])];
}

const esc = (value: string | number) => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));

const payslipRows: Array<[string, string, keyof Payslip]> = [
  ['Basic salary', 'الراتب الأساسي', 'basic'],
  ['Allowances', 'البدلات', 'allowances'],
  ['Overtime (Article 107)', 'العمل الإضافي (المادة 107)', 'overtime'],
  ['Bonus', 'المكافأة', 'bonus'],
  ['Unpaid absence', 'الغياب بدون أجر', 'unpaidDeduction'],
  ['Gross pay', 'إجمالي الراتب', 'gross'],
  ['GOSI (employee share)', 'التأمينات الاجتماعية (حصة الموظف)', 'gosiEmployee'],
  ['Loan repayment', 'سداد السلفة', 'loan'],
  ['Other deductions', 'خصومات أخرى', 'other'],
  ['Net pay', 'صافي الراتب', 'net'],
];

/** Printable payslips, one per page, two-column labels (English left, Arabic right). */
export function payslipsHtml(run: Pick<PayrollRun, 'month'>, lines: Payslip[], company: string): string {
  const pages = lines.map(p => {
    const rows = payslipRows
      .filter(([, , key]) => !(key === 'overtime' && p.overtime === 0) && !(key === 'unpaidDeduction' && p.unpaidDeduction === 0) && !(key === 'bonus' && p.bonus === 0) && !(key === 'loan' && p.loan === 0) && !(key === 'other' && p.other === 0))
      .map(([en, ar, key]) => `<tr><td>${esc(en)}</td><td class="num">${(p[key] as number).toFixed(2)}</td><td dir="rtl">${esc(ar)}</td></tr>`)
      .join('');
    return `<section class="slip"><header><h1>${esc(company)} — Payslip ${esc(run.month)}</h1><p>${esc(p.name)} · ${esc(p.employeeId)} · ${esc(p.nationality)} · GOSI ${esc(p.gosiTrack)}</p></header>
<table><thead><tr><th>Item</th><th>Amount (riyals)</th><th dir="rtl">البند</th></tr></thead><tbody>${rows}</tbody></table>
<p class="foot">Paid to IBAN ${esc(p.iban || 'not set')} on ${esc(payDate(run.month))}.</p></section>`;
  }).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Payslips ${esc(run.month)}</title>
<style>body{font-family:Inter,Arial,sans-serif;color:#111;margin:24px}.slip{page-break-after:always;padding-bottom:24px}.slip:last-child{page-break-after:auto}h1{font-size:18px;margin:0}p{margin:4px 0;color:#444}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border-bottom:1px solid #ddd;padding:7px 8px;text-align:left}th:nth-child(2),td.num{text-align:right}tr:last-child td{font-weight:700}.foot{font-size:12px}</style></head>
<body>${pages}</body></html>`;
}
