// node strip.mjs <port> : with N px of the open details showing under the header, what does Back do and does the screen change?
import { start, LIVE } from '/tmp/relay-review/review-back-menus/lib.mjs';
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const [port, list = '-30,-6,2,6,10,14,18,24,32,44'] = process.argv.slice(2); const a = await start(port, { account: 'sample-regular' }); const { page, wait, live, s } = a;
await live(); await a.mini(); await live(); await a.mini(); await live();
const clip = { x: 0, y: 87, width: 360, height: 600 };
for (const n of list.split(',').map(Number)) {
  await live(); await page.evaluate(() => { document.querySelector('.live-workout-sheet-scroll').scrollTop = 0; }); if (!(await s()).includes('details')) { await a.details(); } await wait(700);
  await page.evaluate((px) => { const L = document.querySelector('.live-workout-sheet:not([hidden])'); const h = L.querySelector('.live-workout-header').getBoundingClientRect().bottom; L.querySelector('.live-workout-sheet-scroll').scrollTop += L.querySelector('.workout-details-disclosure').getBoundingClientRect().bottom - h - px; document.activeElement?.blur(); }, n);
  await wait(500); const s0 = await s(); const p0 = await page.screenshot({ clip }); await page.evaluate(() => history.back()); await wait(900); const s1 = await s(); let diff = '-';
  if (s1.includes('WORKOUT')) { const p1 = await page.screenshot({ clip }); writeFileSync('/tmp/s0.png', p0); writeFileSync('/tmp/s1.png', p1);
    diff = execFileSync('/home/user/Relay/.venv/bin/python', ['-c', "from PIL import Image,ImageChops\na,b=[Image.open(f'/tmp/s{i}.png').convert('L') for i in (0,1)]\nd=ImageChops.difference(a,b).point(lambda v:255 if v>24 else 0)\nprint(d.histogram()[255], d.getbbox())"]).toString().trim(); }
  console.log(`${String(n).padStart(4)} px showing: ${s0} -> ${s1}  changed pixels ${diff}`);
}
console.log('problems', JSON.stringify(a.problems)); await a.close();
