import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag, device = '390x844', scheme = 'light', out = 'shots'] = process.argv.slice(2);
let first;
for (const [name, hash, hold] of [['training-loading', 'history', /\/api\/(?!auth)/], ['body-loading', 'body', /\/api\/(?!auth)/], ['training-cardio', 'history', /\/api\/cardio/]]) {
  const o = await open({ port: Number(port), device, browser: first?.browser, context: { serviceWorkers: 'block', colorScheme: scheme } }); first ??= o; const { page, context } = o;
  await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage' });
  await context.route('**/api/**', (r) => (hold.test(r.request().url()) ? undefined : r.continue().catch(() => {})));
  await page.goto(`http://127.0.0.1:${port}/#${hash}`, { waitUntil: 'commit' });
  if (name.endsWith('loading')) { await page.locator('.app-tab').first().waitFor(); await page.locator('.today-loading-skeleton:visible').first().waitFor(); await page.waitForTimeout(700); } else { await page.locator('.history-calendar-panel').first().waitFor({ timeout: 30000 }); await page.waitForTimeout(700); }
  await page.screenshot({ path: `${out}/${name}-${tag}-${device}${scheme === 'dark' ? '-dark' : ''}.png` }); await context.close();
}
await first.browser.close();
