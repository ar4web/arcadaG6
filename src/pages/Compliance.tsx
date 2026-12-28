import { t as tr } from '../lib/i18n';
import { useState } from 'react';
import { ShieldCheck, MoonStar, Clock3, Landmark, QrCode, ClipboardCheck, BadgeCheck, TriangleAlert, Scale } from 'lucide-react';
import { Badge, CardHeader, Toggle } from '../components/UI';
import LabourRules from './LabourRules';
import { useStoredState } from '../lib/store';
import { overtimePay, gosi, eosb, vat, saudiVatNumber, tlvBase64, sar, SAUDI_WEEKEND_LABEL, SAUDI_WORKING_DAY_LABEL, type OvertimeDay, type Nationality, type EosbPath, type GosiTrack } from '../lib/ksa';
import { ComplianceExpiries } from '../components/ComplianceExpiries';

type Tab = 'Labor law' | 'GOSI & EOSB' | 'ZATCA readiness' | 'Leave & hours';
const tabs: Tab[] = ['Labor law', 'GOSI & EOSB', 'Leave & hours', 'ZATCA readiness'];
const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekendDays = new Set([5, 6]);
const readinessItems = [
  'Server-side signing certificate and private key',
  'Invoice sequence and PIH control',
  'Durable submission and response storage',
  'ZATCA environment credentials and certification',
];

