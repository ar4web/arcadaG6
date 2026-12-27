import { useEffect, useState, type FormEvent } from 'react';
import { useStoredState } from '../lib/store';
import { COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS, WORKSPACE_KEY, DEFAULT_WORKSPACE } from '../lib/company';
import { CalendarDays, Download, LogOut } from 'lucide-react';
import { Badge, CardHeader, Avatar } from '../components/UI';
import CheckInCard from '../components/CheckInCard';
import { t, setLanguage, applyDocumentLanguage, currentLanguage } from '../lib/i18n';
import { sar } from '../lib/ksa';
import { payslipsHtml, type Payslip } from '../lib/payroll.ts';
import type { SessionUser } from '../lib/session';

type Profile = { id: string; name: string; email: string; department: string; title: string; location: string; startDate: string; status: string; leaveBalance: number; nationality: string; bankAccount: string };
type Leave = { id: string; type: string; start: string; end: string; days: number; status: 'Pending' | 'Approved' | 'Declined' };
type PaySlip = { month: string; status: string; paidAt: string | null; line: Payslip };
type Me = { profile: Profile; leave: Leave[]; payslips: PaySlip[] };

const LEAVE_TYPES = ['Annual leave', 'Personal leave', 'Sick leave'];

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
    setLanguage(next);
    setLanguageTick(n => n + 1);
    applyDocumentLanguage(next);
    try { localStorage.setItem('arcada-language-v1', JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  return <div className="page-stack self-space" style={{ padding: 24, maxWidth: 1040, margin: '0 auto' }}>
    <div className="page-intro"><div><div className="eyebrow">{t('YOUR OWN RECORDS')}</div><h1>{t('My space')}<span className="heading-dot">.</span></h1><p>{t('Your profile, leave and payslips. Only you see this page.')}</p></div>
      <div className="page-actions"><button className="button secondary" onClick={switchLanguage}>{currentLanguage() === 'ar' ? 'English' : 'العربية'}</button></div></div>

    {error && <p className="signin-error" role="alert">{error}</p>}
    {notice && <p className="form-note" role="status">{notice}</p>}

    {!me && !error && <div className="loading-state">{t('Loading…')}</div>}

    {me && <>
      <section className="card">
        <CardHeader title={me.profile.name} subtitle={`${me.profile.title} · ${me.profile.department} · ${me.profile.id}`} action={<Avatar name={me.profile.name} size="large"/>}/>
        <div className="stat-grid" style={{ marginTop: 12 }}>
          <div className="stat"><span>{t('Annual leave left (days)')}</span><strong>{me.profile.leaveBalance}</strong></div>
          <div className="stat"><span>{t('Start date')}</span><strong>{me.profile.startDate}</strong></div>
          <div className="stat"><span>{t('Status')}</span><strong>{t(me.profile.status)}</strong></div>
          <div className="stat"><span>{t('Bank account')}</span><strong>{me.profile.bankAccount || t('Not set')}</strong></div>
        </div>
      </section>

      <CheckInCard />

      <section className="card">
        <CardHeader title={t('Request leave')} subtitle={t('Requests are checked for dates, overlaps and your leave balance before they are sent.')}/>
        <form className="form-grid self-form" onSubmit={requestLeave}>
          <label className="form-label">{t('Leave type')}<select value={leaveType} onChange={e => setLeaveType(e.target.value)}>{LEAVE_TYPES.map(x => <option key={x} value={x}>{t(x)}</option>)}</select></label>
          <label className="form-label">{t('Start date')}<input name="start" type="date" required/></label>
          <label className="form-label">{t('End date')}<input name="end" type="date" required/></label>
          <div><button className="button primary" type="submit" disabled={busy}><CalendarDays size={15}/>{t('Send request')}</button></div>
        </form>
        <div className="table-scroll" style={{ marginTop: 16 }}>
          <table>
            <thead><tr><th>{t('Leave type')}</th><th>{t('Start date')}</th><th>{t('End date')}</th><th>{t('Working days')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{me.leave.length === 0 ? <tr><td colSpan={5} className="muted">{t('No leave requests yet.')}</td></tr> : me.leave.map(l => <tr key={l.id}><td>{t(l.type)}</td><td>{l.start}</td><td>{l.end}</td><td>{l.days}</td><td><Badge tone={l.status === 'Approved' ? 'green' : l.status === 'Declined' ? 'red' : 'orange'}>{t(l.status)}</Badge></td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <CardHeader title={t('My payslips')} subtitle={t('Shown after payroll for the month is approved.')}/>
        <div className="table-scroll">
          <table>
            <thead><tr><th>{t('Pay month')}</th><th>{t('Gross pay')}</th><th>{t('GOSI (employee)')}</th><th>{t('Net pay')}</th><th>{t('Status')}</th><th>{t('Payslip')}</th></tr></thead>
            <tbody>{me.payslips.length === 0 ? <tr><td colSpan={6} className="muted">{t('No payslips yet.')}</td></tr> : me.payslips.map(p => <tr key={p.month}>
              <td>{p.month}</td><td>{sar(p.line.gross)}</td><td>{sar(p.line.gosiEmployee)}</td><td><strong>{sar(p.line.net)}</strong></td>
              <td><Badge tone={p.status === 'Paid' ? 'green' : 'orange'}>{t(p.status)}</Badge></td>
              <td><button className="button secondary compact" onClick={() => downloadPayslip(p)}><Download size={14}/>{t('Download')}</button></td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </>}
    <p className="form-note"><LogOut size={13}/> {user.name} · {user.email}</p>
  </div>;
}
