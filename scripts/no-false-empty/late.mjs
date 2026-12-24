// snapshot answers after `hold` ms; Start tapped as soon as offered. What do the sets hold at start and after the answer?
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, hold] = process.argv.slice(2);
const o = await open({ port: Number(port), account: 'sample-regular', device: '390x844', context: { serviceWorkers: 'block' } }); const { page, context, base } = o;
await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'indexeddb,cache_storage' });
let ans = null; const t0 = Date.now();
await context.route('**/api/**', async (r) => { const u = r.request().url(); if (r.request().method() === 'PUT' && u.includes('active-workout')) return; if (/snapshot/.test(u)) { await new Promise(f => setTimeout(f, Number(hold))); ans = Date.now() - t0; } return r.continue().catch(() => {}); });
await page.goto(`${base}/#dashboard`); await page.locator('.next-session-actions button').first().waitFor({ timeout: 40000 }); if (hold === '0') await page.waitForFunction(() => document.querySelector('.tracker-content') && !document.querySelector('.pending-value'), null, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => document.querySelector('.next-session-actions button')?.click()); const tapped = Date.now() - t0;
await page.waitForFunction(() => location.hash === '#log', null, { timeout: 60000, polling: 100 }).catch(() => {}); const at = Date.now() - t0; await page.waitForTimeout(3000);
const look = () => page.evaluate(() => { const c = document.querySelector('.live-workout-sheet'); const lines = c.innerText.split('\n').map(s => s.trim()).filter(Boolean); const i = lines.findIndex(s => /Barbell Bench|Deadlift|Back Squat/.test(s)); return lines.slice(i, i + 60).filter(s => /ago|Target|^\d+(\.\d+)?$|^–$|Bench|Deadlift|Squat/.test(s)).slice(0, 14).join(' '); });
console.log(port, `hold ${hold} tapped ${tapped} logger ${at}`); console.log('  at start:', await look()); await page.waitForTimeout(hold === '0' ? 500 : Math.max(0, Number(hold) + 12000 - (Date.now() - t0))); console.log('  snapshot answered', ans, 'now:', await look()); await page.screenshot({ path: `late-${port}-${hold}.png` });
await o.browser.close();
