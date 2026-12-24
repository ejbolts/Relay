// node gif.mjs port state : records tapping the comment button of a feed card that sits low on the screen
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
import { mkdirSync } from 'node:fs';
const [,, port, state] = process.argv; const dir=`/tmp/relay-review/home-wraps/video-${state}`; mkdirSync(dir,{recursive:true});
const s = await open({ port:+port, account:'sample-regular', device:'390x844', context:{ recordVideo:{dir, size:{width:390,height:844}} } }); const { page } = s; const t0=Date.now();
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 2500); await clearDialogs(page, 900);
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.waitForTimeout(3500); await clearDialogs(page, 1200);
// where the finger is
await page.evaluate(()=>{const d=document.createElement('div'); d.id='finger'; d.style.cssText='position:fixed;z-index:9999;width:36px;height:36px;margin:-18px;border-radius:50%;background:rgb(30 90 220 / 35%);box-shadow:0 0 0 2px rgb(30 90 220 / 60%);opacity:0;transition:opacity .15s;pointer-events:none'; document.body.append(d);});
const btn = page.locator('.discussion-comments-button:visible').nth(2); await btn.waitFor();
await btn.evaluate(e=>window.scrollBy({top:e.getBoundingClientRect().bottom-749,behavior:'instant'})); await page.waitForTimeout(1500);
const b = await btn.boundingBox(); const x=b.x+b.width/2, y=b.y+b.height/2;
const at=(Date.now()-t0)/1000; await page.waitForTimeout(700);
await page.evaluate(([x,y])=>{const d=document.getElementById('finger'); d.style.left=x+'px'; d.style.top=y+'px'; d.style.opacity=1;},[x,y]); await page.waitForTimeout(250);
await page.mouse.click(x,y); await page.waitForTimeout(200); await page.evaluate(()=>{document.getElementById('finger').style.opacity=0;});
await page.waitForTimeout(3600); console.log(JSON.stringify({at, end:(Date.now()-t0)/1000, open:await btn.getAttribute('aria-expanded'), focus:await page.evaluate(()=>document.activeElement.className)}), s.problems.slice(0,3));
await page.close(); console.log(await page.video().path()); await s.close();
