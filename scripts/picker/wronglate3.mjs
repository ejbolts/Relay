// Is the row on screen under the finger the row that gets chosen? node wrongtap.mjs ports cpu seconds
import { logger, chromium } from '/tmp/relay-review/rev-picker/lib.mjs';
const [ports, cpu, secs] = process.argv.slice(2); const browser = await chromium.launch(); const S = [];
for (const port of ports.split(',')) { const s = await logger(port, 'sample-regular', '390x844', { browser }); s.port = port; s.out = []; await s.openPicker(); await s.page.waitForTimeout(1200); S.push(s);
  await s.page.evaluate(() => {
    const list = document.querySelector('.exercise-list').getBoundingClientRect(); window.P = { x: 150, y: list.top + 185 };
    window.__log = []; window.__count = () => Number([...document.querySelectorAll('.exercise-picker-actions button')].filter((b) => b.checkVisibility()).at(-1)?.textContent.match(/\d+/)?.[0] ?? 0); const at = () => document.elementFromPoint(P.x, P.y)?.closest('.exercise-option')?.dataset.exerciseId ?? null;
    window.__still = 0; let key = '';
    const c = new MessageChannel(); c.port1.onmessage = () => { const now = performance.now(); const v = document.querySelector('.exercise-search')?.value; const id = at(); const o = [...document.querySelectorAll('.exercise-option')].slice(0, 8).map((e) => e.dataset.exerciseId).join(); const l = __log.at(-1); if (!l || l.id !== id || l.v !== v || l.o !== o) __log.push({ t: now, id, v, o }); const k = document.querySelectorAll('.exercise-option').length + '|' + id + '|' + v + '|' + document.querySelector('.exercise-option')?.dataset.exerciseId; if (k !== key) { key = k; window.__still = now; } window.__now = now; requestAnimationFrame(() => c.port2.postMessage(0)); };
    requestAnimationFrame(() => c.port2.postMessage(0));
    window.__quiet = (ms) => new Promise((r) => { const t0 = performance.now(); const f = () => (__now - Math.max(__still, t0) > ms ? r() : setTimeout(f, 40)); f(); });
    addEventListener('touchstart', (e) => { window.__down = e.timeStamp; }, true); addEventListener('click', (e) => { if (e.isTrusted && e.target.closest('.exercise-option')) window.__click = { t: e.timeStamp, id: e.target.closest('.exercise-option').dataset.exerciseId }; }, true);
  }); s.P = await s.page.evaluate(() => P); }
const words = ['curl', 'press', 'row', 'squat', 'cable', 'lat', 'ham', 'dumb'], delays = (process.env.D ?? '0,80,160,250,350,450,600,800,1100').split(',').map(Number); const end = Date.now() + secs * 1000; const sleep = (t) => new Promise((r) => setTimeout(r, t));
for (let i = 0; Date.now() < end; i++) for (const s of i % 2 ? [...S].reverse() : S) {
  const { page, cdp, P } = s; const word = words[i % words.length], delay = delays[i % delays.length], n = 1, clear = i % 3 === 2;
  await page.bringToFront(); await page.evaluate(() => { document.querySelectorAll('.exercise-option-select[aria-pressed="true"]').forEach((b) => b.click()); }); await s.throttle(+cpu); await page.evaluate(() => { document.querySelector('.exercise-search').focus(); return __quiet(350); });
  await page.evaluate(() => { window.__click = null; window.__down = null; window.__had = __count(); const i = document.querySelector('.exercise-search'); i.select(); });
  const send = (p) => cdp.send('Input.dispatchKeyEvent', p).catch(() => {});
  if (clear) { void send({ type: 'keyDown', key: 'Backspace', windowsVirtualKeyCode: 8 }); void send({ type: 'keyUp', key: 'Backspace', windowsVirtualKeyCode: 8 }); }
  else for (const k of word.slice(0, n)) { void send({ type: 'keyDown', key: k, text: k }); void send({ type: 'keyUp', key: k }); if (n > 1) await sleep(120); }
  await sleep(delay);
  void cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P] }); await sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const r = await page.evaluate(async () => { await __quiet(700); const before = (t) => [...__log].reverse().find((l) => l.t <= t); const pressed = [...document.querySelectorAll('.exercise-option-select[aria-pressed="true"]')].map((b) => b.closest('.exercise-option').dataset.exerciseId); const moved = __log.filter((l, i) => i && l.o !== __log[i - 1].o).at(-1)?.t; const o = { moved: moved === undefined ? null : Math.round(moved - __down), acted: __count() !== __had, down: __down, click: __click, shown: before(__down)?.id, s250: before(__down - 250)?.id, last: __log.at(-1).id, lastT: __log.at(-1).t, pressed, v: before(__down)?.v, vis: document.querySelectorAll('.exercise-option').length }; __log.splice(0, __log.length - 1); return o; });
  await s.throttle(1);
  if (r.click && r.shown) s.out.push({ acted: r.acted, moved: r.moved, text: clear ? '(clear)' : word.slice(0, n), delay, wrong: r.click.id !== r.shown, stale: r.shown !== r.last && r.click.id !== r.last, w250: r.click.id !== r.s250, notMarked: r.pressed.length > 0 && !r.pressed.includes(r.click.id), v: r.v, settle: Math.round(r.lastT - r.down), shown: r.shown, chosen: r.click.id });
}
for (const s of S) { const n = (f) => s.out.filter(f).length; const line = `port ${s.port} ${cpu}x: ${s.out.length} taps | chose the row on screen at finger-down ${n((o) => o.acted && !o.wrong)} | CHOSE ANOTHER ROW ${n((o) => o.acted && o.wrong)} | ignored, would have been another row ${n((o) => !o.acted && o.wrong)} | ignored although the row was right ${n((o) => !o.acted && !o.wrong)} (of these after the new rows were drawn: ${n((o) => !o.acted && !o.wrong && o.moved !== null && o.moved < 0)}) | problems ${s.problems.length}`; console.log(line); for (const o of s.out) console.log('  ', JSON.stringify(o)); }
await browser.close();
