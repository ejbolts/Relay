// Try again after a failure or a hang: what the screens say, and whether a request is left doubled.
// node retry.mjs port account what:reads warm tab(Home|Training|Body)
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account, mode, warm = '0', tab = 'Home'] = process.argv.slice(2);
const [what, list = 'all'] = mode.split(':');
const READS = { dashboard: /\/api\/dashboard/, exercises: /\/api\/exercises(\?|$)/, workouts: /\/api\/workouts\/snapshot/, revision: /\/api\/workouts\/revision/, records: /\/api\/personal-records/, checkins: /\/api\/body-measurements/, all: /\/api\/(?!auth\/)/ };
const hit = list.split(',').map((n) => READS[n]);
const o = await open({ port: Number(port), account, device: '390x844', context: { serviceWorkers: 'block' } });
const { page, context } = o;
if (warm === '1') await page.waitForTimeout(6000);
await page.goto('about:blank');
if (warm !== '1') { const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage,service_workers' }); }
o.problems.length = 0;
let broken = true; const flying = new Map();
page.on('request', (r) => { const p = r.url().replace(/^.*?(\/api)/, '$1'); if (p.startsWith('/api')) flying.set(r, p); });
const gone = (r) => flying.delete(r); page.on('requestfinished', gone); page.on('requestfailed', gone);
await context.route('**/api/**', async (r) => {
  const u = r.request().url();
  if (!broken || r.request().method() !== 'GET' || !hit.some((h) => h.test(u))) return r.continue().catch(() => {});
  if (what === 'offline') return r.abort('internetdisconnected');
  if (what === 'hang') return;
  return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
});
const doubled = () => { const c = {}; for (const p of flying.values()) c[p] = (c[p] ?? 0) + 1; return Object.entries(c).filter(([, n]) => n > 1).map(([p, n]) => `${n}x ${p}`).join(' ') || 'none'; };
const say = async (t) => { const v = await page.evaluate(() => ({ skeleton: [...document.querySelectorAll('.today-loading-skeleton')].some((e) => e.checkVisibility()), card: [...document.querySelectorAll('.load-problem')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s*\n\s*/g, ' | ') + (e.querySelector('button').disabled ? ' (off)' : '')), text: document.querySelector('.tracker-content')?.innerText.replace(/\s*\n\s*/g, ' | ').slice(0, 170) })); console.log(`[${mode} w${warm} ${tab}] ${t}: open=${flying.size} doubled=${doubled()} :: ${JSON.stringify(v)}`); };
await page.goto(`http://127.0.0.1:${port}/#${{ Home: 'dashboard', Training: 'history', Body: 'body', Exercises: 'progress' }[tab]}`, { waitUntil: 'commit' });
await page.waitForTimeout(what === 'hang' ? 14500 : 5000); await say('before');
const press = () => page.evaluate(() => { const b = [...document.querySelectorAll('.load-problem button')].find((e) => e.checkVisibility()); b?.click(); return !!b; });
await press(); await page.waitForTimeout(600); await say('pressed, still broken');
if (what === 'hang') { await page.waitForTimeout(11000); await say('10 s later'); }
broken = false; await press(); await page.waitForTimeout(4500); await say('pressed, working');
console.log('errors', o.problems.filter((p) => !/Failed to load resource|ERR_/.test(p)).join(' | ') || 'none');
await o.close();
