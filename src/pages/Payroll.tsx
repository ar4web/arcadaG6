import { useState } from 'react';
import { CalendarDays, Check, Download, FileText, LockKeyhole, Wallet } from 'lucide-react';
import { Badge, CardHeader, EmptyState } from '../components/UI';
import { buildWpsFile, wpsEmployerReady, type WpsEmployer } from '../lib/wpsFile.ts';
import { COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS, WORKSPACE_KEY, DEFAULT_WORKSPACE } from '../lib/company';
type WpsEmployerSettings = { establishmentId?: string; bankClientId?: string; bankSarieId?: string; companyIban?: string };
import { newId, seedEmployees, migrateEmployees, type Employee, type Role } from '../lib/data';
import { useStoredState } from '../lib/store';
import { t } from '../lib/i18n';
import { sar } from '../lib/ksa';
import { buildRun, cleanAdjustments, noAdjustments, payslipsHtml, runTotals, payDate, type Adjustments, type Payslip, type PayrollRun } from '../lib/payroll.ts';

type Field = keyof Adjustments;
const inputs: Array<[Field, string]> = [
  ['weekdayOtHours', 'Overtime, weekday hours'],
  ['restDayOtHours', 'Overtime, rest-day hours'],
  ['unpaidDays', 'Unpaid days'],
  ['bonus', 'Bonus (riyals)'],
  ['loanDeduction', 'Loan repayment (riyals)'],
  ['otherDeduction', 'Other deductions (riyals)'],
];

const currentMonth = () => new Date().toISOString().slice(0, 7);

