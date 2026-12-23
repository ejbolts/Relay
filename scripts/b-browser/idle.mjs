// What keeps a quiet screen awake: 10 s per tab, by timer/paint/animation. node idle.mjs port account
import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const [port=8121,account='sample-heavy',ms=10000]=process.argv.slice(2);
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const browser=await launch(); const p=await phone(browser,port,account,{init:()=>{window.__timers={};for(const k of ['setInterval','setTimeout']){const o=window[k];window[k]=(f,t,...a)=>{const at=(new Error().stack.split('\n')[2]||'').trim().slice(0,140);return o((...x)=>{const key=k+' '+t+' '+at;window.__timers[key]=(window.__timers[key]||0)+1;return typeof f==='function'?f(...x):undefined;},t,...a);};}const r=window.requestAnimationFrame;window.requestAnimationFrame=(f)=>{const key='raf '+(new Error().stack.split('\n')[2]||'').trim().slice(0,140);window.__timers[key]=(window.__timers[key]||0)+1;return r.call(window,f);};}});
const {page,cdp}=p; await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,5000); await settle(page,2000); await page.waitForTimeout(8000);
const bc=await browser.newBrowserCDPSession();
async function look(name){
  const reqs=[]; const on=r=>{if(r.url().includes('/api/'))reqs.push(r.method()+' '+new URL(r.url()).pathname);}; page.on('request',on);
  await page.evaluate(()=>{window.__timers={};}); const events=[]; const c=(e)=>events.push(...e.value); bc.on('Tracing.dataCollected',c);
  await bc.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['devtools.timeline','cc']}}); await page.waitForTimeout(+ms); const d=new Promise(r=>bc.once('Tracing.tracingComplete',r)); await bc.send('Tracing.end'); await d; bc.off('Tracing.dataCollected',c); page.off('request',on);
  const s={},n={}; for(const e of events) if(e.ph==='X'&&['RunTask','UpdateLayoutTree','Layout','Paint','PrePaint','Layerize','Commit','RasterTask','FunctionCall'].includes(e.name)){s[e.name]=(s[e.name]||0)+e.dur/1000;n[e.name]=(n[e.name]||0)+1;}
  const frames=events.filter(e=>e.name==='DrawFrame'||e.name==='Display::DrawAndSwap').length;
  const anims=await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').map(a=>{const t=a.effect?.target;return (a.animationName||'transition')+' @ '+(t?.className?.baseVal??t?.className??t?.nodeName)+(a.effect?.pseudoElement||'')+(t?.checkVisibility?.()?'':' HIDDEN')+(a.effect.getTiming().iterations===Infinity?' forever':'')+(t&&(t.getBoundingClientRect().top>innerHeight||t.getBoundingClientRect().bottom<0)?' OFFSCREEN':'');}));
  const cnt={};for(const a of anims)cnt[a]=(cnt[a]||0)+1;
  console.log('\n=== '+name,'paints',n.Paint||0,'style',n.UpdateLayoutTree||0,'drawn frames',frames); console.log(Object.entries(s).map(([k,v])=>k+' '+Math.round(v)+'ms/'+n[k]).join('  '));
  console.log('animations',JSON.stringify(cnt)); console.log('timers',Object.entries(await page.evaluate(()=>window.__timers)).sort((a,b)=>b[1]-a[1]).slice(0,10).map(x=>x[1]+'x '+x[0]).join('\n       ')); console.log('requests',reqs.join(', '));
}
await look('Home');
for(const n of ['Training','Social','Body']){await tap(page,cdp,byText,()=>true,{arg:['.app-tab',n],after:300});await page.waitForTimeout(3500);await look(n);}
await tap(page,cdp,byText,()=>true,{arg:['.app-tab','Home'],after:300}); await tap(page,cdp,byText,()=>true,{arg:['.profile-button','Profile'],after:300}); await page.waitForTimeout(3500); await look('own profile');
await browser.close();
