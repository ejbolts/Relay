// The server takes every read and answers none (real connections); then it recovers for new requests.
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process';
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, label] = process.argv.slice(2);
const ctl = async (p) => (await fetch(`http://127.0.0.1:${Number(port) + 100}${p}`)).text();
await ctl('/__hold?on=0');
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
const spki = execSync("openssl x509 -in /tmp/relay-review/no-false-empty/h2cert/c.pem -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64").toString().trim();
const browser = await chromium.launch({ args: [`--ignore-certificate-errors-spki-list=${spki}`] });
const o = await open({ browser, port: 8269, account: 'sample-regular', device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context } = o; const base = `https://127.0.0.1:${port}`;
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
await browser.close();
