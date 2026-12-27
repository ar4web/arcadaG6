import { useMemo, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { loadWorkspace } from '../lib/session';
import './operations.css';

const CLOSED = ['Exited', 'Runaway'];
const BACKDATE_DAYS = 31;

/** Riyadh calendar date (UTC+3) as YYYY-MM-DD, offset by `days`. */
function riyadhDate(days = 0): string {
  const d = new Date(Date.now() + 3 * 3600_000 + days * 86400_000);
  return d.toISOString().slice(0, 10);
}

/**
 * Mark as Runaway / Absconded (Admin and Manager). The server closes the active client placement on the
 * incident date, blocks future punches and payroll runs for this worker, and archives the profile.
 */
export function RunawayAction({ employee, role, notify }: { employee: { id: string; name: string; status: string }; role: string; notify: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(riyadhDate());
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const minDate = useMemo(() => riyadhDate(-BACKDATE_DAYS), []);
  const today = useMemo(() => riyadhDate(), []);

  if (!(role === 'Admin' || role === 'Manager') || CLOSED.includes(employee.status)) return null;

  async function file() {
    setBusy(true); setError('');
    const res = await fetch(`/api/people/${encodeURIComponent(employee.id)}/runaway`, {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, note }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(typeof json.error === 'string' ? tr(json.error) : tr('The runaway record could not be saved.')); return; }
    notify(tr('Runaway recorded. The profile is archived.'));
    await loadWorkspace().catch(() => undefined);
    window.setTimeout(() => window.location.reload(), 900);
  }

  if (!open) {
    return (
      <div className="runaway-entry">
        <button type="button" className="button danger" onClick={() => setOpen(true)}>{tr('Mark as Runaway / Absconded')}</button>
      </div>
    );
  }

  return (
    <section className="runaway-form card" aria-labelledby="runaway-title">
      <h3 id="runaway-title">{tr('Record a runaway or absconded worker')}</h3>
      <p className="ops-empty">{tr('This closes the active client placement on the incident date, blocks future punches and payroll runs for this worker, and archives the profile. History and audit trails are kept.')}</p>
      <div className="ops-form">
        <label className="form-label">{tr('Incident date')}
          <input type="date" value={date} min={minDate} max={today} onChange={e => { setDate(e.target.value); setConfirm(false); }} />
        </label>
        <label className="form-label">{tr('Note for the record')}
          <input type="text" maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
        </label>
      </div>
      {!confirm && <div className="ops-actions"><button type="button" className="button danger" disabled={!date} onClick={() => setConfirm(true)}>{tr('Continue')}</button><button type="button" className="button secondary" onClick={() => setOpen(false)}>{tr('Cancel')}</button></div>}
      {confirm && (
        <div className="ops-actions">
          <p className="ops-warning" role="alert">{tr('Confirm: file')} {employee.name} {tr('as runaway from')} {date}. {tr('This cannot be undone from this screen.')}</p>
          <button type="button" className="button danger" disabled={busy} onClick={() => void file()}>{tr('File runaway record')}</button>
          <button type="button" className="button secondary" onClick={() => setConfirm(false)}>{tr('Back')}</button>
        </div>
      )}
      {error && <p className="notice" role="alert">{error}</p>}
    </section>
  );
}
