import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account, name] = process.argv.slice(2);
const READS = { exercises: /\/api\/exercises(\?|$)/, records: /\/api\/personal-records/, checkins: /\/api\/body-measurements/, workouts: /\/api\/workouts\/snapshot/, none: /nothing/ };
const o = await open({ port: Number(port), account, device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context } = o;
await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage' });
await context.route('**/api/**', (r) => READS[name].test(r.request().url()) ? r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : r.continue().catch(() => {}));
let t0 = Date.now(); const at = () => ((Date.now() - t0) / 1000).toFixed(2);
page.on('request', (r) => { const u = r.url(); if (/\/api\/(dashboard|exercises|personal|body-meas|workouts)/.test(u)) { r.__t = at(); } });
page.on('requestfinished', (r) => { if (r.__t) console.log(r.__t, '->', at(), r.url().replace(/^.*?\/api/, '').slice(0, 80)); }); page.on('requestfailed', (r) => { if (r.__t) console.log(r.__t, 'x>', at(), r.url().replace(/^.*?\/api/, '').slice(0, 80)); });
t0 = Date.now(); await page.goto(`http://127.0.0.1:${port}/#dashboard`, { waitUntil: 'commit' });
for (let i = 0, last = ''; i < 130; i++) { await page.waitForTimeout(100); const s = await page.evaluate(() => `toast ${[...document.querySelectorAll('.app-toast, .toast')].map((x) => x.innerText.replace(/\s+/g, ' '))} skel ${document.querySelectorAll('.today-loading-skeleton').length} pending ${document.querySelectorAll('.today-screen .pending-value').length} card ${[...document.querySelectorAll('.load-problem p')].map((x) => x.textContent)}`).catch(() => ''); if (s !== last) console.log(at(), (last = s)); }
await o.close();
