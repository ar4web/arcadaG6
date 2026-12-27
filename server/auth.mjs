// Password hashing, two-step sign-in, sessions and user storage for the Arcada server. Node built-ins only.
import { randomBytes, scryptSync, timingSafeEqual, randomUUID, createHmac, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

export const ROLES = ['Admin', 'Manager', 'Viewer', 'Finance', 'Employee', 'Vendor'];
const SESSION_MS = 8 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password, stored) {
  const [scheme, saltB64, hashB64] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function validPassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 256;
}

// ---- Two-step sign-in: time-based one-time codes (RFC 6238, authenticator apps) ----

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer) {
  let bits = 0; let value = 0; let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += BASE32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text) {
  let bits = 0; let value = 0; const out = [];
  for (const ch of String(text).toUpperCase().replace(/=+$/, '')) {
    const idx = BASE32.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export function newTotpSecret() {
  return base32Encode(randomBytes(20));
}

export function totpCode(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3];
  return String(binary % 1_000_000).padStart(6, '0');
}

/** Returns the matched time step, or null. Accepts one step either side (clock drift) and never reuses a step. */
export function matchTotp(secret, code, lastStep = -1, now = Date.now()) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const step = Math.floor(now / 30000);
  for (const candidate of [step - 1, step, step + 1]) {
    if (candidate <= lastStep) continue;
    const expected = Buffer.from(totpCode(secret, candidate));
    if (expected.length === 6 && timingSafeEqual(expected, Buffer.from(String(code)))) return candidate;
  }
  return null;
}

export function otpauthUri(email, secret) {
  return `otpauth://totp/Arcada:${encodeURIComponent(email)}?secret=${secret}&issuer=Arcada&algorithm=SHA1&digits=6&period=30`;
}

/** User store kept in a JSON file. Passwords are stored only as scrypt hashes. */
export function createUserStore(file) {
  const load = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
  // Written to a temporary file first, then renamed over the old file. A crash mid-write leaves the old file intact.
  const save = users => {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(users, null, 2), { mode: 0o600 });
    renameSync(tmp, file);
  };
  const publicView = ({ passwordHash, totpSecret, totpPending, totpLastStep, ...rest }) => ({ ...rest, twoFactor: Boolean(totpSecret) });
  return {
    list: () => load().map(publicView),
    find: email => load().find(u => u.email === email.toLowerCase()),
    count: () => load().length,
    add(user) {
      const users = load();
      if (users.some(u => u.email === user.email.toLowerCase())) throw new Error('exists');
      users.push({ ...user, email: user.email.toLowerCase() });
      save(users);
    },
    update(email, patch) {
      const users = load();
      const user = users.find(u => u.email === email.toLowerCase());
      if (!user) return false;
      Object.assign(user, patch);
      save(users);
      return true;
    },
  };
}

/**
 * Sessions with an 8-hour lifetime, saved to `file` (ARCADA_DATA_DIR/sessions.json) so a restart or deploy does not
 * sign people out. Only a SHA-256 hash of each token is written, never the token. The file is replaced atomically
 * (temporary file, then rename) and created with owner-only permissions. Expired sessions are removed on load,
 * on create, and when they are checked.
 */
export function createSessions(file = null) {
  const hashToken = token => createHash('sha256').update(String(token)).digest('hex');
  let sessions = new Map();
  if (file && existsSync(file)) {
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      for (const [hash, s] of Object.entries(raw)) if (s && s.expires >= Date.now()) sessions.set(hash, s);
    } catch {
      sessions = new Map(); // an unreadable file signs everyone out, rather than trusting a broken store
    }
  }
  const persist = () => {
    if (!file) return;
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(sessions)), { mode: 0o600 });
    renameSync(tmp, file);
  };
  const purge = () => {
    const now = Date.now();
    let changed = false;
    for (const [hash, s] of sessions) if (s.expires < now) { sessions.delete(hash); changed = true; }
    return changed;
  };
  if (purge()) persist();
  return {
    create(user) {
      const token = randomUUID() + randomBytes(16).toString('hex');
      sessions.set(hashToken(token), { email: user.email, role: user.role, name: user.name, employeeId: user.employeeId, clientId: user.clientId, language: user.language === 'ar' ? 'ar' : 'en', expires: Date.now() + SESSION_MS });
      purge();
      persist();
      return token;
    },
    get(token) {
      if (!token) return null;
      const hash = hashToken(token);
      const s = sessions.get(hash);
      if (!s) return null;
      if (s.expires < Date.now()) { sessions.delete(hash); persist(); return null; }
      return s;
    },
    drop(token) { if (token && sessions.delete(hashToken(token))) persist(); },
    /** End every session for an account (after a password change or reset). */
    dropEmail(email) {
      let changed = false;
      for (const [hash, s] of sessions) if (s.email === email.toLowerCase()) { sessions.delete(hash); changed = true; }
      if (changed) persist();
    },
    /** Number of live sessions (for tests and the health check). */
    count() { purge(); return sessions.size; },
  };
}

/** Simple per-IP limit on sign-in attempts: 10 per 15 minutes. */
export function createLoginLimiter(max = 10, windowMs = 15 * 60 * 1000) {
  const hits = new Map();
  return {
    allow(ip) {
      const now = Date.now();
      const list = (hits.get(ip) || []).filter(t => now - t < windowMs);
      if (list.length >= max) { hits.set(ip, list); return false; }
      list.push(now);
      hits.set(ip, list);
      return true;
    },
    reset(ip) { hits.delete(ip); },
  };
}
