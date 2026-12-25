import { open } from './tools/relay.mjs';
const { page, close, problems } = await open({ port:'8451', account:'sample-heavy', device: process.argv[2] ?? '390x844' });
const k = async (key, wait=120) => { await page.keyboard.press(key); await page.waitForTimeout(wait); };
const at = () => page.evaluate(() => { const a=document.activeElement; const c=a.closest('.calendar-scroll, .week-strip'); return `${(a.getAttribute('aria-label')||a.textContent.trim()).slice(0,90)}${a.getAttribute('aria-disabled')?' [unavailable]':''} | Tab stops ${c?[...c.querySelectorAll('button')].filter(b=>b.tabIndex===0).length:'-'}`; });
const say = async (l) => console.log(l.padEnd(14), await at());
await page.waitForTimeout(1000);
await page.locator('.week-strip [data-date="2026-12-25"]').focus(); await say('week strip'); for (const x of ['ArrowLeft','Home','ArrowLeft','End','ArrowRight']) { await k(x); await say(x); }
const y0 = await page.evaluate(()=>scrollY); await k('ArrowDown',300); console.log('ArrowDown scrolls the page', y0, '->', await page.evaluate(()=>scrollY)); await say('focus');
await page.locator('.app-tab',{hasText:'Social'}).click(); await page.waitForTimeout(1200); await page.locator('button:visible',{hasText:/^Friends/}).first().click(); await page.waitForTimeout(800);
const n = await page.locator('.friend-open:visible').count(); for (let i=0;i<n;i++) { await page.locator('.friend-open:visible').nth(i).click(); await page.waitForTimeout(1600); if (await page.locator('.shared-profile-screen .calendar-day.trained:visible').count()) break; await page.goBack(); await page.waitForTimeout(900); }
const cal = page.locator('.shared-profile-screen:visible .calendar-scroll:visible').first(); console.log('friend: months', await cal.locator('[data-month]').count(), 'days', await cal.locator('[data-date]').count(), 'that open', await cal.locator('[data-date]:not([aria-disabled])').count());
await cal.locator('[data-date="2026-12-25"]').focus(); await say('friend'); for (const x of ['ArrowRight','ArrowUp','ArrowLeft','PageUp']) { await k(x); await say(x); }
const url=page.url(); await cal.locator('[aria-disabled]').last().focus(); await k('Enter',500); console.log('Enter on a day without a workout: pop-ups', await page.locator('dialog[open]').count(), 'selected', await cal.locator('.selected').count(), 'same page', page.url()===url);
await cal.locator('[data-date]:not([aria-disabled])').last().focus(); await k('Enter',900); await say('Enter, trained'); console.log('selected', await cal.locator('.selected').count());
console.log('problems', problems); await close();
