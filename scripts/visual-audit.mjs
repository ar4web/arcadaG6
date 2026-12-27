import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const LANG = process.env.LANG_MODE || 'en';
const BASE = process.env.BASE || 'http://127.0.0.1:4210';
const pages = ['dashboard','employees','leave','attendance','recruitment','analytics','performance','lifecycle','reports','templates','ai','compliance','payroll','expenses','invoicing','settings','help'];
const dir = `artifacts/visual-audit/pages-${LANG}`; mkdirSync(dir,{recursive:true});
const b = await chromium.launch({headless:true}); const report = [];
try {
  for (const [w,name] of [[1440,'desktop'],[390,'mobile']]) {
    const ctx = await b.newContext({viewport:{width:w,height:900}}); const p = await ctx.newPage();
    // Page errors and browser console errors (including Content Security Policy violations) both count.
    const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if (m.type()==='error') errs.push(m.text()); });
    await p.goto(`${BASE}/`); await p.waitForTimeout(700);
    // Sign in first: the workspace is not rendered on the sign-in screen, so audit results would be meaningless otherwise.
    if (await p.locator('input[name="email"]').count()) {
      const email = process.env.AUDIT_EMAIL, password = process.env.AUDIT_PASSWORD;
      if (!email || !password) throw new Error('Set AUDIT_EMAIL and AUDIT_PASSWORD to an account that can open every page.');
      await p.fill('input[name="email"]', email); await p.fill('input[name="password"]', password);
      await p.click('button[type="submit"]');
      await p.waitForSelector('.workspace-main', { timeout: 15000 });
    }
    // Language is saved in the workspace; a local-only setting is cleared when the workspace loads, so save it on the server.
    await p.evaluate(async l => { await fetch('/api/state/arcada-language-v1', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ value: l, base: 0, force: true }) }); }, LANG);
    for (const pg of pages) {
      await p.goto(`${BASE}/#/${pg}`); await p.reload(); await p.waitForTimeout(900);
      const r = await p.evaluate(()=>{
        const docOver = document.documentElement.scrollWidth - window.innerWidth;
        const clipped=[...document.querySelectorAll('.workspace-main td, .workspace-main th, .workspace-main strong, .workspace-main .badge, .workspace-main h1, .workspace-main h2, .workspace-main h3')].filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+2 && getComputedStyle(e).overflow==='visible').length;
        const scrollers=[...document.querySelectorAll('.table-scroll')].filter(e=>e.scrollWidth>e.clientWidth+2).length;
        const sar=(document.querySelector('.workspace-main')?.innerText.match(/\bSAR\b/g)||[]).length;
        return {docOver, clipped, scrollers, sar, hasMain: !!document.querySelector('.workspace-main')};
      });
      await p.screenshot({path:`${dir}/${pg}-${name}.png`, fullPage:true});
      if (!r.hasMain) throw new Error(`${LANG} ${name} ${pg}: workspace did not render`);
      report.push(`${LANG} ${name} ${pg}: docOver=${r.docOver} clipped=${r.clipped} tableScrollers=${r.scrollers} SAR=${r.sar} main=${r.hasMain} errs=${errs.length}`);
    }
    await ctx.close();
  }
} finally { await b.close(); }
console.log(report.join('\n'));
