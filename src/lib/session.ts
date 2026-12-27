// Sign-in and workspace sync. When the Arcada server is present, the workspace is loaded from it
// before the app renders, and every change is saved back. With no server (for example the static
// preview), the app runs in local mode, exactly as before.
import { t } from './i18n.ts';

export type SessionUser = { email: string; name: string; role: 'Admin' | 'Manager' | 'Viewer' | 'Finance' | 'Employee' | 'Vendor'; employeeId?: string; clientId?: string; language?: 'en' | 'ar' };
export type SessionState =
  | { mode: 'offline' }
  | { mode: 'signed-out' }
  | { mode: 'signed-in'; user: SessionUser };

/** A sign-in problem. `needsCode` means the password was right and a 6-digit code is required. */
export class AuthError extends Error {
  needsCode: boolean;
  constructor(message: string, needsCode = false) {
    super(message);
    this.needsCode = needsCode;
  }
}

type Conflict = { value: unknown; serverValue: unknown; serverRev: number };

const KEY_PATTERN = /^arcada-[a-z0-9-]+-v1$/;
let online = false;
const pending = new Map<string, unknown>();
const revisions: Record<string, number> = {};
const conflicts = new Map<string, Conflict>();
let timer: number | undefined;

/** True when changes should be sent to the server. */
export const syncEnabled = () => online;

/** Changes that the server refused because someone else saved a newer version. */
export const getConflicts = () => conflicts;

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

export async function signIn(email: string, password: string, code = ''): Promise<SessionUser> {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ email, password, ...(code ? { code } : {}) }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new AuthError(body.error ? t(body.error) : t('Sign-in failed.'), Boolean(body.needsCode));
  return body.user as SessionUser;
}

export async function signOut(): Promise<void> {
  await fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' }).catch(() => undefined);
  online = false;
  discardPending();
  // Remove the workspace copy from this browser so the next person does not see it.
  for (const key of Object.keys(localStorage)) if (KEY_PATTERN.test(key)) localStorage.removeItem(key);
}

/** Replace local workspace data with the server copy, so the server is the single source. */
export async function loadWorkspace(): Promise<void> {
  const res = await fetch('/api/state', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(t('Could not load the workspace.'));
  const remote = (await res.json()) as Record<string, unknown>;
  const revs = (remote.__revisions ?? {}) as Record<string, number>;
  for (const key of Object.keys(revisions)) delete revisions[key];
  Object.assign(revisions, revs);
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

type SendResult =
  | { status: 'ok'; rev: number }
  | { status: 'expired' }
  | { status: 'retry' }
  | { status: 'conflict'; rev: number; current: unknown };

// keepalive lets a save finish after the page is closing. Browsers cap keepalive bodies at about 64 KB,
// so larger saves use a normal request.
const KEEPALIVE_LIMIT = 60000;

async function send(key: string, value: unknown, force = false, keepalive = false): Promise<SendResult> {
  try {
    const payload = JSON.stringify({ value, base: revisions[key] ?? 0, force });
    const res = await fetch(`/api/state/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: payload,
      keepalive: keepalive && payload.length < KEEPALIVE_LIMIT,
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { status: 'ok', rev: Number(body.rev) || 0 };
    if (res.status === 401) return { status: 'expired' };
    if (res.status === 409) return { status: 'conflict', rev: Number(body.rev) || 0, current: body.current };
    return { status: 'retry' };
  } catch {
    return { status: 'retry' };
  }
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Send queued changes. A failed save is kept and retried every 3 seconds, so nothing is dropped
 * silently. If the session has expired, the changes stay queued and the app asks for sign-in again.
 * If someone else saved a newer version, the change is held back and the user chooses what to keep.
 * Returns true when everything has been sent.
 */
async function flush(keepalive = false): Promise<boolean> {
  window.clearTimeout(timer);
  const entries = [...pending.entries()];
  pending.clear();
  const results = await Promise.all(entries.map(async ([key, value]) => ({ key, value, result: await send(key, value, false, keepalive) })));
  let expired = false;
  let retry = false;
  let newConflict = false;
  for (const { key, value, result } of results) {
    if (result.status === 'ok') { revisions[key] = result.rev; continue; }
    if (result.status === 'conflict') {
      // The server already has this value (an earlier attempt got through): nothing to resolve.
      if (sameValue(result.current, value)) { revisions[key] = result.rev; continue; }
      if (!conflicts.has(key)) newConflict = true;
      conflicts.set(key, { value, serverValue: result.current, serverRev: result.rev });
      continue;
    }
    // A newer value queued during the request wins over the failed one.
    if (!pending.has(key)) pending.set(key, value);
    if (result.status === 'expired') expired = true; else retry = true;
  }
  if (newConflict) window.dispatchEvent(new Event('arcada:conflict'));
  if (expired) {
    window.dispatchEvent(new Event('arcada:session-expired'));
    return false;
  }
  if (retry) timer = window.setTimeout(flush, 3000);
  return pending.size === 0 && conflicts.size === 0;
}

if (typeof window !== 'undefined') {
  const flushLeaving = () => { if (pending.size) void flush(true); };
  window.addEventListener('pagehide', flushLeaving);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushLeaving(); });
}

/** Send anything still queued now (used after signing in again). */
export async function flushPending(): Promise<boolean> {
  if (pending.size === 0) return true;
  return flush();
}

/** Keep this browser's version of every conflicting change and overwrite the server copy. */
export async function keepMyChanges(): Promise<void> {
  for (const [key, conflict] of [...conflicts.entries()]) {
    const result = await send(key, conflict.value, true);
    if (result.status === 'ok') { revisions[key] = result.rev; conflicts.delete(key); }
  }
}

/** Take the server's version of every conflicting change. The caller should reload the page. */
export function takeLatestVersion(): void {
  for (const [key, conflict] of conflicts.entries()) {
    revisions[key] = conflict.serverRev;
    localStorage.setItem(key, JSON.stringify(conflict.serverValue));
  }
  conflicts.clear();
}

/** Drop queued changes that have not been sent (used on sign-out). */
function discardPending() {
  window.clearTimeout(timer);
  pending.clear();
  conflicts.clear();
}
