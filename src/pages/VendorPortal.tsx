import { useEffect, useState, type FormEvent } from 'react';
import { LogOut } from 'lucide-react';
import { Badge, CardHeader } from '../components/UI';
import { t } from '../lib/i18n';
import { sar } from '../lib/ksa';
import type { SessionUser } from '../lib/session';

// Client (Vendor) portal: only the client's own workers, timesheets, contracts, and billing.
// Everything shown here is filtered by the server; this page never receives other clients' data.

type Worker = { id: string; name: string; title: string; status: string; siteId: string; siteName: string };
type Row = {
  employeeId: string; name: string; siteName: string; date: string; firstIn: string | null; lastOut: string | null;
  minutesWorked: number; lateCount: number; openSession: boolean; underReview: boolean;
  decision: { status: 'approved' | 'disputed'; note: string; at: string; by: string } | null;
};
type Contract = { id: string; kind: string; title: string; status: string; startDate: string; endDate: string; value: number };
type Invoice = { id: string; number: string; period: string; issuedOn: string; dueOn: string; amount: number; vat: number; total: number; status: string };
type Req = { id: string; kind: 'incident' | 'replacement' | 'transfer'; employeeId: string; siteId?: string; details: string; status: string; createdAt: string; resolution: string };
type Portal = {
  client: { id: string; name: string; sites: Array<{ id: string; name: string; city: string }> };
  month: string; workers: Worker[]; timesheets: Row[]; contracts: Contract[]; billing: Invoice[]; requests: Req[];
};

const minutes = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;

