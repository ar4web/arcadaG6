// Unit checks for the calculation engine and the template exporter.
// Run with: npm run test:unit   (Node 22+ loads the TypeScript sources directly.)
// Expected values come from the published rules cited beside each group.
import assert from 'node:assert/strict';
import { eosb, overtimePay, gosi, gosiTrackFor, hourlyRate, vat, nitaqatWeight, documentStatus, tlvBase64, saudiVatNumber, workingDaysBetween } from '../src/lib/ksa.ts';
import { templates, fields, fill as fillText, buildHtml, fieldsUsed } from '../src/lib/templates.ts';
import { totalWage, migrateEmployees } from '../src/lib/data.ts';
import { recordMigration } from '../src/lib/store.ts';
import { hashPassword, verifyPassword, validPassword, validEmail, createSessions, createLoginLimiter } from '../server/auth.mjs';
import { buildCompliancePack, packToHtml } from '../src/lib/compliancePack.ts';
import { computePayslip, buildRun, runTotals, payDate, payslipsHtml, cleanAdjustments } from '../src/lib/payroll.ts';
import { buildWpsFile, saudiBankCode, wpsEmployerReady } from '../src/lib/wpsFile.ts';
import { WPS_CONFIG } from '../src/lib/wpsConfig.ts';
import { gosiPreview, wpsPreview, connectors, connectorState } from '../src/lib/integrations.ts';
import { financeMigration, usersMigration, seedUsers } from '../src/lib/migrations.ts';
import { withValues } from '../server/state-batch.mjs';
import { annualLeaveEntitlement, unusedLeavePayout, sickLeave, probation, workingHours, validSaudiIban } from '../src/lib/labour.ts';

const results = [];
function check(label, fn) {
  try { fn(); results.push(`PASS ${label}`); }
  catch (error) { results.push(`FAIL ${label}\n     ${error.message.split('\n').join('\n     ')}`); process.exitCode = 1; }
}
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 0.005, `${label}: expected ${expected}, got ${actual}`);

// --- End-of-service (Labor Law Art. 84 and 85) ---
check('EOSB Art. 84: 6 years at SAR 12,000 = 3.5 months = SAR 42,000', () => {
  close(eosb(6, 12000, 'article84').award, 42000, 'award');
});
check('EOSB Art. 85: under 2 years resigning gets nothing', () => {
  assert.equal(eosb(1.5, 10000, 'article85').award, 0);
});
check('EOSB Art. 85: exactly 2 years and exactly 5 years get one third', () => {
  close(eosb(2, 9000, 'article85').modifier, 1 / 3, 'modifier at 2');
  close(eosb(5, 9000, 'article85').modifier, 1 / 3, 'modifier at 5');
});
check('EOSB Art. 85: over 5 and under 10 years gets two thirds', () => {
  close(eosb(5.5, 9000, 'article85').modifier, 2 / 3, 'modifier at 5.5');
  close(eosb(9.9, 9000, 'article85').modifier, 2 / 3, 'modifier at 9.9');
});
check('EOSB Art. 85: 10 years or more gets the full award', () => {
  assert.equal(eosb(10, 9000, 'article85').modifier, 1);
});
check('EOSB Art. 85 worked example: 7 years at SAR 10,000 resigning = SAR 30,000 (employer termination = SAR 45,000)', () => {
  close(eosb(7, 10000, 'article85').award, 30000, 'resignation');
  close(eosb(7, 10000, 'article84').award, 45000, 'termination');
});

// --- Overtime (Labor Law Art. 107) ---
check('Overtime Art. 107: basic-only wage, 6 h weekday = SAR 75/h x 6 = SAR 450', () => {
  const r = overtimePay(12000, 6, 'weekday');
  close(r.rate, 50, 'hourly'); close(r.perHour, 75, 'per hour'); close(r.pay, 450, 'pay');
});
check('Overtime Art. 107 worked example: basic 4,500 + allowances 1,500 = SAR 34.375/h', () => {
  close(overtimePay(4500, 1, 'weekday', false, 1500).perHour, 34.375, 'per hour');
});
check('Overtime: rest-day and public-holiday hours use the same statutory rate as weekdays', () => {
  assert.equal(overtimePay(12000, 6, 'rest-day').pay, overtimePay(12000, 6, 'weekday').pay);
});
check('Overtime Ramadan: 6-hour day, basic 12,000, 6 h = SAR 600', () => {
  close(overtimePay(12000, 6, 'weekday', true).pay, 600, 'Ramadan pay');
});
check('Hourly rate: zero or invalid salary returns 0', () => {
  assert.equal(hourlyRate(0), 0);
  assert.equal(hourlyRate(Number.NaN), 0);
});

// --- GOSI (2026 published rates) ---
check('GOSI Saudi, pre-July-2024 track: employee 9.75%, employer 11.75% on SAR 12,000', () => {
  const g = gosi(12000, 'Saudi', 'legacy');
  close(g.employee, 1170, 'employee'); close(g.employer, 1410, 'employer'); close(g.total, 2580, 'total');
});
check('GOSI Saudi, new-law track (1 Jul 2026 step): employee 10.75%, employer 12.75%', () => {
  const g = gosi(12000, 'Saudi', 'new-2026');
  close(g.employee, 1290, 'employee'); close(g.employer, 1530, 'employer');
});
check('GOSI Expat: 0% employee, exactly 2% employer hazards', () => {
  const g = gosi(12000, 'Expat');
  assert.equal(g.employee, 0); close(g.employer, 240, 'employer');
});
check('GOSI contributory wage is capped at SAR 45,000', () => {
  const g = gosi(60000, 'Saudi', 'legacy');
  assert.equal(g.base, 45000); assert.equal(g.capped, true);
  close(g.employee, 45000 * 0.0975, 'capped employee');
});
check('GOSI track: entrants before 3 July 2024 are legacy; on or after are new-law', () => {
  assert.equal(gosiTrackFor('2024-07-02'), 'legacy');
  assert.equal(gosiTrackFor('2024-07-03'), 'new-2026');
});

// --- VAT, Nitaqat and documents ---
check('VAT 15%: SAR 1,000 net = SAR 150 VAT, SAR 1,150 gross', () => {
  const v = vat(1000); close(v.vat, 150, 'vat'); close(v.gross, 1150, 'gross');
});
check('Saudi VAT number must be 15 digits', () => {
  assert.ok(saudiVatNumber('310000000000003'));
  assert.ok(!saudiVatNumber('12345'));
});
check('Nitaqat weight: SAR 4,000+ counts as 1, SAR 3,000–3,999 as 0.5, needs Qiwa authentication', () => {
  assert.equal(nitaqatWeight(4000, true), 'full');
  assert.equal(nitaqatWeight(3999, true), 'half');
  assert.equal(nitaqatWeight(4000, false), 'none');
});
check('Document status: past expiry is Expired; within 60 days is Expiring soon', () => {
  assert.equal(documentStatus('2026-12-01', '2026-12-24').status, 'Expired');
  assert.equal(documentStatus('2027-01-15', '2026-12-24').status, 'Expiring soon');
  assert.equal(documentStatus('2027-06-01', '2026-12-24').status, 'Valid');
});
check('Working days: Friday and Saturday are excluded', () => {
  // 24 Dec (Thu), 27 Dec (Sun), 28 Dec (Mon) count; 25 Dec (Fri) and 26 Dec (Sat) do not.
  assert.equal(workingDaysBetween('2026-12-24', '2026-12-28'), 3);
});

// --- ZATCA QR payload (Phase 2): TLV then Base64 ---
check('ZATCA QR: Base64 TLV round-trips through a decoder', () => {
  const segments = [[1, 'Qimma Group'], [2, '310000000000003'], [3, '2026-12-24T10:00:00Z'], [4, '1150.00'], [5, '150.00']];
  const bytes = Buffer.from(tlvBase64(segments), 'base64');
  const decoded = [];
  let i = 0;
  while (i < bytes.length) {
    const tag = bytes[i], len = bytes[i + 1];
    decoded.push([tag, bytes.subarray(i + 2, i + 2 + len).toString('utf8')]);
    i += 2 + len;
  }
  assert.deepEqual(decoded, segments.map(([t, v]) => [t, String(v)]));
});

