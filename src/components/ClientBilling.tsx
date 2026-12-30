import { useCallback, useEffect, useMemo, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { Badge, CardHeader, EmptyState } from './UI';
import { PageHeader } from './Kit';
import './operations.css';

type Tier = { match: string; name?: string; rate: number };
type RateCard = { id: string; clientId: string; basis: 'daily' | 'monthly'; rate: number; standardHours: number; overtimeMultiplier: number; tiers: Tier[]; active: boolean };
type Line = { id: string; name: string; kind: 'regular' | 'overtime'; description: string; quantity: number; unit: string; rate: number; amount: number; rateSource?: string };
type Invoice = { id: string; number: string; clientId: string; period: string; status: 'Draft' | 'Issued' | 'Paid'; issuedOn?: string; dueOn?: string; paidOn?: string; amount: number; vat: number; total: number; lines: Line[]; billedDays?: number };
type Client = { id: string; name: string };
type Person = { id: string; name: string; title: string; clientId?: string; status: string };

const CLOSED = ['Exited', 'Runaway'];
const money = (v: number) => new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v) || 0);
const thisMonth = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 7);

async function api<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; json: T & { error?: string } }> {
  const res = await fetch(path, { credentials: 'same-origin', ...init, headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...(init?.headers ?? {}) } });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, status: res.status, json };
}

type Snapshot = { clients: Client[]; people: Person[]; cards: RateCard[]; revision: number; invoices: Invoice[]; loadError: string };

async function fetchSnapshot(): Promise<Snapshot> {
  const [st, inv] = await Promise.all([api<Record<string, unknown>>('/api/state'), api<{ invoices: Invoice[] }>('/api/billing/invoices')]);
  const out: Snapshot = { clients: [], people: [], cards: [], revision: 0, invoices: [], loadError: '' };
  if (st.ok) {
    const s = st.json as Record<string, unknown> & { __revisions?: Record<string, number> };
    out.clients = Array.isArray(s['arcada-clients-v1']) ? (s['arcada-clients-v1'] as Client[]) : [];
    out.people = Array.isArray(s['arcada-people-v1']) ? (s['arcada-people-v1'] as Person[]) : [];
    out.cards = Array.isArray(s['arcada-rate-cards-v1']) ? (s['arcada-rate-cards-v1'] as RateCard[]) : [];
    out.revision = s.__revisions?.['arcada-rate-cards-v1'] ?? 0;
  } else out.loadError = st.json.error ?? tr('Could not load the workspace.');
  if (inv.ok) out.invoices = inv.json.invoices ?? [];
  else out.loadError = inv.json.error ?? tr('Could not load invoices.');
  return out;
}

