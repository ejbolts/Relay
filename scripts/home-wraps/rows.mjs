// node rows.mjs port [css] : per frame, how far each part of a card moves from its place while comments open and close
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const s = await open({ port:+process.argv[2], account:'sample-regular', device:'390x844' }); const { page } = s; await dismissPrompts(page,2000); await clearDialogs(page,1200);
const trace=(sel,wrap)=>page.locator(sel).first().evaluate(async (e,wrap)=>{ const a=e.closest(wrap); const kids=[...a.children].filter(k=>k.getBoundingClientRect().height>0&&!k.className.includes?.('discussion-thread')); const at=()=>kids.map(k=>k.getBoundingClientRect().top-a.getBoundingClientRect().top); const run=async()=>{ const from=at(); const worst=kids.map(()=>0); e.click(); const t0=performance.now(); let n=0; while(performance.now()-t0<1500){await new Promise(requestAnimationFrame); n++; at().forEach((v,i)=>{const d=v-from[i]; if(Math.abs(d)>Math.abs(worst[i])) worst[i]=Math.round(d);});} return {frames:n, worst:kids.map((k,i)=>`${(k.className||k.tagName).toString().split(' ')[0]}:${worst[i]}`).join(' ')}; }; return JSON.stringify({open:await run(), close:await run()}); }, wrap);
if (process.argv[3]) await page.addStyleTag({content:process.argv[3]});
console.log('home', await trace('.friends-activity .discussion-comments-button','.friend-activity-session-row'));
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.locator('.discussion-comments-button:visible').nth(3).waitFor({timeout:60000}); await page.waitForTimeout(2500); await clearDialogs(page,1200);
console.log('feed photo', await trace('.feed-card:nth-of-type(3) .discussion-comments-button, .feed-card:has(img[src*=photo]) .discussion-comments-button','article'));
for (const n of [2,3]) console.log('feed card '+n, await page.locator('.discussion-comments-button:visible').nth(n-1).evaluate(e=>{e.id='t'+Math.random().toString(36).slice(2); return e.id;}).then(id=>trace('#'+id,'article')));
console.log(s.problems.slice(0,2)); await s.close();
