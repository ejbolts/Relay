// frames per second of the Mythic pop-up: node fps.mjs <port> <tag>
import { start, sleep } from './lib.mjs';
const port = +process.argv[2], tag = process.argv[3];
const s = await start({ port, account: 'sample-regular', goto: false });
await s.page.route('**/api/profile/unlocks/seen', (r) => r.fulfill({ status: 204 }));
await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 90000 });
const probe = (ms) => s.page.evaluate((ms) => new Promise((done) => { const times = []; let start; const tick = (t) => { start ??= t; times.push(t); if (t - start < ms) requestAnimationFrame(tick); else { const gaps = times.slice(1).map((x, i) => x - times[i]); gaps.sort((a, b) => a - b); done({ fps: +((gaps.length * 1000) / (times.at(-1) - times[0])).toFixed(1), median: +gaps[gaps.length >> 1].toFixed(1), p95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), longest: +gaps.at(-1).toFixed(0) }); } }; requestAnimationFrame(tick); }), ms);
console.log(tag, (await s.d.getAttribute('class')).match(/grade-\d/)[0], 'first 3 s', JSON.stringify(await probe(3000)));
await sleep(2000); for (let i = 0; i < 3; i++) console.log(tag, 'settled', JSON.stringify(await probe(4000)));
await s.page.addStyleTag({ content: '.unlock-aurora,.unlock-sky{display:none!important}' }); await sleep(500); console.log(tag, 'aurora hidden', JSON.stringify(await probe(4000)));
await s.close();
