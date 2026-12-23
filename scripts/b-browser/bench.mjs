/**
 * Before/after browser measurements for the Relay web app, on a production build and a phone-sized
 * Chromium (390x844 at 3x, touch) with the CPU slowed. Prints one JSON line per metric:
 *   {"metric":"tab.Training.repeat.ready","account":"sample-heavy","cpu":4,"unit":"ms","median":..,"min":..,"max":..,"n":5}
 *
 *   node bench.mjs --port 8121 --account sample-heavy --runs 5 [--cpu 4] [--only open,tabs,screens,workout,finish,scroll,idle,memory]
 *
 * --keep-live leaves a workout that is already live in the account (sample-edge has one); otherwise it is put away.
 * Run it alone on the timing cores: python3 /home/user/Relay/measure/server/lock.py node bench.mjs ...
 * Restart the server (tools/serve.sh) before each build measured: finishing workouts is undone, but a
 * fresh copy of the sample data keeps both sides equal.
 *
 * What the numbers mean
 *   *.ready    finger lifted -> the frame that first shows the finished screen (its predicate is below)
 *   *.inp      the browser's own input-to-next-paint for that tap (Event Timing)
 *   *.long     long tasks (50 ms+) from the tap until the page has been quiet for 0.6 s
 *   *.worst    longest gap between two frames in that time
 *   open.*     from navigation start
 *   idle.*     nobody touches the phone: share of the time the main thread is busy, and style passes a second
 *   env.fixed-work  a fixed sum at the start and end; only compare runs whose values agree within a few percent
 */
import { parseArgs } from 'node:util';
import { launch, phone, clearPrompts, settle, tap, stat, centre, PASSWORD } from './benchlib.mjs';

const { values: o } = parseArgs({ options: {
  port: { type: 'string', default: '8121' }, account: { type: 'string', default: 'sample-regular' },
  runs: { type: 'string', default: '5' }, cpu: { type: 'string', default: '4' }, only: { type: 'string', default: '' }, verbose: { type: 'boolean', default: false }, 'keep-live': { type: 'boolean', default: false },
} });
const runs = Number(o.runs), cpu = Number(o.cpu), port = Number(o.port), account = o.account;
const wanted = (name) => !o.only || o.only.split(',').includes(name);
const samples = new Map();
const add = (metric, value, unit = 'ms', digits = 0) => { const s = samples.get(metric) ?? { values: [], unit, digits }; s.values.push(value); samples.set(metric, s); };
const flush = () => { for (const [metric, s] of samples) console.log(JSON.stringify({ metric, account, cpu, unit: s.unit, ...stat(s.values, s.digits) })); samples.clear(); };
const addTap = (name, r) => { add(`${name}.ready`, r.ready); add(`${name}.inp`, r.inp); add(`${name}.long`, r.long); add(`${name}.worst`, r.worst); if (o.verbose) console.error(name, JSON.stringify({ ...r, loaf: undefined })); };

let p, page, cdp;
const browser = await launch();
process.on('uncaughtException', async (e) => { console.error(String(e.stack).slice(0, 900)); flush(); await page?.screenshot({ path: '/tmp/relay-review/b-browser/shots/bench-error.png' }).catch(() => {}); process.exit(1); });

