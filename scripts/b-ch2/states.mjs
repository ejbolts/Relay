// What each tab says when the server fails or is slow: node states.mjs port account mode   mode = 500 | offline | hang | workouts500 | dash500
import { launch, phone } from './common.mjs';
const [port, account, mode, warm = '0'] = process.argv.slice(2);
const b = await launch(); const p = await phone(b, port, account, {}); const { page, context } = p;
if (warm === '1') { await page.goto(p.base + '/'); await page.waitForSelector('.next-session h2, .live-session'); await page.waitForTimeout(9000); }
const reads = /\/api\/(dashboard|workouts|exercises|personal-records|body-measurements|training-blocks|exercise-history|cardio|routines|home-layout|sharing|body-goals|weight)/;
await context.route('**/api/**', async (r) => {
  const u = r.request().url();
  if (/\/api\/auth\//.test(u)) return mode === 'offline' ? r.abort('internetdisconnected') : r.continue();
  const hit = mode === 'workouts500' ? /\/api\/workouts(\?|$)/.test(u) : mode === 'dash500' ? /\/api\/dashboard/.test(u) : true;
  if (!hit) return r.continue();
  if (mode === 'offline') return r.abort('internetdisconnected');
  if (mode === 'hang') return; // never answers
  return r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"Server error"}' });
});
await page.goto(p.base + '/#dashboard', { waitUntil: 'commit' }).catch((e) => console.log(String(e).slice(0, 80)));
const say = async (t) => { const s = await page.evaluate(() => { const v = [...document.querySelectorAll('.tracker-content > *, .cached-tab-panel')].filter((e) => e.checkVisibility()); return { skel: document.querySelectorAll('.today-loading-skeleton').length && [...document.querySelectorAll('.today-loading-skeleton')].some((e) => e.checkVisibility()), text: (document.querySelector('.tracker-content') ?? document.body).innerText.replace(/\s*\n\s*/g, ' | ').slice(0, 420) }; }); console.log(`[${mode} warm${warm} ${account}] ${t}: skeleton=${!!s.skel} :: ${s.text}`); };
for (const t of [2500, 6000]) { await page.waitForTimeout(t); await say('home +' + t); }
await page.screenshot({ path: `shots/state-${mode}-${account}-w${warm}-home.png` });
for (const tab of ['Training', 'Body', 'Social']) {
  await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), tab);
  await page.waitForTimeout(2000); await say(tab);
  await page.screenshot({ path: `shots/state-${mode}-${account}-w${warm}-${tab}.png` });
}
await b.close();
