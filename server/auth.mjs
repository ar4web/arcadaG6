// Password hashing, sessions and user storage for the Arcada server. Node built-ins only.
import { randomBytes, scryptSync, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const ROLES = ['Admin', 'Manager', 'Viewer', 'Finance'];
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

/** User store kept in a JSON file. Passwords are stored only as scrypt hashes. */
export function createUserStore(file) {
  const load = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
  const save = users => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(users, null, 2), { mode: 0o600 });
  };
  return {
    list: () => load().map(({ passwordHash, ...rest }) => rest),
    find: email => load().find(u => u.email === email.toLowerCase()),
    count: () => load().length,
    add(user) {
      const users = load();
      if (users.some(u => u.email === user.email.toLowerCase())) throw new Error('exists');
      users.push({ ...user, email: user.email.toLowerCase() });
      save(users);
    },
  };
}

/** In-memory sessions with an 8-hour lifetime. Restarting the server signs everyone out. */
export function createSessions() {
  const sessions = new Map();
  return {
    create(user) {
      const token = randomUUID() + randomBytes(16).toString('hex');
      sessions.set(token, { email: user.email, role: user.role, name: user.name, expires: Date.now() + SESSION_MS });
      return token;
    },
    get(token) {
      const s = token && sessions.get(token);
      if (!s) return null;
      if (s.expires < Date.now()) { sessions.delete(token); return null; }
      return s;
    },
    drop(token) { sessions.delete(token); },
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
