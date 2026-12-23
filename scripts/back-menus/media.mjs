// node media.mjs <port> <before|after> : the same steps on either build, as pictures and a recording.
import { open, CORE } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync } from 'node:fs';
const [port, side, record] = process.argv.slice(2);
const out = '/tmp/relay-review/media/back-menus'; mkdirSync(out, { recursive: true });
const LIVE = '.live-workout-sheet:not([hidden])';
for (const device of record ? ['390x844'] : CORE) for (const scheme of record ? ['light'] : device === '390x844' ? ['light', 'dark'] : ['light']) {
  const app = await open({ port: Number(port), account: 'sample-regular', device, context: { colorScheme: scheme } }); const { page } = app;
  const wait = (ms) => page.waitForTimeout(ms); const js = (sel, n = 0) => page.locator(`${sel} >> visible=true`).nth(n).evaluate((e) => e.click());
  const quiet = async () => { for (let i = 0; i < 20; i++) { const d = page.locator('dialog[open]'); if (!(await d.count())) return; await d.last().locator('.popup-dialog-close, button[aria-label^="Close"]').first().evaluate((e) => e.click()).catch(() => {}); await wait(500); } };
  await wait(2500); await quiet();
  const label = await page.locator('.app-tab-start:visible').first().getAttribute('aria-label');
  await js('.app-tab-start'); await wait(600); if (label === 'Start workout') await js('.start-menu-option[aria-label^="Up next"]');
  await page.locator(LIVE).waitFor(); await wait(1500); await quiet();
  const tail = `${scheme === 'dark' ? '-dark' : ''}-${device}`;
  let frame = 0, on = Boolean(record); const shots = [];
  const film = record ? (async () => { while (on) { shots.push({ t: Date.now(), b: await page.screenshot({ type: 'jpeg', quality: 85, scale: 'css' }) }); } })() : null;
  if (record) await wait(900);
  await page.locator(`${LIVE} .movement-overflow > summary`).first().tap(); await wait(record ? 1300 : 500);
  if (!record && side === 'after') await page.screenshot({ path: `${out}/workout-exercise-menu-open${tail}.png` });
  await page.evaluate(() => history.back()); await wait(record ? 1800 : 1200); await quiet();
  if (!record) await page.screenshot({ path: `${out}/workout-exercise-menu-back-${side}${tail}.png` });
  else { on = false; await film; const { writeFileSync } = await import('node:fs'); mkdirSync(`/tmp/relay-review/back-menus/film-${side}`, { recursive: true }); shots.forEach((s, i) => writeFileSync(`/tmp/relay-review/back-menus/film-${side}/${String(i).padStart(3, '0')}-${s.t - shots[0].t}.jpg`, s.b)); console.log(shots.length, 'frames'); }
  console.log(side, device, scheme, await page.evaluate(() => location.hash), JSON.stringify(app.problems)); await app.close();
}
