// Layout shift per screen. node cls.mjs ports account rounds [lat] [tabs]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [ports, account, rounds, lat = '80', tabs = 'history,body'] = process.argv.slice(2);
const I = () => { window.__s = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__s.push({ v: +e.value.toFixed(3), i: e.hadRecentInput, t: Math.round(e.startTime), n: e.sources.map((x) => { const el = x.node?.nodeType === 1 ? x.node : x.node?.parentElement; return `${el?.className?.toString().split(' ').slice(0, 2).join('.')}:${Math.round(x.previousRect.y)}>${Math.round(x.currentRect.y)}`; }).slice(0, 2) }); }).observe({ type: 'layout-shift', buffered: true }); };
const s = [];
for (const port of ports.split(',')) {
  const o = await open({ port: Number(port), account, context: { serviceWorkers: 'block' } });
  await o.context.addInitScript(I); await o.page.waitForTimeout(5000);
  const cdp = await o.context.newCDPSession(o.page); await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: Number(lat), downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
  s.push({ port, cdp, ...o, rows: {} });
}
for (let n = 0; n < Number(rounds); n++) for (const tab of tabs.split(',')) for (const kind of ['cold', 'warm', 'tap']) for (const o of s) {
  const home = `http://127.0.0.1:${o.port}/#${kind === 'tap' ? 'dashboard' : tab}`;
  await o.page.goto('about:blank');
  if (kind === 'cold') await o.cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${o.port}`, storageTypes: 'indexeddb,local_storage,cache_storage' });
  await o.page.goto(home); await o.page.waitForTimeout(5500);
  if (kind === 'tap') { await o.page.evaluate(() => { window.__s.length = 0; }); await o.page.locator('.app-tab', { hasText: tab === 'body' ? 'Body' : 'Training' }).click(); await o.page.waitForTimeout(3000); }
  const v = await o.page.evaluate(() => window.__s);
  const sum = +v.filter((x) => kind === 'tap' || !x.i).reduce((a, x) => a + x.v, 0).toFixed(3);
  (o.rows[`${tab} ${kind}`] ??= []).push(sum);
  if (!n) console.log(o.port, tab, kind, sum, v.sort((a, b) => b.v - a.v).slice(0, 2).map((x) => `${x.v}@${x.t} ${x.n.join(' ')}`).join(' ; '));
}
for (const o of s) { console.log(o.port, JSON.stringify(o.rows)); await o.close(); }
