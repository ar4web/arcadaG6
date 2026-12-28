import { useEffect, useRef, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { useStoredState } from '../lib/store';
import { CardHeader } from '../components/UI';
import { type AttendanceRecord } from '../lib/attendance';

const FLAG_LABEL: Record<string, string> = { 'weak-gps': 'Weak GPS', 'impossible-travel': 'Impossible travel', 'new-device': 'New device', 'ip-changed': 'IP changed' };

type Props = { notify: (s: string) => void; log: (s: string) => void; role: string; onOpenGeofence?: () => void };

const riyadhDate = () => new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
const riyadhTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' });

// Check in / Check out: today's punches and the review queue for staff. Employees punch from My space;
// the check-in sites and rules are set in Settings → Check-in geofence.
export default function Attendance({ notify, log, role, onOpenGeofence }: Props) {
  const canEdit = role === 'Admin';
  // Punches come from the server's attendance log, one page at a time. The first load is the newest
  // page; after that only punches newer than the last one seen are fetched (no full workspace reload).
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const lastSeq = useRef(0);
  useEffect(() => {
    let cancelled = false;
    type Page = { records: AttendanceRecord[]; latestSeq: number };
    async function load(path: string): Promise<Page | null> {
      const res = await fetch(path, { credentials: 'same-origin' }).catch(() => null);
      if (!res || !res.ok) return null;
      return (await res.json().catch(() => null)) as Page | null;
    }
    function merge(incoming: AttendanceRecord[]) {
      if (incoming.length === 0) return;
      lastSeq.current = Math.max(lastSeq.current, ...incoming.map(r => r.seq ?? 0));
      setRecords(prev => {
        const byId = new Map(prev.map(r => [r.id, r]));
        for (const r of incoming) byId.set(r.id, r);
        return [...byId.values()].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
      });
    }
    load('/api/attendance/records?limit=100').then(page => { if (!cancelled && page) merge([...page.records].reverse()); });
    const timer = window.setInterval(() => {
      load(`/api/attendance/records?afterSeq=${lastSeq.current}&limit=100`).then(page => { if (!cancelled && page) merge(page.records); });
    }, 15000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  async function decide(row: AttendanceRecord, review: 'approved' | 'rejected') {
    const res = await fetch(`/api/attendance/records/${encodeURIComponent(row.id)}`, {
      method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ review }),
    });
    const json = await res.json().catch(() => ({})) as { record?: AttendanceRecord; error?: string };
    if (res.ok && json.record) {
      const updated = json.record;
      setRecords(prev => prev.map(r => (r.id === row.id ? updated : r)));
      notify(tr(review === 'approved' ? 'Punch approved.' : 'Punch rejected.'));
      log(`Attendance punch ${review}`);
    } else {
      notify(json.error ? tr(json.error) : tr('Could not save the review.'));
    }
  }
  const [people] = useStoredState<{ id: string; name: string }[]>('arcada-people-v1', []);
  const nameOf = (id: string) => people.find(p => p.id === id)?.name ?? id;
  const today = riyadhDate();
  const todays = records.filter(r => r.date === today).sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <div className="page-intro">
        <div>
          <div className="eyebrow">{tr('TIME AND PLACE')}</div>
          <h1>{tr('Check in / Check out')}<span className="heading-dot">.</span></h1>
          <p>{tr('Check-ins are accepted only inside the company areas. Employees check in from My space, and the server decides, using its own clock.')}</p>
        </div>
      </div>

      {canEdit && (
        <section className="card form-card">
          <CardHeader title={tr('Check-in geofence')} subtitle={tr('Check-in sites, radius, shift times and rules are set in Settings.')} />
          <button className="button secondary" type="button" onClick={onOpenGeofence}>{tr('Open geofence setup')}</button>
        </section>
      )}

      <section className="card form-card">
        <CardHeader title={tr('Today’s check-ins')} subtitle={`${today} · ${todays.length} ${tr('records')}`} />
        {todays.length === 0 && <p className="form-note">{tr('Nobody has checked in today.')}</p>}
        {todays.length > 0 && (
          <div className="table-scroll"><table>
            <thead><tr><th>{tr('Employee')}</th><th>{tr('Action')}</th><th>{tr('Time')}</th><th>{tr('Status')}</th><th>{tr('Distance (m)')} · {tr('Accuracy (m)')}</th><th>{tr('Reason')}</th><th>{tr('Flags')}</th><th>{tr('Review')}</th></tr></thead>
            <tbody>{todays.map(r => (
              <tr key={r.id}><td className="wrap-cell">{nameOf(r.employeeId)}</td><td>{r.type === 'in' ? tr('Check in') : tr('Check out')}</td><td>{riyadhTime(r.at)}</td><td className="wrap-cell">{tr(r.status)}</td><td className="nowrap-cell">{r.distanceM} · {r.accuracyM}</td><td className="wrap-cell">{r.reason}</td><td className="wrap-cell">{(r.flags ?? []).map(f => tr(FLAG_LABEL[f] ?? f)).join(', ')}</td><td>{r.review === 'pending' ? (<span style={{ display: 'inline-flex', gap: 6 }}><button className="button primary" onClick={() => decide(r, 'approved')}>{tr('Approve')}</button><button className="button secondary" onClick={() => decide(r, 'rejected')}>{tr('Reject')}</button></span>) : tr(r.review ?? 'none')}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
