import { useState } from 'react';
import { ShieldCheck, MoonStar, Clock3, Landmark, QrCode, ClipboardCheck, BadgeCheck, TriangleAlert, Scale } from 'lucide-react';
import { Badge, CardHeader, Toggle } from '../components/UI';
import LabourRules from './LabourRules';
import { useStoredState } from '../lib/store';
import { overtimePay, gosi, eosb, vat, saudiVatNumber, tlvBase64, sar, SAUDI_WEEKEND_LABEL, SAUDI_WORKING_DAY_LABEL, type OvertimeDay, type Nationality, type EosbPath, type GosiTrack } from '../lib/ksa';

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

export default function Compliance({ notify, log }: { notify: (s: string) => void; log: (s: string) => void }) {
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

  return <>
    <div className="page-intro">
      <div>
        <div className="eyebrow">SAUDI LABOUR LAW · GOSI · ZATCA</div>
        <h1>Compliance<span className="heading-dot">.</span></h1>
        <p>Sample calculations for the Saudi working week, social insurance and tax — ready for a certified production build.</p>
      </div>
      <Badge tone="gray">Prototype simulations</Badge>
    </div>

    <div className="dashboard-toolbar">
      <div className="page-tabs" role="tablist" aria-label="Compliance area">
        {tabs.map(t => <button role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} key={t} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <span className="muted">Working week: {SAUDI_WORKING_DAY_LABEL}</span>
    </div>

    <div className="mini-stats">
      <div><Clock3 size={20}/><span>Weekend<strong>{SAUDI_WEEKEND_LABEL}</strong></span></div>
      <div><Scale size={20}/><span>VAT rate<strong>15%</strong></span></div>
      <div><Landmark size={20}/><span>GOSI — Saudi<strong>9.75% / 11.75%</strong></span></div>
      <div><ShieldCheck size={20}/><span>GOSI — Expat<strong>0% / 2%</strong></span></div>
    </div>

    {tab === 'Labor law' && <>
      <div className="compliance-grid">
        <section className="card compliance-card">
          <CardHeader title="Overtime calculator" subtitle="Saudi Labour Law premium rules, applied to a sample basic salary." tip="Article 107: each overtime hour is the hourly wage (basic plus wage-forming allowances) plus 50% of the basic hourly wage. Rest-day and holiday hours are overtime at this same statutory rate; any higher rate is company policy."/>
          <label className="form-label">Basic salary (SAR per month)<input type="number" min="0" step="100" value={basic} onChange={ev => setBasic(ev.target.value)} aria-label="Basic salary in SAR"/></label>
          <div className="form-grid">
            <label className="form-label">Overtime hours<input type="number" min="0" step="0.5" value={otHours} onChange={ev => setOtHours(ev.target.value)} aria-label="Overtime hours"/></label>
            <label className="form-label">Monthly allowances in the wage (SAR)<input type="number" min="0" step="100" value={allowances} onChange={ev => setAllowances(ev.target.value)} aria-label="Wage-forming allowances in SAR"/></label>
          <label className="form-label">Overtime day<select value={otDay} onChange={ev => setOtDay(ev.target.value as OvertimeDay)} aria-label="Overtime day type"><option value="weekday">Working day</option><option value="rest-day">Rest day / public holiday (same statutory rate)</option></select></label>
          </div>
          <Toggle label="Ramadan working-hour mode" description="Reduces the paid working day from 8 to 6 hours for the calculation." checked={ramadan} onChange={() => { const next = !ramadan; setRamadan(next); log(`Ramadan working-hour mode ${next ? 'enabled' : 'disabled'}`); notify(next ? 'Ramadan mode enabled. Paid day is now 6 hours.' : 'Ramadan mode disabled. Paid day is now 8 hours.'); }}/>
          <div className="result-panel">
            <span className="result-label">Hourly wage (basic plus allowances)</span>
            <strong className="result-value">{sar(ot.rate)}</strong>
            <div className="result-rows">
              <div><span>Overtime hours</span><strong>{ot.hours} h</strong></div>
              <div><span>Basic hourly (for the 50% element)</span><strong>{sar(ot.basicRate)}</strong></div>
              <div><span>Rate per overtime hour</span><strong>{sar(ot.perHour)}</strong></div>
              <div><span>Overtime pay</span><strong>{sar(ot.pay)}</strong></div>
              <div><span>Of which 50% basic element</span><strong>{sar(ot.premium)}</strong></div>
            </div>
          </div>
        </section>

        <section className="card compliance-card">
          <CardHeader title="The Saudi working week" subtitle="Leave, attendance and payroll run on the Friday–Saturday weekend."/>
          <div className="week-strip">{weekDays.map((d, i) => <span key={d} className={`week-day ${weekendDays.has(i) ? 'weekend' : ''}`}>{d}</span>)}</div>
          <div className="week-legend"><span><i className="week-swatch working"/>Working day</span><span><i className="week-swatch weekend"/>Weekend</span></div>
          <p className="form-note">Leave requests count {SAUDI_WORKING_DAY_LABEL} only. The same weekend drives the {SAUDI_WEEKEND_LABEL} overtime premium above.</p>
          <div className="notice"><MoonStar size={18}/><p>Ramadan mode is a prototype toggle. Production payroll needs effective-dated policy and employee/contract applicability.</p></div>
        </section>
      </div>
      <div className="methodology"><Scale size={20}/><div><strong>Calculation source</strong><p>Overtime, GOSI and EOSB figures come from the shared engine in <code>src/lib/ksa.ts</code>. They are illustrative simulations, not legal advice or a certified payroll result.</p></div></div>
    </>}

    {tab === 'GOSI & EOSB' && <>
      <div className="compliance-grid">
        <section className="card compliance-card">
          <CardHeader title="GOSI contributions" subtitle="Social insurance on the contributory wage base, by nationality." tip="Saudi contributors before 3 July 2024: 9.75% employee and 11.75% employer (pension, SANED and hazards). New entrants from 1 July 2026: 10.75% and 12.75%. Expat: 0% employee and 2% employer (hazards only). Contributory wage is capped at SAR 45,000."/>
          <div className="form-grid">
            <label className="form-label">Nationality<select value={nationality} onChange={ev => { setNationality(ev.target.value as Nationality); log(`GOSI nationality set to ${ev.target.value}`); }} aria-label="Employee nationality"><option value="Saudi">Saudi</option><option value="Expat">Expat</option></select></label>
            <label className="form-label">Saudi contributor track<select value={gosiTrack} disabled={nationality !== 'Saudi'} onChange={ev => { setGosiTrack(ev.target.value as GosiTrack); log(`GOSI track set to ${ev.target.value}`); }} aria-label="Saudi contributor track"><option value="legacy">Contributed before 3 July 2024</option><option value="new-2026">New entrant, 1 Jul 2026 – 30 Jun 2027</option></select></label>
            <label className="form-label">Contributory wage (SAR)<input type="number" min="0" step="100" value={wageBase} onChange={ev => setWageBase(ev.target.value)} aria-label="Contributory wage in SAR"/></label>
          </div>
          <div className="result-panel">
            <span className="result-label">Monthly contributions</span>
            <strong className="result-value">{sar(g.total)}</strong>
            <div className="result-rows">
              <div><span>Employee — {(g.employeeRate * 100).toFixed(0)}%</span><strong>{sar(g.employee)}</strong></div>
              <div><span>Employer — {(g.employerRate * 100).toFixed(0)}%</span><strong>{sar(g.employer)}</strong></div>
              <div><span>Wage base{g.capped ? ' (capped at SAR 45,000)' : ''}</span><strong>{sar(g.base)}</strong></div>
            </div>
          </div>
        </section>

        <section className="card compliance-card">
          <CardHeader title="End-of-service award (EOSB)" subtitle="Article 84/85 path with the statutory termination modifier." tip="Article 84: half a month per year for the first five years, then one month per year. Article 85 resignations: nothing under 2 years; one third for 2 to 5 years; two thirds for over 5 to under 10 years; the full award from 10 years."/>
          <label className="form-label">Years of service<input type="number" min="0" step="0.5" value={years} onChange={ev => setYears(ev.target.value)} aria-label="Years of service"/></label>
          <div className="form-grid">
            <label className="form-label">Basic wage (SAR)<input type="number" min="0" step="100" value={eosbWage} onChange={ev => setEosbWage(ev.target.value)} aria-label="Basic wage in SAR"/></label>
            <label className="form-label">Termination path<select value={eosbPath} onChange={ev => setEosbPath(ev.target.value as EosbPath)} aria-label="Termination path"><option value="article84">Article 84 — employer termination</option><option value="article85">Article 85 — employee resignation</option><option value="none">Notice period not satisfied</option></select></label>
          </div>
          <div className="result-panel">
            <span className="result-label">{e.label}</span>
            <strong className="result-value">{sar(e.award)}</strong>
            <div className="result-rows">
              <div><span>Base award ({e.baseMonths.toFixed(1)} months)</span><strong>{sar(e.baseAward)}</strong></div>
              <div><span>Statutory modifier</span><strong>{e.modifier === 0 ? '—' : `${(e.modifier * 100).toFixed(0)}%`}</strong></div>
            </div>
          </div>
        </section>
      </div>
      <div className="methodology"><Landmark size={20}/><div><strong>Statutory basis</strong><p>Award fractions follow the Saudi Labour Law end-of-service rules as summarised in the blueprint. Always confirm the current statutory text and any contractual terms before paying an award.</p></div></div>
    </>}

    {tab === 'Leave & hours' && <LabourRules/>}
    {tab === 'ZATCA readiness' && <>
      <div className="compliance-grid">
        <section className="card compliance-card">
          <CardHeader title="Invoice tax (VAT)" subtitle="15% VAT on a net amount, with Saudi VAT-number validation." tip="Taxable supplies use 15% VAT. Government-fee exemption categories carry zero VAT and do not require a vendor VAT number."/>
          <div className="form-grid">
            <label className="form-label">Net amount (SAR)<input type="number" min="0" step="0.01" value={net} onChange={ev => setNet(ev.target.value)} aria-label="Net amount in SAR"/></label>
            <label className="form-label">VAT rate<select value={vatRate} onChange={ev => setVatRate(ev.target.value)} aria-label="VAT rate"><option value="0.15">15% — standard</option><option value="0">0% — exempt / government fee</option></select></label>
          </div>
          <div className="result-panel">
            <span className="result-label">Taxable invoice total</span>
            <strong className="result-value">{sar(tax.gross)}</strong>
            <div className="result-rows">
              <div><span>Net</span><strong>{sar(tax.base)}</strong></div>
              <div><span>VAT ({(tax.rate * 100).toFixed(0)}%)</span><strong>{sar(tax.vat)}</strong></div>
            </div>
          </div>
          <label className="form-label">Customer VAT number<input value={vatNumber} onChange={ev => setVatNumber(ev.target.value)} aria-label="Customer VAT number" placeholder="15 digits"/></label>
          <div className="inline-badge-row">{vatValid ? <Badge tone="green"><BadgeCheck size={13}/>Valid Saudi VAT number</Badge> : <Badge tone="orange"><TriangleAlert size={13}/>Enter a 15-digit VAT number</Badge>}</div>
        </section>

        <section className="card compliance-card">
          <CardHeader title="Compliance QR — TLV preview" subtitle="Structured TLV fields only; raw invoice text never enters the QR payload."/>
          <div className="form-grid">
            <label className="form-label">Seller name<input value={seller} onChange={ev => setSeller(ev.target.value)} aria-label="Seller name" maxLength={80}/></label>
            <label className="form-label">Invoice date<input value={issuedAt} readOnly aria-label="Invoice date"/></label>
          </div>
          <pre className="tlv-preview" aria-label="ZATCA QR payload, Base64 of TLV">{tlv}</pre>
          <p className="form-note">Tag 1 seller · Tag 2 VAT number · Tag 3 timestamp · Tag 4 total · Tag 5 VAT. Production issuance requires a certified signing service and ZATCA certification.</p>
        </section>
      </div>

      <section className="card compliance-card">
        <CardHeader title="ZATCA Phase 2 readiness" subtitle={`${readiness.length} of ${readinessItems.length} controls in place for this workspace.`} action={<ClipboardCheck size={18} className="accent"/>}/>
        <div className="checklist">{readinessItems.map(item => <label key={item}><input type="checkbox" checked={readiness.includes(item)} onChange={() => toggleReadiness(item)}/><span>{item}</span>{readiness.includes(item) && <Badge tone="green">Ready</Badge>}</label>)}</div>
        <div className="notice"><QrCode size={18}/><p>This checklist records local progress. It does not certify compliance and does not connect to ZATCA.</p></div>
      </section>
      <div className="methodology"><ShieldCheck size={20}/><div><strong>Production boundary</strong><p>Prototype screens and mock calculations do not establish legal compliance. A production build needs server-side signing keys, invoice sequencing, durable response storage and official ZATCA certification.</p></div></div>
    </>}
  </>;
}
