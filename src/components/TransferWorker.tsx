// Reassign / Transfer Worker. Admin and Manager only (the server refuses every other role with 403).
// One worker or a batch. The preview shows the old period closing the day before the effective date and the
// new period starting on it. Nothing is saved until "Apply transfer" is pressed.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { t as tr } from '../lib/i18n';
import { Badge, Modal } from './UI';
import { loadWorkspace } from '../lib/session';
import './transfer.css';
import { CLOSED_STATUSES } from '../lib/status.ts';

export type Site = { id: string; name: string; city?: string };
export type ClientCompany = { id: string; name: string; sites: Site[] };
export type DirectoryWorker = { id: string; name: string; title: string; status: string; clientId: string; clientName: string; siteId: string; siteName: string };
export type Directory = { today: string; clients: ClientCompany[]; workers: DirectoryWorker[] };
export type PlanRow = {
  employeeId: string; name: string; status: 'change' | 'unchanged' | 'blocked'; code?: string;
  from?: { clientId: string; siteId: string } | null; to?: { clientId: string; siteId: string };
  closesOn?: string | null; opensOn?: string; scheduled?: boolean; backdated?: boolean;
  conflicts?: { date: string; status: string; clientId: string }[];
};
export type TransferPrefill = { employeeIds?: string[]; clientId?: string; siteId?: string; reason?: string; requestId?: string };

const BACKDATE_DAYS = 31;
const FUTURE_DAYS = 365;

// Server error codes shown as sentences. Keep these literal so the Arabic dictionary can find them.
const FORM_ERRORS: Record<string, string> = {
  no_workers: 'Choose at least one worker.',
  too_many_workers: 'Choose up to 100 workers at a time.',
  unknown_client: 'Choose a client company.',
  unknown_site: 'Choose a site of that client company.',
  bad_date: 'Use a real date like 2026-12-31.',
  date_too_early: 'Backdating is limited to 31 days.',
  date_too_late: 'Schedule at most 365 days ahead.',
  reason_short: 'Write the reason for the transfer (at least 5 characters).',
  bad_rate: 'The billing rate must be between 0 and 100000.',
  bad_shift: 'Enter both shift times as HH:MM.',
};
const ROW_REASONS: Record<string, string> = {
  worker_exited: 'This worker has left the company.',
  unknown_worker: 'Worker not found.',
  decisions_exist: 'Timesheets for the other client are already approved or disputed on or after this date.',
};

/** Calendar arithmetic on YYYY-MM-DD, independent of the viewer's time zone. */
function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function TransferWorker({ prefill, onClose }: { prefill?: TransferPrefill; onClose: () => void }) {
  const [dir, setDir] = useState<Directory | null>(null);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let alive = true;
    fetch('/api/client-assignments', { credentials: 'same-origin' })
      .then(async r => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error ?? 'load failed');
        return body as Directory;
      })
      .then(d => { if (alive) setDir(d); })
      .catch(() => { if (alive) setLoadError(tr('Could not load the workers and client companies.')); });
    return () => { alive = false; };
  }, []);
  return (
    <Modal wide title={tr('Reassign / Transfer Worker')} subtitle={tr('Move workers to another client company and site. Past timesheets stay with the company they were worked for.')} onClose={onClose}>
      {loadError && <p className="transfer-alert" role="alert">{loadError}</p>}
      {!dir && !loadError && <p className="muted">{tr('Loading…')}</p>}
      {dir && <TransferForm dir={dir} prefill={prefill} onClose={onClose} />}
    </Modal>
  );
}

