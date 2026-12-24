// Layout shift of Training and Body on a slow server (every answer held for `delay` ms). node cls2.mjs ports account delay rounds [device]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [ports, account, delay, rounds, device = '390x844', tabs = 'Training,Body'] = process.argv.slice(2); const D = Number(delay);
const I = () => { window.__s = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__s.push([+e.value.toFixed(4), Math.round(e.startTime), e.sources.slice(0, 2).map((x) => { const el = x.node?.nodeType === 1 ? x.node : x.node?.parentElement; return `${(el?.className || el?.tagName || '?').toString().slice(0, 30)}:${Math.round(x.previousRect.y)}>${Math.round(x.currentRect.y)}`; }).join(' ')]); }).observe({ type: 'layout-shift', buffered: true }); };
let first; const sums = {};
for (let n = 0; n < Number(rounds); n++) for (const port of ports.split(',')) for (const how of (process.argv[8] ?? 'loaded').split(',')) for (const tab of tabs.split(',')) {
  const o = await open({ port: Number(port), account, device, browser: first?.browser, context: { serviceWorkers: 'block' } }); first ??= o; const { page, context } = o;
  await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage' });
  await context.addInitScript(I);
  await context.route('**/api/**', async (r) => { if (!/auth|app-notices|health/.test(r.request().url())) await new Promise((x) => setTimeout(x, D)); return r.continue().catch(() => {}); });
  await page.goto(`http://127.0.0.1:${port}/#${how !== 'direct' ? 'dashboard' : tab === 'Body' ? 'body' : 'history'}`, { waitUntil: 'commit' });
  if (how === 'loaded') { await page.waitForFunction(() => document.querySelector('.next-session-actions') && !document.querySelector('.today-screen .pending-value'), null, { timeout: 60000 }); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__s.length = 0; }); await page.evaluate((t) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === t).click(), tab); }
  if (how === 'tap') { await page.locator('.next-session-actions').waitFor({ timeout: 40000 }); await page.waitForTimeout(600); // past the 500 ms that a tap excuses, the data is still coming
    await page.evaluate(() => { window.__s.length = 0; }); await page.evaluate((t) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === t).click(), tab); }
  await page.waitForTimeout((how === 'loaded' ? D : 4 * D) + 6000);
  const v = await page.evaluate(() => window.__s); const sum = +v.reduce((a, x) => a + x[0], 0).toFixed(3); (sums[`${port} ${tab} ${how}`] ??= []).push(sum);
  if (!n) console.log(port, tab, how, sum, JSON.stringify(v.sort((a, b) => b[0] - a[0]).slice(0, 3)));
  await context.close();
}
console.log(JSON.stringify(sums)); await first.browser.close();
