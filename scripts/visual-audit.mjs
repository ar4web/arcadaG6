import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const LANG = process.env.LANG_MODE || 'en';
const BASE = process.env.BASE || 'http://127.0.0.1:4210';
const pages = ['dashboard','employees','leave','attendance','recruitment','analytics','performance','lifecycle','reports','templates','ai','compliance','payroll','expenses','invoicing','settings','help'];
const dir = `artifacts/visual-audit/pages-${LANG}`; mkdirSync(dir,{recursive:true});
// Three widths: phone, tablet, desktop. The client (Vendor) portal is audited with the same checks.
const WIDTHS = [[390,'mobile'],[1024,'tablet'],[1440,'desktop']];
const b = await chromium.launch({headless:true}); const report = [];

// Shared layout checks: horizontal page overflow, clipped text in cells and headings, and wide tables.
// It runs inside the page and receives the selector as its argument (page.evaluate ships only the function body).
const measure = root => {
  const docOver = document.documentElement.scrollWidth - window.innerWidth;
  const clipped=[...document.querySelectorAll(`${root} td, ${root} th, ${root} strong, ${root} .badge, ${root} h1, ${root} h2, ${root} h3`)].filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+2 && getComputedStyle(e).overflow==='visible').length;
  const scrollers=[...document.querySelectorAll('.table-scroll')].filter(e=>e.scrollWidth>e.clientWidth+2).length;
  const sar=(document.querySelector(root)?.innerText.match(/\bSAR\b/g)||[]).length;
  return {docOver, clipped, scrollers, sar, hasMain: !!document.querySelector(root)};
};

async function signIn(p, email, password, waitFor) {
  await p.goto(`${BASE}/`); await p.waitForTimeout(700);
  if (await p.locator('input[name="email"]').count()) {
    if (!email || !password) throw new Error('Set the audit account email and password in the environment.');
    await p.fill('input[name="email"]', email); await p.fill('input[name="password"]', password);
    await p.click('button[type="submit"]');
    await p.waitForSelector(waitFor, { timeout: 15000 });
  }
}

