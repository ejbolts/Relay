// node layers.mjs <port> <device> : two layers, a dialog over a menu, quick double Back, Back swipes.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, device = '390x844', account = 'sample-regular'] = process.argv.slice(2);
const LIVE = '.live-workout-sheet:not([hidden])';
const start = async (context = {}, init) => {
  const app = await open({ port: Number(port), account, device, context });
  const { page } = app;
  if (init) { await page.addInitScript(init); await page.reload(); await page.locator('.app-tab').first().waitFor(); }
  page.setDefaultTimeout(20000);
  const wait = (ms) => page.waitForTimeout(ms);
  const js = (sel, n = 0) => page.locator(`${sel} >> visible=true`).nth(n).evaluate((e) => e.click());
  const quiet = async () => { for (let i = 0; i < 20; i++) { const d = page.locator('dialog[open]:is(.weekly-review-popup, .unlock-spotlight)'); if (!(await d.count())) return; await d.last().locator('.popup-dialog-close, button[aria-label^="Close"]').first().evaluate((e) => e.click()).catch(() => {}); await wait(500); } };
  const live = async () => {
    await quiet();
    if (await page.locator(LIVE).count()) return;
    const label = await page.locator('.app-tab-start:visible').first().getAttribute('aria-label');
    await js('.app-tab-start'); await wait(500);
    if (label === 'Start workout') await js('.start-menu-option[aria-label^="Up next"]');
    await page.locator(LIVE).waitFor(); await wait(1300); await quiet();
  };
  const s = () => page.evaluate(() => [
    document.querySelector('.live-workout-sheet:not([hidden]):not(.is-closing)') ? 'workout' : location.hash,
    document.querySelector('.live-workout-sheet:not([hidden]) details.movement-overflow[open]') && 'exercise menu',
    document.querySelector('.live-workout-sheet:not([hidden]) .set-type-menu') && 'set type menu',
    document.querySelector('.live-workout-sheet:not([hidden]) .live-workout-menu') && 'workout menu',
    document.querySelector('.live-workout-sheet:not([hidden]) .workout-details-toggle[aria-expanded=true]') && 'details',
    document.querySelector('.profile-follow-menu') && 'friend menu',
    document.querySelector('.body-row-menu[open]') && 'body menu',
    document.querySelector('.start-menu.open') && 'start menu',
    document.querySelectorAll('dialog[open]:not(.is-closing)').length && 'dialog',
  ].filter(Boolean).join(' + '));
  const back = async (ms = 800) => { await page.evaluate(() => history.back()); await wait(ms); return s(); };
  const details = () => js(`${LIVE} .workout-details-toggle`), ex = () => js(`${LIVE} .movement-overflow > summary`);
  await wait(6000); await quiet(); await wait(2500); await quiet();
  return { ...app, wait, js, live, s, back, details, ex, quiet };
};
const only = process.argv[5];
const say = (name, ...steps) => console.log(name.padEnd(46), steps.join('  ->  '));
if (!only) {
  const a = await start(); const { page, wait, js, live, s, back, details, ex } = a;
  const deeper = async () => { for (let i = 0; i < 2; i++) { await live(); await js('.workout-sheet-grab'); await wait(900); } await live(); };
  await deeper(); await deeper(); await details(); await wait(400); await ex(); await wait(400);
  say('details + exercise menu, 3x Back', await s(), await back(), await back(), await back());
  await live(); if (!(await s()).includes('details')) await details(); await wait(300); await ex(); await wait(400);
  const esc = async () => { await page.keyboard.press('Escape'); await wait(900); return s(); };
  say('details + exercise menu, 3x Escape', await s(), await esc(), await esc(), await esc());
  await live(); if ((await s()).includes('details')) { await details(); await wait(300); }
  await details(); await wait(300); await page.locator(`${LIVE} .plate-calculator-button`).first().evaluate((e) => e.click()); await wait(900);
  say('plate dialog over details, 3x Back', await s(), await back(1000), await back(), await back());
  // A popup that opens by itself over an open menu.
  await live(); await ex(); await wait(400);
  await page.evaluate(() => { const d = document.createElement('dialog'); d.id = 'over'; d.textContent = 'Popup'; document.body.append(d); d.showModal(); }); await wait(200);
  say('popup over the exercise menu, 3x Back', await s(), await back(), await back(), await back());
  await page.evaluate(() => document.querySelector('#over')?.remove());
  // Twice as fast as script can go, then a fast human pair. Minimising and returning first adds screens beneath.
  await deeper();
  await live(); await ex(); await wait(400); const b1 = await s();
  await page.evaluate(() => { history.back(); history.back(); }); await wait(1300); say('menu, Back twice at once', b1, await s());
  await live(); if ((await s()).includes('menu')) { await ex(); await wait(300); } await ex(); await wait(400); const b2 = await s();
  await page.evaluate(() => new Promise((r) => { history.back(); setTimeout(() => { history.back(); r(); }, 60); })); await wait(1300); say('menu, Back twice 60 ms apart', b2, await s());
  await deeper();
  // Back while the menu closes: choosing an item, and tapping outside, then Back at once.
  await live(); if ((await s()).includes('menu')) { await ex(); await wait(300); } await ex(); await wait(400); const b3 = await s();
  await page.evaluate(() => { [...document.querySelectorAll('.movement-overflow[open] button')].find((b) => /Recent history/.test(b.textContent)).click(); history.back(); }); await wait(1300); say('Back as Recent history closes the menu', b3, await s());
  // Minimised by hand with details open: Back on Home must not be used up by them.
  await live(); if (!(await s()).includes('details')) await details(); await wait(300); const b4 = await s();
  await js('.workout-sheet-grab'); await wait(900); const idx = () => page.evaluate(() => `${location.hash} #${history.state?.index}`);
  const b5 = await idx(); await page.evaluate(() => history.back()); await wait(900); say('details left open, minimised, then Back', b4, b5, `${await s()} ${await idx()}`);
  // Details scrolled out of sight.
  await live(); if (!(await s()).includes('details')) await details(); await wait(300);
  const seen = await page.evaluate(() => { const sc = document.querySelector('.live-workout-sheet-scroll'); sc.scrollTop = 2000; return Math.round(document.querySelector('.workout-details-disclosure').getBoundingClientRect().bottom); }); await wait(300);
  say(`details scrolled away (bottom ${seen}), Back`, await s(), await back());
  console.log('problems', JSON.stringify(a.problems)); await a.close();
}
const swipe = async (a, { cancel = false, x = 6 } = {}) => { // a finger from the left edge
  const cdp = a.cdp ??= await a.context.newCDPSession(a.page); const y = 420;
  const send = (type, px) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: px === undefined ? [] : [{ x: px, y }] });
  await send('touchStart', x); await a.wait(30);
  for (const px of [24, 60, 110]) { await send('touchMove', px); await a.wait(20); if (cancel) break; }
  if (cancel) { await send('touchCancel'); await a.wait(120); await a.page.evaluate(() => history.back()); }
  else { for (const px of [170, 230]) { await send('touchMove', px); await a.wait(20); } await send('touchEnd'); }
  await a.wait(900); return a.s();
};
for (const [title, cancel, init] of [['Android system swipe (touch, cancel, Back)', true], ['installed iPhone app, edge swipe', false, () => Object.defineProperty(navigator, 'standalone', { get: () => true })]]) {
  const a = await start({}, init); console.log('---', title);
  for (const [name, op] of only === 'body' ? [] : [['exercise menu', () => a.ex()], ['set type menu', () => a.js(`${LIVE} button.set-number-cell[aria-haspopup]`, 1)], ['workout menu', () => a.js(`${LIVE} .live-workout-options`)], ['details', async () => { if (!(await a.s()).includes('details')) await a.details(); }]]) {
    for (let i = 0; i < 2; i++) { await a.live(); await a.js('.workout-sheet-grab'); await a.wait(800); }
    await a.live(); await op(); await a.wait(500); say(name, await a.s(), await swipe(a, { cancel }), await swipe(a, { cancel }));
  }
  if (await a.page.locator(LIVE).count()) { await a.js('.workout-sheet-grab'); await a.wait(800); }
  await a.js('button[aria-label="Settings"]'); await a.wait(700); await a.page.locator('.app-tab:visible', { hasText: 'Body' }).first().evaluate((e) => e.click()); await a.wait(1000);
  await a.page.locator('.body-row-menu > summary >> visible=true').first().evaluate((e) => { e.scrollIntoView({ block: 'center' }); }); await a.wait(400); await a.js('.body-row-menu > summary'); await a.wait(400); say('body row menu', await a.s(), await swipe(a, { cancel }), await swipe(a, { cancel }));
  console.log('problems', JSON.stringify(a.problems)); await a.close();
}
