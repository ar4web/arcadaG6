# Wage Protection System (WPS) bank file, Saudi Arabia

`src/lib/wpsFile.ts` builds the monthly wages file from the approved payroll run.

## Source
- HRSD, *WPS Wages File Technical Specification* (2017). It is the only official Saudi layout found. It describes a **plain text file, UTF-8, values separated by TAB**: one header row, then one row per employee, then a line starting with `-` that ends the file.
- Secondary sources (Tempaxis, Mudad guides) agree on the tab-separated text layout and on the net pay rule (basic + housing + other earnings − deductions).

## Correction to the earlier build
The first version of this file used the **UAE SIF** layout (comma-separated EDR/SCR records, AED, 14-digit person ID, 9-digit routing codes). That layout is not used in Saudi Arabia. It has been replaced by the HRSD layout above.

## Layout produced
Header row (in this order):
`DEST-ID` (SARIE ID of the company's bank, 4 letters) · `ESTB-ID` (establishment ID at the bank, 10 digits) · `BANK-ACC` (company IBAN, 24 characters) · `32A-CCY` (`SAR`) · `32A-VAL` (value date, `YYYYMMDD`, last day of the month) · `32A-AMT` (total) · `D-DATE` (empty) · `FILE-REF` (`WPS` + 12 digits, time-based) · `FILE-REJCDE` (bank use, empty) · `MOL-ESTBID` (Mudad establishment number).

One row per payable employee:
`32B-AMT` (net pay) · `59-ACC` (employee IBAN) · `59-NAME` · `57-BANK` (2-digit SAMA code from the IBAN) · `70-DET` (`Salary YYYY-MM`) · `RET-CODE` (empty) · `MOL-BAS` (basic) · `MOL-HAL` (housing, 0,00: not split in the employee record) · `MOL-OEA` (allowances + overtime + bonus) · `MOL-DED` (unpaid-leave deduction + GOSI employee share + loan + other) · `MOL-ID` (national ID or Iqama, 10 digits) · `TRN-REF`, `TRN-STATUS`, `TRN-DATE` (filled by the bank, empty).

Each row satisfies net = basic + housing + other earnings − deductions. The header total equals the sum of the net pay column. Blocked payslips are left out.

## Checks before export
- Establishment number (2–15 digits), bank SARIE ID (4 letters), establishment ID at the bank (10 digits), company IBAN (valid Saudi IBAN). All are entered in Payroll settings.
- Each employee: valid 10-digit national ID or Iqama, valid Saudi IBAN, non-negative net pay.

## Open points for the bank and Mudad to confirm
These are not verified against a live bank or Mudad. Do not upload until they are confirmed:
1. **Decimal mark.** The specification writes the amount format as `,12`, which suggests a comma decimal mark. The file uses `12000,00`. Confirm with the bank.
2. **Value date format.** The confirmed default is `YYYY-MM-DD` (set in `src/lib/wpsConfig.ts`). The specification gives `YYYYMMDD` in one place and `YYMMDD` in a draft, so `YYYYMMDD` remains a one-line option if the bank requires it. Confirm with the bank.
3. **`57-BANK`.** The specification says "bank code where the beneficiary's account is held" and, for other banks, "the SARIE ID of the beneficiary's bank". The file sends the 2-digit SAMA code from the IBAN. No verified SARIE table was found, so this is not the SARIE ID.
4. **Housing.** The employee record does not split housing from other allowances. Housing is sent as 0,00.
5. **File name and `FILE-REF`.** The specification does not set a file name. The file is named `WPS_<establishment>_<YYYYMMDDHHMMSS>.txt`.
6. **Upload channel.** Mudad is the upload channel. Some banks ask for their own column order. Ask the bank for its current guide and version number, in writing.
7. **Signature.** The bank digitally signs the file. The employer cannot change the content after signing.

## Tests
`scripts/unit.mjs` checks the header and row layout, the net-pay rule, the total, the file name, and the blocking of an incomplete employer setup. `scripts/payroll.mjs` checks the download in the browser.