/* ---------- what counts as "Home shows real data" ---------- */
const openingProbe = () => {
  const m = (window.__o = {}); let last = '';
  const look = () => {
    const now = performance.now(); const home = document.querySelector('.today-screen .next-session h2, .today-screen .live-session'); const splash = document.getElementById('startup-splash');
    const covered = splash && !splash.classList.contains('is-leaving');
    if (!covered && m.uncovered === undefined) m.uncovered = now;
    if (home && !covered) {
      const pending = document.querySelectorAll('.today-screen .pending-value').length;
      if (m.home === undefined) m.home = now;
      if (pending === 0 && m.real === undefined) m.real = now;
      // What is on the first screenful, so a figure or card that changes later is seen.
      const text = [...document.querySelectorAll('.today-screen section, .today-screen .pulse-kpi')].filter((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.height > 0; }).map((e) => e.textContent).join('|');
      if (text !== last) { last = text; m.changes = (m.changes ?? -1) + 1; m.final = now; }
    }
    if (now < 12000) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
async function opening(page, base, name) {
  let requests = 0, bytes = 0; const count = (r) => { if (r.url().includes('/api/')) requests += 1; }; page.on('request', count);
  await page.goto(`${base}/`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__o?.real !== undefined, null, { timeout: 60000, polling: 100 });
  await page.waitForTimeout(500); await settle(page, 1500, 15000);
  const r = await page.evaluate(() => { const m = window.__m, t = window.__o; const end = Math.max(0, ...m.tasks.map(([s, d]) => s + d)); return { fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime, home: t.home, real: t.real, final: t.final, changes: t.changes, busyUntil: end, long: m.tasks.reduce((s, x) => s + x[1], 0), longest: Math.max(0, ...m.tasks.map((x) => x[1])), shift: m.shift }; });
  page.off('request', count);
  add(`${name}.first-paint`, r.fcp); add(`${name}.home-real-data`, r.real); add(`${name}.home-last-change`, r.final); add(`${name}.home-changes-after-shown`, r.changes, 'count');
  add(`${name}.busy-until`, r.busyUntil); add(`${name}.long-tasks`, r.long); add(`${name}.longest-task`, r.longest); add(`${name}.layout-shift`, r.shift, 'score', 3); add(`${name}.api-requests`, requests, 'count');
}
const primed = async (p) => {
  await p.page.goto(`${p.base}/`);
  await p.page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 60000 });
  await p.page.waitForFunction(async () => { for (const k of await caches.keys()) if ((await (await caches.open(k)).keys()).length > 120) return true; return false; }, null, { timeout: 60000, polling: 500 });
  await clearPrompts(p.page, 2500); await settle(p.page, 2000);
};

/** Puts away the account's live workout on the server, from a page without the app running. */
async function discardLive() {
  const c = await phone(browser, port, account); const api = c.context.request;
  const live = await (await api.get(`${c.base}/api/active-workout`)).json();
  if (live.draft) await api.put(`${c.base}/api/active-workout`, { data: { revision: live.revision, base: live.draft, draft: null }, headers: { origin: c.base } });
  await c.context.close();
}
// The first visit ever may bring celebrations and tips; put them away before anything is timed.
{ const first = await phone(browser, port, account); await first.page.goto(`${first.base}/`); await first.page.waitForSelector('.app-tab'); await clearPrompts(first.page, 7000);
  // A workout left live by an earlier, interrupted run would change every number.
  await first.context.close(); if (!o['keep-live']) await discardLive(); }

/** How fast this machine is right now: a fixed sum, slowed like the app. Compare runs only when these agree. */
async function calibrate() {
  const c = await browser.newContext(); const q = await c.newPage(); const d = await c.newCDPSession(q); await d.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  for (let i = 0; i < 5; i += 1) add('env.fixed-work', await q.evaluate(() => { const t = performance.now(); let x = 0; for (let n = 0; n < 4e7; n += 1) x = (x + n * 7) % 1000003; window.__x = x; return performance.now() - t; }));
  await c.close(); flush();
}
await calibrate();