/** Client billing. Finance and Admin generate, issue and mark paid; Manager can view. Drafts are never shown to Vendors. */
export function ClientBilling({ role, notify }: { role: string; notify: (s: string) => void }) {
  const canWrite = role === 'Admin' || role === 'Finance';
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState('');
  const [clientId, setClientId] = useState('');
  const [period, setPeriod] = useState(thisMonth());
  const [overtime, setOvertime] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState('');

  const clients = snap?.clients ?? [];
  const people = useMemo(() => snap?.people ?? [], [snap]);
  const cards = snap?.cards ?? [];
  const revision = snap?.revision ?? 0;
  const invoices = snap?.invoices ?? [];

  const refresh = useCallback(() => { void fetchSnapshot().then(next => { setSnap(next); if (next.loadError) setError(next.loadError); }); }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchSnapshot().then(next => { if (!cancelled) { setSnap(next); if (next.loadError) setError(next.loadError); } });
    return () => { cancelled = true; };
  }, []);

  const workers = useMemo(() => people.filter(p => p.clientId === clientId && !CLOSED.includes(p.status)), [people, clientId]);
  const clientName = (id: string) => clients.find(c => c.id === id)?.name ?? id;
  const visible = invoices.filter(i => i.status !== 'Draft' || canWrite);

  async function generate() {
    if (!clientId) return setError(tr('Choose a client company.'));
    setBusy(true); setError('');
    const payload = Object.fromEntries(workers.map(w => [w.id, overtime[w.id] ?? '']).filter(([, v]) => v !== ''));
    const r = await api<{ invoice: Invoice }>('/api/billing/drafts', { method: 'POST', body: JSON.stringify({ clientId, period, overtime: payload }) });
    setBusy(false);
    if (!r.ok) return setError(r.json.error ?? tr('The draft could not be made.'));
    notify(`${tr('Draft saved')} ${r.json.invoice.number}`);
    setOvertime({});
    setOpenId(r.json.invoice.id);
    refresh();
  }

  async function step(invoice: Invoice, action: 'issue' | 'paid') {
    setBusy(true); setError('');
    const r = await api<{ invoice: Invoice }>(`/api/billing/invoices/${encodeURIComponent(invoice.id)}/${action}`, { method: 'POST' });
    setBusy(false);
    if (!r.ok) return setError(r.json.error ?? tr('That step could not be done.'));
    notify(action === 'issue' ? `${tr('Issued')} ${invoice.number}` : `${tr('Marked paid')} ${invoice.number}`);
    refresh();
  }

  async function saveCard(card: RateCard) {
    const others = cards.filter(c => c.clientId !== card.clientId);
    setBusy(true); setError('');
    const r = await api<Record<string, unknown>>('/api/state/arcada-rate-cards-v1', { method: 'PUT', body: JSON.stringify({ value: [...others, card], base: revision }) });
    setBusy(false);
    if (r.status === 409) { setError(tr('Someone else changed the rate cards. Reload and try again.')); return; }
    if (!r.ok) return setError(r.json.error ?? tr('The rate card could not be saved.'));
    notify(tr('Rate card saved'));
    refresh();
  }

  return (
    <div className="billing-module">
      <PageHeader title={tr('Invoicing')} />
      {error && <p className="notice" role="alert">{error}</p>}

      <div className="ops-grid two">
        <section className="card" aria-labelledby="rate-card-title">
          <CardHeader title={tr('Rate cards')} subtitle={tr('One active card per client. Daily or monthly rate, overtime multiplier, and title tiers.')} tip={tr('Monthly rates are prorated as monthly rate ÷ 30 × approved days. An assignment rate on a worker overrides the card.')} />
          <RateCardList cards={cards} clients={clients} canWrite={canWrite} busy={busy} onSave={saveCard} />
        </section>

        {canWrite && (
          <section className="card" aria-labelledby="draft-title">
            <CardHeader title={tr('Generate a draft invoice')} subtitle={tr('Built from vendor-approved timesheet days for the month. Overtime is entered by hand per worker.')} />
            <div className="ops-form">
              <label className="form-label">{tr('Client company')}
                <select value={clientId} onChange={e => { setClientId(e.target.value); setOvertime({}); }}>
                  <option value="">{tr('Choose a client')}</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="form-label">{tr('Billing month')}
                <input type="month" value={period} onChange={e => setPeriod(e.target.value)} />
              </label>
            </div>
            {clientId && workers.length === 0 && <p className="ops-empty">{tr('No active workers are placed with this client.')}</p>}
            {clientId && workers.length > 0 && (
              <div className="ops-form">
                {workers.map(w => (
                  <label key={w.id} className="form-label">{w.name} · {tr('overtime hours')}
                    <input type="number" min="0" max="744" step="0.25" inputMode="decimal" value={overtime[w.id] ?? ''} onChange={e => setOvertime({ ...overtime, [w.id]: e.target.value })} />
                  </label>
                ))}
              </div>
            )}
            <div className="ops-actions">
              <button type="button" className="button primary" disabled={busy || !clientId} onClick={() => void generate()}>{tr('Generate draft')}</button>
            </div>
          </section>
        )}
      </div>

      <section className="card" aria-labelledby="invoice-title" style={{ marginTop: 18 }}>
        <CardHeader title={tr('Invoices')} subtitle={canWrite ? tr('Drafts can be replaced until issued. Issued invoices are final.') : tr('Read-only. Drafts are not shown outside finance.')} />
        {visible.length === 0 && <EmptyState title={tr('No invoices yet.')}>{tr('Generate a draft for a client and month to start.')}</EmptyState>}
        {visible.length > 0 && (
          <div className="ops-table-wrap invoice-table">
            <div className="table-scroll"><table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{tr('Number')}</th>
                  <th scope="col">{tr('Client')}</th>
                  <th scope="col">{tr('Month')}</th>
                  <th scope="col">{tr('Status')}</th>
                  <th scope="col" className="ops-money">{tr('Subtotal')}</th>
                  <th scope="col" className="ops-money">{tr('VAT 15%')}</th>
                  <th scope="col" className="ops-money">{tr('Total')}</th>
                  <th scope="col">{tr('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(inv => (
                  <InvoiceRow key={inv.id} inv={inv} clientName={clientName(inv.clientId)} open={openId === inv.id} canWrite={canWrite} busy={busy}
                    onToggle={() => setOpenId(openId === inv.id ? '' : inv.id)} onStep={step} />
                ))}
              </tbody>
            </table></div>
          </div>
        )}
      </section>
    </div>
  );
}

