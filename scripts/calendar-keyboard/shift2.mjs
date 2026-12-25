import { open } from './tools/relay.mjs';
import { createHash } from 'node:crypto';
for (let r=0;r<7;r++) for (const port of ['8452','8451']) {
 const { page, close } = await open({ port, account:'sample-heavy', device:'360x780', context:{ colorScheme:'light', reducedMotion:'reduce' } });
 await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(1300);
 const v = await page.evaluate(()=>{ const m=[...document.querySelectorAll('.history-calendar-panel .calendar-month')].at(-1); const p=document.querySelector('.history-calendar-panel').getBoundingClientRect(); const f=e=>(e.getBoundingClientRect().top-p.top).toFixed(3); return [p.top.toFixed(3), f(m), f(m.querySelector('h3')), f(m.querySelector('.calendar-weekdays')), f(m.querySelector('.calendar-days'))].join(' '); });
 const b = await page.locator('.history-calendar-panel').screenshot({ animations:'disabled' }); console.log(port==='8452'?'before':'after ', v, createHash('md5').update(b).digest('hex').slice(0,8)); await page.waitForTimeout(1500); const c = await page.locator('.history-calendar-panel').screenshot({ animations:'disabled' }); console.log('        later', createHash('md5').update(c).digest('hex').slice(0,8)); await close(); }
