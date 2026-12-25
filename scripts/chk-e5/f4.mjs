import { open, J, clear } from './lib.mjs';
const { page, close } = await open({ port:'8451', account:'sample-regular', device:'390x844' }); 
const c=await page.context().newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate',{rate:6}); await clear(page);
await page.evaluate(()=>{window.__f=[];const n=e=>e?.dataset?.date||(e?e.tagName+'.'+String(e.className).slice(0,40):'none');document.addEventListener('focusin',e=>window.__f.push(Math.round(performance.now())+' in '+n(e.target)),true);document.addEventListener('focusout',e=>window.__f.push(Math.round(performance.now())+' out '+n(e.target)+' connected='+e.target.isConnected+' to '+n(e.relatedTarget)),true);
 new MutationObserver(ms=>{for(const m of ms)for(const x of m.removedNodes)if(x.querySelector&&(x.matches?.('.week-strip,.week-strip-day')||x.querySelector('.week-strip')))window.__f.push(Math.round(performance.now())+' STRIP REMOVED '+x.className)}).observe(document.body,{childList:true,subtree:true});});
await page.locator('.week-strip [data-date="2026-12-23"]').focus(); let bad=0;
for (let i=0;i<14;i++) { await page.keyboard.press(i%4===0?'PageDown':i%2?'ArrowRight':'ArrowLeft'); await page.waitForTimeout(250); const a=await page.evaluate(()=>document.activeElement.dataset?.date??document.activeElement.tagName+'.'+document.activeElement.className); if(!/^2026/.test(a)){bad++;J('lost at '+i,a+' | '+(await page.evaluate(()=>window.__f.slice(-6).join(' ; '))));break;} }
J('run', bad?'LOST':'ok '+(await page.evaluate(()=>window.__f.filter(x=>/REMOVED/.test(x)).join(';')))); await close();
