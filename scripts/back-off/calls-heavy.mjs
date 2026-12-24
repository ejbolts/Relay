// Every function call made for Start, a tick and Add set (V8 precise coverage: counts, so load does not matter). Equal rows on both builds.
import { writeFileSync } from 'node:fs';
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { setLastTime } from './scenario.mjs';
const [, , side, port, tag] = process.argv; const S = (weight_kg, reps, set_type = 'normal') => ({ weight_kg, reps, set_type, warmup: set_type === 'warmup', rest_seconds: 120, completed: true });
const { page, context, base, close } = await open({ port: Number(port), account: 'sample-heavy', device: '390x844' }); page.setDefaultTimeout(90000);
const live = await (await context.request.get(`${base}/api/active-workout`)).json(); if (live.draft) await context.request.put(`${base}/api/active-workout`, { headers: { origin: base }, data: { revision: live.revision, base: live.draft, draft: null } });

await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload();
await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 5000); await page.waitForTimeout(8000); await dismissPrompts(page, 1000);
const cdp = await context.newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
const take = async () => { const { result } = await cdp.send('Profiler.takePreciseCoverage'); const by = {}; let total = 0; for (const s of result) if (s.url.includes('/assets/')) { const file = s.url.split('/').pop().replace(/-[\w-]{8}\.js$/, ''); for (const f of s.functions) { const c = f.ranges[0].count; if (!c) continue; total += c; by[file] = (by[file] ?? 0) + c; } } return { total, by }; };
const out = {}; const measure = async (name, act) => { await take(); await act(); await page.waitForTimeout(5000); out[name] = await take(); };
await measure('idle on Home', async () => {});
await measure('start', async () => { await page.evaluate(() => document.querySelector('.next-session-actions button').click()); await page.locator('.movement-card').first().waitFor(); });
await measure('idle in logger', async () => {});
for (const n of [2, 3]) await measure(`tick ${n}`, () => page.evaluate((n) => document.querySelector(`.movement-card [aria-label="Complete set ${n}"]`).click(), n));
await measure('add set', () => page.evaluate(() => document.querySelector('.movement-card .add-set-button').click()));
const rows = await page.evaluate(() => JSON.parse(localStorage.getItem('gym-video-logger.active-workout.v1')).movements[0].sets.map((s) => `${s.weight_kg}x${s.reps}${s.completed ? '*' : ''}`).join(' '));
console.log(side, tag, Object.entries(out).map(([k, v]) => `${k} ${v.total}`).join(' | '), '|', rows); writeFileSync(`heavy-${side}-${tag}.json`, JSON.stringify(out)); await close();
