import { launch, phone } from '/tmp/relay-review/b-browser/benchlib.mjs';
const b = await launch();
for (const a of ['sample-regular', 'sample-heavy', 'sample-regular']) {
  const p = await phone(b, 8267, a, { init: `localStorage.setItem('x',''); (() => { const m = (window.__r = {}); const f = () => { if (!m.home && document.querySelector('.next-session-actions .primary')?.checkVisibility()) m.home = Math.round(performance.now()); const d = document.querySelector('.popup-dialog[open]'); if (!m.popup && d) { m.popup = Math.round(performance.now()); m.what = d.querySelector('h2,h1')?.textContent; } requestAnimationFrame(f); }; f(); })()` });
  p.page.on('response', (r) => { if (r.url().includes('app-notices')) p.notices = [r.status(), Math.round(r.request().timing().responseEnd)]; });
  await p.page.goto(p.base); await p.page.waitForTimeout(14000);
  console.log(a, await p.page.evaluate(() => window.__r), 'app-notices', p.notices, await p.page.evaluate(async () => (await fetch('/api/app-notices')).text())); await p.context.close();
}
await b.close();
