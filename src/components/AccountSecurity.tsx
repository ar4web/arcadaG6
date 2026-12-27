import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, Users } from 'lucide-react';
import { Badge, CardHeader } from './UI';
import { t } from '../lib/i18n';
import { CLOSED_STATUSES } from '../lib/status.ts';

type Account = { email: string; name: string; role: string; twoFactor: boolean; employeeId?: string; clientId?: string };

// Employee records saved in this browser, so an Employee account can be linked to one of them.
const savedClients = (): Array<{ id: string; name: string }> => {
  try { return JSON.parse(localStorage.getItem('arcada-clients-v1') ?? '[]'); } catch { return []; }
};
const savedPeople = (): Array<{ id: string; name: string; status: string }> => {
  try { return JSON.parse(localStorage.getItem('arcada-people-v1') ?? '[]'); } catch { return []; }
};
type Me = { email: string; name: string; role: string };

async function api(method: string, path: string, body?: unknown): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

const messageOf = (json: Record<string, unknown>, fallback: string) => (typeof json.error === 'string' ? t(json.error) : fallback);

/** Account and sign-in security, served by the Arcada server. Shown in Settings when the server is present. */
export function AccountSecurity() {
  const [me, setMe] = useState<Me | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newRole, setNewRole] = useState('Viewer');
  const [people] = useState(savedPeople);
  const [clients] = useState(savedClients);

  // Reads the signed-in user and, for administrators, the account list.
  const load = (): Promise<void> => api('GET', '/api/session').then(async session => {
    const user = (session.json.user as Me | null) ?? null;
    setMe(user);
    if (user?.role === 'Admin') {
      const list = await api('GET', '/api/users');
      if (list.ok) setAccounts((list.json.users as Account[]) ?? []);
    }
  });
  const refresh = () => { void load(); };

  useEffect(() => { void load(); }, []);

  function report(ok: boolean, json: Record<string, unknown>, success: string, failure: string) {
    setError(ok ? '' : messageOf(json, failure));
    setNotice(ok ? success : '');
  }

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const next = String(f.get('new') ?? '');
    if (next !== String(f.get('confirm') ?? '')) { setError(t('The new passwords do not match.')); return; }
    const r = await api('POST', '/api/account/password', { current: String(f.get('current') ?? ''), new: next });
    if (r.ok) {
      // Every session ends after a password change, so the app returns to sign-in.
      window.dispatchEvent(new Event('arcada:session-expired'));
      return;
    }
    report(false, r.json, '', t('Could not change the password.'));
  }

  async function startTwoFactor() {
    const r = await api('POST', '/api/account/2fa/setup', {});
    if (r.ok) { setSetup({ secret: String(r.json.secret), uri: String(r.json.uri) }); setError(''); setNotice(''); }
    else report(false, r.json, '', t('Could not start set-up.'));
  }

  async function enableTwoFactor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') ?? '').trim();
    const r = await api('POST', '/api/account/2fa/enable', { code });
    if (r.ok) { setSetup(null); report(true, r.json, t('Two-step sign-in is on. You will need a code when you sign in.'), ''); refresh(); }
    else report(false, r.json, '', t('Could not turn on two-step sign-in.'));
  }

  async function disableTwoFactor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password') ?? '');
    const r = await api('POST', '/api/account/2fa/disable', { password });
    if (r.ok) { report(true, r.json, t('Two-step sign-in is off.'), ''); refresh(); }
    else report(false, r.json, '', t('Could not turn off two-step sign-in.'));
  }

  async function addAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await api('POST', '/api/users', { name: String(f.get('name') ?? ''), email: String(f.get('email') ?? ''), role: String(f.get('role') ?? 'Viewer'), password: String(f.get('password') ?? ''), ...(newRole === 'Employee' ? { employeeId: String(f.get('employeeId') ?? '') } : {}), ...(newRole === 'Vendor' ? { clientId: String(f.get('clientId') ?? '') } : {}) });
    if (r.ok) { e.currentTarget.reset(); report(true, r.json, t('Account added. Share the password with the person securely.'), ''); refresh(); }
    else report(false, r.json, '', t('Could not add the account.'));
  }

  async function resetPassword(e: React.FormEvent<HTMLFormElement>, email: string) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password') ?? '');
    const r = await api('POST', '/api/users/reset-password', { email, password });
    if (r.ok) { setResetFor(null); report(true, r.json, t('Password reset. Their existing sessions have ended.'), ''); }
    else report(false, r.json, '', t('Could not reset the password.'));
  }

  async function turnOffForAccount(email: string) {
    const r = await api('POST', '/api/users/two-factor-off', { email });
    if (r.ok) { report(true, r.json, t('Two-step sign-in is off for that account.'), ''); refresh(); }
    else report(false, r.json, '', t('Could not change that account.'));
  }

  if (!me) return <section className="card settings-card"><p className="form-note">{t('Sign in to manage your account.')}</p></section>;

  return <>
    {(notice || error) && <p className={error ? 'signin-error' : 'form-note'} role={error ? 'alert' : 'status'}>{error || notice}</p>}

    <section className="card settings-card">
      <CardHeader title={t('Your password')} subtitle={`${me.name} · ${me.email}`}/>
      <form className="form-grid" onSubmit={changePassword}>
        <label className="form-label">{t('Current password')}<input name="current" type="password" autoComplete="current-password" required/></label>
        <label className="form-label">{t('New password')}<input name="new" type="password" autoComplete="new-password" minLength={12} required/></label>
        <label className="form-label">{t('Confirm new password')}<input name="confirm" type="password" autoComplete="new-password" minLength={12} required/></label>
        <div><button className="button primary" type="submit"><KeyRound size={15}/>{t('Change password')}</button></div>
      </form>
      <p className="form-note">{t('Changing your password signs you out everywhere. Use at least 12 characters.')}</p>
    </section>

    <section className="card settings-card">
      <CardHeader title={t('Two-step sign-in')} subtitle={t('A 6-digit code from an authenticator app, in addition to your password.')} action={<Badge tone={setup || accounts.find(a => a.email === me.email)?.twoFactor ? 'green' : 'gray'}>{t('Authenticator app')}</Badge>}/>
      {!setup && <button className="button secondary" onClick={startTwoFactor}><ShieldCheck size={15}/>{t('Set up two-step sign-in')}</button>}
      {setup && <div className="notice">
        <ShieldCheck size={18}/>
        <div>
          <p>{t('Add this key to your authenticator app (Google Authenticator, Microsoft Authenticator, 1Password or similar), then enter the 6-digit code it shows.')}</p>
          <p><strong>{t('Key')}</strong>: <code>{setup.secret}</code></p>
          <p><a href={setup.uri}>{t('Open in an authenticator app')}</a></p>
          <form onSubmit={enableTwoFactor} className="form-grid">
            <label className="form-label">{t('6-digit code')}<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required/></label>
            <div><button className="button primary" type="submit">{t('Turn on')}</button></div>
          </form>
        </div>
      </div>}
      {!setup && accounts.find(a => a.email === me.email)?.twoFactor && <form onSubmit={disableTwoFactor} className="form-grid">
        <label className="form-label">{t('Your password, to turn it off')}<input name="password" type="password" autoComplete="current-password" required/></label>
        <div><button className="button danger" type="submit">{t('Turn off two-step sign-in')}</button></div>
      </form>}
    </section>

    {me.role === 'Admin' && <section className="card settings-card">
      <CardHeader title={t('Accounts')} subtitle={t('Only administrators can add accounts, reset passwords, or turn off two-step sign-in for someone else.')} action={<span className="muted"><Users size={14}/> {accounts.length}</span>}/>
      <div className="table-scroll"><table>
        <thead><tr><th>{t('Name')}</th><th>{t('Email')}</th><th>{t('Role')}</th><th>{t('Two-step')}</th><th>{t('Actions')}</th></tr></thead>
        <tbody>{accounts.map(a => <tr key={a.email}>
          <td><strong>{a.name}</strong>{a.employeeId && <div className="muted">{a.employeeId}</div>}{a.clientId && <div className="muted">{a.clientId}</div>}</td><td>{a.email}</td><td>{t(a.role)}</td>
          <td><Badge tone={a.twoFactor ? 'green' : 'gray'}>{a.twoFactor ? t('On') : t('Off')}</Badge></td>
          <td>
            {resetFor === a.email
              ? <form className="table-actions" onSubmit={e => resetPassword(e, a.email)}><input name="password" type="password" autoComplete="new-password" minLength={12} placeholder={t('New password (12+ characters)')} aria-label={t('New password')} required/><button className="button primary compact" type="submit">{t('Save')}</button><button className="button secondary compact" type="button" onClick={() => setResetFor(null)}>{t('Cancel')}</button></form>
              : <div className="table-actions"><button className="button secondary compact" onClick={() => setResetFor(a.email)}>{t('Reset password')}</button>{a.twoFactor && <button className="button secondary compact" onClick={() => turnOffForAccount(a.email)}>{t('Turn off two-step')}</button>}</div>}
          </td>
        </tr>)}</tbody>
      </table></div>
      <form className="form-grid" onSubmit={addAccount} style={{ marginTop: 16 }}>
        <label className="form-label">{t('Name')}<input name="name" required maxLength={100}/></label>
        <label className="form-label">{t('Email')}<input name="email" type="email" required/></label>
        <label className="form-label">{t('Role')}<select name="role" value={newRole} onChange={e => setNewRole(e.target.value)}>{['Admin', 'Manager', 'Finance', 'Viewer', 'Employee', 'Vendor'].map(r => <option key={r} value={r}>{t(r)}</option>)}</select></label>
        {newRole === 'Vendor' && <label className="form-label">{t('Client company')}<select name="clientId" required defaultValue=""><option value="" disabled>{t('Choose a client company')}</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}</select></label>}
        {newRole === 'Employee' && <label className="form-label">{t('Employee record')}<select name="employeeId" required defaultValue=""><option value="" disabled>{t('Choose an employee')}</option>{people.filter(p => !CLOSED_STATUSES.includes(p.status)).map(p => <option key={p.id} value={p.id}>{p.name} · {p.id}</option>)}</select></label>}
        <label className="form-label">{t('Starting password')}<input name="password" type="password" autoComplete="new-password" minLength={12} required/></label>
        <div><button className="button primary" type="submit">{t('Add account')}</button></div>
      </form>
    </section>}
  </>;
}
