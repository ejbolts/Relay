import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account='sample-regular'] = process.argv.slice(2);
const o = await open({ port: Number(port), account, device: '390x844', context: { serviceWorkers: 'block' } }); const { page } = o;
const seen = {}; let tab='open';
page.on('request', r => { const p = r.url().replace(/^.*?(\/api)/, '$1').replace(/\?.*/, ''); if (p.startsWith('/api')) (seen[p] ??= new Set()).add(tab); });
await page.goto('about:blank'); await page.goto(`${o.base}/#dashboard`); await page.waitForTimeout(6000);
const tabs = await page.evaluate(() => [...document.querySelectorAll('.app-tab')].map(e => e.innerText.trim()));
console.log('tabs', tabs);
for (const t of tabs) { tab = t; await page.evaluate(n => [...document.querySelectorAll('.app-tab')].find(x => x.innerText.trim() === n)?.click(), t); await page.waitForTimeout(2500); }
for (const [p, s] of Object.entries(seen)) console.log(p, [...s].join(','));
await o.close();
