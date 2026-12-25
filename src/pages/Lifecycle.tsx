import { useState } from 'react';
import { FileBadge, ArrowRightLeft, DoorOpen, Plus, Check, X, TriangleAlert, Clock3, ShieldCheck, MoonStar } from 'lucide-react';
import { Avatar, Badge, CardHeader, EmptyState, Modal } from '../components/UI';
import { departments, onboardingTasks, shortDate, type Employee, type EmployeeDocument, type TransferRequest } from '../lib/data';
import { documentStatus, eosb, sar, workspaceToday } from '../lib/ksa';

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
  const [onboardId, setOnboardId] = useState(employees.find(e => e.status !== 'Exited')?.id ?? '');
  const [offboardId, setOffboardId] = useState(employees.find(e => e.status === 'Exited')?.id ?? '');

  const active = employees.filter(e => e.status !== 'Exited');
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
    offboardingEmployee?.salary ?? 0,
    'article84',
  );

  function toggleOnboarding(employeeId: string, task: string) {
    const current = onboarding[employeeId] ?? [];
    const next = current.includes(task) ? current.filter(t => t !== task) : [...current, task];
    setOnboarding({ ...onboarding, [employeeId]: next });
    log(`${next.includes(task) ? 'Completed' : 'Reopened'} onboarding task "${task}" for ${employeeId}`);
    notify(next.includes(task) ? 'Onboarding task completed.' : 'Onboarding task reopened.');
  }

  function toggleOffboarding(employeeId: string, task: string) {
    const current = offboarding[employeeId] ?? [];
    const next = current.includes(task) ? current.filter(t => t !== task) : [...current, task];
    setOffboarding({ ...offboarding, [employeeId]: next });
    log(`${next.includes(task) ? 'Completed' : 'Reopened'} offboarding task "${task}" for ${employeeId}`);
    notify(next.includes(task) ? 'Offboarding task completed.' : 'Offboarding task reopened.');
  }

  function decideTransfer(id: string, status: 'Approved' | 'Declined') {
    const transfer = transfers.find(t => t.id === id);
    if (!transfer) return;
    setTransfers(transfers.map(t => t.id === id ? { ...t, status } : t));
    log(`Transfer ${id} ${status.toLowerCase()}`);
    if (status === 'Declined') { notify('Transfer request declined.'); return; }
    notify(transfer.effectiveDate <= workspaceToday() ? 'Transfer approved and applied.' : `Transfer approved. It applies on ${shortDate(transfer.effectiveDate)}.`);
  }

  return <>
    <div className="page-intro">
      <div>
        <div className="eyebrow">HIRE TO FINAL EXIT</div>
        <h1>Employee lifecycle<span className="heading-dot">.</span></h1>
        <p>Documents, onboarding, transfers and offboarding in one controlled journey.</p>
      </div>
      <div className="page-actions">
        <button className="button secondary" onClick={() => setShowTransfer(true)}><ArrowRightLeft size={16}/>New transfer</button>
        <button className="button primary" onClick={() => setShowDoc(true)}><Plus size={16}/>Add document</button>
      </div>
    </div>

    <div className="dashboard-toolbar">
      <div className="page-tabs" role="tablist" aria-label="Lifecycle area">
        {tabs.map(t => <button role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} key={t} onClick={() => setTab(t)}>{t}{t === 'Transfers' && pendingTransfers.length > 0 && <span className="tab-count">{pendingTransfers.length}</span>}</button>)}
      </div>
      <span className="muted">Saudi worker lifecycle · Qiwa · GOSI · Muqeem</span>
    </div>

    {tab === 'Documents' && <>
      <div className="mini-stats">
        <div><FileBadge size={20}/><span>Documents on file<strong>{docs.length}</strong></span></div>
        <div><Clock3 size={20}/><span>Expiring in 60 days<strong>{expiring}</strong></span></div>
        <div><TriangleAlert size={20}/><span>Expired<strong>{expired}</strong></span></div>
        <div><ShieldCheck size={20}/><span>Qiwa-authenticated<strong>{docs.length - unauthenticated}</strong></span></div>
      </div>
      <section className="card">
        <CardHeader title="Document register" subtitle="Track residency, work permits and professional certificates, with Qiwa contract authentication status." tip="Only Saudi employees with an electronically authenticated Qiwa contract count toward Nitaqat." action={<select aria-label="Document filter" value={docFilter} onChange={e => setDocFilter(e.target.value)}>{['All documents','Expiring soon','Expired','Unauthenticated'].map(f => <option key={f}>{f}</option>)}</select>}/>
        <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Document</th><th>Number</th><th>Expiry</th><th>Status</th><th>Qiwa</th></tr></thead><tbody>
          {filteredDocs.slice(0, 60).map(d => <tr key={d.id}>
            <td><div className="person-cell"><Avatar name={d.employee?.name ?? 'Former employee'} index={0}/><span><strong>{d.employee?.name ?? 'Former employee'}</strong><small>{d.employee?.department}</small></span></div></td>
            <td><strong>{d.type}</strong></td><td>{d.number}</td><td>{shortDate(d.expiryDate)}</td>
            <td><Badge tone={d.status === 'Expired' ? 'orange' : d.status === 'Expiring soon' ? 'orange' : 'green'}>{d.status === 'Expiring soon' ? `${d.status} · ${d.daysLeft}d` : d.status}</Badge></td>
            <td>{d.qiwaAuthenticated ? <Badge tone="green">Authenticated</Badge> : <button className="text-link" onClick={() => { setDocuments(documents.map(x => x.id === d.id ? { ...x, qiwaAuthenticated: true } : x)); log(`Marked ${d.type} for ${d.employee?.name} as Qiwa authenticated`); notify('Document marked as Qiwa-authenticated (local record).'); }}>Mark authenticated<Check size={13}/></button>}</td>
          </tr>)}
        </tbody></table></div>
        {filteredDocs.length === 0 && <EmptyState title="Nothing here">No documents match this filter.</EmptyState>}
        {filteredDocs.length > 60 && <p className="table-footnote">Showing the first 60 of {filteredDocs.length} documents.</p>}
      </section>
    </>}

    {tab === 'Onboarding' && <>
      <section className="card compliance-card">
        <CardHeader title="Onboarding checklist" subtitle="A consistent first-month path for every new joiner." action={<select aria-label="Onboarding employee" value={onboardingEmployee?.id ?? ''} onChange={e => setOnboardId(e.target.value)}>{active.map(e => <option key={e.id} value={e.id}>{e.name} · {e.department}</option>)}</select>}/>
        {onboardingEmployee && <>
          <div className="progress-line"><span>Onboarding progress</span><strong>{onboarding[onboardingEmployee.id]?.length ?? 0} / {onboardingTasks.length}</strong><div className="reason-track"><span style={{ width: `${((onboarding[onboardingEmployee.id]?.length ?? 0) / onboardingTasks.length) * 100}%` }}/></div></div>
          <div className="checklist">{onboardingTasks.map(task => { const done = (onboarding[onboardingEmployee.id] ?? []).includes(task); return <label key={task}><input type="checkbox" checked={done} onChange={() => toggleOnboarding(onboardingEmployee.id, task)}/><span>{task}</span>{done && <Badge tone="green">Done</Badge>}</label>; })}</div>
        </>}
      </section>
      <div className="methodology"><MoonStar size={20}/><div><strong>Linked to government services</strong><p>Qiwa contract documentation, GOSI registration and Muqeem residency steps are tracked here as local checklist items. Production connectivity requires approved access to each service.</p></div></div>
    </>}

    {tab === 'Transfers' && <>
      <section className="card">
        <CardHeader title="Transfer requests" subtitle="Move people between departments with a recorded approval decision." action={<button className="button secondary compact" onClick={() => setShowTransfer(true)}><Plus size={14}/>New transfer</button>}/>
        <div className="table-scroll"><table><thead><tr><th>Employee</th><th>From → To</th><th>Effective</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {transfers.map(t => { const e = employees.find(x => x.id === t.employeeId); return <tr key={t.id}>
            <td><div className="person-cell"><Avatar name={e?.name ?? 'Former employee'} index={0}/><span><strong>{e?.name ?? 'Former employee'}</strong><small>{e?.title}</small></span></div></td>
            <td><strong>{t.fromDepartment}</strong><small> → {t.toDepartment} · {t.toTitle}</small></td>
            <td>{shortDate(t.effectiveDate)}</td><td>{t.reason}</td>
            <td><Badge tone={t.status === 'Approved' ? 'green' : t.status === 'Pending' ? 'orange' : 'gray'}>{t.status === 'Approved' && !t.applied && t.effectiveDate > workspaceToday() ? `Scheduled · ${shortDate(t.effectiveDate)}` : t.status}</Badge></td>
            <td>{t.status === 'Pending' ? <div className="table-actions"><button className="approve-button" title="Approve transfer" aria-label={`Approve transfer for ${e?.name}`} onClick={() => decideTransfer(t.id, 'Approved')}><Check size={16}/></button><button className="icon-button danger-hover" title="Decline transfer" aria-label={`Decline transfer for ${e?.name}`} onClick={() => decideTransfer(t.id, 'Declined')}><X size={16}/></button></div> : <span className="muted">Reviewed</span>}</td>
          </tr>; })}
        </tbody></table></div>
        {transfers.length === 0 && <EmptyState title="No transfers">Create a transfer request to move someone between departments.</EmptyState>}
      </section>
    </>}

    {tab === 'Offboarding' && <>
      <div className="mini-stats">
        <div><DoorOpen size={20}/><span>Exited employees<strong>{exited.length}</strong></span></div>
        <div><ShieldCheck size={20}/><span>Estimated EOSB liability<strong>{sar(exited.reduce((sum, e) => sum + eosb((new Date(`${e.exitDate ?? workspaceToday()}T12:00:00`).getTime() - new Date(`${e.startDate}T12:00:00`).getTime()) / 31557600000, e.salary, 'article84').award, 0))}</strong></span></div>
        <div><FileBadge size={20}/><span>Final settlements reviewed<strong>{Object.keys(offboarding).length}</strong></span></div>
      </div>
      <section className="card compliance-card">
        <CardHeader title="Final settlement review" subtitle="End-of-service estimate and offboarding controls for each leaver." action={<select aria-label="Offboarding employee" value={offboardingEmployee?.id ?? ''} onChange={e => setOffboardId(e.target.value)}>{exited.map(e => <option key={e.id} value={e.id}>{e.name} · {e.exitDate}</option>)}</select>}/>
        {offboardingEmployee && <>
          <div className="result-panel">
            <span className="result-label">Article 84 estimate · {settlement.years.toFixed(1)} years of service</span>
            <strong className="result-value">{sar(settlement.award)}</strong>
            <div className="result-rows">
              <div><span>Basic wage</span><strong>{sar(settlement.wage)}</strong></div>
              <div><span>Base award ({settlement.baseMonths.toFixed(1)} months)</span><strong>{sar(settlement.baseAward)}</strong></div>
              <div><span>Exit reason</span><strong>{offboardingEmployee.exitReason ?? '—'}</strong></div>
            </div>
          </div>
          <div className="checklist">{offboardingTasks.map(task => { const done = (offboarding[offboardingEmployee.id] ?? []).includes(task); return <label key={task}><input type="checkbox" checked={done} onChange={() => toggleOffboarding(offboardingEmployee.id, task)}/><span>{task}</span>{done && <Badge tone="green">Done</Badge>}</label>; })}</div>
        </>}
      </section>
      <div className="methodology"><DoorOpen size={20}/><div><strong>Offboarding boundary</strong><p>EOSB is an estimate from the shared engine; it is not a settlement instruction. GOSI closure and Muqeem cancellation must be completed in the official portals.</p></div></div>
    </>}

    {showDoc && <Modal title="Add employee document" subtitle="Record a passport, residency, permit or certificate." onClose={() => setShowDoc(false)}>
      <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const employeeId = String(f.get('employee')); const expiryDate = String(f.get('expiryDate')); if (!expiryDate) { notify('Please choose an expiry date.'); return; } const doc: EmployeeDocument = { id: `DOC-${Date.now().toString().slice(-7)}`, employeeId, type: String(f.get('type')), number: String(f.get('number')).trim(), issueDate: String(f.get('issueDate')), expiryDate, qiwaAuthenticated: f.get('qiwa') === 'on' }; setDocuments([...documents, doc]); log(`Added ${doc.type} document for ${employees.find(x => x.id === employeeId)?.name}`); notify('Document added to the register.'); setShowDoc(false); }}>
        <label className="form-label">Employee<select name="employee" required>{active.map(e => <option key={e.id} value={e.id}>{e.name} · {e.department}</option>)}</select></label>
        <div className="form-grid">
          <label className="form-label">Document type<select name="type">{documentTypes.map(t => <option key={t}>{t}</option>)}</select></label>
          <label className="form-label">Document number<input name="number" required maxLength={40} placeholder="e.g. WP-4001"/></label>
        </div>
        <div className="form-grid">
          <label className="form-label">Issue date<input type="date" name="issueDate" defaultValue="2024-05-01" required/></label>
          <label className="form-label">Expiry date<input type="date" name="expiryDate" required/></label>
        </div>
        <label className="checklist"><input type="checkbox" name="qiwa"/><span>Contract is electronically authenticated on Qiwa</span></label>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setShowDoc(false)}>Cancel</button><button className="button primary">Add document</button></div>
      </form>
    </Modal>}

    {showTransfer && <Modal title="New transfer request" subtitle="Route a move between departments for approval." onClose={() => setShowTransfer(false)}>
      <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const employeeId = String(f.get('employee')); const employee = employees.find(x => x.id === employeeId); if (!employee) return; const transfer: TransferRequest = { id: `TR-${Date.now().toString().slice(-6)}`, employeeId, fromDepartment: employee.department, toDepartment: String(f.get('toDepartment')), fromTitle: employee.title, toTitle: String(f.get('toTitle')).trim(), effectiveDate: String(f.get('effectiveDate')), reason: String(f.get('reason')).trim(), status: 'Pending' }; setTransfers([transfer, ...transfers]); log(`Created transfer request for ${employee.name}`); notify('Transfer request created and awaiting approval.'); setShowTransfer(false); }}>
        <label className="form-label">Employee<select name="employee" required>{active.map(e => <option key={e.id} value={e.id}>{e.name} · {e.department}</option>)}</select></label>
        <div className="form-grid">
          <label className="form-label">New department<select name="toDepartment" required>{departments.map(d => <option key={d}>{d}</option>)}</select></label>
          <label className="form-label">New job title<input name="toTitle" required maxLength={80} placeholder="e.g. Product Manager"/></label>
        </div>
        <div className="form-grid">
          <label className="form-label">Effective date<input type="date" name="effectiveDate" defaultValue="2026-11-01" required/></label>
          <label className="form-label">Reason<input name="reason" required maxLength={140} placeholder="Why is this move happening?"/></label>
        </div>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setShowTransfer(false)}>Cancel</button><button className="button primary">Submit request</button></div>
      </form>
    </Modal>}
  </>;
}