export default function Compliance({ notify, log, role }: { notify: (s: string) => void; log: (s: string) => void; role: string }) {
  const [tab, setTab] = useState<Tab>('Labor law');
  const [ramadan, setRamadan] = useStoredState('arcada-ramadan-v1', false);
  const [basic, setBasic] = useState('12000');
  const [allowances, setAllowances] = useState('0');
  const [gosiTrack, setGosiTrack] = useStoredState<GosiTrack>('arcada-gosi-track-v1', 'legacy');
  const [issuedAt] = useState(() => new Date().toISOString());
  const [otHours, setOtHours] = useState('6');
  const [otDay, setOtDay] = useState<OvertimeDay>('weekday');
  const [nationality, setNationality] = useStoredState<Nationality>('arcada-gosi-nationality-v1', 'Saudi');
  const [wageBase, setWageBase] = useState('12000');
  const [years, setYears] = useState('6');
  const [eosbWage, setEosbWage] = useState('12000');
  const [eosbPath, setEosbPath] = useState<EosbPath>('article84');
  const [net, setNet] = useState('1000');
  const [vatRate, setVatRate] = useState('0.15');
  const [vatNumber, setVatNumber] = useState('310000000000003');
  const [seller, setSeller] = useState('Qimma Group');
  const [readiness, setReadiness] = useStoredState<string[]>('arcada-zatca-readiness-v1', []);

  const salary = Number(basic) || 0;
  const hours = Number(otHours) || 0;
  const ot = overtimePay(salary, hours, otDay, ramadan, Number(allowances) || 0);
  const g = gosi(Number(wageBase) || 0, nationality, gosiTrack);
  const e = eosb(Number(years) || 0, Number(eosbWage) || 0, eosbPath);
  const tax = vat(Number(net) || 0, Number(vatRate) || 0);
  const vatValid = saudiVatNumber(vatNumber);
  const tlv = tlvBase64([[1, seller], [2, vatNumber], [3, issuedAt], [4, tax.gross.toFixed(2)], [5, tax.vat.toFixed(2)]]);

  function toggleReadiness(item: string) {
    const next = readiness.includes(item) ? readiness.filter(x => x !== item) : [...readiness, item];
    setReadiness(next);
    log(`${next.includes(item) ? 'Completed' : 'Reopened'} ZATCA readiness item: ${item}`);
    notify(next.includes(item) ? 'Readiness item marked complete.' : 'Readiness item reopened.');
  }

  // Managers see the expiry dashboard only. The labour-law calculators and ZATCA readiness are for Admin.
  if (role === 'Manager') return <>
    <div className="page-intro">
      <div>
        <div className="eyebrow">{tr('IQAMA · PASSPORT · WORK PERMIT · CONTRACTS')}</div>
        <h1>{tr('Compliance expiries')}<span className="heading-dot">.</span></h1>
        <p>{tr('Expiry dates for workers and active client contracts, with 30, 60 and 90-day windows.')}</p>
      </div>
    </div>
    <ComplianceExpiries/>
  </>;

  return <>
    <div className="page-intro">
      <div>
        <div className="eyebrow">{tr('SAUDI LABOUR LAW · GOSI · ZATCA')}</div>
        <h1>{tr('Compliance')}<span className="heading-dot">.</span></h1>
        <p>{tr('Sample calculations for the Saudi working week, social insurance and tax — ready for a certified production build.')}</p>
      </div>
      <Badge tone="gray">{tr('Prototype simulations')}</Badge>
    </div>
    <ComplianceExpiries/>

    <div className="dashboard-toolbar">
      <div className="page-tabs" role="tablist" aria-label={tr('Compliance area')}>
        {tabs.map(t => <button role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} key={t} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <span className="muted">Working week: {SAUDI_WORKING_DAY_LABEL}</span>
    </div>

    <div className="mini-stats">
      <div><Clock3 size={20}/><span>{tr('Weekend')}<strong>{SAUDI_WEEKEND_LABEL}</strong></span></div>
      <div><Scale size={20}/><span>{tr('VAT rate')}<strong>15%</strong></span></div>
      <div><Landmark size={20}/><span>{tr('GOSI — Saudi')}<strong>9.75% / 11.75%</strong></span></div>
      <div><ShieldCheck size={20}/><span>{tr('GOSI — Expat')}<strong>0% / 2%</strong></span></div>
    </div>

    {tab === 'Labor law' && <>
      <div className="compliance-grid">
        <section className="card compliance-card">
          <CardHeader title={tr('Overtime calculator')} subtitle={tr('Saudi Labour Law premium rules, applied to a sample basic salary.')} tip="Article 107: each overtime hour is the hourly wage (basic plus wage-forming allowances) plus 50% of the basic hourly wage. Rest-day and holiday hours are overtime at this same statutory rate; any higher rate is company policy."/>
          <label className="form-label">{tr("Basic salary (riyals per month)")}<input type="number" min="0" step="100" value={basic} onChange={ev => setBasic(ev.target.value)} aria-label={tr('Basic salary in riyals')}/></label>
          <div className="form-grid">
            <label className="form-label">{tr('Overtime hours')}<input type="number" min="0" step="0.5" value={otHours} onChange={ev => setOtHours(ev.target.value)} aria-label={tr('Overtime hours')}/></label>
            <label className="form-label">{tr("Monthly allowances in the wage (riyals)")}<input type="number" min="0" step="100" value={allowances} onChange={ev => setAllowances(ev.target.value)} aria-label={tr('Wage-forming allowances in riyals')}/></label>
          <label className="form-label">{tr('Overtime day')}<select value={otDay} onChange={ev => setOtDay(ev.target.value as OvertimeDay)} aria-label={tr('Overtime day type')}><option value="weekday">{tr('Working day')}</option><option value="rest-day">{tr('Rest day / public holiday (same statutory rate)')}</option></select></label>
          </div>
          <Toggle label={tr('Ramadan working-hour mode')} description="Reduces the paid working day from 8 to 6 hours for the calculation." checked={ramadan} onChange={() => { const next = !ramadan; setRamadan(next); log(`Ramadan working-hour mode ${next ? 'enabled' : 'disabled'}`); notify(next ? 'Ramadan mode enabled. Paid day is now 6 hours.' : 'Ramadan mode disabled. Paid day is now 8 hours.'); }}/>
          <div className="result-panel">
            <span className="result-label">Hourly wage (basic plus allowances)</span>
            <strong className="result-value">{sar(ot.rate)}</strong>
            <div className="result-rows">
              <div><span>{tr('Overtime hours')}</span><strong>{ot.hours} h</strong></div>
              <div><span>{tr("Basic hourly (for the 50% element)")}</span><strong>{sar(ot.basicRate)}</strong></div>
              <div><span>{tr('Rate per overtime hour')}</span><strong>{sar(ot.perHour)}</strong></div>
              <div><span>{tr('Overtime pay')}</span><strong>{sar(ot.pay)}</strong></div>
              <div><span>{tr('Of which 50% basic element')}</span><strong>{sar(ot.premium)}</strong></div>
            </div>
          </div>
        </section>

        <section className="card compliance-card">
          <CardHeader title={tr('The Saudi working week')} subtitle={tr('Leave, attendance and payroll run on the Friday–Saturday weekend.')}/>
          <div className="week-strip">{weekDays.map((d, i) => <span key={d} className={`week-day ${weekendDays.has(i) ? 'weekend' : ''}`}>{d}</span>)}</div>
          <div className="week-legend"><span><i className="week-swatch working"/>{tr('Working day')}</span><span><i className="week-swatch weekend"/>{tr('Weekend')}</span></div>
          <p className="form-note">Leave requests count {SAUDI_WORKING_DAY_LABEL} only. The same weekend drives the {SAUDI_WEEKEND_LABEL} overtime premium above.</p>
          <div className="notice"><MoonStar size={18}/><p>{tr('Ramadan mode is a prototype toggle. Production payroll needs effective-dated policy and employee/contract applicability.')}</p></div>
        </section>
      </div>
      <div className="methodology"><Scale size={20}/><div><strong>{tr('Calculation source')}</strong><p>{tr('Overtime, GOSI and EOSB figures come from the shared engine in')} <code>{tr('src/lib/ksa.ts')}</code>{tr('. They are illustrative simulations, not legal advice or a certified payroll result.')}</p></div></div>
    </>}

    {tab === 'GOSI & EOSB' && <>
      <div className="compliance-grid">
        <section className="card compliance-card">
          <CardHeader title={tr('GOSI contributions')} subtitle={tr('Social insurance on the contributory wage base, by nationality.')} tip="Saudi contributors before 3 July 2024: 9.75% employee and 11.75% employer (pension, SANED and hazards). New entrants from 1 July 2026: 10.75% and 12.75%. Expat: 0% employee and 2% employer (hazards only). Contributory wage is capped at 45,000. riyals"/>
          <div className="form-grid">
            <label className="form-label">{tr('Nationality')}<select value={nationality} onChange={ev => { setNationality(ev.target.value as Nationality); log(`GOSI nationality set to ${ev.target.value}`); }} aria-label={tr('Employee nationality')}><option value="Saudi">{tr('Saudi')}</option><option value="Expat">{tr('Expat')}</option></select></label>
            <label className="form-label">{tr('Saudi contributor track')}<select value={gosiTrack} disabled={nationality !== 'Saudi'} onChange={ev => { setGosiTrack(ev.target.value as GosiTrack); log(`GOSI track set to ${ev.target.value}`); }} aria-label={tr('Saudi contributor track')}><option value="legacy">{tr('Contributed before 3 July 2024')}</option><option value="new-2026">{tr('New entrant, 1 Jul 2026 – 30 Jun 2027')}</option></select></label>
            <label className="form-label">Contributory wage (riyals)<input type="number" min="0" step="100" value={wageBase} onChange={ev => setWageBase(ev.target.value)} aria-label={tr('Contributory wage in riyals')}/></label>
          </div>
          <div className="result-panel">
            <span className="result-label">{tr('Monthly contributions')}</span>
            <strong className="result-value">{sar(g.total)}</strong>
            <div className="result-rows">
              <div><span>Employee — {(g.employeeRate * 100).toFixed(0)}%</span><strong>{sar(g.employee)}</strong></div>
              <div><span>Employer — {(g.employerRate * 100).toFixed(0)}%</span><strong>{sar(g.employer)}</strong></div>
              <div><span>Wage base{g.capped ? ' (capped at 45,000 riyals)' : ''}</span><strong>{sar(g.base)}</strong></div>
            </div>
          </div>
        </section>

        <section className="card compliance-card">
          <CardHeader title="End-of-service award (EOSB)" subtitle={tr('Article 84/85 path with the statutory termination modifier.')} tip="Article 84: half a month per year for the first five years, then one month per year. Article 85 resignations: nothing under 2 years; one third for 2 to 5 years; two thirds for over 5 to under 10 years; the full award from 10 years."/>
          <label className="form-label">{tr('Years of service')}<input type="number" min="0" step="0.5" value={years} onChange={ev => setYears(ev.target.value)} aria-label={tr('Years of service')}/></label>
          <div className="form-grid">
            <label className="form-label">Basic wage (riyals)<input type="number" min="0" step="100" value={eosbWage} onChange={ev => setEosbWage(ev.target.value)} aria-label={tr('Basic wage in riyals')}/></label>
            <label className="form-label">{tr('Termination path')}<select value={eosbPath} onChange={ev => setEosbPath(ev.target.value as EosbPath)} aria-label={tr('Termination path')}><option value="article84">{tr('Article 84 — employer termination')}</option><option value="article85">{tr('Article 85 — employee resignation')}</option><option value="none">{tr('Notice period not satisfied')}</option></select></label>
          </div>
          <div className="result-panel">
            <span className="result-label">{e.label}</span>
            <strong className="result-value">{sar(e.award)}</strong>
            <div className="result-rows">
              <div><span>Base award ({e.baseMonths.toFixed(1)} months)</span><strong>{sar(e.baseAward)}</strong></div>
              <div><span>{tr('Statutory modifier')}</span><strong>{e.modifier === 0 ? '—' : `${(e.modifier * 100).toFixed(0)}%`}</strong></div>
            </div>
          </div>
        </section>
      </div>
      <div className="methodology"><Landmark size={20}/><div><strong>{tr('Statutory basis')}</strong><p>{tr('Award fractions follow the Saudi Labour Law end-of-service rules as summarised in the blueprint. Always confirm the current statutory text and any contractual terms before paying an award.')}</p></div></div>
    </>}

    {tab === 'Leave & hours' && <LabourRules/>}
    {tab === 'ZATCA readiness' && <>
      <div className="compliance-grid">
        <section className="card compliance-card">
          <CardHeader title="Invoice tax (VAT)" subtitle={tr('15% VAT on a net amount, with Saudi VAT-number validation.')} tip={tr('Taxable supplies use 15% VAT. Government-fee exemption categories carry zero VAT and do not require a vendor VAT number.')}/>
          <div className="form-grid">
            <label className="form-label">Net amount (riyals)<input type="number" min="0" step="0.01" value={net} onChange={ev => setNet(ev.target.value)} aria-label={tr('Net amount in riyals')}/></label>
            <label className="form-label">{tr('VAT rate')}<select value={vatRate} onChange={ev => setVatRate(ev.target.value)} aria-label={tr('VAT rate')}><option value="0.15">{tr('15% — standard')}</option><option value="0">{tr('0% — exempt / government fee')}</option></select></label>
          </div>
          <div className="result-panel">
            <span className="result-label">{tr('Taxable invoice total')}</span>
            <strong className="result-value">{sar(tax.gross)}</strong>
            <div className="result-rows">
              <div><span>{tr('Net')}</span><strong>{sar(tax.base)}</strong></div>
              <div><span>VAT ({(tax.rate * 100).toFixed(0)}%)</span><strong>{sar(tax.vat)}</strong></div>
            </div>
          </div>
          <label className="form-label">{tr('Customer VAT number')}<input value={vatNumber} onChange={ev => setVatNumber(ev.target.value)} aria-label={tr('Customer VAT number')} placeholder={tr('15 digits')}/></label>
          <div className="inline-badge-row">{vatValid ? <Badge tone="green"><BadgeCheck size={13}/>{tr('Valid Saudi VAT number')}</Badge> : <Badge tone="orange"><TriangleAlert size={13}/>{tr('Enter a 15-digit VAT number')}</Badge>}</div>
        </section>

        <section className="card compliance-card">
          <CardHeader title={tr('Compliance QR — TLV preview')} subtitle="Structured TLV fields only; raw invoice text never enters the QR payload."/>
          <div className="form-grid">
            <label className="form-label">{tr('Seller name')}<input value={seller} onChange={ev => setSeller(ev.target.value)} aria-label={tr('Seller name')} maxLength={80}/></label>
            <label className="form-label">{tr('Invoice date')}<input value={issuedAt} readOnly aria-label={tr('Invoice date')}/></label>
          </div>
          <pre className="tlv-preview" aria-label={tr('ZATCA QR payload, Base64 of TLV')}>{tlv}</pre>
          <p className="form-note">{tr('Tag 1 seller · Tag 2 VAT number · Tag 3 timestamp · Tag 4 total · Tag 5 VAT. Production issuance requires a certified signing service and ZATCA certification.')}</p>
        </section>
      </div>

      <section className="card compliance-card">
        <CardHeader title={tr('ZATCA Phase 2 readiness')} subtitle={`${readiness.length} of ${readinessItems.length} controls in place for this workspace.`} action={<ClipboardCheck size={18} className="accent"/>}/>
        <div className="checklist">{readinessItems.map(item => <label key={item}><input type="checkbox" checked={readiness.includes(item)} onChange={() => toggleReadiness(item)}/><span>{item}</span>{readiness.includes(item) && <Badge tone="green">{tr('Ready')}</Badge>}</label>)}</div>
        <div className="notice"><QrCode size={18}/><p>{tr('This checklist records local progress. It does not certify compliance and does not connect to ZATCA.')}</p></div>
      </section>
      <div className="methodology"><ShieldCheck size={20}/><div><strong>{tr('Production boundary')}</strong><p>{tr('Prototype screens and mock calculations do not establish legal compliance. A production build needs server-side signing keys, invoice sequencing, durable response storage and official ZATCA certification.')}</p></div></div>
    </>}
  </>;
}
