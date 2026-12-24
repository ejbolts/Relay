import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port] = process.argv;
const s = await open({ port:+port, account:'sample-regular', device:'360x780', context:{deviceScaleFactor:1.5} }); const { page } = s;
await page.waitForTimeout(3000); await dismissPrompts(page,2000); await clearDialogs(page,900);
await page.locator('.training-block-home').first().evaluate(e=>e.click()); await page.waitForTimeout(1200);
await page.locator('.training-block-new').first().evaluate(e=>e.click()); await page.waitForTimeout(1200);
for (const [w,h] of (process.argv[3]||'360x780,360x640').split(',').map(x=>x.split('x').map(Number))) {
  await page.setViewportSize({width:w,height:h}); await page.waitForTimeout(500);
  const m=async()=>page.evaluate(()=>{const f=document.querySelector('.training-block-form');let sc=f;while(sc&&!(sc.scrollHeight>sc.clientHeight+1&&/auto|scroll/.test(getComputedStyle(sc).overflowY)))sc=sc.parentElement;const b=[...f.querySelectorAll('.training-block-starts button')].at(-1).getBoundingClientRect();const a=document.querySelector('.popup-dialog-actions').getBoundingClientRect();return `last choice ${Math.round(b.top)}-${Math.round(b.bottom)}, footer from ${Math.round(a.top)}, `+(sc?`${sc.className.slice(0,30)||sc.tagName} scroll ${Math.round(sc.scrollTop)}/${sc.scrollHeight-sc.clientHeight}`:'nothing to scroll')});
  await page.evaluate(()=>{document.querySelectorAll('dialog[open], dialog[open] *').forEach(e=>{if(e.scrollTop)e.scrollTop=0})});
  const a=await m(); await page.screenshot({path:`shots/block-${port}-${w}x${h}-0.png`});
  const cdp=await s.context.newCDPSession(page); await cdp.send('Input.synthesizeScrollGesture',{x:w/2,y:Math.round(h*0.55),yDistance:-250,speed:900,gestureSourceType:'touch'}); await page.waitForTimeout(900); console.log('touch',await m()); { const l=await page.evaluate(()=>{const b=[...document.querySelectorAll('.training-block-starts button')].at(-1);b.focus();const r=b.getBoundingClientRect();return Math.round(r.bottom)}); console.log('last choice focused, bottom',l);}
  console.log(port,w,h,'|',a,'| after scroll |',await m()); await page.screenshot({path:`shots/block-${port}-${w}x${h}-1.png`});
}
console.log(s.problems.slice(0,3)); await s.close();
