// brand-new account: anything still a placeholder once every read has answered (empty lists)? and account switch
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port] = process.argv.slice(2);
const o = await open({ port: Number(port), account: 'sample-heavy', device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context, base } = o;
await page.waitForTimeout(6000);
await context.request.post(`${base}/api/auth/logout-session`); await context.request.post(`${base}/api/auth/login`, { data: { username: 'sample-new', password: 'sample-data-only-1' } });
const l = await (await context.request.get(`${base}/api/home-layout`)).json(); const next = { ...l, hidden: [] }; delete next.updated_at; await context.request.put(`${base}/api/home-layout`, { data: next });
const cdp = await context.newCDPSession(page);
await page.addInitScript(() => { window.__h = {}; const l = () => { for (const e of document.querySelectorAll('.tracker-content')) for (const s of e.innerText.split('\n')) if (/1,6\d\d|1,5\d\d|\b[1-9]\d* (workouts logged|check-ins)|PRs|day$/.test(s)) window.__h[s.trim()] ??= Math.round(performance.now()); setTimeout(l, 40); }; l(); });
await page.goto('about:blank'); await page.goto(`${base}/#dashboard`); await page.waitForTimeout(12000);
console.log(port, 'switched: lines with figures', JSON.stringify(await page.evaluate(() => window.__h)));
const texts = {};
for (const t of ['Home', 'Training', 'Exercises', 'Body']) { if (t === 'Exercises') await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.trim() === 'Exercises' && x.checkVisibility())?.click()); else await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), t); await page.waitForTimeout(3500);
 texts[t] = await page.evaluate(() => ({ pending: [...document.querySelectorAll('.pending-value,.today-loading-skeleton,.loading-state,.load-problem')].filter(e => e.checkVisibility()).length, text: [...document.querySelectorAll('.tracker-content')].map(e => e.innerText.replace(/\s*\n\s*/g, ' | ')).join('').slice(0, 1500) })); }
for (const [t, x] of Object.entries(texts)) console.log(port, t, 'placeholders left:', x.pending, x.text);
console.log('problems', o.problems.filter(p => !/Failed to load/.test(p)));
await o.browser.close();