function TransferForm({ dir, prefill, onClose }: { dir: Directory; prefill?: TransferPrefill; onClose: () => void }) {
  const eligible = useMemo(() => dir.workers.filter(w => !CLOSED_STATUSES.includes(w.status)), [dir.workers]);
  const firstClient = dir.clients[0];
  const startClient = dir.clients.find(c => c.id === prefill?.clientId) ?? firstClient;
  const startSite = startClient?.sites.find(s => s.id === prefill?.siteId) ?? startClient?.sites[0];

  const [selected, setSelected] = useState<string[]>(() => (prefill?.employeeIds ?? []).filter(id => eligible.some(w => w.id === id)));
  const [clientId, setClientId] = useState(startClient?.id ?? '');
  const [siteId, setSiteId] = useState(startSite?.id ?? '');
  const [effective, setEffective] = useState(dir.today);
  const [rate, setRate] = useState('');
  const [shiftStart, setShiftStart] = useState('');
  const [shiftEnd, setShiftEnd] = useState('');
  const [reason, setReason] = useState(prefill?.reason ?? '');
  const [preview, setPreview] = useState<{ rows: PlanRow[]; ready: boolean; effectiveDate: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<number | null>(null);

  const client = dir.clients.find(c => c.id === clientId);
  const clientName = (id: string) => dir.clients.find(c => c.id === id)?.name ?? id;
  const siteName = (cid: string, sid: string) => dir.clients.find(c => c.id === cid)?.sites.find(s => s.id === sid)?.name ?? sid;
  const minDate = addDaysIso(dir.today, -BACKDATE_DAYS);
  const maxDate = addDaysIso(dir.today, FUTURE_DAYS);
  const dateKind = effective < dir.today ? 'past' : effective > dir.today ? 'future' : 'today';

  // Any change to the form invalidates the preview, so the user always applies what they reviewed.
  const edit = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPreview(null); setError(''); };
  const pickClient = (id: string) => {
    setClientId(id);
    setSiteId(dir.clients.find(c => c.id === id)?.sites[0]?.id ?? '');
    setPreview(null);
  };
  const toggle = (id: string) => {
    setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    setPreview(null);
  };
  const allSelected = eligible.length > 0 && selected.length === eligible.length;

  const body = () => ({
    employeeIds: selected,
    clientId,
    siteId,
    effectiveDate: effective,
    reason,
    ...(rate.trim() ? { rate: Number(rate) } : {}),
    ...(shiftStart || shiftEnd ? { shiftStart, shiftEnd } : {}),
  });

  const post = async (path: string) => {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body()) });
    const json = await res.json().catch(() => ({}));
    return { res, json };
  };

  const formProblem = (): string => {
    if (selected.length === 0) return tr('Choose at least one worker.');
    if (!clientId) return tr('Choose a client company.');
    if (!siteId) return tr('Choose a site of that client company.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effective)) return tr('Use a real date like 2026-12-31.');
    if (effective < minDate) return tr('Backdating is limited to 31 days.');
    if (effective > maxDate) return tr('Schedule at most 365 days ahead.');
    if (reason.trim().length < 5) return tr('Write the reason for the transfer (at least 5 characters).');
    if ((shiftStart || shiftEnd) && !(shiftStart && shiftEnd)) return tr('Enter both shift times as HH:MM.');
    return '';
  };

  const runPreview = async (e?: FormEvent) => {
    e?.preventDefault();
    const problem = formProblem();
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try {
      const { res, json } = await post('/api/client-assignments/preview');
      if (!res.ok) { setError(serverError(json)); return; }
      setPreview({ rows: json.rows as PlanRow[], ready: Boolean(json.ready), effectiveDate: json.effectiveDate });
    } catch {
      setError(tr('Could not reach the server. Nothing was changed.'));
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    setBusy(true); setError('');
    try {
      const { res, json } = await post('/api/client-assignments/transfer');
      if (res.status === 409) {
        setPreview({ rows: json.rows as PlanRow[], ready: false, effectiveDate: effective });
        setError(tr('Some workers cannot be moved yet. Nothing was saved.'));
        return;
      }
      if (!res.ok) { setError(serverError(json)); return; }
      if (prefill?.requestId) {
        await fetch(`/api/client-portal/requests/${encodeURIComponent(prefill.requestId)}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
          body: JSON.stringify({ resolution: `Transferred from ${effective} to ${clientName(clientId)} · ${siteName(clientId, siteId)}` }),
        }).catch(() => undefined);
      }
      setApplied(Number(json.applied) || 0);
      // The server now holds the new client and site for each worker. Reload so this browser reads the same copy.
      await loadWorkspace().catch(() => undefined);
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      setError(tr('Could not reach the server. Nothing was changed.'));
    } finally {
      setBusy(false);
    }
  };

  if (applied !== null) {
    return (
      <div className="transfer-done" role="status">
        <Badge tone="green">{tr('Transfer saved')}</Badge>
        <p>{tr('{count} workers moved from {date}. Refreshing the workspace…').replace('{count}', String(applied)).replace('{date}', effective)}</p>
      </div>
    );
  }

  const readyToApply = Boolean(preview?.ready) && !busy;
  return (
    <form className="transfer-form" onSubmit={runPreview} noValidate>
      <fieldset className="transfer-workers">
        <legend>{tr('Workers')} <span className="muted">· {tr('{count} selected').replace('{count}', String(selected.length))}</span></legend>
        {eligible.length === 0 ? <p className="muted">{tr('No current workers to move.')}</p> : (
          <>
            <label className="transfer-check transfer-check-all">
              <input type="checkbox" checked={allSelected} onChange={() => { setSelected(allSelected ? [] : eligible.map(w => w.id)); setPreview(null); }} />
              <span>{allSelected ? tr('Clear selection') : tr('Select all current workers')}</span>
            </label>
            <ul className="transfer-worker-list">
              {eligible.map(w => (
                <li key={w.id}>
                  <label className="transfer-check">
                    <input type="checkbox" checked={selected.includes(w.id)} onChange={() => toggle(w.id)} />
                    <span className="transfer-worker-name"><strong>{w.name}</strong><small>{w.id}{w.clientName ? ` · ${w.clientName}` : ` · ${tr('No client yet')}`}{w.siteName ? ` · ${w.siteName}` : ''}</small></span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </fieldset>

      <div className="transfer-grid">
        <label className="form-label">{tr('Client company')}
          <select value={clientId} onChange={e => pickClient(e.target.value)} required>
            {dir.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="form-label">{tr('Site')}
          <select value={siteId} onChange={e => edit(setSiteId)(e.target.value)} required disabled={!client || client.sites.length === 0}>
            {(client?.sites ?? []).map(s => <option key={s.id} value={s.id}>{s.name}{s.city ? ` · ${s.city}` : ''}</option>)}
          </select>
        </label>
        <label className="form-label">{tr('Effective date')}
          <input type="date" value={effective} min={minDate} max={maxDate} onChange={e => edit(setEffective)(e.target.value)} required />
          <small className="transfer-hint">
            {dateKind === 'today' && tr('Today (Riyadh time). The move starts today.')}
            {dateKind === 'future' && tr('Scheduled. The move starts on this date; until then the worker stays where they are.')}
            {dateKind === 'past' && tr('Backdated. Timesheets from this date onward move to the new company.')}
            {' '}{tr('Allowed from {min} to {max}.').replace('{min}', minDate).replace('{max}', maxDate)}
          </small>
        </label>
        <label className="form-label">{tr('Billing rate per hour (optional)')}
          <input type="number" min={0} max={100000} step="0.01" inputMode="decimal" value={rate} onChange={e => edit(setRate)(e.target.value)} placeholder={tr('Leave empty to keep the contract rate')} />
        </label>
        <label className="form-label">{tr('Shift start (optional)')}
          <input type="time" value={shiftStart} onChange={e => edit(setShiftStart)(e.target.value)} />
        </label>
        <label className="form-label">{tr('Shift end (optional)')}
          <input type="time" value={shiftEnd} onChange={e => edit(setShiftEnd)(e.target.value)} />
        </label>
      </div>

      <label className="form-label">{tr('Reason for transfer (internal)')}
        <textarea rows={3} maxLength={300} value={reason} onChange={e => edit(setReason)(e.target.value)} required minLength={5} placeholder={tr('Visible to managers and administrators only. Not shown to the client company.')} />
        <small className="transfer-hint">{reason.trim().length}/300</small>
      </label>

      {error && <p className="transfer-alert" role="alert">{error}</p>}

      {preview && (
        <section className="transfer-preview" aria-label={tr('Preview')}>
          <h4>{tr('Preview')} <span className="muted">· {tr('from {date}').replace('{date}', preview.effectiveDate)}</span></h4>
          <p className="transfer-note">{tr('Timesheets and approve or dispute decisions before {date} stay with the company they were worked for. From {date} the new company approves and disputes.').split('{date}').join(preview.effectiveDate)}</p>
          <div className="table-scroll">
            <table className="transfer-table">
              <thead><tr><th>{tr('Worker')}</th><th>{tr('Old period')}</th><th>{tr('New period')}</th><th>{tr('Result')}</th></tr></thead>
              <tbody>
                {preview.rows.map(r => (
                  <tr key={r.employeeId}>
                    <td><strong>{r.name}</strong><small className="muted"> {r.employeeId}</small></td>
                    <td>
                      {r.status === 'change' && r.from
                        ? <>{clientName(r.from.clientId)} · {siteName(r.from.clientId, r.from.siteId)}<small className="transfer-period">{r.closesOn ? tr('Closes {date}').replace('{date}', r.closesOn) : tr('No earlier period')}</small></>
                        : r.status === 'change' ? <span className="muted">{tr('No earlier period')}</span> : null}
                    </td>
                    <td>
                      {r.status === 'change' && r.to
                        ? <>{clientName(r.to.clientId)} · {siteName(r.to.clientId, r.to.siteId)}<small className="transfer-period">{tr('Starts {date}').replace('{date}', r.opensOn ?? preview.effectiveDate)}</small></>
                        : null}
                    </td>
                    <td>
                      {r.status === 'change' && <Badge tone={r.scheduled ? 'gray' : r.backdated ? 'orange' : 'green'}>{r.scheduled ? tr('Scheduled') : r.backdated ? tr('Backdated') : tr('Will move')}</Badge>}
                      {r.status === 'unchanged' && <Badge tone="gray">{tr('No change')}</Badge>}
                      {r.status === 'blocked' && <Badge tone="red">{tr(ROW_REASONS[r.code ?? ''] ?? 'Cannot move this worker.')}</Badge>}
                      {r.status === 'blocked' && r.conflicts && r.conflicts.length > 0 && (
                        <small className="transfer-period">{tr('First on {date}').replace('{date}', r.conflicts[0].date)}</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="transfer-actions">
        <button type="button" className="button secondary" onClick={onClose}>{tr('Cancel')}</button>
        <button type="submit" className="button secondary" disabled={busy}>{busy && !preview ? tr('Checking…') : tr('Preview changes')}</button>
        <button type="button" className="button primary" disabled={!readyToApply} onClick={apply}>{busy && preview ? tr('Saving…') : tr('Apply transfer')}</button>
      </div>
    </form>
  );
}

function serverError(json: { error?: string; code?: string }): string {
  if (json.code && FORM_ERRORS[json.code]) return tr(FORM_ERRORS[json.code]);
  return json.error ? tr(json.error) : tr('The transfer could not be checked.');
}
