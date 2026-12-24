// node places.mjs port size [reduce] : opens and closes the longest thread on Home, then on that friend's profile
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,,port,size,reduce]=process.argv; const s = await open({ port:+port, account:'sample-regular', device:size, context: reduce?{reducedMotion:'reduce'}:{} }); const { page } = s;
await page.locator('.friends-activity .discussion-comments-button').first().waitFor({timeout:60000}); await dismissPrompts(page,2000); await clearDialogs(page,1500);
await page.evaluate(()=>setInterval(()=>{const d=document.querySelector('dialog.unlock-spotlight[open]'); if(d)[...d.querySelectorAll('button')].at(-1)?.click();},150));
const rect=(l)=>l.evaluate(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]});
const go=async(where,scope)=>{ const all=page.locator(scope+' .discussion-comments-button:visible'); await all.first().waitFor({timeout:30000}); const n=await all.evaluateAll(b=>b.map(e=>+e.textContent||0)); const i=n.indexOf(Math.max(...n)); const btn=all.nth(i); const id=await btn.getAttribute('aria-controls');
 await btn.evaluate(e=>window.scrollBy({top:e.getBoundingClientRect().bottom-(innerHeight-95),behavior:'instant'})); await page.waitForTimeout(400); await btn.evaluate(e=>e.click()); await page.waitForTimeout(2800);
 console.log(where,size,'n='+n[i],'button',await rect(btn),'first',await rect(page.locator(`#${id} .workout-comment`).first()),'field',await rect(page.locator(`#${id} .comment-composer`))); await page.screenshot({path:`lab/pl-${where}-${size}.png`});
 await page.locator(`#${id} .comment-composer`).evaluate(e=>e.scrollIntoView({block:'end',behavior:'instant'})); await page.waitForTimeout(300); await btn.evaluate(e=>e.click()); await page.waitForTimeout(1000); console.log('   closed: button',await rect(btn)); };
if (!process.env.SKIP) await go('home','.friends-activity');
const name=await page.locator('.friends-activity li, .friends-activity article').evaluateAll(l=>l.length);
await page.evaluate(()=>{const b=[...document.querySelectorAll('.friends-activity .discussion-comments-button')].sort((a,c)=>(+c.textContent||0)-(+a.textContent||0))[0]; let e=b; while(e && !e.querySelector('.friend-activity-open')) e=e.parentElement; e.querySelector('.friend-activity-open').click();});
await page.locator('.history-card-summary:visible').first().waitFor({timeout:30000}); await page.waitForTimeout(1500);
if (!(await page.locator('.history-card .discussion-comments-button:visible').count())) { await page.locator('.history-card-summary:visible').first().evaluate(e=>e.click()); await page.waitForTimeout(1200); }
await go('profile','.history-card');
console.log(s.problems.slice(0,3)); await s.close();
