// Real taps on the second workout type's pill and its remove button, middle and edges.
// node pill-taps.mjs <port> <tag> <width> <text%,...> [account]
import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const [port, tag, widths, texts, account = 'sample-regular'] = process.argv.slice(2);
for (const w of widths.split(',')) {
  const s = await start(port, account, 'light', `${w}x844`, '100', 4000);
  const { page } = s;
  try {
    const ed = await editor(page);
    // Real taps, but without the phone's own option list, which would take the next tap.
    await page.evaluate(() => document.addEventListener('mousedown', (e) => { if (e.target.tagName === 'SELECT') e.preventDefault(); window.hit = e.target.closest('button,select')?.className ?? ''; }, true));
    await page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
    const count = () => ed.locator('.is-open .routine-day-type').count();
    const add = () => ed.locator('.is-open .routine-day-add-type').evaluate((e) => e.click());
    if (!(await ed.locator('.is-open .routine-day-extra').count())) await add();
    const x = ed.locator('.is-open .routine-day-extra').first();
    const box = () => x.evaluate((e) => { e.scrollIntoView({ block: 'center' }); const r = (n) => { const b = n.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; return { p: r(e.querySelector('select')), c: r(e.querySelector('button')), i: r(e.querySelector('.pulse-icon')) }; });
    // Who answers at each point of both boxes: how much of one belongs to the other?
    const mix = () => x.evaluate((e) => { const sel = e.querySelector('select'), btn = e.querySelector('button'); let a = 0, b = 0; const R = (n) => n.getBoundingClientRect(); const go = (n, f) => { const q = R(n); for (let X = q.left + 0.5; X < q.right; X += 2) for (let Y = q.top + 0.5; Y < q.bottom; Y += 4) f(document.elementFromPoint(X, Y)); }; go(sel, (h) => { if (h?.closest('button')) a++; }); go(btn, (h) => { if (h?.closest('button') !== btn) b++; }); return [a, b]; });
    for (const t of texts.split(',')) {
      const st = await page.addStyleTag({ content: `:root{font-size:${t}%!important}` }); await page.waitForTimeout(250);
      const n0 = await count(); const res = []; let b = await box(); const m = await mix();
      const my = (q) => (q.t + q.b) / 2;
      for (const [n, X] of [['left', b.p.l + 2], ['mid', (b.p.l + b.p.r) / 2], ['arrow-12', b.p.r - 12], ['arrow-4', b.p.r - 4], ['arrow-1', b.p.r - 1]]) {
        await page.evaluate(() => { window.hit = ''; });
        await page.touchscreen.tap(X, my(b.p)); await page.waitForTimeout(80);
        const now = await count(); const hit = await page.evaluate(() => window.hit);
        res.push(`${n}:${now !== n0 ? 'REMOVED' : hit === 'routine-day-type' ? 'ok' : `other(${hit})`}`);
        if (now !== n0) { await add(); await page.waitForTimeout(80); b = await box(); }
      }
      for (const n of ['left', 'mid', 'right', 'top', 'bottom']) {
        b = await box(); const c = b.c, mx = (c.l + c.r) / 2;
        const [X, Y] = { left: [c.l + 1.5, my(c)], mid: [mx, my(c)], right: [c.r - 1.5, my(c)], top: [mx, c.t + 1.5], bottom: [mx, c.b - 1.5] }[n];
        await page.touchscreen.tap(X, Y); await page.waitForTimeout(80);
        const now = await count(); res.push(`x-${n}:${now === n0 - 1 ? 'ok' : 'KEPT'}`);
        if (now === n0 - 1) { await add(); await page.waitForTimeout(80); }
      }
      b = await box();
      console.log(tag, w, t + '%', `gap ${(b.c.l - b.p.r).toFixed(1)}`, `cross ${(b.i.l - b.p.r).toFixed(1)} from pill`, `button ${(b.c.r - b.c.l).toFixed(0)}x${(b.c.b - b.c.t).toFixed(0)}`, `points of pill that hit the cross / of the cross that miss: ${m}`, res.join(' '));
      if (t === '100') { const y = my(b.p); await page.screenshot({ path: `fix/pill-${tag}-${w}.png`, clip: { x: 0, y: Math.max(0, y - 110), width: +w, height: 220 } }); }
      await st.evaluate((e) => e.remove());
    }
  } catch (e) { console.log(tag, w, 'ERROR', e.message.slice(0, 300)); }
  await s.close();
}
