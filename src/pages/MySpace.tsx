import { useEffect, useState, type FormEvent } from 'react';
import { useStoredState } from '../lib/store';
import { COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS, WORKSPACE_KEY, DEFAULT_WORKSPACE } from '../lib/company';
import { CalendarDays, Clock, Download, LogOut, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { Badge, CardHeader, Avatar } from '../components/UI';
import CheckInCard from '../components/CheckInCard';
import { t, currentLanguage } from '../lib/i18n';
import { changeLanguage } from '../lib/language';
import { sar } from '../lib/ksa';
import { payslipsHtml, type Payslip } from '../lib/payroll.ts';
import type { SessionUser } from '../lib/session';

type Profile = { id: string; name: string; email: string; department: string; title: string; location: string; startDate: string; status: string; leaveBalance: number; nationality: string; bankAccount: string };
type Leave = { id: string; type: string; start: string; end: string; days: number; status: 'Pending' | 'Approved' | 'Declined' };
type PaySlip = { month: string; status: string; paidAt: string | null; line: Payslip };
type Me = { profile: Profile; leave: Leave[]; payslips: PaySlip[] };

const LEAVE_TYPES = ['Annual leave', 'Personal leave', 'Sick leave'];

// One task per screen. Each tab opens a single job; the others stay out of sight.
type Task = 'today' | 'leave' | 'payslips' | 'profile';
const TASKS: { id: Task; label: string; icon: LucideIcon }[] = [
  { id: 'today', label: 'Today', icon: Clock },
  { id: 'leave', label: 'Leave', icon: CalendarDays },
  { id: 'payslips', label: 'Payslips', icon: Wallet },
  { id: 'profile', label: 'Profile', icon: UserRound },
];

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json: json as Record<string, unknown> };
}

