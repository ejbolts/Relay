import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const s = await start(8283, 'sample-regular', 'light', '390x844', '100', 5000); const { page } = s; await editor(page);
const q = () => page.evaluate(() => { const u = document.querySelector('.split-volume ul'), r = document.querySelector('.split-volume-row'); return { cols: getComputedStyle(u).gridTemplateColumns, areas: getComputedStyle(r).gridTemplateAreas, rows: u.children.length, h: r.offsetHeight, rules: [...document.styleSheets].flatMap((x) => { try { return [...x.cssRules].filter((c) => c.selectorText?.includes('split-volume ul')).map((c) => c.cssText.slice(0, 120)); } catch { return ['?']; } }) }; });
console.log(JSON.stringify(await q(), null, 1));
await page.addStyleTag({ path: 'fix/two-columns.css' }); console.log(JSON.stringify(await q(), null, 1));
await s.close();
