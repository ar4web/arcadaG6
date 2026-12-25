// Saudi labour-law calculation engine — single source for KSA payroll maths.
// Blueprint reference: "NūR HRMS — System Overview & Complete Blueprint", section 6 (KSA compliance and security rules).
// Prototype scope: these are client-side simulations. They are not legal advice and are not a certified payroll engine.

/** Saudi weekend: Friday (5) and Saturday (6). Working days are Sunday–Thursday. */
export const SAUDI_WEEKEND_DAYS = [5, 6] as const;
export const SAUDI_WEEKEND_LABEL = 'Friday – Saturday';
export const SAUDI_WORKING_DAY_LABEL = 'Sunday – Thursday';

export function isWorkingDay(date: Date): boolean {
  return !SAUDI_WEEKEND_DAYS.includes(date.getDay() as 5 | 6);
}

/** Count Saudi working days (Sunday–Thursday) between two ISO dates, inclusive. */
export function workingDaysBetween(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  const cursor = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  let days = 0;
  while (cursor.getTime() <= last.getTime()) {
    if (isWorkingDay(cursor)) days++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

/** Paid daily hours: 8 in a normal month, 6 during Ramadan working-hour mode. */
export function paidDailyHours(ramadanMode: boolean): number {
  return ramadanMode ? 6 : 8;
}

/** Hourly basic wage = basic salary ÷ 30 ÷ paid daily hours. */
export function hourlyRate(basicSalary: number, ramadanMode = false): number {
  if (!Number.isFinite(basicSalary) || basicSalary <= 0) return 0;
  return basicSalary / 30 / paidDailyHours(ramadanMode);
}

export type OvertimeDay = 'weekday' | 'friday';

/**
 * Overtime pay.
 * Weekday: (basic ÷ 30 ÷ 8) × hours × 1.5
 * Friday / public holiday: 1.5× basic wage plus an additional 50% premium → 2.0× the hourly basic wage.
 */
export function overtimePay(basicSalary: number, hours: number, day: OvertimeDay, ramadanMode = false) {
  const rate = hourlyRate(basicSalary, ramadanMode);
  const multiplier = day === 'friday' ? 2 : 1.5;
  const effectiveHours = Number.isFinite(hours) && hours > 0 ? hours : 0;
  const pay = rate * effectiveHours * multiplier;
  return { rate, multiplier, hours: effectiveHours, pay, premium: pay - rate * effectiveHours };
}

export type Nationality = 'Saudi' | 'Expat';

/** GOSI: Saudi 10% employee / 10% employer; Expat 0% employee / exactly 2% employer (hazards only). */
export function gosi(contributoryWage: number, nationality: Nationality) {
  const base = Number.isFinite(contributoryWage) && contributoryWage > 0 ? contributoryWage : 0;
  const employeeRate = nationality === 'Saudi' ? 0.1 : 0;
  const employerRate = nationality === 'Saudi' ? 0.1 : 0.02;
  const employee = base * employeeRate;
  const employer = base * employerRate;
  return { base, employeeRate, employerRate, employee, employer, total: employee + employer };
}

export type EosbPath = 'article84' | 'article85' | 'none';

/**
 * End-of-service benefit (EOSB).
 * Article 84 base award: half a month per year for the first five years, one month per year thereafter.
 * Article 85 (employee resignation) applies the statutory modifier: ⅓ under 5 years, ⅔ for 5–10 years, full award at 10+ years.
 */
export function eosb(yearsOfService: number, basicWage: number, path: EosbPath) {
  const years = Number.isFinite(yearsOfService) && yearsOfService > 0 ? yearsOfService : 0;
  const wage = Number.isFinite(basicWage) && basicWage > 0 ? basicWage : 0;
  const baseMonths = Math.min(years, 5) * 0.5 + Math.max(0, years - 5) * 1;
  const baseAward = baseMonths * wage;
  let modifier = 1;
  let label = 'Article 84 — employer termination: full statutory award';
  if (path === 'article85') {
    if (years < 5) { modifier = 1 / 3; label = 'Article 85 — resignation, under 5 years: ⅓ of the award'; }
    else if (years < 10) { modifier = 2 / 3; label = 'Article 85 — resignation, 5–10 years: ⅔ of the award'; }
    else { modifier = 1; label = 'Article 85 — resignation, 10+ years: full award'; }
  } else if (path === 'none') {
    modifier = 0;
    label = 'No statutory award — notice period not satisfied';
  }
  return { years, wage, baseMonths, baseAward, modifier, award: baseAward * modifier, label };
}

/** Standard 15% Saudi VAT on a net amount. */
export function vat(netAmount: number, rate = 0.15) {
  const base = Number.isFinite(netAmount) && netAmount > 0 ? netAmount : 0;
  const vatAmount = base * rate;
  return { base, rate, vat: vatAmount, gross: base + vatAmount };
}

/** ZATCA VAT registration numbers are 15 digits. */
export const SAUDI_VAT_NUMBER_PATTERN = /^[0-9]{15}$/;
export const saudiVatNumber = (value: string) => SAUDI_VAT_NUMBER_PATTERN.test(value.trim());

/**
 * Build a ZATCA-style TLV hex payload (tag, length, UTF-8 value).
 * Only structured fields belong in the compliance QR payload — never raw invoice text.
 */
export function tlvHex(segments: Array<[number, string | number]>): string {
  return segments
    .map(([tag, value]) => {
      const bytes = Array.from(new TextEncoder().encode(String(value)));
      return `${tag.toString(16).padStart(2, '0')}${bytes.length.toString(16).padStart(2, '0')}${bytes.map(b => b.toString(16).padStart(2, '0')).join('')}`;
    })
    .join('');
}

const sarFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'SAR', maximumFractionDigits: 2 });
export const sar = (value: number) => sarFormatter.format(Number.isFinite(value) ? value : 0);

