// What a returning open waits on: device-store reads, decrypts, unzips, requests and rendering, on one clock.
import { launch, phone } from './lib.mjs';
const [port=8121,account='sample-heavy',cpu=4,idle=1]=process.argv.slice(2);
const inst=()=>{
  const L=window.__w=[]; const now=()=>Math.round(performance.now()); const log=(k,n,s,x='')=>L.push([s,now(),k,n,x]);
  const get=IDBObjectStore.prototype.get; IDBObjectStore.prototype.get=function(k){const r=get.call(this,k);const s=now();r.addEventListener('success',()=>log('idb',String(k).slice(0,60),s,r.result?.bytes?.byteLength||''));return r;};
  const op=IDBFactory.prototype.open; IDBFactory.prototype.open=function(...a){const r=op.apply(this,a);const s=now();r.addEventListener('success',()=>log('idb-open',a[0],s));return r;};
  const dec=SubtleCrypto.prototype.decrypt; SubtleCrypto.prototype.decrypt=async function(...a){const s=now();const r=await dec.apply(this,a);log('decrypt','',s,a[2].byteLength);return r;};
  const ab=Response.prototype.arrayBuffer; Response.prototype.arrayBuffer=async function(){const s=now();const r=await ab.call(this);if(!this.url)log('unzip/zip','',s,r.byteLength);return r;};
  const td=TextDecoder.prototype.decode; const parse=JSON.parse; JSON.parse=function(t,...a){const s=performance.now();const r=parse.call(this,t,...a);const d=performance.now()-s;if(d>1)L.push([Math.round(s),now(),'JSON.parse','',t.length]);return r;};
  const f=window.fetch; window.fetch=async function(u,o){const s=now();const r=await f.call(this,u,o);log('fetch',(u.url||u).toString().replace(location.origin,'').slice(0,70),s,r.status);return r;};
  let prev='';const look=()=>{const splash=document.getElementById('startup-splash');const st=[splash?(splash.classList.contains('is-leaving')?'splash-leaving':'splash'):'nosplash',document.querySelector('.today-screen')?'home':document.querySelector('.today-loading-skeleton')?'skeleton':'-',document.querySelectorAll('.today-screen .pending-value').length].join(' ');if(st!==prev){prev=st;L.push([now(),now(),'SCREEN',st,'']);}if(performance.now()<6000)requestAnimationFrame(look)};requestAnimationFrame(look);
};
const browser=await launch(); const p=await phone(browser,port,account,{});
await p.page.goto(p.base+'/'); await p.page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:60000}); await p.page.waitForTimeout(9000); await p.page.close();
const page=await p.context.newPage(); await page.addInitScript(inst); const c=await p.context.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate',{rate:+cpu});
await page.goto(p.base+'/',{waitUntil:'commit'}); await page.waitForTimeout(5500);
const L=await page.evaluate(()=>window.__w.concat(performance.getEntriesByType('resource').filter(r=>/\.js|\.css/.test(r.name)).slice(0,8).map(r=>[Math.round(r.startTime),Math.round(r.responseEnd),'script',r.name.split('/').pop(),r.transferSize])).concat(window.__m.tasks.map(t=>[Math.round(t[0]),Math.round(t[0]+t[1]),'LONG','','']))); 
L.sort((a,b)=>a[0]-b[0]); for(const l of L) if(l[0]<4500) console.log(String(l[0]).padStart(5),String(l[1]).padStart(5),String(l[1]-l[0]).padStart(5),l[2],l[3],l[4]);
await browser.close();
