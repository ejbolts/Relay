// Two phones on one account: start, log, one offline, merge, the question, discard, finish.
import { go, reset, api, logger, draft, brief, tick, finish, cards, tap, clearDialogs, removeFast, toastText } from '../rev/lib.mjs';
const port = +process.argv[2]; const out = import.meta.dirname;
await reset(port); const c = await api(port);
const server = async () => { const j = await (await c.get('/api/active-workout')).json(); return `rev ${j.revision} ${brief(j.draft) ?? 'none'}`; };
const a = await go({ port }); const b = await go({ port }); const T0 = Date.now(); const L = (...x) => console.log('   ', ((Date.now() - T0) / 1000).toFixed(1), ...x);
for (const [n, r] of [['A', a], ['B', b]]) { r.page.on('request', (q) => { if (/active-workout$/.test(q.url())) { const p = q.method() === 'PUT' ? q.postDataJSON() : null; L(n, q.method(), p ? `rev ${p.revision} base ${brief(p.base) ?? p.base} draft ${brief(p.draft) ?? p.draft} ${p.draft?.clientSessionId?.slice(0, 4)} save ${p.save?.device.slice(0, 4)}/${p.save?.number} un ${p.unanswered?.saves?.length}` : ''); } }); r.page.on('requestfailed', (q) => { if (/active-workout$/.test(q.url())) L(n, q.method(), 'FAILED', q.failure()?.errorText); }); r.page.on('response', async (q) => { if (/active-workout$/.test(q.url())) { const j = await q.json().catch(() => null); L(n, q.request().method(), q.status(), j ? `rev ${j.revision} ${brief(j.draft) ?? 'none'} conflict ${j.conflict}` : ''); } }); }
const saves = [];
for (const [name, r] of [['A', a], ['B', b]]) r.page.on('response', (q) => { if (q.request().method() === 'PUT' && /active-workout$/.test(q.url())) q.json().then((j) => saves.push(`${name}${j.conflict ? '!' : ''}${j.revision}(${q.request().postData().length})`)).catch(() => {}); });
const dlg = (p) => p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.innerText.replace(/\n+/g, ' | ').slice(0, 400)).join(' || ')) ;
const until = async (f, ms = 40000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return null; await new Promise((d) => setTimeout(d, 300)); } };
const show = async (t) => console.log(t, '\n  A', brief(await draft(a.page)) ?? 'none', '\n  B', brief(await draft(b.page)) ?? 'none', '\n  S', await server(), '| dialogs A:', (await dlg(a.page)) || '-', 'B:', (await dlg(b.page)) || '-', '| toasts', (await toastText(a.page)) || '-', (await toastText(b.page)) || '-');
const same = () => until(async () => { const [x, y, s] = [brief(await draft(a.page)), brief(await draft(b.page)), await server()]; return x === y && s.endsWith(x ?? 'none'); });
const off = (r, v) => r.context.setOffline(v);

const click = (p, sel, text) => p.evaluate(([q, t]) => { const e = [...document.querySelectorAll(q)].filter((x) => x.textContent.includes(t)).at(-1); if (!e) throw new Error(`no ${q} ${t}`); e.click(); }, [sel, text]);
const discard = async (p) => { await p.locator('.live-workout-header [aria-label="Workout options"]').first().evaluate((e) => e.click()); await p.waitForTimeout(700); await click(p, 'button', 'Discard workout'); await p.locator('.workout-discard-dialog .discard-workout-button').waitFor(); await p.locator('.workout-discard-dialog .discard-workout-button').evaluate((e) => e.click()); await p.waitForTimeout(600); };
const none = () => until(async () => !(await draft(a.page)) && !(await draft(b.page)) && (await server()).endsWith('none'));
const inLogger = (p) => p.evaluate(() => Boolean(document.querySelector('.live-workout-sheet:not([hidden])')));


let mode = 'ok'; await a.context.route(/\/api\/active-workout$/, async (route) => { if (mode === 'ok' || route.request().method() !== 'PUT') return route.continue(); if (mode === 'lost') await route.fetch(); await route.abort('timedout'); });
const cardsText = (p) => p.evaluate(() => [...document.querySelectorAll('.pending-workout-save')].map((e) => e.innerText.replace(/\n+/g, ' | ')).join(' || '));
const today = new Date().toISOString().slice(0, 10); const mine = async () => (await (await c.get('/api/workouts', { timeout: 120000 })).json()).filter((w) => w.created_at.startsWith(today));
const sets = (w) => `${w.movements.length} ex, ${w.movements.map((m) => m.sets.length).join('+')} sets`;
const only = process.argv.slice(3); let first = true;
const step = async (name, f) => { if (only.length && !only.includes(name)) return; if (!first) { await reset(port); for (const r of [a, b]) { await r.page.reload(); await r.page.waitForTimeout(2500); await clearDialogs(r.page, 900); } } first = false; try { await f(); } catch (e) { console.log('STEP FAILED', name, String(e).slice(0, 300)); await a.page.screenshot({ path: `${out}/p6-fail.png` }); } };

