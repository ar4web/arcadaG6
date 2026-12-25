import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { signIn, AuthError } from '../lib/session';
import { t } from '../lib/i18n';

export default function SignIn({ onSignedIn }: { onSignedIn: (user: { email: string; name: string; role: 'Admin' | 'Manager' | 'Viewer' | 'Finance' }) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const user = await signIn(String(form.get('email') ?? '').trim(), String(form.get('password') ?? ''), needsCode ? String(form.get('code') ?? '').trim() : '');
      onSignedIn(user);
    } catch (err) {
      if (err instanceof AuthError && err.needsCode) setNeedsCode(true);
      setError(err instanceof Error ? err.message : t('Sign-in failed.'));
    } finally {
      setBusy(false);
    }
  }

  return <main className="signin-page">
    <form className="signin-card" onSubmit={submit} aria-labelledby="signin-title">
      <div className="signin-mark" aria-hidden="true"><LockKeyhole size={20}/></div>
      <h1 id="signin-title">{t('Sign in to Arcada')}</h1>
      <p className="signin-sub">{t('Use the email and password your administrator gave you.')}</p>
      <label className="form-label">{t('Email')}<input name="email" type="email" autoComplete="username" required/></label>
      <label className="form-label">{t('Password')}<input name="password" type="password" autoComplete="current-password" required/></label>
      {needsCode && <label className="form-label">{t('Code from your authenticator app')}<input name="code" inputMode="numeric" pattern="[0-9 ]*" autoComplete="one-time-code" maxLength={8} required autoFocus/></label>}
      {error && <p className="signin-error" role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
      <p className="signin-sub">{t('Forgot your password? Ask an administrator to set a new one.')}</p>
    </form>
  </main>;
}