if (wanted('open')) {
  for (let i = 0; i < runs; i += 1) { const p = await phone(browser, port, account, { cpu, init: openingProbe }); await opening(p.page, p.base, 'open.cold'); await p.context.close(); }
  const p = await phone(browser, port, account); await primed(p); await p.page.close();
  for (let i = 0; i < runs; i += 1) {
    const page = await p.context.newPage(); await page.addInitScript(openingProbe); const cdp = await p.context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await opening(page, p.base, 'open.warm');
    // Return from the background: hidden for 3 s, then shown again.
    await page.evaluate(() => { let state = 'visible'; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' }); window.__see = (s) => { state = s; document.dispatchEvent(new Event('visibilitychange')); }; window.__see('hidden'); });
    await page.waitForTimeout(3000);
    let asked = 0; const c = (r) => { if (r.url().includes('/api/')) asked += 1; }; page.on('request', c);
    await page.evaluate(() => { window.__m.tasks.length = 0; window.__t = performance.now(); window.__see('visible'); window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(400); await settle(page, 1500, 10000);
    const r = await page.evaluate(() => ({ long: window.__m.tasks.reduce((s, x) => s + x[1], 0) })); add('open.resume.long-tasks', r.long); add('open.resume.api-requests', asked, 'count');
    await page.close();
  }
  await p.context.close(); flush();
}

/* ---------- everything else happens in one warmed-up app ---------- */
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const nth = ([sel, n]) => [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility())[n];
const shows = (sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.checkVisibility()); return !!e && e.getBoundingClientRect().height > 0; };
const READY = {
  Home: () => { const e = document.querySelector('.today-screen .next-session, .today-screen .live-session'); return !!e?.checkVisibility(); },
  Training: () => { const e = document.querySelector('.history-screen'); return !!e?.checkVisibility() && !!e.querySelector('.calendar-day, .exercise-list-open, .exercise-progress-detail'); },
  Social: () => { const e = document.querySelector('.social-screen'); return !!e?.checkVisibility() && !!e.querySelector('.feed-card-title'); },
  Body: () => { const e = document.querySelector('.body-screen'); return !!e?.checkVisibility() && !e.querySelector('.pending-value, .skeleton'); },
};
const T = (find, ready, more) => tap(page, cdp, find, ready, more);
const tab = (name) => T(byText, READY[name], { arg: ['.app-tab', name] });
const back = async () => { await page.goBack(); await page.waitForTimeout(150); await settle(page, 400); };
async function start(speed = cpu) {
  p = await phone(browser, port, account); ({ page, cdp } = p); await primed(p); await p.throttle(speed); await settle(page, 800);
}

if (wanted('tabs')) {
  for (let i = 0; i < Math.min(3, runs); i += 1) { await start(); for (const name of ['Training', 'Social', 'Body', 'Home']) addTap(`tab.${name}.first`, await tab(name)); await p.context.close(); }
  await start(); for (const name of ['Training', 'Social', 'Body', 'Home']) await tab(name);
  for (let i = 0; i < runs; i += 1) for (const name of ['Training', 'Social', 'Body', 'Home']) addTap(`tab.${name}.repeat`, await tab(name));
  await p.context.close(); flush();
}

if (wanted('screens')) {
  for (let i = 0; i < Math.min(3, runs); i += 1) {
    await start();
    addTap('settings.first', await T(byText, () => { const e = document.querySelector('.settings-category-card'); return !!e?.checkVisibility(); }, { arg: ['button', 'Settings'] }));
    addTap('settings.group', await T(byText, () => !document.querySelector('.settings-category-card')?.checkVisibility() && location.hash === '#settings', { arg: ['.settings-category-card', 'Training'] }));
    for (let n = 0; n < 2; n += 1) { const at = await centre(page, byText, ['.overlay-header-back', '']); await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(300); } await settle(page, 400);
    addTap('own-profile.first', await T(byText, () => { const e = document.querySelector('.profile-screen .profile-collection-button'); return !!e?.checkVisibility() && !!document.querySelector('.profile-screen .calendar-day')?.checkVisibility(); }, { arg: ['.profile-button', 'Profile'] }));
    addTap('collection.first', await T(byText, () => !!document.querySelector('.border-picker .border-tile')?.checkVisibility(), { arg: ['.profile-collection-button', 'Collection'] }));
    await page.keyboard.press('Escape'); await page.waitForTimeout(500); if (await page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].some((d) => d.checkVisibility()))) await clearPrompts(page, 600);
    await back(); await p.context.close();
  }
  await start(); await tab('Training');
  addTap('exercises.first', await T(byText, () => !!document.querySelector('.exercise-list-open')?.checkVisibility(), { arg: ['.history-screen button', 'Exercises'] }));
  for (let i = 0; i < runs; i += 1) {
    addTap('exercise-progress.open', await T(nth, () => { const e = document.querySelector('.exercise-progress-detail'); return !!e?.checkVisibility() && !!e.querySelector('.exercise-progress-chart svg path, .exercise-progress-chart svg polyline') && !!e.querySelector('.progress-sessions li, .progress-sessions button'); }, { arg: ['.exercise-list-open', 2 + (i % 7)] }));
    addTap('exercise-progress.close', await T(byText, () => !!document.querySelector('.exercise-list-open')?.checkVisibility(), { arg: ['.overlay-header-back', 'Back'] }));
  }
  await T(byText, () => !!document.querySelector('.history-card-summary')?.checkVisibility(), { arg: ['.history-screen button', 'Sessions'] });
  for (let i = 0; i < runs; i += 1)
    addTap('history-card.expand', await T(nth, (n) => !!document.querySelector('.history-card.open')?.checkVisibility() && document.querySelector('.history-card.open').getBoundingClientRect().height > 120 && [...document.querySelectorAll('.history-card')].filter((e) => e.checkVisibility())[n]?.classList.contains('open'), { arg: ['.history-card-summary', i], readyArg: i }));
  for (let i = 0; i < runs; i += 1)
    addTap('history.next-page', await T(byText, (n) => [...document.querySelectorAll('.history-screen .pagination-page[aria-current]')].find((e) => e.checkVisibility())?.textContent.trim() === String(n), { arg: ['.pagination-arrow', 'Next workout history'], readyArg: i + 2 }));
  addTap('calendar.load-earlier', await T(byText, () => true, { arg: ['button', 'Load earlier months'] }).catch(() => ({ ready: NaN, inp: NaN, long: NaN, worst: NaN })));
  await p.context.close(); await start(); await tab('Social'); await page.waitForFunction(() => document.querySelector('.friends-rail-person')?.checkVisibility(), null, { timeout: 20000 });
  for (let i = 0; i < runs; i += 1) {
    addTap('friend-profile.open', await T(nth, () => { const e = [...document.querySelectorAll('.profile-screen, .shared-profile-screen, .cached-tab-panel')].find((x) => x.checkVisibility() && x.querySelector('.profile-collection-button')); return !!e && !!e.querySelector('.calendar-day.trained'); }, { arg: ['.friends-rail-person', i % 4] }));
    await back();
  }
  await p.context.close(); flush();
}

if (wanted('workout')) {
  await start();
  for (let i = 0; i < runs; i += 1) {
    addTap('workout.start', await T(byText, () => !!document.querySelector('.workout-browser .row-complete-button, .workout-browser .live-workout-finish')?.checkVisibility(), { arg: ['.next-session-actions .primary', 'Start workout'] }));
    await clearPrompts(page, 800);
    for (let n = 0; n < 2; n += 1) addTap('workout.tick-set', await T(byText, (n) => document.querySelectorAll('.workout-browser .row-complete-button.done').length > n, { arg: ['.workout-browser .row-complete-button:not(.done)', 'Complete set'], readyArg: n }));
    const sets = await page.evaluate(() => document.querySelectorAll('.workout-browser .row-complete-button').length);
    addTap('workout.add-set', await T(byText, (n) => document.querySelectorAll('.workout-browser .row-complete-button').length > n, { arg: ['.add-set-button', 'Add set'], readyArg: sets }));
    await T(byText, () => ['INPUT'].includes(document.activeElement?.tagName), { arg: ['.workout-browser .completed-set-weight', 'Edit weight'] }).then((r) => addTap('workout.edit-weight', r));
    if (await page.evaluate(() => document.activeElement?.tagName === 'INPUT')) {
      for (const key of '87') {
        await page.evaluate(() => { window.__m.events.length = 0; window.__m.tasks.length = 0; });
        await page.keyboard.press(key); await page.waitForTimeout(500);
        const r = await page.evaluate(() => ({ inp: Math.max(0, ...window.__m.events.map((e) => e[2])), long: window.__m.tasks.reduce((s, x) => s + x[1], 0) })); add('workout.type-weight.inp', r.inp); add('workout.type-weight.long', r.long);
      }
      await page.evaluate(() => document.activeElement.blur()); await settle(page, 500);
    }
    addTap('picker.open', await T(byText, () => document.querySelectorAll('.exercise-picker .exercise-option').length > 5 && document.querySelector('.exercise-option').checkVisibility(), { arg: ['.workout-browser button', 'Add exercise'] }));
    await page.evaluate(() => document.querySelector('.exercise-picker input')?.focus());
    for (const key of 'cur') {
      await page.evaluate(() => { window.__m.events.length = 0; window.__m.tasks.length = 0; });
      await page.keyboard.press(key); await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({ inp: Math.max(0, ...window.__m.events.map((e) => e[2])), long: window.__m.tasks.reduce((s, x) => s + x[1], 0) })); add('picker.type.inp', r.inp); add('picker.type.long', r.long);
    }
    addTap('picker.close', await T(byText, () => !document.querySelector('.exercise-picker')?.checkVisibility(), { arg: ['.exercise-picker button', 'Close'] }));
    // Minimise and reopen the live workout.
    addTap('workout.minimise', await T(byText, READY.Home, { arg: ['.workout-sheet-grab', 'Minimise'] })); await page.waitForTimeout(400);
    addTap('workout.resume', await T(byText, () => !!document.querySelector('.workout-browser .live-workout-finish')?.checkVisibility() && document.querySelector('.workout-browser .live-workout-finish').getBoundingClientRect().top < innerHeight && location.hash === '#log', { arg: ['.live-session button', 'Resume'] })); await page.waitForTimeout(400);
    // Discard it over the app's own server copy, so each run starts from the same data.
    await page.evaluate(async () => { const live = await (await fetch('/api/active-workout')).json(); await fetch('/api/active-workout', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ revision: live.revision, base: live.draft, draft: null }) }); for (const k of Object.keys(localStorage)) if (/draft|active-workout/i.test(k)) localStorage.removeItem(k); });
    await p.throttle(1); await page.goto('about:blank'); await page.goto(`${p.base}/#dashboard`); await page.waitForSelector('.next-session h2'); await clearPrompts(page, 2000); await settle(page, 1500); await p.throttle(cpu); await settle(page, 600);
  }
  await p.context.close(); flush();
}

