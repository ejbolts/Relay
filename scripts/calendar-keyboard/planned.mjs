import { open } from './tools/relay.mjs';
for (const port of ['8452','8451']) { const { page, close } = await open({ port, account:'sample-regular', device:'360x780', context:{ viewport:{width:320,height:693}, reducedMotion:'reduce' } });
 await page.waitForTimeout(1200); for (let i=0;i<4 && await page.locator('dialog[open]').count();i++){ await page.keyboard.press('Escape'); await page.waitForTimeout(400);}
 const days = page.locator('.week-strip button'); const names = await days.evaluateAll(b=>b.map(x=>x.getAttribute('aria-label')));
 for (const [i, n] of names.entries()) if (/planned/i.test(n)) { await days.nth(i).click({ force:true }); await page.waitForTimeout(800); const r = await page.evaluate(()=>[...document.querySelectorAll('.planned-day-actions button')].map(b=>{ const c=b.getBoundingClientRect(); const d=b.closest('dialog').getBoundingClientRect(); return `${b.textContent.trim()} ${Math.round(c.width)}x${Math.round(c.height)} at ${Math.round(c.top)}, pop-up ends ${Math.round(d.bottom)}`; })); console.log(port, i, n, JSON.stringify(r)); await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
 await close(); }
