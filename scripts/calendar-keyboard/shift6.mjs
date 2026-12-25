import { open, dismissPrompts } from './tools/relay.mjs';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const [port, css, label, n='24'] = process.argv.slice(2); const tally = {};
const first = await open({ port, account:null, device:'360x780' });
for (let r=0;r<Number(n);r++) {
 const context = await first.browser.newContext({ viewport:{width:360,height:780}, screen:{width:360,height:780}, deviceScaleFactor:3, isMobile:true, hasTouch:true, colorScheme:'light', reducedMotion:'reduce' });
 const base=`http://127.0.0.1:${port}`; await context.request.post(base+'/api/auth/login', { data:{ username:'sample-heavy', password:'sample-data-only-1' } });
 const page = await context.newPage(); const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: [1,2,3,4,6,1.5][r%6] });
 if (css) await page.addInitScript((c)=>{ const add=()=>{ const s=document.createElement('style'); s.textContent=c; document.head.append(s); }; document.addEventListener('readystatechange', add, { once:true }); }, css);
 await page.goto(base+'/'); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, [100,600,1500][r%3]);
 await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(2600);
 const b = await page.locator('.history-calendar-panel').screenshot({ animations:'disabled' }); const h = createHash('md5').update(b).digest('hex').slice(0,8); if (!tally[h]) writeFileSync(`px/v-${h}.png`, b); tally[h]=(tally[h]??0)+1; await context.close(); }
console.log(label, JSON.stringify(tally)); await first.close();
