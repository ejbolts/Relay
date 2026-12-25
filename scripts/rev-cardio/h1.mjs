import { guard, open, api, exercises, make, set, get, edit, vals, pick, OUT } from './lib.mjs';
const port = Number(process.argv[2]); const device = process.argv[3] ?? '390x844';
const s = await open({ port, account: 'sample-new', device });
const p = s.page; await guard(s);
await p.locator('.app-tab', { hasText: 'Start' }).click(); await p.waitForTimeout(900);
console.log((await p.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 500));
await p.screenshot({ path: OUT + `h1-${port}.png` });
await s.close();
