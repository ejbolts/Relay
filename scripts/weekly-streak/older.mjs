// This build with a server from before the field, and Home while its first answer is held back.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
import { mkdirSync } from 'node:fs';
mkdirSync('shots/older', { recursive: true });
const { page, close, context, problems } = await open({ port: 8271, account: 'sample-mwf', device: '390x844', context: { serviceWorkers: 'block' } });
page.setDefaultTimeout(90000);
await page.addLocatorHandler(page.locator('dialog[open]').first(), () => calm(page, 2));
const strip = async (route) => { const answer = await route.fetch(); const text = (await answer.text()).replace(/"week_streak":\{[^}]*\},?/g, ''); await route.fulfill({ response: answer, body: text }); };
await context.route(/\/api\/dashboard/, strip); await context.route(/\/api\/sharing\/profiles\/[^/]+$/, strip);
await page.evaluate(async () => { localStorage.clear(); for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name); });
await page.reload(); await page.waitForFunction(() => /workouts/.test(document.querySelector('.week-card header')?.textContent ?? '')); await calm(page);
const texts = async () => ({ week: (await page.locator('.week-card header').innerText()).replace(/\n/g, ' | ') });
console.log('older server', await texts()); await page.locator('.week-card').screenshot({ path: 'shots/older/week.png' });
await page.locator('.week-card-switch').click(); await page.waitForTimeout(900); console.log('  calendar', (await page.locator('.week-card .consistency-stats').innerText()).replace(/\n/g, ' ')); await page.locator('.week-card').screenshot({ path: 'shots/older/calendar.png' });
await page.locator('[aria-label*="profile" i]:visible').first().click(); await page.locator('.calendar-panel:has(.consistency-header-actions)').waitFor(); console.log('  profile', (await page.locator('.calendar-panel:has(.consistency-header-actions) .consistency-stats').innerText()).replace(/\n/g, ' '));
// The first dashboard answer held back, with nothing saved on the device.
await context.unroute(/\/api\/dashboard/, strip);
let release; const held = new Promise((done) => { release = done; });
await context.route(/\/api\/dashboard/, async (route) => { await held; await route.continue(); });
await page.evaluate(async () => { localStorage.setItem('gym-logger-week-card-view', '"calendar"'); localStorage.setItem('gym-logger-week-card-view', 'calendar'); for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name); });
await page.goto('http://127.0.0.1:8271/'); 
for (let i = 0; i < 12; i += 1) { await page.waitForTimeout(700); const t = await page.evaluate(() => ({ week: document.querySelector('.week-card')?.innerText.replace(/\n/g, ' ').slice(0, 90) ?? null, body: document.body.innerText.replace(/\s+/g, ' ').slice(0, 60) })); if (i % 3 === 2) console.log('held', JSON.stringify(t)); }
await page.screenshot({ path: 'shots/older/held.png' });
release(); await page.waitForFunction(() => /12/.test(document.querySelector('.consistency-stats')?.textContent ?? '')); console.log('answered', (await page.locator('.week-card .consistency-stats').innerText()).replace(/\n/g, ' '));
console.log('problems', problems);
await close();
