import { open } from './tools/relay.mjs';
import { createHash } from 'node:crypto';
const [css, label, n='26'] = process.argv.slice(2); const tally = {};
const first = await open({ port:'8451', account:null, device:'360x780' });
for (let r=0;r<Number(n);r++) {
 const { page, context, close } = await open({ port:'8451', browser: first.browser, account:null, device:'360x780', context:{ colorScheme:'light', reducedMotion:'reduce' } });
 await context.request.post('http://127.0.0.1:8451/api/auth/login', { data:{ username:'sample-heavy', password:'sample-data-only-1' } });
 if (css) await page.addInitScript((c)=>{ const add=()=>{ const s=document.createElement('style'); s.textContent=c; (document.head??document.documentElement).append(s); }; if (document.head) add(); else document.addEventListener('readystatechange', add, { once:true }); }, css);
 await page.goto('http://127.0.0.1:8451/'); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(1300);
 for (let i=0;i<4 && await page.locator('dialog[open]').count();i++){ await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
 await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(1100);
 const b = await page.locator('.history-calendar-panel').screenshot({ animations:'disabled' }); const h = createHash('md5').update(b).digest('hex').slice(0,8); tally[h]=(tally[h]??0)+1; await close(); }
console.log(label, JSON.stringify(tally)); await first.close();
