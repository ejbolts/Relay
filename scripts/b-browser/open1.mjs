// cold / warm / resume opening. usage: node open1.mjs port account runs cpu kinds
import { launch, phone, stat, settle } from './lib.mjs';
const [port=8121, account='sample-regular', runs=5, cpu=4, kinds='cold,warm']=process.argv.slice(2);
const watch=()=>{
  const m=window.__o={text:[],};
  const look=()=>{
    const now=performance.now();
    const s=document.querySelector('.today-screen'); const splash=document.getElementById('startup-splash');
    if(document.querySelector('.today-loading-skeleton')&&!m.skel) m.skel=now;
    if(s){
      const pend=s.querySelectorAll('.pending-value').length; const t=[...s.querySelectorAll('.home-layout-item, .pulse-card, .pulse-kpi')].filter(e=>e.getBoundingClientRect().top<844).map(e=>e.innerText.replace(/\s+/g,' ')).join(' || ');
      if(t!==m.last){m.last=t;m.text.push([Math.round(now),pend,!!splash&&!splash.classList.contains('is-leaving'),t.slice(0,400)]);}
      if(!m.home && !(splash&&!splash.classList.contains('is-leaving'))) m.home=now;
      if(!m.real && m.home && pend===0 && document.querySelector('.next-session h2')) m.real=now;
    }
    if(now<15000) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
const browser=await launch();
async function measure(page,base){
  await page.goto(base+'/',{waitUntil:'commit'});
  await page.waitForFunction(()=>window.__o?.real,null,{timeout:60000,polling:100});
  await page.waitForTimeout(3500);
  return page.evaluate(()=>{const m=window.__m,o=window.__o;const nav=performance.getEntriesByType('navigation')[0];
    const fcp=performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
    const long=m.tasks; const before=long.filter(([s])=>s<o.real);
    const lastLong=Math.max(0,...long.map(([s,d])=>s+d).filter(x=>x<o.real+5000));
    return {fcp,skel:o.skel??NaN,home:o.home,real:o.real,shift:m.shift,shifts:m.shifts,longBefore:before.reduce((a,[,d])=>a+d,0),longAll:long.reduce((a,[,d])=>a+d,0),longest:Math.max(0,...long.map(t=>t[1])),lastLong,text:o.text.map(t=>[t[0],t[1],t[2]]),texts:o.text,resp:nav.responseEnd,loaf:m.loaf}});
}
for(const kind of kinds.split(',')){
  const out=[];
  let shared;
  if(kind==='warm'){
    shared=await phone(browser,port,account,{});
    await shared.page.goto(shared.base+'/');
    await shared.page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:60000});
    await shared.page.waitForFunction(async()=>{for(const k of await caches.keys())if((await (await caches.open(k)).keys()).length>120)return true;return false},null,{timeout:60000,polling:500});
    await shared.page.waitForTimeout(4000);
    await shared.page.close();
  }
  for(let i=0;i<+runs;i++){
    const p=kind==='cold'?await phone(browser,port,account,{init:watch}):shared;
    let page=p.page;
    if(kind==='warm'){ page=await p.context.newPage(); await page.addInitScript(watch); const c=await p.context.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate',{rate:+cpu}); }
    else await p.throttle(+cpu);
    const r=await measure(page,p.base); out.push(r);
    if(process.env.V&&i==0){ for(const t of r.texts) console.log(kind,JSON.stringify(t)); for(const l of r.loaf) console.log(kind,'loaf',Math.round(l.start),Math.round(l.dur),'style',Math.round(l.style),JSON.stringify(l.scripts)); console.log(JSON.stringify(r.shifts)); }
    if(kind==='cold') await p.context.close(); else await page.close();
  }
  if(shared) await shared.context.close();
  for(const k of ['fcp','skel','home','real','lastLong','longBefore','longAll','longest']) console.log(JSON.stringify({kind,account,cpu:+cpu,metric:k,...stat(out.map(r=>r[k]))}));
  console.log(JSON.stringify({kind,metric:'shift',...stat(out.map(r=>r.shift),3)}));
}
await browser.close();
