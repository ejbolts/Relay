// far.mjs: Page Up until nothing more comes, pressed every 120 ms: how long until each month is reached?
import { open } from './tools/relay.mjs';
const { page, close } = await open({ port:'8451', account:'sample-heavy', device:'390x844' });
await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(1500);
await page.locator('.history-calendar-panel [data-date="2026-12-25"]').focus();
const t0 = Date.now(); let last='', same=0; const seen=[]; const at=()=>page.evaluate(()=>[document.activeElement.dataset.date, document.querySelectorAll('.history-calendar-panel [data-month]').length]);
while (Date.now()-t0 < 60000) { await page.keyboard.press('PageUp'); await page.waitForTimeout(120); const [d,m]=await at(); if (d===last) { if (++same>40) break; } else { same=0; last=d; seen.push(`${((Date.now()-t0)/1000).toFixed(1)}s ${d.slice(0,7)} of ${m}`); } }
console.log(seen.length, 'months,', seen.filter((_,i)=>i%6===0||i===seen.length-1).join(' | ')); await close();
