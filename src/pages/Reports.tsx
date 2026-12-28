import { useMemo, useState, type ReactNode } from 'react';
import { Download, ShieldCheck, Users, DoorOpen, FileWarning, Wallet, CalendarDays, Printer, LayoutDashboard } from 'lucide-react';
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

// Each report is one A4 page. The library on the left picks the page; the paper on the right shows it.
const REPORTS = [
  { id: 'summary', title: 'Executive summary', hint: 'Headline figures for the month', icon: LayoutDashboard },
  { id: 'workforce', title: 'Workforce by department', hint: 'Headcount and nationality mix', icon: Users },
  { id: 'saudization', title: 'Saudization / Nitaqat', hint: 'Weighted Saudi count and rate', icon: ShieldCheck },
  { id: 'documents', title: 'Document control', hint: 'Expiring and expired documents', icon: FileWarning },
  { id: 'payroll', title: 'Payroll cost and WPS readiness', hint: 'Wage cost, GOSI and bank details', icon: Wallet },
  { id: 'leave', title: 'Leave liability', hint: 'Remaining leave valued in riyals', icon: CalendarDays },
  { id: 'exits', title: 'Exits and turnover reasons', hint: 'Leavers and their reasons', icon: DoorOpen },
] as const;
type ReportId = typeof REPORTS[number]['id'];

const ROW_LIMIT = 12;

function Paper({ title, hint, workspaceName, companyAddress, referenceDate, page, total, children }: { title: string; hint: string; workspaceName: string; companyAddress: string; referenceDate: string; page: number; total: number; children: ReactNode }) {
  return (
    <article className="report-paper" aria-label={tr(title)}>
      <header className="paper-head">
        <div>
          <span className="paper-kicker">{workspaceName}</span>
          <h2>{tr(title)}</h2>
          <p>{tr(hint)}</p>
        </div>
        <dl className="paper-meta">
          <div><dt>{tr('Reference date')}</dt><dd>{referenceDate}</dd></div>
          <div><dt>{tr('Company address')}</dt><dd>{companyAddress}</dd></div>
        </dl>
      </header>
      <div className="paper-body">{children}</div>
      <section className="paper-signoff" aria-label={tr('Sign-off')}>
        {['Prepared by', 'Reviewed by', 'Approved by'].map(role => (
          <div key={role}>
            <span className="paper-signoff-line" />
            <strong>{tr(role)}</strong>
            <small>{tr('Name')} · {tr('Signature')} · {tr('Date')}</small>
          </div>
        ))}
      </section>
      <footer className="paper-foot">
        <span>{tr('Confidential. Sample data only.')}</span>
        <span>{tr('Page')} {page} {tr('of')} {total}</span>
      </footer>
    </article>
  );
}

function Figures({ items }: { items: { label: string; value: string | number }[] }) {
  return (
    <dl className="paper-figures">
      {items.map(i => <div key={i.label}><dt>{tr(i.label)}</dt><dd>{i.value}</dd></div>)}
    </dl>
  );
}

