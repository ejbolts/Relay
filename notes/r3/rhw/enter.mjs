import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, reduced] = process.argv;
const s = await open({ port:+port, account:'sample-regular', device:'390x844', context:{deviceScaleFactor:1,...(reduced?{reducedMotion:'reduce'}:{})} }); const { page } = s;
await page.evaluate(()=>{setInterval(()=>{const d=[...document.querySelectorAll('dialog[open]')].find(d=>/unlock-spotlight/i.test(d.className)||/^Weekly review/.test(d.textContent.trim())); if(d){(d.querySelector('button[aria-label^=Close]')||[...d.querySelectorAll('button')].at(-1))?.click();}},150);
 window.__c=[]; const o=Element.prototype.scrollIntoView; Element.prototype.scrollIntoView=function(a){window.__c.push([performance.now(),a?.behavior]);return o.call(this,a)};});
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.waitForTimeout(4500); await clearDialogs(page,900);
const B=page.locator('.discussion-comments-button:visible');
const st=()=>page.evaluate(()=>{const c=[...document.querySelectorAll('.comment-composer')].find(e=>e.offsetWidth);const f=document.activeElement.getBoundingClientRect();return `y=${Math.round(scrollY)} open=${!!c} composer bottom=${c?Math.round(c.getBoundingClientRect().bottom):'-'} focused button top=${Math.round(f.top)}`});
for (const i of [1,4]) { await B.nth(i).evaluate(e=>{window.scrollBy({top:e.getBoundingClientRect().bottom-(innerHeight-95),behavior:'instant'});e.focus({preventScroll:true})}); await page.waitForTimeout(500); console.log(i,await B.nth(i).getAttribute('aria-label'),'| before',await st());
 await page.keyboard.press('Enter'); await page.waitForTimeout(3500); console.log('  open:',await st(), JSON.stringify(await page.evaluate(()=>window.__c.map(x=>x[1])))); 
 await page.keyboard.press('Enter'); await page.waitForTimeout(1500); console.log('  Enter again:',await st());
 // close exactly while it scrolls
 await B.nth(i).evaluate(e=>{window.scrollBy({top:e.getBoundingClientRect().bottom-(innerHeight-95),behavior:'instant'})}); await page.waitForTimeout(400); const b=await st();
 await page.evaluate(()=>{window.__c.length=0}); await B.nth(i).evaluate(e=>{const t=setInterval(()=>{if(window.__c.length){clearInterval(t);setTimeout(()=>e.click(),120);}},8);e.click();}); await page.waitForTimeout(4000); console.log('  closed 120ms into the scroll: from',b,'to',await st(), 'button now', await B.nth(i).evaluate(e=>Math.round(e.getBoundingClientRect().top))); }
await s.close();