try {
  for (const [w,name] of WIDTHS) {
    const ctx = await b.newContext({viewport:{width:w,height:900}}); const p = await ctx.newPage();
    // Page errors and browser console errors (including Content Security Policy violations) both count.
    const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if (m.type()==='error') errs.push(m.text()); });
    await signIn(p, process.env.AUDIT_EMAIL, process.env.AUDIT_PASSWORD, '.workspace-main');
    // Language is saved on the signed-in account (per user), so the audit sets it there before opening pages.
    await p.evaluate(async l => { await fetch('/api/me/language', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ language: l }) }); }, LANG);
    for (const pg of pages) {
      await p.goto(`${BASE}/#/${pg}`); await p.reload(); await p.waitForTimeout(900);
      const r = await p.evaluate(measure, '.workspace-main');
      await p.screenshot({path:`${dir}/${pg}-${name}.png`, fullPage:true});
      if (!r.hasMain) throw new Error(`${LANG} ${name} ${pg}: workspace did not render`);
      report.push(`${LANG} ${name} ${pg}: docOver=${r.docOver} clipped=${r.clipped} tableScrollers=${r.scrollers} SAR=${r.sar} main=${r.hasMain} errs=${errs.length}`);
      if (pg === 'compliance' && await p.locator('.expiry-card').count()) {
        const m = await p.evaluate(measure, '.expiry-card'); report.push(`${LANG} ${name} compliance-expiries: docOver=${m.docOver} clipped=${m.clipped} tableScrollers=${m.scrollers} SAR=${m.sar} main=${m.hasMain} errs=${errs.length}`);
        await p.screenshot({path:`${dir}/compliance-expiries-${name}.png`});
      }
      if (pg === 'invoicing' && await p.locator('.billing-module').count()) {
        const m = await p.evaluate(measure, '.billing-module'); report.push(`${LANG} ${name} billing-module: docOver=${m.docOver} clipped=${m.clipped} tableScrollers=${m.scrollers} SAR=${m.sar} main=${m.hasMain} errs=${errs.length}`);
        await p.screenshot({path:`${dir}/billing-module-${name}.png`});
      }
      if (pg === 'settings') {
        const tab = p.getByRole('button', { name: /Admin console/ }).first();
        if (await tab.count()) {
          await tab.click(); await p.waitForSelector('.audit-card', { timeout: 15000 }).catch(() => undefined);
          if (await p.locator('.audit-card').count()) { const m = await p.evaluate(measure, '.audit-card'); report.push(`${LANG} ${name} audit-log: docOver=${m.docOver} clipped=${m.clipped} tableScrollers=${m.scrollers} SAR=${m.sar} main=${m.hasMain} errs=${errs.length}`); await p.screenshot({path:`${dir}/audit-log-${name}.png`, fullPage:true}); }
        }
      }
      if (pg === 'employees') {
        // Reassignment surfaces: client-requests inbox, batch selection, the transfer form and its preview, and the profile timeline.
        const line = (label, m) => report.push(`${LANG} ${name} ${label}: docOver=${m.docOver} clipped=${m.clipped} tableScrollers=${m.scrollers} SAR=${m.sar} main=${m.hasMain} errs=${errs.length}`);
        if (await p.locator('.client-requests').count()) line('employees-inbox', await p.evaluate(measure, '.client-requests'));
        const boxes = p.locator('.directory-card tbody input[type="checkbox"]:not([disabled])');
        if (await boxes.count() >= 2) { await boxes.nth(0).check(); await boxes.nth(1).check(); }
        if (await p.locator('.batch-bar').count()) {
          line('employees-batch', await p.evaluate(measure, '.batch-bar'));
          await p.locator('.batch-bar button.primary').click();
          await p.waitForSelector('.transfer-form', { timeout: 15000 });
          line('transfer-form', await p.evaluate(measure, '.modal'));
          await p.screenshot({path:`${dir}/transfer-form-${name}.png`});
          await p.fill('.transfer-form textarea', 'Visual audit: client request for cover');
          await p.click('.transfer-form button[type="submit"]');
          await p.waitForSelector('.transfer-preview', { timeout: 15000 }).catch(() => undefined);
          if (await p.locator('.transfer-preview').count()) line('transfer-preview', await p.evaluate(measure, '.modal'));
          await p.screenshot({path:`${dir}/transfer-preview-${name}.png`});
          await p.keyboard.press('Escape');
          await p.waitForTimeout(300);
        }
        if (await p.locator('.person-cell').count()) {
          await p.locator('.person-cell').first().click();
          await p.waitForSelector('.worker-timeline', { timeout: 15000 }).catch(() => undefined);
          if (await p.locator('.worker-timeline').count()) line('profile-timeline', await p.evaluate(measure, '.modal'));
          await p.screenshot({path:`${dir}/profile-timeline-${name}.png`});
          await p.keyboard.press('Escape');
        }
      }
    }
    await ctx.close();

    // Client (Vendor) portal, signed in as the Vendor account.
    const vctx = await b.newContext({viewport:{width:w,height:900}}); const v = await vctx.newPage();
    const verrs=[]; v.on('pageerror',e=>verrs.push(e.message)); v.on('console',m=>{ if (m.type()==='error') verrs.push(m.text()); });
    await signIn(v, process.env.AUDIT_VENDOR_EMAIL, process.env.AUDIT_VENDOR_PASSWORD, '.vendor-portal');
    await v.evaluate(async l => { await fetch('/api/me/language', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ language: l }) }); }, LANG);
    await v.reload(); await v.waitForSelector('.vendor-portal', { timeout: 15000 }); await v.waitForTimeout(600);
    const vr = await v.evaluate(measure, '.vendor-portal');
    await v.screenshot({path:`${dir}/vendor-portal-${name}.png`, fullPage:true});
    report.push(`${LANG} ${name} vendor-portal: docOver=${vr.docOver} clipped=${vr.clipped} tableScrollers=${vr.scrollers} SAR=${vr.sar} main=${vr.hasMain} errs=${verrs.length}`);
    await vctx.close();
  }
} finally { await b.close(); }
console.log(report.join('\n'));
