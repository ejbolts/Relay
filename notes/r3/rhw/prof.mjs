import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, size='390x844'] = process.argv; const [w,h]=size.split('x').map(Number);
const s = await open({ port:+port, account:'sample-regular', device:size, context:{deviceScaleFactor:1.5} }); const { page } = s;
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.waitForTimeout(3000); await clearDialogs(page,900);
await page.evaluate(()=>setInterval(()=>{const d=document.querySelector('dialog.unlock-spotlight[open]'); if(d){[...d.querySelectorAll('button')].at(-1)?.click();}},150));
const who=page.locator('button:visible,a:visible').filter({hasText:/Hayden Heavy/}).first(); await who.evaluate(e=>e.click()); await page.waitForTimeout(4000); await clearDialogs(page,700);
const sums=page.locator('.history-card-summary:visible'); await sums.first().waitFor({timeout:20000}); console.log('sessions',await sums.count());
const hdr=()=>page.evaluate(()=>{const e=document.elementsFromPoint(innerWidth/2,4).map(x=>x.className).slice(0,4);let b=0;for(let y=2;y<200;y+=2){const t=document.elementFromPoint(innerWidth/2,y);let f=false;for(let n=t;n;n=n.parentElement){const p=getComputedStyle(n).position;if(p==='fixed'||p==='sticky'){f=true;break}}if(f)b=y;else break}return b});
const top=(i)=>sums.nth(i).evaluate(e=>Math.round(e.getBoundingClientRect().top));
for (const start of [300, 30]) {
 if (await page.locator('.history-card.open').count()) { await page.locator('.history-card.open .history-card-summary').first().evaluate(e=>e.click()); await page.waitForTimeout(500);}
 await sums.nth(0).evaluate(e=>e.click()); await page.waitForTimeout(600);
 const tall=await page.locator('.history-card.open').first().evaluate(e=>e.offsetHeight);
 await sums.nth(1).evaluate((e,o)=>window.scrollBy({top:e.getBoundingClientRect().top-o,behavior:'instant'}),start+150); await page.waitForTimeout(400);
 const b=await top(1); await sums.nth(1).evaluate(e=>e.click()); await page.waitForTimeout(700);
 console.log(`header bottom ${await hdr()} | open session ${tall}px, next tapped at ${b} -> ${await top(1)}`); await page.screenshot({path:`shots/prof-${port}-${start}.png`});
}
// close with the summary partly behind the header
for (const at of [20,-25,-600]) { if(!(await page.locator('.history-card.open').count())) { await sums.nth(1).evaluate(e=>e.click()); await page.waitForTimeout(500);} await sums.nth(1).evaluate((e,o)=>window.scrollBy({top:e.getBoundingClientRect().top-o,behavior:'instant'}),at); await page.waitForTimeout(300); const b=await top(1); await sums.nth(1).evaluate(e=>e.click()); await page.waitForTimeout(500); console.log(`close with summary at ${b} -> ${await top(1)}`); if(at===20) await page.screenshot({path:`shots/prof-close-${port}.png`}); }
// comments in a profile session
const cb=page.locator('.discussion-comments-button:visible'); console.log('comment buttons',await cb.count());
if(await cb.count()){ const n=Math.min(2,await cb.count()-1); await cb.nth(n).evaluate((e,h)=>window.scrollBy({top:e.getBoundingClientRect().bottom-(h-20),behavior:'instant'}),h); await page.waitForTimeout(300); await cb.nth(n).evaluate(e=>e.click()); await page.waitForTimeout(3000); console.log(await page.evaluate(()=>{const c=[...document.querySelectorAll('.comment-composer')].find(e=>e.offsetWidth);return c&&[c.getBoundingClientRect().top,c.getBoundingClientRect().bottom,innerHeight,!!document.querySelector('.tracker-app.has-tab-bar')].map(x=>typeof x==='number'?Math.round(x):x).join()})); await page.screenshot({path:`shots/prof-comments-${port}.png`}); }
console.log(s.problems.slice(0,4)); await s.close();