/** Employee self-service: own profile, leave balance and requests, and own payslips. Nothing about other people. */
export default function MySpace({ user }: { user: SessionUser }) {
  const [workspaceName] = useStoredState<string>(WORKSPACE_KEY, DEFAULT_WORKSPACE);
  const [companyAddress] = useStoredState<string>(COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaveType, setLeaveType] = useState(LEAVE_TYPES[0]);
  const [task, setTask] = useState<Task>('today');
  const [, setLanguageTick] = useState(0);

  async function load() {
    const r = await call('GET', '/api/me');
    if (r.ok) { setMe(r.json as unknown as Me); setError(''); }
    else setError(typeof r.json.error === 'string' ? t(r.json.error) : t('Could not load your record.'));
  }

  // First load in a promise chain, so the effect body does not set state directly.
  useEffect(() => {
    let cancelled = false;
    call('GET', '/api/me').then(r => {
      if (cancelled) return;
      if (r.ok) { setMe(r.json as unknown as Me); setError(''); }
      else setError(typeof r.json.error === 'string' ? t(r.json.error) : t('Could not load your record.'));
    });
    return () => { cancelled = true; };
  }, []);

  async function requestLeave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true); setError(''); setNotice('');
    const r = await call('POST', '/api/me/leave', { type: leaveType, start: String(f.get('start') ?? ''), end: String(f.get('end') ?? '') });
    setBusy(false);
    if (r.ok) { form.reset(); setNotice(t('Request sent. Your manager will review it.')); await load(); }
    else setError(typeof r.json.error === 'string' ? t(r.json.error) : t('Could not send the request.'));
  }

  function downloadPayslip(slip: PaySlip) {
    const html = payslipsHtml({ month: slip.month }, [slip.line], `${workspaceName}, ${companyAddress}`);
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `payslip-${slip.month}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function switchLanguage() {
    const next = currentLanguage() === 'ar' ? 'en' : 'ar';
    void changeLanguage(next);
    setLanguageTick(n => n + 1);
  }

  const pending = me ? me.leave.filter(l => l.status === 'Pending').length : 0;
  const firstName = me ? me.profile.name.split(' ')[0] : '';

  return <div className="self-space">
    <header className="page-intro self-head">
      <div>
        <div className="eyebrow">{t('YOUR OWN RECORDS')}</div>
        <h1>{t('My space')}<span className="heading-dot">.</span></h1>
        <p>{t('Your profile, leave and payslips. Only you see this page.')}</p>
      </div>
      <button className="button secondary" onClick={switchLanguage}>{currentLanguage() === 'ar' ? 'English' : 'العربية'}</button>
    </header>

    {error && <p className="signin-error" role="alert">{error}</p>}
    {notice && <p className="form-note" role="status">{notice}</p>}

    {!me && !error && <div className="loading-state">{t('Loading…')}</div>}

    {me && <>
      <nav className="self-tabs" role="tablist" aria-label={t('My space sections')}>
        {TASKS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" id={`self-tab-${id}`} aria-selected={task === id} aria-controls="self-panel"
            tabIndex={task === id ? 0 : -1} className={`self-tab ${task === id ? 'selected' : ''}`} onClick={() => setTask(id)}>
            <Icon size={20} aria-hidden="true"/>
            <span>{t(label)}</span>
          </button>
        ))}
      </nav>

      <div role="tabpanel" id="self-panel" aria-labelledby={`self-tab-${task}`} className="self-panel">
        {task === 'today' && <>
          <section className="card self-hello">
            <Avatar name={me.profile.name} size="large"/>
            <div>
              <h2>{t('Hello')}, {firstName}</h2>
              <p>{me.profile.title} · {me.profile.department}</p>
            </div>
          </section>

          <CheckInCard />

          <section className="card self-next-step">
            <CardHeader title={t('Next step')} subtitle={pending > 0 ? t('Your leave request is waiting for approval.') : t('Nothing is waiting for you.')}/>
            <div className="self-actions">
              <button className="button primary" type="button" onClick={() => setTask('leave')}><CalendarDays size={15}/>{t('Request leave')}</button>
              <div className="self-balance"><span>{t('Annual leave left (days)')}</span><strong>{me.profile.leaveBalance}</strong></div>
            </div>
          </section>
        </>}

        {task === 'leave' && <>
          <section className="card">
            <CardHeader title={t('Request leave')} subtitle={t('Requests are checked for dates, overlaps and your leave balance before they are sent.')}/>
            <form className="form-grid self-form" onSubmit={requestLeave}>
              <label className="form-label">{t('Leave type')}<select value={leaveType} onChange={e => setLeaveType(e.target.value)}>{LEAVE_TYPES.map(x => <option key={x} value={x}>{t(x)}</option>)}</select></label>
              <label className="form-label">{t('Start date')}<input name="start" type="date" required/></label>
              <label className="form-label">{t('End date')}<input name="end" type="date" required/></label>
              <div><button className="button primary self-big" type="submit" disabled={busy}><CalendarDays size={15}/>{t('Send request')}</button></div>
            </form>
          </section>

          <section className="card">
            <CardHeader title={t('My requests')} subtitle={t('Leave you have asked for and what happened to it.')}/>
            <div className="table-scroll" style={{ marginTop: 12 }}>
              <table>
                <thead><tr><th>{t('Leave type')}</th><th>{t('Start date')}</th><th>{t('End date')}</th><th>{t('Working days')}</th><th>{t('Status')}</th></tr></thead>
                <tbody>{me.leave.length === 0 ? <tr><td colSpan={5} className="muted">{t('No leave requests yet.')}</td></tr> : me.leave.map(l => <tr key={l.id}><td>{t(l.type)}</td><td>{l.start}</td><td>{l.end}</td><td>{l.days}</td><td><Badge tone={l.status === 'Approved' ? 'green' : l.status === 'Declined' ? 'red' : 'orange'}>{t(l.status)}</Badge></td></tr>)}</tbody>
              </table>
            </div>
          </section>
        </>}

        {task === 'payslips' && <section className="card">
          <CardHeader title={t('My payslips')} subtitle={t('Shown after payroll for the month is approved.')}/>
          {me.payslips.length === 0 && <p className="muted self-empty">{t('No payslips yet.')}</p>}
          <ul className="self-slips">
            {me.payslips.map(p => <li key={p.month} className="self-slip">
              <div>
                <strong>{p.month}</strong>
                <Badge tone={p.status === 'Paid' ? 'green' : 'orange'}>{t(p.status)}</Badge>
              </div>
              <div className="self-slip-amount"><span>{t('Net pay')}</span><strong>{sar(p.line.net)}</strong></div>
              <button className="button secondary self-big" onClick={() => downloadPayslip(p)}><Download size={15}/>{t('Download')}</button>
            </li>)}
          </ul>
        </section>}

        {task === 'profile' && <section className="card">
          <CardHeader title={me.profile.name} subtitle={`${me.profile.title} · ${me.profile.department} · ${me.profile.id}`} action={<Avatar name={me.profile.name} size="large"/>}/>
          <div className="stat-grid" style={{ marginTop: 12 }}>
            <div className="stat"><span>{t('Annual leave left (days)')}</span><strong>{me.profile.leaveBalance}</strong></div>
            <div className="stat"><span>{t('Start date')}</span><strong>{me.profile.startDate}</strong></div>
            <div className="stat"><span>{t('Status')}</span><strong>{t(me.profile.status)}</strong></div>
            <div className="stat"><span>{t('Bank account')}</span><strong>{me.profile.bankAccount || t('Not set')}</strong></div>
          </div>
        </section>}
      </div>
    </>}

    <p className="form-note"><LogOut size={13}/> {user.name} · {user.email}</p>
  </div>;
}
