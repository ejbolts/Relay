// Shared measuring helpers: a phone-sized Chromium, page probes, and one way of timing a tap.
import { createRequire } from 'node:module';
export const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
export const PASSWORD = 'sample-data-only-1';
const UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
export const CONTEXT = { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA };

export const launch = (args = []) => chromium.launch({ args: ['--disable-background-networking', ...args] });

/** Runs in every page before the app: long tasks, slow frames, input delays, layout shifts, and `__tap`. */
export function probe() {
  const m = (window.__m = { shift: 0, shifts: [], tasks: [], loaf: [], events: [], marks: {} });
  const watch = (type, take, extra = {}) => {
    try { new PerformanceObserver((l) => l.getEntries().forEach(take)).observe({ type, buffered: true, ...extra }); } catch { /* not supported */ }
  };
  watch('layout-shift', (e) => { if (!e.hadRecentInput) { m.shift += e.value; m.shifts.push([Math.round(e.startTime), +e.value.toFixed(4), e.sources?.map((s) => (s.node?.className || s.node?.nodeName || '?').toString().slice(0, 50))]); } });
  watch('longtask', (e) => m.tasks.push([e.startTime, e.duration]));
  watch('long-animation-frame', (e) => m.loaf.push({ start: e.startTime, dur: e.duration, block: e.blockingDuration, render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0, style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0, scripts: e.scripts.map((s) => [s.invoker, Math.round(s.duration), s.sourceFunctionName, s.sourceCharPosition, Math.round(s.forcedStyleAndLayoutDuration)]) }));
  watch('event', (e) => { if (e.interactionId) m.events.push([e.name, e.startTime, e.duration, e.processingStart - e.startTime, e.processingEnd - e.processingStart]); }, { durationThreshold: 16 });
  /** Resolves with the time the frame that first satisfies `ready` was presented. */
  window.__when = (ready, limit = 30000) => new Promise((resolve) => {
    const until = performance.now() + limit;
    const look = () => {
      let ok = false;
      try { ok = ready(); } catch { ok = false; }
      if (ok || performance.now() > until) {
        const c = new MessageChannel();
        c.port1.onmessage = () => resolve(ok ? performance.now() : NaN);
        c.port2.postMessage(0);
      } else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

export async function phone(browser, port, account, { cpu = 1, prompts = false, init, contextExtra = {} } = {}) {
  const context = await browser.newContext({ ...CONTEXT, ...contextExtra });
  const base = `http://127.0.0.1:${port}`;
  if (account) {
    const r = await context.request.post(`${base}/api/auth/login`, { data: { username: account, password: PASSWORD } });
    if (!r.ok()) throw new Error(`sign-in ${r.status()} ${await r.text()}`);
    if (!prompts)
      await context.request.put(`${base}/api/app-notices`, { data: { release_seen: '99.0.0', weekly_review_seen: new Date().toISOString().slice(0, 10) } });
  }
  await context.addInitScript(probe);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  const throttle = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate });
  if (cpu > 1) await throttle(cpu);
  return { context, page, cdp, throttle, base, errors };
}

/** Closes tips and prompts that opened by themselves. */
export async function clearPrompts(page, wait = 1500) {
  const until = Date.now() + wait;
  while (Date.now() < until) {
    await page.evaluate(() => {
      for (const d of document.querySelectorAll('[role="dialog"]')) {
        if (!d.checkVisibility()) continue;
        const b = [...d.querySelectorAll('button')].find((x) => /^(Got it|Skip|Not now|Close|Done|Maybe later|Dismiss)/i.test(x.getAttribute('aria-label') || x.textContent.trim()));
        b?.click();
      }
    });
    await page.waitForTimeout(200);
  }
}

/** Waits until the main thread and network have been quiet for `quiet` ms. */
export async function settle(page, quiet = 600, limit = 20000) {
  await page.evaluate(([quiet, limit]) => new Promise((resolve) => {
    const t0 = performance.now(); let last = t0; let prev = t0;
    const tick = () => {
      const now = performance.now();
      if (now - prev > 60) last = now;
      prev = now;
      if (now - last > quiet || now - t0 > limit) resolve(); else setTimeout(tick, 16);
    };
    tick();
  }), [quiet, limit]);
}

/** Centre of the first visible element that `find` returns, scrolled into view. */
export async function centre(page, find, arg) {
  const at = await page.evaluate(([source, arg]) => {
    const el = (0, eval)(`(${source})`)(arg);
    if (!el) return null;
    let r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight - 100) { el.scrollIntoView({ block: 'center', behavior: 'instant' }); r = el.getBoundingClientRect(); }
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [find.toString(), arg]);
  if (!at) throw new Error(`not found: ${find} ${JSON.stringify(arg)}`);
  return at;
}

/**
 * One real touch on `find`, then the time until `ready` holds on screen.
 * ready: ms from the finger lifting to the frame that first shows the answer.
 * inp: the browser's own input-to-next-paint. long/longest: long tasks until 600 ms quiet.
 */
export async function tap(page, cdp, find, ready, { arg, readyArg, limit = 15000, after = 600, at } = {}) {
  const point = at ?? (await centre(page, find, arg));
  await page.waitForTimeout(80);
  await page.evaluate(([source, readyArg, limit]) => {
    const fn = (0, eval)(`(${source})`);
    const m = window.__m;
    m.t0 = undefined;
    m.tasks.length = 0; m.loaf.length = 0; m.events.length = 0; m.shift = 0; m.shifts.length = 0;
    m.frames = [];
    addEventListener('pointerup', (e) => { m.t0 = e.timeStamp; }, { capture: true, once: true });
    m.recording = true;
    const tick = (t) => { m.frames.push(t); if (m.recording) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    m.done = window.__when(() => m.t0 !== undefined && fn(readyArg), limit);
  }, [ready.toString(), readyArg, limit]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const result = await page.evaluate(async () => { const at = await window.__m.done; return at - window.__m.t0; });
  await settle(page, after, 15000);
  return page.evaluate((ready) => {
    const m = window.__m; m.recording = false;
    const from = m.t0;
    const tasks = m.tasks.filter(([s, d]) => s + d > from);
    const frames = m.frames.filter((t) => t > from);
    const gaps = frames.slice(1).map((t, i) => t - frames[i]);
    return {
      ready, inp: Math.max(0, ...m.events.map((e) => e[2])),
      long: tasks.reduce((s, [, d]) => s + d, 0), longest: Math.max(0, ...tasks.map(([, d]) => d)),
      worst: Math.max(0, ...gaps), shift: m.shift, loaf: m.loaf, shifts: m.shifts,
    };
  }, result);
}

export const median = (v) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const stat = (v, digits = 0) => { const f = v.filter(Number.isFinite); const r = (x) => Number(x.toFixed(digits)); return { median: r(median(f)), min: r(Math.min(...f)), max: r(Math.max(...f)), n: f.length }; };
export const tabButton = (name) => [...document.querySelectorAll('.app-tab')].find((b) => b.textContent.trim() === name);