// --- Templates ---
check('Templates: 24 documents, each with a sign-off block', () => {
  assert.equal(templates.length, 24);
  for (const t of templates) assert.ok(t.signatories.length > 0, t.id);
});
check('Templates: every placeholder used is defined in the field list', () => {
  for (const t of templates) for (const k of fieldsUsed(t)) assert.ok(fields[k], `${t.id} uses undefined {${k}}`);
});
check('Templates: unfilled placeholders show the bracketed standard field', () => {
  assert.equal(fillText('Date: {date}', {}, 'en'), 'Date: Date [ Date ]');
  assert.equal(fillText('التاريخ: {date}', {}, 'ar'), 'التاريخ: التاريخ [ التاريخ ]');
});
check('Templates: HTML export escapes entered values (no script injection)', () => {
  const html = buildHtml(templates[0], { company: '<img src=x onerror=alert(1)>' });
  assert.ok(!html.includes('<img src=x'), 'raw tag leaked');
  assert.ok(html.includes('&lt;img'));
});

check('Wage: statutory wage is basic plus allowances', () => {
  assert.equal(totalWage({ salary: 8000, allowances: 2000 }), 10000);
  assert.equal(totalWage({ salary: 8000 }), 8000);
});

check('Employee migration: rows saved before allowances existed get 0, existing allowances are kept', () => {
  const [a, b] = migrateEmployees([
    { id: 'EMP-1001', name: 'Old Record', department: 'Engineering', salary: 9000, nationality: 'Saudi' },
    { id: 'EMP-1002', name: 'New Record', department: 'Engineering', salary: 9000, nationality: 'Saudi', allowances: 1500 },
  ]);
  assert.equal(a.allowances, 0);
  assert.equal(b.allowances, 1500);
});

check('Record migration: a row missing a newer field keeps the user record and fills the field from the seed', () => {
  const migrate = recordMigration([{ id: 'DOC-1', name: 'Seed', status: 'Valid', qiwaAuthenticated: false }]);
  const [row] = migrate([{ id: 'DOC-9', name: 'User entry', status: 'Expired' }]);
  assert.equal(row.id, 'DOC-9');
  assert.equal(row.name, 'User entry');
  assert.equal(row.qiwaAuthenticated, false);
});

check('Annual leave Art. 109: 21 days, 30 days after 5 continuous years', () => {
  assert.equal(annualLeaveEntitlement(0), 21);
  assert.equal(annualLeaveEntitlement(4.9), 21);
  assert.equal(annualLeaveEntitlement(5), 30);
});

check('Unused leave Art. 111: paid on the last wage (monthly wage / 30 per day)', () => {
  assert.equal(unusedLeavePayout(10, 9000), 3000);
  assert.equal(unusedLeavePayout(-2, 9000), 0);
});

check('Sick leave Art. 117: 30 days full, 60 days at 75%, 30 days unpaid', () => {
  const r = sickLeave(100, 3000); // 30 full, 60 at 75%, 10 unpaid
  assert.equal(r.fullPayDays, 30); assert.equal(r.threeQuarterPayDays, 60); assert.equal(r.unpaidDays, 10);
  assert.equal(r.pay, 7500); // 30 days x 100 + 60 days x 100 x 0.75
  assert.equal(sickLeave(120, 3000).exhausted, true);
});

check('Probation Art. 53: 180-day cap; excluded days extend the end date', () => {
  const ok = probation('2026-01-01', 90, '2026-01-01');
  assert.equal(ok.valid, true); assert.equal(ok.endDate, '2026-04-01');
  assert.equal(probation('2026-01-01', 200, '2026-01-01').valid, false);
  assert.equal(probation('2026-01-01', 90, '2026-01-01', 5).endDate, '2026-04-06');
  assert.equal(probation('2026-01-01', 90, '2026-06-01').status, 'ended');
});

check('Working hours Art. 98: 8 h a day and 48 h a week; Ramadan 6 h and 36 h', () => {
  const base = { dailyHours: 8, daysPerWeek: 6, ramadan: false, continuousHours: 4, breakMinutes: 30, onSiteHours: 9, fridayRest: true };
  assert.equal(workingHours(base).compliant, true);
  assert.equal(workingHours(base).overtimeHours, 0);
  assert.equal(workingHours({ ...base, dailyHours: 9, daysPerWeek: 6 }).checks[0].ok, false);
  assert.equal(workingHours({ ...base, dailyHours: 8, daysPerWeek: 7 }).overtimeHours, 8);
  assert.equal(workingHours({ ...base, ramadan: true }).compliant, false); // 8 h > 6 h in Ramadan
  assert.equal(workingHours({ ...base, ramadan: true, dailyHours: 6, daysPerWeek: 6 }).compliant, true);
});

check('Working hours Art. 101: 5 h without a break needs a 30-minute break', () => {
  const r = workingHours({ dailyHours: 8, daysPerWeek: 5, ramadan: false, continuousHours: 6, breakMinutes: 15, onSiteHours: 9, fridayRest: true });
  assert.equal(r.checks.find(c => c.label.includes('30 minutes')).ok, false);
});

check('WPS bank: Saudi IBAN is 24 characters with a valid mod-97 check', () => {
  assert.equal(validSaudiIban('SA0380000000608010167519'), true);
  assert.equal(validSaudiIban('sa03 8000 0000 6080 1016 7519'), true);
  assert.equal(validSaudiIban('SA0380000000608010167518'), false);
  assert.equal(validSaudiIban('GB82WEST12345698765432'), false);
});

check('Storage migration: finance keeps saved rows and fills fields added since', () => {
  const seed = { payroll: [{ id: 'PAY-1', name: 'Seed', date: '2026-01-31', amount: 1, status: 'Draft' }], expenses: [{ id: 'EXP-1', name: 'Seed', date: '2026-01-01', amount: 2, status: 'Draft' }] };
  const migrate = financeMigration(seed);
  const saved = { payroll: [{ id: 'PAY-9', name: 'Kept', date: '2026-02-28', amount: 500, status: 'Completed' }], expenses: [] };
  const out = migrate(saved);
  assert.equal(out.payroll.length, 1);
  assert.equal(out.payroll[0].name, 'Kept');
  assert.equal(out.payroll[0].amount, 500);
  assert.equal(out.expenses.length, 0, 'user-emptied section stays empty');
  // A section missing from saved data falls back to its seed rows.
  const partial = migrate({ payroll: saved.payroll });
  assert.equal(partial.expenses[0].id, 'EXP-1');
  // A non-object stored value is not repaired.
  assert.equal(migrate('oops'), undefined);
  assert.equal(migrate([1, 2]), undefined);
});

