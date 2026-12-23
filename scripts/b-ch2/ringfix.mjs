// Rings and dots at rest, side by side, old and new: node rings.mjs account widths schemes reduce
import { launch, phone, shut } from './common.mjs';
const [account, widths, scheme = 'light', reduce = '0', tab = ''] = process.argv.slice(2);
const b = await launch();
for (const w of widths.split(',')) for (const [port, tag] of [[8284, 'fix']]) {
  const [width, height] = w.split('x').map(Number);
  const p = await phone(b, port, account, { contextExtra: { viewport: { width, height }, screen: { width, height }, colorScheme: scheme, reducedMotion: reduce === '1' ? 'reduce' : 'no-preference' } }); const { page } = p;
  await page.goto(p.base + '/'); await page.waitForSelector('.next-session h2, .live-session', { timeout: 60000 }); console.log((await shut(page, 6000)).join(' / '));
  if (tab) { await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), tab); await page.waitForTimeout(3000); }
  await page.addStyleTag({ content: 'dialog,.popup-dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
  await page.addStyleTag({ content: '@keyframes calendar-today-ring-ripple{0%,100%{transform:scale(var(--rx),var(--ry));opacity:.9}70%,80%{transform:none;opacity:0}90%{transform:scale(var(--rx),var(--ry));opacity:0}} @keyframes pulse-live{0%{transform:scale(.36);opacity:.55}70%,100%{transform:none;opacity:0}} .app-tab-start .live-dot::before,.presence-dot.workout::before{opacity:0}' });
  await page.evaluate(() => document.querySelectorAll('.calendar-today-ripple').forEach((r) => { const e = r.parentElement; r.style.setProperty('--rx', e.offsetWidth / (e.offsetWidth + 14)); r.style.setProperty('--ry', e.offsetHeight / (e.offsetHeight + 14)); }));
  const sels = { ring: '.calendar-today-ring, .calendar-day.today', dot: '.presence-dot.workout', live: '.app-tab-start .live-dot' };
  const times = reduce === '1' ? [-1] : [0, 60, 300, 700, 1200];
  for (const t of times) {
    if (t >= 0) await page.evaluate((t) => document.getAnimations().forEach((a) => { if (/ripple|pulse|blink/.test(a.animationName ?? '')) { a.pause(); a.currentTime = t; } else if (a.effect?.getTiming().iterations !== Infinity) a.finish(); }), t);
    for (const [k, s] of Object.entries(sels)) {
      const q = await page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((e) => e.checkVisibility()); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); return true; }, s);
      if (!q) { if (t === times[0]) console.log(w, tag, k, 'not on screen'); continue; }
      await page.waitForTimeout(250);
      const r = await page.evaluate(([s, k]) => { const e = [...document.querySelectorAll(s)].find((e) => e.checkVisibility()); const b = e.getBoundingClientRect(); const m = k === 'ring' ? 14 : 16; return { x: Math.max(0, b.x - m), y: b.y - m, width: b.width + 2 * m, height: b.height + 2 * m, w: b.width, h: b.height }; }, [s, k]);
      if (t === times[0]) console.log(w, tag, k, r.w.toFixed(1), r.h.toFixed(1));
      const { w: _w, h: _h, ...clip } = r;
      await page.screenshot({ path: `shots/rd-${k}-${tab}${width}-${scheme}-r${reduce}-t${t}-${tag}.png`, clip });
    }
  }
  await p.context.close();
}
await b.close();
