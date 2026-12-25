// Sign-in and workspace sync. When the Arcada server is present, the workspace is loaded from it
// before the app renders, and every change is saved back. With no server (for example the static
// preview), the app runs in local mode, exactly as before.

export type SessionUser = { email: string; name: string; role: 'Admin' | 'Manager' | 'Viewer' | 'Finance' };
export type SessionState =
  | { mode: 'offline' }
  | { mode: 'signed-out' }
  | { mode: 'signed-in'; user: SessionUser };

const KEY_PATTERN = /^arcada-[a-z0-9-]+-v1$/;
let online = false;
const pending = new Map<string, unknown>();
let timer: number | undefined;

/** True when changes should be sent to the server. */
export const syncEnabled = () => online;

export async function checkSession(): Promise<SessionState> {
  try {
    const res = await fetch('/api/session', { credentials: 'same-origin' });
    if (!res.ok) return { mode: 'offline' };
    const body = await res.json();
    if (body?.user) { online = true; return { mode: 'signed-in', user: body.user }; }
    online = true;
    return { mode: 'signed-out' };
  } catch {
    return { mode: 'offline' };
  }
}

export async function signIn(email: string, password: string): Promise<SessionUser> {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Sign-in failed.');
  return body.user as SessionUser;
}

export async function signOut(): Promise<void> {
  await fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' }).catch(() => undefined);
  online = false;
  // Remove the workspace copy from this browser so the next person does not see it.
  for (const key of Object.keys(localStorage)) if (KEY_PATTERN.test(key)) localStorage.removeItem(key);
}

/** Replace local workspace data with the server copy, so the server is the single source. */
export async function loadWorkspace(): Promise<void> {
  const res = await fetch('/api/state', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Could not load the workspace.');
  const remote = (await res.json()) as Record<string, unknown>;
  for (const key of Object.keys(localStorage)) if (KEY_PATTERN.test(key)) localStorage.removeItem(key);
  for (const [key, value] of Object.entries(remote)) {
    if (KEY_PATTERN.test(key)) localStorage.setItem(key, JSON.stringify(value));
  }
}

/** Queue a save. Changes made close together are sent as one request per key. */
export function queueSave(key: string, value: unknown) {
  if (!online || !KEY_PATTERN.test(key)) return;
  pending.set(key, value);
  window.clearTimeout(timer);
  timer = window.setTimeout(flush, 400);
}

async function flush() {
  const entries = [...pending.entries()];
  pending.clear();
  await Promise.all(entries.map(([key, value]) =>
    fetch(`/api/state/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ value }),
    }).then(res => { if (!res.ok) console.warn(`Save failed for ${key}`); }).catch(() => console.warn(`Save failed for ${key}`)),
  ));
}
