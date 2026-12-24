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

// First save's answers lost, then discard: it must stay away.
let lose = true; await a.context.route(/\/api\/active-workout$/, async (route) => { if (!lose || route.request().method() !== 'PUT') return route.continue(); await route.fetch(); await route.abort('timedout'); });
await logger(a.page); await tick(a.page, 0, 0); await a.page.waitForTimeout(3000); await show('14 A starts, the answers get lost'); await discard(a.page); lose = false;
console.log('none', await none()); await a.page.waitForTimeout(8000); await show('15 A discarded it, 8 s later');
// The plain one: start, log, finish.
await logger(a.page); await tick(a.page, 0, 0); await tick(a.page, 0, 1); console.log('same', await same()); await a.page.screenshot({ path: `${out}/p3-a.png` }); console.log(await a.page.evaluate(() => document.querySelector('.live-workout-sheet')?.innerText.slice(0, 300))); await logger(b.page); await tick(b.page, 1, 0); console.log('same', await same()); await show('16 both log');
await a.close(); await b.close(); console.log('problems', a.problems, b.problems);
