// before/after stills: node media.mjs <port> <before|after>
import { start, sleep } from './lib.mjs';
const port = +process.argv[2], tag = process.argv[3]; const out = '/tmp/relay-review/media/unlock-queue';
for (const device of (process.argv[4] ?? '360x780,390x844,440x956').split(',')) {
  // One reply for every size: the account's real rewards, never marked seen on the server.
  const s = await start({ port, account: 'sample-regular', device, goto: false, context: { deviceScaleFactor: 3 } });
  let told = false; await s.page.route('**/api/profile/unlocks/seen', (r) => { told = true; return r.fulfill({ status: 204 }); });
  await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 90000 }); await sleep(3500);
  const at = (t) => s.page.evaluate((t) => { for (const a of document.getAnimations({ subtree: true })) if (a.effect?.target?.closest?.('dialog.unlock-spotlight')) { a.pause(); a.currentTime = t; } }, t);
  await at(3500); await s.page.screenshot({ path: `${out}/rewards-mythic-${tag}-${device}.png` });
  await s.d.locator('.popup-dialog-close').click(); await sleep(900);
  await s.page.screenshot({ path: `${out}/rewards-closed-early-${tag}-${device}.png` });
  console.log(tag, device, told, JSON.stringify(await s.state()), s.problems);
  const open = s.page.locator('.toast-action'); if (await open.count()) { await open.click(); await sleep(2500); await s.page.screenshot({ path: `${out}/rewards-opened-collection-${tag}-${device}.png` }); }
  await s.close();
}
