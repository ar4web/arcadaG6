// A worker's chronological assignment history, past and upcoming. Read by Admin and Manager only.
import { useEffect, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { Badge } from './UI';
import './transfer.css';

export type TimelineEntry = {
  id: string; clientId: string; clientName: string; siteId: string; siteName: string;
  from: string | null; to: string | null; status: 'past' | 'current' | 'upcoming';
  rate: number | null; shift: { start: string; end: string } | null; reason: string; by: string; at: string;
};

const STATUS_LABEL: Record<TimelineEntry['status'], string> = { past: 'Past', current: 'Current', upcoming: 'Upcoming' };
const STATUS_TONE: Record<TimelineEntry['status'], string> = { past: 'gray', current: 'green', upcoming: 'orange' };

export function WorkerTimeline({ employeeId }: { employeeId: string }) {
  const [state, setState] = useState<{ loading: boolean; entries: TimelineEntry[]; error: string }>({ loading: true, entries: [], error: '' });
  useEffect(() => {
    let alive = true;
    fetch(`/api/client-assignments/${encodeURIComponent(employeeId)}`, { credentials: 'same-origin' })
      .then(async r => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error ?? 'failed');
        return body.timeline as TimelineEntry[];
      })
      .then(entries => { if (alive) setState({ loading: false, entries, error: '' }); })
      .catch(() => { if (alive) setState({ loading: false, entries: [], error: tr('Could not load the assignment history.') }); });
    return () => { alive = false; };
  }, [employeeId]);

  return (
    <section className="worker-timeline" aria-label={tr('Assignment timeline')}>
      <h4>{tr('Assignment timeline')}</h4>
      {state.loading && <p className="muted">{tr('Loading…')}</p>}
      {state.error && <p className="transfer-alert" role="alert">{state.error}</p>}
      {!state.loading && !state.error && state.entries.length === 0 && <p className="muted">{tr('No client assignment recorded yet.')}</p>}
      {state.entries.length > 0 && (
        <ol className="timeline">
          {state.entries.map(e => (
            <li key={e.id || `${e.from}-${e.clientId}`} className={`timeline-item ${e.status}`}>
              <div className="timeline-head">
                <strong>{e.clientName} · {e.siteName}</strong>
                <Badge tone={STATUS_TONE[e.status]}>{tr(STATUS_LABEL[e.status])}</Badge>
              </div>
              <p className="timeline-dates">
                {e.from ? e.from : tr('Start of record')} → {e.to ? e.to : tr('Open')}
              </p>
              <dl className="timeline-meta">
                {e.rate !== null && <div><dt>{tr('Billing rate per hour')}</dt><dd>{e.rate}</dd></div>}
                {e.shift && <div><dt>{tr('Shift')}</dt><dd>{e.shift.start} – {e.shift.end}</dd></div>}
                {e.reason && <div><dt>{tr('Reason for transfer (internal)')}</dt><dd>{e.reason}</dd></div>}
                {e.by && <div><dt>{tr('Recorded by')}</dt><dd>{e.by}{e.at ? ` · ${e.at.slice(0, 10)}` : ''}</dd></div>}
              </dl>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
