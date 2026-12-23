// Home cards side by side at different heights: shipped rules, rules gone (the prototype), plain selectors.
import { launch, home } from './common.mjs';
const b = await launch(); 
for (const account of ['sample-regular', 'sample-edge']) for (const width of [390, 690]) { const p = await home(b, 8283, account, { contextExtra: { viewport: { width, height: 844 } } }); const { page } = p;
await page.addStyleTag({ content: '.home-section{grid-column:span 3!important} .home-section-content > .pulse-card{min-height:640px} dialog{display:none!important} *{animation:none!important}' }); await page.waitForTimeout(500);
const r = await page.evaluate(() => {
  const boxes = () => JSON.stringify([...document.querySelectorAll('.home-section-content > .pulse-card > *')].map((e) => { const r = e.getBoundingClientRect(); return [e.className.slice(0, 40), Math.round(r.top + scrollY), Math.round(r.height)]; }));
  const a = boxes(); const norm = (s) => s.replace(/\s+/g, ' ').trim(); let n = 0;
  const walk = (o, f) => { for (let i = o.cssRules.length - 1; i >= 0; i--) { const r = o.cssRules[i]; if (r.selectorText && f(norm(r.selectorText))) { n++; o.deleteRule(i); } else if (r.cssRules?.length) walk(r, f); } };
  const all = (f) => { for (const s of document.styleSheets) walk(s, f); };
  all((s) => s.startsWith('.home-section-content > .pulse-card:has(> .pulse-card-header) >')); const add = (t) => { const s = document.createElement('style'); s.textContent = t; document.head.append(s); };
  add('.home-section-content > .pulse-card > .pulse-card-header.pulse-card-header + * { margin-top: auto; } .home-section-content > .pulse-card > .pulse-card-header.pulse-card-header ~ :last-child { margin-bottom: auto; } .home-section-content > .pulse-card.friends-activity > .friend-activity-list { margin-top: 0.75rem; margin-bottom: 0; }');
  const c = boxes(); document.head.lastElementChild.remove(); all((s) => s === '.home-section-content > .pulse-card:has(> .pulse-card-header)'); const g = boxes();
  const diff = (x, y) => JSON.parse(x).map((e, i) => [e, JSON.parse(y)[i]]).filter(([m, k]) => String(m) !== String(k)).map(([m, k]) => `${m[0]} top ${m[1]}->${k[1]} h ${m[2]}->${k[2]}`);
  return { removed: n, parts: JSON.parse(a).length, plain: diff(a, c), prototype: diff(a, g).slice(0, 6), protoCount: diff(a, g).length };
});
console.log(account, width, JSON.stringify(r, null, 1)); await p.context.close(); }
await b.close();
