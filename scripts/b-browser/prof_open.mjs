import { launch, phone } from './lib.mjs'; import { reactProbe } from './react.mjs'; import { summarise } from './cpuprof.mjs'; import fs from 'node:fs';
const [port=8122,account='sample-heavy',cpu=4,kind='warm']=process.argv.slice(2);
const browser=await launch();
const p=await phone(browser,port,account,{});
if(kind==='warm'){ await p.page.goto(p.base+'/'); await p.page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:60000}); await p.page.waitForTimeout(9000);} 
await p.page.close();
const page=await p.context.newPage(); await page.addInitScript(reactProbe);
const c=await p.context.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate',{rate:+cpu}); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval',{interval:500}); await c.send('Profiler.start');
await page.goto(p.base+'/',{waitUntil:'commit'}); await page.waitForTimeout(6000);
const {profile}=await c.send('Profiler.stop'); fs.writeFileSync(`prof-${kind}.cpuprofile`,JSON.stringify(profile));
const s=summarise(profile,{top:45,from:+(process.env.FROM||0),to:+(process.env.TO||1e9)}); console.log(s.sum,'\nSELF\n'+s.self,'\nTOTAL\n'+s.total);
for(const x of (await page.evaluate(()=>window.__r.commits)).filter(x=>x.dur>4||x.comps>30)) console.log(x.at,x.dur,'comps',x.comps,'hosts',x.hosts,x.top.slice(0,10).join(', '));
await browser.close();
