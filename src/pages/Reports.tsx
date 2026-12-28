import { useMemo, useState } from 'react';
import { Download, ShieldCheck, Users, DoorOpen, FileWarning, Wallet, CalendarDays } from 'lucide-react';
import { Badge, CardHeader } from '../components/UI';
import { buildCompliancePack, packToHtml } from '../lib/compliancePack';
import { useStoredState } from '../lib/store';
import { COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS, WORKSPACE_KEY, DEFAULT_WORKSPACE } from '../lib/company';
import { departments, exportCsv, totalWage, type Employee, type EmployeeDocument, type TransferRequest } from '../lib/data';
import { amount, documentStatus, gosi, gosiTrackFor, nitaqatWeight, saudization, workspaceToday, wpsSummary } from '../lib/ksa';
import { t as tr } from '../lib/i18n';
import { CLOSED_STATUSES } from '../lib/status.ts';

interface Props {
  employees: Employee[];
  documents: EmployeeDocument[];
  transfers: TransferRequest[];
  notify: (s: string) => void;
  log: (s: string) => void;
}

export default function Reports({ employees, documents, transfers, notify, log }: Props) {
  const [workspaceName] = useStoredState<string>(WORKSPACE_KEY, DEFAULT_WORKSPACE);
  const [companyAddress] = useStoredState<string>(COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS);
  const [exported, setExported] = useState('');
  const referenceDate = workspaceToday();

  // Statutory wage = basic plus allowances. Used for payroll, GOSI, leave liability, Nitaqat and WPS.
  const paid = useMemo(() => employees.map(e => ({ ...e, salary: totalWage(e) })), [employees]);
  const active = paid.filter(e => !CLOSED_STATUSES.includes(e.status));
  const exited = paid.filter(e => e.status === 'Exited');
  const authenticated = useMemo(() => new Set(documents.filter(d => d.qiwaAuthenticated).map(d => d.employeeId)), [documents]);
  const nitaqat = useMemo(() => saudization(paid, authenticated), [paid, authenticated]);
  const payroll = active.reduce((sum, e) => sum + (e.salary || 0), 0);
  const gosiEmployer = active.reduce((sum, e) => sum + gosi(e.salary || 0, e.nationality, gosiTrackFor(e.startDate)).employer, 0);
  const leaveLiability = active.reduce((sum, e) => sum + e.leaveBalance * (e.salary || 0) / 30, 0);
  const avgTenure = active.length ? active.reduce((sum, e) => sum + (new Date(`${referenceDate}T12:00:00`).getTime() - new Date(`${e.startDate}T12:00:00`).getTime()) / 31557600000, 0) / active.length : 0;
  const wps = wpsSummary(paid.map(e => ({ ...e, bankAccount: e.bankIban })));
  const bankLabel = wps.bankCaptured ? `${wps.bankCaptured} of ${wps.employees}` : tr('Not captured');
  const expiring = documents.filter(d => documentStatus(d.expiryDate, referenceDate).status !== 'Valid');
  const pendingTransfers = transfers.filter(t => t.status === 'Pending');

  function downloadPack() {
    const pack = buildCompliancePack(`${workspaceName}, ${companyAddress}`, employees, documents, transfers, referenceDate);
    const url = URL.createObjectURL(new Blob([packToHtml(pack)], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `arcada-compliance-pack-${referenceDate}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    log(`Downloaded compliance pack for ${referenceDate}`);
    notify('Compliance pack downloaded. Open it in a browser and print to PDF.');
  }

  function download(name: string, rows: (string | number)[][]) {
    exportCsv(`arcada-${name}.csv`, rows);
    setExported(name);
    log(`Exported report: ${name}`);
    notify(`${name} report downloaded.`);
  }

  const departmentRows = departments.map(d => {
    const members = active.filter(e => e.department === d);
    const saudi = members.filter(e => e.nationality === 'Saudi').length;
    return [d, members.length, saudi, members.length - saudi, members.length ? Math.round(members.reduce((a, e) => a + e.performance, 0) / members.length) : 0, Math.round(members.reduce((a, e) => a + (e.salary || 0), 0))];
  });

  const saudizationRows = departments.map(d => {
    const members = active.filter(e => e.department === d);
    const weighted = members.filter(e => e.nationality === 'Saudi').reduce((sum, e) => {
      const weight = nitaqatWeight(e.salary || 0, authenticated.has(e.id));
      return sum + (weight === 'full' ? 1 : weight === 'half' ? 0.5 : 0);
    }, 0);
    return [d, members.length, Math.round(weighted * 10) / 10, members.length ? Math.round(weighted / members.length * 1000) / 10 : 0];
  });

  const leaveRows = active.slice().sort((a, b) => b.leaveBalance - a.leaveBalance).slice(0, 50).map(e => [e.id, e.name, e.department, e.leaveBalance, Math.round(e.leaveBalance * (e.salary || 0) / 30)]);

  const exitRows = exited.map(e => [e.id, e.name, e.department, e.exitDate ?? '', e.exitReason ?? '', e.nationality, e.salary || 0]);

  const documentRows = documents.map(d => { const status = documentStatus(d.expiryDate, referenceDate); const owner = employees.find(e => e.id === d.employeeId); return [d.id, owner?.name ?? 'Former employee', d.type, d.number, d.expiryDate, status.daysLeft, status.status, d.qiwaAuthenticated ? 'Authenticated' : 'Not authenticated']; });

  return <div className="reports-page">
    <div className="page-intro">
      <div>
        <div className="eyebrow">{tr('COMPLETE INSIGHT, BUSINESS REPORTS')}</div>
        <h1>{tr('Reports & insights')}<span className="heading-dot">.</span></h1>
        <p>{tr('Permission-aware reporting across workforce, nationalization, documents, leave and payroll cost.')}</p>
      </div>
      <div className="page-actions">
        <button className="button primary" onClick={downloadPack}><Download size={15}/>{tr('Compliance pack (HTML)')}</button>
        <button className="button secondary" onClick={() => download('business-summary', [['Metric', 'Value'], ['Active employees', active.length], ['Saudization rate (%)', nitaqat.rate], ['Monthly payroll (basic + allowances) (riyals)', payroll], ['Employer GOSI estimate (riyals)', Math.round(gosiEmployer)], ['Leave liability (riyals)', Math.round(leaveLiability)], ['Documents expiring or expired', expiring.length], ['Pending transfer requests', pendingTransfers.length]])}><Download size={16}/>{tr('Export business summary')}</button>
      </div>
    </div>

    <div className="mini-stats">
      <div><Users size={20}/><span>{tr('Active headcount')}<strong>{active.length}</strong></span></div>
      <div><ShieldCheck size={20}/><span>{tr('Saudization rate')}<strong>{nitaqat.rate}%</strong></span></div>
      <div><Wallet size={20}/><span>{tr('Monthly payroll (basic + allowances)')}<strong>{amount(payroll)}</strong></span></div>
      <div><CalendarDays size={20}/><span>{tr('Leave liability')}<strong>{amount(leaveLiability)}</strong></span></div>
      <div><FileWarning size={20}/><span>{tr('Document actions')}<strong>{expiring.length}</strong></span></div>
      <div><DoorOpen size={20}/><span>{tr('Exits in 2026')}<strong>{exited.length}</strong></span></div>
    </div>

    <div className="reports-grid">
      <div className="report-sheet" data-page="1">
      <section className="card compliance-card">
        <CardHeader title={tr('Workforce by department')} subtitle={tr('Headcount and nationality mix across the company.')} action={<button className="button secondary compact" onClick={() => download('workforce-by-department', [['Department', 'People', 'Saudi', 'Expat', 'Avg performance', 'Monthly payroll (riyals)'], ...departmentRows])}><Download size={14}/>{tr('CSV')}</button>}/>
        <div className="table-scroll"><table><thead><tr><th>{tr('Department')}</th><th>{tr('People')}</th><th>{tr('Saudi')}</th><th>{tr('Expat')}</th><th>{tr('Avg perf.')}</th></tr></thead><tbody>{departmentRows.map(r => <tr key={r[0] as string}><td><strong>{tr(r[0] as string)}</strong></td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td><td>{r[4]}%</td></tr>)}</tbody></table></div>
      </section>

      <section className="card compliance-card">
        <CardHeader title={tr('Saudization / Nitaqat')} subtitle={tr('Weighted Saudi count against total headcount, per the 2026 counting rule.')} tip={tr('A Saudi employee counts only with a Qiwa-authenticated contract. 4,000+ riyals a month counts as one, 3,000–3,999 riyals as half.')}/>
        <div className="result-panel">
          <span className="result-label">{tr('Establishment Saudization rate')}</span>
          <strong className="result-value">{nitaqat.rate}%</strong>
          <div className="result-rows">
            <div><span>{tr('Weighted Saudi count')}</span><strong>{nitaqat.weighted}</strong></div>
            <div><span>{tr('Saudi employees')}</span><strong>{nitaqat.saudi}</strong></div>
            <div><span>{tr('Expat employees')}</span><strong>{nitaqat.expat}</strong></div>
            <div><span>{tr('Contracts not Qiwa-authenticated')}</span><strong>{nitaqat.unauthenticated}</strong></div>
          </div>
        </div>
        <div className="table-scroll"><table><thead><tr><th>{tr('Department')}</th><th>{tr('People')}</th><th>{tr('Weighted')}</th><th>{tr('Rate')}</th></tr></thead><tbody>{saudizationRows.map(r => <tr key={r[0] as string}><td><strong>{tr(r[0] as string)}</strong></td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}%</td></tr>)}</tbody></table></div>
        <div className="methodology"><ShieldCheck size={18}/><div><strong>{tr('Counting rule')}</strong><p>{tr('Prototype applies MHRSD Decision 61706: Qiwa-authenticated contract required; 4,000+ riyals a month = 1, 3,000–3,999 riyals = 0.5. Profession-level quotas are not modelled. The prototype uses basic salary as the wage; the rule uses the GOSI-registered wage, which can include allowances. Confirm against GOSI records before relying on the rate.')}</p></div></div>
      </section>

      </div>
      <div className="report-sheet" data-page="2">
      <section className="card compliance-card doc-card">
        <CardHeader title={tr('Document control')} subtitle={tr('Residency, permits and certificates nearing or past expiry.')} action={<button className="button secondary compact" onClick={() => download('document-register', [['Document', 'Employee', 'Type', 'Number', 'Expiry', 'Days left', 'Status', 'Qiwa'], ...documentRows])}><Download size={14}/>{tr('CSV')}</button>}/>
        <div className="mini-stats compact-stats">
          <div><span>{tr('Expiring soon')}<strong>{documents.filter(d => documentStatus(d.expiryDate, referenceDate).status === 'Expiring soon').length}</strong></span></div>
          <div><span>{tr('Expired')}<strong>{documents.filter(d => documentStatus(d.expiryDate, referenceDate).status === 'Expired').length}</strong></span></div>
          <div><span>{tr('Unauthenticated')}<strong>{documents.filter(d => !d.qiwaAuthenticated).length}</strong></span></div>
        </div>
        <div className="table-scroll"><table><thead><tr><th>{tr('Employee')}</th><th>{tr('Document')}</th><th>{tr('Expiry')}</th><th>{tr('Status')}</th></tr></thead><tbody>{documents.filter(d => documentStatus(d.expiryDate, referenceDate).status !== 'Valid').slice(0, 12).map(d => { const s = documentStatus(d.expiryDate, referenceDate); const owner = employees.find(e => e.id === d.employeeId); return <tr key={d.id}><td><strong>{owner?.name ?? tr('Former employee')}</strong></td><td>{d.type}</td><td>{d.expiryDate}</td><td><Badge tone={s.status === 'Expired' ? 'red' : 'orange'}>{tr(s.status)} · {s.daysLeft}d</Badge></td></tr>; })}</tbody></table></div>
      </section>

      </div>
      <div className="report-sheet" data-page="3">
      <section className="card compliance-card">
        <CardHeader title={tr('Payroll cost and WPS readiness')} subtitle={tr('Monthly payroll (basic + allowances), employer GOSI and wage-protection file readiness.')} action={<button className="button secondary compact" onClick={() => download('payroll-cost', [['Metric', 'Value'], ['Monthly payroll (basic + allowances) (riyals)', payroll], ['Employer GOSI estimate (riyals)', Math.round(gosiEmployer)], ['Average tenure (years)', avgTenure.toFixed(1)], ['WPS salary records', wps.employees], ['Bank details captured', wps.bankCaptured]])}><Download size={14}/>{tr('CSV')}</button>}/>
        <div className="result-panel">
          <span className="result-label">{tr('Monthly payroll (basic + allowances)')}</span>
          <strong className="result-value">{amount(payroll)}</strong>
          <div className="result-rows">
            <div><span>{tr('Employer GOSI estimate')}</span><strong>{amount(gosiEmployer)}</strong></div>
            <div><span>{tr('Average tenure')}</span><strong>{avgTenure.toFixed(1)} years</strong></div>
            <div><span>{tr('WPS salary records')}</span><strong>{wps.employees}</strong></div>
            <div><span>{tr('Bank details captured')}</span><strong>{bankLabel}</strong></div>
          </div>
        </div>
        <p className="form-note">{tr('Basic plus allowances is the wage used here. Employer GOSI uses the published rates: 11.75% for Saudis who contributed before 3 July 2024, 12.75% for newer entrants (1 Jul 2026 step), 2% for expats; contributory wage capped at 45,000 riyals. The estimate uses basic salary only, so it understates the contributory wage where housing is paid. The workspace does not hold bank accounts yet, so WPS readiness cannot be confirmed. Mudad submission itself requires an approved banking channel.')}</p>
      </section>

      <section className="card compliance-card">
        <CardHeader title={tr('Leave liability')} subtitle={tr('Remaining annual leave valued at each employee\'s daily basic wage.')} action={<button className="button secondary compact" onClick={() => download('leave-liability', [['Employee ID', 'Name', 'Department', 'Remaining days', 'Estimated liability (riyals)'], ...leaveRows])}><Download size={14}/>{tr('CSV')}</button>}/>
        <div className="table-scroll"><table><thead><tr><th>{tr('Employee')}</th><th>{tr('Department')}</th><th>{tr('Days')}</th><th>{tr('Liability')}</th></tr></thead><tbody>{leaveRows.slice(0, 10).map(r => <tr key={r[0] as string}><td><strong>{r[1]}</strong></td><td>{tr(String(r[2]))}</td><td>{r[3]}</td><td>{amount(Number(r[4]))}</td></tr>)}</tbody></table></div>
      </section>

      </div>
      <div className="report-sheet" data-page="4">
      <section className="card compliance-card">
        <CardHeader title={tr('Exits and turnover reasons')} subtitle={tr('Everyone who left in the current cycle, with their reason.')} action={<button className="button secondary compact" onClick={() => download('exits-2026', [['Employee ID', 'Name', 'Department', 'Exit date', 'Reason', 'Nationality', 'Basic salary (riyals)'], ...exitRows])}><Download size={14}/>{tr('CSV')}</button>}/>
        <div className="table-scroll"><table><thead><tr><th>{tr('Employee')}</th><th>{tr('Exit date')}</th><th>{tr('Reason')}</th><th>{tr('Nationality')}</th></tr></thead><tbody>{exited.map(e => <tr key={e.id}><td><strong>{e.name}</strong></td><td>{e.exitDate}</td><td>{tr(e.exitReason ?? '')}</td><td><Badge tone={e.nationality === 'Saudi' ? 'green' : 'gray'}>{tr(e.nationality)}</Badge></td></tr>)}</tbody></table></div>
      </section>
      </div>
    </div>

    {exported && <div className="export-note"><Download size={15}/>{tr('Last export:')} <strong>{exported}.csv</strong> {tr('— sample data only, no external transmission.')}</div>}
  </div>;
}
