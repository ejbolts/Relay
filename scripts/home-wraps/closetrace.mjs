import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const s = await open({ port:+process.argv[2], account:'sample-regular', device:'390x844' }); const { page } = s; const nth=+(process.argv[3]??5);
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.locator('.discussion-comments-button:visible').nth(6).waitFor({timeout:60000}); await page.waitForTimeout(3000); await clearDialogs(page,1200);
const btn=page.locator('.discussion-comments-button:visible').nth(nth); console.log(await btn.getAttribute('aria-label'));
await btn.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'})); await btn.evaluate(e=>e.click()); await page.waitForTimeout(3000);
await btn.evaluate(e=>document.querySelector('#'+e.getAttribute('aria-controls')+' .comment-composer').scrollIntoView({block:'end',behavior:'instant'})); await page.waitForTimeout(300);
console.log(await btn.evaluate(async e=>{const out=[]; const st=()=>`y${Math.round(scrollY)} btn${Math.round(e.getBoundingClientRect().top)} doc${document.documentElement.scrollHeight}`; out.push('before '+st()); const o=Element.prototype.scrollIntoView; Element.prototype.scrollIntoView=function(x){out.push('  call '+this.className.slice(0,40)+' '+JSON.stringify(x)+' '+st()); o.call(this,x); out.push('  after '+st());}; e.click(); const t0=performance.now(); let last=''; while(performance.now()-t0<1200){await new Promise(requestAnimationFrame); const l=st(); if(l!==last) out.push(Math.round(performance.now()-t0)+' '+l); last=l;} return out.slice(0,30).join('\n');}));
await s.close();
