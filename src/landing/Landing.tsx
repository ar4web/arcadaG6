import { Calculator, FileText, Landmark, ShieldCheck, Users, Wallet, CalendarDays, BadgeCheck } from 'lucide-react';

const features = [
  { icon: Users, title: 'Employees and records', text: 'Saudi and expatriate staff in one place, with nationality, basic salary and allowances. Changes are effective-dated.' },
  { icon: CalendarDays, title: 'Leave and working hours', text: 'Annual leave, sick leave, probation and weekly hours calculated against the Labour Law articles, including Ramadan hours.' },
  { icon: Calculator, title: 'Overtime and end of service', text: 'Overtime at the statutory rate, end-of-service award and final settlement, with the rules shown next to each figure.' },
  { icon: Landmark, title: 'GOSI and WPS readiness', text: 'Contribution estimates by nationality and track, and a bank-account check for the Saudi IBAN format before payroll is sent.' },
  { icon: BadgeCheck, title: 'Nitaqat estimate', text: 'Saudization percentage and band from your headcount, so you can plan hires before a visit or a review.' },
  { icon: FileText, title: 'Bilingual documents', text: 'Commercial and HR templates in Arabic and English, with a sign-off block and an official stamp box. Review with counsel before use.' },
  { icon: Wallet, title: 'Payroll and invoicing', text: 'Payroll totals, expenses and VAT at 15% with the ZATCA readiness checklist.' },
  { icon: ShieldCheck, title: 'Audit trail', text: 'Every change and export is logged, so the record of who did what is available for review.' },
];

const steps = [
  { n: '01', t: 'Add your company and staff', d: 'Import or enter employees with their nationality, salary and allowances.' },
  { n: '02', t: 'Set your working rules', d: 'Working days, weekly hours and rest days are checked against the statute.' },
  { n: '03', t: 'Run the checks each month', d: 'Payroll, GOSI, WPS and Nitaqat figures are ready before the deadline.' },
];

export default function Landing() {
  return <div className="lp">
    <header className="lp-nav">
      <a className="lp-brand" href="#top" aria-label="Arcada home"><span className="lp-mark">A</span><span>arcada<span className="lp-dot">.</span></span></a>
      <nav aria-label="Main">
        <a href="#features">Features</a>
        <a href="#how">How it works</a>
        <a href="#report">Compliance report</a>
      </nav>
      <a className="lp-btn lp-btn-small" href="#contact">Book a demo</a>
    </header>

    <section className="lp-hero" id="top">
      <div className="lp-eyebrow">Saudi labour law · GOSI · WPS · Nitaqat · ZATCA</div>
      <h1>Workforce compliance,<br/>built for Saudi businesses.</h1>
      <p className="lp-lead">Arcada keeps your people, leave, payroll and government reporting in one workspace. Every figure shows the rule behind it, so you can check it before it reaches the ministry or the bank.</p>
      <div className="lp-actions">
        <a className="lp-btn" href="#contact">Book a demo</a>
        <a className="lp-btn lp-btn-ghost" href="#features">See what it does</a>
      </div>
      <p className="lp-note">Prototype. Calculations follow the Labour Law articles cited in the product. Confirm with qualified counsel and the official portals before acting.</p>
    </section>

    <section className="lp-band" aria-label="Key figures">
      <div><strong>Arabic + English</strong><span>every document and label</span></div>
      <div><strong>Statute-cited</strong><span>each calculation names its article</span></div>
      <div><strong>Effective-dated</strong><span>transfers and changes keep history</span></div>
      <div><strong>Audit-logged</strong><span>changes and exports are recorded</span></div>
    </section>

    <section className="lp-section" id="features">
      <div className="lp-section-head">
        <div className="lp-eyebrow">Features</div>
        <h2>Everything a Saudi HR and finance team checks each month.</h2>
      </div>
      <div className="lp-grid">
        {features.map(f => <article className="lp-card" key={f.title}>
          <div className="lp-icon"><f.icon size={20}/></div>
          <h3>{f.title}</h3>
          <p>{f.text}</p>
        </article>)}
      </div>
    </section>

    <section className="lp-section lp-alt" id="how">
      <div className="lp-section-head">
        <div className="lp-eyebrow">How it works</div>
        <h2>Three steps to a monthly compliance run.</h2>
      </div>
      <ol className="lp-steps">
        {steps.map(s => <li key={s.n}><span>{s.n}</span><h3>{s.t}</h3><p>{s.d}</p></li>)}
      </ol>
    </section>

    <section className="lp-section" id="report">
      <div className="lp-section-head">
        <div className="lp-eyebrow">Compliance report</div>
        <h2>What the product covers, and what still needs a human check.</h2>
      </div>
      <div className="lp-report">
        <div>
          <h3>Covered by the calculations</h3>
          <ul>
            <li>Annual leave entitlement and unused-leave payout (Arts. 109 and 111)</li>
            <li>Sick leave pay tiers (Art. 117)</li>
            <li>Probation with the 180-day total cap (Art. 53)</li>
            <li>Weekly hours, breaks and Ramadan hours (Arts. 98, 101, 104)</li>
            <li>Overtime at the statutory rate (Art. 107)</li>
            <li>GOSI contributions by nationality and track, with the contribution cap</li>
            <li>Saudi IBAN format and check digits for WPS</li>
          </ul>
        </div>
        <div>
          <h3>Needs a person to confirm</h3>
          <ul>
            <li>Legal wording of contracts and templates (counsel review)</li>
            <li>GOSI rates for each period, against the current GOSI notice</li>
            <li>WPS file upload and deadlines on the Mudad portal</li>
            <li>Nitaqat band, which depends on the official calculation at the time</li>
            <li>Employer-specific allowances and any collective agreement terms</li>
          </ul>
        </div>
      </div>
    </section>

    <section className="lp-cta" id="contact">
      <h2>See it with your own headcount.</h2>
      <p>Tell us your company size and the checks you run each month. We will show you the workspace with those numbers.</p>
      <a className="lp-btn" href="mailto:hello@arcada.example?subject=Arcada%20demo">Book a demo</a>
    </section>

    <footer className="lp-foot">
      <span>Arcada · Prototype</span>
      <span>Not legal or tax advice.</span>
    </footer>
  </div>;
}
