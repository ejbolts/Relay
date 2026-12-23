// What each tab says while reads fail or hang.
// node states.mjs port account what[:read[,read]] warm(0/1) [device] [scheme] [out-prefix]    what = fail | hang | offline
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account, mode, warm = '0', device = '390x844', scheme = 'light', out = ''] = process.argv.slice(2);
const [what, list = 'all'] = mode.split(':');
const READS = { dashboard: /\/api\/dashboard/, exercises: /\/api\/exercises(\?|$)/, workouts: /\/api\/workouts\/snapshot/, revision: /\/api\/workouts\/revision/, records: /\/api\/personal-records/, checkins: /\/api\/body-measurements/, all: /\/api\/(?!auth\/)/ };
const hit = list.split(',').map((n) => READS[n]);
const o = await open({ port: Number(port), account, device, context: { colorScheme: scheme, serviceWorkers: 'block' } }).catch((e) => { console.log(String(e)); process.exit(1); });
const { page, context } = o;
if (warm === '1') await page.waitForTimeout(6000);
await page.goto('about:blank');
if (warm !== '1') { // forget everything this browser saved
  const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage,service_workers' });
}
o.problems.length = 0;
const asked = {}; let failing = true;
await context.route('**/api/**', async (r) => {
  const u = r.request().url(); const p = new URL(u).pathname;
  asked[p] = (asked[p] ?? 0) + 1;
  if (!failing || r.request().method() !== 'GET' || !hit.some((h) => h.test(u))) return r.continue();
  if (what === 'offline') return r.abort('internetdisconnected');
  if (what === 'hang') return; // never answers
  return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"message":"Request failed (500)"}}' });
});
await page.goto(`http://127.0.0.1:${port}/#dashboard`, { waitUntil: 'commit' });
const say = async (t) => { const s = await page.evaluate(() => { return { skel: [...document.querySelectorAll('.today-loading-skeleton')].some((e) => e.checkVisibility()), toast: [...document.querySelectorAll('.app-toast, .toast')].filter((e) => e.checkVisibility()).map((e) => e.innerText).join('/').slice(0, 80).replace(/\s*\n\s*/g, ' | '), text: (document.querySelector('.tracker-content') ?? document.body).innerText.replace(/\s*\n\s*/g, ' | ').slice(0, 1100) }; }); console.log(`[${mode} warm${warm} ${account}] ${t}: skeleton=${s.skel} toast=${s.toast} :: ${s.text}`); };
const shot = (n) => page.screenshot({ path: `${out || 'shots/'}${mode.replace(/[:,]/g, '-')}-${port}-${account}-w${warm}-${n}-${device}-${scheme}.png` });
const waits = what === 'hang' ? [3000, 9500] : [4000];
for (const [i, t] of waits.entries()) { await page.waitForTimeout(t); await say('home ' + (i ? 'late' : 'first')); await shot('home' + i); }
for (const tab of ['Training', 'Exercises', 'Body']) {
  if (tab === 'Exercises') await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.trim() === 'Exercises' && x.checkVisibility())?.click());
  else await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), tab);
  await page.waitForTimeout(1500); await say(tab); await shot(tab);
}
console.log('asked', JSON.stringify(asked));
console.log('errors', o.problems.filter((p) => !/Failed to load resource|ERR_INTERNET/.test(p)).join(' | ') || 'none');
await o.close();
