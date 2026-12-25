import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { Badge, CardHeader } from '../components/UI';
import { buildHtml, buildRows, fields, fieldsUsed, templates } from '../lib/templates';

interface Props {
  notify: (s: string) => void;
  log: (s: string) => void;
}

const groupLabel = { commercial: 'Commercial & B2B', hr: 'HR & labour' } as const;

export default function Templates({ notify, log }: Props) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(templates[0].id);
  // Values are shared across templates, so the company name and CR number only need entering once.
  const [values, setValues] = useState<Record<string, string>>({});

  const selected = templates.find(t => t.id === selectedId) ?? templates[0];
  const keys = fieldsUsed(selected);
  const rows = buildRows(selected, values);
  const filtered = templates.filter(t => `${t.name.en} ${t.name.ar}`.toLowerCase().includes(query.trim().toLowerCase()));
  const groups = (['commercial', 'hr'] as const).map(g => ({ group: g, items: filtered.filter(t => t.group === g) }));
  const filledCount = keys.filter(k => values[k]?.trim()).length;

  function setValue(key: string, value: string) {
    setValues(prev => ({ ...prev, [key]: value }));
  }

  function download() {
    const html = buildHtml(selected, values);
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selected.id}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    log(`Downloaded document template ${selected.id} (${filledCount} of ${keys.length} fields filled)`);
    notify(`${selected.name.en} downloaded. Open it in a browser to print or save as PDF.`);
  }

  return <>
    <div className="page-intro">
      <div>
        <div className="eyebrow">STANDARD DOCUMENTS · ENGLISH & ARABIC</div>
        <h1>Document templates<span className="heading-dot">.</span></h1>
        <p>Bilingual Saudi business and HR documents with standard placeholders and a sign-off block. Templates are for review by counsel before use.</p>
      </div>
      <div className="page-actions">
        <Badge tone="gray">{templates.length} templates</Badge>
      </div>
    </div>

    <div className="tpl-grid">
      <section className="card compliance-card">
        <CardHeader title="Choose a document" subtitle="Search by English or Arabic name."/>
        <div className="tpl-search"><Search size={15}/><input aria-label="Search templates" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search · بحث"/></div>
        {groups.map(g => g.items.length > 0 && <div key={g.group} className="tpl-group">
          <div className="nav-group-label">{groupLabel[g.group]}</div>
          {g.items.map(t => <button key={t.id} className={`tpl-pick ${t.id === selected.id ? 'active' : ''}`} aria-current={t.id === selected.id ? 'true' : undefined} onClick={() => setSelectedId(t.id)}>
            <span>{t.name.en}</span><span dir="rtl" className="tpl-pick-ar">{t.name.ar}</span>
          </button>)}
        </div>)}
        {filtered.length === 0 && <p className="quiet-message">No template matches that search.</p>}
      </section>

      <div className="tpl-main">
        <section className="card compliance-card">
          <CardHeader title="Fill in the fields" subtitle={`${filledCount} of ${keys.length} filled. Values appear in both languages, so enter names as they should read in each.`}/>
          <div className="tpl-fields">
            {keys.map(k => <label key={k} className="form-label">{fields[k].label}
              <input value={values[k] ?? ''} placeholder={fields[k].en} onChange={e => setValue(k, e.target.value)} maxLength={160}/>
            </label>)}
          </div>
          <div className="modal-actions">
            <button className="button secondary" onClick={() => setValues({})} disabled={filledCount === 0}>Clear fields</button>
            <button className="button primary" onClick={download}><Download size={15}/>Download HTML</button>
          </div>
        </section>

        <section className="card compliance-card">
          <CardHeader title={selected.name.en} subtitle={selected.name.ar}/>
          <div className="table-scroll">
            <table className="tpl-table">
              <thead><tr><th>English</th><th dir="rtl">العربية</th></tr></thead>
              <tbody>
                {rows.map((r, i) => r.kind === 'heading'
                  ? <tr key={i} className="tpl-heading"><td dir="ltr">{r.en}</td><td dir="rtl">{r.ar}</td></tr>
                  : r.kind === 'box'
                    ? <tr key={i}><td dir="ltr">{r.en}<div className="tpl-box"/></td><td dir="rtl">{r.ar}</td></tr>
                    : <tr key={i}><td dir="ltr">{r.en}</td><td dir="rtl">{r.ar}</td></tr>)}
              </tbody>
            </table>
          </div>
          <p className="table-footnote">Bracketed fields such as [Date] / [التاريخ] remain until you enter a value. Review with counsel before issue.</p>
        </section>
      </div>
    </div>
  </>;
}
