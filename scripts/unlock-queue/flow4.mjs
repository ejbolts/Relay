// Back with a screen behind the pop-up; reduced motion; new account; desktop
import { start, sleep } from './lib.mjs';
const port = +process.argv[2];
let s = await start({ port, account: 'sample-regular', goto: false, context: { reducedMotion: 'reduce' } });
await s.page.route('**/api/profile/unlocks/seen', (r) => r.fulfill({ status: 204 }));
await s.page.goto(s.base + '/'); await s.d.waitFor({ timeout: 90000 }); await sleep(1500);
console.log('reduced', JSON.stringify(await s.state()), await s.page.evaluate(() => document.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect?.target?.closest?.('dialog.unlock-spotlight')).map((a) => a.animationName)));
await s.page.screenshot({ path: `my-reduced.png` });
await s.page.evaluate(() => { const st = history.state; history.replaceState(null, '', '#dashboard'); history.pushState(st, '', '#dashboard'); history.back(); }); await sleep(1500);
console.log('after Back', s.page.url(), JSON.stringify(await s.state())); await s.close();
for (const account of ['sample-new', 'sample-heavy']) { s = await start({ port, account }); await sleep(30000); console.log(account, JSON.stringify(await s.state()), JSON.stringify(await s.unseen()), s.calls, s.problems); await s.page.screenshot({ path: `h-${account}.png` }); await s.close(); }
