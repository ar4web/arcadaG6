import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { CardHeader } from './UI';
import { t } from '../lib/i18n';

type Att = { today: string; checkedIn: boolean; sitesReady: boolean; records: { id: string; type: 'in' | 'out'; at: string; status: string; distanceM: number }[] };

// A random ID kept on this device (not synced). A change of device is flagged for review.
function deviceId(): string {
  const key = 'arcada-device-id';
  let id = localStorage.getItem(key);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(key, id); }
  return id;
}

function clockTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' });
}

function readPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('no-geo')); return; }
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}

// Employee check-in and check-out. The device sends its position; the server decides.

// Server messages that carry values (distance, accuracy) are built in English on the server.
// Arabic is produced here so the Arabic interface never shows them in English.
function serverText(msg: string): string {
  if (typeof document === 'undefined' || document.documentElement.lang !== 'ar') return t(msg);
  const outside = /^You are (.+) from (.+), outside the (\d+) m area\.( Give a short reason to check in from here; it is flagged for review\.)?$/.exec(msg);
  if (outside) {
    const [, dist, site, radius, reason] = outside;
    return `أنت على بُعد ${dist} من ${site}، خارج نطاق ${radius} م.${reason ? ' أعطِ سبباً مختصراً لتسجيل الحضور من هنا؛ وسيُعلَّم للمراجعة.' : ''}`;
  }
  const precision = /^Your location is not precise enough \((.+)\)\. Move near a window or outdoors and try again\.$/.exec(msg);
  if (precision) return `موقعك غير دقيق بما يكفي (${precision[1]}). اقترب من نافذة أو اخرج إلى مكان مفتوح وحاول مرة أخرى.`;
  return t(msg);
}

export default function CheckInCard() {
  const [att, setAtt] = useState<Att | null>(null);
  const [message, setMessage] = useState('');
  const [needsReason, setNeedsReason] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch('/api/me/attendance', { credentials: 'same-origin' });
    if (res.ok) setAtt(await res.json() as Att);
  }

  useEffect(() => {
    let cancelled = false;
    fetch('/api/me/attendance', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(j => { if (!cancelled && j) setAtt(j as Att); });
    return () => { cancelled = true; };
  }, []);

  async function act(action: 'in' | 'out') {
    setBusy(true); setMessage('');
    let pos: GeolocationPosition;
    try { pos = await readPosition(); }
    catch { setBusy(false); setMessage(t('Allow location access on this device, then try again.')); return; }
    const body: Record<string, unknown> = { action, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, deviceId: deviceId() };
    if (needsReason && reason.trim()) body.reason = reason.trim();
    const res = await fetch('/api/me/attendance', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({})) as { error?: string; requiresReason?: boolean; record?: { status: string; at: string } };
    setBusy(false);
    if (res.ok && json.record) {
      setNeedsReason(false); setReason('');
      // Show the status only when it adds something (late, or flagged); 'On time' and 'Checked out' are already said by the action.
      const plain = json.record.status === 'On time' || json.record.status === 'Checked out';
      setMessage(`${action === 'in' ? t('Checked in') : t('Checked out')} · ${clockTime(json.record.at)}${plain ? '' : ` · ${t(json.record.status)}`}`);
      await load();
    } else {
      setNeedsReason(Boolean(json.requiresReason));
      setMessage(typeof json.error === 'string' ? serverText(json.error) : t('Could not record attendance.'));
    }
  }

  return (
    <section className="card">
      <CardHeader title={t('Check in and out')} subtitle={t('Your device location is checked against the company areas. Time is Riyadh time.')} />
      {att && !att.sitesReady && <p className="form-note">{t('No check-in location is set up yet. Ask your administrator.')}</p>}
      {att && att.sitesReady && (
        <p className="form-note"><strong>{att.checkedIn ? t('You are checked in.') : t('You are not checked in.')}</strong></p>
      )}
      <div className="form-grid">
        <div>
          <button className="button primary" disabled={busy || !att?.sitesReady || att?.checkedIn} onClick={() => act('in')}><MapPin size={14} /> {t('Check in')}</button>{' '}
          <button className="button secondary" disabled={busy || !att?.sitesReady || !att?.checkedIn} onClick={() => act('out')}>{t('Check out')}</button>
        </div>
        {needsReason && (
          <label className="form-label">{t('Reason for checking in from outside the company area')}
            <input value={reason} onChange={e => setReason(e.target.value)} maxLength={200} placeholder={t('For example: client site visit')} />
          </label>
        )}
      </div>
      {message && <p className="form-note" role="status">{message}</p>}
      {att && att.records.length > 0 && (
        <div className="table-scroll"><table>
          <thead><tr><th>{t('Date')}</th><th>{t('Action')}</th><th>{t('Time')}</th><th>{t('Status')}</th></tr></thead>
          <tbody>{att.records.slice(-8).reverse().map(r => (
            <tr key={r.id}><td>{new Date(r.at).toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'short' })}</td><td>{r.type === 'in' ? t('Check in') : t('Check out')}</td><td>{clockTime(r.at)}</td><td>{t(r.status)}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