check('Storage migration: users keep saved rows and gain new fields', () => {
  const out = usersMigration([{ name: 'Dana', email: 'dana@example.com', role: 'Manager' }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'Dana');
  assert.equal(out[0].status, 'Active', 'missing field is filled from the seed example, not dropped');
  assert.equal(usersMigration('nope'), undefined);
  assert.equal(seedUsers.length, 3);
});

check('Compliance pack: totals match the calculation engine and HTML is escaped', () => {
  const emps = [
    { id: 'E1', name: 'Saudi <b>One</b>', nationality: 'Saudi', status: 'Active', startDate: '2020-01-01', salary: 12000, allowances: 0, leaveBalance: 30, bankIban: 'SA0380000000608010167519' },
    { id: 'E2', name: 'Expat Two', nationality: 'Expat', status: 'Active', startDate: '2026-01-01', salary: 6000, allowances: 1000, leaveBalance: 10 },
    { id: 'E3', name: 'Left Three', nationality: 'Saudi', status: 'Exited', startDate: '2018-01-01', salary: 9000, allowances: 0, leaveBalance: 0 },
  ];
  const docs = [{ id: 'D1', employeeId: 'E2', type: 'Iqama', number: '1', issueDate: '2025-01-01', expiryDate: '2026-12-01', qiwaAuthenticated: false }];
  const pack = buildCompliancePack('Qimma <Test>', emps, docs, [], '2026-12-24');
  assert.equal(pack.totals.headcount, 2, 'exited employee excluded');
  assert.equal(pack.totals.payroll, 12000 + 7000);
  assert.equal(pack.totals.wpsBankCaptured, 1);
  assert.equal(pack.totals.leaveLiability, Math.round(0) + (30 * 12000) / 30 + (10 * 7000) / 30);
  const expiries = pack.sections.find(x => x.title === 'Document expiries').rows;
  assert.equal(expiries.length, 1, 'iqama expired before the reference date is listed');
  const html = packToHtml(pack);
  assert.ok(html.includes('Saudi &lt;b&gt;One&lt;/b&gt;'), 'employee name is escaped');
  assert.ok(!html.includes('<b>One</b>'));
  assert.ok(html.includes('Qimma &lt;Test&gt;'));
});

check('Dry-run previews: nothing is submitted; missing or invalid IBANs block the WPS run', () => {
  const emps = [
    { id: 'E1', name: 'Good', nationality: 'Saudi', status: 'Active', startDate: '2020-01-01', salary: 8000, allowances: 0, bankIban: 'SA0380000000608010167519' },
    { id: 'E2', name: 'No bank', nationality: 'Expat', status: 'Active', startDate: '2021-01-01', salary: 5000, allowances: 0 },
    { id: 'E3', name: 'Bad bank', nationality: 'Expat', status: 'Active', startDate: '2021-01-01', salary: 5000, allowances: 0, bankIban: 'SA0380000000608010167518' },
  ];
  const wps = wpsPreview(emps, '2026-12');
  assert.equal(wps.submitted, false);
  assert.equal(wps.rows.length, 3);
  assert.equal(wps.blocking, 2);
  assert.match(wps.rows[1].issues[0], /missing/);
  assert.match(wps.rows[2].issues[0], /not a valid Saudi IBAN/);
  const gosi = gosiPreview(emps, '2026-12');
  assert.equal(gosi.submitted, false);
  assert.equal(gosi.blocking, 0);
});

check('Connectors: five named connectors; only environment variable names, never values', () => {
  assert.deepEqual(connectors.map(c => c.id), ['qiwa', 'gosi', 'mudad', 'muqeem', 'zatca']);
  for (const c of connectors) {
    for (const name of c.credentialEnv) assert.match(name, /^[A-Z][A-Z0-9_]*$/, `${c.id}: ${name} is a variable name`);
  }
  assert.equal(connectorState('qiwa'), 'not-configured');
  assert.equal(connectorState('gosi', { gosi: 'live' }), 'live');
});

check('Sign-in: passwords are hashed, verified, and sessions and limits behave', () => {
  const hash = hashPassword('correct-horse-99');
  assert.match(hash, /^scrypt\$/);
  assert.ok(!hash.includes('correct-horse-99'), 'plaintext is not stored');
  assert.equal(verifyPassword('correct-horse-99', hash), true);
  assert.equal(verifyPassword('correct-horse-98', hash), false);
  assert.notEqual(hashPassword('same-password-1'), hashPassword('same-password-1'), 'salted');
  assert.equal(validPassword('short'), false);
  assert.equal(validPassword('long-enough-pass'), true);
  assert.equal(validEmail('a@b.example'), true);
  assert.equal(validEmail('not-an-email'), false);
  const sessions = createSessions();
  const token = sessions.create({ email: 'a@b.example', role: 'Admin', name: 'A' });
  assert.equal(sessions.get(token).role, 'Admin');
  sessions.drop(token);
  assert.equal(sessions.get(token), null);
  const limiter = createLoginLimiter(2, 60000);
  assert.equal(limiter.allow('1.2.3.4'), true);
  assert.equal(limiter.allow('1.2.3.4'), true);
  assert.equal(limiter.allow('1.2.3.4'), false, 'third attempt in the window is refused');
  assert.equal(limiter.allow('5.6.7.8'), true, 'limits are per address');
});

// Payroll run: figures follow the statute rules used in ksa.ts.
const baseEmp = { id: 'E-1', personalId: '2000000001', name: 'Test Person', email: 'a@b.example', department: 'Ops', title: 'Analyst', location: 'Riyadh', status: 'Active', startDate: '2020-01-05', engagement: 3, performance: 3, leaveBalance: 21, nationality: 'Saudi', salary: 12000, allowances: 0, bankIban: 'SA0380000000608010167519' };
check('Payroll GOSI: Saudi legacy at SAR 12,000 = employee SAR 1,170 (9.75%), so net is SAR 10,830', () => {
  const p = computePayslip(baseEmp, undefined, false, '2026-10');
  assert.equal(p.gosiTrack, 'legacy');
  assert.equal(p.gosiEmployee, 1170);
  assert.equal(p.net, 10830);
  assert.deepEqual(p.blocking, []);
});
check('Payroll GOSI: expat pays no employee share; employer pays 2%', () => {
  const p = computePayslip({ ...baseEmp, nationality: 'Expat' }, undefined, false, '2026-10');
  assert.equal(p.gosiEmployee, 0);
  assert.equal(p.gosiEmployer, 240);
});
check('Payroll GOSI: a start on or after 3 July 2024 uses the new track (employee 10.75%)', () => {
  const p = computePayslip({ ...baseEmp, startDate: '2025-02-01' }, undefined, false, '2026-10');
  assert.equal(p.gosiTrack, 'new-2026');
  assert.equal(p.gosiEmployee, 1290);
});
check('Payroll overtime: rest-day 6 h at SAR 12,000 = SAR 450 (Art. 107); Ramadan 6 h = SAR 600', () => {
  assert.equal(computePayslip(baseEmp, { restDayOtHours: 6 }, false, '2026-10').restDayOt, 450);
  assert.equal(computePayslip(baseEmp, { restDayOtHours: 6 }, true, '2026-10').restDayOt, 600);
});
check('Payroll GOSI wage: overtime is excluded by default', () => {
  const p = computePayslip(baseEmp, { restDayOtHours: 6 }, false, '2026-10');
  assert.equal(p.gosiWage, 12000);
  assert.equal(p.gosiEmployee, 1170);
});
check('Payroll GOSI wage: overtime never enters the contributory wage, even with large overtime', () => {
  const p = computePayslip({ ...baseEmp, salary: 44000, allowances: 0 }, { restDayOtHours: 40 }, false, '2026-10');
  assert.equal(p.gosiWage, 44000);
  assert.equal(p.gosiEmployee, Math.round(44000 * 0.0975 * 100) / 100);
  assert.ok(p.overtime > 0);
});
check('Payroll fixed and variable pay add up to net pay', () => {
  const p = computePayslip(baseEmp, { restDayOtHours: 6, bonus: 500, unpaidDays: 2 }, false, '2026-10');
  assert.equal(Math.round((p.fixedPay + p.variablePay) * 100) / 100, p.net);
  assert.equal(p.variablePay, Math.round((p.overtime + p.bonus) * 100) / 100);
});
check('Payroll blocks a line with a missing or invalid Iqama or national ID', () => {
  assert.ok(computePayslip({ ...baseEmp, personalId: '' }, undefined, false, '2026-10').blocking.includes('Missing or invalid Iqama or national ID'));
  assert.ok(computePayslip({ ...baseEmp, personalId: '12345' }, undefined, false, '2026-10').blocking.includes('Missing or invalid Iqama or national ID'));
});
check('Payroll unpaid days: one thirtieth of the wage per day', () => {
  const p = computePayslip(baseEmp, { unpaidDays: 2 }, false, '2026-10');
  assert.equal(p.unpaidDeduction, 800);
  assert.equal(p.gross, 11200);
});
check('Payroll blocks the bank file for a missing or invalid IBAN and for negative net pay', () => {
  assert.ok(computePayslip({ ...baseEmp, bankIban: '' }, undefined, false, '2026-10').blocking.includes('Missing IBAN'));
  assert.ok(computePayslip({ ...baseEmp, bankIban: 'SA0000000000000000000000' }, undefined, false, '2026-10').blocking.includes('IBAN is not a valid Saudi IBAN'));
  assert.ok(computePayslip({ ...baseEmp, salary: 1000 }, { loanDeduction: 5000 }, false, '2026-10').blocking.includes('Net pay is negative'));
});
check('Payroll input is cleaned: no negatives, unpaid days capped at 30', () => {
  assert.deepEqual(cleanAdjustments({ bonus: -5, unpaidDays: 45, weekdayOtHours: 'x' }), { weekdayOtHours: 0, restDayOtHours: 0, unpaidDays: 30, bonus: 0, loanDeduction: 0, otherDeduction: 0 });
});
check('Payroll run: exited employees are left out; totals and bank rows match', () => {
  const emps = [baseEmp, { ...baseEmp, id: 'E-2', status: 'Exited', exitDate: '2026-09-01' }, { ...baseEmp, id: 'E-3', bankIban: '' }];
  const lines = buildRun(emps, { month: '2026-10', ramadan: false, adjustments: {} });
  assert.equal(lines.length, 2);
  const totals = runTotals(lines);
  assert.equal(totals.blocked, 1);
  assert.equal(totals.net, 10830 + 10830);
  assert.equal(payDate('2026-02'), '2026-02-28');
});
check('WPS: the default value-date format is YYYY-MM-DD (confirmed decision)', () => {
  assert.equal(WPS_CONFIG.valueDateFormat, 'YYYY-MM-DD');
});

check('WPS file (HRSD): tab-separated, header once, one row per ready employee, "-" end line', () => {
  const emps = [baseEmp, { ...baseEmp, id: 'E-2', personalId: '2000000002' }, { ...baseEmp, id: 'E-3', bankIban: '' }];
  const lines = buildRun(emps, { month: '2026-10', ramadan: false, adjustments: {} });
  const employer = { establishmentId: '1234567890', bankClientId: '0123456789', bankSarieId: 'RJHI', companyIban: 'SA7380000000608010000001' };
  assert.ok(wpsEmployerReady(employer));
  const file = buildWpsFile(lines, employer, '2026-10', new Date('2026-10-15T06:30:00Z'));
  assert.equal(file.count, 2, 'blocked line is left out');
  assert.equal(file.total, '21660,00');
  const rows = file.text.split('\r\n');
  assert.equal(rows.length, 5, 'header, two employee rows, end line, and the empty last split');
  assert.equal(rows[3], '-');
  assert.equal(rows[4], '');
  const head = rows[0].split('\t');
  assert.equal(head.length, 10);
  assert.deepEqual(head.slice(0, 6), ['RJHI', '0123456789', 'SA7380000000608010000001', 'SAR', '2026-10-31', '21660,00']);
  assert.equal(head[9], '1234567890');
  const cols = rows[1].split('\t');
  assert.equal(cols.length, 14);
  assert.equal(cols[0], '10830,00', 'net amount');
  assert.equal(cols[1], 'SA0380000000608010167519');
  assert.equal(cols[3], '80', 'SAMA bank code from the IBAN');
  assert.equal(cols[6], '12000,00', 'basic');
  assert.equal(cols[7], '0,00', 'housing (not split in the employee record)');
  assert.equal(cols[10], '2000000001', 'national ID or Iqama');
  // Net = basic + housing + other earnings - deductions, per row and in total
  const sum = rows.slice(1, 3).reduce((a, r) => { const c = r.split('\t'); const n = x => Number(x.replace(',', '.')); assert.equal(Math.round((n(c[6]) + n(c[7]) + n(c[8]) - n(c[9])) * 100) / 100, n(c[0])); return a + n(c[0]); }, 0);
  assert.equal(Math.round(sum * 100) / 100, 21660);
  assert.match(file.filename, /^WPS_1234567890_\d{14}\.txt$/);
  assert.ok(file.text.split('\r\n')[0].includes('\t'));
});
check('WPS file: blocked for a bad SARIE ID, bank client ID, company IBAN or establishment number', () => {
  assert.equal(wpsEmployerReady({ establishmentId: '1234567890', bankClientId: '0123456789', bankSarieId: 'RJ1', companyIban: 'SA7380000000608010000001' }), false);
  assert.equal(wpsEmployerReady({ establishmentId: '1234567890', bankClientId: '12345', bankSarieId: 'RJHI', companyIban: 'SA7380000000608010000001' }), false);
  assert.equal(wpsEmployerReady({ establishmentId: '1234567890', bankClientId: '0123456789', bankSarieId: 'RJHI', companyIban: 'SA0380000000608010000001' }), false);
  assert.equal(wpsEmployerReady({ establishmentId: 'X', bankClientId: '0123456789', bankSarieId: 'RJHI', companyIban: 'SA7380000000608010000001' }), false);
});
check('Payroll payslips: escape names and print one page per employee', () => {
  const lines = buildRun([{ ...baseEmp, name: '<b>Eve</b>' }], { month: '2026-10', ramadan: false, adjustments: {} });
  const html = payslipsHtml({ month: '2026-10' }, lines, 'Qimma Group');
  assert.ok(html.includes('&lt;b&gt;Eve&lt;/b&gt;'));
  assert.ok(!html.includes('<b>Eve</b>'));
  assert.equal((html.match(/class="slip"/g) ?? []).length, 1);
});

// Attendance: geofence, accuracy, duplicate sessions, outside-area reasons, Riyadh clock.
import { evaluateCheck, haversineMeters, riyadhClock } from '../server/attendance.mjs';
import { createAddressLookup } from '../server/addressLookup.mjs';
const ATT_SITE = { id: 'S1', name: 'Head office', address: 'Olaya Street, Riyadh', city: 'Riyadh', lat: 24.7136, lng: 46.6753, radiusM: 150 };
const ATT_NOW = new Date('2026-12-24T04:50:00Z'); // 07:50 Riyadh, before the 08:00 start
const attRun = (input, records = [], opts = {}) => evaluateCheck({ employeeId: 'EMP-1', input, sites: [ATT_SITE], rules: opts.rules ?? {}, records, now: opts.now ?? ATT_NOW, id: 'R' + records.length });
const attInside = { lat: 24.7137, lng: 46.6754, accuracy: 12 };
const attFar = { lat: 24.7600, lng: 46.7100, accuracy: 12 };
check('attendance: haversine is near 845 km Riyadh to Jeddah', () => {
  const d = haversineMeters(24.7136, 46.6753, 21.4858, 39.1925);
  assert.ok(d > 840000 && d < 850000, String(d));
});
check('attendance: Riyadh clock is UTC+3 with the correct date at midnight', () => {
  const c = riyadhClock(new Date('2026-12-23T22:30:00Z'));
  assert.equal(c.date, '2026-12-24'); assert.equal(c.minutes, 90); /* 01:30 Riyadh */
});
check('attendance: inside the radius, on time, is accepted', () => {
  const r = attRun({ action: 'in', ...attInside });
  assert.equal(r.ok, true); assert.equal(r.record.status, 'On time'); assert.equal(r.record.reason, '');
});
check('attendance: check-in after work start plus grace is Late', () => {
  const inGrace = attRun({ action: 'in', ...attInside }, [], { now: new Date('2026-12-24T05:05:00Z') /* 08:05, inside grace */ });
  assert.equal(inGrace.ok, true); assert.equal(inGrace.record.status, 'On time');
  const late = attRun({ action: 'in', ...attInside }, [], { now: new Date('2026-12-24T05:20:00Z') /* 08:20, after grace */ });
  assert.equal(late.record.status, 'Late');
});
check('attendance: poor device accuracy is refused', () => {
  const r = attRun({ action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 400 });
  assert.equal(r.ok, false); assert.equal(r.status, 400); assert.match(r.error, /not precise enough/);
});
check('attendance: missing accuracy is refused', () => {
  const r = attRun({ action: 'in', lat: 24.7137, lng: 46.6754 });
  assert.equal(r.ok, false);
});
check('attendance: a second check-in while open is refused (409)', () => {
  const first = attRun({ action: 'in', ...attInside });
  const second = attRun({ action: 'in', ...attInside }, [first.record]);
  assert.equal(second.ok, false); assert.equal(second.status, 409);
});
check('attendance: check-out without an open session is refused (409)', () => {
  const r = attRun({ action: 'out', ...attInside });
  assert.equal(r.ok, false); assert.equal(r.status, 409);
});
check('attendance: check-out after check-in is accepted', () => {
  const first = attRun({ action: 'in', ...attInside });
  const out = attRun({ action: 'out', ...attInside }, [first.record]);
  assert.equal(out.ok, true); assert.equal(out.record.status, 'Checked out');
});
check('attendance: outside the radius without a reason is refused and asks for one', () => {
  const r = attRun({ action: 'in', ...attFar });
  assert.equal(r.ok, false); assert.equal(r.requiresReason, true); assert.match(r.error, /Give a short reason/);
});
check('attendance: outside the radius with a reason is accepted and flagged', () => {
  const r = attRun({ action: 'in', ...attFar, reason: 'Client site visit' });
  assert.equal(r.ok, true); assert.match(r.record.status, /outside area \(flagged\)/); assert.equal(r.record.reason, 'Client site visit');
});
check('attendance: a reason shorter than 5 characters is not enough', () => {
  const r = attRun({ action: 'in', ...attFar, reason: 'ok' });
  assert.equal(r.ok, false);
});
check('attendance: outside-area reasons are refused when the rule is off', () => {
  const r = attRun({ action: 'in', ...attFar, reason: 'Client site visit' }, [], { rules: { allowOutsideWithReason: false } });
  assert.equal(r.ok, false); assert.equal(r.requiresReason, false);
});
check('attendance: a different employee open session does not block this one', () => {
  const other = { id: 'X', employeeId: 'EMP-2', date: '2026-12-24', type: 'in', at: ATT_NOW.toISOString() };
  const r = attRun({ action: 'in', ...attInside }, [other]);
  assert.equal(r.ok, true);
});
check('attendance: no sites set up is refused with a clear message', () => {
  const r = evaluateCheck({ employeeId: 'EMP-1', input: { action: 'in', ...attInside }, sites: [], rules: {}, records: [], now: ATT_NOW, id: 'R' });
  assert.equal(r.ok, false); assert.match(r.error, /No check-in location/);
});
check('attendance: an invalid action is refused', () => {
  const r = attRun({ action: 'lunch', ...attInside });
  assert.equal(r.ok, false); assert.equal(r.status, 400);
});

// Sites: anywhere in Saudi Arabia, with an address and a city. Client and server share the same rule.
import { cleanSites, inSaudiArabia as serverInSaudi } from '../server/attendance.mjs';
import { SAUDI_CITIES, inSaudiArabia as clientInSaudi } from '../src/lib/saudiPlaces.ts';
check('sites: every Saudi city centre is inside Saudi Arabia (client and server agree)', () => {
  for (const c of SAUDI_CITIES) {
    assert.equal(clientInSaudi(c.lat, c.lng), true, c.name);
    assert.equal(serverInSaudi(c.lat, c.lng), true, c.name);
  }
});
check('sites: places outside Saudi Arabia are refused (UAE, Qatar, Bahrain, Kuwait, Oman)', () => {
  const outside = [['Dubai', 25.2048, 55.2708], ['Doha', 25.2854, 51.531], ['Manama', 26.2285, 50.586], ['Kuwait City', 29.3759, 47.9774], ['Muscat', 23.588, 58.3829]];
  for (const [name, lat, lng] of outside) {
    assert.equal(clientInSaudi(lat, lng), false, name);
    assert.equal(serverInSaudi(lat, lng), false, name);
  }
});
check('sites: client and server give the same answer on a grid of points', () => {
  for (let lat = 14; lat <= 34; lat += 0.25) for (let lng = 33; lng <= 58; lng += 0.25) {
    assert.equal(clientInSaudi(lat, lng), serverInSaudi(lat, lng), `${lat},${lng}`);
  }
});
check('sites: a site needs a name and coordinates inside Saudi Arabia; address and city are optional', () => {
  const base = { id: 'S', name: 'Branch', address: 'King Fahd Road', city: 'Tabuk', lat: 28.3838, lng: 36.555, radiusM: 150 };
  const kept = cleanSites([base, { ...base, id: 'N', address: '' }, { ...base, id: 'C', city: '' }, { ...base, id: 'D', lat: 25.2048, lng: 55.2708 }, { ...base, id: 'E', name: '' }]);
  assert.deepEqual(kept.map(s => s.id), ['S', 'N', 'C']);
  assert.equal(kept[0].address, 'King Fahd Road'); assert.equal(kept[0].city, 'Tabuk');
  assert.equal(kept[1].address, '');
});
check('sites: shift times are kept per site when valid, and empty (company hours) when not', () => {
  const base = { id: 'S', name: 'Branch', lat: 28.3838, lng: 36.555 };
  const [a, b, c] = cleanSites([{ ...base, workStart: '09:00', workEnd: '18:00' }, { ...base, id: 'B', workStart: '9am', workEnd: '18:00' }, { ...base, id: 'C' }]);
  assert.equal(a.workStart, '09:00'); assert.equal(a.workEnd, '18:00');
  assert.equal(b.workStart, null); assert.equal(b.workEnd, '18:00');
  assert.equal(c.workStart, null); assert.equal(c.workEnd, null);
  assert.equal(c.radiusM, 150);
});
check('sites: a site with its own shift judges lateness against that shift, not the company hours', () => {
  const at0830 = new Date('2026-12-24T05:30:00Z'); // 08:30 Riyadh
  const inside = { action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 12 };
  const company = evaluateCheck({ employeeId: 'EMP-1', input: inside, sites: [ATT_SITE], rules: {}, records: [], now: at0830, id: 'L1' });
  const ownShift = evaluateCheck({ employeeId: 'EMP-1', input: inside, sites: [{ ...ATT_SITE, workStart: '09:00', workEnd: '18:00' }], rules: {}, records: [], now: at0830, id: 'L2' });
  assert.equal(company.record.status, 'Late');
  assert.equal(ownShift.record.status, 'On time');
});
const lookupResults = {
  manual: await createAddressLookup({}).search('jeddah'),
  sample: await createAddressLookup({ NATIONAL_ADDRESS_API_KEY: 'mock' }).search('jed'),
  sampleEmpty: await createAddressLookup({ NATIONAL_ADDRESS_API_KEY: 'mock' }).search(''),
  live: await createAddressLookup({ NATIONAL_ADDRESS_API_KEY: 'live-key-not-built' }).search('jeddah'),
};
check('address lookup: with no key the app reports manual entry and returns no results', () => {
  assert.equal(lookupResults.manual.mode, 'manual'); assert.deepEqual(lookupResults.manual.results, []); assert.match(lookupResults.manual.notice, /by hand/);
});
check('address lookup: the mock key returns clearly labelled sample results only', () => {
  assert.equal(lookupResults.sample.mode, 'sample'); assert.equal(lookupResults.sample.results.length, 1);
  assert.equal(lookupResults.sample.results[0].city, 'Jeddah'); assert.match(lookupResults.sample.results[0].title, /^Sample:/);
  assert.deepEqual(lookupResults.sampleEmpty.results, []);
});
check('address lookup: a real key with no live adapter yet falls back to manual, never fake results', () => {
  assert.equal(lookupResults.live.mode, 'manual'); assert.deepEqual(lookupResults.live.results, []); assert.match(lookupResults.live.notice, /not connected/);
});
check('sites: a check-in at a Tabuk site is accepted even when Riyadh is also set up', () => {
  const sites = [
    { id: 'RUH', name: 'Riyadh office', address: 'Olaya', city: 'Riyadh', lat: 24.7136, lng: 46.6753, radiusM: 150 },
    { id: 'TUB', name: 'Tabuk depot', address: 'Industrial area', city: 'Tabuk', lat: 28.3838, lng: 36.555, radiusM: 200 },
  ];
  const r = evaluateCheck({ employeeId: 'EMP-9', input: { action: 'in', lat: 28.3840, lng: 36.5552, accuracy: 10 }, sites, rules: {}, records: [], now: new Date('2026-12-24T04:50:00Z'), id: 'T1' });
  assert.equal(r.ok, true); assert.equal(r.record.siteId, 'TUB');
});

// Map: projection round-trip, outline inside the map, every city on the map.
import { toXY as mapToXY, fromXY as mapFromXY, countryPath, MAP_BOUNDS as MB, MAP_WIDTH as MW, MAP_HEIGHT as MH, pointInMapBounds } from '../src/lib/saudiMap.ts';
import { GEO_RINGS } from '../src/lib/saudiGeoData.ts';
check('map: a click converts to coordinates and back to the same spot', () => {
  for (const [lat, lng] of [[24.7136, 46.6753], [28.3838, 36.555], [17.4924, 44.1277], [26.4207, 50.0888]]) {
    const { x, y } = mapToXY(lat, lng);
    const back = mapFromXY(x, y);
    assert.ok(Math.abs(back.lat - lat) < 0.0001 && Math.abs(back.lng - lng) < 0.0001, `${lat},${lng}`);
  }
});
check('map: the outline lies inside the map area and every Saudi city is on the map', () => {
  const saudiPoints = GEO_RINGS.SA.flatMap(polygon => polygon.flat());
  assert.ok(saudiPoints.length > 100, 'Saudi coastline data is present');
  for (const [lat, lng] of saudiPoints) assert.equal(pointInMapBounds(lat, lng), true, `${lat},${lng}`);
  assert.ok(countryPath('SA').startsWith('M'), 'Saudi path is drawn');
  const centre = mapToXY(24.5, 45);
  assert.ok(centre.x > 0 && centre.x < MW && centre.y > 0 && centre.y < MH, 'Saudi centre sits inside the frame');
  for (const c of SAUDI_CITIES) assert.equal(pointInMapBounds(c.lat, c.lng), true, c.name);
  assert.ok(MB.minLat < MB.maxLat && MB.minLng < MB.maxLng);
});
check('map: a point clicked in the Gulf or outside the map is not accepted', () => {
  assert.equal(pointInMapBounds(10, 50), false);
  assert.equal(pointInMapBounds(25, 60), false);
});

check('attendance: check-out is allowed when no sites are set, and is flagged', () => {
  const first = attRun({ action: 'in', ...attInside });
  const out = evaluateCheck({ employeeId: 'EMP-1', input: { action: 'out', ...attFar }, sites: [], rules: {}, records: [first.record], now: ATT_NOW, id: 'R9' });
  assert.equal(out.ok, true); assert.match(out.record.status, /no site set \(flagged\)/); assert.equal(out.record.siteId, '');
});
check('attendance: check-in is still refused when no sites are set', () => {
  const r = evaluateCheck({ employeeId: 'EMP-1', input: { action: 'in', ...attInside }, sites: [], rules: {}, records: [], now: ATT_NOW, id: 'R8' });
  assert.equal(r.ok, false);
});

// Location trust: flags on suspicious punches. They are kept and marked for review, not silently trusted.
const TRUST_SITE = { id: 'S1', name: 'Head office', address: 'Olaya Street, Riyadh', city: 'Riyadh', lat: 24.7136, lng: 46.6753, radiusM: 150 };
const trustRun = (input, records, now, extra = {}) => evaluateCheck({ employeeId: 'EMP-1', input, sites: [TRUST_SITE], rules: {}, records, now, id: 'T' + (records?.length ?? 0), ...extra });
check('trust: a clean punch has no flags and no review is needed', () => {
  const r = trustRun({ action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 10 }, [], ATT_NOW, { deviceId: 'dev-a', ip: '10.0.0.1' });
  assert.equal(r.ok, true); assert.deepEqual(r.record.flags, []); assert.equal(r.record.review, 'none');
  assert.equal(r.record.deviceId, 'dev-a'); assert.equal(r.record.ip, '10.0.0.1');
});
check('trust: weak GPS (accuracy above 25 m) is accepted but flagged for review', () => {
  const r = trustRun({ action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 40 }, [], ATT_NOW);
  assert.equal(r.ok, true); assert.ok(r.record.flags.includes('weak-gps')); assert.equal(r.record.review, 'pending');
  assert.match(r.record.status, /\(needs review\)$/);
});
check('trust: a new device since the last punch is flagged', () => {
  const prev = { id: 'P', employeeId: 'EMP-1', date: '2026-12-24', type: 'out', at: new Date(ATT_NOW.getTime() - 3600000).toISOString(), lat: 24.7137, lng: 46.6754, deviceId: 'dev-a', status: 'Checked out' };
  const r = trustRun({ action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 10 }, [prev], ATT_NOW, { deviceId: 'dev-b' });
  assert.ok(r.record.flags.includes('new-device'));
});
check('trust: an IP change within 30 minutes is flagged; after 30 minutes it is not', () => {
  const prev = { id: 'P', employeeId: 'EMP-1', date: '2026-12-24', type: 'out', at: new Date(ATT_NOW.getTime() - 10 * 60000).toISOString(), lat: 24.7137, lng: 46.6754, ip: '10.0.0.1', status: 'Checked out' };
  const soon = trustRun({ action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 10 }, [prev], ATT_NOW, { ip: '10.9.9.9' });
  assert.ok(soon.record.flags.includes('ip-changed'));
  const late = { ...prev, at: new Date(ATT_NOW.getTime() - 60 * 60000).toISOString() };
  const after = trustRun({ action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 10 }, [late], ATT_NOW, { ip: '10.9.9.9' });
  assert.ok(!after.record.flags.includes('ip-changed'));
});
check('trust: a jump of 300 km in 20 minutes is flagged as impossible travel', () => {
  // Riyadh to Tabuk is about 1,000 km; 20 minutes earlier at Riyadh.
  const prev = { id: 'P', employeeId: 'EMP-1', date: '2026-12-24', type: 'out', at: new Date(ATT_NOW.getTime() - 20 * 60000).toISOString(), lat: 24.7136, lng: 46.6753, status: 'Checked out' };
  const sites = [TRUST_SITE, { id: 'TUB', name: 'Tabuk', address: 'Industrial area', city: 'Tabuk', lat: 28.3838, lng: 36.555, radiusM: 500 }];
  const r = evaluateCheck({ employeeId: 'EMP-1', input: { action: 'in', lat: 28.3838, lng: 36.555, accuracy: 10 }, sites, rules: {}, records: [prev], now: ATT_NOW, id: 'TRAVEL' });
  assert.equal(r.ok, true); assert.ok(r.record.flags.includes('impossible-travel'));
});
check('trust: a normal drive between two sites over hours is not flagged', () => {
  const prev = { id: 'P', employeeId: 'EMP-1', date: '2026-12-24', type: 'out', at: new Date(ATT_NOW.getTime() - 8 * 3600000).toISOString(), lat: 24.7136, lng: 46.6753, status: 'Checked out' };
  const r = trustRun({ action: 'in', lat: 24.7137, lng: 46.6754, accuracy: 10 }, [prev], ATT_NOW);
  assert.ok(!r.record.flags.includes('impossible-travel'));
});

// Attendance log: raw punches separate from the shared state, summaries for payroll, archiving by retention.
import { createAttendanceLog, summarizeDay } from '../server/attendance-log.mjs';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as pathJoin } from 'node:path';
check('attendance log: a day summary pairs check-ins with check-outs and counts flags', () => {
  const day = [
    { id: 'a', employeeId: 'E1', date: '2026-11-02', type: 'in', at: '2026-11-02T05:00:00.000Z', status: 'Late', review: 'none' },
    { id: 'b', employeeId: 'E1', date: '2026-11-02', type: 'out', at: '2026-11-02T13:30:00.000Z', status: 'Checked out', review: 'pending' },
  ];
  const s = summarizeDay(day);
  assert.equal(s.minutesWorked, 510); assert.equal(s.sessions, 1); assert.equal(s.lateCount, 1); assert.equal(s.flagged, 1); assert.equal(s.openSession, false);
});
check('attendance log: punches are stored with sequence numbers, paged, and summarised per day', () => {
  const dir = mkdtempSync(pathJoin(tmpdir(), 'alog-unit-'));
  try {
    const log = createAttendanceLog({ dir, retentionDays: 365 });
    const a = log.append({ id: 'x1', employeeId: 'E1', date: '2026-11-02', type: 'in', at: '2026-11-02T05:00:00.000Z', status: 'On time', review: 'none' });
    log.append({ id: 'x2', employeeId: 'E1', date: '2026-11-02', type: 'out', at: '2026-11-02T13:00:00.000Z', status: 'Checked out', review: 'none' });
    assert.equal(a.seq, 1);
    const page = log.page({ afterSeq: 1, limit: 10 });
    assert.deepEqual(page.records.map(r => r.id), ['x2']);
    assert.equal(log.summaries('2026-11')[0].minutesWorked, 480);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
check('attendance log: only pending punches can be reviewed; decisions are kept', () => {
  const dir = mkdtempSync(pathJoin(tmpdir(), 'alog-unit-'));
  try {
    const log = createAttendanceLog({ dir, retentionDays: 365 });
    log.append({ id: 'f1', employeeId: 'E1', date: '2026-11-02', type: 'in', at: '2026-11-02T05:00:00.000Z', status: 'On time (needs review)', review: 'pending' });
    const done = log.setReview('f1', { review: 'approved', note: 'Client visit confirmed', reviewer: 'HR' });
    assert.equal(done.review, 'approved'); assert.equal(done.reviewedBy, 'HR');
    assert.equal(log.setReview('f1', { review: 'rejected' }), null);
    assert.equal(log.summaries('2026-11')[0].flagged, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
check('attendance log: archiving moves old raw punches out and keeps their summaries', () => {
  const dir = mkdtempSync(pathJoin(tmpdir(), 'alog-unit-'));
  try {
    const log = createAttendanceLog({ dir, retentionDays: 30 });
    log.append({ id: 'o1', employeeId: 'E1', date: '2026-01-05', type: 'in', at: '2026-01-05T05:00:00.000Z', status: 'On time', review: 'none' });
    log.append({ id: 'n1', employeeId: 'E1', date: '2026-12-20', type: 'in', at: '2026-12-20T05:00:00.000Z', status: 'On time', review: 'none' });
    const moved = log.archiveOld('2026-12-24');
    assert.equal(moved, 1);
    assert.deepEqual(log.latest(10).records.map(r => r.id), ['n1']);
    assert.equal(log.summaries('2026-01').length, 1, 'summary kept after archive');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Runtime settings: the content policy stays strict; the map tile host is added only when configured.
import { buildCsp, tileOrigin, zatcaMode } from '../server/config.mjs';
check('config: the content policy has no inline styles or scripts', () => {
  const csp = buildCsp({});
  assert.match(csp, /style-src 'self'(;|$)/); assert.match(csp, /script-src 'self'(;|$)/);
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp));
});
check('config: the map tile host is allowed in img-src only when configured', () => {
  assert.ok(!buildCsp({}).includes('tiles.example.com'));
  const csp = buildCsp({ MAP_TILE_URL: 'https://tiles.example.com/{z}/{x}/{y}.png' });
  assert.match(csp, /img-src 'self' data: https:\/\/tiles\.example\.com/);
});
check('config: a tile URL without https is refused', () => {
  assert.equal(tileOrigin('http://tiles.example.com/{z}/{x}/{y}.png'), null);
  assert.equal(tileOrigin('not a url'), null);
  assert.equal(tileOrigin(''), null);
});
check('config: ZATCA is off unless a known mode is set', () => {
  assert.equal(zatcaMode({}), 'off'); assert.equal(zatcaMode({ ARCADA_ZATCA_MODE: 'SANDBOX' }), 'sandbox'); assert.equal(zatcaMode({ ARCADA_ZATCA_MODE: 'whatever' }), 'off');
});

// Worker reassignment: split at the effective date, Riyadh dates, batch, scheduled and backdated transfers, decision
// conflicts, validation, timeline, and historical timesheet isolation.
import { addDays, rowActiveOn, checkTransferInput, planTransfer, applyTransfer, syncPeopleToToday, timelineFor, todayRiyadh } from '../server/assignments.mjs';
import { effectiveHistory as effHist, isAssignedOn as assignedOn, timesheetRows as tsRows } from '../server/vendor.mjs';
const TODAY = '2026-12-24';
const CLIENTS = [
  { id: 'CLI-1001', name: 'Gulf Logistics Co.', sites: [{ id: 'SITE-RUH-1', name: 'Riyadh warehouse' }, { id: 'SITE-JED-1', name: 'Jeddah hub' }] },
  { id: 'CLI-1002', name: 'Eastern Hospitality Group', sites: [{ id: 'SITE-DMM-1', name: 'Dammam hotel' }] },
];
const PEOPLE = [
  { id: 'EMP-1002', name: 'Jonas', status: 'Active', clientId: 'CLI-1001', siteId: 'SITE-JED-1' },
  { id: 'EMP-1003', name: 'Amal', status: 'Active', clientId: 'CLI-1002', siteId: 'SITE-DMM-1' },
  { id: 'EMP-1009', name: 'Left', status: 'Exited', clientId: '', siteId: '' },
];
const valueFor = (body) => { const r = checkTransferInput(body, { clients: CLIENTS, today: TODAY }); if (!r.ok) throw new Error(r.error); return r.value; };
const base = { employeeIds: ['EMP-1002'], clientId: 'CLI-1002', siteId: 'SITE-DMM-1', effectiveDate: '2026-12-20', reason: 'Client request for Dammam cover' };

check('transfer: Riyadh calendar date rolls over at 21:00 UTC and day arithmetic crosses months and leap days', () => {
  assert.equal(todayRiyadh(new Date('2026-12-24T20:59:00Z')), '2026-12-24');
  assert.equal(todayRiyadh(new Date('2026-12-24T21:00:00Z')), '2026-12-25');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

check('transfer: the old period ends the day before the effective date and the new one starts on it', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor(base);
  const plan = planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY });
  assert.equal(plan[0].status, 'change');
  assert.equal(plan[0].closesOn, '2026-12-19');
  assert.equal(plan[0].opensOn, '2026-12-20');
  const next = applyTransfer({ history, plan, value, at: '2026-12-24T08:00:00Z', by: 'Manager' });
  assert.equal(assignedOn(next, 'EMP-1002', 'CLI-1001', '2026-12-19'), true, 'old client keeps the day before');
  assert.equal(assignedOn(next, 'EMP-1002', 'CLI-1002', '2026-12-19'), false);
  assert.equal(assignedOn(next, 'EMP-1002', 'CLI-1001', '2026-12-20'), false, 'old client loses the effective day');
  assert.equal(assignedOn(next, 'EMP-1002', 'CLI-1002', '2026-12-20'), true, 'new client has the effective day');
  const row = next.find(a => a.clientId === 'CLI-1002' && a.employeeId === 'EMP-1002');
  assert.equal(row.by, 'Manager'); assert.equal(row.reason, 'Client request for Dammam cover');
});

check('transfer: batch moves only the workers that change; a worker already there is unchanged', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor({ ...base, employeeIds: ['EMP-1002', 'EMP-1003'], clientId: 'CLI-1002', siteId: 'SITE-DMM-1' });
  const plan = planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY });
  assert.deepEqual(plan.map(r => r.status), ['change', 'unchanged']);
  assert.equal(plan[1].code, 'already_assigned');
  const next = applyTransfer({ history, plan, value, at: 'x', by: 'Manager' });
  assert.equal(next.filter(a => a.employeeId === 'EMP-1003').length, history.filter(a => a.employeeId === 'EMP-1003').length, 'unchanged worker is not rewritten');
});

check('transfer: a scheduled future transfer changes people only when its date arrives', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor({ ...base, effectiveDate: '2027-01-05' });
  const plan = planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY });
  assert.equal(plan[0].scheduled, true);
  const next = applyTransfer({ history, plan, value, at: 'x', by: 'Manager' });
  assert.equal(syncPeopleToToday(PEOPLE, next, TODAY).changed, false, 'today still belongs to Gulf');
  const onDay = syncPeopleToToday(PEOPLE, next, '2027-01-05');
  assert.equal(onDay.people.find(p => p.id === 'EMP-1002').clientId, 'CLI-1002');
  assert.equal(onDay.people.find(p => p.id === 'EMP-1002').siteId, 'SITE-DMM-1');
});

check('transfer: a backdated transfer is allowed when no decision exists on or after the date, and refused when one does', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor({ ...base, effectiveDate: '2026-12-20' });
  const clear = planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY });
  assert.equal(clear[0].status, 'change'); assert.equal(clear[0].backdated, true);
  const decided = { 'EMP-1002|2026-12-22': { employeeId: 'EMP-1002', date: '2026-12-22', clientId: 'CLI-1001', status: 'approved' } };
  const blocked = planTransfer({ people: PEOPLE, history, decisions: decided, value, today: TODAY });
  assert.equal(blocked[0].status, 'blocked');
  assert.equal(blocked[0].code, 'decisions_exist');
  assert.deepEqual(blocked[0].conflicts.map(c => c.date), ['2026-12-22']);
  const earlier = { 'EMP-1002|2026-12-18': { employeeId: 'EMP-1002', date: '2026-12-18', clientId: 'CLI-1001', status: 'approved' } };
  assert.equal(planTransfer({ people: PEOPLE, history, decisions: earlier, value, today: TODAY })[0].status, 'change', 'decisions before the date are not touched');
});

