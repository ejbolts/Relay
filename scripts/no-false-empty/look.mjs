// cards and outlines at odd sizes. node look.mjs port
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port] = process.argv.slice(2); let first;
for (const [device, zoom, scheme] of [['320x568', 1, 'light'], ['440x956', 1, 'light'], ['390x844', 2, 'light'], ['320x568', 2, 'dark']]) {
  const o = await open({ port: Number(port), account: 'sample-regular', device, browser: first?.browser, context: { serviceWorkers: 'block', colorScheme: scheme } }); first ??= o; const { page, context, base } = o;
  await page.addInitScript((z) => { if (z > 1) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${z * 100}%`; }); }, zoom);
  await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'indexeddb,cache_storage' });
  await context.route('**/api/**', async (r) => { const u = r.request().url(); if (r.request().method() === 'GET' && /dashboard|snapshot|exercises(\?|$)|personal-records|body-measurements|revision/.test(u)) return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }); return r.continue().catch(() => {}); });
  for (const [tab, hash] of [['home', 'dashboard'], ['training', 'history'], ['body', 'body']]) { await page.goto('about:blank'); await page.goto(`${base}/#${hash}`); await page.locator('.load-problem').first().waitFor({ timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1200); await page.screenshot({ path: `look-${tab}-${device}-${zoom}.png` });
    console.log(device, zoom, tab, 'sideways', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)); }
  await context.close();
}
await first.browser.close();
