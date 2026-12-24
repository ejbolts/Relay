// The server takes every read and answers none (real connections); then it recovers for new requests.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, label] = process.argv.slice(2);
const ctl = async (p) => (await fetch(`http://127.0.0.1:${port}${p}`)).text();
await ctl('/__hold?on=0');
const o = await open({ port: Number(port), account: 'sample-regular', device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context, base } = o;
await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'indexeddb,cache_storage,local_storage' });
const card = () => page.evaluate(() => ([...document.querySelectorAll('.load-problem')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s*\n\s*/g, ' | ')).join(' ; ') || (document.querySelector('.today-loading-skeleton')?.checkVisibility() ? 'outline' : 'no card')));
// Hold only once the page's own files are in, so those are not what waits.
let on = false; await context.route('**/api/**', async (r) => { if (!on) { on = true; await ctl('/__hold?on=1'); } r.continue().catch(() => {}); });
await page.goto(`${base}/#dashboard`, { waitUntil: 'commit' });
await page.locator('.load-problem button').first().waitFor({ timeout: 90000 }); console.log(label, 'card:', await card(), '| server holds', await ctl('/__stats'));
// The hung requests stay hung: only new ones are answered.
const free = async () => ctl('/__hold?on=0&keep=1'); await free();
const t = Date.now(); await page.evaluate(() => [...document.querySelectorAll('.load-problem button')].find((e) => e.checkVisibility()).click());
for (let i = 0; i < 40 && (await card()) !== 'no card'; i++) await page.waitForTimeout(500);
console.log(label, `after Try again, ${((Date.now() - t) / 1000).toFixed(1)} s:`, await card(), '| still hung', await ctl('/__stats'));
await o.browser.close();
