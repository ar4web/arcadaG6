# Saudi rules used in the product

Research record for the labour, payroll and compliance features. Figures are planning guidance; confirm against the current Arabic text of the Labour Law and its implementing regulations, and with qualified counsel, before relying on them.

Research date: 2026-12-25 (workspace date). Implementation: `src/lib/labour.ts`, `src/lib/ksa.ts`, `src/pages/LabourRules.tsx`, `src/pages/Compliance.tsx`.

| Topic | Rule implemented | Article | Sources consulted |
|---|---|---|---|
| Probation | Written in the contract; total cap 180 days (amended from 90 + 90 on 19 Feb 2025). Eid holidays and sick leave excluded. Either party may end it without end-of-service award. Not more than once with the same employer. | 53, 54 | HRSD Labour Law text; teamed.global; rw.sa (Feb 2025 amendment table) |
| Annual leave | 21 days a year; 30 days after 5 continuous years. Employer gives 30 days' notice of dates. Cannot be waived for cash during service. Unused leave paid on exit. | 109, 110, 111 | HRSD; ZenHR reference; parwazio |
| Sick leave | Per year: 30 days full pay, 60 days at 75%, 30 days unpaid (120 days total). | 117 | HRSD; ZenHR reference |
| Working hours | 8 h a day or 48 h a week (weekly standard). Ramadan for Muslim workers: 6 h a day or 36 h a week. Variations (9 h / 7 h, shift averaging) need Ministry decisions and are not modelled. | 98, 99, 100 | HRSD article 312 and the labour law text |
| Breaks and presence | No more than 5 consecutive hours without a break of at least 30 minutes; no more than 12 h at the workplace a day. | 101 | Qoyod glossary; labour law text |
| Weekly rest | Friday for all workers unless replaced after notifying the labour office. Paid, at least 24 consecutive hours. Cannot be paid in cash. | 104 | Labour law text |
| Overtime | Hourly wage plus 50% of basic hourly wage. Hours on public holidays count as overtime. Compensatory leave possible with worker consent (2025 amendment). | 107 | HRSD article 312 |
| End of service | Half a month per year for the first 5 years, then one month per year. Resignation reduced: under 2 years nothing; 2–5 years one third; over 5 to under 10 two thirds; 10+ full. | 84, 85 | HRSD; teamed.global |
| Public holidays | Eid al-Fitr (4 days), Eid al-Adha (4 days), National Day. | 112 | ZenHR reference |
| WPS / Mudad | Salaries paid through a bank; the bank prepares and signs the wage file; the file is uploaded to Mudad. Mudad FAQ, as quoted by one source, gives 30 days from the first of the month. | WPS rules | Mudad FAQ (quoted); scplksa.com; greythr; actcorporateservices |
| GOSI | Saudi pre-3-July-2024 contributors 9.75% employee / 11.75% employer; new entrants from 1 July 2026 10.75% / 12.75%; expatriates 0% / 2% (employer hazards only); contributory wage cap SAR 45,000. | GOSI law | Earlier research (scplksa, sauragency) |
| Nitaqat / Saudization | 2026 counting rule counts Qiwa-authenticated contracts only. | MHRSD Decision 61706 | Earlier research |
| Saudi IBAN | "SA" + 2 check digits + 20 digits (24 characters); ISO 13616 mod-97 check. | Banking standard | Algorithm, unit-tested with the commonly cited example |

## Conflicts found and how the product handles them

1. **Probation cap.** Older sources state 90 days, extendable to 180. The amended Article 53 (in force 19 Feb 2025) caps the total at 180 days. The product uses 180 and shows the cap in the UI.
2. **WPS deadline.** Sources differ: "by the 10th of the following month" (several guides), "within 30 days of the first of the month" (quoted Mudad FAQ), and "no general rule on the 10th" (one source). The product does not hard-code a deadline; it names the rule as a setting to confirm.
3. **WPS penalties.** Guides quote specific fines (for example SAR 3,000 per employee). One source states that no universal fine schedule should be presented without an official basis. The product does not show fines.
4. **Holiday overtime rate.** Some sources say 200%. The statute gives the hourly wage plus 50% of basic, and holiday hours count as overtime. The product uses the statutory rate; higher rates are company policy.
5. **Overtime base.** Article 107 uses the basic wage for the 50% element. The hourly wage includes wage-forming allowances in the product's calculation (see AUDIT D-01).

## Not modelled (deliberate)

- Article 99/100 variations (9 h or 7 h days, shift averaging) need Ministry decisions.
- Domestic-worker rules (separate regulation, Musaned).
- Live Qiwa, GOSI, Mudad or Muqeem connections. Records and checklists only.
- Penalties and violation schedules.
