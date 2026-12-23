// Each :has() rule on its own: how many elements are restyled when a set row is added/removed, a dialog opens, a class changes. node hasone.mjs account
import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const [account='sample-regular',screen='log']=process.argv.slice(2);
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const browser=await launch(); const p=await phone(browser,8122,account,{}); let {page,cdp}=p;
await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,4000); await settle(page,1500);
const bc=await browser.newBrowserCDPSession(); let events=[]; bc.on('Tracing.dataCollected',e=>events.push(...e.value));
const T=(sel,text)=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after:400});
if(screen==='log'){if(await page.evaluate(()=>!!document.querySelector('.live-session'))) await T('.live-session button','Resume'); else await T('.next-session-actions .primary','Start workout'); await clearPrompts(page,1500);} else await T('.app-tab',screen);
await bc.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['devtools.timeline','blink.user_timing']}});
const sels=await page.evaluate(async(screen)=>{
  const rules=[]; const walk=(o)=>{for(let i=o.cssRules.length-1;i>=0;i--){const r=o.cssRules[i];if(r.selectorText&&r.selectorText.includes(':has(')){rules.push([o,r.cssText,r.selectorText]);o.deleteRule(i);}else if(r.cssRules?.length)walk(r);}};for(const s of document.styleSheets)walk(s);
  const row=screen==='log'?[...document.querySelectorAll('.workout-browser .set-swipe-shell, .workout-browser .set-grid > *')].at(-1):[...document.querySelectorAll('.cached-tab-panel:not([hidden]) section')].at(-1); const flush=()=>document.body.offsetHeight&&getComputedStyle(row).color;
  const pause=()=>new Promise(r=>setTimeout(r,30));
  const run=async(tag)=>{flush();await pause();flush();performance.mark('A|'+tag);const c=row.cloneNode(true);row.after(c);flush();performance.mark('B|'+tag);c.remove();flush();performance.mark('C|'+tag);const d=document.createElement('dialog');d.textContent='x';document.body.append(d);d.showModal();flush();d.close();d.remove();flush();performance.mark('D|'+tag);const sp=document.createElement('i');row.append(sp);flush();sp.remove();flush();performance.mark('E|'+tag);};
  await run('none'); const put=(i)=>{const [o,css]=rules[i];return o.insertRule(css,o.cssRules.length);}; for(let i=0;i<rules.length;i++)put(i); await run('all'); /* now take them out again one by one, keeping them out */ const byText=(css)=>{const walk=(o)=>{for(let i=o.cssRules.length-1;i>=0;i--){const r=o.cssRules[i];if(r.cssText===css){o.deleteRule(i);return true;}if(r.cssRules?.length&&walk(r))return true;}return false;};for(const s of document.styleSheets)if(walk(s))return;}; const order=rules.map((r,i)=>i).sort((a,b)=>(rules[b][2].startsWith('body:has(.app')?1:0)-(rules[a][2].startsWith('body:has(.app')?1:0)); for(const i of order){byText(rules[i][1]);await run(String(i));} return [order,rules.map(r=>r[2])];
  for(let i=0;i<rules.length;i++){const [o,css]=rules[i];const at=o.insertRule(css,o.cssRules.length);await run(String(i));o.deleteRule(at);}
  return rules.map(r=>r[2]);
},screen);
const done=new Promise(r=>bc.once('Tracing.tracingComplete',r)); await bc.send('Tracing.end'); await done; events.sort((a,b)=>a.ts-b.ts);
let cur=null; const out={}; for(const e of events){ if(/^[A-E]\|/.test(e.name)){const [k,t]=e.name.split('|');cur=[k,t];out[t]??={A:0,B:0,C:0,D:0};continue;} if(e.name==='UpdateLayoutTree'&&cur&&cur[0]!=='E')out[cur[1]][cur[0]]+=e.args.elementCount||0;}
console.log('restyled elements: add row / remove row / open+close a dialog / add an empty tag'); const line=(t)=>Object.values(out[t]).join(' / ');

const [order,names]=sels;console.log('none',line('none'),'\nall',line('all'));let prev=line('all');for(const i of order){const l=line(String(i));if(l!==prev)console.log('after also removing',names[i].replace(/\s+/g,' ').slice(0,140),'->',l);prev=l;}
await browser.close();
