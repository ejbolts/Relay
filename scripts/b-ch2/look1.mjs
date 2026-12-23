import { launch, home } from './common.mjs';
const [port, account, out] = process.argv.slice(2); const b = await launch(); const p = await home(b, port, account);
await p.page.screenshot({ path: `shots/${out}.png` });
console.log(await p.page.evaluate(() => [...document.querySelectorAll('button')].filter((x) => /Got it/.test(x.textContent) && x.checkVisibility()).map((x) => { let e = x, s = []; while (e && s.length < 6) { s.push(e.tagName + '.' + e.className); e = e.parentElement; } return s.join(' < '); })), p.page.__shut);
await b.close();
