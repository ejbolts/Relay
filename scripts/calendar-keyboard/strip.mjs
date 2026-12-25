// strip.mjs: Home's week strip after Page Down: is the day with the focus on screen, clear of the tab bar, and which day does Enter open?
import { open, dismissPrompts } from './tools/relay.mjs';
for (const device of ['390x844','1440x900','360x780']) { const { page, close, problems } = await open({ port:'8451', account:'sample-regular', device }); await dismissPrompts(page); await page.waitForTimeout(800);
 const k = async (x,w=700)=>{ await page.keyboard.press(x); await page.waitForTimeout(w); };
 const at = () => page.evaluate(()=>{ const a=document.activeElement, r=a.getBoundingClientRect(), bar=document.querySelector('.app-tab-bar,.app-tabs,nav.app-tab-items')?.getBoundingClientRect(); const x=r.left+r.width/2; const covered=[r.top+3,r.bottom-3].some(y=>{ const e=document.elementFromPoint(x,y); return !e||!a.contains(e)&&e!==a; }); return `${a.dataset.date??a.textContent.slice(0,20)} top ${Math.round(r.top)} ${covered?'NOT IN SIGHT':'in sight'} page at ${Math.round(scrollY)}`; });
 await page.locator('.week-strip [data-date="2026-12-23"]').focus(); console.log(device, 'start', await at());
 for (const x of ['ArrowRight','PageDown','ArrowRight','PageDown','Home','PageDown','Home','End','PageDown','End']) { await k(x); console.log(' ', x.padEnd(10), await at()); }
 await k('Enter',900); console.log('  Enter opens', await page.evaluate(()=>document.querySelector('dialog[open]')?.innerText.slice(0,30).replace(/\n/g,'|'))); await k('Escape',700); console.log('  Escape    ', await at(), 'problems', problems.length); await close(); }
