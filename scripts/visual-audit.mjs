import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const LANG = process.env.LANG_MODE || 'en';
const BASE = process.env.BASE || 'http://127.0.0.1:4210';
const pages = ['dashboard','employees','leave','recruitment','analytics','performance','lifecycle','reports','templates','ai','compliance','payroll','expenses','invoicing','settings','help'];
const dir = `artifacts/visual-audit/pages-${LANG}`; mkdirSync(dir,{recursive:true});
const b = await chromium.launch({headless:true}); const report = [];
try {
  for (const [w,name] of [[1440,'desktop'],[390,'mobile']]) {
    const ctx = await b.newContext({viewport:{width:w,height:900}}); const p = await ctx.newPage();
    const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    await p.goto(`${BASE}/`); await p.waitForTimeout(700);
    if (LANG==='ar') await p.evaluate(()=>localStorage.setItem('arcada-language-v1', JSON.stringify('ar')));
    for (const pg of pages) {
      await p.goto(`${BASE}/#/${pg}`); await p.reload(); await p.waitForTimeout(900);
      const r = await p.evaluate(()=>{
        const docOver = document.documentElement.scrollWidth - window.innerWidth;
        const clipped=[...document.querySelectorAll('.workspace-main td, .workspace-main th, .workspace-main strong, .workspace-main .badge, .workspace-main h1, .workspace-main h2, .workspace-main h3')].filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+2 && getComputedStyle(e).overflow==='visible').length;
        const scrollers=[...document.querySelectorAll('.table-scroll')].filter(e=>e.scrollWidth>e.clientWidth+2).length;
        const sar=(document.querySelector('.workspace-main')?.innerText.match(/SAR/g)||[]).length;
        return {docOver, clipped, scrollers, sar, hasMain: !!document.querySelector('.workspace-main')};
      });
      await p.screenshot({path:`${dir}/${pg}-${name}.png`, fullPage:true});
      report.push(`${LANG} ${name} ${pg}: docOver=${r.docOver} clipped=${r.clipped} tableScrollers=${r.scrollers} SAR=${r.sar} main=${r.hasMain} errs=${errs.length}`);
    }
    await ctx.close();
  }
} finally { await b.close(); }
console.log(report.join('\n'));
