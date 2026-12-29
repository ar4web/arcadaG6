import { cloneElement, isValidElement, type ReactNode, type ButtonHTMLAttributes, type ReactElement } from 'react';
import { useId } from 'react';
import { t as tr } from '../lib/i18n';

// Arcada UI kit (plan step 2). Each component has every state in kit.css:
// default, hover, focus-visible, disabled, error, loading, empty. Not used by pages yet.

type ButtonVariant = 'primary' | 'secondary' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';
export function Button({ variant = 'primary', size = 'md', loading = false, children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean }) {
  return <button {...rest} className={`kit-button ${variant} ${size} ${loading ? 'is-loading' : ''}`} disabled={disabled || loading} aria-busy={loading || undefined}>
    {children}
  </button>;
}

export function Panel({ title, subtitle, actions, children, tone = 'default', flush = false }:
  { title: string; subtitle?: string; actions?: ReactNode; children?: ReactNode; tone?: 'default' | 'muted'; flush?: boolean }) {
  return <section className={`kit-panel ${tone}`}>
    <header className="kit-panel-head">
      <div><h2>{tr(title)}</h2>{subtitle && <p>{tr(subtitle)}</p>}</div>
      {actions && <div className="kit-panel-actions">{actions}</div>}
    </header>
    <div className={`kit-panel-body ${flush ? 'flush' : ''}`}>{children}</div>
  </section>;
}

export function PageHeader({ eyebrow, title, description, actions }:
  { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <header className="kit-page-header">
    <div>
      {eyebrow && <div className="kit-eyebrow">{tr(eyebrow)}</div>}
      <h1>{tr(title)}<span className="heading-dot">.</span></h1>
      {description && <p>{tr(description)}</p>}
    </div>
    {actions && <div className="kit-page-actions">{actions}</div>}
  </header>;
}

export type BadgeTone = 'neutral' | 'action' | 'warning' | 'danger';
export function StatusBadge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`kit-badge ${tone}`}><span className="kit-badge-dot" aria-hidden="true" />{children}</span>;
}

// A labelled field. The label is always visible and wraps the control.
// Help and error text are linked to the control with aria-describedby.
export function FormField({ label, help, error, required = false, children }:
  { label: string; help?: string; error?: string; required?: boolean; children: ReactNode }) {
  const id = useId();
  const helpId = `${id}-help`, errorId = `${id}-error`;
  const describedBy = error ? errorId : help ? helpId : undefined;
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ 'aria-describedby'?: string; 'aria-invalid'?: boolean }>, { 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })
    : children;
  return <label className={`kit-field ${error ? 'has-error' : ''}`}>
    <span className="kit-field-label">{tr(label)}{required && <span aria-hidden="true"> *</span>}</span>
    <span className="kit-field-control">{control}</span>
    {help && !error && <span id={helpId} className="kit-field-help">{tr(help)}</span>}
    {error && <span id={errorId} role="alert" className="kit-field-error">{tr(error)}</span>}
  </label>;
}

// A summary figure: icon, label and value. Used in the top row of a page.
export function StatCard({ icon, label, value }: { icon?: ReactNode; label: string; value: ReactNode }) {
  return <div className="kit-stat">
    {icon && <span className="kit-stat-icon" aria-hidden="true">{icon}</span>}
    <div><span className="kit-stat-label">{tr(label)}</span><strong className="kit-stat-value">{value}</strong></div>
  </div>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="kit-empty" role="status">
    <strong>{tr(title)}</strong>
    {description && <p>{tr(description)}</p>}
    {action}
  </div>;
}