// ---------------------------------------------------------------- documents

export type DocumentStatus = 'Valid' | 'Expiring soon' | 'Expired';

/** Today's date (YYYY-MM-DD) in the user's local timezone. Used as the reference for all expiry and effective-date checks. */
export const workspaceToday = (): string => new Date().toLocaleDateString('en-CA');

/** Document status against a reference date (defaults to today). */
export function documentStatus(expiryDate: string, today = workspaceToday()): { status: DocumentStatus; daysLeft: number } {
  const days = Math.ceil((new Date(`${expiryDate}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000);
  const status: DocumentStatus = days < 0 ? 'Expired' : days <= 60 ? 'Expiring soon' : 'Valid';
  return { status, daysLeft: days };
}

// ---------------------------------------------------------------- Nitaqat / Saudization

export type NitaqatWeight = 'full' | 'half' | 'none';

/**
 * Nitaqat counting weight for a Saudi employee (MHRSD Decision 61706, 2026):
 * a documented/authenticated Qiwa contract is a precondition; the GOSI-registered
 * monthly wage then sets the weight — SAR 4,000+ counts as one, SAR 3,000–3,999 as half.
 * The prototype passes basic salary as the wage. The GOSI-registered wage may include
 * allowances, so the result can under-count and must be confirmed against GOSI records.
 */
export function nitaqatWeight(monthlyWage: number, qiwaAuthenticated: boolean): NitaqatWeight {
  if (!qiwaAuthenticated) return 'none';
  const wage = Number.isFinite(monthlyWage) ? monthlyWage : 0;
  if (wage >= 4000) return 'full';
  if (wage >= 3000) return 'half';
  return 'none';
}

export interface NitaqatInput { id: string; status: string; nationality?: string; salary?: number }

/** Establishment Saudization rate: weighted Saudi count ÷ total active headcount. */
export function saudization(employees: NitaqatInput[], qiwaAuthenticatedIds: Set<string>) {
  const active = employees.filter(e => e.status !== 'Exited');
  const saudi = active.filter(e => e.nationality === 'Saudi');
  const weights = saudi.map(e => nitaqatWeight(e.salary ?? 0, qiwaAuthenticatedIds.has(e.id)));
  const weighted = weights.reduce((sum, w) => sum + (w === 'full' ? 1 : w === 'half' ? 0.5 : 0), 0);
  const unauthenticated = saudi.filter(e => !qiwaAuthenticatedIds.has(e.id)).length;
  return {
    total: active.length,
    saudi: saudi.length,
    expat: active.length - saudi.length,
    weighted: Math.round(weighted * 10) / 10,
    rate: active.length ? Math.round(weighted / active.length * 1000) / 10 : 0,
    unauthenticated,
    full: weights.filter(w => w === 'full').length,
    half: weights.filter(w => w === 'half').length,
    none: weights.filter(w => w === 'none').length,
  };
}

// ---------------------------------------------------------------- WPS / Mudad

export interface WpsEmployee { id: string; name: string; nationality?: string; salary?: number; bankAccount?: string; status?: string }

/**
 * Wage Protection System upload summary (Mudad SIF). Reports what a payroll file would contain;
 * it never submits anything. Bank details are only counted when the record holds them: the
 * workspace does not capture bank accounts yet, so `bankCaptured` is reported separately from
 * "missing" and the UI must not present it as a count of missing bank accounts.
 */
export function wpsSummary(employees: WpsEmployee[], qiwaWages: Map<string, number> = new Map()) {
  const active = employees.filter(e => e.status !== 'Exited');
  const bankCaptured = active.filter(e => Boolean(e.bankAccount)).length;
  const mismatched = active.filter(e => qiwaWages.has(e.id) && Math.abs((qiwaWages.get(e.id) ?? 0) - (e.salary ?? 0)) > 0.001).length;
  const total = active.reduce((sum, e) => sum + (Number.isFinite(e.salary) ? e.salary ?? 0 : 0), 0);
  return { employees: active.length, total, bankCaptured, mismatched };
}
