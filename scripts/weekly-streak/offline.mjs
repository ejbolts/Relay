// Finish a workout without a connection: the streak counts it once, before and after it is sent.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
import { mkdirSync } from 'node:fs';
mkdirSync('shots/offline', { recursive: true });
const { page, context, close, problems } = await open({ port: 8271, account: 'sample-offline-c', device: '390x844' });
page.setDefaultTimeout(90000);
await page.addLocatorHandler(page.locator('dialog.weekly-review-popup, .unlock-spotlight').first(), () => calm(page, 2));
const header = () => page.locator('.week-card header').innerText().then((t) => t.replace(/\n/g, ' | '));
const say = async (what) => { console.log(what.padEnd(44), await header()); await page.locator('.week-card').screenshot({ path: `shots/offline/${what.replace(/\W+/g, '-')}.png` }).catch(() => {}); };
const until = (text) => page.waitForFunction((text) => document.querySelector('.week-card header')?.textContent.includes(text), text);
const workout = async () => {
  await page.locator('.next-session-actions .primary').first().click();
  await page.locator('.workout-browser .row-complete-button').first().waitFor(); await page.waitForTimeout(1500);
  await page.locator('.workout-browser .row-complete-button:not(.done)').first().click(); await page.waitForTimeout(900);
  await page.locator('.live-workout-finish').first().click();
  const sure = page.locator('.popup-primary-action', { hasText: 'Finish workout' }); await sure.waitFor(); await page.waitForTimeout(500); await sure.click();
  await page.locator('.finished-workout-popup').waitFor(); await page.waitForTimeout(800);
  await page.locator('.finished-workout-popup .popup-primary-action').click(); await page.waitForTimeout(1200);
};
try {
  await until('workouts'); await calm(page); await say('1 opened, nothing this week');
  await context.setOffline(true); await workout();
  await say('2 finished offline, waiting to be sent');
  const calendar = async (what) => { await page.locator('.week-card-switch').click(); await page.waitForTimeout(800); console.log(what.padEnd(44), (await page.locator('.week-card .consistency-stats').innerText()).replace(/\n/g, ' ')); await page.locator('.week-card-switch').click(); await page.waitForTimeout(500); };
  await calendar('  calendar side');
  await workout(); await say('3 a second one offline');
  await context.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event('online')));
  for (let i = 0; i < 60; i += 1) { const d = await context.request.get('http://127.0.0.1:8271/api/dashboard').then((r) => r.json()); if (d.workouts_this_week === 2) { console.log('  server', JSON.stringify(d.week_streak), i); break; } await page.waitForTimeout(1500); }
  await page.waitForTimeout(6000); await calm(page, 3); await say('4 sent, the server has both');
  await page.reload(); await until('workouts'); await calm(page); await say('5 opened again');
} catch (error) { console.log('ERROR', String(error).slice(0, 500)); await page.screenshot({ path: 'shots/offline/error.png' }); }
console.log('problems:', problems);
await close();
