import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account='sample-regular', device='390x844'] = process.argv.slice(2);
const { page, close, problems } = await open({ port, account, device });
const where = () => page.evaluate(() => { const a=document.activeElement; if(!a||a===document.body) return {n:'(body)'}; return {n:(a.getAttribute('aria-label')||a.textContent||a.className).trim().slice(0,46), cal: !!a.closest('.calendar-scroll'), strip: !!a.closest('.week-strip'), main: !!a.closest('main'), nav: !!a.closest('nav')}; });
async function run(name, max=500) {
  await page.evaluate(() => { const m=document.createElement('button'); document.body.prepend(m); m.focus(); m.remove(); });
  const seq=[]; let after=0, cal=0, strip=0, firstMain=null, before=null;
  for (let i=1;i<=max;i++){ await page.keyboard.press('Tab'); const w=await where(); seq.push(w); if(w.main&&firstMain===null) firstMain=i; if(w.cal){cal++; before??=i;} else if(cal) {if(seq.length>i-1&&after++>1) break;} if(w.strip) strip++; if(w.n==='(body)'&&i>3) break; }
  console.log(name, JSON.stringify({firstMain, firstCalendarStop: before, calendarStops: cal, weekStripStops: strip, presses: seq.length}));
  console.log('  first:', seq.slice(0,14).map(w=>(w.main?'':w.nav?'nav:':'*')+w.n).join(' | '));
  console.log('  last:', seq.slice(-3).map(w=>w.n).join(' | '));
}
await page.waitForTimeout(1500);
console.log('cal on home', await page.locator('.calendar-scroll:visible').count(), 'months', await page.locator('.calendar-scroll:visible .calendar-month').count(), 'strip', await page.locator('.week-strip:visible').count());
await run('Home as opened');
const show=page.getByRole('button',{name:'Show calendar'}); if(await show.count()){ await show.click(); await page.waitForTimeout(1500);} console.log('months', await page.locator('.calendar-scroll:visible .calendar-month').count()); await run('Home, calendar shown', 3000);
await page.locator('.app-tab', { hasText: 'Training' }).click();
await page.waitForTimeout(2500);
console.log('cal on training', await page.locator('.calendar-scroll:visible').count(), 'months', await page.locator('.calendar-scroll:visible .calendar-month').count());
await page.locator('body').evaluate(()=>{document.activeElement.blur()});
await run('Training', 2500);
console.log(problems);
await close();
