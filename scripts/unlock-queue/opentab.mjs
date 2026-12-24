// Open on the message, then Home, while the profile's code is still on its way
import { start, sleep } from './lib.mjs';
const port = +process.argv[2]; const s = await start({ port, account: 'sample-regular', goto: false, context: { deviceScaleFactor: 1, serviceWorkers: 'block' } });
await s.page.route('**/api/profile/unlocks/seen', (r) => r.fulfill({ status: 204 }));
let hold = true, held = 0; await s.page.route(/assets\/ProfileScreen-.*\.js/, async (r) => { held++; while (hold) await sleep(100); await r.continue().catch(() => {}); });
await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 90000 }); await s.d.locator('.popup-dialog-close').click();
await s.page.locator('.toast-action').click({ timeout: 20000 }); await sleep(600);
console.log('opened', await s.page.evaluate(() => location.hash), 'held', held); if (process.argv[3] !== 'stay') await s.page.locator('.app-tab-navigation .app-tab', { hasText: 'Home' }).click(); await sleep(400);
hold = false; await sleep(5000); console.log('later', await s.page.evaluate(() => [location.hash, !!document.querySelector('dialog.border-picker[open]'), !!document.querySelector('.profile-identity')])); await s.close();
