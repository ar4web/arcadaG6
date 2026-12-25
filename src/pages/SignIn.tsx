import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { signIn } from '../lib/session';

export default function SignIn({ onSignedIn }: { onSignedIn: (user: { email: string; name: string; role: 'Admin' | 'Manager' | 'Viewer' | 'Finance' }) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const user = await signIn(String(form.get('email') ?? '').trim(), String(form.get('password') ?? ''));
      onSignedIn(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="signin-page">
    <form className="signin-card" onSubmit={submit} aria-labelledby="signin-title">
      <div className="signin-mark" aria-hidden="true"><LockKeyhole size={20}/></div>
      <h1 id="signin-title">Sign in to Arcada</h1>
      <p className="signin-sub">Use the email and password your administrator gave you.</p>
      <label className="form-label">Email<input name="email" type="email" autoComplete="username" required/></label>
      <label className="form-label">Password<input name="password" type="password" autoComplete="current-password" required/></label>
      {error && <p className="signin-error" role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </main>;
}
