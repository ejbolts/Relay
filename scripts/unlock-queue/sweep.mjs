import { start, sleep } from './lib.mjs';
const port = +process.argv[2], scheme = process.argv[3];
const s = await start({ port, account: 'sample-regular', device: '390x844', goto: false, context: { colorScheme: scheme, deviceScaleFactor: 2 } });
await s.page.route('**/api/profile/unlocks/seen', (r) => r.fulfill({ status: 204 }));
await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 90000 }); await sleep(3000);
const sizes = [[320, 568], [344, 882], [375, 667], [402, 874], [412, 915], [690, 829], [384, 832], [393, 852], [466, 678], [669, 951], [1440, 900], [360, 780], [440, 956], ...[330, 340, 350, 370, 380, 390, 400, 410, 420, 430].map((w) => [w, 780])];
const check = (sel) => s.page.evaluate((sel) => {
  const root = document.querySelector(sel); const bad = [];
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page wider than screen');
  for (const e of root.querySelectorAll('*')) { if (e.closest('.unlock-sky,.unlock-fx,svg,[aria-hidden]')) continue; const r = e.getBoundingClientRect(); if (r.width && (r.left < -0.5 || r.right > innerWidth + 0.5)) bad.push('out ' + e.className); if (e.tagName === 'BUTTON' && r.width && (r.height < 43.5 || r.width < 43.5)) bad.push(`small ${e.textContent || e.ariaLabel} ${r.width | 0}x${r.height | 0}`); }
  const lines = (e) => { const range = document.createRange(); range.selectNodeContents(e); return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size; };
  return { bad, lines: [...root.querySelectorAll('.unlock-name,.unlock-requirement,.unlock-also,.toast-text,.toast-action')].map((e) => `${e.className.split(' ')[0]}:${lines(e)}`).join(' ') };
}, sel);
await s.page.evaluate(() => { for (const a of document.getAnimations({ subtree: true })) if (a.effect?.target?.closest?.('dialog.unlock-spotlight')) { a.pause(); a.currentTime = 3500; } });
for (const [width, height] of sizes) { await s.page.setViewportSize({ width, height }); await sleep(250); console.log(scheme, 'popup', width, height, JSON.stringify(await check('dialog.unlock-spotlight'))); if (height !== 780 || width === 360) await s.page.screenshot({ path: `sw-${scheme}-popup-${width}x${height}.png` }); }
await s.page.setViewportSize({ width: 390, height: 844 }); await s.d.locator('.popup-dialog-close').click(); await sleep(700); console.log(JSON.stringify(await s.state()));
await s.page.evaluate(() => { const t = document.querySelector('.toast'); let box = t; while (box.parentElement !== document.body && !box.parentElement.matches('#root,.toast-region,[popover]')) box = box.parentElement; const c = box.cloneNode(true); c.id = 'kept'; box.after(c); });
await sleep(6500);
for (const [width, height] of sizes) { await s.page.setViewportSize({ width, height }); await sleep(250); console.log(scheme, 'toast', width, height, JSON.stringify(await check('#kept'))); if (height !== 780 || width === 360) await s.page.screenshot({ path: `sw-${scheme}-toast-${width}x${height}.png`, clip: { x: 0, y: 0, width, height: 260 } }); }
console.log(s.problems); await s.close();
