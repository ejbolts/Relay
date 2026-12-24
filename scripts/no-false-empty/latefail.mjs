// The workouts read fails late, while Body (which does not use it) is open.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account] = process.argv.slice(2);
const o = await open({ port: Number(port), account, device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context } = o; o.problems.length = 0;
await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage' });
await context.route(/\/api\/workouts\/snapshot/, async (r) => { await new Promise((d) => setTimeout(d, 6000)); await r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }).catch(() => {}); });
await page.goto(`http://127.0.0.1:${port}/#dashboard`, { waitUntil: 'commit' }); await page.locator('.app-tab').first().waitFor();
const go = (t) => page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n).click(), t);
const see = () => page.evaluate(() => { const v = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility()); return `card "${v('.load-problem p').map((e) => e.textContent)}" outline ${v('.today-loading-skeleton').length} toast "${v('.app-toast, .toast').map((e) => e.innerText.replace(/\s+/g, ' '))}"`; });
await page.waitForTimeout(1500); await go('Body'); const t0 = Date.now(); let last = '';
while (Date.now() - t0 < 14000) { const s = await see(); if (s !== last) { last = s; console.log(port, 'Body', ((Date.now() - t0) / 1000).toFixed(1), s); } await page.waitForTimeout(100); }
for (const t of ['Training', 'Home', 'Body']) { await go(t); await page.waitForTimeout(1500); console.log(port, t, await see()); }
console.log('errors', o.problems.filter((p) => !/Failed to load resource/.test(p)).join(' ; ') || 'none'); await o.close();
