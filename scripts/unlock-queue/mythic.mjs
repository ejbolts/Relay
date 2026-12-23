import { start, sleep } from './lib.mjs';
const port = +process.argv[2], tag = process.argv[3], device = process.argv[4] ?? '390x844', scheme = process.argv[5] ?? 'light';
const s = await start({ port, account: 'sample-regular', device, goto: false, context: { colorScheme: scheme, reducedMotion: process.argv[6] ?? 'no-preference' } });
await s.page.route('**/api/profile/unlocks/seen', (r) => r.fulfill({ status: 204 }));
await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 90000 });
console.log(tag, JSON.stringify(await s.state()));
for (const t of [150, 500, 900, 1500, 3500, 6500, 9500]) {
  await s.page.evaluate((t) => { for (const a of document.getAnimations({ subtree: true })) { if (!a.effect?.target?.closest?.('dialog.unlock-spotlight')) continue; a.pause(); a.currentTime = t; } }, t);
  await s.page.screenshot({ path: `my-${tag}-${device}-${t}.png` });
}
await s.close();
