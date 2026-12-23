// node film.mjs <port> <before|after> : a real recording of menu, Back, menu, Back, Back.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { execFileSync } from 'node:child_process';
const [port, side] = process.argv.slice(2); const LIVE = '.live-workout-sheet:not([hidden])';
const dir = `/tmp/relay-review/back-menus/video-${side}`;
const app = await open({ port: Number(port), account: 'sample-regular', device: '360x780', context: { recordVideo: { dir, size: { width: 360, height: 780 } } } });
const t0 = Date.now(); const { page } = app; const wait = (ms) => page.waitForTimeout(ms);
const js = (sel, n = 0) => page.locator(`${sel} >> visible=true`).nth(n).evaluate((e) => e.click());
const quiet = async () => { for (let i = 0; i < 20; i++) { const d = page.locator('dialog[open]'); if (!(await d.count())) return; await d.last().locator('.popup-dialog-close, button[aria-label^="Close"]').first().evaluate((e) => e.click()).catch(() => {}); await wait(500); } };
await wait(5000); await quiet();
const label = await page.locator('.app-tab-start:visible').first().getAttribute('aria-label');
await js('.app-tab-start'); await wait(600); if (label === 'Start workout') await js('.start-menu-option[aria-label^="Up next"]');
await page.locator(LIVE).waitFor(); await wait(2000); await quiet(); await page.touchscreen.tap(180, 60);
const from = Date.now(); await wait(1000);
await page.locator(`${LIVE} .movement-overflow > summary`).first().tap(); await wait(1500);
await page.evaluate(() => history.back()); await wait(1500);
if (await page.locator(LIVE).count()) { await page.locator(`${LIVE} button.set-number-cell[aria-haspopup]`).nth(1).tap(); await wait(1500); await page.evaluate(() => history.back()); await wait(1500); await page.evaluate(() => history.back()); await wait(1500); }
const to = Date.now(); console.log(side, 'cut', from - t0, to - t0, JSON.stringify(app.problems));
const video = page.video(); await app.close(); const file = await video.path();
const total = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
console.log(file, total, 'length wanted', (to - from) / 1000);
