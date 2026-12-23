import { open as rawOpen } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
for(let i=0;i<4;i++){
  const {page,close,base}=await rawOpen({port:8112,account:'sample-regular',device:'390x844',prompts:i%2===0,hash:''});
  const t0=Date.now();const log=[];
  page.on('response',r=>{if(/app-notices|session|me$/.test(r.url()))log.push(`${Date.now()-t0} ${r.request().method()} ${r.url().split('/api/')[1]} ${r.status()}`)});
  let last='';
  for(let k=0;k<60;k++){const d=await page.evaluate(()=>[...document.querySelectorAll('dialog[open]')].map(d=>d.querySelector('h2')?.textContent).join('|'));if(d!==last){log.push(`${Date.now()-t0} dialogs=[${d}]`);last=d;}await page.waitForTimeout(250);}
  log.push('ls='+await page.evaluate(()=>Object.keys(localStorage).filter(k=>/seen|review|notice/.test(k)).map(k=>k+'='+localStorage[k]).join(' ')));
  console.log(i,'prompts',i%2===0,log);await close();
}
