// node walk.mjs <port> <tag> <device> [old]: a live workout started without signal, its exercise goes with an import undone elsewhere
import { open, PASSWORD } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs');
const { request } = require('playwright');
const [port, tag, device = '390x844', mode = ''] = process.argv.slice(2);
const base = `http://127.0.0.1:${port}`;
const other = await request.newContext({ baseURL: base, extraHTTPHeaders: { Origin: base } });
await other.post('/api/auth/login', { data: { username: 'sample-regular', password: PASSWORD } });
const word = 'xxxxx'.replace(/x/g, () => 'bcdfghjklmnpqrst'[Math.floor(Math.random() * 16)]);
const name = process.env.NAME ?? `Hammer Press ${word}`;
const csv = readFileSync('head.csv', 'utf8') + `2026-07-01,${name},80,,8,84,,,0\n`;
const imported = await other.post('/api/workouts/import', { multipart: { file: { name: 'h.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }, exercise_mappings: '{}' } });
const batch = (await imported.json()).batch_id;
const exercisesNamed = async () => (await (await other.get('/api/exercises')).json()).filter((e) => e.name === name).length;
console.log('import', imported.status(), 'exercises of that name', await exercisesNamed());
const s = await open({ port, account: 'sample-regular', device, context: { deviceScaleFactor: 2 } });
const { page, context } = s;
if (mode.startsWith('old')) await page.addInitScript(() => { // an older release's draft: no name with the exercise
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key === 'gym-video-logger.active-workout.v1') { const d = JSON.parse(value); d.movements.forEach((m) => delete m.exercise); value = JSON.stringify(d); }
    return set.call(this, key, value);
  };
}), await page.reload(), await page.locator('.app-tab').first().waitFor();
const shot = (step) => page.screenshot({ path: `/tmp/relay-review/media/live-after-undo/${step}-${tag}-${device}.png` });
await page.waitForTimeout(2500);
if (await page.locator('dialog.unlock-spotlight[open]').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
await context.setOffline(true);
await page.locator('.app-tab', { hasText: /Start/i }).first().tap({ timeout: 4000 }).catch(async () => { console.log('IN THE WAY:', (await page.locator('dialog[open]').allInnerTexts()).join(' / ').replace(/\s+/g, ' ').slice(0, 300)); await shot('inway'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); await page.locator('.app-tab', { hasText: /Start/i }).first().tap({ timeout: 4000 }); });
await page.locator('button:visible', { hasText: /^\s*Empty\s*$/ }).last().tap(); await page.waitForTimeout(700); 
await page.locator('button:visible', { hasText: 'Add exercise' }).first().tap({ timeout: 4000 });
const picker = page.locator('dialog[open]').last();
const pick = async (n) => { await picker.getByRole('searchbox').or(picker.locator('input')).first().fill(n); await page.waitForTimeout(400); await picker.getByText(n, { exact: true }).first().tap({ timeout: 4000 }); await page.waitForTimeout(300); };
await pick(name); await pick('Barbell Bench Press').catch(() => {});
await picker.locator('button:visible', { hasText: 'Add superset' }).tap(); await page.waitForTimeout(900);
const finish = async () => {
  await page.locator('.live-workout-header button:visible', { hasText: 'Finish' }).first().tap({ timeout: 5000 });
  await page.waitForTimeout(700); await shot('ask');
  console.log('question:', (await page.locator('dialog[open]').allInnerTexts()).join(' / ').replace(/\s+/g, ' ').slice(0, 200));
  const sure = page.locator('dialog[open] .popup-primary-action').last(); if (await sure.count()) await sure.tap({ timeout: 5000 });
};
const card = (n) => page.locator('.movement-card', { hasText: n }).first();
for (const n of [name, 'Barbell Bench Press']) { const c = page.locator('.movement-card').nth(n === name ? 0 : 1); await c.getByRole('button', { name: 'Complete set 1' }).tap(); await page.waitForTimeout(400); }
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('gym-video-logger.active-workout.v1')));
const sets = (d) => JSON.stringify(d?.movements.map((m) => [m.key, m.notes, m.supersetKey, m.sets]));
await page.waitForTimeout(500);
const before = await draft();
console.log('offline: sets logged', before.movements.map((m) => m.sets.filter((x) => x.completed).length).join('+'), 'fields', Object.keys(before.movements[0]).includes('exercise'));
if (mode === 'finish') { await finish(); await page.waitForTimeout(800); await page.keyboard.press('Escape'); }
const undone = await other.delete(`/api/workouts/import/batches/${batch}`);
console.log('undo', undone.status(), await undone.text(), 'exercises of that name', await exercisesNamed());
if (mode === 'nosignal') await context.route('**/api/exercises', (r) => (r.request().method() === 'GET' && stopped++ > 0 ? r.abort() : r.continue()));
var stopped = 0;
if (mode === 'two') { var tab = await context.newPage(); await tab.goto(`${base}/#log`).catch(() => {}); }
const posts = []; context.on('request', (r) => { if (r.url().endsWith('/api/exercises') && r.method() === 'POST') posts.push(1); });
await context.setOffline(false);
await page.waitForTimeout(4500);
const see = async () => (await page.locator(mode === 'finish' ? '.pending-workout-save' : '.logger-screen').first().innerText().catch(() => '(none)')).replace(/\s+/g, ' ').slice(0, 330);
console.log('back online:', await see());
await shot(mode || 'back');
const after = await draft();
if (mode !== 'finish') console.log('sets, notes, order, superset the same:', sets(before) === sets(after), 'exercise swapped:', before.movements[0].exerciseId !== after?.movements[0].exerciseId);
console.log('exercises of that name', await exercisesNamed(), 'create requests', posts.length);
if (mode === 'two') console.log('second tab:', (await tab.locator('.logger-screen').first().innerText()).replace(/\s+/g, ' ').slice(0, 90));
if (mode === 'old') {
  const choose = page.getByRole('button', { name: 'Choose an exercise' });
  if (await choose.count()) {
    await page.getByRole('button', { name: 'Discard workout' }).tap(); await page.waitForTimeout(500); await shot('question');
    await page.getByRole('button', { name: 'Keep workout' }).tap(); await page.waitForTimeout(400);
    await choose.tap(); await page.waitForTimeout(700); await shot('picker');
    const p2 = page.locator('dialog[open]').last(); await p2.locator('input').first().fill('Machine Chest Press'); await page.waitForTimeout(500);
    console.log('picker:', (await p2.innerText()).replace(/\s+/g, ' ').slice(0, 200));
    await p2.getByText('Chest Press').first().tap(); await page.waitForTimeout(400);
    const add = p2.locator('button:visible', { hasText: /selected|Swap|Use|Switch|Choose/ }).last(); if (await add.count()) await add.tap();
    await page.waitForTimeout(1200); console.log('after choosing:', await see()); await shot('chosen');
    const d = await draft(); console.log('sets the same:', sets(before) === sets(d));
  }
}
if (mode === 'olddiscard') { await page.getByRole('button', { name: 'Discard workout' }).tap(); await page.waitForTimeout(400); await page.locator('.workout-discard-dialog').getByRole('button', { name: 'Discard workout' }).tap(); await page.waitForTimeout(1500); console.log('discarded: draft', await draft(), 'hash', await page.evaluate(() => location.hash), 'server draft', JSON.stringify((await (await other.get('/api/active-workout')).json()).draft)); }
if (['', 'two', 'finish'].includes(mode)) {
  if (mode !== 'finish') { await finish(); await page.waitForTimeout(2500); }
  await shot('finished');
  const today = (await (await other.get('/api/workouts')).json()).filter((w) => w.movements.some((m) => m.exercise.name === name));
  console.log('saved on the server:', today.map((w) => w.movements.map((m) => `${m.exercise.name} ${m.sets.filter((x) => x.completed).map((x) => `${x.weight_kg}x${x.reps}`)}`).join(' + ')).join(' / ') || 'no');
}
console.log('console:', s.problems.filter((x) => !/ERR_INTERNET|Failed to fetch|ERR_FAILED/.test(x)).join(' ; ') || 'nothing but the requests without signal');
// leave a clean account for the next run
const live = await (await other.get('/api/active-workout')).json(); if (live.draft) await other.put('/api/active-workout', { data: { revision: live.revision, base: live.draft, draft: null } });
await s.close(); await other.dispose();
