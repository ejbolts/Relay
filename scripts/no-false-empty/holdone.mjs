// hold (never answer) or fail one endpoint at a time from a cleared device; dump the visible text of every tab after settle; diff against normal.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import fs from 'node:fs';
const [port, account, mode, names, out, layoutAll = '0', wait='3500'] = process.argv.slice(2);
const list = names.split(',');
let first; const res = {};
for (const name of list) {
  const o = await open({ port: Number(port), account, device: '390x844', browser: first?.browser, context: { serviceWorkers: 'block' } }); first ??= o;
  const { page, context, base } = o;
  if (layoutAll === '1') { const l = await (await context.request.get(`${base}/api/home-layout`)).json(); const next = { ...l, hidden: [] }; delete next.updated_at; const a = await context.request.put(`${base}/api/home-layout`, { data: next }); if (!a.ok()) console.log('layout', a.status(), (await a.text()).slice(0, 300)); }
  await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'indexeddb,local_storage,cache_storage' });
  await context.route('**/api/**', async (r) => { const u = new URL(r.request().url()).pathname;
    if (r.request().method() === 'PUT' && u.includes('active-workout')) return;
    if (name === 'none' || r.request().method() !== 'GET' || u !== name) return r.continue().catch(() => {});
    if (mode === 'hang') return; return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }); });
  await page.goto(`${base}/#dashboard`, { waitUntil: 'commit' }); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(Number(wait));
  const texts = {};
  const grab = () => page.evaluate(() => { const v = [...document.querySelectorAll('.tracker-content, dialog[open]')].filter(e => e.checkVisibility()).map(e => e.innerText).join('\n'); return v.split('\n').map(s => s.trim()).filter(Boolean); });
  for (const tab of ['Home', 'Training', 'Exercises', 'Body', 'Social', 'You']) {
    if (tab === 'Exercises') await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.trim() === 'Exercises' && x.checkVisibility())?.click());
    else if (tab === 'You') await page.evaluate(() => { location.hash = '#profile'; });
    else await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), tab);
    await page.waitForTimeout(1800); texts[tab] = await grab();
  }
  res[name] = texts; console.error(port, mode, name); await context.close();
}
fs.writeFileSync(out, JSON.stringify(res)); await first.browser.close();
