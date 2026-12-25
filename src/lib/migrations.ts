import { recordMigration } from './store.ts';

export type FinanceRow = { id: string; name: string; date: string; amount: number; status: string };
export type WorkspaceUser = { name: string; email: string; role: string; status: string };

/** Seed rows for the users list; also the shape used for migration. */
export const seedUsers: WorkspaceUser[] = [
  { name: 'Sarah Lindqvist', email: 'sarah@arcada.example', role: 'Admin', status: 'Active' },
  { name: 'Alex Morgan', email: 'alex@arcada.example', role: 'Manager', status: 'Active' },
  { name: 'Jamie Chen', email: 'jamie@arcada.example', role: 'Viewer', status: 'Active' },
];

/**
 * Migration for the finance store (one list per section: payroll, expenses, invoicing, ...).
 * Each section keeps its saved rows and gains any field added since, using the seed as the
 * example. A section that is missing from the saved data falls back to its seed rows.
 */
export function financeMigration(seed: Record<string, FinanceRow[]>) {
  return (raw: unknown): Record<string, FinanceRow[]> | undefined => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
    const source = raw as Record<string, unknown>;
    const out: Record<string, FinanceRow[]> = {};
    let repaired = 0;
    for (const section of Object.keys(seed)) {
      const migrated = recordMigration<FinanceRow>(seed[section])(source[section]);
      if (migrated) repaired++;
      out[section] = migrated ?? seed[section];
    }
    // Nothing usable in the stored object: let the fallback apply.
    return repaired > 0 ? out : undefined;
  };
}

/** Migration for the workspace users list. */
export const usersMigration = recordMigration<WorkspaceUser>(seedUsers);
