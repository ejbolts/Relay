import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account, reset] = process.argv.slice(2);
const o = await open({ port: Number(port), account, device: '390x844', context: { serviceWorkers: 'block' } }); const { page } = o;
await page.context().route('**/api/**', async (r) => { await new Promise((d) => setTimeout(d, 1500)); await r.continue().catch(() => {}); }); await page.goto('about:blank'); await page.goto('http://127.0.0.1:' + port + '/#' + (process.argv[5] ?? 'history'), { waitUntil: 'commit' }); await page.waitForTimeout(20000);
console.log(port, account, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('dialog[open], [role=dialog]')].filter((d) => d.checkVisibility()).map((d) => d.className + ': ' + d.innerText.replace(/\s+/g, ' ').slice(0, 140)))));
console.log(port, 'notices', JSON.stringify(await page.evaluate(() => fetch('/api/app-notices').then((r) => r.json()))));
await o.close();
