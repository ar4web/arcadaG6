/**
 * Saudi Labour Law rules used by the leave, working-hours, probation, and WPS-readiness checks.
 * Each function names the article it implements. Sources: HRSD Labour Law text, and the
 * amendments in force from 19 February 2025 (Royal Decree M/44). Figures are guidance for
 * HR planning, not legal advice; confirm against the current Arabic text before relying on them.
 */

/* ---------- Annual leave (Articles 109–111) ---------- */

/** At least 21 days a year; at least 30 days once the worker has completed 5 continuous years. */
export function annualLeaveEntitlement(yearsOfService: number): number {
  return yearsOfService >= 5 ? 30 : 21;
}

/** Cash value of unused annual leave paid when employment ends (Article 111), on the last wage. */
export function unusedLeavePayout(unusedDays: number, monthlyWage: number): number {
  const days = Math.max(0, unusedDays);
  return Math.round((days * (monthlyWage / 30)) * 100) / 100;
}

/* ---------- Sick leave (Article 117) ---------- */

export interface SickLeaveResult {
  fullPayDays: number;
  threeQuarterPayDays: number;
  unpaidDays: number;
  pay: number;
  exhausted: boolean;
}

/** Sick leave per year of illness: 30 days full pay, 60 days at three-quarters, 30 days unpaid. */
export function sickLeave(daysTaken: number, monthlyWage: number): SickLeaveResult {
  const days = Math.max(0, Math.floor(daysTaken));
  const fullPayDays = Math.min(days, 30);
  const threeQuarterPayDays = Math.min(Math.max(days - 30, 0), 60);
  const unpaidDays = Math.min(Math.max(days - 90, 0), 30);
  const daily = monthlyWage / 30;
  const pay = Math.round((fullPayDays * daily + threeQuarterPayDays * daily * 0.75) * 100) / 100;
  return { fullPayDays, threeQuarterPayDays, unpaidDays, pay, exhausted: days >= 120 };
}

/* ---------- Probation (Articles 53–54) ---------- */

export const PROBATION_CAP_DAYS = 180;

export interface ProbationResult {
  valid: boolean;
  message: string;
  endDate: string;
  daysRemaining: number;
  status: 'in probation' | 'ended';
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}
function addDays(iso: string, days: number): string {
  return new Date((dayNumber(iso) + days) * 86400000).toISOString().slice(0, 10);
}

/**
 * Probation ends after `contractDays`, plus any excluded days (Eid holidays and sick leave do not
 * count, per the Implementing Regulation). The total may not exceed 180 days (Article 53).
 */
export function probation(startDate: string, contractDays: number, today: string, excludedDays = 0): ProbationResult {
  const total = Math.max(0, Math.floor(contractDays));
  const valid = total <= PROBATION_CAP_DAYS;
  const endDate = addDays(startDate, total + Math.max(0, Math.floor(excludedDays)));
  const remaining = dayNumber(endDate) - dayNumber(today);
  return {
    valid,
    message: valid
      ? 'Within the 180-day cap (Article 53).'
      : `Exceeds the 180-day cap by ${total - PROBATION_CAP_DAYS} days. Shorten the contract period.`,
    endDate,
    daysRemaining: Math.max(0, remaining),
    status: remaining > 0 ? 'in probation' : 'ended',
  };
}

/* ---------- Working hours (Articles 98, 101, 104, 107) ---------- */

export interface HoursInput {
  dailyHours: number;     // actual work hours in a day
  daysPerWeek: number;    // days worked in the week
  ramadan: boolean;       // Ramadan reduction applies (Muslim workers)
  continuousHours: number; // longest stretch without a break
  breakMinutes: number;    // length of the longest break
  onSiteHours: number;     // time at the workplace in a day
  fridayRest: boolean;     // Friday is the weekly rest day (Article 104)
}

export interface HoursCheck { label: string; ok: boolean; detail: string }

export interface HoursResult {
  checks: HoursCheck[];
  weeklyHours: number;
  overtimeHours: number;
  compliant: boolean;
}

/** Check a working pattern against the statutory ceilings (weekly standard, as set by the employer). */
export function workingHours(input: HoursInput): HoursResult {
  const dailyCap = input.ramadan ? 6 : 8;
  const weeklyCap = input.ramadan ? 36 : 48;
  const weeklyHours = input.dailyHours * input.daysPerWeek;
  const checks: HoursCheck[] = [
    {
      label: `Daily hours ≤ ${dailyCap} (Article 98${input.ramadan ? ', Ramadan' : ''})`,
      ok: input.dailyHours <= dailyCap,
      detail: `${input.dailyHours} h a day`,
    },
    {
      label: `Weekly hours ≤ ${weeklyCap} (Article 98${input.ramadan ? ', Ramadan' : ''})`,
      ok: weeklyHours <= weeklyCap,
      detail: `${weeklyHours} h a week`,
    },
    {
      label: 'No more than 5 hours without a break (Article 101)',
      ok: input.continuousHours <= 5,
      detail: `${input.continuousHours} h continuous`,
    },
    {
      label: 'Break of at least 30 minutes (Article 101)',
      ok: input.continuousHours <= 5 || input.breakMinutes >= 30,
      detail: `${input.breakMinutes} min break`,
    },
    {
      label: 'Presence at work ≤ 12 hours a day (Article 101)',
      ok: input.onSiteHours <= 12,
      detail: `${input.onSiteHours} h on site`,
    },
    {
      label: 'Friday is the weekly rest day (Article 104)',
      ok: input.fridayRest,
      detail: input.fridayRest ? 'Friday off' : 'Rest day not set to Friday',
    },
  ];
  const overtimeHours = Math.max(0, weeklyHours - weeklyCap);
  return { checks, weeklyHours, overtimeHours, compliant: checks.every(c => c.ok) };
}

/* ---------- Bank account for WPS (IBAN, ISO 13616) ---------- */

/** Saudi IBAN: "SA" + 2 check digits + 20 digits (24 characters in total). */
export function validSaudiIban(value: string): boolean {
  const iban = value.replace(/\s+/g, '').toUpperCase();
  if (!/^SA\d{22}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, ch => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of numeric) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
}
