import { useState } from 'react';
import { Bot, LayoutGrid, MapPin, UserRound, X } from 'lucide-react';
import { canAccess, type Page, type Role } from '../lib/data';
import { t as tr } from '../lib/i18n';

interface Props {
  role: Role;
  navigate: (page: Page) => void;
  openAiSettings: () => void;
}

// One floating entry point for staff: attendance, employee self-service, and AI agents.
// Each entry only shows when the signed-in role can reach its page.
export default function FloatingHub({ role, navigate, openAiSettings }: Props) {
  const [open, setOpen] = useState(false);
  const items = [
    canAccess(role, 'attendance') && { id: 'attendance', label: tr('Attendance'), hint: tr('Check in, check out and site records'), icon: MapPin, run: () => navigate('attendance') },
    canAccess(role, 'employees') && { id: 'self-service', label: tr('Employee self-service'), hint: tr('Employee profiles and records'), icon: UserRound, run: () => navigate('employees') },
    role === 'Admin' && { id: 'ai', label: tr('AI agents'), hint: tr('Set up the AI connection in Settings'), icon: Bot, run: openAiSettings },
  ].filter(Boolean) as { id: string; label: string; hint: string; icon: typeof Bot; run: () => void }[];

  if (items.length === 0) return null;

  return (
    <div className="floating-hub">
      {open && (
        <div className="floating-hub-panel" role="menu" aria-label={tr('Quick access')}>
          <div className="floating-hub-title">{tr('Quick access')}</div>
          {items.map(({ id, label, hint, icon: Icon, run }) => (
            <button key={id} role="menuitem" className="floating-hub-item" onClick={() => { setOpen(false); run(); }}>
              <span className="floating-hub-icon"><Icon size={17} /></span>
              <span><strong>{label}</strong><small>{hint}</small></span>
            </button>
          ))}
        </div>
      )}
      <button className="floating-hub-button" aria-expanded={open} aria-label={open ? tr('Close quick access') : tr('Quick access')} onClick={() => setOpen(o => !o)}>
        {open ? <X size={20} /> : <LayoutGrid size={20} />}
      </button>
    </div>
  );
}
