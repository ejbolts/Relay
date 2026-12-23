import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const s = await open({ port:8281, account:'sample-regular', device:'390x844' });
const ex = await (await s.context.request.get(`${s.base}/api/exercises`)).json();
const names = (Array.isArray(ex)?ex:ex.items).map(e=>e.name);
const w = await s.page.evaluate((names)=>{ const d=document.createElement('span'); d.style.cssText='position:absolute;white-space:nowrap;font-size:13px;font-weight:600'; document.querySelector('.tracker-app').append(d); return names.map(n=>{d.textContent=n;return d.getBoundingClientRect().width});},names);
const share=(m)=>Math.round(100*w.filter(x=>x<=m).length/w.length);
console.log(names.length,'names; median',w.slice().sort((a,b)=>a-b)[w.length>>1]);
for (const vw of [320,344,360,390,412,440]) { const inner=vw-28-34; const col=(inner-12)/2; console.log(vw,'A 2 cols, set below: name room',col, share(col)+'%', '| today beside', (col-6-47).toFixed(0), share(col-53)+'%', '| B 1 col', inner-60, share(inner-60)+'%', '| half below', ((vw-28-10)/2-26).toFixed(0), share((vw-28-10)/2-26)+'%','| half beside', share((vw-28-10)/2-26-53)+'%'); }
const eq = await s.page.evaluate(()=>getComputedStyle(document.querySelector('.next-session-exercises li')).fontFamily); console.log(eq);
await s.close();
