import { CLOSED_STATUSES } from './status.ts';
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

export type OvertimeDay = 'weekday' | 'rest-day';

/**
 * Overtime pay under Article 107 of the Saudi Labor Law.
 * Each overtime hour = the actual hourly wage (basic plus allowances that form part of the wage)
 *                      + 50% of the basic hourly wage.
 * Rest-day and public-holiday hours are overtime hours (Art. 107(3)) and use the same statutory
 * rate. A higher rate (e.g. 200%) is a company policy or contract term, not a statutory rate.
 * `allowances` is the monthly wage-forming allowance total (0 when the wage is basic only).
 */
export function overtimePay(basicSalary: number, hours: number, day: OvertimeDay, ramadanMode = false, allowances = 0) {
  const basicHourly = hourlyRate(basicSalary, ramadanMode);
  const actualHourly = hourlyRate(basicSalary + (Number.isFinite(allowances) && allowances > 0 ? allowances : 0), ramadanMode);
  const effectiveHours = Number.isFinite(hours) && hours > 0 ? hours : 0;
  const perHour = actualHourly + 0.5 * basicHourly;
  const pay = perHour * effectiveHours;
  return { day, rate: actualHourly, basicRate: basicHourly, perHour, hours: effectiveHours, pay, premium: 0.5 * basicHourly * effectiveHours };
}

export type Nationality = 'Saudi' | 'Expat';

/** Maximum monthly contributory wage for GOSI. */
export const GOSI_MAX_CONTRIBUTORY_WAGE = 45000;

/**
 * Saudi contributor track.
 * - 'legacy': contributed before 3 July 2024 (old system). Pension 9% each side.
 * - 'new-2026': new Social Insurance Law, step for 1 Jul 2026 – 30 Jun 2027. Pension 10% each side.
 *   The pension rate rises 0.5 pt each 1 July until 11% in 2028; update this step when the period changes.
 * SANED is 0.75% each side (Saudi nationals only). Occupational hazards are 2% employer-only, for all workers.
 */
export type GosiTrack = 'legacy' | 'new-2026';

/** Which Saudi track applies, from the start date, under the rule that the new law covers entrants on or after 3 July 2024. */
export const gosiTrackFor = (startDate: string): GosiTrack => (startDate >= '2024-07-03' ? 'new-2026' : 'legacy');

/** GOSI contribution for one month. Expats: 0% employee, 2% employer (occupational hazards only). */
export function gosi(contributoryWage: number, nationality: Nationality, track: GosiTrack = 'legacy') {
  const raw = Number.isFinite(contributoryWage) && contributoryWage > 0 ? contributoryWage : 0;
  const base = Math.min(raw, GOSI_MAX_CONTRIBUTORY_WAGE);
  const isSaudi = nationality === 'Saudi';
  const pension = isSaudi ? (track === 'legacy' ? 0.09 : 0.10) : 0;
  const saned = isSaudi ? 0.0075 : 0;
  const hazards = 0.02;
  const employeeRate = pension + saned;
  const employerRate = pension + saned + hazards;
  const employee = base * employeeRate;
  const employer = base * employerRate;
  return { base, raw, capped: raw > GOSI_MAX_CONTRIBUTORY_WAGE, track, employeeRate, employerRate, employee, employer, total: employee + employer };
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
    // Article 85: resignation. Under 2 years nothing; 2 to 5 years inclusive one third;
    // over 5 and under 10 two thirds; 10 years or more the full award.
    if (years < 2) { modifier = 0; label = 'Article 85 — resignation under 2 years: no award'; }
    else if (years <= 5) { modifier = 1 / 3; label = 'Article 85 — resignation, 2 to 5 years: ⅓ of the award'; }
    else if (years < 10) { modifier = 2 / 3; label = 'Article 85 — resignation, over 5 to under 10 years: ⅔ of the award'; }
    else { modifier = 1; label = 'Article 85 — resignation, 10 years or more: full award'; }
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
 * ZATCA Phase 2 QR payload: TLV (tag, length, UTF-8 value) for each segment, then Base64 of the bytes.
 * Only structured fields belong here (seller, VAT number, timestamp, totals, VAT) — never invoice text.
 */
export function tlvBase64(segments: Array<[number, string | number]>): string {
  const bytes: number[] = [];
  for (const [tag, value] of segments) {
    const valueBytes = Array.from(new TextEncoder().encode(String(value)));
    bytes.push(tag, valueBytes.length, ...valueBytes);
  }
  return btoa(String.fromCharCode(...bytes));
}

// Plain amounts for on-screen figures where the unit is already stated in the label.
const amountFormatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const amount = (value: number) => amountFormatter.format(Number.isFinite(value) ? value : 0);

// Money on screen: two decimals, no currency code. Unit words live in the labels ("riyals").
export const sar = (value: number) => amount(value);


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
 * monthly wage then sets the weight — 4,000+ riyals counts as one, 3,000–3,999 riyals as half.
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
  const active = employees.filter(e => !CLOSED_STATUSES.includes(e.status));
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
  const active = employees.filter(e => !CLOSED_STATUSES.includes(e.status ?? ''));
  const bankCaptured = active.filter(e => Boolean(e.bankAccount)).length;
  const mismatched = active.filter(e => qiwaWages.has(e.id) && Math.abs((qiwaWages.get(e.id) ?? 0) - (e.salary ?? 0)) > 0.001).length;
  const total = active.reduce((sum, e) => sum + (Number.isFinite(e.salary) ? e.salary ?? 0 : 0), 0);
  return { employees: active.length, total, bankCaptured, mismatched };
}
