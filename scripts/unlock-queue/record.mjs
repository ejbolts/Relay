// the recording for the GIF: finish pop-up, Done, first reward, X, message, Open
import { start, sleep } from './lib.mjs';
import { execFileSync } from 'node:child_process';
const port = +process.argv[2];
execFileSync('/home/user/Relay/.venv/bin/python', ['clearseen.py', String(port), 'sample-regular']);
const s = await start({ port, account: 'sample-regular', device: '360x780', context: { deviceScaleFactor: 1, recordVideo: { dir: process.argv[5] ?? 'video', size: { width: 360, height: 780 } } } });
const { page } = s; const t0 = Date.now(); const mark = (n) => console.log(((Date.now() - t0) / 1000).toFixed(2), n);
await page.locator('.app-tab-navigation').waitFor({ timeout: 60000 }); await sleep(3000);
const ex = (await (await s.context.request.get(s.base + '/api/exercises')).json()).find((e) => e.name === (process.argv[3] ?? 'Back Squat'));
await page.evaluate(({ id, kg }) => {
  const at = Date.now() - 42 * 60000, d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const set = (n, reps, w) => ({ key: 's' + n, reps, weight_kg: w, completed: true, set_type: 'normal', rest_seconds: 0, notes: null, rpe: null, duration_seconds: null, distance_m: null, incline_percent: null });
  localStorage.setItem('gym-video-logger.active-workout.v1', JSON.stringify({ version: 1, startedAt: at, updatedAt: Date.now(), lastActiveAt: Date.now(), inactiveFinishAt: Date.now() + 3 * 3600000, name: 'Lower body', workoutDate: d, category: 'lower', notes: '', movements: [{ key: 'm0', exerciseId: id, notes: '', machinePhotoIds: [], supersetKey: null, isComplete: true, sets: [set(0, 5, kg - 45), set(1, 5, kg - 35), set(2, 3, kg)] }] }));
}, { id: ex.id, kg: +(process.argv[4] ?? 145) });
await page.reload(); await page.getByRole('button', { name: 'Resume' }).first().click({ timeout: 40000 }).catch(() => {}); await sleep(2500);
await page.locator('[aria-label="Finish workout"]:visible, .live-workout-header button:has-text("Finish")').first().click(); await sleep(500);
const confirm = page.locator('.workout-finish-actions .popup-primary-action'); if (await confirm.count()) await confirm.click();
const pop = page.locator('.finished-workout-popup'); await pop.waitFor(); mark('finish popup'); await sleep(5000);
mark('tap Done'); await pop.getByRole('button', { name: 'Done' }).click(); await s.d.waitFor({ timeout: 40000 }); mark('reward'); await sleep(4500);
mark('tap X'); await s.d.locator('.popup-dialog-close').click(); await page.locator('.toast-action').waitFor(); mark('toast'); await sleep(1800);
mark('tap Open'); await page.locator('.toast-action').click(); await page.locator('dialog.border-picker[open]').waitFor(); mark('collection'); await sleep(3000); mark('end');
console.log(JSON.stringify(await s.state())); const v = page.video(); await s.context.close(); console.log(await v.path()); await s.browser.close();
