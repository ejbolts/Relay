// All of Chromium's processor time (not only the main thread) while Home is left alone: node cpuidle.mjs account
import { launch, home, logger } from './common.mjs';
import { readdirSync, readFileSync } from 'node:fs';
const [account] = process.argv.slice(2);
const stat = (pid) => { const s = readFileSync(`/proc/${pid}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); return { ppid: +f[1], cpu: +f[11] + +f[12], cmd: readFileSync(`/proc/${pid}/cmdline`, 'utf8') }; };
const tree = (root) => { const all = new Map(); for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { all.set(+d, stat(d)); } catch {} const out = {}; const kids = (p) => { for (const [k, v] of all) if (v.ppid === p) { const t = /--type=([a-z-]+)/.exec(v.cmd)?.[1] ?? 'browser'; out[t] = (out[t] ?? 0) + v.cpu; kids(k); } }; const r = all.get(root); out.browser = r.cpu; kids(root); return out; };
const S = []; for (const port of [8283, 8284]) { const b = await launch(); const p = await home(b, port, account); await p.page.addStyleTag({ content: 'dialog:not(.live-workout-sheet){display:none!important}' }); S.push({ port, b, p, out: {} }); }
const pidOf = async (b) => { const s = await b.newBrowserCDPSession(); const { processInfo } = await s.send('SystemInfo.getProcessInfo'); return processInfo.find((x) => x.type === 'browser').id; };
for (const s of S) s.pid = await pidOf(s.b);
const measure = async (s, k) => { const a = tree(s.pid); await s.p.page.waitForTimeout(5000); const b = tree(s.pid); const d = Object.fromEntries(Object.keys(b).map((t) => [t, (b[t] - (a[t] ?? 0)) * 10])); const row = { total: Object.values(d).reduce((x, y) => x + y, 0), renderer: d.renderer ?? 0, gpu: d['gpu-process'] ?? 0 }; (s.out[k] ??= []).push(row); };
const css = (s, text) => s.p.page.evaluate((text) => { let e = document.getElementById('zz'); if (!e) { e = document.createElement('style'); e.id = 'zz'; document.head.append(e); } e.textContent = text; }, text);
const RING = '.calendar-today-ring::after, .calendar-today-ripple::before { animation-play-state: paused !important; }'; const DOT = '.live-dot, .live-dot::before { animation-play-state: paused !important; }';
for (let i = 0; i < 3; i++) for (const s of S) { await css(s, DOT); await measure(s, 'Home: only the ring runs'); await css(s, RING); await measure(s, 'Home: only the dot runs'); await css(s, RING + DOT); await measure(s, 'Home: neither'); await css(s, ''); }
for (const s of S) { await logger(s.p).catch((e) => console.log(String(e).slice(0, 100))); await s.p.page.waitForTimeout(1500); }
for (let i = 0; i < 3; i++) for (const s of S) { await css(s, ''); await measure(s, 'workout covers Home'); await css(s, '[inert] *, [inert] *::before, [inert] *::after, [inert]::before { animation-play-state: paused !important; }'); await measure(s, 'workout, inert paused'); await css(s, ''); }
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const k of Object.keys(S[0].out)) console.log(k.padEnd(22), S.map((s) => { const r = s.out[k]; return `${s.port}: total ${med(r.map((x) => x.total))} (${Math.min(...r.map((x) => x.total))}-${Math.max(...r.map((x) => x.total))}) renderer ${med(r.map((x) => x.renderer))} gpu ${med(r.map((x) => x.gpu))}`; }).join('   | '));
for (const s of S) await s.b.close();
