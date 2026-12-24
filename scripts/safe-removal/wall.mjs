// Add set as a finger does it, at 4x slowdown, base and mine taking turns: bench.mjs's own tap(), many taps a build.
import { launch, phone, clearPrompts, settle, tap } from '/tmp/relay-review/b-browser/benchlib.mjs';
const [ports, first = 'base', taps = '7'] = process.argv.slice(2);
const sides = Object.fromEntries(['base', 'mine'].map((k, i) => [k, +ports.split(',')[i]]));
const order = first === 'mine' ? ['mine', 'base'] : ['base', 'mine'];
const browser = await launch(); const p = {};
const add = () => [...document.querySelectorAll('.workout-browser .add-set-button')].find((e) => e.checkVisibility());
const tick = () => [...document.querySelectorAll('.workout-browser .row-complete-button:not(.done)')].find((e) => e.checkVisibility());
for (const k of order) {
  const s = (p[k] = await phone(browser, sides[k], 'sample-heavy')); const { page } = s;
  const live = await (await s.context.request.get(`${s.base}/api/active-workout`)).json();
  if (live.draft) await s.context.request.put(`${s.base}/api/active-workout`, { data: { revision: live.revision, base: live.draft, draft: null }, headers: { origin: s.base } });
  await page.goto(`${s.base}/#dashboard`); await page.waitForSelector('.next-session h2', { timeout: 60000 }); await clearPrompts(page, 2500);
  await page.evaluate(() => [...document.querySelectorAll('.next-session-actions .primary')].find((b) => /Start workout/.test(b.textContent)).click());
  await page.waitForSelector('.workout-browser .row-complete-button', { timeout: 60000 }); await clearPrompts(page, 1500);
  for (let n = 0; n < 2; n += 1) { await page.evaluate((f) => (0, eval)(`(${f})`)().click(), tick.toString()); await page.waitForTimeout(500); }
  await clearPrompts(page, 800); await s.throttle(4);
}
for (let i = 0; i < +taps; i += 1) for (const k of i % 2 ? [...order].reverse() : order) {
  const s = p[k]; await s.page.bringToFront(); await settle(s.page, 500, 6000);
  const sets = await s.page.evaluate(() => document.querySelectorAll('.workout-browser .row-complete-button').length);
  const r = await tap(s.page, s.cdp, add, (n) => document.querySelectorAll('.workout-browser .row-complete-button').length > n, { readyArg: sets });
  console.log(JSON.stringify({ k, i, ready: Math.round(r.ready), inp: r.inp, long: Math.round(r.long) }));
}
await browser.close();
