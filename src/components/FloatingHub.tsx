import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BrainCircuit, ChevronRight, LayoutGrid, LockKeyhole, Search, X, type LucideIcon } from 'lucide-react';
import { canAccess, pageLabels, type Page, type Role } from '../lib/data';
import { t as tr } from '../lib/i18n';
import { HUB_ICONS } from './hubIcons';

interface Props {
  role: Role;
  navigate: (page: Page) => void;
  openAiSettings: () => void;
}

type Entry = { id: string; group: string; label: string; hint: string; icon: LucideIcon; run: () => void };

// Sections in display order. Pages appear only when the signed-in role can reach them (canAccess), so the window follows the same permissions as the sidebar.
const GROUPS: { id: string; label: string; pages: Page[]; locked?: boolean }[] = [
  { id: 'today', label: 'Today', pages: ['attendance', 'leave'] },
  { id: 'people', label: 'People', pages: ['dashboard', 'employees', 'recruitment', 'performance', 'lifecycle'] },
  { id: 'insights', label: 'Insights and compliance', pages: ['analytics', 'reports', 'compliance', 'templates'] },
  { id: 'finance', label: 'Finance', pages: ['payroll', 'expenses', 'invoicing'], locked: true },
  { id: 'tools', label: 'Tools', pages: ['settings', 'help'] },
];

const HINTS: Record<string, string> = {
  attendance: 'Check in, check out and site records',
  leave: 'Requests, team calendar and balances',
  dashboard: 'People overview and headcount',
  employees: 'Profiles, records and documents',
  recruitment: 'Candidates and hiring pipeline',
  performance: 'Goals, reviews and development',
  lifecycle: 'Transfers, exits and changes',
  analytics: 'Workforce trends and retention',
  reports: 'Reports and printable A4 pages',
  compliance: 'Labour and regulatory checks',
  templates: 'Document templates',
  payroll: 'Payroll runs and payslips',
  expenses: 'Expense claims',
  invoicing: 'Invoices and billing',
  settings: 'Workspace, integrations and access',
  help: 'Guides and support',
  ai: 'Connect AI agents in Settings',
};

// One floating entry point: a window with grouped, searchable pages the signed-in role can open.
export default function FloatingHub({ role, navigate, openAiSettings }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const searchId = useId();

  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = [];
    for (const group of GROUPS) {
      for (const page of group.pages) {
        if (!canAccess(role, page)) continue;
        list.push({ id: page, group: group.id, label: pageLabels[page], hint: HINTS[page], icon: HUB_ICONS[page], run: () => navigate(page) });
      }
    }
    if (canAccess(role, 'ai')) {
      list.push({ id: 'ai', group: 'tools', label: 'AI agents', hint: HINTS.ai, icon: BrainCircuit, run: openAiSettings });
    }
    return list;
  }, [role, navigate, openAiSettings]);

  // Close with Escape, return focus to the button, and move focus into the window when it opens.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (entries.length === 0) return null;

  function close(returnFocus = true) {
    setOpen(false);
    setQuery('');
    if (returnFocus) buttonRef.current?.focus();
  }

  const q = query.trim().toLowerCase();
  const matches = (e: Entry) => !q || tr(e.label).toLowerCase().includes(q) || tr(e.hint).toLowerCase().includes(q);
  const visibleGroups = GROUPS.map(g => ({ ...g, items: entries.filter(e => e.group === g.id && matches(e)) })).filter(g => g.items.length > 0);

  return (
    <>
      {open && <button type="button" className="floating-hub-backdrop" tabIndex={-1} aria-label={tr('Close quick access')} onClick={() => close()} />}
      <div className="floating-hub">
        {open && (
          <div ref={panelRef} className="floating-hub-panel" role="dialog" aria-labelledby={titleId}>
            <header className="floating-hub-head">
              <div>
                <h2 id={titleId}>{tr('Quick access')}</h2>
                <p>{tr('Go to any page you have access to.')}</p>
              </div>
              <button type="button" className="floating-hub-close" aria-label={tr('Close')} onClick={() => close()}>
                <X size={18} />
              </button>
            </header>

            <div className="floating-hub-search">
              <Search size={15} aria-hidden="true" />
              <label htmlFor={searchId} className="visually-hidden">{tr('Search pages')}</label>
              <input id={searchId} type="search" value={query} placeholder={tr('Search pages')} onChange={e => setQuery(e.target.value)} />
            </div>

            <div className="floating-hub-body">
              {visibleGroups.map(group => (
                <section key={group.id} className="floating-hub-group" aria-label={tr(group.label)}>
                  <h3>{tr(group.label)}{group.locked && <LockKeyhole size={10} aria-hidden="true" />}</h3>
                  <ul>
                    {group.items.map(({ id, label, hint, icon: Icon, run }) => (
                      <li key={id}>
                        <button type="button" className="floating-hub-item" onClick={() => { close(); run(); }}>
                          <span className="floating-hub-icon"><Icon size={16} aria-hidden="true" /></span>
                          <span className="floating-hub-text">
                            <strong>{tr(label)}</strong>
                            <small>{tr(hint)}</small>
                          </span>
                          <ChevronRight size={15} className="floating-hub-chevron" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {visibleGroups.length === 0 && <p className="floating-hub-empty" role="status">{tr('No pages match your search.')}</p>}
            </div>

            <footer className="floating-hub-foot">
              <span><kbd>Esc</kbd> {tr('closes this window')}</span>
            </footer>
          </div>
        )}
        <button
          ref={buttonRef}
          type="button"
          className="floating-hub-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={open ? tr('Close quick access') : tr('Quick access')}
          onClick={() => (open ? close() : setOpen(true))}
        >
          {open ? <X size={20} /> : <LayoutGrid size={20} />}
        </button>
      </div>
    </>
  );
}
