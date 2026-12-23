// Keeps `account` in a live workout on both ports so friends see the "working out" dot: node mate.mjs account seconds
import { launch, home, logger } from './common.mjs';
const [account, secs] = process.argv.slice(2); const b = await launch(); const ps = [];
for (const port of [8283, 8284]) { const p = await home(b, port, account, {}); try { await logger(p); console.log(port, 'live', await p.page.evaluate(() => !!document.querySelector('.workout-browser'))); } catch (e) { console.log(port, String(e).slice(0, 200)); } ps.push(p); }
console.log('READY'); await new Promise((r) => setTimeout(r, secs * 1000)); await b.close();