check('transfer: exited and unknown workers are blocked; validation refuses bad input with a code', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor({ ...base, employeeIds: ['EMP-1009', 'EMP-9999'] });
  const plan = planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY });
  assert.deepEqual(plan.map(r => r.code), ['worker_exited', 'unknown_worker']);
  const codes = b => checkTransferInput(b, { clients: CLIENTS, today: TODAY }).code;
  assert.equal(codes({ ...base, employeeIds: [] }), 'no_workers');
  assert.equal(codes({ ...base, clientId: 'CLI-9999' }), 'unknown_client');
  assert.equal(codes({ ...base, siteId: 'SITE-JED-1' }), 'unknown_site', 'a site must belong to the chosen client');
  assert.equal(codes({ ...base, effectiveDate: '2026-02-30' }), 'bad_date');
  assert.equal(codes({ ...base, effectiveDate: addDays(TODAY, -40) }), 'date_too_early');
  assert.equal(codes({ ...base, effectiveDate: addDays(TODAY, 400) }), 'date_too_late');
  assert.equal(codes({ ...base, reason: 'no' }), 'reason_short');
  assert.equal(codes({ ...base, rate: -5 }), 'bad_rate');
  assert.equal(codes({ ...base, shiftStart: '08:00' }), 'bad_shift', 'both shift times or none');
  assert.equal(checkTransferInput({ ...base, effectiveDate: undefined }, { clients: CLIENTS, today: TODAY }).value.effective, TODAY, 'defaults to today');
});

