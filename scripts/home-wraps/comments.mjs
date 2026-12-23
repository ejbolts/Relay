// node comments.mjs port account screen(Home|Social) size out [reduced]
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, account, screen, size, out, reduced] = process.argv; const [w,h]=size.split('x').map(Number);
const s = await open({ port:+port, account, device:'390x844', context:{deviceScaleFactor:3, viewport:{width:w,height:h}, ...(reduced?{reducedMotion:'reduce'}:{})} });
const { page } = s; await page.setViewportSize({width:w,height:h});
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 2500); await clearDialogs(page, 900);
if (screen!=='Home') { await page.locator('.app-tab:visible').filter({hasText:screen}).evaluate(e=>e.click()); await page.waitForTimeout(2500); }
await clearDialogs(page, 1500);
const b = page.locator('.discussion-comments-button:visible'); await b.first().waitFor();
const n = Math.min(await b.count(), 3);
for (let i=0;i<n;i++) {
  const btn=b.nth(i);
  // the button near the bottom of the screen, just above the tab bar
  await btn.evaluate((e,h)=>window.scrollBy({top:e.getBoundingClientRect().bottom-(h-95),behavior:'instant'}),h); await page.waitForTimeout(500);
  const look=()=>page.evaluate(()=>{const c=[...document.querySelectorAll('.comment-composer')].find(e=>e.offsetWidth); const bar=document.querySelector('.app-tab-bar')?.getBoundingClientRect().top; const btn=[...document.querySelectorAll('.discussion-comments-button[aria-expanded="true"]')][0]; return {composer:c&&[c.getBoundingClientRect().top,c.getBoundingClientRect().bottom].map(Math.round),bar:Math.round(bar),button:btn&&Math.round(btn.getBoundingClientRect().top),comments:document.querySelectorAll('.workout-comment').length,focus:document.activeElement?.className||document.activeElement?.tagName,y:Math.round(scrollY)}});
  await page.screenshot({path:`${out}-${i}-0.png`});
  const box=await btn.boundingBox(); await page.mouse.click(box.x+box.width/2, box.y+box.height/2);
  const line=[]; for (const t of [100,300,400,1200,1500]) { await page.waitForTimeout(t); const l=await look(); line.push(`${JSON.stringify(l.composer)}@${l.y}`); }
  console.log(i, await btn.getAttribute('aria-label'), line.join(' '), JSON.stringify(await look()));
  await page.screenshot({path:`${out}-${i}-1.png`});
  await btn.evaluate(e=>e.click()); await page.waitForTimeout(700);
}
console.log(s.problems.slice(0,4)); await s.close();
