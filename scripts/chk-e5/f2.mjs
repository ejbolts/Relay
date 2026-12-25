import { open, J, clear } from './lib.mjs';
const [port='8451',start='2026-12-23',down='1']=process.argv.slice(2);
const { page, close, problems } = await open({ port, account:'sample-regular', device:'390x844' }); await clear(page);
await page.evaluate(()=>{window.__f=[];document.addEventListener('focusin',e=>window.__f.push('in '+(e.target.dataset?.date||e.target.tagName+'.'+String(e.target.className).slice(0,40))),true);document.addEventListener('focusout',e=>window.__f.push('out '+(e.target.dataset?.date||e.target.tagName)),true);});
const s=()=>page.evaluate(()=>{const a=document.activeElement;const r=a.getBoundingClientRect();return `${a.dataset?.date??''} ${a.tagName}.${String(a.className).slice(0,60)} "${(a.getAttribute('aria-label')||a.innerText||'').slice(0,60).replace(/\n/g,'|')}" top=${Math.round(r.top)} sy=${Math.round(scrollY)} dlg=${document.querySelector('dialog[open]')?.innerText.slice(0,60).replace(/\n/g,'|')??''} ev=${window.__f.splice(0).join(',')}`});
J('days', await page.locator('.week-strip [data-date]').evaluateAll(d=>d.map(x=>x.dataset.date+(x.tabIndex===0?'*':'')).join(' ')));
await page.locator(`.week-strip [data-date="${start}"]`).focus(); J('start', await s());
for (const x of [...(down==='1'?['PageDown']:[]),'ArrowRight','ArrowRight','ArrowRight','Enter']) { await page.keyboard.press(x); await page.waitForTimeout(400); J(x, await s()); }
J('problems', JSON.stringify(problems)); await close();
