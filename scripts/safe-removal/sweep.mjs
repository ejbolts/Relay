// The question and the toast: words cut off, title lines, at 100% and 200% text, for the longest names.
import { go, logger, cards, clearDialogs } from './lib.mjs';
const [port, account = 'sample-edge'] = process.argv.slice(2);
const r = await go({ port: +port, account }); const { page } = r;
await logger(page); await page.waitForTimeout(800);
const names = await page.evaluate(() => [...document.querySelectorAll('.live-workout-sheet .movement-card')].map((c) => c.querySelector('.movement-history-link')?.textContent ?? ''));
const n = names.reduce((best, name, i) => (name.length > names[best].length ? i : best), 0);
console.log('longest', names[n].length, names[n]);
const card = cards(page).nth(n);
if (!(await card.locator('.row-complete-button[aria-pressed="true"]').count())) await card.locator('.row-complete-button').first().evaluate((e) => e.click());
const ask = () => page.evaluate(async (i) => { const c = document.querySelectorAll('.live-workout-sheet .movement-card')[i]; c.querySelector('.movement-overflow summary').click(); await new Promise((d) => setTimeout(d, 400)); [...c.querySelectorAll('.movement-overflow button')].find((b) => /Remove exercise/.test(b.textContent)).click(); await new Promise((d) => setTimeout(d, 700)); return !!document.querySelector('dialog.remove-exercise-dialog[open]'); }, n);
const box = () => page.evaluate(() => {
  const at = (e) => { const b = e.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}x${Math.round(b.height)}`; };
  const d = document.querySelector('dialog.remove-exercise-dialog[open]'); const t = document.querySelector('.toast');
  const off = [...document.querySelectorAll('dialog.remove-exercise-dialog[open], dialog.remove-exercise-dialog[open] *, .toast, .toast *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.left < -0.5 || b.right > innerWidth + 0.5); }).map((e) => e.className || e.tagName);
  const h = d?.querySelector('h2'); const p = d?.querySelector('p'); const q = t?.querySelector('.toast-text p');
  return d ? { dialog: at(d), title: at(h), cut: h.scrollHeight > h.clientHeight + 1, close: at(d.querySelector('.popup-dialog-close')), message: at(p), scrolls: d.scrollHeight > d.clientHeight + 1, footer: at(d.querySelector('footer')), off: off.slice(0, 3), side: document.scrollingElement.scrollWidth - innerWidth } : t ? { toast: at(t), text: q.textContent, cut: q.scrollHeight > q.clientHeight + 1, off: off.slice(0, 3) } : 'nothing';
});
const sizes = [[320, 568], [344, 882], [360, 780], [375, 667], [390, 844], [412, 915], [440, 956], [690, 829], [1440, 900]];
for (const zoom of [100, 130, 200]) {
  await page.evaluate((z) => { document.documentElement.style.fontSize = z === 100 ? '' : `${z}%`; }, zoom); await page.waitForTimeout(200);
  await page.setViewportSize({ width: 390, height: 844 });
  console.log('==', zoom, '% ask', await ask());
  for (const [w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); console.log(w, JSON.stringify(await box())); if ([320, 375, 390].includes(w)) await page.screenshot({ path: `q-${zoom}-${w}.png` }); }
  await page.locator('dialog.remove-exercise-dialog button', { hasText: /^Remove$/ }).evaluate((e) => e.click());
  await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('.toast-close')?.focus({ preventScroll: true }));
  for (const [w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(120); console.log(w, JSON.stringify(await box())); if ([320, 390].includes(w)) await page.screenshot({ path: `t-${zoom}-${w}.png` }); }
  await page.evaluate(() => [...document.querySelectorAll('.toast button')].find((b) => b.textContent === 'Undo')?.click()); await page.waitForTimeout(700);
}
console.log('problems', r.problems.slice(0, 4)); await r.close();
