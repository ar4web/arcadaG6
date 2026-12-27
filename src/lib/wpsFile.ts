import type { Payslip } from './payroll.ts';
import { payDate } from './payroll.ts';
import { validSaudiIban } from './labour.ts';
import { WPS_CONFIG } from './wpsConfig.ts';

/**
 * Wage Protection System (WPS) wages file, Saudi Arabia, built from the HRSD "WPS Wages File
 * Technical Specification" (2017). The file is a plain text file (.txt), UTF-8, values separated
 * by TAB:
 *   1. one header row (the header group, once, at the top), then
 *   2. one row per employee (the content group), then
 *   3. a line that starts with "-", which ends the file.
 * Field tags follow the specification ([DEST-ID], [32B-AMT], [MOL-ID], ...). Amounts use the
 * SWIFT-style comma decimal mark with two decimals, as the specification's ",12" format says.
 *
 * Points the bank or Mudad must confirm before a real upload (see docs/WPS.md):
 *  - the decimal mark (comma, per the specification) and the value date format (YYYY-MM-DD by default, set in wpsConfig.ts);
 *  - whether [57-BANK] takes the SAMA 2-digit bank code from the IBAN or the bank's SARIE ID;
 *  - the file name and the rules for the [FILE-REF] reference.
 * The bank digitally signs the file and sends it on, so the employer uploads only the content.
 */

export type WpsEmployer = {
  /** [MOL-ESTBID] Establishment number from Mudad (labour office code and sequence). 2 to 15 digits. */
  establishmentId: string;
  /** [ESTB-ID] The establishment's ID registered with its bank. 10 digits. */
  bankClientId: string;
  /** [DEST-ID] SARIE ID of the company's bank (4 letters). */
  bankSarieId: string;
  /** [BANK-ACC] The company account the salaries are debited from (Saudi IBAN, 24 characters). */
  companyIban: string;
};

export type WpsFile = {
  filename: string;
  text: string;
  count: number;
  total: string;
};

const HEADER = WPS_CONFIG.header;
const CONTENT = WPS_CONFIG.content;

const toCents = (amount: number) => Math.round(amount * 100);
const fromCents = (cents: number) => (cents / 100).toFixed(2);
/** SWIFT-style amount: comma decimal mark, two decimals, no thousands separator. */
const swiftAmount = (cents: number) => fromCents(cents).replace('.', WPS_CONFIG.decimalMark);
/** Tabs and line breaks would break the file layout, so they are replaced by spaces. */
const clean = (value: string) => value.replace(/[\t\r\n]+/g, ' ').trim();

/** The 2-digit SAMA bank code of a Saudi IBAN (positions 5 and 6). */
export function saudiBankCode(iban: string): string {
  return iban.slice(4, 6);
}

export function wpsEmployerReady(employer: WpsEmployer): boolean {
  return /^\d{2,15}$/.test(employer.establishmentId.trim())
    && /^\d{10}$/.test(employer.bankClientId.trim())
    && /^[A-Z]{4}$/.test(employer.bankSarieId.trim().toUpperCase())
    && validSaudiIban(employer.companyIban.replace(/\s+/g, '').toUpperCase());
}

/** YYYYMMDD from a YYYY-MM-DD string. */
const compactDate = (iso: string) => (WPS_CONFIG.valueDateFormat === 'YYYYMMDD' ? iso.replace(/-/g, '') : iso);

/**
 * Builds the wages file for the lines that are not blocked. `now` sets the file reference and the
 * file name, in Riyadh time (UTC+3, no daylight saving).
 */
export function buildWpsFile(lines: Payslip[], employer: WpsEmployer, month: string, now: Date): WpsFile {
  const ready = lines.filter(p => p.blocking.length === 0);
  const valueDate = compactDate(payDate(month));

  const local = new Date(now.getTime() + WPS_CONFIG.utcOffsetHours * 60 * 60 * 1000).toISOString();
  const stamp = `${local.slice(0, 4)}${local.slice(5, 7)}${local.slice(8, 10)}${local.slice(11, 13)}${local.slice(14, 16)}${local.slice(17, 19)}`;

  let totalCents = 0;
  const rows = ready.map(p => {
    // Content group: net = basic + housing + other earnings - deductions (the specification's rule).
    // Housing is not split in the employee record, so it is sent as 0.00 and allowances go to other earnings.
    const basic = toCents(p.basic);
    const housing = 0;
    const otherEarnings = toCents(p.allowances) + toCents(p.overtime) + toCents(p.bonus);
    const deductions = toCents(p.unpaidDeduction) + toCents(p.gosiEmployee) + toCents(p.loan) + toCents(p.other);
    const netCents = basic + housing + otherEarnings - deductions;
    totalCents += netCents;
    const iban = p.iban.replace(/\s+/g, '').toUpperCase();
    const values: Record<string, string> = {
      '32B-AMT': swiftAmount(netCents),
      '59-ACC': iban,
      '59-NAME': clean(p.name),
      '57-BANK': saudiBankCode(iban),
      '70-DET': clean(WPS_CONFIG.description.replace('{month}', month)),
      'RET-CODE': '',
      'MOL-BAS': swiftAmount(basic),
      'MOL-HAL': swiftAmount(housing),
      'MOL-OEA': swiftAmount(otherEarnings),
      'MOL-DED': swiftAmount(deductions),
      'MOL-ID': p.personalId,
      'TRN-REF': '',
      'TRN-STATUS': '',
      'TRN-DATE': '',
    };
    return CONTENT.map(tag => values[tag]).join('\t');
  });

  const headerValues: Record<string, string> = {
    'DEST-ID': employer.bankSarieId.trim().toUpperCase(),
    'ESTB-ID': employer.bankClientId.trim(),
    'BANK-ACC': employer.companyIban.replace(/\s+/g, '').toUpperCase(),
    '32A-CCY': WPS_CONFIG.currency,
    '32A-VAL': valueDate,
    '32A-AMT': swiftAmount(totalCents),
    'D-DATE': '',
    'FILE-REF': `${WPS_CONFIG.fileRefPrefix}${stamp.slice(2)}`,
    'FILE-REJCDE': '',
    'MOL-ESTBID': employer.establishmentId.trim(),
  };
  const header = HEADER.map(tag => headerValues[tag]).join('\t');

  const filename = WPS_CONFIG.fileNameTemplate.replace('{establishmentId}', employer.establishmentId.trim()).replace('{stamp}', stamp);
  return {
    filename,
    text: [header, ...rows, WPS_CONFIG.endLine].join(WPS_CONFIG.lineEnding) + WPS_CONFIG.lineEnding,
    count: ready.length,
    total: swiftAmount(totalCents),
  };
}
