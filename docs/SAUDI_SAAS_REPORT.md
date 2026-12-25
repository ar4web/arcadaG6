# Arcada for Saudi businesses: research and product report

Status: first build, prototype. Not legal or tax advice. Figures and articles must be confirmed by qualified counsel and the official portals (GOSI, Mudad, Qiwa, ZATCA) before use.

## 1. Who the product serves
Saudi private employers with mixed Saudi and expatriate staff who run monthly payroll, leave, end-of-service, GOSI and WPS, and need Nitaqat and ZATCA readiness. The product is positioned as a workforce compliance workspace, not a payroll bureau.

## 2. Compliance areas covered in the product

| Area | Rule used in the product | Where in the product | Status |
|---|---|---|---|
| Annual leave | 21 days; 30 days after 5 years' service (Art. 109). Unused leave paid at exit (Art. 111). | Compliance > Leave & hours | Implemented, unit-tested |
| Sick leave | Art. 117: 30 days full pay, 60 days at 75%, 30 days unpaid | Compliance > Leave & hours | Implemented, unit-tested |
| Probation | Art. 53: total probation capped at 180 days, including renewals | Compliance > Leave & hours | Implemented, unit-tested |
| Working hours | Arts. 98, 101, 104: 8 hours a day, 48 a week, Friday rest, breaks; Ramadan 6 hours a day and 36 a week | Compliance > Leave & hours | Implemented, unit-tested |
| Overtime | Art. 107: actual hourly wage plus 50% of basic hourly wage | Compliance > Labor law | Implemented, unit-tested |
| End of service | Art. 84 award; Art. 85 resignation bands | Compliance > GOSI & EOSB | Implemented, unit-tested |
| GOSI | Saudi legacy 9.75% employee / 11.75% employer; 2026 track for new entrants 10.75% / 12.75%; expatriate 0% / 2%; contribution cap SAR 45,000 | Compliance > GOSI & EOSB | Implemented; rates to confirm against the GOSI notice for each period |
| WPS | Saudi IBAN format and check digits before payroll file | Compliance > Leave & hours | Format and check digits only; no bank file generated |
| Nitaqat | Saudization estimate from headcount | Reports & insights | Estimate only |
| ZATCA / VAT | VAT at 15%; VAT number format check | Compliance > ZATCA readiness | Readiness checklist only; no e-invoice submission |
| Document templates | Commercial and HR documents in Arabic and English, two-column, sign-off and stamp block | Document templates | Drafts; counsel review required |

## 3. Research notes
- **GOSI (2026):** new-entrant Saudi rates step up on 1 July 2026, and the annuity contribution rises by 0.5% each side each 1 July to 11% by 2028. Occupational hazards are employer-only at 2%. The product uses the track that matches the employee's start date. Sources: scplksa.com, sauragency.com.
- **Labour Law (amended):** probation 180 days total (Art. 53, effective 19 Feb 2025). Leave cannot be cashed out during employment. Source: hrsd.gov.sa, teamed.global, parwazio.com.
- **Overtime:** statute sets 150% as the floor. Some sources cite 200% for holiday work; the product uses the statutory rule and flags policy alternatives. Sources disagree; confirm.
- **WPS:** salaries paid by bank transfer, file uploaded to Mudad, with a monthly upload window (effective 1 March 2025). Sources disagree on the monthly deadline day. The product does not submit files.
- **Domestic workers:** Musaned applies from 1 January 2026. Out of scope for the current product.
- **Working-hour exceptions:** Art. 99 (9 or 7 hours by category) and Art. 100 (shift averaging over 3 weeks, with Ministry approval) are not implemented.

## 4. Known gaps
- No bank file, Mudad, Qiwa or ZATCA integration. The product checks and estimates only.
- Finance and some storage keys lack a data-migration path (see docs/AUDIT.md).
- Sample data is dated 2026 by design.
- Google Fonts are loaded from the web; the sandbox blocks them, and the page falls back to system fonts.

## 5. Landing page
`landing.html` is a standalone portfolio-style page (`src/landing/`). It has no recording or telemetry scripts. Checks at 1440 and 390 px: no horizontal overflow, no text below 11px, no contrast issues, no page errors.

## 6. Next steps
1. Confirm the colour scheme and the placeholder format with the owner.
2. Add a pricing and sign-up flow once the owner decides on plans.
3. Replace the placeholder contact address in the landing page.
4. Counsel review of templates and statute figures (L-01).
5. Decide on the recording and telemetry scripts in `index.html` (V-07).