await step('plain', async () => {
  await logger(a.page); await tick(a.page, 0, 0); await tick(a.page, 0, 1); console.log('same', await same()); await show('1 A starts and logs');
  await discard(a.page); console.log('none', await none()); await show('2 A discards');
  await logger(a.page); await tick(a.page, 0, 0); await tick(a.page, 0, 1); console.log('same', await same()); await show('3 A starts the next');
  await finish(a.page); console.log('none', await none()); await a.page.waitForTimeout(2000); await show('4 A finished'); console.log('saved', (await mine()).map(sets)); await clearDialogs(a.page); await clearDialogs(b.page);
});
await step('alone', async () => {
  mode = 'lost'; await logger(a.page); await tick(a.page, 0, 0); await tick(a.page, 0, 1); await until(async () => !(await server()).endsWith('none')); await a.page.waitForTimeout(1500); await show('5 A alone: the answers get lost');
  await off(b, true); await off(a, true); mode = 'ok'; await finish(a.page); await a.page.waitForTimeout(1500); await show('6 A finished offline'); await off(a, false);
  await until(async () => (await server()).endsWith('none')); await a.page.waitForTimeout(2500); await show('7 A online'); console.log('cards', (await cardsText(a.page)) || '-'); console.log('saved', (await mine()).map(sets)); await clearDialogs(a.page); await off(b, false); console.log('none', await none());
});
await step('unsent', async () => {
  await logger(a.page); await tick(a.page, 0, 0); console.log('same', await same()); await show('8 A starts');
  mode = 'unsent'; await discard(a.page); await a.page.waitForTimeout(1500); await show('9 A discards, it does not get through'); mode = 'ok';
  await logger(a.page); await tick(a.page, 0, 0); await tick(a.page, 0, 1); await until(async () => (await server()).endsWith(brief(await draft(a.page)))); await show('10 A starts the next one'); console.log('same', await same()); await show('10b');
  await discard(a.page); console.log('none', await none());
});
await step('two', async () => {
  mode = 'lost'; await logger(a.page); await tick(a.page, 0, 0); await until(async () => !(await server()).endsWith('none')); await a.page.waitForTimeout(1500); await off(a, true); mode = 'ok';
  await until(async () => brief(await draft(b.page))); await logger(b.page); await tick(b.page, 1, 0); await tick(b.page, 1, 1); await b.page.waitForTimeout(3000); await show('11 A never heard back, B logged two sets of the 2nd exercise');
  await finish(a.page); await a.page.waitForTimeout(1000); await show('12 A finished offline'); await off(a, false); await until(async () => /eview/.test(await cardsText(a.page))); await a.page.waitForTimeout(1500); await show('13 A online'); console.log('cards', await cardsText(a.page)); console.log('saved', (await mine()).length); await a.page.screenshot({ path: `${out}/p6-review.png` });
  await click(a.page, '.pending-workout-save button', 'Review'); await a.page.waitForTimeout(4000); await show('14 A reviews'); console.log('same', await same()); await a.page.screenshot({ path: `${out}/p6-reviewed.png` });
  await logger(a.page).catch(() => {}); await finish(a.page); console.log('none', await none()); await a.page.waitForTimeout(2500); await show('15 A finished again'); console.log('saved', (await mine()).map(sets)); await a.page.screenshot({ path: `${out}/p6-end.png` });
});
await step('elsewhere', async () => {
  await logger(a.page); await tick(a.page, 0, 0); console.log('same', await same()); await off(a, true); await tick(a.page, 0, 1); await tick(a.page, 1, 0); await show('20 both in step, then A logs two more offline');
  await logger(b.page); await finish(b.page); await until(async () => (await server()).endsWith('none')); await show('21 B finished'); await off(a, false); await until(async () => (await dlg(a.page)).includes('sync conflict')); await a.page.waitForTimeout(8000); await show('22 A online, 8 s later'); await a.page.screenshot({ path: `${out}/p6-elsewhere.png` });
  await click(a.page, 'dialog[open] button', 'Keep this device'); await a.page.waitForTimeout(4000); await show('23 A keeps its own'); await finish(a.page); await until(async () => (await server()).endsWith('none')); await a.page.waitForTimeout(2000); console.log('saved', (await mine()).map((w) => w.movements.map((m) => m.sets.filter((x) => x.completed).length).join('+')));
});
await a.close(); await b.close(); console.log('problems', a.problems, b.problems);
