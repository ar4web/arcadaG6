// Quick-access window: opens from the floating button, groups and searches pages, closes with Escape / backdrop / item, works on phones.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 3341, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-hub-'));
const ADMIN = 'admin@test.example', PASS = 'correct-horse-battery';
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ARCADA_DATA_DIR: dir, ARCADA_ADMIN_EMAIL: ADMIN, ARCADA_ADMIN_PASSWORD: PASS, ARCADA_DEMO_DATA: '1' },
  stdio: 'ignore',
});
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${base}/api/session`); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('server did not start');
}

const out = [];
const check = (ok, m) => out.push(`${ok ? 'PASS' : 'FAIL'} ${m}`);
let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true, executablePath: process.env.ARCADA_CHROMIUM || undefined, env: { ...process.env, ...(process.env.ARCADA_CHROMIUM_LIBS ? { LD_LIBRARY_PATH: process.env.ARCADA_CHROMIUM_LIBS } : {}) } });

  async function signIn(page) {
    await page.goto(base + '/');
    await page.fill('input[name="email"]', ADMIN);
    await page.fill('input[name="password"]', PASS);
    await page.click('button[type="submit"]');
    await page.waitForSelector('.workspace-main', { timeout: 20000 });
  }

  // Desktop
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const d = await desk.newPage();
  const errors = [];
  d.on('pageerror', e => errors.push(e.message));
  await signIn(d);
  await d.goto(base + '/#/dashboard');

  const trigger = d.locator('.floating-hub-button');
  check(await trigger.getAttribute('aria-expanded') === 'false', 'button starts closed (aria-expanded=false)');
  await trigger.click();
  const win = d.getByRole('dialog', { name: 'Quick access' });
  check(await win.isVisible(), 'button opens a dialog named "Quick access"');
  check(await d.evaluate(() => document.activeElement?.getAttribute('type') === 'search'), 'focus moves to the search field on open');
  for (const g of ['Today', 'People', 'Insights and compliance', 'Finance', 'Tools']) {
    check(await win.getByRole('region', { name: g }).count() === 1, `section "${g}" is shown for Admin`);
  }
  check(await win.getByRole('button', { name: /AI agents/ }).count() === 1, 'Admin sees the AI agents entry');
  check(await win.locator('.floating-hub-item').count() >= 10, 'window lists the pages Admin can open');

  await win.getByRole('searchbox').fill('payroll');
  check(await win.getByRole('region', { name: 'Finance' }).count() === 1 && await win.getByRole('region', { name: 'People' }).count() === 0, 'search narrows the list to matching sections');
  await win.getByRole('searchbox').fill('zzzz-no-match');
  check(await win.getByText('No pages match your search.').isVisible(), 'search with no match shows an empty message');
  await win.getByRole('searchbox').fill('');

  await d.keyboard.press('Escape');
  check(await win.count() === 0, 'Escape closes the window');
  check(await d.evaluate(() => document.activeElement?.classList.contains('floating-hub-button')), 'Escape returns focus to the button');

  await trigger.click();
  await d.locator('.floating-hub-backdrop').click({ position: { x: 300, y: 300 } });
  check(await d.getByRole('dialog', { name: 'Quick access' }).count() === 0, 'clicking outside closes the window');

  await trigger.click();
  await win.getByRole('button', { name: /^Employees/ }).click();
  check(await d.evaluate(() => location.hash.startsWith('#/employees')), 'choosing a page navigates to it');
  check(await d.getByRole('dialog', { name: 'Quick access' }).count() === 0, 'choosing a page closes the window');

  await trigger.click();
  await d.getByRole('button', { name: 'Close', exact: true }).click();
  check(await d.getByRole('dialog', { name: 'Quick access' }).count() === 0, 'the X button closes the window');

  // AI entry opens the AI connection settings tab
  await trigger.click();
  await win.getByRole('button', { name: /AI agents/ }).click();
  check(await d.evaluate(() => location.hash.startsWith('#/settings')), 'AI agents entry opens Settings');

  // Phone: window becomes a bottom sheet with no overflow
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await phone.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await signIn(p);
  await p.goto(base + '/#/dashboard');
  await p.locator('.floating-hub-button').click();
  const sheet = p.getByRole('dialog', { name: 'Quick access' });
  const box = await sheet.boundingBox();
  check(box && Math.abs(box.x) < 1 && Math.abs(box.width - 390) < 2, 'on a phone the window spans the full width');
  check(box && Math.abs((box.y + box.height) - 844) < 2, 'on a phone the window sits on the bottom edge');
  check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no horizontal overflow with the window open');
  await p.locator('.floating-hub-close').click();
  check(await p.getByRole('dialog', { name: 'Quick access' }).count() === 0, 'phone: X closes the sheet');

  // Arabic (RTL): window opens and fits
  const arBtn = p.locator('.topbar button').filter({ hasText: 'العربية' }).first();
  check(await arBtn.count() === 1, 'language switch to Arabic is present on the top bar');
  await arBtn.click();
  await p.waitForTimeout(300);
  await p.locator('.floating-hub-button').click();
  check(await p.evaluate(() => document.documentElement.dir === 'rtl'), 'Arabic sets the page to right-to-left');
  check(await p.getByRole('dialog').count() === 1, 'Arabic: window opens');
  check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Arabic: no horizontal overflow with the window open');
  await p.keyboard.press('Escape');

  // Viewer role: the window must only offer pages Viewer can reach (no Finance, no AI, no Settings, no Recruitment)
  const jsonAdmin = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ADMIN, password: PASS }) });
  const adminCookie = (jsonAdmin.headers.get('set-cookie') ?? '').split(';')[0];
  const VIEWER = 'viewer@hub.example', VIEWER_PW = 'viewer-password-123';
  const created = await fetch(`${base}/api/users`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: adminCookie }, body: JSON.stringify({ name: 'Hub Viewer', email: VIEWER, role: 'Viewer', password: VIEWER_PW }) });
  check(created.status === 200 || created.status === 201, `test Viewer account created (${created.status})`);
  const vctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const v = await vctx.newPage();
  v.on('pageerror', e => errors.push(e.message));
  await v.goto(base + '/');
  await v.fill('input[name="email"]', VIEWER);
  await v.fill('input[name="password"]', VIEWER_PW);
  await v.click('button[type="submit"]');
  await v.waitForSelector('.workspace-main', { timeout: 20000 });
  await v.locator('.floating-hub-button').click();
  const vwin = v.getByRole('dialog', { name: 'Quick access' });
  check(await vwin.getByRole('region', { name: 'Finance' }).count() === 0, 'Viewer: Finance section is hidden');
  check(await vwin.getByRole('button', { name: /AI agents/ }).count() === 0, 'Viewer: AI agents entry is hidden');
  check(await vwin.getByRole('button', { name: /^Recruitment/ }).count() === 0, 'Viewer: Recruitment is hidden');
  check(await vwin.getByRole('button', { name: /^Settings/ }).count() === 0, 'Viewer: Settings is hidden');
  check(await vwin.getByRole('button', { name: /^Employees/ }).count() === 1, 'Viewer: Employees is offered');
  check(await vwin.getByRole('button', { name: /^Help/ }).count() === 1, 'Viewer: Help is offered');
  await vctx.close();

  check(errors.length === 0, `no page errors (${errors.length})`);
  await desk.close(); await phone.close();
} catch (e) {
  out.push(`FAIL harness: ${e.message}`);
} finally {
  if (browser) await browser.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
console.log(out.join('\n'));
if (out.some(l => l.startsWith('FAIL'))) process.exit(1);
