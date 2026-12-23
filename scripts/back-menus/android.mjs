import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const LIVE = '.live-workout-sheet:not([hidden])';
const app = await open({ port: Number(process.argv[2]), account: 'sample-regular', device: '390x844' }); const { page } = app; page.setDefaultTimeout(20000);
const wait = (ms) => page.waitForTimeout(ms);
await page.evaluate(() => { window.__l = []; for (const t of ['pointerdown', 'pointercancel', 'pointerup', 'click', 'touchcancel', 'popstate']) window.addEventListener(t, (e) => window.__l.push(`${t}@${Math.round(performance.now())}${e.clientX ? ' x' + Math.round(e.clientX) : ''} menu=${!!document.querySelector('details.movement-overflow[open]')}`), true); });
await wait(5000); for (let i = 0; i < 3; i++) { await page.locator('dialog[open] :is(.popup-dialog-close, button[aria-label^="Close"])').last().evaluate((e) => e.click(), null, { timeout: 500 }).catch(() => {}); await wait(600); }
const js = (sel, n = 0) => page.locator(`${sel} >> visible=true`).nth(n).evaluate((e) => e.click());
await js('.app-tab-start'); await wait(700); if (!(await page.locator(LIVE).count())) await js('.start-menu-option[aria-label^="Up next"]'); await page.locator(LIVE).waitFor(); await wait(1500);
const cdp = await app.context.newCDPSession(page);
for (let i = 0; i < 4; i++) {
  if (!(await page.locator(LIVE).count())) { await js('.app-tab-start'); await wait(1300); }
  await js(`${LIVE} .movement-overflow > summary`); await wait(500);
  await page.evaluate(() => { window.__l.length = 0; });
  const send = (type, px) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: px === undefined ? [] : [{ x: px, y: 420 }] });
  await send('touchStart', 6); await wait(30); await send('touchMove', 24); await wait(20); await send('touchCancel'); await wait(120); await page.evaluate(() => history.back()); await wait(900);
  console.log(await page.evaluate(() => [location.hash, ...window.__l].join(' | ')));
}
await app.close();
