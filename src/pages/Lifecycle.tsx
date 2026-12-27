import { useState } from 'react';
import { FileBadge, ArrowRightLeft, DoorOpen, Plus, Check, X, TriangleAlert, Clock3, ShieldCheck, MoonStar } from 'lucide-react';
import { Avatar, Badge, CardHeader, EmptyState, Modal } from '../components/UI';
import { departments, onboardingTasks, shortDate, newId, totalWage, type Employee, type EmployeeDocument, type TransferRequest } from '../lib/data';
import { documentStatus, eosb, sar, workspaceToday } from '../lib/ksa';
import { t as tr } from '../lib/i18n';
import { CLOSED_STATUSES } from '../lib/status.ts';

type Tab = 'Documents' | 'Onboarding' | 'Transfers' | 'Offboarding';
const tabs: Tab[] = ['Documents', 'Onboarding', 'Transfers', 'Offboarding'];
const documentTypes = ['Iqama / residency', 'National ID (Huwalla)', 'Passport', 'Work permit', 'GOSI certificate', 'Qualification certificate'];
const offboardingTasks = ['Final settlement and EOSB reviewed', 'GOSI closure or transfer', 'Muqeem Iqama cancellation', 'Final payslip and bank clearance', 'Company assets returned', 'Access and accounts disabled'];

interface Props {
  employees: Employee[];
  documents: EmployeeDocument[];
  setDocuments: (next: EmployeeDocument[]) => void;
  transfers: TransferRequest[];
  setTransfers: (next: TransferRequest[]) => void;
  onboarding: Record<string, string[]>;
  setOnboarding: (next: Record<string, string[]>) => void;
  offboarding: Record<string, string[]>;
  setOffboarding: (next: Record<string, string[]>) => void;
  notify: (s: string) => void;
  log: (s: string) => void;
}

