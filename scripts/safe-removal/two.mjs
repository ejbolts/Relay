// Two phones on one account: start, log, one offline, merge, the question, discard, finish.
import { go, reset, api, logger, draft, brief, tick, finish, cards, tap, clearDialogs, removeFast, toastText } from '../rev/lib.mjs';
const port = +process.argv[2]; const out = import.meta.dirname;
await reset(port); const c = await api(port);
const server = async () => { const j = await (await c.get('/api/active-workout')).json(); return `rev ${j.revision} ${brief(j.draft) ?? 'none'}`; };
const a = await go({ port }); const b = await go({ port });
const saves = [];
for (const [name, r] of [['A', a], ['B', b]]) r.page.on('response', (q) => { if (q.request().method() === 'PUT' && /active-workout$/.test(q.url())) q.json().then((j) => saves.push(`${name}${j.conflict ? '!' : ''}${j.revision}(${q.request().postData().length})`)).catch(() => {}); });
const dlg = (p) => p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.innerText.replace(/\n+/g, ' | ').slice(0, 400)).join(' || ')) ;
const until = async (f, ms = 40000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return null; await new Promise((d) => setTimeout(d, 300)); } };
const show = async (t) => console.log(t, '\n  A', brief(await draft(a.page)) ?? 'none', '\n  B', brief(await draft(b.page)) ?? 'none', '\n  S', await server(), '| dialogs A:', (await dlg(a.page)) || '-', 'B:', (await dlg(b.page)) || '-', '| toasts', (await toastText(a.page)) || '-', (await toastText(b.page)) || '-');
const same = () => until(async () => { const [x, y, s] = [brief(await draft(a.page)), brief(await draft(b.page)), await server()]; return x === y && s.endsWith(x ?? 'none'); });
const off = (r, v) => r.context.setOffline(v);

await logger(a.page); await tick(a.page, 0, 0); console.log('same', await same()); await show('1 A starts, logs one set; B follows');
await logger(b.page); await tick(b.page, 1, 0); console.log('same', await same()); await show('2 B logs a set of the second exercise');
await off(a, true); await tick(a.page, 0, 1); await tick(b.page, 1, 1); await b.page.waitForTimeout(2500); await show('3 A offline, both log');
await off(a, false); console.log('same', await same()); await show('4 A back online: no question expected');
const click = (p, sel, text) => p.evaluate(([q, t]) => { const e = [...document.querySelectorAll(q)].filter((x) => x.textContent.includes(t)).at(-1); if (!e) throw new Error(`no ${q} ${t}`); e.click(); }, [sel, text]);
const discard = async (p) => { await p.locator('.live-workout-header [aria-label="Workout options"]').first().evaluate((e) => e.click()); await p.waitForTimeout(700); await click(p, 'button', 'Discard workout'); await p.locator('.workout-discard-dialog .discard-workout-button').waitFor(); await p.locator('.workout-discard-dialog .discard-workout-button').evaluate((e) => e.click()); await p.waitForTimeout(600); };
const none = () => until(async () => !(await draft(a.page)) && !(await draft(b.page)) && (await server()).endsWith('none'));
const inLogger = (p) => p.evaluate(() => Boolean(document.querySelector('.live-workout-sheet:not([hidden])')));

// A removes what B goes on logging.
await off(a, true); console.log('A removes offline:', await removeFast(a.page, 1)); await a.page.waitForTimeout(500);
await tick(b.page, 1, 2); await b.page.waitForTimeout(2500); await show('5 A offline removed the 2nd exercise, B logs one more set of it');
await off(a, false); console.log('question:', await until(async () => (await dlg(a.page)).includes('sync conflict'))); await show('6 A back online');
await a.page.waitForTimeout(700); await a.page.screenshot({ path: `${out}/question.png` });
await click(a.page, 'dialog[open] button', 'Use other device'); console.log('same', await same()); await show('7 after "Use other device"');
// The other answer.
await off(a, true); await removeFast(a.page, 1); await tick(b.page, 1, 2); await b.page.waitForTimeout(2500); await off(a, false);
console.log('question:', await until(async () => (await dlg(a.page)).includes('sync conflict'))); await click(a.page, 'dialog[open] button', 'Keep this device');
console.log('same', await same()); await show('8 after "Keep this device"');
// Discard on B while A looks on.
await discard(b.page); console.log('none', await none()); await a.page.waitForTimeout(3000); await show('9 B discards'); console.log('logger open A/B', await inLogger(a.page), await inLogger(b.page));
await a.page.waitForTimeout(500); await a.page.screenshot({ path: `${out}/discarded-a.png` });
// Start offline, log, come back.
await off(a, true); await logger(a.page); await tick(a.page, 0, 0); await tick(a.page, 0, 1); await show('10 A starts offline'); await off(a, false); console.log('same', await same()); await show('11 A online');
// Discard offline, come back.
await off(a, true); await discard(a.page); await show('12 A discards offline'); await off(a, false); console.log('none', await none()); await show('13 A online');
// First save's answers lost, then discard: it must stay away.
let lose = true; await a.context.route(/\/api\/active-workout$/, async (route) => { if (!lose || route.request().method() !== 'PUT') return route.continue(); await route.fetch(); await route.abort('timedout'); });
await logger(a.page); await tick(a.page, 0, 0); await a.page.waitForTimeout(3000); await show('14 A starts, the answers get lost'); await discard(a.page); lose = false;
console.log('none', await none()); await a.page.waitForTimeout(8000); await show('15 A discarded it, 8 s later');
// The plain one: start, log, finish.
await logger(a.page); await tick(a.page, 0, 0); await tick(a.page, 0, 1); console.log('same', await same()); await logger(b.page); await tick(b.page, 1, 0); console.log('same', await same()); await show('16 both log');
await finish(a.page); console.log('none', await none()); await a.page.waitForTimeout(2500); await show('17 A finished'); await a.page.screenshot({ path: `${out}/finished-a.png` }); await b.page.screenshot({ path: `${out}/finished-b.png` });
const today = new Date().toISOString().slice(0, 10); const all = (await (await c.get('/api/workouts', { timeout: 120000 })).json()).filter((w) => w.created_at.startsWith(today));
console.log('saved today', all.length); console.log('A posts', JSON.stringify(a.saves.map(([m, st]) => [m, st])), 'B', JSON.stringify(b.saves.map(([m, st]) => [m, st])));
await c.dispose(); await a.close(); await b.close(); console.log(saves.join(' ')); console.log('problems', a.problems, b.problems);