export default function VendorPortal({ user, onSignOut }: { user: SessionUser; onSignOut: () => void }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<Portal | null>(null);
  const [error, setError] = useState('');
  const [requestKind, setRequestKind] = useState<'incident' | 'replacement' | 'transfer'>('incident');
  const [notice, setNotice] = useState('');
  const [disputing, setDisputing] = useState<string>('');
  const [disputeNote, setDisputeNote] = useState('');

  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/vendor/portal?month=${encodeURIComponent(month)}`, { credentials: 'same-origin' });
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) { setError(json.error || t('Could not load your portal.')); return; }
        setError(''); setData(json as Portal);
      } catch { if (!cancelled) setError(t('Could not load your portal.')); }
    })();
    return () => { cancelled = true; };
  }, [month, reload]);

  const load = () => setReload(n => n + 1);

  async function post(path: string, body: unknown) {
    const res = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, json };
  }

  async function decide(row: Row, decision: 'approved' | 'disputed', note = '') {
    const r = await post('/api/vendor/decisions', { employeeId: row.employeeId, date: row.date, decision, note });
    if (!r.ok) { setError(r.json.error || t('Could not save your decision.')); return; }
    setError(''); setNotice(decision === 'approved' ? t('Timesheet approved.') : t('Timesheet disputed. Agency has been notified.'));
    setDisputing(''); setDisputeNote('');
    load();
  }

  async function submitRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; // read the form before the await: React clears currentTarget after it
    const f = new FormData(form);
    const r = await post('/api/vendor/requests', { kind: String(f.get('kind') ?? ''), employeeId: String(f.get('employeeId') ?? ''), siteId: String(f.get('siteId') ?? ''), details: String(f.get('details') ?? '') });
    if (!r.ok) { setError(r.json.error || t('Could not send your request.')); return; }
    setError(''); setNotice(t('Request sent.')); form.reset(); setRequestKind('incident');
    load();
  }

  const name = (id: string) => data?.workers.find(w => w.id === id)?.name ?? id;
  const siteName = (id: string) => data?.client.sites.find(x => x.id === id)?.name ?? id;

  return (
    <main className="vendor-portal">
      <header className="vendor-header">
        <div>
          <p className="muted">{t('Client portal')}</p>
          <h1>{data?.client.name ?? t('Client portal')}</h1>
          <p className="muted">{user.name} · {user.email}</p>
        </div>
        <button className="button secondary" onClick={onSignOut}><LogOut size={16} /> {t('Sign out')}</button>
      </header>

      {error && <p className="signin-error" role="alert">{error}</p>}
      {notice && <p className="form-note" role="status">{notice}</p>}
      {!data && !error && <p className="muted">{t('Loading…')}</p>}

      {data && (<>
        <section className="card vendor-card">
          <CardHeader title={t('Your workers')} subtitle={data.client.sites.map(s => s.name).join(' · ')} />
          {data.workers.length === 0 ? <p className="muted">{t('No workers are assigned to your company yet.')}</p> : (
            <div className="table-scroll"><table><thead><tr><th>{t('Worker')}</th><th>{t('Role')}</th><th>{t('Site')}</th><th>{t('Status')}</th></tr></thead>
              <tbody>{data.workers.map(w => <tr key={w.id}><td><strong>{w.name}</strong><div className="muted">{w.id}</div></td><td>{w.title}</td><td>{w.siteName || '—'}</td><td><Badge>{t(w.status)}</Badge></td></tr>)}</tbody></table></div>
          )}
        </section>

        <section className="card vendor-card">
          <CardHeader title={t('Timesheets')} subtitle={t('Approve or dispute each day. Disputed days go back to the agency.')} action={
            <label className="form-label">{t('Month')}<input type="month" value={month} onChange={e => setMonth(e.target.value)} /></label>} />
          {data.timesheets.length === 0 ? <p className="muted">{t('No attendance recorded for this month.')}</p> : (
            <div className="table-scroll"><table><thead><tr><th>{t('Worker')}</th><th>{t('Date')}</th><th>{t('In')}</th><th>{t('Out')}</th><th>{t('Worked')}</th><th>{t('Late')}</th><th>{t('Decision')}</th><th></th></tr></thead>
              <tbody>{data.timesheets.map(r => {
                const key = `${r.employeeId}|${r.date}`;
                return (<tr key={key}>
                  <td><strong>{r.name}</strong><div className="muted">{r.siteName}</div></td>
                  <td>{r.date}</td>
                  <td>{r.firstIn ?? '—'}</td><td>{r.openSession ? t('Open') : (r.lastOut ?? '—')}</td>
                  <td>{minutes(r.minutesWorked)}</td><td>{r.lateCount || '—'}</td>
                  <td>{r.decision ? <Badge tone={r.decision.status === 'approved' ? 'green' : 'orange'}>{t(r.decision.status === 'approved' ? 'Approved' : 'Disputed')}</Badge> : <Badge tone="gray">{t('Pending')}</Badge>}{r.decision?.note && <div className="muted">{r.decision.note}</div>}</td>
                  <td className="vendor-actions">
                    {disputing === key ? (
                      <form onSubmit={e => { e.preventDefault(); decide(r, 'disputed', disputeNote); }} className="vendor-dispute">
                        <input value={disputeNote} onChange={e => setDisputeNote(e.target.value)} placeholder={t('What is wrong with this day?')} aria-label={t('Dispute reason')} required minLength={5} />
                        <button className="button" type="submit">{t('Send dispute')}</button>
                        <button className="button secondary" type="button" onClick={() => setDisputing('')}>{t('Cancel')}</button>
                      </form>
                    ) : (<>
                      <button className="button secondary" onClick={() => decide(r, 'approved')}>{t('Approve')}</button>
                      <button className="button secondary" onClick={() => { setDisputing(key); setDisputeNote(''); }}>{t('Dispute')}</button>
                    </>)}
                  </td>
                </tr>);
              })}</tbody></table></div>
          )}
        </section>

        <section className="card vendor-card">
          <CardHeader title={t('Contracts and quotations')} />
          {data.contracts.length === 0 ? <p className="muted">{t('No contracts on file.')}</p> : (
            <div className="table-scroll"><table><thead><tr><th>{t('Reference')}</th><th>{t('Type')}</th><th>{t('Title')}</th><th>{t('Status')}</th><th>{t('Period')}</th><th>{t('Value (riyals)')}</th></tr></thead>
              <tbody>{data.contracts.map(c => <tr key={c.id}><td>{c.id}</td><td>{t(c.kind)}</td><td>{c.title}</td><td><Badge>{t(c.status)}</Badge></td><td>{c.startDate} → {c.endDate}</td><td>{sar(c.value)}</td></tr>)}</tbody></table></div>
          )}
        </section>

        <section className="card vendor-card">
          <CardHeader title={t('Invoices and statements')} />
          {data.billing.length === 0 ? <p className="muted">{t('No invoices issued yet.')}</p> : (
            <div className="table-scroll"><table><thead><tr><th>{t('Invoice')}</th><th>{t('Period')}</th><th>{t('Issued')}</th><th>{t('Due')}</th><th>{t('Amount (riyals)')}</th><th>{t('VAT (riyals)')}</th><th>{t('Total (riyals)')}</th><th>{t('Status')}</th></tr></thead>
              <tbody>{data.billing.map(b => <tr key={b.id}><td>{b.number}</td><td>{b.period}</td><td>{b.issuedOn}</td><td>{b.dueOn}</td><td>{sar(b.amount)}</td><td>{sar(b.vat)}</td><td>{sar(b.total)}</td><td><Badge>{t(b.status)}</Badge></td></tr>)}</tbody></table></div>
          )}
        </section>

        <section className="card vendor-card">
          <CardHeader title={t('Incident and replacement requests')} subtitle={t('Requests go to the agency account manager.')} />
          <form className="vendor-request" onSubmit={submitRequest}>
            <label className="form-label">{t('Request type')}<select name="kind" value={requestKind} onChange={e => setRequestKind(e.target.value as 'incident' | 'replacement' | 'transfer')} required><option value="incident">{t('Incident')}</option><option value="replacement">{t('Replacement')}</option><option value="transfer">{t('Replacement / Transfer')}</option></select></label>
            <label className="form-label">{t('Worker (optional for incidents)')}<select name="employeeId" defaultValue=""><option value="">{t('No specific worker')}</option>{data.workers.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
            {requestKind === 'transfer' && <label className="form-label">{t('Move to site (one of your sites)')}<select name="siteId" defaultValue="" required><option value="" disabled>{t('Choose a site')}</option>{data.client.sites.map(x => <option key={x.id} value={x.id}>{x.name}{x.city ? ` · ${x.city}` : ''}</option>)}</select></label>}
            <label className="form-label vendor-wide">{t('Details')}<textarea name="details" required minLength={5} maxLength={1000} rows={3} /></label>
            <button className="button" type="submit">{t('Send request')}</button>
          </form>
          {data.requests.length > 0 && (
            <div className="table-scroll"><table><thead><tr><th>{t('Type')}</th><th>{t('Worker')}</th><th>{t('Details')}</th><th>{t('Status')}</th><th>{t('Sent')}</th></tr></thead>
              <tbody>{data.requests.map(r => <tr key={r.id}><td>{t(r.kind === 'incident' ? 'Incident' : r.kind === 'transfer' ? 'Replacement / Transfer' : 'Replacement')}{r.kind === 'transfer' && r.siteId && <div className="muted">{siteName(r.siteId)}</div>}</td><td>{r.employeeId ? name(r.employeeId) : '—'}</td><td>{r.details}{r.resolution && <div className="muted">{r.resolution}</div>}</td><td><Badge>{t(r.status)}</Badge></td><td>{r.createdAt.slice(0, 10)}</td></tr>)}</tbody></table></div>
          )}
        </section>
      </>)}
    </main>
  );
}
