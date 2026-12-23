import { open,wait,settle } from './lib.mjs';
import { SCREENS } from './screens.mjs';
import fs from 'fs';
const [names,port='8112',acct='sample-regular',tag='']=process.argv.slice(2);
const T={blue:['#2c74d0','#357bd6','#7fb4f1','#1f62b4'],emerald:['#237844','#2d8a51','#78d49c','#1b6638'],plum:['#8057ba','#9069c7','#c4a2ef','#663f9e'],coral:['#a44850','#b7565e','#f3a0a6','#943a42'],amber:['#985014','#ac6020','#efb06d','#8a4410'],neutral:['#5f6670','#6c747e','#c5cbd2','#4a525b']};
const {page,close,base}=await open({port:+port,account:acct,device:'390x844',context:{viewport:{width:390,height:2000},deviceScaleFactor:1,isMobile:true,hasTouch:true}});
const COLLECT=()=>{
 const out=[];const dis=e=>!!e.closest('[disabled],[aria-disabled=true]');
 const op=e=>{let o=1;for(let n=e;n&&n.nodeType===1;n=n.parentElement)o*=+getComputedStyle(n).opacity;return o;};
 const path=e=>{const p=[];for(let n=e;n&&p.length<3&&n!==document.body;n=n.parentElement){const c=(n.className?.baseVal??n.className??'').toString().split(' ').filter(Boolean).slice(0,2).join('.');p.push(n.tagName.toLowerCase()+(c?'.'+c:''));}return p.join(' < ');};
 const vis=(e,r)=>{const x=r.x+r.width/2,y=r.y+r.height/2;if(x<0||y<0||x>=innerWidth||y>=innerHeight||r.width<2||r.height<4)return false;if(!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;const t=document.elementFromPoint(x,y);if(!t)return false;return t===e||e.contains(t)||t.contains(e)||t.closest('button,a,label,summary')?.contains(e);};
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){const s=n.nodeValue.trim();if(!s)continue;const e=n.parentElement;if(!e||['SCRIPT','STYLE','OPTION'].includes(e.tagName))continue;const rg=document.createRange();rg.selectNodeContents(n);const r=rg.getClientRects()[0];if(!r||!vis(e,r))continue;if(e.closest('.sr-only'))continue;const cs=getComputedStyle(e);const svg=e.namespaceURI.includes('svg');
  out.push({k:'text',t:s.slice(0,40),c:svg?cs.fill:cs.color,o:op(e),fs:parseFloat(cs.fontSize),fw:+cs.fontWeight||400,dis:dis(e),r:[r.x,r.y,r.width,r.height],p:path(e)});}
 for(const e of document.querySelectorAll('input,textarea,select')){const r=e.getBoundingClientRect();if(!vis(e,r))continue;const cs=getComputedStyle(e);if(['checkbox','radio','file','range'].includes(e.type))continue;const ph=!e.value&&e.placeholder;const pc=ph?getComputedStyle(e,'::placeholder'):cs;out.push({k:ph?'placeholder':'input',t:(e.value||e.placeholder||'').slice(0,40),c:pc.color,o:op(e)*(ph?+pc.opacity:1),fs:parseFloat(cs.fontSize),fw:+cs.fontWeight||400,dis:dis(e)||e.disabled,r:[r.x+8,r.y+6,Math.max(10,r.width-30),Math.max(6,r.height-12)],p:path(e)});}
 for(const e of document.querySelectorAll('svg')){const r=e.getBoundingClientRect();if(r.width>40||r.width<8||!vis(e,r))continue;const s=[...e.querySelectorAll('path,circle,line,rect,polyline')].find(x=>{const c=getComputedStyle(x);return c.stroke!=='none'||c.fill!=='none'});if(!s)continue;const cs=getComputedStyle(s);const col=cs.stroke!=='none'?cs.stroke:cs.fill;const b=e.closest('button,a,summary,label');out.push({k:'icon',t:(b?.getAttribute('aria-label')||b?.textContent||'').trim().slice(0,40),c:col,o:op(s),fs:r.width,fw:400,dis:dis(e),r:[r.x,r.y,r.width,r.height],p:path(e),btn:!!b,only:!!b&&!b.textContent.trim()});}
 return out;};
const RES=[];
for(const n of names.split(',')){
 try{await SCREENS[n](page);await wait(page,600);
 await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});
 const {mode0}=await page.evaluate(()=>({mode0:document.documentElement.dataset.colourMode}));
 for(const mode of ['light','dark'])for(const th of Object.keys(T)){
  const d=T[th];
  await page.evaluate(([mode,th,d])=>{const r=document.documentElement;r.dataset.colourMode=mode;r.dataset.colourTheme=th;r.style.setProperty('--p-accent',d[0]);r.style.setProperty('--p-accent-hover',d[1]);r.style.setProperty('--p-accent-text',mode==='light'?d[3]:d[2]);r.style.setProperty('--p-accent-soft',`color-mix(in srgb, ${d[0]} ${mode==='light'?15:20}%, transparent)`);},[mode,th,d]);
  await wait(page,120);
  const items=await page.evaluate(COLLECT);
  const st=await page.addStyleTag({content:'*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}::placeholder{color:transparent!important}svg text,svg tspan{fill:transparent!important;stroke:none!important}'});
  await page.evaluate(()=>{for(const e of document.querySelectorAll('svg')){const r=e.getBoundingClientRect();if(r.width<=40)e.setAttribute('data-hid','1');}});
  const st2=await page.addStyleTag({content:'svg[data-hid]>*{visibility:hidden!important}'});
  const f=`ct/${tag}${n}-${mode}-${th}`;
  await page.screenshot({path:f+'.png',scale:'css'});
  await st.evaluate(e=>e.remove());await st2.evaluate(e=>e.remove());
  if(th==='blue')await page.screenshot({path:f+'-seen.png',scale:'css'});
  fs.writeFileSync(f+'.json',JSON.stringify(items));
 }
 console.log(n,'ok');
 }catch(e){console.log('!!! '+n+' '+e.message.split('\n')[0]);}
 await page.goto(base+'/#dashboard');await page.reload();await page.locator('.app-tab').first().waitFor();await settle(page);
}
await close();
