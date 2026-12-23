// Back with a screen behind the pop-up; reduced motion; new account; desktop
import { start, sleep } from './lib.mjs';
const port = +process.argv[2];
let s;
for (const account of ['sample-new', 'sample-heavy']) { s = await start({ port, account }); await sleep(30000); console.log(account, JSON.stringify(await s.state()), JSON.stringify(await s.unseen()), s.calls, s.problems); await s.page.screenshot({ path: `h-${account}.png` }); await s.close(); }
