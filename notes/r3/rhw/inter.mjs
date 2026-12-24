import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, size='390x844'] = process.argv; const [w,h]=size.split('x').map(Number);
const s = await open({ port:+port, account:'sample-regular', device:size, context:{deviceScaleFactor:1} });
const { page, context } = s; const cdp=await context.newCDPSession(page);
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.waitForTimeout(3500); await clearDialogs(page,900);
await page.evaluate(()=>setInterval(()=>{const d=document.querySelector('dialog.unlock-spotlight[open]'); if(d){[...d.querySelectorAll('button')].at(-1)?.click();}},150)); await page.waitForTimeout(1500);
const B=page.locator('.discussion-comments-button:visible');
const place=(i)=>B.nth(i).evaluate((e,h)=>window.scrollBy({top:e.getBoundingClientRect().bottom-(h-95),behavior:'instant'}),h);
const track=()=>page.evaluate(()=>{window.__y=[];const t0=performance.now();const f=()=>{window.__y.push([Math.round(performance.now()-t0),Math.round(scrollY)]);if(performance.now()-t0<3500)requestAnimationFrame(f)};f()});
const got=()=>page.evaluate(()=>{const y=window.__y;const o=[];let last=null;for(const [t,v] of y){if(v!==last&&(o.length===0||t-o.at(-1)[0]>120||true)){o.push([t,v]);last=v}}const n=Math.max(1,Math.floor(o.length/14));return o.filter((_,i)=>i%n===0||i===o.length-1).map(x=>x.join(':')).join(' ')});
const state=()=>page.evaluate(()=>{const c=[...document.querySelectorAll('.comment-composer')].filter(e=>e.offsetWidth);return {open:document.querySelectorAll('.discussion-comments-button[aria-expanded="true"]').length,composers:c.map(e=>Math.round(e.getBoundingClientRect().bottom)),y:Math.round(scrollY)}});
const closeAll=async()=>{for(const b of await page.locator('.discussion-comments-button[aria-expanded="true"]:visible').all()) await b.evaluate(e=>e.click()); await page.waitForTimeout(700)};
// A: several quickly
await place(2); await page.waitForTimeout(400); await track(); for (const i of [2,3,2,3]) { await B.nth(i).evaluate(e=>e.click()); await page.waitForTimeout(130);} await page.waitForTimeout(3300); console.log('A quick', await got(), JSON.stringify(await state())); await closeAll();
// B: user scrolls up during the opening glide
for (const [name,d] of [['during glide',60],['during smooth scroll',480]]) { await place(3); await page.waitForTimeout(400); await track(); await B.nth(3).evaluate(e=>e.click()); await page.waitForTimeout(d); const g=await page.evaluate(()=>Math.round(performance.now())); await cdp.send('Input.synthesizeScrollGesture',{x:200,y:300,yDistance:260,speed:1200,gestureSourceType:'touch'}); await page.waitForTimeout(3000); console.log('B',name, await got(), JSON.stringify(await state())); await closeAll(); }
// D: open and close at once
await place(4); await page.waitForTimeout(400); await track(); await B.nth(4).evaluate(e=>e.click()); await page.waitForTimeout(150); await B.nth(4).evaluate(e=>e.click()); await page.waitForTimeout(3300); console.log('D open-close', await got(), JSON.stringify(await state()));
// E: slow answer, then a reaction sheet over it
await page.route('**/comments?offset=*', async r=>{await new Promise(x=>setTimeout(x,2500)); await r.continue();});
await place(5); await page.waitForTimeout(400); await track(); await B.nth(5).evaluate(e=>e.click()); await page.waitForTimeout(3300); console.log('E slow', await got()); await page.waitForTimeout(800); console.log(JSON.stringify(await state())); await closeAll();
console.log(s.problems.slice(0,4)); await s.close();
