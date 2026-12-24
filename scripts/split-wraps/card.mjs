// Does anything drop to its own row? First day's place, card heights, muscles above the divider.
// node card.mjs <port> <tag> <widths> <texts> [account]
import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const [port, tag, widths, texts, account = 'sample-regular'] = process.argv.slice(2);
for (const w of widths.split(',')) {
  const s = await start(port, account, 'light', `${w}x844`, '100', 5000);
  const { page } = s;
  try {
    const ed = await editor(page);
    if (process.env.CSS) await page.addStyleTag({ path: process.env.CSS });
    await page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
    for (const t of texts.split(',')) {
      const st = await page.addStyleTag({ content: `:root{font-size:${t}%!important}` });
      await page.waitForTimeout(500);
      const r = await ed.evaluate((d) => {
        const R = (n) => n.getBoundingClientRect();
        const cards = [...d.querySelectorAll('.is-open .routine-exercise-card')];
        const top = R(d.querySelector('.routine-editor')).top;
        const same = (a, b) => Math.abs((R(a).top + R(a).bottom) / 2 - (R(b).top + R(b).bottom) / 2) < 12;
        const vol = d.querySelector('.split-volume');
        const names = [...vol.querySelectorAll('.split-volume-name')];
        return {
          firstDay: Math.round(R(d.querySelector('.routine-day')).top - top),
          vol: Math.round(R(vol).height),
          volTwoLines: names.filter((n) => { const q = document.createRange(); q.selectNodeContents(n); return new Set([...q.getClientRects()].map((c) => Math.round(c.top))).size > 1; }).map((n) => n.textContent),
          cards: cards.length,
          openDay: Math.round(R(d.querySelector('.routine-day.is-open')).height),
          stepperDropped: cards.filter((c) => { const a = c.querySelector('.routine-rep-range'), b = c.querySelector('.routine-stepper'); return a && b && !same(a, b); }).length,
          actionsDropped: cards.filter((c) => { const a = c.querySelector('.routine-exercise-actions'), b = c.querySelector('.routine-exercise-detail small'); return a && b && R(a).top >= R(b).bottom - 4; }).length,
          musclesAboveDivider: Math.min(...cards.map((c) => { const m = c.querySelector('.routine-exercise-detail small'), p = c.querySelector('.routine-exercise-plan'); if (!m || !p) return 99; const q = document.createRange(); q.selectNodeContents(m); return Math.round(R(p).top - q.getBoundingClientRect().bottom); })),
          overflow: d.querySelector('.routine-editor').scrollWidth - d.querySelector('.routine-editor').clientWidth,
        };
      });
      console.log(tag, w, t + '%', JSON.stringify(r));
      if (process.env.SHOT && t === texts.split(',')[0]) await page.screenshot({ path: `fix/${process.env.SHOT}-${tag}-${w}.png` });
      await st.evaluate((e) => e.remove());
    }
  } catch (e) { console.log(tag, w, 'ERROR', e.message.split('\n')[0]); }
  await s.close();
}
