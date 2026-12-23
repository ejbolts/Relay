// Which copy of each profile photo loads, and how large it is drawn: node avatars.mjs port account dpr
import { launch, phone, shut } from './common.mjs';
const [port, account, dpr] = process.argv.slice(2); const b = await launch();
const p = await phone(b, port, account, { contextExtra: { deviceScaleFactor: +dpr } }); const { page } = p;
let bytes = 0; const urls = new Map(); page.on('response', async (r) => { const u = r.url(); if (/profile-photo|avatar|photo/.test(u) && /image/.test(r.headers()['content-type'] ?? '')) { const n = (await r.body().catch(() => Buffer.alloc(0))).length; urls.set(u, n); } });
const list = async (where) => { await page.waitForTimeout(1800); const r = await page.evaluate(() => { const o = {}; for (const i of document.querySelectorAll('.has-photo > img')) { if (!i.checkVisibility() || !i.naturalWidth) continue; const w = i.getBoundingClientRect().width; const px = /variant=small/.test(i.currentSrc) ? 192 : 512; const k = [i.parentElement.className.replace(/has-photo|avatar-bordered|avatar-grade-\d+|undefined/g, '').trim(), Math.round(w), px, i.sizes].join(' | '); o[k] = (o[k] ?? 0) + 1; } return o; }); const dp = +dpr; for (const [k, n] of Object.entries(r)) { const [c, w, px, s] = k.split(' | '); const need = w * dp; console.log(where.padEnd(12), `${n}x`, c.slice(0, 50).padEnd(50), `drawn ${w}px = ${Math.round(need)} dpx, loaded ${px}`, `sizes ${s}`, need <= 192 && +px === 512 ? 'TOO BIG' : need > 192 && +px === 192 ? 'SOFT' : 'ok'); } };
await page.goto(p.base + '/'); await page.waitForSelector('.next-session h2, .live-session', { timeout: 60000 }); await shut(page, 6000);
await page.evaluate(() => scrollTo(0, 99999)); await list('Home');
const go = (sel, t) => page.evaluate(([s, t]) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility() && (!t || ((x.getAttribute('aria-label') ?? '') + x.textContent).includes(t))); e?.click(); return !!e; }, [sel, t]);
await go('.app-tab', 'Social'); await page.waitForTimeout(1500); await list('Social');
await go('button', 'Friends'); await list('Friends');
console.log('comments', await go('.app-tab', 'Social'), await go('button', 'Feed'), await go('button[aria-label*="comment"]', '')); await list('Comments');
await go('button[aria-label*="otifications"]', ''); await go('.app-tab', 'Home'); await page.waitForTimeout(800); await go('.follow-notification-button', ''); await list('Notifications'); await shut(page, 800);
await go('.app-tab', 'Training'); await page.waitForTimeout(1200); await go('button', 'Exercises'); await page.waitForTimeout(1500); console.log('exercise', await go('.exercise-list-row button, .exercise-summary-row, .exercise-row button, .progress-screen li button', '')); await list('Exercise');
await page.screenshot({ path: `shots/av-ex-${dpr}.png` });
await b.close();
