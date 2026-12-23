// Main-thread work and all of Chromium's processor time per 5 s left alone, base and new taking turns.
// node idle.mjs account rounds state[,state]
import { launch, home } from '/tmp/relay-review/b-ch2/common.mjs';
import { readdirSync, readFileSync, appendFileSync } from 'node:fs';
const [account, rounds = '3', which = 'both,ring,dot,away,none,workout'] = process.argv.slice(2);
const stat = (pid) => { const s = readFileSync(`/proc/${pid}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); return { ppid: +f[1], cpu: +f[11] + +f[12], cmd: readFileSync(`/proc/${pid}/cmdline`, 'utf8') }; };
const tree = (root) => { const all = new Map(); for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { all.set(+d, stat(d)); } catch {} const out = {}; const kids = (p) => { for (const [k, v] of all) if (v.ppid === p) { const t = /--type=([a-z-]+)/.exec(v.cmd)?.[1] ?? 'browser'; out[t] = (out[t] ?? 0) + v.cpu; kids(k); } }; out.browser = all.get(root).cpu; kids(root); return out; };
const S = [];
for (const [port, tag] of [[8265, 'base'], [8266, 'new']]) { const b = await launch(); const p = await home(b, port, account); await p.page.addStyleTag({ content: 'dialog:not(.live-workout-sheet){display:none!important}' }); await p.cdp.send('Performance.enable'); const s = await b.newBrowserCDPSession(); const pid = (await s.send('SystemInfo.getProcessInfo')).processInfo.find((x) => x.type === 'browser').id; S.push({ port, tag, b, p, pid, out: {} }); }
const press = async (s, sel) => { await s.p.page.evaluate((q) => document.querySelector(q)?.click(), sel); await s.p.page.waitForTimeout(1500); };
const css = (s, text) => s.p.page.evaluate((text) => { let e = document.getElementById('zz'); if (!e) { e = document.createElement('style'); e.id = 'zz'; document.head.append(e); } e.textContent = text; }, text);
const RING = '.calendar-today-ring::after, .outline-ripple::before { animation-play-state: paused !important; }'; const DOT = '.live-dot, .live-dot::before { animation-play-state: paused !important; }';
const names = (s) => s.p.page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).map((a) => `${a.animationName}${a.effect.pseudoElement ?? ''}:${a.playState}`).join(' '));
const task = async (s) => Object.fromEntries((await s.p.cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
const measure = async (s, k) => { await s.p.page.waitForTimeout(500); if (!s.out[k]) console.log(s.tag, k, '|', await names(s)); const a = tree(s.pid), m = await task(s); await s.p.page.waitForTimeout(5000); const n = await task(s), b = tree(s.pid); const d = Object.fromEntries(Object.keys(b).map((t) => [t, (b[t] - (a[t] ?? 0)) * 10])); (s.out[k] ??= []).push({ total: Object.values(d).reduce((x, y) => x + y, 0), renderer: d.renderer ?? 0, gpu: d['gpu-process'] ?? 0, main: Math.round((n.TaskDuration - m.TaskDuration) * 1000), style: n.RecalcStyleCount - m.RecalcStyleCount }); };
const scroll = (s, how) => s.p.page.evaluate((how) => { const e = [...document.querySelectorAll('.calendar-today-ring')].find((x) => x.checkVisibility()); if (how === 'ring') e?.scrollIntoView({ block: 'center', behavior: 'instant' }); else scrollTo({ top: 99999, behavior: 'instant' }); }, how);
// A workout under way, so that the dot is there; then back to Home.
for (const s of S) { await s.p.page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click()); await s.p.page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await s.p.page.waitForTimeout(3000); await press(s, '.workout-sheet-grab'); }
const has = (k) => which.split(',').includes(k);
for (let i = 0; i < +rounds; i++) for (const s of i % 2 ? [...S].reverse() : S) {
  await scroll(s, 'ring');
  if (has('both')) { await css(s, ''); await measure(s, 'Home, ring and dot'); }
  if (has('ring')) { await css(s, DOT); await measure(s, 'Home, only the ring'); }
  if (has('dot')) { await css(s, RING); await measure(s, 'Home, only the dot'); }
  if (has('away')) { await css(s, DOT); await scroll(s, 'away'); await measure(s, 'Home, only the ring, scrolled away'); await scroll(s, 'ring'); }
  if (has('none')) { await css(s, RING + DOT); await measure(s, 'Home, neither'); }
  await css(s, '');
  if (has('workout')) { await press(s, '.app-tab-start.live'); await s.p.page.waitForTimeout(1000); await measure(s, 'Workout open over Home'); await press(s, '.workout-sheet-grab'); }
}
const col = (a, k) => { const v = a.map((x) => x[k]).sort((x, y) => x - y); return `${v[v.length >> 1]} (${v[0]}-${v.at(-1)})`; };
for (const k of Object.keys(S[0].out)) for (const s of S) console.log(`${k.padEnd(36)} ${s.tag.padEnd(5)} all ${col(s.out[k], 'total').padEnd(20)} main thread ${col(s.out[k], 'main').padEnd(18)} drawing ${col(s.out[k], 'gpu').padEnd(18)} styles ${col(s.out[k], 'style')}`);
appendFileSync('idle.jsonl', JSON.stringify({ account, at: new Date().toISOString(), out: S.map((s) => [s.tag, s.out]) }) + '\n');
for (const s of S) await s.b.close();
