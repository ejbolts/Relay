// node contrast.mjs <port> <css|-> <tag> <scheme> <sizes>: pictures of what is behind the text, every 0.5 s of the 36 s the light takes to repeat
import fs from 'node:fs'; import { start, sleep } from './lib.mjs';
const [port, css, tag, scheme = 'dark', sizes = '320x568,390x844,1440x900', keep = '1'] = process.argv.slice(2);
const s = await start({ port: +port, account: process.env.ACCOUNT ?? 'sample-regular', goto: false, context: { deviceScaleFactor: 1, colorScheme: scheme } });
await s.page.route('**/api/profile/unlocks/seen', (r) => r.fulfill({ status: 204 }));
if (process.env.FAKE) await s.page.route('**/api/profile/unlocks', (r) => r.fulfill({ json: JSON.parse(process.env.FAKE) }));
await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 60000 }); await sleep(800);
if (css !== '-') await s.page.addStyleTag({ content: fs.readFileSync(css, 'utf8') });
fs.mkdirSync('ct', { recursive: true });
const at = (t) => s.page.evaluate((t) => { for (const a of document.getAnimations({ subtree: true })) if (a.effect?.target?.closest?.('dialog.unlock-spotlight')) { a.pause(); a.currentTime = t; } }, t);
const out = [];
for (const size of sizes.split(',')) {
  const [width, height] = size.split('x').map(Number); await s.page.setViewportSize({ width, height }); await sleep(200); await at(3000);
  const info = await s.page.evaluate(() => { const c = document.querySelector('.unlock-copy').getBoundingClientRect(); const texts = [...document.querySelectorAll('.unlock-copy > *')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), cs = getComputedStyle(e); return { name: e.className, color: cs.color, opacity: +cs.opacity, px: parseFloat(cs.fontSize), rect: [r.x - c.x, r.y - c.y, r.width, r.height] }; }); return { clip: { x: c.x, y: c.y, width: c.width, height: c.height }, texts }; });
  const tagStyle = await s.page.addStyleTag({ content: '.unlock-copy > * { color: transparent !important; -webkit-text-fill-color: transparent !important; border-color: transparent !important } .unlock-copy > .unlock-name { background-image: none !important }' });
  const shots = [];
  for (let t = 2500; t < 38500; t += +(process.env.STEP ?? 500)) { await at(t); const f = `ct/${tag}-${scheme}-${size}-${t}.png`; await s.page.screenshot({ path: f, clip: info.clip }); shots.push(f); }
  await tagStyle.evaluate((e) => e.remove()); out.push({ size, scheme, ...info, shots });
}
fs.writeFileSync(`ct/${tag}-${scheme}.json`, JSON.stringify(out)); await s.close();
