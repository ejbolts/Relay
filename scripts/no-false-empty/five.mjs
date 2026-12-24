// node five.mjs port account mode names out all(0/1) settleMs : text of every tab once quiet, several texts per tab over time
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import fs from 'node:fs';
const [port, account, mode, names, out, layoutAll = '0', settle='1200', device='390x844'] = process.argv.slice(2);
let first; const res = {};
for (const name of names.split(',')) {
  const o = await open({ port: Number(port), account, device, browser: first?.browser, context: { serviceWorkers: 'block' } }); first ??= o;
  const { page, context, base } = o;
  if (layoutAll === '1') { const l = await (await context.request.get(`${base}/api/home-layout`)).json(); const next = { ...l, hidden: [] }; delete next.updated_at; await context.request.put(`${base}/api/home-layout`, { data: next }); }
  await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'indexeddb,cache_storage' });
  const held = name.split('+'); const flying = new Set();
  page.on('request', r => { if (/\/api\//.test(r.url()) && !held.includes(new URL(r.url()).pathname)) flying.add(r); }); for (const e of ['requestfinished', 'requestfailed']) page.on(e, r => flying.delete(r));
  await context.route('**/api/**', async (r) => { const u = new URL(r.request().url()).pathname;
    if (r.request().method() === 'PUT' && u.includes('active-workout')) return;
    if (r.request().method() !== 'GET' || !held.includes(u)) return r.continue().catch(() => {});
    if (mode === 'hang') return; return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }); });
  await page.addInitScript(() => { window.__t = {}; const look = () => { const tab = location.hash.slice(1).split('/')[0] || 'dashboard'; for (const e of document.querySelectorAll('.tracker-content')) for (const s of e.innerText.split('\n')) if (s.trim()) (window.__t[tab] ??= {})[s.trim()] ??= Math.round(performance.now()); setTimeout(look, 40); }; look(); });
  const quiet = async () => { for (let q = 0, n = 0; q < Number(settle) / 100 && n < 200; n++) { await page.waitForTimeout(100); q = flying.size ? 0 : q + 1; } };
  await page.goto(`${base}/#dashboard`, { waitUntil: 'commit' }); await page.locator('.app-tab').first().waitFor(); await quiet();
  if (mode === 'hang') await page.waitForTimeout(300);
  const texts = {};
  const grab = () => page.evaluate(() => [...document.querySelectorAll('.tracker-content, dialog[open]')].filter(e => e.checkVisibility()).map(e => e.innerText).join('\n').split('\n').map(s => s.trim()).filter(Boolean));
  for (const tab of ['Home', 'Training', 'Exercises', 'Body', 'Social', 'You']) {
    if (tab === 'Exercises') await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.trim() === 'Exercises' && x.checkVisibility())?.click());
    else if (tab === 'You') await page.evaluate(() => { location.hash = '#profile'; });
    else await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), tab);
    await page.waitForTimeout(700); await quiet(); texts[tab] = await grab();
  }
  res[name] = { texts, ever: await page.evaluate(() => window.__t), problems: o.problems.filter(p => !/Failed to load/.test(p)) }; console.error(port, mode, name); await context.close();
}
fs.writeFileSync(out, JSON.stringify(res)); await first.browser.close();