function Grid({ head, rows, note }: { head: string[]; rows: ReactNode[][]; note?: string }) {
  return (
    <>
      <table className="paper-table">
        <thead><tr>{head.map(h => <th key={h}>{tr(h)}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
      {rows.length === 0 && <p className="paper-note">{tr('Nothing to show for this date.')}</p>}
      {note && <p className="paper-note">{note}</p>}
    </>
  );
}

export default function Reports({ employees, documents, transfers, notify, log }: Props) {
  const [workspaceName] = useStoredState<string>(WORKSPACE_KEY, DEFAULT_WORKSPACE);
  const [companyAddress] = useStoredState<string>(COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS);
  const [selected, setSelected] = useState<ReportId>('summary');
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
  const documentRows = documents.map(d => { const status = documentStatus(d.expiryDate, referenceDate); const owner = employees.find(e => e.id === d.employeeId); return [d.id, owner?.name ?? 'Former employee', d.type, d.number, d.expiryDate, status.daysLeft, status.status]; });

  // CSV for the page on screen. Long lists are exported in full, the page shows the first rows.
  function exportSelected() {
    switch (selected) {
      case 'summary': return download('business-summary', [['Metric', 'Value'], ['Active employees', active.length], ['Saudization rate (%)', nitaqat.rate], ['Monthly payroll (basic + allowances) (riyals)', payroll], ['Employer GOSI estimate (riyals)', Math.round(gosiEmployer)], ['Leave liability (riyals)', Math.round(leaveLiability)], ['Documents expiring or expired', expiring.length], ['Pending transfer requests', pendingTransfers.length]]);
      case 'workforce': return download('workforce-by-department', [['Department', 'People', 'Saudi', 'Expat', 'Avg performance', 'Monthly wage (riyals)'], ...departmentRows]);
      case 'saudization': return download('saudization-by-department', [['Department', 'People', 'Weighted Saudi count', 'Rate (%)'], ...saudizationRows]);
      case 'documents': return download('document-register', [['Document', 'Employee', 'Type', 'Number', 'Expiry', 'Days left', 'Status'], ...documentRows]);
      case 'payroll': return download('payroll-cost', [['Employee ID', 'Name', 'Monthly wage (riyals)'], ...active.map(e => [e.id, e.name, e.salary || 0])]);
      case 'leave': return download('leave-liability', [['Employee ID', 'Name', 'Department', 'Remaining days', 'Estimated liability (riyals)'], ...leaveRows]);
      case 'exits': return download('exits-2026', [['Employee ID', 'Name', 'Department', 'Exit date', 'Reason', 'Nationality', 'Monthly wage (riyals)'], ...exitRows]);
    }
  }

  const current = REPORTS.find(r => r.id === selected)!;
  const pageNumber = REPORTS.findIndex(r => r.id === selected) + 1;

  function body() {
    switch (selected) {
      case 'summary':
        return <>
          <Figures items={[
            { label: 'Active headcount', value: active.length },
            { label: 'Saudization rate', value: `${nitaqat.rate}%` },
            { label: 'Monthly payroll (basic + allowances)', value: amount(payroll) },
            { label: 'Leave liability', value: amount(leaveLiability) },
            { label: 'Document actions', value: expiring.length },
            { label: 'Exits in 2026', value: exited.length },
          ]} />
          <p className="paper-note">{tr('Figures are calculated from the workspace on the reference date. Each following page holds one detailed report.')}</p>
        </>;
      case 'workforce':
        return <Grid head={['Department', 'People', 'Saudi', 'Expat', 'Avg perf.', 'Monthly wage']}
          rows={departmentRows.map(r => [<strong key="d">{tr(String(r[0]))}</strong>, r[1], r[2], r[3], `${r[4]}%`, amount(Number(r[5]))])} />;
      case 'saudization':
        return <>
          <Figures items={[
            { label: 'Establishment Saudization rate', value: `${nitaqat.rate}%` },
            { label: 'Weighted Saudi count', value: nitaqat.weighted },
            { label: 'Saudi employees', value: nitaqat.saudi },
            { label: 'Expat employees', value: nitaqat.expat },
            { label: 'Contracts not Qiwa-authenticated', value: nitaqat.unauthenticated },
          ]} />
          <Grid head={['Department', 'People', 'Weighted', 'Rate']}
            rows={saudizationRows.map(r => [<strong key="d">{tr(String(r[0]))}</strong>, r[1], r[2], `${r[3]}%`])} />
          <p className="paper-note">{tr('Counting rule')}: {tr('Prototype applies MHRSD Decision 61706: Qiwa-authenticated contract required; 4,000+ riyals a month = 1, 3,000–3,999 riyals = 0.5. Profession-level quotas are not modelled. The prototype uses basic salary as the wage; the rule uses the GOSI-registered wage, which can include allowances. Confirm against GOSI records before relying on the rate.')}</p>
        </>;
      case 'documents':
        return <>
          <Figures items={[
            { label: 'Expiring soon', value: documents.filter(d => documentStatus(d.expiryDate, referenceDate).status === 'Expiring soon').length },
            { label: 'Expired', value: documents.filter(d => documentStatus(d.expiryDate, referenceDate).status === 'Expired').length },
            { label: 'Unauthenticated', value: documents.filter(d => !d.qiwaAuthenticated).length },
          ]} />
          <Grid head={['Employee', 'Document', 'Expiry', 'Status']}
            rows={expiring.slice(0, ROW_LIMIT).map(d => [owner(d.employeeId), tr(d.type), d.expiryDate, tr(documentStatus(d.expiryDate, referenceDate).status)])}
            note={expiring.length > ROW_LIMIT ? `${tr('Showing the first')} ${ROW_LIMIT} ${tr('of')} ${expiring.length}. ${tr('The CSV holds every row.')}` : undefined} />
        </>;
      case 'payroll':
        return <>
          <Figures items={[
            { label: 'Monthly payroll (basic + allowances)', value: amount(payroll) },
            { label: 'Employer GOSI estimate', value: amount(gosiEmployer) },
            { label: 'Average tenure', value: `${avgTenure.toFixed(1)} ${tr('years')}` },
            { label: 'WPS salary records', value: wps.employees },
            { label: 'Bank details captured', value: bankLabel },
          ]} />
          <p className="paper-note">{tr('Basic plus allowances is the wage used here. Employer GOSI uses the published rates: 11.75% for Saudis who contributed before 3 July 2024, 12.75% for newer entrants (1 Jul 2026 step), 2% for expats; contributory wage capped at 45,000 riyals. The estimate uses basic salary only, so it understates the contributory wage where housing is paid. The workspace does not hold bank accounts yet, so WPS readiness cannot be confirmed. Mudad submission itself requires an approved banking channel.')}</p>
        </>;
      case 'leave':
        return <Grid head={['Employee', 'Department', 'Days', 'Liability']}
          rows={leaveRows.slice(0, ROW_LIMIT).map(r => [<strong key="n">{String(r[1])}</strong>, tr(String(r[2])), r[3], amount(Number(r[4]))])}
          note={`${tr('Remaining annual leave valued at each employee’s daily basic wage.')}${leaveRows.length > ROW_LIMIT ? ` ${tr('Showing the first')} ${ROW_LIMIT} ${tr('of')} ${leaveRows.length}.` : ''}`} />;
      case 'exits':
        return <Grid head={['Employee', 'Exit date', 'Reason', 'Nationality']}
          rows={exited.slice(0, ROW_LIMIT).map(e => [<strong key="n">{e.name}</strong>, e.exitDate ?? '', tr(e.exitReason ?? ''), tr(e.nationality)])}
          note={exited.length > ROW_LIMIT ? `${tr('Showing the first')} ${ROW_LIMIT} ${tr('of')} ${exited.length}. ${tr('The CSV holds every row.')}` : undefined} />;
    }
  }

  function owner(id: string) {
    return employees.find(e => e.id === id)?.name ?? tr('Former employee');
  }

  return (
    <div className="reports-app">
      <header className="reports-hero">
        <div className="reports-hero-main">
          <span className="reports-kicker">{tr('COMPLETE INSIGHT, BUSINESS REPORTS')}</span>
          <h1>{tr('Reports & insights')}<span className="heading-dot">.</span></h1>
          <p>{tr('Permission-aware reporting across workforce, nationalization, documents, leave and payroll cost.')}</p>
          <dl className="reports-facts">
            <div><dt>{tr('Workspace')}</dt><dd>{workspaceName}</dd></div>
            <div><dt>{tr('Reference date')}</dt><dd>{referenceDate}</dd></div>
            <div><dt>{tr('Active headcount')}</dt><dd>{active.length}</dd></div>
            <div><dt>{tr('Saudization rate')}</dt><dd>{nitaqat.rate}%</dd></div>
          </dl>
        </div>
        <div className="reports-hero-actions">
          <button className="button primary" onClick={downloadPack}><Download size={15} />{tr('Compliance pack (HTML)')}</button>
        </div>
      </header>

      <div className="reports-workspace">
        <nav className="report-library" aria-label={tr('Report library')}>
          <div className="report-library-title">{tr('Report library')}</div>
          {REPORTS.map(r => {
            const Icon = r.icon;
            return (
              <button key={r.id} className={`report-item ${selected === r.id ? 'active' : ''}`} aria-current={selected === r.id ? 'page' : undefined} onClick={() => setSelected(r.id)}>
                <Icon size={17} />
                <span><strong>{tr(r.title)}</strong><small>{tr(r.hint)}</small></span>
              </button>
            );
          })}
        </nav>

        <section className="report-viewer">
          <div className="report-toolbar">
            <div>
              <strong>{tr(current.title)}</strong>
              <span>{tr('Page')} {pageNumber} {tr('of')} {REPORTS.length}</span>
            </div>
            <div className="report-toolbar-actions">
              <button className="button secondary compact" onClick={exportSelected}><Download size={14} />{tr('CSV')}</button>
              <button className="button secondary compact" onClick={() => window.print()}><Printer size={14} />{tr('Print or save as PDF')}</button>
            </div>
          </div>
          <div className="report-stage">
            <Paper title={current.title} hint={current.hint} workspaceName={workspaceName} companyAddress={companyAddress} referenceDate={referenceDate} page={pageNumber} total={REPORTS.length}>{body()}</Paper>
          </div>
          <p className="report-hint">{tr('Print or save as PDF uses A4 pages. Only the open report is printed.')}</p>
        </section>
      </div>
    </div>
  );
}
