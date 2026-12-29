import { useEffect, useId, useRef, useState } from 'react';
import { Bot, LayoutGrid, MapPin, UserRound, X, ChevronRight, type LucideIcon } from 'lucide-react';
import { canAccess, type Page, type Role } from '../lib/data';
import { t as tr } from '../lib/i18n';

interface Props {
  role: Role;
  navigate: (page: Page) => void;
  openAiSettings: () => void;
}

type Item = { id: string; label: string; hint: string; icon: LucideIcon; run: () => void };

// Quick access: a centred window with the three shortcuts staff use most. Each shortcut shows only when the role can reach it.
export default function FloatingHub({ role, navigate, openAiSettings }: Props) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const titleId = useId();

  const items = [
    canAccess(role, 'attendance') && { id: 'attendance', label: 'Attendance', hint: 'Check in, check out and site records', icon: MapPin, run: () => navigate('attendance') },
    canAccess(role, 'employees') && { id: 'self-service', label: 'Employee self-service', hint: 'Employee profiles and records', icon: UserRound, run: () => navigate('employees') },
    canAccess(role, 'ai') && { id: 'ai', label: 'AI agents', hint: 'Set up the AI connection in Settings', icon: Bot, run: openAiSettings },
  ].filter(Boolean) as Item[];

  // Focus the first shortcut when the window opens, and return focus to the button when it closes.
  useEffect(() => {
    if (open) {
      panelRef.current?.querySelector<HTMLElement>('button')?.focus();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      buttonRef.current?.focus();
    }
  }, [open]);

  // Escape closes; Tab stays inside the window (focus trap).
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        restoreFocus.current = true;
        setOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      if (focusable.length === 0) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (items.length === 0) return null;

  return (
    <>
      {open && (
        <div
          className="floating-hub-overlay"
          onClick={e => { if (e.target === e.currentTarget) { restoreFocus.current = true; setOpen(false); } }}
        >
          <div ref={panelRef} className="floating-hub-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <header className="floating-hub-head">
              <div>
                <h2 id={titleId}>{tr('Quick access')}</h2>
                <p>{tr('Shortcuts you use most.')}</p>
              </div>
              <button type="button" className="floating-hub-close" aria-label={tr('Close')} onClick={() => { restoreFocus.current = true; setOpen(false); }}>
                <X size={18} />
              </button>
            </header>
            <ul className="floating-hub-list">
              {items.map(({ id, label, hint, icon: Icon, run }) => (
                <li key={id}>
                  <button type="button" className="floating-hub-item" onClick={() => { restoreFocus.current = true; setOpen(false); run(); }}>
                    <span className="floating-hub-icon"><Icon size={18} aria-hidden="true" /></span>
                    <span className="floating-hub-text">
                      <strong>{tr(label)}</strong>
                      <small>{tr(hint)}</small>
                    </span>
                    <ChevronRight size={16} className="floating-hub-chevron" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="floating-hub">
        <button
          ref={buttonRef}
          type="button"
          className="floating-hub-button"
          hidden={open}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={tr('Quick access')}
          onClick={() => setOpen(true)}
        >
          <LayoutGrid size={20} />
        </button>
      </div>
    </>
  );
}
