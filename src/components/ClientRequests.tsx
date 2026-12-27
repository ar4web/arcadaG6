// Staff inbox for client-company requests and disputed timesheets. Admin and Manager only.
// A Vendor "Transfer" request opens the transfer form already filled in for that client, site and worker.
import { useEffect, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { Badge, CardHeader } from './UI';
import type { Directory, TransferPrefill } from './TransferWorker';
import './transfer.css';

type Req = {
  id: string; kind: 'incident' | 'replacement' | 'transfer'; employeeId: string; siteId: string; details: string;
  status: string; createdAt: string; resolution: string; clientId: string; clientName: string; by: string;
};
type Dispute = { employeeId: string; date: string; note: string; at: string; by: string; clientName: string };
type Inbox = { requests: Req[]; disputes: Dispute[] };

const KIND_LABEL: Record<Req['kind'], string> = { incident: 'Incident', replacement: 'Replacement', transfer: 'Replacement / Transfer' };

async function fetchInbox(): Promise<{ inbox: Inbox; dir: Directory }> {
  const [a, b] = await Promise.all([
    fetch('/api/client-portal/inbox', { credentials: 'same-origin' }),
    fetch('/api/client-assignments', { credentials: 'same-origin' }),
  ]);
  if (!a.ok || !b.ok) throw new Error('failed');
  return { inbox: await a.json(), dir: await b.json() };
}

export function ClientRequests({ employees, onReassign }: { employees: { id: string; name: string }[]; onReassign: (p: TransferPrefill) => void }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [dir, setDir] = useState<Directory | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const { inbox: nextInbox, dir: nextDir } = await fetchInbox();
      setInbox(nextInbox);
      setDir(nextDir);
      setError('');
    } catch {
      setError(tr('Could not load client requests.'));
    }
  };
  useEffect(() => {
    let alive = true;
    fetchInbox()
      .then(({ inbox: nextInbox, dir: nextDir }) => { if (alive) { setInbox(nextInbox); setDir(nextDir); } })
      .catch(() => { if (alive) setError(tr('Could not load client requests.')); });
    return () => { alive = false; };
  }, []);

  const nameOf = (id: string) => employees.find(e => e.id === id)?.name ?? id;
  const siteOf = (clientId: string, siteId: string) => dir?.clients.find(c => c.id === clientId)?.sites.find(s => s.id === siteId)?.name ?? siteId;
  const openRequests = inbox?.requests.filter(r => r.status !== 'resolved') ?? [];

  const resolve = async (id: string) => {
    if (resolution.trim().length < 3) { setError(tr('Write how the request was resolved (at least 3 characters).')); return; }
    setBusy(true);
    try {
      const res = await fetch(`/api/client-portal/requests/${encodeURIComponent(id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ resolution }),
      });
      if (!res.ok) throw new Error('failed');
      setOpen(null); setResolution('');
      await load();
    } catch {
      setError(tr('Could not save the resolution.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card client-requests" aria-label={tr('Client requests')}>
      <CardHeader
        title={tr('Client requests')}
        subtitle={tr('Replacement, transfer and incident requests from client companies, and disputed timesheets.')}
        action={<Badge tone={openRequests.length ? 'orange' : 'gray'}>{tr('{count} open').replace('{count}', String(openRequests.length))}</Badge>}
      />
      {error && <p className="transfer-alert" role="alert">{error}</p>}
      {!inbox && !error && <p className="muted">{tr('Loading…')}</p>}
      {inbox && openRequests.length === 0 && <p className="muted">{tr('No client requests are waiting.')}</p>}
      {openRequests.length > 0 && (
        <ul className="request-list">
          {openRequests.map(r => (
            <li key={r.id} className="request-item">
              <div className="request-head">
                <Badge tone={r.kind === 'transfer' ? 'orange' : 'gray'}>{tr(KIND_LABEL[r.kind])}</Badge>
                <strong>{r.clientName}</strong>
                <small className="muted">{r.id} · {r.createdAt.slice(0, 10)}</small>
              </div>
              {r.employeeId && <p className="request-meta">{tr('Worker')}: <strong>{nameOf(r.employeeId)}</strong>{r.siteId ? ` · ${tr('Site')}: ${siteOf(r.clientId, r.siteId)}` : ''}</p>}
              <p className="request-details">{r.details}</p>
              <div className="request-actions">
                {r.kind === 'transfer' && r.employeeId && (
                  <button className="button primary" onClick={() => onReassign({ employeeIds: [r.employeeId], clientId: r.clientId, siteId: r.siteId, reason: r.details, requestId: r.id })}>
                    {tr('Reassign / Transfer Worker')}
                  </button>
                )}
                <button className="button secondary" aria-expanded={open === r.id} onClick={() => { setOpen(open === r.id ? null : r.id); setResolution(''); }}>
                  {tr('Resolve')}
                </button>
              </div>
              {open === r.id && (
                <div className="request-resolve">
                  <label className="form-label">{tr('How was it resolved?')}
                    <input value={resolution} onChange={e => setResolution(e.target.value)} maxLength={300} />
                  </label>
                  <button className="button primary" disabled={busy} onClick={() => resolve(r.id)}>{tr('Save resolution')}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {inbox && inbox.disputes.length > 0 && (
        <>
          <h4 className="request-subhead">{tr('Disputed timesheets')}</h4>
          <ul className="request-list">
            {inbox.disputes.map(d => (
              <li key={`${d.employeeId}-${d.date}`} className="request-item">
                <div className="request-head"><Badge tone="red">{tr('Disputed')}</Badge><strong>{nameOf(d.employeeId)}</strong><small className="muted">{d.date} · {d.clientName}</small></div>
                {d.note && <p className="request-details">{d.note}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
