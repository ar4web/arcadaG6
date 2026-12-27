// Captures the README dashboard screenshot at 1440x900 (EN, Admin, demo data).
// Usage: AUDIT_EMAIL, AUDIT_PASSWORD (an Admin account) and optional BASE (default http://127.0.0.1:4210)
// Output: docs/images/dashboard-preview.png (a tracked folder, so GitHub renders it).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:4210';
const OUT = 'docs/images/dashboard-preview.png';
mkdirSync('docs/images', { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/`);
  await page.waitForSelector('input[name="email"]', { timeout: 15000 });
  await page.fill('input[name="email"]', process.env.AUDIT_EMAIL);
  await page.fill('input[name="password"]', process.env.AUDIT_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector('.workspace-main', { timeout: 15000 });
  await page.goto(`${BASE}/#/dashboard`);
  await page.reload();
  await page.waitForSelector('.workspace-main', { timeout: 15000 });
  await page.waitForTimeout(1500);
  // The floating Sign out button is a mobile control; hide it for this shot only so it does not overlap the cards.
  // Set through the DOM, because the app's Content Security Policy blocks injected style tags.
  await page.evaluate(() => document.querySelectorAll('.signout-button').forEach(el => { el.style.display = 'none'; }));
  await page.screenshot({ path: OUT, fullPage: false });
  console.log(`saved ${OUT}`);
} finally {
  await browser.close();
}
