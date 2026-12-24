// node sweep.mjs port account "fail:dashboard,fail:records" warm(0/1) [device] [scheme]
// Every sentence that only fits an account with nothing in it, wherever it was visible in any frame, and each tab's card.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account, modes, warm = '0', device = '390x844', scheme = 'light'] = process.argv.slice(2);
const READS = { dashboard: /\/api\/dashboard/, exercises: /\/api\/exercises(\?|$)/, workouts: /\/api\/workouts\/snapshot/, revision: /\/api\/workouts\/revision/, records: /\/api\/personal-records/, checkins: /\/api\/body-measurements/, all: /\/api\/(?!auth\/)/ };
const I = () => {
  window.__false = {};
  const RE = /Log your first session|Set up split|Training days\s*0\b|\b0 workouts logged|Your log is empty|\b0 check-ins|first check-in will appear|No working sets logged yet|Not logged today|No exercises yet|next strength milestone|No previous session/g;
  window.__cards = [];
  const look = () => { const c = [...document.querySelectorAll('.load-problem p')].filter((x) => x.checkVisibility()).map((x) => x.textContent).join(' + ') || ([...document.querySelectorAll('.today-loading-skeleton')].some((x) => x.checkVisibility()) ? 'OUTLINE' : document.querySelector('.tracker-content') ? 'content' : 'logo'); if (c !== window.__cards.at(-1)?.[1]) window.__cards.push([Math.round(performance.now()), c]); const e = document.querySelector('.tracker-content'); const hash = location.hash.slice(1).split('/')[0] || 'dashboard'; for (const m of e?.innerText.match(RE) ?? []) (window.__false[hash] ??= {})[m.replace(/\s+/g, ' ')] ??= Math.round(performance.now()); setTimeout(look, 60); };
  look();
};
let first;
for (const mode of modes.split(',')) {
  const [what, name = 'all'] = mode.split(':'); const re = READS[name];
  const o = await open({ port: Number(port), account, device, browser: first?.browser, context: { colorScheme: scheme, serviceWorkers: 'block' } });
  first ??= o; const { page, context } = o;
  await context.addInitScript(I);
  if (warm === '1') { // until this device has saved a complete set of copies
    let busy = 0; page.on('request', () => busy++); page.on('requestfinished', () => busy--); page.on('requestfailed', () => busy--);
    await page.reload(); for (let quiet = 0, n = 0; quiet < 20 && n < 300; n++) { await page.waitForTimeout(100); quiet = busy > 0 || (await page.locator('.today-screen .pending-value, .today-loading-skeleton').count()) ? 0 : quiet + 1; }
  }
  await page.goto('about:blank');
  if (warm !== '1') { const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage' }); }
  o.problems.length = 0; const flying = new Map(); const asked = {};
  page.on('request', (r) => { const p = r.url().replace(/^.*?(\/api)/, '$1'); if (p.startsWith('/api')) { flying.set(r, p); asked[p] = (asked[p] ?? 0) + 1; } });
  const gone = (r) => flying.delete(r); page.on('requestfinished', gone); page.on('requestfailed', gone);
  await context.route('**/api/**', async (r) => {
    if (r.request().method() === 'PUT' && r.request().url().includes('active-workout')) return; // the started workout stays out of the sample
    if (r.request().method() !== 'GET' || !re.test(r.request().url())) return r.continue().catch(() => {});
    if (what === 'offline') return r.abort('internetdisconnected');
    if (what === 'hang') return;
    return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  });
  await page.goto(`http://127.0.0.1:${port}/#dashboard`, { waitUntil: 'commit' });
  if (what === 'hang') await page.waitForTimeout(13000);
  else { await page.locator('.app-tab').first().waitFor(); for (let quiet = 0, n = 0; quiet < 8 && n < 200; n++) { await page.waitForTimeout(100); quiet = flying.size ? 0 : quiet + 1; } }
  const cards = {}; const timeline = await page.evaluate(() => window.__cards);
  for (const tab of ['Home', 'Training', 'Exercises', 'Body']) {
    if (tab === 'Exercises') await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.trim() === 'Exercises' && x.checkVisibility())?.click());
    else await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), tab);
    await page.waitForTimeout(1500);
    cards[tab] = await page.evaluate(() => [...document.querySelectorAll('.load-problem')].filter((e) => e.checkVisibility()).map((e) => e.querySelector('p').textContent).join(' + ') || ([...document.querySelectorAll('.today-loading-skeleton')].some((e) => e.checkVisibility()) ? 'OUTLINE' : 'content'));
  }
  const doubled = Object.entries([...flying.values()].reduce((c, p) => ({ ...c, [p]: (c[p] ?? 0) + 1 }), {})).filter(([, n]) => n > 1).map(([p, n]) => `${n}x ${p}`);
  const found = await page.evaluate(() => window.__false);
  const toast = await page.evaluate(() => [...document.querySelectorAll('.app-toast, .toast')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s*\n\s*/g, ' ')).join('/'));
  // Start is reachable from Home, whatever is missing.
  await page.evaluate(() => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === 'Home')?.click()); await page.waitForTimeout(700);
  await page.evaluate(() => [...document.querySelectorAll('.next-session-actions button')].at(-1)?.click()); await page.waitForTimeout(2500);
  const started = await page.evaluate(() => location.hash);
  console.log(`${port} ${mode} w${warm} | ${Object.entries(cards).map(([t, c]) => `${t}: ${c}`).join(' | ')} | false: ${JSON.stringify(found)} | doubled: ${doubled.join(' ') || 'none'} | toast: ${toast || '-'} | start: ${started} | opening: ${timeline.map(([t, c]) => `${(t / 1000).toFixed(1)}s ${c}`).join(' > ')} | errors: ${o.problems.filter((p) => !/Failed to load resource|ERR_/.test(p)).join(' ; ') || 'none'}`);
  await context.close();
}
await first.browser.close();