check('transfer: the timeline is inclusive, labels past, current and upcoming periods, and is empty for unknown workers', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor({ ...base, effectiveDate: '2027-01-05', rate: 120, shiftStart: '07:00', shiftEnd: '15:00' });
  const plan = planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY });
  const next = applyTransfer({ history, plan, value, at: 'x', by: 'Manager' });
  const tl = timelineFor(next, 'EMP-1002', TODAY, CLIENTS);
  assert.deepEqual(tl.map(t => t.status), ['current', 'upcoming']);
  assert.equal(tl[0].from, null, 'implicit start is shown as no date');
  assert.equal(tl[0].to, '2027-01-04', 'the last day of Gulf is the day before the effective date');
  assert.equal(tl[1].from, '2027-01-05');
  assert.equal(tl[1].rate, 120); assert.equal(tl[1].siteName, 'Dammam hotel');
  assert.deepEqual(timelineFor(next, 'EMP-1002', '2027-02-01', CLIENTS).map(t => t.status), ['past', 'current']);
});

check('transfer: a worker already at the target with no scheduled changes is unchanged, and rows that end the day before do not count', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor({ ...base, employeeIds: ['EMP-1003'], clientId: 'CLI-1002', siteId: 'SITE-DMM-1', effectiveDate: TODAY });
  assert.equal(planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY })[0].status, 'unchanged');
  assert.equal(rowActiveOn(history, 'EMP-1002', '2026-12-23').clientId, 'CLI-1001');
});

