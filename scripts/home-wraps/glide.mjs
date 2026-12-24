import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const s = await open({ port:+process.argv[2], account:'sample-regular', device:'390x844' }); const { page } = s;
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 2500); await clearDialogs(page, 900);
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.waitForTimeout(3500); await clearDialogs(page, 1200);
const btn = page.locator('.discussion-comments-button:visible').nth(2); await btn.waitFor();
await btn.evaluate(e=>window.scrollBy({top:e.getBoundingClientRect().bottom-749,behavior:'instant'})); await page.waitForTimeout(1000);
const r = await btn.evaluate(async (b)=>{ const card=b.closest('.feed-card, article, li'); const out=[card.className+' '+getComputedStyle(card).display+' '+getComputedStyle(card).overflow]; b.click(); const t0=performance.now(); let last=''; while(performance.now()-t0<1500){ await new Promise(requestAnimationFrame); const c=card.getBoundingClientRect(); const kids=[...card.children].map(k=>k.className.split(' ')[0]+':'+Math.round(k.getBoundingClientRect().top-c.top)+'/'+Math.round(k.getBoundingClientRect().height)).join(' '); const line=`h${Math.round(c.height)} st${card.scrollTop} ${kids}`; if(line!==last) out.push(Math.round(performance.now()-t0)+' '+line); last=line; } return out; });
console.log(r.slice(0,6).join('\n')); console.log('...'); console.log(r.slice(-3).join('\n')); await s.close();
