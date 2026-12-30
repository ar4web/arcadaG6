import { useEffect, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { CardHeader, EmptyState } from './UI';
import './operations.css';

type Event = { id: string; at: string; actor: string; role: string; action: string; target: string; detail: string };
type Filters = { actor: string; action: string; target: string; from: string; to: string };
const empty: Filters = { actor: '', action: '', target: '', from: '', to: '' };

/** Append-only server audit log. Admin only; the server refuses other roles. */
export function AuditLog() {
  const [filters, setFilters] = useState<Filters>(empty);
  const [applied, setApplied] = useState<Filters>(empty);
  const [events, setEvents] = useState<Event[] | null>(null);
  const [actions, setActions] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams(Object.entries(applied).filter(([, v]) => v) as [string, string][]);
    fetch(`/api/audit-log?${q.toString()}`, { credentials: 'same-origin' })
      .then(async r => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(typeof json.error === 'string' ? json.error : tr('The audit log could not be loaded.'));
        return json as { events: Event[]; actions: string[] };
      })
      .then(json => { if (!cancelled) { setEvents(json.events); setActions(json.actions); setError(''); } })
      .catch((e: Error) => { if (!cancelled) { setError(e.message); setEvents(null); } });
    return () => { cancelled = true; };
  }, [applied]);

  const set = (key: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFilters({ ...filters, [key]: e.target.value });

  return (
    <section className="card settings-card audit-card" aria-labelledby="audit-title">
      <CardHeader title={tr('Audit log')} subtitle={tr('Sign-ins, reassignments, runaway filings, timesheet decisions, and invoices. Append-only, newest first.')} />
      <form className="ops-form" onSubmit={e => { e.preventDefault(); setApplied(filters); }} aria-label={tr('Filter the audit log')}>
        <label className="form-label">{tr('Actor name')}<input value={filters.actor} onChange={set('actor')} maxLength={100} /></label>
        <label className="form-label">{tr('Action')}
          <select value={filters.action} onChange={set('action')}>
            <option value="">{tr('All actions')}</option>
            {actions.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="form-label">{tr('Target')}<input value={filters.target} onChange={set('target')} maxLength={100} /></label>
        <label className="form-label">{tr('From')}<input type="date" value={filters.from} onChange={set('from')} /></label>
        <label className="form-label">{tr('To')}<input type="date" value={filters.to} onChange={set('to')} /></label>
        <div className="ops-actions" style={{ padding: 0 }}>
          <button type="submit" className="button primary">{tr('Apply filters')}</button>
          <button type="button" className="button secondary" onClick={() => { setFilters(empty); setApplied(empty); }}>{tr('Clear')}</button>
        </div>
      </form>
      {error && <p className="notice" role="alert">{error}</p>}
      {events && events.length === 0 && <EmptyState title={tr('No events match these filters.')}>{tr('Try a wider date range.')}</EmptyState>}
      {events && events.length > 0 && (
        <div className="ops-table-wrap">
          <div className="table-scroll"><table className="data-table">
            <thead>
              <tr>
                <th scope="col">{tr('When (UTC)')}</th>
                <th scope="col">{tr('Actor')}</th>
                <th scope="col">{tr('Role')}</th>
                <th scope="col">{tr('Action')}</th>
                <th scope="col">{tr('Target')}</th>
                <th scope="col">{tr('Detail')}</th>
              </tr>
            </thead>
            <tbody>
              {events.map(ev => (
                <tr key={ev.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{ev.at.replace('T', ' ').slice(0, 19)}</td>
                  <td>{ev.actor}</td>
                  <td>{ev.role}</td>
                  <td><code>{ev.action}</code></td>
                  <td>{ev.target}</td>
                  <td>{ev.detail}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </section>
  );
}
