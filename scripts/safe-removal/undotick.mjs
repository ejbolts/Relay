// The exact failing order: pair, ticks, remove, hold the toast, tick the partner, Undo.
import { go, logger, cards, draft, brief, menu, press, tick, group, clearDialogs, holdToast } from './lib.mjs';
import { reset } from './reset.mjs';
const port = +process.argv[2];
for (const mode of ['atomic', 'atomic', 'atomic', 'two steps', 'two steps', 'two steps']) {
  await reset(port, 'sample-regular');
  const r = await go({ port }); const { page } = r;
  await logger(page); await group(page, 0, [0]); await tick(page, 0, 0); await tick(page, 0, 1); await clearDialogs(page, 300);
  await page.evaluate(() => {
    const t0 = performance.now(); const at = () => Math.round(performance.now() - t0); window.__log = [];
    let seen = false; new MutationObserver(() => { const now = !!document.querySelector('.toast'); if (now !== seen) { seen = now; window.__log.push(`${at()} toast ${now ? 'in' : 'out'}`); } }).observe(document.body, { childList: true, subtree: true });
    const click = HTMLElement.prototype.click; HTMLElement.prototype.click = function () { window.__log.push(`${at()} click "${(this.textContent || this.ariaLabel || '').slice(0, 14)}" ${this.isConnected ? 'attached' : 'DETACHED'}`); return click.call(this); };
  });
  await menu(page, 0, 'Remove exercise'); await press(page, page.locator('dialog[open] button', { hasText: /^Remove$/ }));
  await holdToast(page); await page.waitForTimeout(700); await tick(page, 0, 0);
  const undo = page.locator('.toast button', { hasText: 'Undo' }); let how;
  if (mode === 'atomic') how = await page.evaluate(() => { const b = [...document.querySelectorAll('.toast button')].find((x) => x.textContent === 'Undo'); if (!b) return 'toast gone'; b.click(); return 'clicked'; });
  else how = (await undo.count()) ? (await press(page, undo), 'pressed') : 'toast gone';
  await page.waitForTimeout(2000);
  console.log(mode, how, 'cards', await cards(page).count(), brief(await draft(page)).slice(0, 2)); console.log('   ', (await page.evaluate(() => window.__log)).slice(-7).join(' ; '), r.problems);
  await r.close();
}
