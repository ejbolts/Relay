// node more.mjs <server port> <case>: the harder cases of a save on a slow line.
import { start, btn, signs, say } from './flows.mjs';
import { appWorkout } from './state.mjs';
const [target, kind, device = '390x844'] = process.argv.slice(2);
const s = await start({ target: +target, offset: 10000 + Math.floor(Math.random() * 400) * 10, hash: /^back/.test(kind) ? '#dashboard' : '#history', device, account: process.env.ACCOUNT ?? 'sample-regular' });
const { page, L, context, base } = s;
const errors = []; const seeErrors = (p) => { p.on('pageerror', (e) => errors.push('page: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text().slice(0, 200)); }); }; seeErrors(page);
const headers = { origin: base };
const list = async () => (await (await context.request.get(`http://127.0.0.1:${target}/api/workouts/snapshot?start=2026-10-01`, { headers: { cookie: (await context.cookies()).map((c) => `${c.name}=${c.value}`).join('; ') } })).json()).workouts;
const slow = (ms = 10000) => { L.reads(ms, /^\/api\//); L.t0 = Date.now(); L.log.length = 0; };
const quick = () => L.reads(0);
const all = await list(); const today = '2026-12-25';
const singles = all.filter((w) => w.workout_date < '2026-12-19' && all.filter((x) => x.workout_date === w.workout_date).length === 1 && w.movements.length > 2);
const pool = process.env.MONTH ? singles.filter((x) => x.workout_date.startsWith(process.env.MONTH)) : singles; const w = pool[Math.floor(Math.random() * Math.min(12, pool.length))];
const label = (d) => new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const seen = async (p = page) => ({ list: (await appWorkout(p, w.workout_date).catch(() => []))[0]?.w.length ?? null, day: (await p.locator(`[data-date="${w.workout_date}"]`).first().getAttribute('aria-label', { timeout: 1500 }).catch(() => 'no calendar'))?.replace(/ for .*/, ''), count: (await p.locator('main').innerText({ timeout: 2000 }).catch(() => '')).match(/\d+ workouts logged/)?.[0] ?? null, signs: await signs(p) });
const show = async (what, p = page) => say(what.padEnd(46), JSON.stringify(await seen(p)));
const month = async () => { for (let i = 0; i < 3 && !(await page.locator(`[data-date="${w.workout_date}"]`).count()); i++) { await btn(page, 'Previous month|Earlier|Previous').click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(400); } };
const openDay = async () => { await month(); await page.locator(`[data-date="${w.workout_date}"]`).first().click({ timeout: 5000 }); await page.waitForTimeout(500); };
const toEditor = async () => { await openDay(); await btn(page, '^Edit workout').click(); await page.waitForTimeout(700); };
const del = async () => { await toEditor(); await btn(page, '^Delete workout').click(); await page.waitForTimeout(700); await page.getByRole('button', { name: /^Delete workout/ }).last().click(); await page.waitForTimeout(500); };
const undo = () => page.getByRole('button', { name: 'Undo', exact: true }).first().click({ timeout: 3000 });
const dismiss = () => page.getByRole('button', { name: /Dismiss/ }).first().click({ timeout: 3000 });
const reopen = async () => { await page.close(); const p = await context.newPage(); seeErrors(p); await p.goto(`${base}/#history`); await p.waitForTimeout(2500); return p; };
const where = async (p = page) => ({ hash: new URL(p.url()).hash, index: await p.evaluate(() => history.state?.index).catch(() => null), h: (await p.locator('h1:visible, h2:visible').allInnerTexts()).slice(0, 3).join(' | '), dialog: (await p.getByRole('dialog').allInnerTexts()).map((x) => x.slice(0, 60).replace(/\s+/g, ' ')).join('|') || 0, toast: await signs(p) });
say('workout', w.name, w.workout_date);
if (kind === 'undo') {
  await show('before'); await del(); await show('deleted, Undo showing');
  // An edit elsewhere just before keeps the list busy; here the reads are simply slow.
  slow(); await undo(); await page.waitForTimeout(150); await show('0.2 s after Undo');
  await page.waitForTimeout(6000); await show('6 s'); await page.waitForTimeout(7000); await show('13 s');
  const p = await reopen(); await show('opened again, line still slow', p); await p.waitForTimeout(12000); await show('and after the answers', p);
  say('server still has it', (await list()).some((x) => x.id === w.id));
}
if (kind === 'refused' || kind === 'lost') {
  await show('before'); await del(); slow();
  const mine = (req) => req.method === 'DELETE';
  if (kind === 'refused') { L.refuse = (req) => (mine(req) ? 409 : 0); L.delay = (req) => (/health/.test(req.url) ? 0 : mine(req) ? 2000 : 6000); }
  else { L.lose = mine; }
  await dismiss(); await page.waitForTimeout(700); await show('deletion on its way');
  await page.waitForTimeout(3000); await show('its answer: ' + kind); say('   notice:', (await page.locator('[role=alert]:visible').allInnerTexts()).join(' ').replace(/\s+/g, ' ')); await page.waitForTimeout(6000); await show('9 s'); await page.waitForTimeout(6000); await show('15 s');
  L.refuse = undefined; L.lose = () => false; const p = await reopen(); await show('opened again, line still slow', p); for (const t of [12, 15, 10, 10, 15, 20, 20, 30, 30]) { await p.waitForTimeout(t * 1000); await show('and ' + t + ' s later', p); }
  say('server still has it', (await list()).some((x) => x.id === w.id));
}
if (kind === 'reopen') {
  await show('before'); await del(); slow(); await dismiss(); await page.waitForTimeout(1500); await show('1.5 s after the deletion');
  const p = await reopen(); for (const t of [0, 3, 3, 3, 5, 6]) { await p.waitForTimeout(t * 1000); await show(`opened again + ${2.5 + t} s more`, p); }
  await p.close(); L.cutNow(); await context.setOffline(false); const q = await context.newPage(); await q.goto(`${base}/#history`).catch(() => say('no page without a line (no service worker)')); await q.waitForTimeout(4000); await show('opened without a connection', q).catch(() => {});
}
if (kind === 'closing') {
  // The app is closed while the Undo still shows, so the deletion goes out as it closes; its answer never comes.
  await del(); slow(); L.hangOn = (req) => req.method === 'DELETE'; const p = await reopen(); await show('closed with Undo showing, opened again', p); await p.waitForTimeout(12000); await show('and after the answers', p); say('server still has it', (await list()).some((x) => x.id === w.id));
}
if (kind === 'offline') {
  await del(); await dismiss(); await page.waitForTimeout(300); L.cutNow(); await page.waitForTimeout(3000); await show('deleted, then the connection goes'); await page.waitForTimeout(8000); await show('11 s');
  for (const [tab, wait] of [['Exercises', /./], ['Cardio', /./]]) { const t0 = Date.now(); await page.getByRole('tab', { name: tab }).click({ timeout: 3000 }).catch((e) => say(tab, 'no tab')); let t = ''; while (Date.now() - t0 < 30000) { t = (await page.locator('main').innerText()).replace(/\s+/g, ' '); if (!/Loading/.test(t) && t.length > 150) break; await page.waitForTimeout(200); } say(tab, 'opens after', Date.now() - t0, 'ms:', t.slice(0, 110)); }
}
if (kind === 'hang') {
  await del(); await dismiss(); await page.waitForTimeout(150); L.hangOn = (req) => req.method === 'GET' && !/health/.test(req.url); L.t0 = Date.now(); await page.waitForTimeout(500); await show('deleted, and nothing answers any more');
  for (const tab of ['Exercises', 'Body', 'Social', 'Home', 'Training']) { const t0 = Date.now(); await (tab === 'Exercises' ? page.getByRole('tab', { name: tab }) : btn(page, `^${tab}$`)).click({ timeout: 3000 }); let t = ''; while (Date.now() - t0 < 40000) { t = (await page.locator('main').innerText()).replace(/\s+/g, ' '); if (!/Loading/.test(t) && t.length > 150) break; await page.waitForTimeout(200); } say(tab, 'opens after', Date.now() - t0, 'ms:', t.slice(0, 110)); }
  await page.getByRole('tab', { name: 'Sessions' }).click().catch(() => {}); await page.waitForTimeout(500); await show('back on Sessions'); { const p = await reopen(); for (let i = 0; i < 6; i++) { await show('opened again, still no answers, ' + i * 5 + ' s', p); await p.waitForTimeout(5000); } }
}
if (kind === 'account') {
  await del(); slow(4500); await dismiss(); await page.waitForTimeout(1200); quick();
  await context.request.post(`${base}/api/auth/logout`, { headers }); await page.reload(); await page.waitForTimeout(3000); say(JSON.stringify(await where()), 'saved copies', await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name)), 'time of save kept', await page.evaluate(() => localStorage.getItem('relay-last-save')));
}
if (kind === 'device2') {
  const other = singles.find((x) => x.id !== w.id); const cookie = (await context.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  await del(); slow(); await dismiss(); await page.waitForTimeout(1500);
  const r = await context.request.delete(`http://127.0.0.1:${target}/api/workouts/${other.id}`, { headers: { cookie, origin: `http://127.0.0.1:${target}` } }); say('another device deletes', other.workout_date, r.status());
  for (let i = 0; i < 8; i++) { await show(`${1.5 + i * 5} s`); say('   the other one in the list:', (await appWorkout(page, other.workout_date))[0]?.w.length); await page.waitForTimeout(5000); }
}
if (kind === 'two') {
  // Two saves shortly after each other: an edit, then a deletion of another session.
  const day = page.getByRole('dialog'); await toEditor(); const end = `${String(20).padStart(2, '0')}:${10 + (Date.now() % 45)}`; const input = page.getByLabel('Workout end time'); const st = await page.getByLabel('Workout start time').inputValue().catch(() => ''); await input.fill(end); slow();
  await page.getByRole('button', { name: 'Save', exact: true }).first().click(); await page.waitForTimeout(1500);
  { const d = L.delay; L.delay = (r) => (/impact/.test(r.url) ? 0 : typeof d === 'function' ? d(r) : d); } say('saved end', end, 'start', st, 'app:', JSON.stringify((await appWorkout(page, w.workout_date))[0]?.w)); await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const o = singles.find((x) => x.id !== w.id && x.workout_date.slice(0, 7) === w.workout_date.slice(0, 7)); await page.locator(`[data-date="${o.workout_date}"]`).first().waitFor({ timeout: 1500 }).catch(() => month()); await page.locator(`[data-date="${o.workout_date}"]`).first().click(); await page.waitForTimeout(500); await btn(page, '^Edit workout').click(); await page.waitForTimeout(700); await btn(page, '^Delete workout').click(); await page.waitForTimeout(11500); say('asked:', (await page.getByRole('dialog').allInnerTexts()).join('|').replace(/\s+/g, ' ').slice(0, 200), '| buttons', (await page.getByRole('button', { name: /Delete/ }).allInnerTexts()).join(',')); await page.getByRole('button', { name: /^Delete workout/ }).last().click(); await page.waitForTimeout(400); await dismiss();
  for (let i = 0; i < 7; i++) { say(`${i * 5} s`, 'edited', JSON.stringify((await appWorkout(page, w.workout_date))[0]?.w), 'deleted still listed', (await appWorkout(page, o.workout_date))[0]?.w.length, await signs(page)); await page.waitForTimeout(5000); }
}
if (/^back/.test(kind)) {
  const back = async () => { await page.goBack({ waitUntil: 'commit', timeout: 5000 }).catch((e) => say('  goBack:', e.message.split('\n')[0])); await page.waitForTimeout(900); if (page.url().startsWith('http')) return where(); await page.goForward({ waitUntil: 'commit', timeout: 5000 }).catch((e) => say('  goForward:', e.message.split('\n')[0])); await page.waitForTimeout(3000); return { leftTheApp: true, afterForward: await where() }; };
  await btn(page, '^Training$').click(); await page.waitForTimeout(900); say('Training   ', JSON.stringify(await where()));
  if (kind === 'back-delete') {
    await del(); say('deleted    ', JSON.stringify(await where())); await show('   shown'); slow(); say('back       ', JSON.stringify(await back()));
    await undo().then(() => say('Undo tapped')).catch(() => say('no Undo any more')); await page.waitForTimeout(300); say('           ', JSON.stringify(await where())); if ((await where()).hash === '#dashboard') { await btn(page, '^Training$').click(); await page.waitForTimeout(700); } await month(); await show('   shown'); await page.waitForTimeout(12000); await show('   12 s later'); say('server has it', (await list()).some((x) => x.id === w.id)); say('back       ', JSON.stringify(await back()));
  } else {
    await toEditor(); const end = `2${kind === 'back-save' ? 0 : 1}:${10 + (Date.now() % 45)}`; const was = (await appWorkout(page, w.workout_date))[0]?.w; await page.getByLabel('Workout end time').fill(end);
    if (kind === 'back-save') slow(); else L.delay = (req) => (req.method === 'PUT' ? 5000 : 0);
    await page.getByRole('button', { name: 'Save', exact: true }).first().click(); await page.waitForTimeout(kind === 'back-save' ? 1200 : 900);
    say(kind === 'back-save' ? 'saved      ' : 'saving     ', JSON.stringify(await where())); const list1 = async () => JSON.stringify((await appWorkout(page, w.workout_date))[0]?.w);
    say('back       ', JSON.stringify(await back())); say('   list was', was, 'now', await list1());
    await page.waitForTimeout(6000); say('6 s later  ', JSON.stringify(await where()), 'list', await list1()); say('back again ', JSON.stringify(await back()));
    if (page.url().startsWith('http')) { await page.waitForTimeout(6000); say('6 s later  ', JSON.stringify(await where()), 'list', await list1()); }
  }
}
if (process.env.LOG) say(L.log.filter((r) => !/sharing|photo|assets/.test(r.u)).map((r) => `${r.s}→${r.e} ${r.m} ${r.u.slice(0, 70)} ${r.c} ${r.b}`).join('\n'));
say('console errors', errors.length, errors.slice(0, 4).join(' // '));
await s.end().catch(() => {}); process.exit(0);