function InvoiceRow({ inv, clientName, open, canWrite, busy, onToggle, onStep }: { inv: Invoice; clientName: string; open: boolean; canWrite: boolean; busy: boolean; onToggle: () => void; onStep: (i: Invoice, a: 'issue' | 'paid') => void }) {
  const tone = inv.status === 'Paid' ? 'green' : inv.status === 'Issued' ? 'orange' : 'gray';
  return (
    <>
      <tr className="invoice-row">
        <td data-label={tr('Number')}>{inv.number}</td>
        <td data-label={tr('Client')}>{clientName}</td>
        <td data-label={tr('Month')}>{inv.period}</td>
        <td data-label={tr('Status')}><Badge tone={tone}>{tr(inv.status)}</Badge></td>
        <td className="ops-money" data-label={tr('Subtotal')}>{money(inv.amount)}</td>
        <td className="ops-money" data-label={tr('VAT 15%')}>{money(inv.vat)}</td>
        <td className="ops-money" data-label={tr('Total')}><strong>{money(inv.total)}</strong></td>
        <td className="invoice-actions" data-label={tr('Actions')}>
          <div className="ops-actions" style={{ padding: 0 }}>
            <button type="button" className="button secondary" aria-expanded={open} onClick={onToggle}>{open ? tr('Hide lines') : tr('View lines')}</button>
            {canWrite && inv.status === 'Draft' && <button type="button" className="button primary" disabled={busy} onClick={() => onStep(inv, 'issue')}>{tr('Issue')}</button>}
            {canWrite && inv.status === 'Issued' && <button type="button" className="button secondary" disabled={busy} onClick={() => onStep(inv, 'paid')}>{tr('Mark paid')}</button>}
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={8}>
            <table className="ops-lines">
              <thead><tr><th scope="col">{tr('Worker')}</th><th scope="col">{tr('Item')}</th><th scope="col" className="ops-money">{tr('Quantity')}</th><th scope="col" className="ops-money">{tr('Rate')}</th><th scope="col" className="ops-money">{tr('Amount')}</th></tr></thead>
              <tbody>
                {inv.lines.map(l => (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    <td>{tr(l.description)}</td>
                    <td className="ops-money">{l.quantity} {l.unit === 'hour' ? tr('h') : tr('days')}</td>
                    <td className="ops-money">{money(l.rate)}</td>
                    <td className="ops-money">{money(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ops-totals">
              <span>{tr('Subtotal')}</span><span className="ops-money">{money(inv.amount)}</span>
              <span>{tr('VAT 15%')}</span><span className="ops-money">{money(inv.vat)}</span>
              <strong>{tr('Total')}</strong><strong className="ops-money">{money(inv.total)}</strong>
            </div>
            {inv.dueOn && <p className="ops-empty">{tr('Issued')} {inv.issuedOn} · {tr('Due')} {inv.dueOn}</p>}
          </td>
        </tr>
      )}
    </>
  );
}

function RateCardList({ cards, clients, canWrite, busy, onSave }: { cards: RateCard[]; clients: Client[]; canWrite: boolean; busy: boolean; onSave: (c: RateCard) => void }) {
  const [editing, setEditing] = useState<RateCard | null>(null);
  const [problem, setProblem] = useState('');
  const clientName = (id: string) => clients.find(c => c.id === id)?.name ?? id;

  function submit() {
    if (!editing) return;
    const rate = Number(editing.rate);
    const hours = Number(editing.standardHours) || 8;
    const mult = Number(editing.overtimeMultiplier) || 1.5;
    if (!editing.clientId) return setProblem(tr('Choose a client company.'));
    if (!(rate > 0 && rate <= 100000)) return setProblem(tr('The rate must be above 0 and at most 100000.'));
    if (!(hours > 0 && hours <= 24)) return setProblem(tr('Standard hours must be between 0 and 24.'));
    if (!(mult >= 1 && mult <= 3)) return setProblem(tr('The overtime multiplier must be between 1 and 3.'));
    const tiers = editing.tiers.filter(t => t.match.trim() || t.rate).map(t => ({ ...t, match: t.match.trim(), rate: Number(t.rate) }));
    if (tiers.some(t => !t.match || !(t.rate > 0))) return setProblem(tr('Each tier needs a title to match and a rate above 0.'));
    setProblem('');
    onSave({ ...editing, rate, standardHours: hours, overtimeMultiplier: mult, tiers, active: true, id: editing.id || `RC-${editing.clientId}` });
    setEditing(null);
  }

  return (
    <div>
      {cards.length === 0 && <p className="ops-empty">{tr('No rate cards yet.')}</p>}
      {cards.length > 0 && (
        <div className="ops-table-wrap">
          <div className="table-scroll"><table className="data-table">
            <thead><tr><th scope="col">{tr('Client')}</th><th scope="col">{tr('Basis')}</th><th scope="col" className="ops-money">{tr('Rate')}</th><th scope="col" className="ops-money">{tr('Overtime')}</th><th scope="col">{tr('Tiers')}</th>{canWrite && <th scope="col">{tr('Actions')}</th>}</tr></thead>
            <tbody>
              {cards.filter(c => c.active !== false).map(c => (
                <tr key={c.id}>
                  <td>{clientName(c.clientId)}</td>
                  <td>{c.basis === 'monthly' ? tr('Monthly') : tr('Daily')}</td>
                  <td className="ops-money">{money(c.rate)}</td>
                  <td className="ops-money">{c.overtimeMultiplier}×</td>
                  <td>{(c.tiers ?? []).length}</td>
                  {canWrite && <td><button type="button" className="button secondary" onClick={() => setEditing({ ...c, tiers: c.tiers ?? [] })}>{tr('Edit')}</button></td>}
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
      {canWrite && !editing && <div className="ops-actions"><button type="button" className="button secondary" onClick={() => setEditing({ id: '', clientId: clients[0]?.id ?? '', basis: 'daily', rate: 0, standardHours: 8, overtimeMultiplier: 1.5, tiers: [], active: true })}>{tr('Add a rate card')}</button></div>}
      {canWrite && editing && (
        <div className="ops-form" role="group" aria-label={tr('Rate card')}>
          <label className="form-label">{tr('Client company')}
            <select value={editing.clientId} onChange={e => setEditing({ ...editing, clientId: e.target.value })}>
              <option value="">{tr('Choose a client')}</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="form-label">{tr('Basis')}
            <select value={editing.basis} onChange={e => setEditing({ ...editing, basis: e.target.value as 'daily' | 'monthly' })}>
              <option value="daily">{tr('Daily')}</option>
              <option value="monthly">{tr('Monthly')}</option>
            </select>
          </label>
          <label className="form-label">{tr('Rate')}
            <input type="number" min="0" step="0.01" value={editing.rate || ''} onChange={e => setEditing({ ...editing, rate: Number(e.target.value) })} />
          </label>
          <label className="form-label">{tr('Standard hours per day')}
            <input type="number" min="1" max="24" step="0.5" value={editing.standardHours} onChange={e => setEditing({ ...editing, standardHours: Number(e.target.value) })} />
          </label>
          <label className="form-label">{tr('Overtime multiplier')}
            <input type="number" min="1" max="3" step="0.05" value={editing.overtimeMultiplier} onChange={e => setEditing({ ...editing, overtimeMultiplier: Number(e.target.value) })} />
          </label>
          <div className="form-label" style={{ gridColumn: '1 / -1' }}>
            <span>{tr('Title tiers (match the worker title exactly)')}</span>
            {editing.tiers.map((tier, n) => (
              <div key={n} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input aria-label={tr('Title to match')} placeholder={tr('Title to match')} value={tier.match} onChange={e => setEditing({ ...editing, tiers: editing.tiers.map((x, i) => (i === n ? { ...x, match: e.target.value } : x)) })} />
                <input aria-label={tr('Tier rate')} type="number" min="0" step="0.01" placeholder={tr('Rate')} value={tier.rate || ''} onChange={e => setEditing({ ...editing, tiers: editing.tiers.map((x, i) => (i === n ? { ...x, rate: Number(e.target.value) } : x)) })} />
                <button type="button" className="button secondary" onClick={() => setEditing({ ...editing, tiers: editing.tiers.filter((_, i) => i !== n) })}>{tr('Remove')}</button>
              </div>
            ))}
            <button type="button" className="button secondary" onClick={() => setEditing({ ...editing, tiers: [...editing.tiers, { match: '', rate: 0 }] })}>{tr('Add a tier')}</button>
          </div>
          {problem && <p className="notice" role="alert" style={{ gridColumn: '1 / -1' }}>{problem}</p>}
          <div className="ops-actions" style={{ gridColumn: '1 / -1', padding: 0 }}>
            <button type="button" className="button primary" disabled={busy} onClick={submit}>{tr('Save rate card')}</button>
            <button type="button" className="button secondary" onClick={() => { setEditing(null); setProblem(''); }}>{tr('Cancel')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
