import { useEffect, useRef, useState } from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { t as tr } from '../lib/i18n';
import { useStoredState } from '../lib/store';
import { CardHeader } from '../components/UI';
import { SAUDI_CITIES, inSaudiArabia } from '../lib/saudiPlaces';
import SaudiMap from '../components/SaudiMap';
import { ATTENDANCE_SETTINGS_KEY, DEFAULT_RULES, type AttendanceRecord, type AttendanceSettings, type CheckSite } from '../lib/attendance';

const FLAG_LABEL: Record<string, string> = { 'weak-gps': 'Weak GPS', 'impossible-travel': 'Impossible travel', 'new-device': 'New device', 'ip-changed': 'IP changed' };

type Props = { notify: (s: string) => void; log: (s: string) => void; role: string };

const riyadhDate = () => new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
const riyadhTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' });

export default function Attendance({ notify, log, role }: Props) {
  const canEdit = role === 'Admin';
  const [settings, setSettings] = useStoredState<AttendanceSettings>(ATTENDANCE_SETTINGS_KEY, { sites: [], rules: DEFAULT_RULES });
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
  const [draft, setDraft] = useState({ name: '', address: '', city: '', lat: '', lng: '', radiusM: '150' });
  const [locating, setLocating] = useState(false);

  const rules = { ...DEFAULT_RULES, ...settings.rules };
  const nameOf = (id: string) => people.find(p => p.id === id)?.name ?? id;
  const today = riyadhDate();
  const todays = records.filter(r => r.date === today).sort((a, b) => b.at.localeCompare(a.at));

  function useCurrentLocation() {
    if (!navigator.geolocation) { notify(tr('This device cannot share its location.')); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLocating(false);
        setDraft(d => ({ ...d, lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) }));
      },
      () => { setLocating(false); notify(tr('Allow location access to use this device’s position.')); },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  function addSite(e: React.FormEvent) {
    e.preventDefault();
    const lat = Number(draft.lat), lng = Number(draft.lng), radiusM = Number(draft.radiusM);
    if (!draft.name.trim() || !draft.address.trim() || !draft.city) {
      notify(tr('Enter the site name, its address and its city.'));
      return;
    }
    if (!inSaudiArabia(lat, lng)) {
      notify(tr('The coordinates must be inside Saudi Arabia.'));
      return;
    }
    const site: CheckSite = { id: `SITE-${Date.now().toString(36)}`, name: draft.name.trim(), address: draft.address.trim(), city: draft.city, lat, lng, radiusM: Math.min(2000, Math.max(20, radiusM || 150)) };
    setSettings(prev => ({ ...prev, sites: [...prev.sites, site] }));
    log(`Added check-in site ${site.name}`);
    setDraft({ name: '', address: '', city: '', lat: '', lng: '', radiusM: '150' });
    notify(tr('Check-in site added.'));
  }

  function removeSite(site: CheckSite) {
    setSettings(prev => ({ ...prev, sites: prev.sites.filter(s => s.id !== site.id) }));
    log(`Removed check-in site ${site.name}`);
  }

  function saveRules(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next = {
      workStart: String(data.get('workStart')),
      workEnd: String(data.get('workEnd')),
      graceMinutes: Number(data.get('graceMinutes')),
      maxAccuracyM: Number(data.get('maxAccuracyM')),
      allowOutsideWithReason: data.get('allowOutsideWithReason') === 'on',
    };
    setSettings(prev => ({ ...prev, rules: { ...DEFAULT_RULES, ...next } }));
    log('Updated attendance rules');
    notify(tr('Attendance rules saved.'));
  }

  return (
    <>
      <div className="page-intro">
        <div>
          <div className="eyebrow">{tr('TIME AND PLACE')}</div>
          <h1>{tr('Attendance')}<span className="heading-dot">.</span></h1>
          <p>{tr('Check-ins are accepted only inside the company areas below. The server decides, using its own clock.')}</p>
        </div>
      </div>

      <section className="card">
        <CardHeader title={tr('Check-in sites')} subtitle={tr('Each site is a circle. Employees must be inside one of them to check in.')} />
        {settings.sites.length === 0 && <p className="form-note">{tr('No sites yet. Employees cannot check in until you add one.')}</p>}
        {settings.sites.length > 0 && (
          <div className="table-wrap"><table>
            <thead><tr><th>{tr('Site')}</th><th>{tr('Address')}</th><th>{tr('City')}</th><th>{tr('Latitude')}</th><th>{tr('Longitude')}</th><th>{tr('Radius (m)')}</th><th /></tr></thead>
            <tbody>{settings.sites.map(site => (
              <tr key={site.id}><td>{site.name}</td><td>{site.address}</td><td>{site.city}</td><td>{site.lat.toFixed(6)}</td><td>{site.lng.toFixed(6)}</td><td>{site.radiusM}</td>
                <td>{canEdit && <button className="button secondary" onClick={() => removeSite(site)} aria-label={`${tr('Remove')} ${site.name}`}><Trash2 size={14} /></button>}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        {canEdit && <SaudiMap sites={settings.sites} pick={draft.lat && draft.lng ? { lat: Number(draft.lat), lng: Number(draft.lng) } : null} onPick={(lat, lng) => setDraft(d => ({ ...d, lat: lat.toFixed(6), lng: lng.toFixed(6) }))} />}
        {canEdit && <form onSubmit={addSite} className="form-grid">
          <label className="form-label">{tr('Site name')}<input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} maxLength={80} required /></label>
          <label className="form-label">{tr('Address')}<input value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} maxLength={200} placeholder={tr('Street, district, city')} required /></label>
          <label className="form-label">{tr('City')}<select value={draft.city} onChange={e => { const c = SAUDI_CITIES.find(x => x.name === e.target.value); setDraft({ ...draft, city: e.target.value, lat: c ? c.lat.toFixed(6) : draft.lat, lng: c ? c.lng.toFixed(6) : draft.lng }); }} required><option value="">{tr('Choose a city')}</option>{SAUDI_CITIES.map(c => <option key={c.name} value={c.name}>{c.name} · {c.region}</option>)}</select></label>
          <label className="form-label">{tr('Latitude')}<input value={draft.lat} inputMode="decimal" onChange={e => setDraft({ ...draft, lat: e.target.value })} placeholder="24.713600" required /></label>
          <label className="form-label">{tr('Longitude')}<input value={draft.lng} inputMode="decimal" onChange={e => setDraft({ ...draft, lng: e.target.value })} placeholder="46.675300" required /></label>
          <label className="form-label">{tr('Radius (m)')}<input value={draft.radiusM} inputMode="numeric" onChange={e => setDraft({ ...draft, radiusM: e.target.value })} /></label>
          <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}><button type="button" className="button secondary" onClick={useCurrentLocation} disabled={locating}><MapPin size={14} /> {locating ? tr('Finding location…') : tr('Use this device’s location')}</button> <button className="button primary" type="submit"><Plus size={14} /> {tr('Add site')}</button></div>
        </form>}
        {canEdit && <p className="form-note">{tr('Click the map, or choose a city to start from its centre and adjust the coordinates. You can also stand at the site and use this device’s location. Sites must be inside Saudi Arabia.')}</p>}
        {!canEdit && <p className="form-note">{tr('Only administrators can change sites and rules.')}</p>}
      </section>

      <section className="card">
        <CardHeader title={tr('Attendance rules')} subtitle={tr('Time is Riyadh time. Times and limits apply to every check-in.')} />
        <form onSubmit={saveRules} className="form-grid">
          <fieldset disabled={!canEdit} style={{ display: 'contents' }}>
          <label className="form-label">{tr('Work starts')}<input name="workStart" type="time" defaultValue={rules.workStart} required /></label>
          <label className="form-label">{tr('Work ends')}<input name="workEnd" type="time" defaultValue={rules.workEnd} required /></label>
          <label className="form-label">{tr('Grace period (minutes)')}<input name="graceMinutes" type="number" min={0} max={120} defaultValue={rules.graceMinutes} /></label>
          <label className="form-label">{tr('Largest accepted location error (m)')}<input name="maxAccuracyM" type="number" min={5} max={1000} defaultValue={rules.maxAccuracyM} /></label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 22 }}><input id="allow-outside" name="allowOutsideWithReason" type="checkbox" defaultChecked={rules.allowOutsideWithReason} style={{ width: 16, height: 16, margin: 0 }} /><label htmlFor="allow-outside" style={{ margin: 0 }}>{tr('Allow check-in outside a site with a written reason (flagged for review)')}</label></div>
          <div style={{ marginTop: 16 }}><button className="button primary" type="submit">{tr('Save rules')}</button></div>
          </fieldset>
        </form>
        <p className="form-note">{tr('Location comes from the employee’s device. The server checks the position it reports, but a device can still report a false location. Use this as a control, not as proof.')}</p>
      </section>

      <section className="card">
        <CardHeader title={tr('Today’s check-ins')} subtitle={`${today} · ${todays.length} ${tr('records')}`} />
        {todays.length === 0 && <p className="form-note">{tr('Nobody has checked in today.')}</p>}
        {todays.length > 0 && (
          <div className="table-wrap"><table>
            <thead><tr><th>{tr('Employee')}</th><th>{tr('Action')}</th><th>{tr('Time')}</th><th>{tr('Status')}</th><th>{tr('Distance (m)')}</th><th>{tr('Accuracy (m)')}</th><th>{tr('Reason')}</th><th>{tr('Flags')}</th><th>{tr('Review')}</th></tr></thead>
            <tbody>{todays.map(r => (
              <tr key={r.id}><td>{nameOf(r.employeeId)}</td><td>{r.type === 'in' ? tr('Check in') : tr('Check out')}</td><td>{riyadhTime(r.at)}</td><td>{tr(r.status)}</td><td>{r.distanceM}</td><td>{r.accuracyM}</td><td>{r.reason}</td><td>{(r.flags ?? []).map(f => tr(FLAG_LABEL[f] ?? f)).join(', ')}</td><td>{r.review === 'pending' ? (<span style={{ display: 'inline-flex', gap: 6 }}><button className="button primary" onClick={() => decide(r, 'approved')}>{tr('Approve')}</button><button className="button secondary" onClick={() => decide(r, 'rejected')}>{tr('Reject')}</button></span>) : tr(r.review ?? 'none')}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