if (wanted('finish')) {
  for (let i = 0; i < Math.min(3, runs); i += 1) {
    await start();
    const before = new Set(await page.evaluate(async () => (await (await fetch('/api/workouts/snapshot')).json()).workouts.map((w) => w.id)));
    await T(byText, () => !!document.querySelector('.workout-browser .row-complete-button')?.checkVisibility(), { arg: ['.next-session-actions .primary', 'Start workout'] }); await clearPrompts(page, 800);
    // The first set is a warm-up; a workout needs a working set to finish without a question.
    for (let n = 0; n < 3; n += 1) await T(byText, (n) => document.querySelectorAll('.workout-browser .row-complete-button.done').length > n, { arg: ['.workout-browser .row-complete-button:not(.done)', 'Complete set'], readyArg: n });
    addTap('workout.finish-tap', await T(byText, () => [...document.querySelectorAll('.popup-dialog button')].some((b) => b.checkVisibility() && b.textContent.trim() === 'Finish workout'), { arg: ['.live-workout-finish', 'Finish'] }));
    addTap('workout.finish-confirm', await T(byText, () => !!document.querySelector('.today-screen')?.checkVisibility() && location.hash === '#dashboard' && !document.querySelector('.workout-browser')?.checkVisibility(), { arg: ['.popup-primary-action', 'Finish workout'] }));
    await page.waitForTimeout(1500);
    await page.evaluate(async (had) => { for (const w of (await (await fetch('/api/workouts/snapshot')).json()).workouts) if (!had.includes(w.id)) await fetch(`/api/workouts/${w.id}`, { method: 'DELETE' }); }, [...before]);
    await p.context.close();
  }
  flush();
}

