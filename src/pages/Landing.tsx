import { ArrowRight, Check, ShieldCheck, Users, CalendarDays, Clock3, Landmark, FileText, Scale, BadgeCheck } from 'lucide-react';

const features = [
  { icon: Users, title: 'Employee directory', text: 'Profiles with nationality, basic wage, allowances, bank account and status. Changes are logged.' },
  { icon: CalendarDays, title: 'Leave and attendance', text: 'Annual leave entitlement of 21 days, rising to 30 after five years. Requests count Sunday–Thursday working days.' },
  { icon: Clock3, title: 'Working-hours checks', text: 'Daily and weekly ceilings, Ramadan reduction, break rules and Friday rest, with overtime above the weekly limit.' },
  { icon: Landmark, title: 'Payroll and GOSI', text: 'GOSI employee and employer shares by track, the SAR 45,000 contributory cap, and a WPS bank-account check.' },
  { icon: Scale, title: 'End-of-service', text: 'Article 84 and Article 85 awards, unused-leave settlement and probation tracking within the 180-day cap.' },
  { icon: FileText, title: 'Bilingual documents', text: '24 Arabic and English templates for contracts, notices and HR letters, with signature and stamp blocks.' },
];

const compliance = [
  ['Annual leave', '21 days a year; 30 days after 5 continuous years', 'Art. 109'],
  ['Sick leave', '30 days full pay, 60 days at 75%, 30 days unpaid', 'Art. 117'],
  ['Probation', 'Written in the contract; 180-day total cap', 'Art. 53–54'],
  ['Working hours', '8 h a day and 48 h a week; Ramadan 6 h and 36 h', 'Art. 98'],
  ['Breaks and rest', 'No more than 5 h without a 30-minute break; Friday rest', 'Art. 101, 104'],
  ['Overtime', 'Hourly wage plus 50% of basic hourly wage', 'Art. 107'],
  ['End of service', 'Half a month a year to 5 years, then one month', 'Art. 84–85'],
  ['Salary transfer', 'Wage Protection System through Mudad and a bank', 'WPS'],
];

const plans = [
  { name: 'Starter', who: 'Small teams getting organised', points: ['Employee directory', 'Leave and attendance', 'Working-hours checks'] },
  { name: 'Growth', who: 'Growing HR and payroll teams', points: ['Everything in Starter', 'GOSI, EOSB and probation', 'Bilingual document templates'] },
  { name: 'Enterprise', who: 'Multi-entity groups', points: ['Everything in Growth', 'Nitaqat tracking across entities', 'Audit log and permissions matrix'] },
];

export default function Landing() {
  return (
    <div className="lp">
      <header className="lp-nav">
        <a className="lp-brand" href="#home" aria-label="arcada home"><span className="lp-logo">a</span><strong>arcada<span>.</span></strong></a>
        <nav aria-label="Page sections">
          <a href="#features">Features</a>
          <a href="#saudi">Saudi compliance</a>
          <a href="#pricing">Pricing</a>
          <a href="#security">Security</a>
        </nav>
        <a className="lp-btn lp-btn-primary" href="#dashboard">Open the app <ArrowRight size={15}/></a>
      </header>

      <section className="lp-hero">
        <div className="lp-hero-copy">
          <span className="lp-eyebrow">HR, payroll and compliance for Saudi employers</span>
          <h1>Run your people operations the Saudi way.</h1>
          <p>Arcada keeps leave, working hours, probation, GOSI, end-of-service and wage-protection readiness in one workspace, with the Labour Law rules built in and every calculation shown.</p>
          <div className="lp-cta">
            <a className="lp-btn lp-btn-primary" href="#dashboard">Open the app <ArrowRight size={15}/></a>
            <a className="lp-btn lp-btn-ghost" href="#saudi">See the Saudi rules</a>
          </div>
          <p className="lp-fine">Prototype workspace with sample data. Nothing is sent to a government system.</p>
        </div>
        <figure className="lp-shot">
          <img src="/product-dashboard.png" alt="Arcada dashboard showing headcount growth, department mix and leave" width="1440" height="900"/>
        </figure>
      </section>

      <section id="features" className="lp-section">
        <div className="lp-head"><span className="lp-eyebrow">Features</span><h2>Everything an HR team needs, in one place.</h2></div>
        <div className="lp-grid-3">
          {features.map(f => <article className="lp-card" key={f.title}><f.icon size={20} aria-hidden="true"/><h3>{f.title}</h3><p>{f.text}</p></article>)}
        </div>
      </section>

      <section id="saudi" className="lp-section lp-tint">
        <div className="lp-head"><span className="lp-eyebrow">Saudi compliance</span><h2>The rules, cited to their articles.</h2><p>Each figure is taken from the Labour Law and its amendments in force from 19 February 2025. Confirm against the current Arabic text with qualified counsel.</p></div>
        <div className="lp-table-wrap">
          <table className="lp-table">
            <thead><tr><th>Topic</th><th>Rule</th><th>Reference</th></tr></thead>
            <tbody>{compliance.map(([a, b, c]) => <tr key={a}><td>{a}</td><td>{b}</td><td>{c}</td></tr>)}</tbody>
          </table>
        </div>
        <ul className="lp-checks">
          <li><Check size={15}/> GOSI shares: 9.75% / 11.75% for pre-July-2024 Saudi contributors, 10.75% / 12.75% for new entrants from 1 July 2026, 0% / 2% for expatriates.</li>
          <li><Check size={15}/> Overtime, end-of-service and GOSI are calculated on basic salary plus wage-forming allowances.</li>
          <li><Check size={15}/> Nitaqat and Saudization figures count Qiwa-authenticated contracts, as the 2026 counting rule requires.</li>
        </ul>
      </section>

      <section id="pricing" className="lp-section">
        <div className="lp-head"><span className="lp-eyebrow">Pricing</span><h2>Plans for teams at every stage.</h2><p>Placeholder tiers for the product layout. Prices are set before launch and are not shown here.</p></div>
        <div className="lp-grid-3">
          {plans.map(p => <article className="lp-card lp-plan" key={p.name}><h3>{p.name}</h3><p className="lp-muted">{p.who}</p><ul>{p.points.map(x => <li key={x}><Check size={14}/> {x}</li>)}</ul><a className="lp-btn lp-btn-ghost" href="#dashboard">Start with sample data</a></article>)}
        </div>
      </section>

      <section id="security" className="lp-section lp-tint">
        <div className="lp-head"><span className="lp-eyebrow">Security and data</span><h2>Built to be production-ready, honestly labelled.</h2></div>
        <div className="lp-grid-3">
          <article className="lp-card"><ShieldCheck size={20} aria-hidden="true"/><h3>Role-based access</h3><p>Admin, Manager and Viewer roles control what each person can see and change.</p></article>
          <article className="lp-card"><BadgeCheck size={20} aria-hidden="true"/><h3>Audit trail</h3><p>Changes to people, leave and documents are recorded in the workspace audit log.</p></article>
          <article className="lp-card"><Landmark size={20} aria-hidden="true"/><h3>Integrations are planned</h3><p>Qiwa, GOSI, Mudad and Muqeem connections are tracked as records today; live integrations are not yet built.</p></article>
        </div>
      </section>

      <footer className="lp-foot">
        <p><strong>Not legal advice.</strong> Calculations follow published Saudi rules for planning. Document templates are drafts for review by Saudi legal counsel. Notarisation may be required for powers of attorney.</p>
        <p>© Arcada prototype · <a href="#dashboard">Open the app</a></p>
      </footer>
    </div>
  );
}
