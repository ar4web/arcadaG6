import { useEffect, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { Badge, CardHeader, EmptyState } from './UI';

type Level = 'expired' | '30' | '60' | '90';
type Item = {
  id: string;
  kind: 'document' | 'contract';
  docKind: string;
  label: string;
  employeeId?: string;
  name?: string;
  clientName?: string;
  expiry: string;
  days: number;
  level: Level;
};

const levelTone: Record<Level, string> = { expired: 'red', '30': 'orange', '60': 'amber', '90': 'blue' };
const levelText: Record<Level, string> = { expired: 'Expired', '30': 'Within 30 days', '60': 'Within 60 days', '90': 'Within 90 days' };

/** Expiry dashboard for Admin and Manager: Iqama, passport, work permit and active client contracts. */
export function ComplianceExpiries() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [today, setToday] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/compliance/expiries', { credentials: 'same-origin' })
      .then(async r => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(typeof json.error === 'string' ? json.error : 'Could not load expiries.');
        return json as { today: string; items: Item[] };
      })
      .then(json => { if (!cancelled) { setItems(json.items); setToday(json.today); } })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, []);

  const count = (level: Level) => (items ?? []).filter(i => i.level === level).length;

  return (
    <section className="card expiry-card" aria-labelledby="expiry-title">
      <CardHeader
        title={tr('Expiry tracking')}
        subtitle={`${tr('Iqama, passport, work permit and active client contracts. Today is')} ${today || '—'}.`}
        tip={tr('Excludes exited and runaway workers. Contracts count only while Active.')}
      />
      <div className="expiry-summary" role="list" aria-label={tr('Expiries by window')}>
        {(['expired', '30', '60', '90'] as Level[]).map(level => (
          <div key={level} className={`expiry-tile tone-${levelTone[level]}`} role="listitem">
            <span>{tr(levelText[level])}</span>
            <strong>{items ? count(level) : '—'}</strong>
          </div>
        ))}
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {items && items.length === 0 && <EmptyState title={tr('Nothing is due in the next 90 days.')}>{tr('Expiry dates will appear here as they approach.')}</EmptyState>}
      {items && items.length > 0 && (
        <div className="ops-table-wrap">
          <div className="table-scroll"><table className="data-table">
            <thead>
              <tr>
                <th scope="col">{tr('Expiry')}</th>
                <th scope="col">{tr('Item')}</th>
                <th scope="col">{tr('Person or client')}</th>
                <th scope="col">{tr('Expires on')}</th>
                <th scope="col">{tr('Days')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(item => (
                <tr key={`${item.kind}-${item.id}`}>
                  <td><Badge tone={levelTone[item.level]}>{tr(levelText[item.level])}</Badge></td>
                  <td>{tr(item.label)}</td>
                  <td>{item.kind === 'contract' ? item.clientName : item.name}</td>
                  <td>{item.expiry}</td>
                  <td>{item.days}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </section>
  );
}
