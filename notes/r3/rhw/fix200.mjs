import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
for (const f of [24,32]) { const browser=await chromium.launch({args:[`--blink-settings=defaultFontSize=${f}`]});
const s = await open({ browser, port:8325, account:'sample-regular', device:'390x844', context:{deviceScaleFactor:1} }); const { page } = s; await page.waitForTimeout(4000);
await page.evaluate(()=>{setInterval(()=>{const d=document.querySelector('dialog[open]'); if(d){(d.querySelector('button[aria-label^=Close]')||[...d.querySelectorAll('button')].at(-1))?.click();}},150)}); await page.waitForTimeout(1500);
const m=()=>page.evaluate(()=>[...document.querySelectorAll('.home-section')].map(e=>`${e.dataset.homeSection}:${Math.round(e.getBoundingClientRect().width)}`).slice(0,6).join(' '));
for (const w of [360,390,412]) { await page.setViewportSize({width:w,height:844}); await page.waitForTimeout(500); console.log(`font ${f} width ${w}:`,await m()); }
await page.locator('[data-home-section="combined-check-in"]').evaluate(e=>e.scrollIntoView({block:'center'})); await page.waitForTimeout(400); await page.screenshot({path:`shots/fix200-${f}-0.png`});
await page.addStyleTag({content:'@media (max-width:17.5rem){.home-section{width:100%}}'}); await page.waitForTimeout(500); console.log('  with width:100%:',await m()); await page.locator('[data-home-section="combined-check-in"]').evaluate(e=>e.scrollIntoView({block:'center'})); await page.waitForTimeout(400); await page.screenshot({path:`shots/fix200-${f}-1.png`});
await browser.close(); }
