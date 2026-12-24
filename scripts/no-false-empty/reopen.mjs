// warm reopening straight on a tab, builds taking turns (order swapped each round). node reopen.mjs ports account rounds tab cpu
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import os from 'node:os';
const [ports, account, rounds, tab, cpu] = process.argv.slice(2); const s = [];
const I = () => { const m = (window.__m = {}); let long = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) long += e.duration; }).observe({ type: 'longtask', buffered: true });
  const vis = (q) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility());
  const look = () => { const t = performance.now(); if (document.querySelector('.app-tab')) { m.app ??= t; const sk = vis('.today-loading-skeleton').length > 0; if (sk) m.outline ??= t; else { m.gone ??= t; const h = vis('.page-header').map((e) => e.innerText).join(' '); if (/\b[1-9][\d,.]* (workouts? logged|check-ins?)/.test(h)) { m.real ??= t; m.long ??= long; } if (/\b0 (workouts logged|check-ins)/.test(h)) m.bad = 1; } } if (!m.real) requestAnimationFrame(look); }; look(); };
for (const port of ports.split(',')) { const o = await open({ port: Number(port), account, device: '390x844' }); await o.context.addInitScript(I); await o.page.waitForTimeout(6000); const cdp = await o.context.newCDPSession(o.page); if (Number(cpu) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(cpu) }); s.push({ port, ...o, rows: [] }); }
for (let n = 0; n <= Number(rounds); n++) for (const o of n % 2 ? [...s].reverse() : s) {
  await o.page.goto('about:blank'); await o.page.goto(`${o.base}/#${tab}`, { waitUntil: 'commit' }); await o.page.waitForFunction(() => window.__m?.real, null, { timeout: 30000, polling: 100 }).catch(() => {}); await o.page.waitForTimeout(2500);
  const r = await o.page.evaluate(() => window.__m); if (n) o.rows.push(r); }
const med = (a) => { a = a.filter((x) => x != null).map(Math.round).sort((x, y) => x - y); const m = a.length % 2 ? a[a.length >> 1] : Math.round((a[a.length / 2] + a[a.length / 2 - 1]) / 2); return a.length ? `${m} (${a[0]}-${a.at(-1)})` : '-'; };
for (const o of s) { console.log(o.port, account, tab, `cpu${cpu} load ${os.loadavg()[0].toFixed(0)}`, ['app', 'gone', 'real', 'long'].map((k) => `${k} ${med(o.rows.map((r) => r[k]))}`).join(' | '), 'bad', o.rows.filter((r) => r.bad).length, JSON.stringify(o.rows.map((r) => Math.round(r.real)))); }
const d = s[1].rows.map((r, i) => r.real - s[0].rows[i].real); console.log(tab, 'paired difference (second - first)', med(d), JSON.stringify(d.map(Math.round))); await s[0].browser.close(); await s[1].browser.close();
