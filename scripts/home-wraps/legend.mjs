// node legend.mjs port account out : rows of the calendar legend at 320-466 on Sessions
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, account, out, shots='320,360,390,440'] = process.argv;
const s = await open({ port:+port, account, device:'390x844', context:{deviceScaleFactor:2} });
const { page } = s;
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 2500); await clearDialogs(page, 900); await clearDialogs(page, 700);
await page.locator('.app-tab:visible').filter({hasText:'Training'}).evaluate(e=>e.click());
await page.waitForTimeout(2500); await clearDialogs(page, 500);
await page.locator('.category-legend').first().waitFor();
const widths=[320,330,340,344,350,360,370,375,380,384,390,393,400,402,410,412,420,430,440,450,460,466,669,690];
for (const w of widths) {
  await page.setViewportSize({width:w,height:844}); await page.waitForTimeout(150);
  const rows = await page.evaluate(()=>{const u=[...document.querySelectorAll('.category-legend')].find(e=>e.offsetWidth); const m=new Map(); for(const li of u.children){const y=Math.round(li.getBoundingClientRect().top); m.set(y,[...(m.get(y)??[]),li.innerText.trim()])} return [...m.values()].map(r=>r.join(' ')).join(' / ')+'   h='+Math.round(u.getBoundingClientRect().height)});
  console.log(w, rows);
  if (shots.split(',').includes(String(w))) await page.locator('.category-legend').filter({visible:true}).first().evaluate(e=>e.scrollIntoView({block:'center'})).then(()=>page.screenshot({path:`${out}-${w}.png`}));
}
console.log(s.problems.slice(0,3)); await s.close();
