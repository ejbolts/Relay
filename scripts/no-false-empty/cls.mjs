import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port] = process.argv.slice(2);
const o = await open({ port: Number(port), account: 'sample-regular', device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context, base } = o;
await page.addInitScript(() => { window.__c = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__c += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
await context.route('**/api/**', async (r) => { await new Promise(f => setTimeout(f, 1500)); return r.continue().catch(() => {}); });
const cdp = await context.newCDPSession(page);
for (const tab of ['history', 'body', 'dashboard']) { await page.goto('about:blank'); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'indexeddb,cache_storage' }); await page.goto(`${base}/#${tab}`); await page.waitForTimeout(13000); console.log(port, tab, 'shift', (await page.evaluate(() => window.__c)).toFixed(3)); }
await o.browser.close();
