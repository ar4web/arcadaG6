// Palette check: Purple, Blue and Black, each in dark and light. For every combination it checks the Dashboard and Settings pages:
// no page errors, no horizontal overflow, brand and chart colours at least 3:1 against the surface, and primary button text at least 4.5:1.
// It also checks that an older saved theme migrates to Purple and that the Settings control switches the palette.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortFree } from './port-check.mjs';

const PORT = 3343, base = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'arc-pal-'));
const ADMIN = 'admin@test.example', PASS = 'correct-horse-battery';
await assertPortFree(3343);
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

  // Colour helpers run in the page: a probe element resolves any CSS colour to sRGB through a canvas.
  const measure = (page, pageName) => page.evaluate(() => {
    const toRgb = (c) => { const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d'); x.clearRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return Array.from(x.getImageData(0, 0, 1, 1).data).slice(0, 3); };
    const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const probe = (v) => { const e = document.createElement('div'); e.style.background = `var(${v})`; document.body.appendChild(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return toRgb(c); };
    const surface = probe('--c-surface');
    const brandRatio = ratio(probe('--brand'), surface);
    const chartRatio = ratio(probe('--chart-1'), surface);
    let buttonRatio = null;
    document.querySelectorAll('.kit-button.primary, .button.primary').forEach(btn => {
      const bs = getComputedStyle(btn);
      if (bs.display === 'none') return;
      const bg = bs.backgroundImage.includes('gradient') ? probe('--t-accent') : toRgb(bs.backgroundColor);
      const r = ratio(bg, toRgb(bs.color));
      buttonRatio = buttonRatio === null ? r : Math.min(buttonRatio, r);
    });
    return { brandRatio, chartRatio, buttonRatio, overflow: document.documentElement.scrollWidth - window.innerWidth, palette: document.documentElement.dataset.palette, dark: document.documentElement.classList.contains('dark') };
  });

  async function signIn(page) {
    await page.goto(base + '/');
    await page.fill('input[name="email"]', ADMIN);
    await page.fill('input[name="password"]', PASS);
    await page.click('button[type="submit"]');
    await page.waitForSelector('.workspace-main', { timeout: 20000 });
  }

  for (const palette of ['purple', 'blue', 'black']) {
    for (const mode of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(([pl, m]) => {
        if (!sessionStorage.getItem('palette-seeded')) { sessionStorage.setItem('palette-seeded', '1'); localStorage.setItem('arcada-appearance-v1', JSON.stringify({ palette: pl, density: 'comfortable', mode: m })); }
      }, [palette, mode]);
      await signIn(page);
      for (const hash of ['#/dashboard', '#/settings']) {
        await page.goto(base + '/' + hash);
        await page.waitForSelector('.workspace-main');
        await page.waitForTimeout(300);
        const r = await measure(page, hash);
        const label = `${palette}/${mode} ${hash.slice(2)}`;
        check(r.palette === palette && r.dark === (mode === 'dark'), `${label}: html carries data-palette="${palette}" and ${mode} mode`);
        check(r.brandRatio >= 3 && r.chartRatio >= 3, `${label}: brand and chart colours ${r.brandRatio.toFixed(2)}:1 / ${r.chartRatio.toFixed(2)}:1 (min 3:1)`);
        check(r.buttonRatio === null || r.buttonRatio >= 4.5, `${label}: primary button text ${r.buttonRatio === null ? 'n/a' : r.buttonRatio.toFixed(2)}:1 (min 4.5:1)`);
        check(r.overflow <= 0, `${label}: no horizontal overflow (${r.overflow}px)`);
      }
      await ctx.close();
    }
  }

  // Saved setting from the earlier "theme" option migrates to Purple.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('migrate-seeded')) { sessionStorage.setItem('migrate-seeded', '1'); localStorage.setItem('arcada-appearance-v1', JSON.stringify({ theme: 'three', density: 'comfortable', mode: 'light' })); }
    });
    await signIn(page);
    await page.goto(base + '/#/settings');
    await page.waitForSelector('.appearance-card');
    check(await page.evaluate(() => document.documentElement.dataset.palette) === 'purple', 'old saved theme migrates to the Purple palette');
    // Settings control switches the palette and saves it
    await page.getByRole('group', { name: 'Colour palette' }).getByRole('button', { name: 'Blue' }).click();
    check(await page.evaluate(() => document.documentElement.dataset.palette) === 'blue', 'choosing Blue in Settings switches the palette at once');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('arcada-appearance-v1') || 'null'));
    check(saved && saved.palette === 'blue', 'the chosen palette is saved on this device');
    await page.getByRole('group', { name: 'Colour palette' }).getByRole('button', { name: 'Black' }).click();
    check(await page.getByRole('group', { name: 'Colour palette' }).getByRole('button', { name: 'Black' }).getAttribute('aria-pressed') === 'true', 'Black is shown as selected');
    check(errors.length === 0, `no page errors during the palette checks (${errors.length})`);
    await ctx.close();
  }
} catch (e) {
  out.push(`FAIL harness: ${e.message}`);
} finally {
  if (browser) await browser.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
console.log(out.join('\n'));
if (out.some(l => l.startsWith('FAIL'))) process.exit(1);
