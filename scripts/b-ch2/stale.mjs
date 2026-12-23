// Two phones on one live workout, then a type change: what Home still says. node stale.mjs account
import { launch, home, logger } from './common.mjs';
const [account] = process.argv.slice(2); const b = await launch();
const look = (page) => page.evaluate(() => { const c = [...document.querySelectorAll('.today-screen *')].filter((x) => x.style.getPropertyValue('--live-color')).map((x) => x.style.getPropertyValue('--live-color').trim()); return JSON.stringify({ colour: [...new Set(c)].join(','), card: document.querySelector('.live-session')?.innerText.replace(/\s+/g, ' ').slice(0, 90), start: document.querySelector('.app-tab-start')?.innerText.replace(/\s+/g, ' '), sets: document.querySelector('.muscle-bars')?.innerText.replace(/\s+/g, ' ').slice(0, 110) }); });
const pick = async (page, name) => { await page.evaluate(() => [...document.querySelectorAll('.workout-browser button')].find((x) => /options/i.test(x.getAttribute('aria-label') ?? '') && x.checkVisibility())?.click()); await page.waitForTimeout(700); await page.evaluate(() => [...document.querySelectorAll('[role=menu] button, [role=menuitem]')].find((x) => x.checkVisibility() && /^Workout type/.test(x.textContent.trim()))?.click()); await page.waitForTimeout(700); const r = await page.evaluate((name) => { const all = [...document.querySelectorAll('[role=menu] button, [role=menuitem], [role=menuitemradio]')].filter((x) => x.checkVisibility()); const e = all.find((x) => x.textContent.trim().startsWith(name)); e?.click(); return !!e; }, name); await page.waitForTimeout(900); return r; };
const mini = async (page) => { await page.evaluate(() => [...document.querySelectorAll('.workout-sheet-grab, .workout-browser button')].find((x) => /Minimise/.test(x.getAttribute('aria-label') ?? ''))?.click()); await page.waitForTimeout(1200); };
for (const port of [8283, 8284]) {
  const A = await home(b, port, account); await logger(A); console.log(port, 'picked', await pick(A.page, 'Push')); await mini(A.page); console.log('  own phone after Push   ', await look(A.page));
  await A.page.evaluate(() => 1); const B = await home(b, port, account); await logger(B); await B.page.waitForTimeout(1500);
  console.log('  second phone picks Pull', await pick(B.page, 'Pull')); await A.page.bringToFront();
  for (const t of [6, 12, 25]) { await A.page.waitForTimeout(t * 1000 / 2); console.log(`  first phone, +${t}s     `, await look(A.page)); }
  const t = await B.page.evaluate(() => { const e = [...document.querySelectorAll('.workout-browser .row-complete-button:not(.done)')][0]; e?.click(); return !!e; }); console.log('  second phone ticks a set', t);
  for (const w of [6, 12]) { await A.page.waitForTimeout(w * 1000 / 1.5); console.log(`  first phone            `, await look(A.page)); }
  console.log('  second phone itself     ', await B.page.evaluate(() => [...document.querySelectorAll('.workout-browser .row-complete-button.done')].length));
  await A.context.close(); await B.context.close();
}
await b.close();
