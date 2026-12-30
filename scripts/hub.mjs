// Quick-access window: a centred dialog with the three shortcuts (Attendance, Employee self-service, AI agents).
// Opens from the floating button; closes with Escape, the X, a click outside, or choosing a shortcut. Works on phones and in Arabic.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';

const PORT = 3341, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-hub-'));
const ADMIN = 'admin@test.example', PASS = 'correct-horse-battery';
await assertPortFree(3341);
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
  const errors = [];

  async function signIn(page, email = ADMIN, password = PASS) {
    await page.goto(base + '/');
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForSelector('.workspace-main', { timeout: 20000 });
  }

  // Desktop, Admin
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const d = await desk.newPage();
  d.on('pageerror', e => errors.push(e.message));
  await signIn(d);
  await d.goto(base + '/#/dashboard');

  const trigger = d.locator('.floating-hub-button');
  const win = d.getByRole('dialog', { name: 'Quick access' });
  check(await trigger.getAttribute('aria-expanded') === 'false', 'button starts closed (aria-expanded=false)');
  await trigger.click();
  check(await win.isVisible(), 'button opens a dialog named "Quick access"');
  check(await win.getAttribute('aria-modal') === 'true', 'dialog is modal (aria-modal=true)');
  check(await d.locator('.floating-hub-button').isHidden(), 'floating button is hidden while the window is open');
  check(await d.evaluate(() => !!document.activeElement?.closest('.floating-hub-panel')), 'focus moves inside the window on open');

  const box = await win.boundingBox();
  const vp = d.viewportSize();
  check(box && Math.abs((box.x + box.width / 2) - vp.width / 2) < 4 && Math.abs((box.y + box.height / 2) - vp.height / 2) < 4, 'window is centred on the screen');

  const labels = await win.locator('.floating-hub-item strong').allTextContents();
  check(JSON.stringify(labels) === JSON.stringify(['Attendance', 'Employee self-service', 'AI agents']), `admin sees exactly the three shortcuts (${labels.join(' | ')})`);

  // Focus stays inside the window while tabbing
  for (let i = 0; i < 8; i++) await d.keyboard.press('Tab');
  check(await d.evaluate(() => !!document.activeElement?.closest('.floating-hub-panel')), 'Tab keeps focus inside the window');

  await d.keyboard.press('Escape');
  check(await win.count() === 0, 'Escape closes the window');
  check(await trigger.isVisible() && await d.evaluate(() => document.activeElement?.classList.contains('floating-hub-button')), 'Escape returns focus to the button');

  await trigger.click();
  await d.mouse.click(40, 450);
  check(await win.count() === 0, 'clicking outside the window closes it');

  await trigger.click();
  await win.getByRole('button', { name: 'Close', exact: true }).click();
  check(await win.count() === 0, 'the X button closes the window');

  await trigger.click();
  await win.getByRole('button', { name: /^Attendance/ }).click();
  check(await d.evaluate(() => location.hash.startsWith('#/attendance')), 'Attendance shortcut opens Check in / Check out');
  check(await win.count() === 0, 'choosing a shortcut closes the window');

  await trigger.click();
  await win.getByRole('button', { name: /^Employee self-service/ }).click();
  check(await d.evaluate(() => location.hash.startsWith('#/employees')), 'Employee self-service opens Employees');

  await trigger.click();
  await win.getByRole('button', { name: /^AI agents/ }).click();
  check(await d.evaluate(() => location.hash.startsWith('#/settings')), 'AI agents opens Settings');

  // Viewer: Attendance and AI are hidden; Employee self-service stays
  const jsonAdmin = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ADMIN, password: PASS }) });
  const adminCookie = (jsonAdmin.headers.get('set-cookie') ?? '').split(';')[0];
  const VIEWER = 'viewer@hub.example', VIEWER_PW = 'viewer-password-123';
  const created = await fetch(`${base}/api/users`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: adminCookie }, body: JSON.stringify({ name: 'Hub Viewer', email: VIEWER, role: 'Viewer', password: VIEWER_PW }) });
  check(created.status === 200 || created.status === 201, `test Viewer account created (${created.status})`);
  const vctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const v = await vctx.newPage();
  v.on('pageerror', e => errors.push(e.message));
  await signIn(v, VIEWER, VIEWER_PW);
  await v.locator('.floating-hub-button').click();
  const vlabels = await v.getByRole('dialog', { name: 'Quick access' }).locator('.floating-hub-item strong').allTextContents();
  check(JSON.stringify(vlabels) === JSON.stringify(['Employee self-service']), `Viewer sees only Employee self-service (${vlabels.join(' | ')})`);
  await vctx.close();

  // Phone: centred window fits the screen, large tap targets, no overflow
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await phone.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await signIn(p);
  await p.goto(base + '/#/dashboard');
  await p.locator('.floating-hub-button').click();
  const sheet = p.getByRole('dialog', { name: 'Quick access' });
  const pb = await sheet.boundingBox();
  check(pb && pb.x >= 0 && pb.x + pb.width <= 390, 'phone: window fits the width');
  check(pb && pb.y >= 0 && pb.y + pb.height <= 844, 'phone: window fits the height');
  check(pb && Math.abs((pb.x + pb.width / 2) - 195) < 4 && Math.abs((pb.y + pb.height / 2) - 422) < 4, 'phone: window is centred');
  const tap = await p.locator('.floating-hub-item').first().boundingBox();
  check(tap && tap.height >= 56, `phone: shortcut tap target is at least 56px (${Math.round(tap?.height ?? 0)}px)`);
  const close = await p.locator('.floating-hub-close').boundingBox();
  check(close && close.width >= 44 && close.height >= 44, 'phone: close button is at least 44px');
  check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'phone: no horizontal overflow with the window open');
  await p.locator('.floating-hub-close').click();
  check(await sheet.count() === 0, 'phone: X closes the window');

  // Arabic (RTL)
  const arBtn = p.locator('.topbar button').filter({ hasText: 'العربية' }).first();
  check(await arBtn.count() === 1, 'language switch to Arabic is present on the top bar');
  await arBtn.click();
  await p.waitForTimeout(300);
  await p.locator('.floating-hub-button').click();
  check(await p.evaluate(() => document.documentElement.dir === 'rtl'), 'Arabic sets the page to right-to-left');
  check(await p.getByRole('dialog').count() === 1, 'Arabic: window opens');
  check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Arabic: no horizontal overflow with the window open');
  await p.keyboard.press('Escape');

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
