import { open,wait,snap,state,settle } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const [names,max='70',port='8112']=process.argv.slice(2);
const {page,close,base}=await open({port:+port,account:'sample-regular',device:'390x844'});
const info=()=>page.evaluate(()=>{const a=document.activeElement;if(!a||a===document.body)return null;const r=a.getBoundingClientRect();const cs=getComputedStyle(a);const ring=(cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0)?`outline ${cs.outlineWidth} ${cs.outlineColor}`:'';
 const sh=cs.boxShadow!=='none'?'shadow':'';let par='';for(let n=a.parentElement,i=0;n&&i<3&&!ring;n=n.parentElement,i++){const c=getComputedStyle(n);if(c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>0)par='parent-outline';}
 return {n:(a.getAttribute('aria-label')||a.labels?.[0]?.textContent||a.textContent||'').trim().replace(/\s+/g,' ').slice(0,50),tag:a.tagName,cls:(a.className?.baseVal??a.className??'').toString().split(' ')[0],on:r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight,y:Math.round(r.y),x:Math.round(r.x),ring:ring||par||sh||'NONE',fv:a.matches(':focus-visible'),cov:(()=>{const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t&&!(a===t||a.contains(t)||t.contains(a))?(t.className?.baseVal??t.className??'').toString().split(' ')[0]:''})()};});
for(const n of names.split(',')){
 try{await SCREENS[n](page);await page.evaluate(()=>{scrollTo(0,0);if(!document.querySelector('dialog[open]')){document.body.tabIndex=-1;document.body.focus();document.body.removeAttribute('tabindex');}});
 const stops=[];let first=null;let loop=false;
 for(let i=0;i<+max;i++){await page.keyboard.press('Tab');const s=await info();if(!s){stops.push('(body/browser)');if(stops.length>3){loop=true;break;}continue;}const id=s.n+s.x+'|'+s.cls;if(first===id&&i>2){loop=true;break;}first??=id;stops.push(s);}
 const o=stops.filter(s=>s.n!==undefined);
 console.log(`=== ${n} stops=${o.length}${loop?' (looped)':'+'} offscreen=${o.filter(s=>!s.on).length} noring=${o.filter(s=>s.ring==='NONE').length} covered=${o.filter(s=>s.cov).length}`);
 let run=0,prev='';for(const s of o){const k=s.cls||s.tag;const line=`  ${s.on?' ':'OFF'} ${s.ring.slice(0,28).padEnd(28)} ${s.cov?'cov:'+s.cov:''} "${s.n}" .${s.cls} @${s.x},${s.y}`;if(k===prev){run++;if(run>1)continue;}else{if(run>1)console.log(`     ... +${run-1} more .${prev}`);run=0;}prev=k;console.log(line);}
 }catch(e){console.log('!!! '+n+' '+e.message.split('\n')[0]);}
 await page.goto(base+'/#dashboard');await page.reload();await page.locator('.app-tab').first().waitFor();await settle(page);
}
await close();
