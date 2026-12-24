// Tap on Start (workout minimised) to the sheet's first frame, one browser awake at a time.
// node re.mjs rounds variant[,variant] [trace]    variants: see V; run through the timing lane
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { readdirSync, readFileSync, appendFileSync } from 'node:fs';
import { V } from './variants.mjs';
const [rounds = '5', order = 'base,new', trace] = process.argv.slice(2); const account = process.env.ACCOUNT ?? 'sample-heavy';
const { createRequire } = await import('node:module'); const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
const kids = (root) => { const par = new Map(); for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = readFileSync(`/proc/${d}/stat`, 'utf8'); par.set(+d, +s.slice(s.lastIndexOf(')') + 2).split(' ')[1]); } catch {} const out = [root]; for (let i = 0; i < out.length; i++) for (const [k, v] of par) if (v === out[i]) out.push(k); return out; };
const S = [];
const freeze = (s, stop) => { if (process.env.AWAKE) return; for (const p of kids(s.pid)) try { process.kill(p, stop ? 'SIGSTOP' : 'SIGCONT'); } catch {} };
for (const tag of order.split(',')) { const v = V[tag]; const browser = await chromium.launch(); const p = await open({ port: tag.startsWith('base') ? 8265 : 8266, account, device: '390x844', browser }); const { page } = p;
  await page.waitForSelector('.week-strip-day', { timeout: 60000 }); await page.waitForTimeout(2500); await dismissPrompts(page); await page.addStyleTag({ content: '[class*=toast],.relay-tip-nudge,.relay-tip-popover{display:none!important}' + (v?.css ?? '') });
  await page.waitForSelector('.week-strip-day', { timeout: 60000 }); await page.waitForTimeout(1500);
  await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
  await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(3500); await dismissPrompts(page, 3000); await page.evaluate(() => document.querySelector('.app-tab-start.live').click()); await page.waitForTimeout(2000);
  if (v?.js) await page.evaluate(v.js);
  const b = await browser.newBrowserCDPSession(); const pid = (await b.send('SystemInfo.getProcessInfo')).processInfo.find((x) => x.type === 'browser').id;
  const s = { tag, browser, page, pid, cdp: await p.context.newCDPSession(page), up: [], down: [] }; S.push(s); freeze(s, true); }
const tap = async (s, sel, open) => {
  const at = await s.page.evaluate(([sel, open]) => { const r = document.querySelector(sel).getBoundingClientRect(); const m = (window.__m = { down: 0, up: 0, click: 0, dom: 0, frame: 0 }); addEventListener('pointerdown', (e) => { m.down = e.timeStamp; m.downSeen = performance.now(); }, { capture: true, once: true }); addEventListener('pointerup', (e) => { m.up = e.timeStamp; m.upSeen = performance.now(); }, { capture: true, once: true }); addEventListener('click', () => { m.click = performance.now(); }, { capture: true, once: true });
    const panel = [...document.querySelectorAll('.cached-tab-panel')].find((x) => x.querySelector('.week-card')); const o = new MutationObserver(() => { if (panel.inert === open && !m.dom) { m.dom = performance.now(); requestAnimationFrame(() => { m.raf = performance.now(); const c = new MessageChannel(); c.port1.onmessage = () => { m.frame = performance.now(); }; c.port2.postMessage(0); }); o.disconnect(); } }); o.observe(panel, { attributes: true, attributeFilter: ['inert'] }); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, [sel, open]);
  await Promise.all([s.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }), s.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]);
  if (!(await s.page.waitForFunction(() => window.__m.frame, null, { timeout: 8000 }).catch(() => null))) { console.log(s.tag, sel, 'no answer to the tap', JSON.stringify(await s.page.evaluate(() => window.__m)), await s.page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e?.tagName + '.' + e?.className; }, at)); return tap(s, sel, open); } await s.page.waitForTimeout(1500);
  return s.page.evaluate(() => { const m = window.__m; return { seen: m.upSeen - m.up, click: m.click - m.up, dom: m.dom - m.up, raf: m.raf - m.up, frame: m.frame - m.up }; });
};
for (let i = 0; i < +rounds; i++) for (const s of i % 2 ? [...S].reverse() : S) { freeze(s, false); await s.page.waitForTimeout(400); s.down.push(await tap(s, '.workout-sheet-grab', false));
  if (trace && i === +rounds - 1) await s.browser.startTracing(s.page, { path: `r2/trace-${s.tag}.json`, categories: trace === 'full' ? ['-*', 'toplevel', 'cc', 'viz', 'gpu', 'input', 'benchmark', 'latencyInfo', 'devtools.timeline', 'blink', 'cc.debug.scheduler', 'renderer.scheduler', 'disabled-by-default-devtools.timeline', 'disabled-by-default-cc.debug.scheduler', 'disabled-by-default-toplevel.flow', 'disabled-by-default-viz.gpu_composite_time'] : ['-*', 'toplevel', 'cc', 'viz', 'input', 'latencyInfo', 'devtools.timeline'] }).then(() => s.page.waitForTimeout(500));
  await s.page.waitForTimeout(300 + i * 370 % 1700); // another moment of the loops every time
  s.up.push(await tap(s, '.app-tab-start', true)); if (trace && i === +rounds - 1) await s.browser.stopTracing(); freeze(s, true); }
const med = (v) => [...v].sort((a, b) => a - b)[v.length >> 1]; for (const k of ['up', 'down']) for (const s of S) console.log(k.padEnd(5), s.tag.padEnd(10), ['seen', 'click', 'dom', 'frame'].map((n) => `${n} ${Math.round(med(s[k].map((x) => x[n])))}`).join('  '), JSON.stringify(s[k].map((x) => Math.round(x.frame))));
appendFileSync('r2/re.jsonl', JSON.stringify({ at: new Date().toISOString(), out: S.map((s) => [s.tag, s.down, s.up]) }) + '\n'); for (const s of S) { freeze(s, false); await s.browser.close(); }
