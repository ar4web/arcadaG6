// Module action checks in a real browser: Compliance tabs and the Vendor portal (approve, dispute, request).
// Starts its own server on a temporary data directory with the demo workspace and test accounts.
// Run with: ARCADA_TEST_PASSWORD='<choose a password>' npm run test:modules
import { chromium } from '@playwright/test';
import { launchBrowser } from './browser.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';

const PASS = process.env.ARCADA_TEST_PASSWORD;
if (!PASS) { console.error('Set ARCADA_TEST_PASSWORD to run the module checks.'); process.exit(2); }
const PORT = 3333, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-mod-'));
const ADMIN = 'test.admin@arcada.example';
const VENDOR = 'test.vendor@arcada.example';
await assertPortFree(3333);
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_DEMO_DATA: '1', ARCADA_TEST_ACCOUNTS: '1', ARCADA_TEST_PASSWORD: PASS, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: PASS },
  stdio: ['ignore', 'ignore', 'ignore'],
});
await new Promise(r => setTimeout(r, 1500));

const out = [];
const check = (ok, m) => out.push(`${ok ? 'PASS' : 'FAIL'} ${m}`);
const skip = m => out.push(`SKIP ${m}`);
const browser = await launchBrowser();

async function open(email) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/'); await p.waitForSelector('input[name="email"]');
  await p.fill('input[name="email"]', email); await p.fill('input[name="password"]', PASS);
  await p.click('button[type="submit"]'); await p.waitForTimeout(1200);
  return { ctx, p, errors };
}

try {
  // Compliance: each tab selects and swaps its panel
  {
    const { ctx, p, errors } = await open(ADMIN);
    await p.goto(base + '/#/compliance'); await p.reload(); await p.waitForTimeout(900);
    const tabs = ['Labor law', 'GOSI & EOSB', 'Leave & hours', 'ZATCA readiness'];
    const panels = [];
    for (const name of tabs) {
      const tab = p.getByRole('tab', { name, exact: true }).first();
      await tab.click(); await p.waitForTimeout(350);
      check((await tab.getAttribute('aria-selected')) === 'true', `compliance tab selected: ${name}`);
      panels.push((await p.locator('.workspace-main section.card h2').allInnerTexts()).slice(1, 3).join('|'));
    }
    check(new Set(panels).size === tabs.length, 'compliance tabs show different panels');
    check((await p.locator('.expiry-card').count()) === 1, 'compliance expiry card is shown');
    check(errors.length === 0, `compliance page has no errors (${errors.length})`);
    await ctx.close();
  }

  // Vendor portal: approve, dispute, and send a request (the form clears after sending)
  {
    const { ctx, p, errors } = await open(VENDOR);
    await p.waitForTimeout(600);
    const approve = p.getByRole('button', { name: /اعتماد|Approve/ });
    const before = await approve.count();
    if (before) {
      await approve.first().click(); await p.waitForTimeout(900);
      const after = await p.getByRole('button', { name: /اعتماد|Approve/ }).count();
      check(after === before - 1, `approving a timesheet removes its approve button (${before} → ${after})`);
    } else skip('approve: no pending timesheet in this fresh workspace (needs attendance records)');
    const dispute = p.getByRole('button', { name: /اعتراض|Dispute/ }).first();
    if (await dispute.count()) {
      await dispute.click(); await p.waitForTimeout(300);
      await p.getByRole('textbox', { name: /سبب|Dispute reason/ }).first().fill('Hours do not match the site log');
      await p.getByRole('button', { name: /إرسال الاعتراض|Send dispute|إرسال/ }).first().click(); await p.waitForTimeout(900);
      check(/تم الاعتراض على السجل|Timesheet disputed/.test(await p.locator('body').innerText()), 'dispute with a reason is saved');
    } else skip('dispute: no timesheet in this fresh workspace (needs attendance records)');
    await p.locator('textarea[name="details"]').fill('Please replace the worker from next week.');
    await p.getByRole('button', { name: /إرسال الطلب|Send request/ }).click(); await p.waitForTimeout(900);
    check(/تم إرسال الطلب|Request sent/.test(await p.locator('body').innerText()), 'client request is sent');
    check((await p.locator('textarea[name="details"]').inputValue()) === '', 'request form clears after sending');
    check(errors.length === 0, `vendor portal has no page errors (${errors.length})`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
console.log(out.join('\n'));
const failed = out.filter(l => l.startsWith('FAIL')).length;
const skipped = out.filter(l => l.startsWith('SKIP')).length;
console.log(`\n${out.length - failed - skipped} of ${out.length - skipped} module checks passed${skipped ? `, ${skipped} skipped` : ''}.`);
process.exit(failed ? 1 : 0);
