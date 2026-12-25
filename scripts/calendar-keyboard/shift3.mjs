import { open } from './tools/relay.mjs';
import { createHash } from 'node:crypto';
const n = Number(process.argv[2] ?? 14); const tally = {};
const first = await open({ port:'8452', account:null, device:'360x780' });
for (let r=0;r<n;r++) for (const port of ['8452','8451']) {
 const { page, close } = await open({ port, browser: first.browser, account:'sample-heavy', device:'360x780', context:{ colorScheme:'light', reducedMotion:'reduce' } });
 await page.waitForTimeout(r%2?0:900);
 await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(1100);
 const b = await page.locator('.history-calendar-panel').screenshot({ animations:'disabled' }); const h = createHash('md5').update(b).digest('hex').slice(0,8); const k=(port==='8452'?'before ':'after  ')+h; tally[k]=(tally[k]??0)+1; await close(); }
console.log(tally); await first.close();
