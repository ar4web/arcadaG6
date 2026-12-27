import type { Payslip } from './payroll.ts';

/**
 * Wage Protection System (WPS) salary file, built in the common SIF record structure:
 * one EDR (employee detail record) per employee, then one SCR (salary control record) as the
 * last line. Lines end in CRLF. Amounts have two decimals and no thousands separators.
 *
 * The field list follows the published WPS structure. Before a real upload, check it against the
 * current file-format guide from the employer's bank and Mudad; the employer must confirm it.
 */

export type WpsEmployer = {
  /** Establishment number from Mudad. Digits only. */
  establishmentId: string;
  /** Two-digit Saudi bank code of the company's own bank. */
  bankCode: string;
};

export type WpsFile = {
  filename: string;
  text: string;
  count: number;
  total: string;
};

const toCents = (amount: number) => Math.round(amount * 100);
const fromCents = (cents: number) => (cents / 100).toFixed(2);

/** The bank code of a Saudi IBAN: SA, two check digits, then the two-digit bank code. */
export function saudiBankCode(iban: string): string {
  return iban.slice(4, 6);
}

export function wpsEmployerReady(employer: WpsEmployer): boolean {
  return /^\d+$/.test(employer.establishmentId.trim()) && /^\d{2}$/.test(employer.bankCode.trim());
}

/**
 * Builds the salary file for the lines that are not blocked. `now` sets the creation date and time,
 * shown in Riyadh time (UTC+3), and is used in both the SCR record and the file name.
 */
export function buildWpsFile(lines: Payslip[], employer: WpsEmployer, month: string, now: Date): WpsFile {
  const ready = lines.filter(p => p.blocking.length === 0);
  const [year, monthNumber] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const start = `${month}-01`;
  const end = `${month}-${String(days).padStart(2, '0')}`;

  // Riyadh has no daylight saving, so a fixed +3 hours gives the local creation time.
  const local = new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString();
  const date = local.slice(0, 10);
  const hh = local.slice(11, 13);
  const mi = local.slice(14, 16);
  const ss = local.slice(17, 19);

  let totalCents = 0;
  const edrLines = ready.map(p => {
    const netCents = toCents(p.net);
    // Fixed and variable add up to the net pay; see computePayslip.
    const fixedCents = toCents(p.fixedPay);
    const variableCents = netCents - fixedCents;
    totalCents += netCents;
    return [
      'EDR',
      p.personalId,
      saudiBankCode(p.iban),
      p.iban,
      start,
      end,
      String(days),
      fromCents(fixedCents),
      fromCents(variableCents),
      String(p.unpaidDays),
    ].join(',');
  });

  const scr = [
    'SCR',
    employer.establishmentId.trim(),
    employer.bankCode.trim(),
    date,
    `${hh}${mi}`,
    `${String(monthNumber).padStart(2, '0')}${year}`,
    String(ready.length),
    fromCents(totalCents),
    'SAR',
    '',
  ].join(',');

  const filename = `${employer.establishmentId.trim()}${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}${hh}${mi}${ss}.sif`;
  return {
    filename,
    text: [...edrLines, scr].join('\r\n') + '\r\n',
    count: ready.length,
    total: fromCents(totalCents),
  };
}
