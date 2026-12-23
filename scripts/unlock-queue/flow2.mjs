// finish a workout on sample-regular that earns rewards: node flow2.mjs <port> online|offline|slow
import { start, sleep } from './lib.mjs';
import { execFileSync } from 'node:child_process';
const port = +process.argv[2], mode = process.argv[3];
execFileSync('/home/user/Relay/.venv/bin/python', ['clearseen.py', process.argv[2], 'sample-regular']);
const s = await start({ port, account: 'sample-regular' });
const { page } = s; const t = (n) => console.log(((Date.now() - T) / 1000).toFixed(2), n); let T = Date.now();
page.on('response', (r) => { if (/\/api\/(workouts|personal-records|dashboard|workout-revision|profile\/unlocks|progress)/.test(r.url()) && !r.url().includes('/collection')) log.push([Date.now(), r.status(), r.request().method(), r.url().replace(s.base + '/api', '').slice(0, 60)]); });
const log = [];
await page.addInitScript(() => { new MutationObserver(() => { const open = !!document.querySelector('dialog.unlock-spotlight[open]'); if (open && !window.__shown) window.__shown = Date.now(); if (!open) window.__shown = 0; }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] }); addEventListener('click', (e) => { if (e.target.closest?.('.finished-workout-popup') && e.target.textContent.trim() === 'Done') window.__done = Date.now(); }, true); });
await page.locator('.app-tab-navigation').waitFor({ timeout: 60000 }); await sleep(4000);
console.log('start', JSON.stringify(await s.state()));
if (await s.d.count()) { await s.d.locator('.popup-dialog-close').click(); await sleep(6500); console.log('cleared', JSON.stringify(await s.state())); }
await sleep(2000);
const ex = (await (await s.context.request.get(s.base + '/api/exercises')).json()).find((e) => e.name === (process.argv[4] ?? 'Back Squat'));
const kg = +(process.argv[5] ?? 145);
await page.evaluate(({ id, kg }) => {
  const at = Date.now() - 30 * 60000, d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  localStorage.setItem('gym-video-logger.active-workout.v1', JSON.stringify({ version: 1, startedAt: at, updatedAt: Date.now(), lastActiveAt: Date.now(), inactiveFinishAt: Date.now() + 3 * 3600000, name: 'Heavy single', workoutDate: d, category: 'lower', notes: '', movements: [{ key: 'm0', exerciseId: id, notes: '', machinePhotoIds: [], supersetKey: null, isComplete: true, sets: [{ key: 's0', reps: 3, weight_kg: kg, completed: true, set_type: 'normal', rest_seconds: 0, notes: null, rpe: null, duration_seconds: null, distance_m: null, incline_percent: null }] }] }));
}, { id: ex.id, kg });
s.calls.length = 0; await page.reload(); if (process.env.SLOW) { for (let i = 0; i < 150 && !s.calls.some((c) => c.startsWith('GET /unlocks')); i++) await sleep(200); await sleep(3000); console.log('opening check', s.calls); } const resume = page.getByRole('button', { name: 'Resume' }).first(); await resume.click({ timeout: 40000 }).catch(() => {}); await sleep(2500);
await page.screenshot({ path: `g-${port}-live.png` });
if (mode === 'offline') await s.context.setOffline(true);
if (process.env.LATE) await page.route('**/api/personal-records?workout_id=*', async (r) => { await sleep(+process.env.LATE); await r.continue().catch(() => {}); });
if (process.env.SLOW) { const [latency, kbps] = process.env.SLOW.split(':').map(Number); const cdp = await s.context.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: kbps * 125, uploadThroughput: kbps * 60 }); }
const fin = page.locator('[aria-label="Finish workout"]:visible, .live-workout-header button:has-text("Finish")').first(); await fin.click({ timeout: 20000 }).catch(async (e) => { await page.screenshot({ path: 'stuck.png' }); throw e; }); await sleep(700);
const confirm = page.locator('.workout-finish-actions .popup-primary-action'); if (await confirm.count()) await confirm.click();
T = Date.now(); s.calls.length = 0;
const pop = page.locator('.finished-workout-popup[open], .finished-workout-popup'); await pop.waitFor(); t('finish popup');
if (mode === 'offline') { await sleep(3000); await page.screenshot({ path: `g-${port}-offline.png` }); }
else { await sleep(+(process.env.WAIT ?? 5000)); }
t('asked so far ' + JSON.stringify(s.calls)); console.log(JSON.stringify(await s.state()));
await page.screenshot({ path: `g-${port}-popup.png` });
await pop.getByRole('button', { name: 'Done' }).click(); T = Date.now(); t('Done');
if (mode === 'offline') { await sleep(1500); console.log('offline, closed', JSON.stringify(await s.state()), s.calls); await s.context.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event('online'))); T = Date.now(); t('online'); }
let last = '';
if (process.env.LATE) { await s.d.waitFor({ timeout: 40000 }); await page.locator('.toast').waitFor({ timeout: 12000 }).catch(() => {}); await sleep(400); console.log('late records', JSON.stringify(await s.state())); await page.screenshot({ path: `/tmp/relay-review/media/unlock-queue/rewards-late-records-${port === 8273 ? 'before' : 'after'}-390x844.png` }); await s.d.locator('.popup-dialog-close').click({ force: true, timeout: 5000 }).catch((e) => console.log('X is covered: ' + e.message.split('\n')[0])); await sleep(1200); console.log('after X', JSON.stringify(await s.state())); await page.screenshot({ path: `late-${port}.png` }); }
while (Date.now() - T < (mode === 'offline' ? 30000 : 15000)) { const x = JSON.stringify(await s.state()); if (x !== last) { t(x); last = x; if (process.env.SHOTS) await page.screenshot({ path: `g-${port}-${mode}-${((Date.now() - T) / 1000).toFixed(0)}.png` }); } await sleep(60); }
const [shown, done] = await page.evaluate(() => [window.__shown, window.__done]); console.log('DONE TO REWARD ms', shown - done); const F = log.findIndex((x) => x[2] === 'POST' && x[3].startsWith('/workouts')); for (const x of log.slice(Math.max(0, F))) console.log('  ', x[0] - done, ...x.slice(1)); console.log(s.calls, s.problems); await s.close();
