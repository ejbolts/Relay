// node repro.mjs <port> : the review's two reproductions with a real drag at the side, Back after 0.3 s and after 3 s; the phone's own swipe; details under the header.
import { start, say, LIVE } from '/tmp/relay-review/review-back-menus/lib.mjs';
const a = await start(process.argv[2]); const { page, wait, live, s, back, touch, mini } = a; const idx = () => page.evaluate(() => `#${history.state?.index}`);
const drag = async (pts, end = 'touchEnd') => { await touch('touchStart', ...pts[0]); await wait(20); for (const p of pts.slice(1)) { await touch('touchMove', ...p); await wait(20); } await touch(end); };
const line = (x0, y0, x1, y1) => Array.from({ length: 8 }, (_, i) => [x0 + ((x1 - x0) * i) / 7, y0 + ((y1 - y0) * i) / 7]);
for (let i = 0; i < 3; i++) { await live(); await mini(); }
for (const ms of [300, 3000]) {
  await live(); await a.more(); await wait(500); let s0 = await s(); await drag(line(8, 40, 8, 520)); await wait(ms); let s1 = `${await s()} ${await idx()}`; let s2 = `${await back()} ${await idx()}`; say(`workout menu, pulled down from the side, Back after ${ms} ms`, s0, s1, s2);
  await live(); await a.ex(); await wait(500); s0 = await s(); await drag(line(8, 500, 150, 500)); await wait(ms); s1 = await s(); say(`exercise menu, sideways drag, Back after ${ms} ms`, s0, s1, await back());
  await live(); await page.evaluate(() => { document.querySelector('.live-workout-sheet-scroll').scrollTop = 0; }); await a.ex(); await wait(500); s0 = await s(); await drag(line(8, 400, 8, 560)); await wait(ms); s1 = await s(); say(`exercise menu, drag down at the top, Back after ${ms} ms`, s0, s1, await back());
  await live(); await a.ex(); await wait(500); s0 = await s(); await drag(line(8, 600, 8, 400)); await wait(ms); s1 = await s(); say(`exercise menu, scroll at the side, Back after ${ms} ms`, s0, s1, await back());
}
for (const [ms, name] of [[120, 'quick'], [1500, 'finger held 1.5 s'], [3500, 'cancelled, then a button Back 3.5 s later']]) {
  await live(); await a.ex(); await wait(500); const s0 = await s(); await drag(line(6, 500, 40, 500), 'touchCancel'); await wait(ms); say(`phone's own swipe, ${name}`, s0, await back(), await back());
}
for (const px of [-26, 1, 12, 40]) {
  await live(); await page.evaluate(() => { document.querySelector('.live-workout-sheet-scroll').scrollTop = 0; }); if (!(await s()).includes('details')) await a.details(); await wait(700);
  await page.evaluate((n) => { const L = document.querySelector('.live-workout-sheet:not([hidden])'); L.querySelector('.live-workout-sheet-scroll').scrollTop += L.querySelector('.workout-details-disclosure').getBoundingClientRect().bottom - L.querySelector('.live-workout-header').getBoundingClientRect().bottom - n; }, px); await wait(500);
  say(`details with ${px} px below the header, Back`, await s(), await back());
}
await live(); await page.evaluate(() => { document.querySelector('.live-workout-sheet-scroll').scrollTop = 300; }); await wait(300); await a.more(); await wait(500); say('workout menu in the header, page scrolled, Back', await s(), await back());
console.log('problems', JSON.stringify(a.problems)); await a.close();
