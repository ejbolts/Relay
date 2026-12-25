// node cases.mjs <server port> <case> <list|all> [seconds]: what the screen says after a save on a slow line.
import { randomUUID } from 'node:crypto';
import { start, watch, btn, signs, say } from './flows.mjs';
import { appNames, appWorkout } from './state.mjs';
const [target, kind, slow = 'all', secs = '32'] = process.argv.slice(2);
const MS = +(process.env.MS ?? 10000);
export const main = async (page) => (await page.locator('main').innerText({ timeout: 2000 })).replace(/\s+/g, ' ');
const hash = { finish: '#dashboard', checkin: '#body', merge: '#history' }[kind] ?? '#history';
const s = await start({ target: +target, offset: 10000 + Math.floor(Math.random() * 400) * 10, hash, account: process.env.ACCOUNT ?? 'sample-regular' });
const { page, L, context, base } = s;
if (process.env.OLD) L.old = true;
const go = async () => { await page.waitForTimeout(400); L.reads(MS, slow === 'list' ? /workouts\/snapshot/ : /./); L.t0 = Date.now(); L.log.length = 0; };
const sheet = page.getByRole('dialog').filter({ hasText: /Training day/i });
const openDay = async (day) => { if (await sheet.count()) { await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached', timeout: 1500 }); } await btn(page, `View \\d+ workouts? for ${day}`).click({ timeout: 1500 }); };
const newest = async () => (await context.request.get(`${base}/api/workouts/snapshot?start=2026-11-01`)).json();
let look;
const stamp = Date.now() % 100000;
if (kind === 'edit') {
  await openDay('Dec 20'); await btn(page, '^Edit workout').click();
  const end = `08:${10 + (stamp % 45)}`; say('new end time', end, '(started 07:15)');
  await page.getByLabel('Workout end time').fill(end); await go();
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  look = async () => ({ row: (await main(page)).match(/Pull A Sun 20 Dec · [^·]+/)?.[0], signs: await signs(page) });
}
if (kind === 'delete') {
  const all = (await newest()).workouts; const w = all.filter((x) => x.workout_date < '2026-12-19' && x.workout_date > '2026-12-07')[0]; say('deleting', w.name, w.workout_date);
  const day = 'Dec ' + +w.workout_date.slice(8);
  await openDay(day); await btn(page, '^Edit workout').click(); await btn(page, '^Delete workout').click(); await page.waitForTimeout(1200);
  await go(); await page.getByRole('button', { name: /^Delete workout/ }).last().click(); await page.waitForTimeout(700);
  const x = page.getByRole('button', { name: /Dismiss/ }).first(); if (process.env.WAITUNDO !== '1') await x.click({ timeout: 2000 }).catch(() => say('no toast'));
  look = async () => ({ inList: (await appWorkout(page, w.workout_date))[0]?.w.length, count: (await main(page)).match(/\d+ workouts logged/)?.[0], day: await page.getByRole('button', { name: new RegExp(`workouts? for ${day},`) }).first().getAttribute('aria-label'), signs: await signs(page) });
}
if (kind === 'finish') {
  await btn(page, '^Start (upper|lower|push|pull|.*) workout$').click(); await page.waitForTimeout(1500);
  for (let i = 0; i < 2; i++) { await btn(page, '^(Mark set \\d+ complete|Complete set)').click({ timeout: 4000 }).catch((e) => say(e.message.slice(0, 200))); await page.waitForTimeout(300); }
  await go(); await btn(page, '^Finish').click(); await page.waitForTimeout(500); await page.getByRole('dialog').getByRole('button', { name: /^Finish/ }).last().click();
  await page.waitForTimeout(900); await page.keyboard.press('Escape');
  look = async () => ({ week: (await main(page)).match(/This week \d+ workouts?/)?.[0], up: (await main(page)).match(/(Up next|Done today|Done).{0,50}/)?.[0], muscle: (await main(page)).match(/Quadriceps [\d.]+/)?.[0], signs: await signs(page) });
}
if (kind === 'cardio') {
  await btn(page, '^Log cardio').click(); await page.getByLabel('Minutes', { exact: true }).fill('41'); await go();
  await btn(page, '^Add cardio session').click(); await page.waitForTimeout(300);
  look = async () => ({ cardio: (await main(page)).match(/Cardio this week \d+ min · \d+ sessions?/i)?.[0], count: (await main(page)).match(/\d+ workouts logged/)?.[0], form: await page.getByRole('button', { name: /Add cardio session|Saving/ }).count(), signs: await signs(page) });
}
if (kind === 'checkin') {
  await btn(page, '^Log weigh-in').click(); await page.getByRole('textbox', { name: /^Weight/ }).fill('8' + (stamp % 9) + '.7'); await go();
  await btn(page, '^Save check-in').click(); await page.waitForTimeout(300);
  let home = false; setTimeout(() => { void btn(page, '^Home$').click(); home = true; }, 14000);
  look = async () => ({ body: (await main(page)).match(/Bodyweight [\d.]+ kg/)?.[0], goal: (await main(page)).match(/Body goal.{0,30}/)?.[0], home, signs: await signs(page) });
}
if (kind === 'merge') {
  const ex = await (await context.request.get(`${base}/api/exercises`)).json(); const leg = ex.find((e) => e.name === 'Leg Extension');
  const headers = { origin: base };
  const made = await (await context.request.post(`${base}/api/exercises`, { headers, data: { name: `Old Leg Extension ${stamp}`, category: leg.category, kind: leg.kind, muscle_group: leg.muscle_group, equipment: leg.equipment, muscle_set_credits: leg.muscle_set_credits.map(({ muscle_name, sets }) => ({ muscle_name, sets })) } })).json();
  if (!made.id) say(JSON.stringify(made).slice(0, 300));
  const w = await context.request.post(`${base}/api/workouts`, { headers, data: { client_session_id: randomUUID(), name: `Before merge ${stamp}`, workout_date: '2026-12-21', category: leg.category, notes: null, duration_minutes: 30, start_time: null, end_time: null, movements: [{ exercise_id: made.id, notes: null, machine_photo_ids: [], sets: [{ reps: 9, weight_kg: 44, rpe: null, rest_seconds: null, duration_seconds: null, distance_km: null, notes: null, completed: true }] }] } });
  if (!w.ok()) say(w.status(), (await w.text()).slice(0, 300));
  await page.reload(); await page.waitForTimeout(3500);
  await page.getByRole('tab', { name: 'Exercises' }).click(); await page.waitForTimeout(800);
  await btn(page, `^Old Leg Extension ${stamp}`).click(); await page.waitForTimeout(1000);
  await btn(page, '^Options for Old').click({ timeout: 3000 }).catch(() => say('no menu')); await page.waitForTimeout(500);
  if (process.env.SHOW) { say((await page.locator('body').ariaSnapshot()).slice(0, 3000)); await page.screenshot({ path: 'merge.png' }); await s.end(); process.exit(); }
  const item = page.getByRole('menuitem', { name: /Merge/ }).or(page.getByRole('button', { name: /^Merge/ })).first(); if (await item.count()) await item.click();
  await page.waitForTimeout(500); await page.getByLabel('Search merge destination').fill('Leg Extension'); await page.waitForTimeout(500);
  await page.getByRole('dialog').getByRole('radio', { name: /^Leg Extension/ }).or(page.getByRole('dialog').getByRole('button', { name: /^Leg Extension/ })).first().click();
  await go(); await page.getByRole('button', { name: /^Merge exercises/ }).last().click(); await page.waitForTimeout(600);
  if (process.env.SHOW2) say((await page.locator('body').ariaSnapshot()).slice(0, 1500)); await page.getByRole('button', { name: 'Back to exercises' }).click({ timeout: 6000 }).catch((e) => say('no back', e.message.replace(/\s+/g, ' ').slice(0, 900)));
  look = async () => { const t = await page.locator('main').innerText({ timeout: 2000 }); return { old: t.includes(`Old Leg Extension ${stamp}`), app: await appNames(page, `Old Leg Extension ${stamp}`), signs: await signs(page) }; };
}
await watch(page, +secs, look);
if (process.env.LOG) say(L.log.filter((r) => !/sharing|photo/.test(r.u)).map((r) => `${r.s}→${r.e} ${r.m} ${r.u.slice(0, 60)} ${r.c} ${r.b}`).join('\n'));
await page.screenshot({ path: `case-${kind}.png` });
await s.end();
