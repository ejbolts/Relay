// Does Home's "Start a block" card blink when training data is refreshed? node blockcard.mjs port account apiDelayMs
import { launch, phone, clearPrompts } from './lib.mjs';
const [port=8123,account='sample-edge',delay=300]=process.argv.slice(2); const b=await launch(); const p=await phone(b,port,account,{}); const {page}=p;
await page.goto(p.base+'/'); await clearPrompts(page,4000); await page.waitForTimeout(5000);
await page.route(u=>u.pathname==='/api/training-blocks',async r=>{await new Promise(f=>setTimeout(f,+delay));await r.continue();});
const out=await page.evaluate(async()=>{const L=[];let last='';const shifts=[];const o=new PerformanceObserver(l=>l.getEntries().forEach(e=>shifts.push(+e.value.toFixed(3))));o.observe({type:'layout-shift'});const t0=performance.now();let run=true;const look=()=>{const c=document.querySelector('.today-screen .training-block-home');const m=document.querySelector('.today-screen .muscle-sets-card');const s=(c?'card shown':'card gone')+', next card at y '+Math.round(m?.getBoundingClientRect().y??-1);if(s!==last){last=s;L.push(Math.round(performance.now()-t0)+' ms: '+s);}if(run)requestAnimationFrame(look);};look();await new Promise(f=>setTimeout(f,200));window.dispatchEvent(new Event('training-data-refreshed'));await new Promise(f=>setTimeout(f,2500));run=false;return {L,shifts};});
console.log(JSON.stringify(out,null,1)); await b.close();
