import { start, sleep } from './lib.mjs';
const T0=Date.now(); const s = await start({ port: +process.argv[2], account: process.argv[3], goto: false });
s.page.on('response', (r) => { const u = r.url(); if (u.includes('/api/')) console.log(((Date.now()-T0)/1000).toFixed(1), r.status(), r.request().method(), u.replace(s.base, '').slice(0, 90)); });
await s.page.goto(s.base + '/'); await sleep(+process.argv[4] || 15000); console.log(JSON.stringify(await s.state())); await s.close();