check('transfer: historical timesheets stay with the client that was responsible on each day', () => {
  const history = effHist([], PEOPLE);
  const value = valueFor(base);
  const plan = planTransfer({ people: PEOPLE, history, decisions: {}, value, today: TODAY });
  const next = applyTransfer({ history, plan, value, at: 'x', by: 'Manager' });
  const records = [
    { employeeId: 'EMP-1002', date: '2026-12-19', type: 'in', at: '2026-12-19T05:00:00Z', status: 'On time' },
    { employeeId: 'EMP-1002', date: '2026-12-19', type: 'out', at: '2026-12-19T14:00:00Z', status: 'On time' },
    { employeeId: 'EMP-1002', date: '2026-12-21', type: 'in', at: '2026-12-21T05:00:00Z', status: 'On time' },
    { employeeId: 'EMP-1002', date: '2026-12-21', type: 'out', at: '2026-12-21T14:00:00Z', status: 'On time' },
  ];
  const recordsFor = id => records.filter(r => r.employeeId === id);
  const worker = { id: 'EMP-1002', name: 'Jonas', siteName: 'x' };
  const gulf = tsRows({ workers: [worker], month: '2026-12', recordsFor, decisions: {}, clientId: 'CLI-1001', history: next });
  const eastern = tsRows({ workers: [worker], month: '2026-12', recordsFor, decisions: {}, clientId: 'CLI-1002', history: next });
  assert.deepEqual(gulf.map(r => r.date), ['2026-12-19'], 'Gulf keeps its day, and does not see the day after the move');
  assert.deepEqual(eastern.map(r => r.date), ['2026-12-21'], 'Eastern sees only days from the move onward');
});

