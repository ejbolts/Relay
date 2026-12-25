import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const { page, close, problems } = await open({ port: 8411, device: '390x844' });
page.setDefaultTimeout(10000);
const base='http://127.0.0.1:8411';
const all = async () => (await (await page.request.get(`${base}/api/workouts`)).json());
const typed = (await all()).find((w) => w.name === 'Pull workout' && w.start_time === null);
console.log('typed: duration', typed.duration_minutes, typed.start_time, typed.end_time);
try {
  await page.locator('.app-tab-start:visible').first().click(); await page.waitForTimeout(500);
  await page.locator('.start-menu-option[aria-label="Empty workout"]').click();
  await page.locator('.live-workout-sheet').waitFor(); await page.waitForTimeout(1000); await dismissPrompts(page, 600);
  if (!(await page.locator('input[placeholder*="earch"]:visible').count())) { await page.getByRole('button', { name: /add exercise/i }).first().click(); await page.waitForTimeout(700); }
  await page.locator('input[placeholder*="earch"]:visible').last().fill('Zottman'); await page.waitForTimeout(700);
  await page.locator('button:visible', { hasText: 'Zottman Curl test' }).last().click(); await page.waitForTimeout(900);
  const add = page.getByRole('button', { name: /^Add (1|selected|exercise)/i }); if (await add.count()) { await add.last().click(); await page.waitForTimeout(1000); }
  await page.locator('.live-workout-sheet button[aria-label*="set 1" i][aria-label*="omplete" i]:visible').first().click(); await page.waitForTimeout(600);
  await page.getByRole('button', { name: /finish/i }).last().click(); await page.waitForTimeout(4000);
} catch (e) { console.log(e.message.slice(0,300)); }
const today = new Date().toISOString().slice(0,10);
console.log('today:', (await all()).filter((w) => w.workout_date === today).map((w) => [w.name, w.start_time, w.end_time, w.duration_minutes]));
await page.goto(`${base}/`); await page.waitForTimeout(1500);
await page.screenshot({ path: 'after2.png' });
console.log(problems); await close();