export default function Payroll({ notify, audit, role }: { notify: (s: string) => void; audit: (s: string) => void; role: Role }) {
  const [runs, setRuns] = useStoredState<PayrollRun[]>('arcada-payroll-runs-v1', []);
  const [employees] = useStoredState<Employee[]>('arcada-people-v1', seedEmployees, migrateEmployees);
  const [workspaceName] = useStoredState<string>(WORKSPACE_KEY, DEFAULT_WORKSPACE);
  const [companyAddress] = useStoredState<string>(COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS);
  const [ramadanSetting] = useStoredState('arcada-ramadan-v1', false);
  const [payrollSettings, setPayrollSettings] = useStoredState<WpsEmployerSettings>('arcada-payroll-settings-v1', { establishmentId: '', bankClientId: '', bankSarieId: '', companyIban: '' });
  const employer: WpsEmployer = { establishmentId: payrollSettings.establishmentId ?? '', bankClientId: payrollSettings.bankClientId ?? '', bankSarieId: payrollSettings.bankSarieId ?? '', companyIban: payrollSettings.companyIban ?? '' };
  const [selectedId, setSelectedId] = useState<string>('');
  const [month, setMonth] = useState(currentMonth());
  const [error, setError] = useState('');

  const canRun = role === 'Admin' || role === 'Finance';
  const selected = runs.find(r => r.id === selectedId) ?? runs[0];
  const lines: Payslip[] = selected ? (selected.status === 'Draft' ? buildRun(employees, selected) : selected.snapshot ?? []) : [];
  const totals = runTotals(lines);
  const blockedLines = lines.filter(p => p.blocking.length > 0);
  const money = (v: number) => sar(v);

  function patchRun(id: string, next: (r: PayrollRun) => PayrollRun) {
    setRuns(prev => prev.map(r => (r.id === id ? next(r) : r)));
  }

  function createRun() {
    setError('');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { setError(t('Choose a valid month.')); return; }
    const existing = runs.find(r => r.month === month);
    if (existing) { setSelectedId(existing.id); return; }
    const run: PayrollRun = { id: newId('PR'), month, ramadan: ramadanSetting, status: 'Draft', adjustments: {}, createdAt: new Date().toISOString() };
    setRuns(prev => [run, ...prev]);
    setSelectedId(run.id);
    audit(`Payroll run created for ${month}`);
    notify(t('Payroll run created. Enter the month’s overtime and deductions, then approve.'));
  }

  function setAdjustment(empId: string, field: Field, value: string) {
    if (!selected || selected.status !== 'Draft' || !canRun) return;
    const current = cleanAdjustments(selected.adjustments[empId] ?? noAdjustments);
    const next = cleanAdjustments({ ...current, [field]: Number(value) });
    patchRun(selected.id, r => ({ ...r, adjustments: { ...r.adjustments, [empId]: next } }));
  }

  function approve() {
    if (!selected || selected.status !== 'Draft' || !canRun) return;
    const current = buildRun(employees, selected);
    if (current.length === 0) { setError(t('There are no employees to pay in this run.')); return; }
    if (current.some(p => p.blocking.length > 0)) { setError(t('Fix the lines marked as blocking before you approve.')); return; }
    const approvedAt = new Date().toISOString();
    patchRun(selected.id, r => ({ ...r, status: 'Approved', approvedAt, approvedBy: role, snapshot: current }));
    audit(`Payroll ${selected.month} approved (${current.length} employees)`);
    notify(t('Payroll approved. The figures are now locked.'));
    setError('');
  }

  function downloadBankFile() {
    if (!selected || selected.status === 'Draft' || blockedLines.length > 0) return;
    if (!wpsEmployerReady(employer)) { setError(t('Enter the establishment number, the bank details and the company IBAN before exporting the bank file.')); return; }
    const file = buildWpsFile(lines, employer, selected.month, new Date());
    if (file.count === 0) { setError(t('There are no transfers to put in the bank file.')); return; }
    const url = URL.createObjectURL(new Blob([file.text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename;
    a.click();
    URL.revokeObjectURL(url);
    audit(`Bank file exported for ${selected.month} (${file.count} transfers, ${file.total})`);
  }

  function downloadPayslips() {
    if (!selected || selected.status === 'Draft') return;
    const html = payslipsHtml(selected, lines, `${workspaceName}, ${companyAddress}`);
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `payslips-${selected.month}.html`;
    a.click();
    URL.revokeObjectURL(url);
    audit(`Payslips exported for ${selected.month}`);
  }

  function markPaid() {
    if (!selected || selected.status !== 'Approved' || !canRun) return;
    patchRun(selected.id, r => ({ ...r, status: 'Paid', paidAt: new Date().toISOString() }));
    audit(`Payroll ${selected.month} marked paid`);
    notify(t('Marked as paid. Keep the bank confirmation with this run.'));
  }

  return <div className="page-stack">
    <div className="page-intro"><div><div className="eyebrow">{t('YOUR DEDICATED FINANCE WORKSPACE')}</div><h1>{t('Payroll')}<span className="heading-dot">.</span></h1><p>{t('Manage pay cycles in one dedicated, permission-controlled place.')}</p></div></div>
    <section className="card form-card">
      <CardHeader title={t('Monthly payroll run')} subtitle={t('Calculated under the Saudi Labor Law and GOSI rules in this workspace. Approve once, then export the bank file and payslips.')} tip={t('Overtime follows Article 107. GOSI uses the track set by the start date. Blocked lines (missing or invalid IBAN, negative net pay) stop the bank file.')}/>
      <div className="form-grid" style={{ marginTop: 12 }}>
        <label className="form-label">{t('Pay month')}<input type="month" value={month} onChange={e => setMonth(e.target.value)} disabled={!canRun}/></label>
        <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-start' }}><button className="button primary" onClick={createRun} disabled={!canRun}><CalendarDays size={15}/>{t('Start or open this month')}</button></div>
      </div>
      <div className="form-grid" style={{ marginTop: 14 }}>
        <label className="form-label">{t('Establishment number (Mudad)')}<input value={employer.establishmentId} inputMode="numeric" maxLength={20} disabled={!canRun} placeholder="1234567890" onChange={e => setPayrollSettings({ ...employer, establishmentId: e.target.value.replace(/\D/g, '') })}/></label>
        <label className="form-label">{t('Establishment ID at the bank (10 digits)')}<input value={employer.bankClientId} inputMode="numeric" maxLength={10} disabled={!canRun} placeholder="0123456789" onChange={e => setPayrollSettings({ ...payrollSettings, bankClientId: e.target.value.replace(/\D/g, '').slice(0, 10) })}/></label>
        <label className="form-label">{t('Bank SARIE ID (4 letters)')}<input value={employer.bankSarieId} maxLength={4} disabled={!canRun} placeholder="RJHI" onChange={e => setPayrollSettings({ ...payrollSettings, bankSarieId: e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4) })}/></label>
        <label className="form-label">{t('Company IBAN (SA, 24 characters)')}<input value={employer.companyIban} maxLength={34} disabled={!canRun} placeholder="SA" onChange={e => setPayrollSettings({ ...payrollSettings, companyIban: e.target.value.replace(/\s+/g, '').toUpperCase().slice(0, 24) })}/></label>
        <p className="form-note" style={{ gridColumn: '1 / -1' }}>{t('GOSI uses basic pay and wage-forming allowances. Overtime is excluded under the GOSI regulations.')}</p>
      </div>
      {error && <p className="signin-error" role="alert">{error}</p>}
      {!canRun && <p className="form-note"><LockKeyhole size={14}/> {t('Only Admins and Finance can run payroll.')}</p>}
    </section>

    {runs.length === 0
      ? <EmptyState title={t('No payroll runs yet')}>{t('Start a run for the month above. Each run lists everyone not exited.')}</EmptyState>
      : <section className="card form-card">
        <div className="filter-row" role="tablist" aria-label={t('Payroll runs')}>
          {runs.map(r => <button key={r.id} role="tab" aria-selected={selected?.id === r.id} className={selected?.id === r.id ? 'active' : ''} onClick={() => setSelectedId(r.id)}>{r.month} · {t(r.status)}</button>)}
        </div>
        {selected && <>
          <div className="stat-grid" style={{ marginTop: 12 }}>
            <div className="stat"><span>{t('Employees')}</span><strong>{totals.count}</strong></div>
            <div className="stat"><span>{t('Gross pay')}</span><strong>{money(totals.gross)}</strong></div>
            <div className="stat"><span>{t('GOSI (employee)')}</span><strong>{money(totals.gosiEmployee)}</strong></div>
            <div className="stat"><span>{t('GOSI (employer)')}</span><strong>{money(totals.gosiEmployer)}</strong></div>
            <div className="stat"><span>{t('Net pay')}</span><strong>{money(totals.net)}</strong></div>
            <div className="stat"><span>{t('Blocked lines')}</span><strong>{totals.blocked}</strong></div>
          </div>

          <div className="table-scroll payroll-scroll" style={{ marginTop: 12 }}>
            <table className="payroll-table">
              <thead><tr>
                <th>{t('Employee')}</th><th>{t('Basic')}</th><th>{t('Allowances')}</th>
                {selected.status === 'Draft' && inputs.map(([, label]) => <th key={label}>{t(label)}</th>)}
                <th>{t('Overtime')}</th><th>{t('Gross')}</th><th>{t('GOSI (employee)')}</th><th>{t('Net pay')}</th><th>{t('Status')}</th>
              </tr></thead>
              <tbody>{lines.map(p => {
                const adj = cleanAdjustments(selected.adjustments[p.employeeId] ?? noAdjustments);
                return <tr key={p.employeeId}>
                  <td><strong>{p.name}</strong><div className="muted">{p.employeeId} · {p.nationality} · GOSI {p.gosiTrack}</div></td>
                  <td>{money(p.basic)}</td><td>{money(p.allowances)}</td>
                  {selected.status === 'Draft' && inputs.map(([field, label]) => <td key={field}><input aria-label={`${p.name}: ${t(label)}`} type="number" min={0} step="0.01" max={field === 'unpaidDays' ? 30 : undefined} value={adj[field] || ''} disabled={!canRun} onChange={e => setAdjustment(p.employeeId, field, e.target.value)} style={{ width: 104 }} className="adj-input"/></td>)}
                  <td>{money(p.overtime)}</td><td>{money(p.gross)}</td><td>{money(p.gosiEmployee)}</td><td><strong>{money(p.net)}</strong></td>
                  <td>{p.blocking.length > 0 ? <Badge tone="red">{p.blocking.map(b => t(b)).join('; ')}</Badge> : p.warnings.length > 0 ? <Badge tone="orange">{p.warnings.map(w => t(w)).join('; ')}</Badge> : <Badge tone="green">{t('Ready')}</Badge>}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>

          <div className="table-actions" style={{ marginTop: 16, flexWrap: 'wrap' }}>
            {selected.status === 'Draft' && <button className="button primary" onClick={approve} disabled={!canRun}><Check size={15}/>{t('Approve and lock')}</button>}
            {selected.status !== 'Draft' && <>
              <button className="button secondary" onClick={downloadBankFile} disabled={blockedLines.length > 0}><Download size={15}/>{t('Bank file (WPS)')}</button>
              <button className="button secondary" onClick={downloadPayslips}><FileText size={15}/>{t('Payslips (printable)')}</button>
              {selected.status === 'Approved' && <button className="button primary" onClick={markPaid} disabled={!canRun}><Wallet size={15}/>{t('Mark as paid')}</button>}
            </>}
          </div>
          {selected.status !== 'Draft' && <p className="form-note">{t('Locked on')} {selected.approvedAt?.slice(0, 10)} · {t('Pay date')} {payDate(selected.month)}{selected.paidAt ? ` · ${t('Paid')} ${selected.paidAt.slice(0, 10)}` : ''}</p>}
          <div className="notice" style={{ marginTop: 12 }}><FileText size={18}/><p>{t('The bank file layout is a draft. Check it against the bank’s and Mudad’s WPS specification before you upload it.')}</p></div>
        </>}
      </section>}
  </div>;
}
