// Main-thread cost of one opening by kind of work. node trace_open.mjs port account cpu warm|cold runs
import { launch, phone, clearPrompts, settle, median } from './lib.mjs'; import fs from 'node:fs';
const [port=8121,account='sample-heavy',cpu=4,kind='warm',runs=3]=process.argv.slice(2);
const browser=await launch(); let p=await phone(browser,port,account,{}); const all=[];
if(kind==='warm'){await p.page.goto(p.base+'/');await p.page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:60000});await clearPrompts(p.page,3000);await p.page.waitForTimeout(6000);}
for(let i=0;i<+runs;i++){
  if(kind==='cold'){await p.context.close();p=await phone(browser,port,account,{});}
  const page=await p.context.newPage(); const c=await p.context.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate',{rate:+cpu});
  const events=[]; const bc=await browser.newBrowserCDPSession(); bc.on('Tracing.dataCollected',e=>events.push(...e.value)); await bc.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['devtools.timeline','disabled-by-default-devtools.timeline','v8.execute','blink.user_timing','loading','disabled-by-default-v8.compile']}});
  await page.goto(p.base+'/',{waitUntil:'commit'}); await page.waitForTimeout(6000); const done=new Promise(r=>bc.once('Tracing.tracingComplete',r)); await bc.send('Tracing.end'); await done;
  const nav=events.find(e=>e.name==='navigationStart'&&e.args?.data?.documentLoaderURL?.includes(':'+port)); const pid=nav.pid,t0=nav.ts; const main=events.find(e=>e.name==='thread_name'&&e.args.name==='CrRendererMain'&&e.pid===pid)?.tid??nav.tid;
  const X=events.filter(e=>e.pid===pid&&e.tid===main&&e.ph==='X'&&e.ts>=t0); const sums={},details=[];
  for(const e of X){sums[e.name]=(sums[e.name]||0)+e.dur/1000; if(['ParseAuthorStyleSheet','EvaluateScript','v8.compile','v8.produceCache','UpdateLayoutTree','Layout','v8.parseOnBackground','ParseHTML'].includes(e.name)&&e.dur>8000)details.push([Math.round((e.ts-t0)/1000),e.name,Math.round(e.dur/1000),(e.args?.data?.url||e.args?.fileName||e.args?.data?.styleSheetUrl||'').split('/').pop(),e.args?.elementCount??'']);}
  all.push(sums); if(i===0) for(const d of details.sort((a,b)=>a[0]-b[0])) console.log(d.join(' ')); await page.close();
}
const names=['ParseHTML','ParseAuthorStyleSheet','EvaluateScript','v8.compile','v8.compileModule','FunctionCall','RunMicrotasks','UpdateLayoutTree','Layout','PrePaint','Paint','Layerize','Commit','MajorGC','MinorGC','V8.GC_MC_INCREMENTAL','XHRReadyStateChange','RunTask','FireAnimationFrame','HandlePostMessage','TimerFire'];
for(const n of names){const v=all.map(s=>s[n]||0);console.log(n.padEnd(24),Math.round(median(v)),'ms','('+v.map(Math.round).join(', ')+')');}
await browser.close();
