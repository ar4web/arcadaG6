import { t as tr } from '../lib/i18n';
import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { CardHeader, Badge } from '../components/UI';
import { sar } from '../lib/ksa';
import { annualLeaveEntitlement, unusedLeavePayout, sickLeave, probation, workingHours, validSaudiIban, PROBATION_CAP_DAYS } from '../lib/labour';
import { workspaceToday } from '../lib/ksa';

/** Leave, working-hours, probation, and WPS bank checks, each tied to its article of the Labour Law. */
export default function LabourRules() {
  const today = workspaceToday();

  const [years, setYears] = useState('3');
  const [unused, setUnused] = useState('10');
  const [wage, setWage] = useState('9000');
  const [sickDays, setSickDays] = useState('35');

  const [start, setStart] = useState(today);
  const [contractDays, setContractDays] = useState('90');
  const [excluded, setExcluded] = useState('0');

  const [daily, setDaily] = useState('8');
  const [perWeek, setPerWeek] = useState('6');
  const [ramadan, setRamadan] = useState(false);
  const [continuous, setContinuous] = useState('5');
  const [breakMin, setBreakMin] = useState('30');
  const [onSite, setOnSite] = useState('9');
  const [friday, setFriday] = useState(true);

  const [iban, setIban] = useState('SA0380000000608010167519');

  const monthly = Number(wage) || 0;
  const entitlement = annualLeaveEntitlement(Number(years) || 0);
  const payout = unusedLeavePayout(Number(unused) || 0, monthly);
  const sick = sickLeave(Number(sickDays) || 0, monthly);
  const prob = probation(start || today, Number(contractDays) || 0, today, Number(excluded) || 0);
  const hours = workingHours({
    dailyHours: Number(daily) || 0,
    daysPerWeek: Number(perWeek) || 0,
    ramadan,
    continuousHours: Number(continuous) || 0,
    breakMinutes: Number(breakMin) || 0,
    onSiteHours: Number(onSite) || 0,
    fridayRest: friday,
  });
  const ibanOk = validSaudiIban(iban);

  return <>
    <div className="compliance-grid">
      <section className="card compliance-card">
        <CardHeader title={tr('Annual leave and final settlement')} subtitle={tr('Articles 109–111.')} tip="At least 21 days a year; 30 days once the worker has completed 5 continuous years. Unused leave is paid on the last wage when employment ends." />
        <label className="form-label">{tr('Years of continuous service')}<input type="number" min="0" step="0.5" value={years} onChange={ev => setYears(ev.target.value)} aria-label={tr('Years of continuous service')}/></label>
        <label className="form-label">Monthly wage (riyals)<input type="number" min="0" step="100" value={wage} onChange={ev => setWage(ev.target.value)} aria-label={tr('Monthly wage for leave')}/></label>
        <label className="form-label">{tr('Unused leave days at exit')}<input type="number" min="0" step="1" value={unused} onChange={ev => setUnused(ev.target.value)} aria-label={tr('Unused leave days')}/></label>
        <div className="result-panel">
          <span className="result-label">{tr('Annual entitlement')}</span>
          <strong className="result-value">{entitlement} days</strong>
          <div className="result-rows">
            <div><span>{tr('Payout for unused leave')}</span><strong>{sar(payout)}</strong></div>
          </div>
        </div>
      </section>

      <section className="card compliance-card">
        <CardHeader title={tr('Sick leave')} subtitle={tr('Article 117 · per year of illness.')} tip={tr('Full pay for the first 30 days, three-quarters pay for the next 60 days, and unpaid for the following 30 days.')} />
        <label className="form-label">{tr('Sick days in the year')}<input type="number" min="0" step="1" value={sickDays} onChange={ev => setSickDays(ev.target.value)} aria-label={tr('Sick days in the year')}/></label>
        <div className="result-panel">
          <span className="result-label">{tr('Sick-leave pay for the year')}</span>
          <strong className="result-value">{sar(sick.pay)}</strong>
          <div className="result-rows">
            <div><span>{tr('Full pay days')}</span><strong>{sick.fullPayDays}</strong></div>
            <div><span>{tr('Three-quarters pay days')}</span><strong>{sick.threeQuarterPayDays}</strong></div>
            <div><span>{tr('Unpaid days')}</span><strong>{sick.unpaidDays}</strong></div>
          </div>
          {sick.exhausted && <Badge tone="red">{tr('Entitlement of 120 days used')}</Badge>}
        </div>
      </section>

      <section className="card compliance-card">
        <CardHeader title={tr('Probation')} subtitle={`Article 53 · cap ${PROBATION_CAP_DAYS} days in total.`} tip={tr('The probation period must be written in the contract. Eid holidays and sick leave do not count towards it. Either party may end the contract during probation without end-of-service award.')} />
        <label className="form-label">{tr('Start date')}<input type="date" value={start} onChange={ev => setStart(ev.target.value)} aria-label={tr('Probation start date')}/></label>
        <label className="form-label">Probation period in the contract (days)<input type="number" min="0" step="1" value={contractDays} onChange={ev => setContractDays(ev.target.value)} aria-label={tr('Probation days in contract')}/></label>
        <label className="form-label">Excluded days (Eid, sick leave)<input type="number" min="0" step="1" value={excluded} onChange={ev => setExcluded(ev.target.value)} aria-label={tr('Excluded probation days')}/></label>
        <div className="result-panel">
          <span className="result-label">{tr('Probation ends')}</span>
          <strong className="result-value">{prob.endDate}</strong>
          <div className="result-rows">
            <div><span>{tr('Days remaining')}</span><strong>{prob.daysRemaining}</strong></div>
            <div><span>{tr('Status')}</span><strong>{prob.status}</strong></div>
          </div>
          <Badge tone={prob.valid ? 'green' : 'red'}>{prob.message}</Badge>
        </div>
      </section>

      <section className="card compliance-card">
        <CardHeader title={tr('Working hours')} subtitle={tr('Articles 98, 101, 104 · weekly standard.')} tip="Eight hours a day and 48 hours a week; six hours and 36 hours during Ramadan for Muslim workers. No more than five hours without a 30-minute break, presence at work of at most 12 hours, and Friday as the weekly rest day." />
        <div className="form-grid-2">
          <label className="form-label">{tr('Hours a day')}<input type="number" min="0" step="0.5" value={daily} onChange={ev => setDaily(ev.target.value)} aria-label={tr('Hours a day')}/></label>
          <label className="form-label">{tr('Days a week')}<input type="number" min="0" max="7" step="1" value={perWeek} onChange={ev => setPerWeek(ev.target.value)} aria-label={tr('Days a week')}/></label>
          <label className="form-label">Longest stretch without break (h)<input type="number" min="0" step="0.5" value={continuous} onChange={ev => setContinuous(ev.target.value)} aria-label={tr('Longest stretch without a break')}/></label>
          <label className="form-label">Break length (min)<input type="number" min="0" step="5" value={breakMin} onChange={ev => setBreakMin(ev.target.value)} aria-label={tr('Break length in minutes')}/></label>
          <label className="form-label">Time on site (h)<input type="number" min="0" step="0.5" value={onSite} onChange={ev => setOnSite(ev.target.value)} aria-label={tr('Time on site per day')}/></label>
          <label className="form-label checkbox-row"><input type="checkbox" checked={friday} onChange={ev => setFriday(ev.target.checked)} aria-label={tr('Friday is the weekly rest day')}/> {tr('Friday is the weekly rest day')}</label>
          <label className="form-label checkbox-row"><input type="checkbox" checked={ramadan} onChange={ev => setRamadan(ev.target.checked)} aria-label={tr('Ramadan reduced hours')}/> Ramadan reduced hours (Muslim workers)</label>
        </div>
        <div className="result-panel">
          <span className="result-label">{tr('Weekly hours')}</span>
          <strong className="result-value">{hours.weeklyHours} h</strong>
          <div className="result-rows">
            <div><span>{tr('Overtime above the weekly limit')}</span><strong>{hours.overtimeHours} h</strong></div>
          </div>
          <ul className="check-list" aria-label={tr('Working-hours checks')}>
            {hours.checks.map(c => <li key={c.label} className={c.ok ? 'pass' : 'fail'}><span>{c.ok ? 'Pass' : 'Fail'}</span> {c.label} <em>({c.detail})</em></li>)}
          </ul>
        </div>
      </section>

      <section className="card compliance-card">
        <CardHeader title={tr('Bank account for WPS')} subtitle={tr('Saudi IBAN format and check digits.')} tip="Salaries are paid through a bank and the wage file is submitted to Mudad. The bank prepares and signs the file; this check only validates the IBAN format and check digits before payroll is run." />
        <label className="form-label">{tr('IBAN')}<input value={iban} onChange={ev => setIban(ev.target.value)} aria-label={tr('Employee IBAN')} spellCheck={false}/></label>
        <div className="result-panel">
          <span className="result-label">{tr('IBAN check')}</span>
          <strong className="result-value">{ibanOk ? 'Valid format and check digits' : 'Not valid'}</strong>
          <Badge tone={ibanOk ? 'green' : 'red'}>{ibanOk ? 'Ready for WPS payroll' : 'Correct the IBAN before payroll'}</Badge>
        </div>
      </section>
    </div>

    <div className="dashboard-toolbar">
      <div className="methodology"><CalendarDays size={20}/><div><strong>{tr('Planning aid, not a legal determination')}</strong><p>{tr('These checks follow the Labour Law articles named above, as amended from 19 February 2025. Confirm against the current Arabic text and with qualified counsel before acting on a result.')}</p></div></div>
    </div>
  </>;
}

