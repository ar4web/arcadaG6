// Captures the README showcase screenshots at 1440x900 with demo data.
// Needs a running server (BASE) with ARCADA_DEMO_DATA=1 and ARCADA_TEST_ACCOUNTS=1, and these variables:
//   AUDIT_EMAIL, AUDIT_PASSWORD        Admin account (English dashboard and Arabic RTL view)
//   AUDIT_VENDOR_EMAIL, AUDIT_VENDOR_PASSWORD   Vendor account (client portal)
// Output (tracked): docs/images/arabic-rtl-preview.png and docs/images/vendor-portal-preview.png.
// The English dashboard (docs/images/dashboard-preview.png) is captured by scripts/capture-dashboard.mjs.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:4210';
mkdirSync('docs/images', { recursive: true });

async function signIn(context, email, password) {
  const page = await context.newPage();
  await page.goto(`${BASE}/`);
  await page.waitForSelector('input[name="email"]', { timeout: 15000 });
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  return page;
}
// The app's Content Security Policy blocks injected <style> tags, so hide the floating sign-out button through the DOM.
const hideFloatingSignOut = page => page.evaluate(() => document.querySelectorAll('.signout-button').forEach(el => { el.style.display = 'none'; }));

const browser = await chromium.launch({ headless: true });
try {
  // Arabic RTL: the Admin's own language switch, then the dashboard.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await signIn(context, process.env.AUDIT_EMAIL, process.env.AUDIT_PASSWORD);
    await page.waitForSelector('.workspace-main', { timeout: 15000 });
    await page.click('button:has-text("العربية")');
    await page.waitForFunction(() => document.documentElement.dir === 'rtl', null, { timeout: 15000 });
    await page.waitForTimeout(1500);
    await hideFloatingSignOut(page);
    await page.screenshot({ path: 'docs/images/arabic-rtl-preview.png' });
    console.log('saved docs/images/arabic-rtl-preview.png');
    await context.close();
  }
  // Client / Vendor portal.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await signIn(context, process.env.AUDIT_VENDOR_EMAIL, process.env.AUDIT_VENDOR_PASSWORD);
    await page.waitForSelector('.vendor-portal', { timeout: 15000 });
    await page.waitForTimeout(1500);
    await hideFloatingSignOut(page);
    await page.screenshot({ path: 'docs/images/vendor-portal-preview.png' });
    console.log('saved docs/images/vendor-portal-preview.png');
    await context.close();
  }
} finally {
  await browser.close();
}