// User accounts are saved through a temporary file, so users.json is never left half-written.
import { createUserStore as createAtomicStore } from '../server/auth.mjs';
check('users.json: saved through a temporary file that is renamed into place, with no leftover .tmp', () => {
  const dir = mkdtempSync(pathJoin(tmpdir(), 'arc-users-'));
  try {
    const file = pathJoin(dir, 'users.json');
    const store = createAtomicStore(file);
    store.add({ email: 'atomic@test.example', name: 'Atomic', role: 'Viewer', passwordHash: 'scrypt$x$y' });
    store.add({ email: 'second@test.example', name: 'Second', role: 'Viewer', passwordHash: 'scrypt$x$y' });
    assert.equal(existsSync(`${file}.tmp`), false);
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    assert.deepEqual(saved.map(u => u.email), ['atomic@test.example', 'second@test.example']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Test accounts: created on start in dev and staging, repaired when changed, never created in production.
import { ensureTestAccounts, TEST_ACCOUNTS } from '../server/test-accounts.mjs';
import { createUserStore } from '../server/auth.mjs';
const acctDir = mkdtempSync(pathJoin(tmpdir(), 'arc-acct-'));
const quiet = { log: () => {}, error: () => {} };
const TEST_PW = 'test-password-12345';
check('test accounts: nothing is created unless ARCADA_TEST_ACCOUNTS=1', () => {
  const store = createUserStore(pathJoin(acctDir, 'off.json'));
  assert.equal(ensureTestAccounts(store, { ARCADA_TEST_PASSWORD: TEST_PW }, quiet).status, 'off');
  assert.equal(store.count(), 0);
});
check('test accounts: refused when ARCADA_DEMO_DATA=0 (production), even if the flag is set', () => {
  const store = createUserStore(pathJoin(acctDir, 'prod.json'));
  const r = ensureTestAccounts(store, { ARCADA_TEST_ACCOUNTS: '1', ARCADA_DEMO_DATA: '0', ARCADA_TEST_PASSWORD: TEST_PW }, quiet);
  assert.equal(r.status, 'refused-production'); assert.equal(store.count(), 0);
});
check('test accounts: nothing is created without a password of 12+ characters', () => {
  const store = createUserStore(pathJoin(acctDir, 'nopw.json'));
  assert.equal(ensureTestAccounts(store, { ARCADA_TEST_ACCOUNTS: '1' }, quiet).status, 'no-password');
  assert.equal(ensureTestAccounts(store, { ARCADA_TEST_ACCOUNTS: '1', ARCADA_TEST_PASSWORD: 'short' }, quiet).status, 'no-password');
  assert.equal(store.count(), 0);
});
check('test accounts: all roles are created, the employee is linked, and the password is hashed', () => {
  const store = createUserStore(pathJoin(acctDir, 'make.json'));
  const r = ensureTestAccounts(store, { ARCADA_TEST_ACCOUNTS: '1', ARCADA_TEST_PASSWORD: TEST_PW }, quiet);
  assert.equal(r.status, 'ok'); assert.equal(r.created.length, TEST_ACCOUNTS.length);
  assert.deepEqual(new Set(TEST_ACCOUNTS.map(a => a.role)), new Set(['Admin', 'Manager', 'Finance', 'Viewer', 'Employee', 'Vendor']));
  assert.equal(store.find('test.vendor@arcada.example').clientId, 'CLI-1001');
  const emp = store.find('test.employee@arcada.example');
  assert.equal(emp.employeeId, 'EMP-1001');
  assert.equal(store.find('test.admin@arcada.example').employeeId, undefined);
  assert.equal(verifyPassword(TEST_PW, emp.passwordHash), true);
  assert.notEqual(emp.passwordHash, TEST_PW);
});
check('test accounts: a second start creates nothing, keeps a changed password, and repairs role and link', () => {
  const store = createUserStore(pathJoin(acctDir, 'repair.json'));
  const env = { ARCADA_TEST_ACCOUNTS: '1', ARCADA_TEST_PASSWORD: TEST_PW };
  ensureTestAccounts(store, env, quiet);
  store.update('test.admin@arcada.example', { passwordHash: 'changed-by-hand' });
  store.update('test.employee@arcada.example', { role: 'Viewer', employeeId: undefined });
  const r = ensureTestAccounts(store, env, quiet);
  assert.equal(r.created.length, 0);
  assert.deepEqual(r.repaired, ['test.employee@arcada.example']);
  assert.equal(store.find('test.admin@arcada.example').passwordHash, 'changed-by-hand');
  assert.equal(store.find('test.employee@arcada.example').role, 'Employee');
  assert.equal(store.find('test.employee@arcada.example').employeeId, 'EMP-1001');
});

// --- Multi-key saves (server/state-batch.mjs) ---
check('batch: two keys change together and both revisions move', () => {
  const state = { a: 1, b: 2, __revisions: { a: 4 } };
  const next = withValues(state, [['a', 10], ['b', 20]]);
  assert.equal(next.a, 10);
  assert.equal(next.b, 20);
  assert.equal(next.__revisions.a, 5);
  assert.equal(next.__revisions.b, 1);
});
check('batch: the input state is never changed, so a failed batch leaves nothing behind', () => {
  const state = { a: 1, __revisions: { a: 1 } };
  withValues(state, [['a', 2], ['b', 3]]);
  assert.equal(state.a, 1);
  assert.equal(state.__revisions.a, 1);
  assert.equal(state.b, undefined);
});

console.log(results.join('\n'));
console.log(`\n${results.filter(r => r.startsWith('PASS')).length} of ${results.length} unit checks passed.`);
