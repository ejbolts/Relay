import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 788, height: 844 }, deviceScaleFactor: 1 });
await p.goto('file:///tmp/relay-review/unlock-queue/aurora.html');
await p.evaluate((c) => (document.getElementById('new').textContent = c), fs.readFileSync('new.css', 'utf8'));
for (const t of [0, 1500, 3000, 4500, 7000, 9500]) {
  await p.evaluate((t) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } }, t);
  await p.screenshot({ path: `au-${t}.png` });
}
await b.close();
