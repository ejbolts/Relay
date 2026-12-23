import { open as rawOpen } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
for(const delay of [0,6000]){const {page,close,context}=await rawOpen({port:8112,account:'sample-edge',device:'390x844',prompts:true});
 await page.route('**/api/app-notices*',async r=>{if(r.request().method()==='GET'&&delay)await new Promise(q=>setTimeout(q,delay));await r.continue().catch(()=>{});});
 await page.evaluate(()=>{for(const k of Object.keys(localStorage))if(/review|seen|notice/i.test(k))localStorage.removeItem(k)});
 const seen=[];let last='';await page.reload();const t0=Date.now();
 for(let k=0;k<70;k++){const d=await page.evaluate(()=>[...document.querySelectorAll('dialog[open]')].map(d=>d.querySelector('h2')?.textContent).join('|')).catch(()=>last);if(d!==last){seen.push(`${((Date.now()-t0)/1000).toFixed(1)}s [${d}]`);last=d;}await page.waitForTimeout(200);}
 console.log('notices GET delayed',delay,'ms ->',seen);await close();}
