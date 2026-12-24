// Search field with the keyboard open, at large text: how many letters fit. node kb2.mjs port outPrefix
import { logger } from '/tmp/relay-review/rev-picker/lib.mjs';
const [port, out] = process.argv.slice(2); const s = await logger(port, 'sample-regular', '360x780'); const { page } = s; await s.openPicker();
for (const [w, h] of [[360, 780], [320, 568]]) for (const t of [100, 130, 200]) {
  await page.setViewportSize({ width: w, height: h }); await page.evaluate((t) => { document.documentElement.style.setProperty('font-size', `${t}%`, 'important'); }, t); await page.waitForTimeout(400);
  await page.locator('.exercise-search').focus(); await page.setViewportSize({ width: w, height: h - (h < 600 ? 230 : 320) }); await page.waitForTimeout(700);
  const r = await page.evaluate(() => { const i = document.querySelector('.exercise-search'), c = getComputedStyle(i); const x = document.createElement('canvas').getContext('2d'); x.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; const room = i.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); const box = (q) => { const b = document.querySelector(`.exercise-picker ${q}`).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); }; const d = document.querySelector('.exercise-picker'); return { on: d.classList.contains('keyboard-visible'), room: Math.round(room), letters: +(room / x.measureText('e').width).toFixed(1), input: box('.exercise-search'), plus: box('.create-exercise-trigger'), close: box('.popup-dialog-close'), sideways: d.scrollWidth - d.clientWidth }; });
  console.log(port, `${w}x${h}`, `${t}%`, JSON.stringify(r)); await page.screenshot({ path: `${out}-${w}-${t}.png` }); await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
}
console.log('problems', s.problems.length); await s.close();
