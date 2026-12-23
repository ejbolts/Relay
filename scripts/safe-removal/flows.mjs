// End-to-end checks of the change. node flows.mjs <port> <scenario> [account] [device]
import { go, logger, cards, draft, brief, menu, tick, group, finish, press, clearDialogs, KEY, holdToast } from './lib.mjs';
import { reset } from './reset.mjs';
const [port, which, account = 'sample-regular', device = '390x844'] = process.argv.slice(2);
const log = (...x) => console.log(`[${which}]`, ...x);
await reset(+port, account);
const r = await go({ port: +port, account, device }); const { page } = r;
const toast = () => holdToast(page);
const undo = () => press(page, page.locator('.toast button', { hasText: 'Undo' }));
const remove = async (i, p = page) => {
  await menu(p, i, 'Remove exercise');
  const q = p.locator('dialog[open]');
  if (await q.count()) { const said = (await q.last().innerText()).replace(/\n+/g, ' | '); if (!/^Remove /.test(said)) throw new Error(`another dialog: ${said.slice(0, 200)}`); await press(p, q.last().locator('button', { hasText: /^Remove$/ })); return 'asked'; }
  return 'not asked';
};
const latest = async (n = 1) => (await (await r.context.request.get(`${r.base}/api/workouts?limit=${n}`)).json()).slice(0, n);
const shape = (w) => w && `${w.name} r${w.revision} ${w.movements.map((m) => `${m.exercise.name}${m.superset_group_id ? '*' : ''}(${m.sets.filter((s) => s.completed).length})`).join(', ')}`;
const waitSaved = async (count = 1) => { for (let i = 0; i < 60 && r.saves.length < count; i++) await page.waitForTimeout(500); };
const grouped = async (n) => { const d = await draft(page); const k = d.movements[0].supersetKey; const c = d.movements.filter((m) => k && m.supersetKey === k).length; if (c !== n) throw new Error(`group of ${c}, wanted ${n}`); };
const S = {
  async trio() {
    await logger(page); await group(page, 0, [0, 1]); await grouped(3); await tick(page, 0, 0); await tick(page, 1, 0); await tick(page, 2, 0);
    log('grouped', brief(await draft(page)));
    log(await remove(1), await toast(), brief(await draft(page)));
    await finish(page); await waitSaved(); log('saves', r.saves.map((s) => s.slice(0, 2)), shape((await latest())[0]));
  },
  async lost() {
    await logger(page); await group(page, 0, [0]); await grouped(2); await tick(page, 0, 0); await tick(page, 1, 0);
    log(await remove(1), brief(await draft(page)));
    // The server saves it, the phone never hears back; its next send must be answered with the same workout.
    let dropped = 0;
    await page.route(/\/api\/workouts(\?|$)/, async (route) => {
      if (route.request().method() !== 'POST' || dropped) return route.continue();
      dropped += 1; const answer = await route.fetch(); log('server answered', answer.status(), 'and the answer was lost'); return route.abort('connectionreset');
    });
    const before = (await latest())[0].id;
    await finish(page); for (let i = 0; i < 80 && !r.saves.length; i++) await page.waitForTimeout(500);
    const [a, b] = await latest(2); log('saves', r.saves.map((s) => s.slice(0, 2)), 'one new workout', a.id !== before && b.id === before, shape(a));
  },
  async oldDraft() {
    // A workout already under way on 1.4.2 with one exercise left in its superset.
    await logger(page); await tick(page, 0, 0); await page.waitForTimeout(800);
    await page.addInitScript((k) => { if (sessionStorage.__lone) return; const t = localStorage.getItem(k); if (!t) return; sessionStorage.__lone = 1; const d = JSON.parse(t); d.movements[0].supersetKey = 'left-alone'; d.updatedAt = Date.now(); localStorage.setItem(k, JSON.stringify(d)); }, KEY);
    await page.reload(); await page.locator('.app-tab').first().waitFor(); await clearDialogs(page, 900); await logger(page);
    log('on this phone before the reload it held a lone key:', await page.evaluate(() => sessionStorage.__lone), 'now', brief(await draft(page))); log('label', (await cards(page).nth(0).innerText()).split('\n')[0]);
    await finish(page); await waitSaved(); log('saves', r.saves.map((s) => s.slice(0, 2)), shape((await latest())[0]));
  },
  async undoAll() {
    await logger(page); await group(page, 0, [0]); await grouped(2); await tick(page, 0, 0);
    const start = brief(await draft(page)); log('start', start);
    log(await remove(0), await toast(), brief(await draft(page)));
    await tick(page, 0, 0);
    await undo(); log('undone, tick on the partner kept', brief(await draft(page)), 'toasts now:', await page.locator('.toast').count());
    log(await remove(3), await toast()); await undo(); log('undone', brief(await draft(page)));
    // Swap exercise 3 for its first alternative, tick exercise 2, undo.
    await menu(page, 2, 'Swap exercise'); await press(page, page.locator('.exercise-swap-option').first());
    log(await toast(), brief(await draft(page))); await tick(page, 1, 1); await undo();
    log('swap undone, tick kept', brief(await draft(page)));
    await finish(page); await waitSaved(); log('saves', r.saves.map((s) => s.slice(0, 2)), shape((await latest())[0]));
  },
  async edit(offline = false) {
    // An old workout with a pair: take one out, undo, take it out again and save.
    const [from] = await latest(1); const api = r.context.request; const headers = { origin: r.base };
    const pick = from.movements.slice(0, 2);
    const day = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    const made = await api.post(`${r.base}/api/workouts`, { headers, data: { name: 'Old pair', workout_date: day, category: from.category, duration_minutes: 30, movements: pick.map((m) => ({ exercise_id: m.exercise.id, superset_key: 'p', sets: [{ reps: 5, weight_kg: 50, completed: true }, { reps: 5, weight_kg: 50, completed: true }] })) } });
    const old = await made.json(); log('made', made.status(), shape(old));
    await page.reload(); await page.locator('.app-tab').first().waitFor(); await clearDialogs(page, 900);
    await press(page, page.locator('.app-tab', { hasText: 'Training' })); await page.waitForTimeout(1500); await clearDialogs(page, 300);
    await press(page, page.locator('.history-card-summary', { hasText: 'Old pair' }).first(), 1200);
    await press(page, page.locator('.edit-workout-button').first(), 1500);
    const rows = page.locator('.logger-screen:visible .movement-card');
    await rows.first().waitFor();
    const drop = async () => { const c = rows.nth(1); await press(page, c.locator('.movement-overflow summary')); await press(page, c.locator('.movement-overflow button', { hasText: 'Remove exercise' })); const q = page.locator('dialog[open]'); const text = await q.count() ? (await q.last().innerText()).replace(/\n+/g, ' | ') : 'not asked'; if (await q.count()) await press(page, q.last().locator('button', { hasText: /^Remove$/ })); return text; };
    log(await drop(), '=>', await rows.count(), await toast());
    await undo(); log('undone', await rows.count(), 'label', (await rows.nth(0).innerText()).split('\n')[0]);
    log(await drop(), '=>', await rows.count(), 'label', (await rows.nth(0).innerText()).split('\n')[0]);
    if (offline) await r.context.setOffline(true);
    await press(page, page.locator('.finish-workout-bottom')); await page.waitForTimeout(1500);
    if (offline) { log('offline says', (await page.locator('body').innerText()).match(/[^\n]*(offline|Could not|internet|connection)[^\n]*/gi)?.slice(0, 3)); await page.screenshot({ path: 'edit-offline.png' }); await r.context.setOffline(false); await page.waitForTimeout(1500); const again = page.locator('.finish-workout-bottom:visible'); if (await again.count()) await press(page, again); }
    await waitSaved(); log('saves', r.saves.map((x) => x.slice(0, 3)), shape(await (await api.get(`${r.base}/api/workouts/${old.id}`)).json()));
  },
  async editOffline() { await S.edit(true); },
  async twoPhones() {
    await logger(page); await group(page, 0, [0, 1]); await grouped(3); await tick(page, 0, 0); await page.waitForTimeout(2500);
    const two = await go({ port: +port, account, device }); await logger(two.page);
    log('phone 2 sees', brief(await draft(two.page)));
    await r.context.setOffline(true); await two.context.setOffline(true); await page.waitForTimeout(300); await clearDialogs(page, 500); await clearDialogs(two.page, 500);
    log('phone 1 removes the second:', await remove(1)); log('phone 2 removes the third:', await remove(2, two.page));
    await r.context.setOffline(false); await page.waitForTimeout(3000); await two.context.setOffline(false);
    for (let i = 0; i < 40; i++) { if ((await draft(page))?.movements.length === (await draft(two.page))?.movements.length && (await draft(page)).movements.length === 3) break; await page.waitForTimeout(500); }
    log('phone 1', brief(await draft(page)), '| label', (await cards(page).nth(0).innerText()).split('\n')[0]); log('phone 2', brief(await draft(two.page)), '| label', (await cards(two.page).nth(0).innerText()).split('\n')[0]);
    await finish(page); await waitSaved(); log('saves', r.saves.map((s) => s.slice(0, 2)), shape((await latest())[0])); log('phone 2 problems', two.problems.slice(0, 3)); await two.close();
  },
};
await S[which]();
log('problems', r.problems.slice(0, 5));
await r.close();
