// Permanent test accounts for development and staging. They are created on every start (not only the first),
// so they survive a reset of the workspace data (state.json). They are kept in users.json and never created when
// ARCADA_DEMO_DATA=0 (production). Off unless ARCADA_TEST_ACCOUNTS=1 is set.
// The password comes from ARCADA_TEST_PASSWORD (12+ characters). No password is written in the code or docs.
import { hashPassword, validPassword } from './auth.mjs';

export const TEST_ACCOUNTS = Object.freeze([
  { email: 'test.admin@arcada.example', name: 'Test Admin', role: 'Admin' },
  { email: 'test.manager@arcada.example', name: 'Test Manager', role: 'Manager' },
  { email: 'test.finance@arcada.example', name: 'Test Finance', role: 'Finance' },
  { email: 'test.viewer@arcada.example', name: 'Test Viewer', role: 'Viewer' },
  // Linked to a demo employee record so the employee self-service pages have data.
  { email: 'test.employee@arcada.example', name: 'Test Employee', role: 'Employee', employeeId: 'EMP-1001' },
  // Client (vendor) account linked to a demo client company (CLI-1001) and its workers.
  { email: 'test.vendor@arcada.example', name: 'Test Client', role: 'Vendor', clientId: 'CLI-1001' },
]);

/**
 * Create or repair the test accounts. Existing accounts keep their password (so a changed password sticks),
 * but their role and employee link are set back to the values above so the test scenarios stay valid.
 * Returns what happened, for logging and tests.
 */
export function ensureTestAccounts(store, env = process.env, log = console) {
  if (env.ARCADA_TEST_ACCOUNTS !== '1') return { status: 'off' };
  if (env.ARCADA_DEMO_DATA === '0') {
    log.error('ARCADA_TEST_ACCOUNTS is ignored because ARCADA_DEMO_DATA=0 (production). No test accounts were created.');
    return { status: 'refused-production' };
  }
  const password = env.ARCADA_TEST_PASSWORD;
  if (!validPassword(password)) {
    log.error('Test accounts not created: set ARCADA_TEST_PASSWORD (12+ characters) and start again.');
    return { status: 'no-password' };
  }
  const created = [], repaired = [];
  for (const account of TEST_ACCOUNTS) {
    const existing = store.find(account.email);
    if (!existing) {
      store.add({
        email: account.email, name: account.name, role: account.role,
        ...(account.employeeId ? { employeeId: account.employeeId } : {}),
        ...(account.clientId ? { clientId: account.clientId } : {}),
        passwordHash: hashPassword(password),
      });
      created.push(account.email);
      continue;
    }
    const wantEmployee = account.employeeId ?? undefined;
    const wantClient = account.clientId ?? undefined;
    if (existing.role !== account.role || existing.employeeId !== wantEmployee || existing.clientId !== wantClient) {
      store.update(account.email, { role: account.role, employeeId: wantEmployee, clientId: wantClient });
      repaired.push(account.email);
    }
  }
  if (created.length) log.log(`Created test accounts: ${created.join(', ')}.`);
  return { status: 'ok', created, repaired };
}