export default function Lifecycle({ employees, documents, setDocuments, transfers, setTransfers, onboarding, setOnboarding, offboarding, setOffboarding, notify, log }: Props) {
  const [tab, setTab] = useState<Tab>('Documents');
  const [docFilter, setDocFilter] = useState('All documents');
  const [showDoc, setShowDoc] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [onboardId, setOnboardId] = useState(employees.find(e => !CLOSED_STATUSES.includes(e.status))?.id ?? '');
  const [offboardId, setOffboardId] = useState(employees.find(e => e.status === 'Exited')?.id ?? '');

  const active = employees.filter(e => !CLOSED_STATUSES.includes(e.status));
  const exited = employees.filter(e => e.status === 'Exited');
  const docs = documents.map(d => ({ ...d, employee: employees.find(e => e.id === d.employeeId), ...documentStatus(d.expiryDate) }));
  const filteredDocs = docs.filter(d => docFilter === 'All documents'
    || (docFilter === 'Expiring soon' && d.status === 'Expiring soon')
    || (docFilter === 'Expired' && d.status === 'Expired')
    || (docFilter === 'Unauthenticated' && !d.qiwaAuthenticated));
  const expiring = docs.filter(d => d.status === 'Expiring soon').length;
  const expired = docs.filter(d => d.status === 'Expired').length;
  const unauthenticated = docs.filter(d => !d.qiwaAuthenticated).length;
  const pendingTransfers = transfers.filter(t => t.status === 'Pending');

  const onboardingEmployee = employees.find(e => e.id === onboardId) ?? active[0];
  const offboardingEmployee = employees.find(e => e.id === offboardId) ?? exited[0];
  const settlement = eosb(
    offboardingEmployee ? (new Date(`${offboardingEmployee.exitDate ?? workspaceToday()}T12:00:00`).getTime() - new Date(`${offboardingEmployee.startDate}T12:00:00`).getTime()) / 31557600000 : 0,
    offboardingEmployee ? totalWage(offboardingEmployee) : 0,
    'article84',
  );

  function toggleOnboarding(employeeId: string, task: string) {
    const current = onboarding[employeeId] ?? [];
    const next = current.includes(task) ? current.filter(t => t !== task) : [...current, task];
    setOnboarding({ ...onboarding, [employeeId]: next });
    log(`${next.includes(task) ? 'Completed' : 'Reopened'} onboarding task "${task}" for ${employeeId}`);
    notify(next.includes(task) ? tr('Onboarding task completed.') : tr('Onboarding task reopened.'));
  }

  function toggleOffboarding(employeeId: string, task: string) {
    const current = offboarding[employeeId] ?? [];
    const next = current.includes(task) ? current.filter(t => t !== task) : [...current, task];
    setOffboarding({ ...offboarding, [employeeId]: next });
    log(`${next.includes(task) ? 'Completed' : 'Reopened'} offboarding task "${task}" for ${employeeId}`);
    notify(next.includes(task) ? tr('Offboarding task completed.') : tr('Offboarding task reopened.'));
  }

  function decideTransfer(id: string, status: 'Approved' | 'Declined') {
    const transfer = transfers.find(t => t.id === id);
    if (!transfer) return;
    setTransfers(transfers.map(t => t.id === id ? { ...t, status } : t));
    log(`Transfer ${id} ${status.toLowerCase()}`);
    if (status === 'Declined') { notify(tr('Transfer request declined.')); return; }
    notify(transfer.effectiveDate <= workspaceToday() ? tr('Transfer approved and applied.') : `${tr('Transfer approved. It applies on')} ${shortDate(transfer.effectiveDate)}.`);
  }

  return <>
    <div className="page-intro">
      <div>
        <div className="eyebrow">{tr('HIRE TO FINAL EXIT')}</div>
        <h1>{tr('Employee lifecycle')}<span className="heading-dot">.</span></h1>
        <p>{tr('Documents, onboarding, transfers and offboarding in one controlled journey.')}</p>
      </div>
      <div className="page-actions">
        <button className="button secondary" onClick={() => setShowTransfer(true)}><ArrowRightLeft size={16}/>{tr('New transfer')}</button>
        <button className="button primary" onClick={() => setShowDoc(true)}><Plus size={16}/>{tr('Add document')}</button>
      </div>
    </div>

    <div className="dashboard-toolbar">
      <div className="page-tabs" role="tablist" aria-label={tr('Lifecycle area')}>
        {tabs.map(t => <button role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} key={t} onClick={() => setTab(t)}>{tr(t)}{t === 'Transfers' && pendingTransfers.length > 0 && <span className="tab-count">{pendingTransfers.length}</span>}</button>)}
      </div>
      <span className="muted">{tr('Saudi worker lifecycle · Qiwa · GOSI · Muqeem')}</span>
    </div>

    {tab === 'Documents' && <>
      <div className="mini-stats">
        <div><FileBadge size={20}/><span>{tr('Documents on file')}<strong>{docs.length}</strong></span></div>
        <div><Clock3 size={20}/><span>{tr('Expiring in 60 days')}<strong>{expiring}</strong></span></div>
        <div><TriangleAlert size={20}/><span>{tr('Expired')}<strong>{expired}</strong></span></div>
        <div><ShieldCheck size={20}/><span>{tr('Qiwa-authenticated')}<strong>{docs.length - unauthenticated}</strong></span></div>
      </div>
      <section className="card">
        <CardHeader title={tr('Document register')} subtitle={tr('Track residency, work permits and professional certificates, with Qiwa contract authentication status.')} tip={tr('Only Saudi employees with an electronically authenticated Qiwa contract count toward Nitaqat.')} action={<select aria-label={tr('Document filter')} value={docFilter} onChange={e => setDocFilter(e.target.value)}>{['All documents','Expiring soon','Expired','Unauthenticated'].map(f => <option key={f} value={f}>{tr(f)}</option>)}</select>}/>
        <div className="table-scroll"><table><thead><tr><th>{tr('Employee')}</th><th>{tr('Document')}</th><th>{tr('Number')}</th><th>{tr('Expiry')}</th><th>{tr('Status')}</th><th>{tr('Qiwa')}</th></tr></thead><tbody>
          {filteredDocs.slice(0, 60).map(d => <tr key={d.id}>
            <td><div className="person-cell"><Avatar name={d.employee?.name ?? tr('Former employee')} index={0}/><span><strong>{d.employee?.name ?? tr('Former employee')}</strong><small>{tr(d.employee?.department ?? '')}</small></span></div></td>
            <td><strong>{d.type}</strong></td><td>{d.number}</td><td>{shortDate(d.expiryDate)}</td>
            <td><Badge tone={d.status === 'Expired' ? 'red' : d.status === 'Expiring soon' ? 'orange' : 'green'}>{d.status === 'Expiring soon' ? `${tr(d.status)} · ${d.daysLeft}d` : tr(d.status)}</Badge></td>
            <td>{d.qiwaAuthenticated ? <Badge tone="green">{tr('Authenticated')}</Badge> : <button className="text-link" onClick={() => { setDocuments(documents.map(x => x.id === d.id ? { ...x, qiwaAuthenticated: true } : x)); log(`Marked ${d.type} for ${d.employee?.name} as Qiwa authenticated`); notify(tr('Document marked as Qiwa-authenticated (local record).')); }}>{tr('Mark authenticated')}<Check size={13}/></button>}</td>
          </tr>)}
        </tbody></table></div>
        {filteredDocs.length === 0 && <EmptyState title={tr('Nothing here')}>{tr('No documents match this filter.')}</EmptyState>}
        {filteredDocs.length > 60 && <p className="table-footnote">{tr('Showing the first 60 of')} {filteredDocs.length} {tr('documents.')}</p>}
      </section>
    </>}

    {tab === 'Onboarding' && <>
      <section className="card compliance-card">
        <CardHeader title={tr('Onboarding checklist')} subtitle={tr('A consistent first-month path for every new joiner.')} action={<select aria-label={tr('Onboarding employee')} value={onboardingEmployee?.id ?? ''} onChange={e => setOnboardId(e.target.value)}>{active.map(e => <option key={e.id} value={e.id}>{e.name} · {tr(e.department)}</option>)}</select>}/>
        {onboardingEmployee && <>
          <div className="progress-line"><span>{tr('Onboarding progress')}</span><strong>{onboarding[onboardingEmployee.id]?.length ?? 0} / {onboardingTasks.length}</strong><div className="reason-track"><span style={{ width: `${((onboarding[onboardingEmployee.id]?.length ?? 0) / onboardingTasks.length) * 100}%` }}/></div></div>
          <div className="checklist">{onboardingTasks.map(task => { const done = (onboarding[onboardingEmployee.id] ?? []).includes(task); return <label key={task}><input type="checkbox" checked={done} onChange={() => toggleOnboarding(onboardingEmployee.id, task)}/><span>{tr(task)}</span>{done && <Badge tone="green">{tr('Done')}</Badge>}</label>; })}</div>
        </>}
      </section>
      <div className="methodology"><MoonStar size={20}/><div><strong>{tr('Linked to government services')}</strong><p>{tr('Qiwa contract documentation, GOSI registration and Muqeem residency steps are tracked here as local checklist items. Production connectivity requires approved access to each service.')}</p></div></div>
    </>}

    {tab === 'Transfers' && <>
      <section className="card">
        <CardHeader title={tr('Transfer requests')} subtitle={tr('Move people between departments with a recorded approval decision.')} action={<button className="button secondary compact" onClick={() => setShowTransfer(true)}><Plus size={14}/>{tr('New transfer')}</button>}/>
        <div className="table-scroll"><table><thead><tr><th>{tr('Employee')}</th><th>{tr('From → To')}</th><th>{tr('Effective')}</th><th>{tr('Reason')}</th><th>{tr('Status')}</th><th>{tr('Action')}</th></tr></thead><tbody>
          {transfers.map(t => { const e = employees.find(x => x.id === t.employeeId); return <tr key={t.id}>
            <td><div className="person-cell"><Avatar name={e?.name ?? tr('Former employee')} index={0}/><span><strong>{e?.name ?? tr('Former employee')}</strong><small>{e ? tr(e.title) : ''}</small></span></div></td>
            <td><strong>{tr(t.fromDepartment)}</strong><small> → {tr(t.toDepartment)} · {tr(t.toTitle)}</small></td>
            <td>{shortDate(t.effectiveDate)}</td><td>{tr(t.reason)}</td>
            <td><Badge tone={t.status === 'Approved' ? 'green' : t.status === 'Pending' ? 'orange' : 'gray'}>{t.status === 'Approved' && !t.applied && t.effectiveDate > workspaceToday() ? `${tr('Scheduled')} · ${shortDate(t.effectiveDate)}` : tr(t.status)}</Badge></td>
            <td>{t.status === 'Pending' ? <div className="table-actions"><button className="approve-button" title={tr('Approve transfer')} aria-label={`Approve transfer for ${e?.name}`} onClick={() => decideTransfer(t.id, 'Approved')}><Check size={16}/></button><button className="icon-button danger-hover" title={tr('Decline transfer')} aria-label={`Decline transfer for ${e?.name}`} onClick={() => decideTransfer(t.id, 'Declined')}><X size={16}/></button></div> : <span className="muted">{tr('Reviewed')}</span>}</td>
          </tr>; })}
        </tbody></table></div>
        {transfers.length === 0 && <EmptyState title={tr('No transfers')}>{tr('Create a transfer request to move someone between departments.')}</EmptyState>}
      </section>
    </>}

    {tab === 'Offboarding' && <>
      <div className="mini-stats">
        <div><DoorOpen size={20}/><span>{tr('Exited employees')}<strong>{exited.length}</strong></span></div>
        <div><ShieldCheck size={20}/><span>{tr('Estimated EOSB liability')}<strong>{sar(exited.reduce((sum, e) => sum + eosb((new Date(`${e.exitDate ?? workspaceToday()}T12:00:00`).getTime() - new Date(`${e.startDate}T12:00:00`).getTime()) / 31557600000, totalWage(e), 'article84').award, 0))}</strong></span></div>
        <div><FileBadge size={20}/><span>{tr('Final settlements reviewed')}<strong>{Object.keys(offboarding).length}</strong></span></div>
      </div>
      <section className="card compliance-card">
        <CardHeader title={tr('Final settlement review')} subtitle={tr('End-of-service estimate and offboarding controls for each leaver.')} action={<select aria-label={tr('Offboarding employee')} value={offboardingEmployee?.id ?? ''} onChange={e => setOffboardId(e.target.value)}>{exited.map(e => <option key={e.id} value={e.id}>{e.name} · {e.exitDate}</option>)}</select>}/>
        {offboardingEmployee && <>
          <div className="result-panel">
            <span className="result-label">{tr('Article 84 estimate')} · {settlement.years.toFixed(1)} {tr('years of service')}</span>
            <strong className="result-value">{sar(settlement.award)}</strong>
            <div className="result-rows">
              <div><span>{tr('Basic wage')}</span><strong>{sar(settlement.wage)}</strong></div>
              <div><span>{tr('Base award')} ({settlement.baseMonths.toFixed(1)} {tr('months')})</span><strong>{sar(settlement.baseAward)}</strong></div>
              <div><span>{tr('Exit reason')}</span><strong>{offboardingEmployee.exitReason ?? '—'}</strong></div>
            </div>
          </div>
          <div className="checklist">{offboardingTasks.map(task => { const done = (offboarding[offboardingEmployee.id] ?? []).includes(task); return <label key={task}><input type="checkbox" checked={done} onChange={() => toggleOffboarding(offboardingEmployee.id, task)}/><span>{tr(task)}</span>{done && <Badge tone="green">{tr('Done')}</Badge>}</label>; })}</div>
        </>}
      </section>
      <div className="methodology"><DoorOpen size={20}/><div><strong>{tr('Offboarding boundary')}</strong><p>EOSB is an estimate from the shared engine; it is not a settlement instruction. GOSI closure and Muqeem cancellation must be completed in the official portals.</p></div></div>
    </>}

    {showDoc && <Modal title={tr('Add employee document')} subtitle={tr('Record a passport, residency, permit or certificate.')} onClose={() => setShowDoc(false)}>
      <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const employeeId = String(f.get('employee')); const expiryDate = String(f.get('expiryDate')); if (!expiryDate) { notify(tr('Please choose an expiry date.')); return; } const doc: EmployeeDocument = { id: newId('DOC'), employeeId, type: String(f.get('type')), number: String(f.get('number')).trim(), issueDate: String(f.get('issueDate')), expiryDate, qiwaAuthenticated: f.get('qiwa') === 'on' }; setDocuments([...documents, doc]); log(`Added ${doc.type} document for ${employees.find(x => x.id === employeeId)?.name}`); notify(tr('Document added to the register.')); setShowDoc(false); }}>
        <label className="form-label">{tr('Employee')}<select name="employee" required>{active.map(e => <option key={e.id} value={e.id}>{e.name} · {tr(e.department)}</option>)}</select></label>
        <div className="form-grid">
          <label className="form-label">{tr('Document type')}<select name="type">{documentTypes.map(t => <option key={t}>{tr(t)}</option>)}</select></label>
          <label className="form-label">{tr('Document number')}<input name="number" required maxLength={40} placeholder={tr('e.g. WP-4001')}/></label>
        </div>
        <div className="form-grid">
          <label className="form-label">{tr('Issue date')}<input type="date" name="issueDate" defaultValue="2024-05-01" required/></label>
          <label className="form-label">{tr('Expiry date')}<input type="date" name="expiryDate" required/></label>
        </div>
        <label className="checklist"><input type="checkbox" name="qiwa"/><span>{tr('Contract is electronically authenticated on Qiwa')}</span></label>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setShowDoc(false)}>{tr('Cancel')}</button><button className="button primary">{tr('Add document')}</button></div>
      </form>
    </Modal>}

    {showTransfer && <Modal title={tr('New transfer request')} subtitle={tr('Route a move between departments for approval.')} onClose={() => setShowTransfer(false)}>
      <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const employeeId = String(f.get('employee')); const employee = employees.find(x => x.id === employeeId); if (!employee) return; const transfer: TransferRequest = { id: newId('TR'), employeeId, fromDepartment: employee.department, toDepartment: String(f.get('toDepartment')), fromTitle: employee.title, toTitle: String(f.get('toTitle')).trim(), effectiveDate: String(f.get('effectiveDate')), reason: String(f.get('reason')).trim(), status: 'Pending' }; setTransfers([transfer, ...transfers]); log(`Created transfer request for ${employee.name}`); notify(tr('Transfer request created and awaiting approval.')); setShowTransfer(false); }}>
        <label className="form-label">{tr('Employee')}<select name="employee" required>{active.map(e => <option key={e.id} value={e.id}>{e.name} · {tr(e.department)}</option>)}</select></label>
        <div className="form-grid">
          <label className="form-label">{tr('New department')}<select name="toDepartment" required>{departments.map(d => <option key={d}>{d}</option>)}</select></label>
          <label className="form-label">{tr('New job title')}<input name="toTitle" required maxLength={80} placeholder={tr('e.g. Product Manager')}/></label>
        </div>
        <div className="form-grid">
          <label className="form-label">{tr('Effective date')}<input type="date" name="effectiveDate" defaultValue="2026-11-01" required/></label>
          <label className="form-label">{tr('Reason')}<input name="reason" required maxLength={140} placeholder={tr('Why is this move happening?')}/></label>
        </div>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setShowTransfer(false)}>{tr('Cancel')}</button><button className="button primary">{tr('Submit request')}</button></div>
      </form>
    </Modal>}
  </>;
}
