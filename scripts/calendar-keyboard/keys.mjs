// keys.mjs <device> <scheme> <account>: drives the calendar and the skip link with the keyboard only.
import { open } from './tools/relay.mjs';
const [device='1440x900', scheme='dark', account='sample-heavy', port='8451'] = process.argv.slice(2);
const { page, close, problems } = await open({ port, account, device, context: { colorScheme: scheme } });
const key = (k) => page.keyboard.press(k);
const at = () => page.evaluate(() => { const a=document.activeElement; const c=a.closest?.('.calendar-scroll'); const m=a.closest?.('.calendar-month'); const r=a.getBoundingClientRect(); const cr=c?.getBoundingClientRect(); const mr=m?.getBoundingClientRect(); const nav=document.querySelector('.app-tab-bar').getBoundingClientRect(); return { name: a.getAttribute('aria-label')||a.textContent.trim().slice(0,40)||a.tagName, date:a.dataset?.date, monthInView: c? mr.left>=cr.left-2&&mr.right<=cr.right+2:null, seen: r.top>=0&&r.bottom<=Math.min(innerHeight,nav.top), months: c?.querySelectorAll('[data-month]').length, zero: c?[...c.querySelectorAll('button')].filter(b=>b.tabIndex===0).length:null, hist: history.length, scrollY: Math.round(scrollY) }; });
const log = async (label) => console.log(label.padEnd(34), JSON.stringify(await at()));
const top = () => page.evaluate(() => { const m=document.createElement('button'); document.body.prepend(m); m.focus(); m.remove(); });
const shot = (n, t) => (t??page).screenshot({ path: `px/keys-${n}-${scheme}-${device}.png` });
await page.waitForTimeout(1200); await top();
await key('Tab'); await log('1st Tab'); await shot('skip'); await key('Enter'); await log('Skip on Home'); await key('Tab'); await log('Tab after it');
await page.getByRole('button',{name:'Show calendar'}).focus(); await key('Enter'); await page.waitForTimeout(900); await key('Tab'); await log('Home: Tab into calendar'); await shot('home-today'); await key('Tab'); await log('Home: Tab out');
await page.locator('.app-tab',{hasText:'Training'}).focus(); await key('Enter'); await page.waitForTimeout(1800); await top(); await key('Tab'); await key('Enter'); await log('Skip on Training');
for (let i=0;i<9 && !(await at()).date;i++) await key('Tab'); await log('Tab into calendar'); await shot('training-today', page.locator('.history-calendar-panel'));
for (const k of ['ArrowRight','ArrowRight','Home','End','ArrowUp','ArrowDown','PageUp','PageUp','PageDown']) { await key(k); await log(k); }
await page.waitForTimeout(600); await log('after a pause'); await shot('training-back', page.locator('.history-calendar-panel'));
for (let i=0;i<4;i++) await key('PageUp'); await log('4x PageUp quickly'); await page.waitForTimeout(1500); await log('settled');
let last=''; for (let i=0;i<40;i++) { await key('PageUp'); const n=(await at()).date; if (n===last) { await page.waitForTimeout(700); await key('PageUp'); if ((await at()).date===last) break; } last=(await at()).date; } await log('as far back as it goes');
await key('ArrowUp'); await log('ArrowUp there'); await key('ArrowLeft'); await log('ArrowLeft there');
await key('Tab'); await log('Tab out'); await key('Shift+Tab'); await log('Shift+Tab back in');
await key('Enter'); await page.waitForTimeout(900); console.log('Enter opens:', (await page.locator('dialog[open]').innerText().catch(()=>'nothing')).split('\n').slice(0,3).join(' | ')); await key('Escape'); await page.waitForTimeout(700); await log('Escape');
await key('Space'); await page.waitForTimeout(900); console.log('Space opens:', await page.locator('dialog[open]').count()); await key('Escape'); await page.waitForTimeout(700); await log('Escape');
console.log('problems', problems); await close();
