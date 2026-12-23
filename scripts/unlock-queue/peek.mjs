import { start, sleep } from './lib.mjs';
const s = await start({ port: +process.argv[2], account: process.argv[3] }); await sleep(+process.argv[4]||9000); await s.page.screenshot({ path: 'peek.png' }); console.log(s.page.url(), JSON.stringify(await s.state()), s.calls, s.problems); await s.close();
