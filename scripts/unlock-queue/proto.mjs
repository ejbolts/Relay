// node proto.mjs <port> <css file or -> <tag> <sizes> <times>
import fs from 'node:fs'; import { start, sleep } from './lib.mjs';
const [port, css, tag, sizes = '390x844,1440x900', times = '2500,5500,8500'] = process.argv.slice(2);
const s = await start({ port: +port, account: 'sample-regular', goto: false, context: { deviceScaleFactor: 1 } });
await s.page.route('**/api/profile/unlocks/seen', (r) => r.fulfill({ status: 204 }));
await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 60000 }); await sleep(800);
if (css !== '-') await s.page.addStyleTag({ content: fs.readFileSync(css, 'utf8') });
for (const size of sizes.split(',')) { const [width, height] = size.split('x').map(Number); await s.page.setViewportSize({ width, height }); await sleep(150);
  for (const t of times.split(',')) { await s.page.evaluate((t) => { for (const a of document.getAnimations({ subtree: true })) if (a.effect?.target?.closest?.('dialog.unlock-spotlight')) { a.pause(); a.currentTime = t; } }, +t); await s.page.screenshot({ path: `p-${tag}-${size}-${t}.png` }); } }
await s.close();