/** Flings the page (or `sel`) up and down by touch and reports how the main thread kept up. */
async function scroll(name, sel, distance = 2400) {
  const at = await page.evaluate((sel) => { const e = sel ? document.querySelector(sel) : null; const r = e?.getBoundingClientRect() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight }; return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, sel);
  await page.evaluate(() => { const m = window.__m; m.tasks.length = 0; m.frames = []; m.recording = true; const tick = (t) => { m.frames.push(t); if (m.recording) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  await cdp.send('Performance.enable'); const a = await metrics();
  for (const d of [-distance, distance]) await cdp.send('Input.synthesizeScrollGesture', { x: at.x, y: at.y, yDistance: d, speed: 2400, gestureSourceType: 'touch', preventFling: true });
  const b = await metrics();
  const r = await page.evaluate(() => { const m = window.__m; m.recording = false; const g = m.frames.slice(1).map((t, i) => t - m.frames[i]); return { fps: (g.length * 1000) / (m.frames.at(-1) - m.frames[0]), worst: Math.max(...g), long: m.tasks.reduce((s, x) => s + x[1], 0) }; });
  add(`scroll.${name}.fps`, r.fps, 'fps', 1); add(`scroll.${name}.worst`, r.worst); add(`scroll.${name}.long`, r.long); add(`scroll.${name}.style+layout`, (b.RecalcStyleDuration + b.LayoutDuration - a.RecalcStyleDuration - a.LayoutDuration) * 1000); add(`scroll.${name}.script`, (b.ScriptDuration - a.ScriptDuration) * 1000);
}
if (wanted('scroll')) {
  await start();
  for (const name of ['Home', 'Training', 'Social', 'Body']) { if (name !== 'Home') await tab(name); for (let i = 0; i < runs; i += 1) { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200); await scroll(name); } }
  await tab('Home'); await T(byText, () => !!document.querySelector('.profile-screen .calendar-day')?.checkVisibility(), { arg: ['.profile-button', 'Profile'] });
  for (let i = 0; i < runs; i += 1) { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200); await scroll('own-profile'); }
  await p.context.close(); flush();
}

if (wanted('idle')) {
  // Quiet seconds on each screen: main-thread time, frames asked for and animations left running.
  p = await phone(browser, port, account, { init: () => { const raf = window.requestAnimationFrame; window.__raf = 0; window.requestAnimationFrame = (f) => { window.__raf += 1; return raf.call(window, f); }; const si = window.setInterval; window.__intervals = []; window.setInterval = (f, ms, ...a) => { const id = si(f, ms, ...a); window.__intervals.push([id, ms]); return id; }; const ci = window.clearInterval; window.clearInterval = (id) => { window.__intervals = window.__intervals.filter((x) => x[0] !== id); return ci(id); }; } });
  ({ page, cdp } = p); await primed(p); await p.throttle(cpu); await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  for (const name of ['Home', 'Training', 'Social', 'Body', 'Home-live-workout', 'Logger']) {
    if (name === 'Home-live-workout') {
      await tab('Home'); await T(byText, () => true, { arg: ['.next-session-actions .primary', 'Start workout'] }); await clearPrompts(page, 1500);
      await page.touchscreen.tap(...Object.values(await centre(page, byText, ['.workout-sheet-grab', 'Minimise']))); 
    } else if (name === 'Logger') await T(byText, () => true, { arg: ['.live-session button', 'Resume'] });
    else if (name !== 'Home') await tab(name);
    await page.waitForTimeout(3000);
    // Several short windows rather than one long one, so a passing refresh shows up as the maximum.
    for (let i = 0; i < Math.max(5, runs); i += 1) {
      await page.evaluate(() => { window.__raf = 0; }); const a = await metrics(); await page.waitForTimeout(2000); const b = await metrics(); const s = b.Timestamp - a.Timestamp;
      add(`idle.${name}.main-thread-busy`, (100 * (b.TaskDuration - a.TaskDuration)) / s, '%', 1); add(`idle.${name}.style-recalcs`, (b.RecalcStyleCount - a.RecalcStyleCount) / s, 'per s', 1); add(`idle.${name}.raf-calls`, (await page.evaluate(() => window.__raf)) / s, 'per s', 1);
    }
    const r = await page.evaluate(() => ({ running: document.getAnimations().filter((x) => x.playState === 'running').length, intervals: window.__intervals.length }));
    add(`idle.${name}.running-animations`, r.running, 'count'); add(`idle.${name}.intervals`, r.intervals, 'count');
  }
  await p.context.close(); await discardLive(); flush();
}

if (wanted('memory')) {
  await start(1); await cdp.send('HeapProfiler.enable'); await cdp.send('Performance.enable');
  const size = async () => { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(300); await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return { heap: m.JSHeapUsedSize / 1048576, nodes: m.Nodes, listeners: m.JSEventListeners, dom: await page.evaluate(() => document.querySelectorAll('*').length) }; };
  const report = (when, s) => { add(`memory.${when}.heap`, s.heap, 'MB', 1); add(`memory.${when}.dom-elements`, s.dom, 'count'); add(`memory.${when}.nodes-in-memory`, s.nodes, 'count'); add(`memory.${when}.listeners`, s.listeners, 'count'); };
  report('home', await size());
  const quick = async (sel, text, wait = 350) => { const at = await centre(page, byText, [sel, text]).catch(() => null); if (!at) return; await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(wait); };
  const cycle = async () => { for (const t of ['Training', 'Social', 'Body', 'Home']) await quick('.app-tab', t); await quick('.profile-button', 'Profile', 600); await page.goBack(); await page.waitForTimeout(250); await quick('button', 'Settings', 400); await page.goBack(); await page.waitForTimeout(250); await quick('.app-tab', 'Social'); await quick('.friends-rail-person', undefined, 700); await page.goBack(); await page.waitForTimeout(250); await quick('.app-tab', 'Home'); };
  await cycle(); await settle(page, 1000); report('after-1-cycle', await size());
  for (let i = 0; i < 19; i += 1) await cycle();
  await settle(page, 1000); report('after-20-cycles', await size());
  await p.context.close(); flush();
}
await calibrate();
await browser.close();
