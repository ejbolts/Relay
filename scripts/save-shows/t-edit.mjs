// After an edit on a slow line: what does the day's sheet say, second by second?
import { start, watch, btn, signs, say } from './flows.mjs';
const target = +(process.argv[2] ?? 8422), only = process.argv[3] === 'list', secs = +(process.argv[4] ?? 32);
const s = await start({ target, offset: 10000 + Math.floor(Math.random() * 500) * 10 }); const { page, L } = s;
const sheet = page.getByRole('dialog').filter({ hasText: /Training day/i });
await btn(page, 'View 1 workout for Dec 20').click();
await btn(page, '^Edit workout').click();
await page.getByLabel('Workout end time').fill('08:' + (10 + Math.floor(Math.random() * 45))); await page.waitForTimeout(400);
L.reads(10000, only ? /workouts\/snapshot/ : /./); L.t0 = Date.now(); L.log.length = 0;
await page.getByRole('button', { name: 'Save', exact: true }).first().click();
await page.waitForTimeout(900);
const look = async () => {
  if (await sheet.count()) { await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached', timeout: 1500 }); }
  await btn(page, 'View 1 workout for Dec 20').click({ timeout: 1500 });
  return { length: (await sheet.innerText({ timeout: 1500 })).match(/Pull · [^·]+/)?.[0], signs: await signs(page) };
};
await watch(page, secs, look);
say(L.log.filter((r) => r.b > 0 || r.lost).map((r) => `${r.s}→${r.e} ${r.m} ${r.u.slice(0, 60)} ${r.c} ${r.b}`).join('\n'));
await s.end();
