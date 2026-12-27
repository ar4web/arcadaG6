import { t as tr } from '../lib/i18n';
import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { Badge, CardHeader } from '../components/UI';
import { buildHtml, buildSegmentRows, fields, fieldsUsed, templates, type Segment, type SegmentRow } from '../lib/templates';
import { useStoredState } from '../lib/store';
import { COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS } from '../lib/company';

interface Props {
  notify: (s: string) => void;
  log: (s: string) => void;
}

const groupLabel = { commercial: 'Commercial & B2B', hr: 'HR & labour' } as const;

export default function Templates({ notify, log }: Props) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(templates[0].id);
  // Values are shared across templates, so the company name and CR number only need entering once.
  const [companyAddress] = useStoredState(COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS);
  const [values, setValues] = useState<Record<string, string>>(() => ({ address: companyAddress }));

  const selected = templates.find(t => t.id === selectedId) ?? templates[0];
  const keys = fieldsUsed(selected);
  const rows = buildSegmentRows(selected);
  const filtered = templates.filter(t => `${t.name.en} ${t.name.ar}`.toLowerCase().includes(query.trim().toLowerCase()));
  const groups = (['commercial', 'hr'] as const).map(g => ({ group: g, items: filtered.filter(t => t.group === g) }));
  const filledCount = keys.filter(k => values[k]?.trim()).length;

  // Renders a line of the document: text as-is, field keys as inline inputs filled directly in the document.
  function renderSegments(segs: Segment[], lang: 'en' | 'ar') {
    return segs.map((seg, i) => {
      if ('text' in seg) return <span key={i}>{seg.text}</span>;
      const value = values[seg.key] ?? '';
      const placeholder = fields[seg.key]?.[lang] ?? `{${seg.key}}`;
      return <input key={i} className="tpl-inline" value={value} placeholder={placeholder} size={Math.max(12, placeholder.length)}
        aria-label={fields[seg.key]?.label ?? seg.key} dir={lang === 'en' ? 'ltr' : 'rtl'}
        onChange={e => setValue(seg.key, e.target.value)}/>;
    });
  }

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
        <div className="eyebrow">{tr('STANDARD DOCUMENTS · ENGLISH & ARABIC')}</div>
        <h1>{tr('Document templates')}<span className="heading-dot">.</span></h1>
        <p>{tr('Bilingual Saudi business and HR documents with standard placeholders and a sign-off block. Templates are for review by counsel before use.')}</p>
      </div>
      <div className="page-actions">
        <Badge tone="gray">{templates.length} templates</Badge>
      </div>
    </div>

    <div className="tpl-grid">
      <section className="card compliance-card">
        <CardHeader title={tr('Choose a document')} subtitle={tr('Search by document name.')}/>
        <div className="tpl-search"><Search size={15}/><input aria-label={tr('Search templates')} value={query} onChange={e => setQuery(e.target.value)} placeholder={tr('Search · بحث')}/></div>
        {groups.map(g => g.items.length > 0 && <div key={g.group} className="tpl-group">
          <div className="nav-group-label">{groupLabel[g.group]}</div>
          {g.items.map(t => <button key={t.id} className={`tpl-pick ${t.id === selected.id ? 'active' : ''}`} aria-current={t.id === selected.id ? 'true' : undefined} onClick={() => setSelectedId(t.id)}>
            <span>{t.name.en}</span><span dir="rtl" className="tpl-pick-ar">{t.name.ar}</span>
          </button>)}
        </div>)}
        {filtered.length === 0 && <p className="quiet-message">{tr('No template matches that search.')}</p>}
      </section>

      <div className="tpl-main">
        <section className="card compliance-card">
          <CardHeader
            title={selected.name.en}
            subtitle={selected.name.ar}
            action={<div className="tpl-actions">
              <span className="tpl-count">{filledCount} of {keys.length} filled</span>
              <button className="button secondary" onClick={() => setValues({})} disabled={filledCount === 0}>{tr('Clear fields')}</button>
              <button className="button primary" onClick={download}><Download size={15}/>{tr('Download HTML')}</button>
            </div>}
          />
          <div className="table-scroll">
            <table className="tpl-table">
              <tbody>
                {rows.map((r: SegmentRow, i) => r.kind === 'heading'
                  ? <tr key={i} className="tpl-heading"><td dir="ltr">{renderSegments(r.en, 'en')}</td><td dir="rtl">{renderSegments(r.ar, 'ar')}</td></tr>
                  : r.kind === 'box'
                    ? <tr key={i}><td dir="ltr">{renderSegments(r.en, 'en')}<div className="tpl-box"/></td><td dir="rtl">{renderSegments(r.ar, 'ar')}</td></tr>
                    : <tr key={i}><td dir="ltr">{renderSegments(r.en, 'en')}</td><td dir="rtl">{renderSegments(r.ar, 'ar')}</td></tr>)}
              </tbody>
            </table>
          </div>
          <p className="table-footnote">{tr('Click a field such as Date [ Date ] in the document and type. Unfilled fields keep their placeholder. Review with counsel before issue.')}</p>
        </section>
      </div>
    </div>
  </>;
}
