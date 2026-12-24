// "Your split" in Settings > Training with a long split name: label on one line, name whole?
import { start } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const [port, tag] = process.argv.slice(2);
for (const w of [320, 360, 390]) {
  const s = await start(port, 'sample-edge', 'light', `${w}x844`, '100', 4000); const { page } = s;
  try {
    await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor();
    await page.locator('.settings-category-card:visible').filter({ hasText: 'Training' }).first().evaluate((e) => e.click()); await page.waitForTimeout(1200);
    for (const t of [100, 125, 150]) {
      const st = await page.addStyleTag({ content: `:root{font-size:${t}%!important}` }); await page.waitForTimeout(300);
      console.log(tag, w, t, JSON.stringify(await page.evaluate(() => { const b = [...document.querySelectorAll('.training-split-setting')].find((e) => e.offsetParent); const lines = (n) => { const q = document.createRange(); q.selectNodeContents(n); return new Set([...q.getClientRects()].map((c) => Math.round(c.top))).size; }; return { label: lines(b.querySelector('strong')), name: lines(b.querySelector('span')), text: b.querySelector('span').textContent, h: b.offsetHeight, over: b.scrollWidth - b.clientWidth }; })));
      if (t === 100) await page.screenshot({ path: `/tmp/relay-review/split-wraps/fix/your-${tag}-${w}.png` });
      await st.evaluate((e) => e.remove());
    }
  } catch (e) { console.log(tag, w, 'ERROR', e.message.split('\n')[0]); }
  await s.close();
}
