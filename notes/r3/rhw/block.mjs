import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port] = process.argv;
const s = await open({ port:+port, account:'sample-regular', device:'360x780', context:{deviceScaleFactor:1.5} }); const { page } = s;
await page.waitForTimeout(3000); await dismissPrompts(page,2000); await clearDialogs(page,900);
await page.locator('.training-block-home').first().evaluate(e=>e.click()); await page.waitForTimeout(1200);
await page.locator('.training-block-new').first().evaluate(e=>e.click()); await page.waitForTimeout(1200);
for (const [w,h] of [[360,780],[360,640],[375,667],[320,568],[390,844],[412,915]]) {
  await page.setViewportSize({width:w,height:h}); await page.waitForTimeout(500);
  const m=async()=>page.evaluate(()=>{const f=document.querySelector('.training-block-form');let sc=f;while(sc&&!(sc.scrollHeight>sc.clientHeight+1&&/auto|scroll/.test(getComputedStyle(sc).overflowY)))sc=sc.parentElement;const b=[...f.querySelectorAll('.training-block-starts button')].at(-1).getBoundingClientRect();const a=document.querySelector('.popup-dialog-actions').getBoundingClientRect();return `last choice ${Math.round(b.top)}-${Math.round(b.bottom)}, footer from ${Math.round(a.top)}, `+(sc?`${sc.className.slice(0,30)||sc.tagName} scroll ${Math.round(sc.scrollTop)}/${sc.scrollHeight-sc.clientHeight}`:'nothing to scroll')});
  await page.evaluate(()=>{document.querySelectorAll('dialog[open], dialog[open] *').forEach(e=>{if(e.scrollTop)e.scrollTop=0})});
  const a=await m(); await page.screenshot({path:`shots/block-${port}-${w}x${h}-0.png`});
  await page.mouse.move(w/2,h/2); await page.mouse.wheel(0,600); await page.waitForTimeout(500);
  console.log(port,w,h,'|',a,'| after scroll |',await m()); await page.screenshot({path:`shots/block-${port}-${w}x${h}-1.png`});
}
console.log(s.problems.slice(0,3)); await s.close();
