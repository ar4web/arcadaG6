// Append-only server audit log. One JSON line per event in ARCADA_DATA_DIR/audit-log.jsonl.
// There is no update or delete. Admin reads it through /api/audit-log, with filters.
// Never put passwords, codes, tokens or bank details in an event.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const AUDIT_ACTIONS = [
  'auth.sign-in', 'auth.sign-in-failed', 'auth.sign-out',
  'user.created', 'user.password-reset', 'user.two-factor-off',
  'worker.reassigned', 'worker.runaway',
  'vendor.decision', 'vendor.request-resolved',
  'billing.draft-generated', 'billing.issued', 'billing.paid', 'billing.rate-cards-saved',
];

export function createAuditLog(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'audit-log.jsonl');
  return {
    record({ actor = '', role = '', action, target = '', detail = '' }) {
      if (!AUDIT_ACTIONS.includes(action)) throw new Error(`Unknown audit action: ${action}`);
      const row = {
        id: randomUUID(), at: new Date().toISOString(), actor: String(actor).slice(0, 200), role: String(role).slice(0, 40),
        action, target: String(target).slice(0, 200), detail: String(detail).slice(0, 500),
      };
      appendFileSync(file, `${JSON.stringify(row)}\n`, { mode: 0o600 });
      return row;
    },
    /** Newest first. Filters: actor (name, case-insensitive), action (exact), target, and an inclusive date range on the UTC day. */
    query({ actor = '', action = '', from = '', to = '', target = '', limit = 200 } = {}) {
      if (!existsSync(file)) return [];
      const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
      const out = [];
      const who = actor.toLowerCase();
      const what = target.toLowerCase();
      for (let i = lines.length - 1; i >= 0 && out.length < limit; i -= 1) {
        let r;
        try { r = JSON.parse(lines[i]); } catch { continue; }
        if (who && !`${r.actor} ${r.role}`.toLowerCase().includes(who)) continue;
        if (action && r.action !== action) continue;
        if (what && !String(r.target).toLowerCase().includes(what)) continue;
        const day = String(r.at).slice(0, 10);
        if (from && day < from) continue;
        if (to && day > to) continue;
        out.push(r);
      }
      return out;
    },
  };
}
