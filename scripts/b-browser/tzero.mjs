// First open with the workouts read failing: what Home and Training show, and for how long. node tzero.mjs port account seconds failCount
import { launch, phone } from './lib.mjs';
const [port=8123,account='sample-heavy',secs=30,failCount=1]=process.argv.slice(2);
const b=await launch(); const p=await phone(b,port,account,{init:()=>{try{localStorage.setItem('gym-logger-week-card-view','calendar')}catch{};window.__z=[];let last='';const look=()=>{const s=[...document.querySelectorAll('.consistency-stats')].map(e=>{const panel=e.closest('.cached-tab-panel');return (panel?.className||'?').replace('cached-tab-panel','').trim()+(e.checkVisibility()?' visible ':' hidden ')+e.textContent.replace(/\s+/g,' ').trim();}).join(' || ');if(s!==last){last=s;window.__z.push([Math.round(performance.now()),s]);}setTimeout(look,30);};look();}});
let n=0; const seen=[]; const t0=Date.now();
await p.context.route(u=>/^\/api\/workouts(\/snapshot)?$/.test(u.pathname),async r=>{n++;const fail=n<=+failCount;seen.push([Date.now()-t0,fail?'FAILED':'ok',r.request().url().replace(/^https?:\/\/[^/]+/,'')]);await (fail?r.abort():r.continue());});
await p.page.goto(p.base+'/'); let shot=false;
for(let i=0;i<+secs*4;i++){await p.page.waitForTimeout(250);if(!shot&&/visible.*Training days0/.test((await p.page.evaluate(()=>window.__z.at(-1)?.[1]))||'')){shot=true;await p.page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open] button'))if(/Got it|Skip|Close/.test(d.textContent+d.ariaLabel)){d.click();break;}});await p.page.screenshot({path:'shots/tzero-0.png'});}}
await p.page.screenshot({path:'shots/tzero-end.png'});
for(const x of await p.page.evaluate(()=>window.__z))console.log(x.join(' | ').slice(0,330)); console.log(seen.map(x=>x.join(' ')).join('\n')); await b.close();
