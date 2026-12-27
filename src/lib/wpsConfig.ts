// Bank and Mudad wages-file settings in one place. Change a value here once your bank confirms it;
// the file builder in wpsFile.ts reads everything from this file.
//
// Current values follow the HRSD "WPS Wages File Technical Specification" (2017). Items still to
// confirm with your bank (see docs/WPS.md): the decimal mark, the value-date format, the column
// order your bank accepts, and the file name pattern.
export const WPS_CONFIG = {
  /** Header group, once at the top of the file, in this column order. */
  header: ['DEST-ID', 'ESTB-ID', 'BANK-ACC', '32A-CCY', '32A-VAL', '32A-AMT', 'D-DATE', 'FILE-REF', 'FILE-REJCDE', 'MOL-ESTBID'],
  /** Content group: one row per employee, in this column order. */
  content: ['32B-AMT', '59-ACC', '59-NAME', '57-BANK', '70-DET', 'RET-CODE', 'MOL-BAS', 'MOL-HAL', 'MOL-OEA', 'MOL-DED', 'MOL-ID', 'TRN-REF', 'TRN-STATUS', 'TRN-DATE'],
  /** Amount decimal mark: ',' per the specification's ",12" format. Confirm with the bank. */
  decimalMark: ',',
  /** Value-date format. 'YYYY-MM-DD' is the confirmed default. 'YYYYMMDD' (the HRSD example) is kept as an option if the bank requires it. Confirm with the bank. */
  valueDateFormat: 'YYYY-MM-DD' as 'YYYYMMDD' | 'YYYY-MM-DD',
  /** Currency code written in the header (WPS is SAR only). */
  currency: 'SAR',
  /** Line ending between rows. */
  lineEnding: '\r\n',
  /** Last line of the file. */
  endLine: '-',
  /** Description on each employee row. {month} is replaced with YYYY-MM. */
  description: 'Salary {month}',
  /** File name. {establishmentId} and {stamp} (YYYYMMDDHHmmss, Riyadh time) are replaced. */
  fileNameTemplate: 'WPS_{establishmentId}_{stamp}.txt',
  /** Prefix of the FILE-REF reference (followed by the stamp without the century). */
  fileRefPrefix: 'WPS',
  /** Riyadh time offset in hours (Saudi Arabia has no daylight saving). */
  utcOffsetHours: 3,
} as const;
