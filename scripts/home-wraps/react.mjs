// node react.mjs port account sizes out : the reaction sheet's title, and what a tap on a friend row's icon edge hits
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, account, sizes, out] = process.argv;
const s = await open({ port:+port, account, device:'390x844', context:{deviceScaleFactor:2} }); const { page } = s;
await page.setViewportSize({width:320,height:780});
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 2500); await clearDialogs(page, 900); await clearDialogs(page, 700);
await page.locator('.friend-activity-session-row').first().waitFor({timeout:20000});
for (const w of [320,360,390]) { await page.setViewportSize({width:w,height:780}); await page.waitForTimeout(300);
 console.log(w, JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('.friend-activity-session-row')].slice(0,3).map(r=>{r.scrollIntoView({block:'center'}); const b=[...r.querySelectorAll('.workout-discussion button')].map(e=>{const q=e.getBoundingClientRect(); const hit=(y)=>e.contains(document.elementFromPoint(q.left+q.width/2,y)); return `${Math.round(q.width)}x${Math.round(q.height)} top${hit(q.top+2)} bottom${hit(q.bottom-2)}`}); return b;})))); }
await page.locator('.friend-activity-session-row .friend-react-button').first().evaluate(e=>e.click()); await page.waitForTimeout(700);
await page.locator('dialog[open]').first().waitFor({timeout:20000}); await page.waitForTimeout(900);
for (const z of sizes.split(',')) { const [w,h]=z.split('x').map(Number); await page.setViewportSize({width:w,height:h}); await page.waitForTimeout(400);
 console.log(w, await page.evaluate(()=>{const h=[...document.querySelectorAll('dialog[open] h2')].at(-1); if(!h) return 'no dialog'; const r=document.createRange(); r.selectNodeContents(h); return h.textContent+' | rows '+new Set([...r.getClientRects()].map(x=>Math.round(x.top/8))).size+' | '+document.querySelector('dialog[open] .popup-dialog-close')?.getAttribute('aria-label')}));
 await page.screenshot({path:`${out}-${w}.png`}); }
console.log(s.problems.slice(0,3)); await s.close();
