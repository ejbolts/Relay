import { open,wait,snap,state } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const {page:p,close}=await open({port:8111,account:'sample-regular',device:'390x844'});
await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);
const nm=()=>p.evaluate(()=>{const a=document.activeElement;const r=a.getBoundingClientRect();const cs=getComputedStyle(a);return `${(a.getAttribute('aria-label')||a.labels?.[0]?.textContent||a.textContent||'').trim().slice(0,46)} <${a.tagName}> ${cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0?'ring':'NORING'}`});
const seq=[];for(let i=0;i<45;i++){await p.keyboard.press('Tab');seq.push(await nm());}
console.log(seq.join('\n'));
await close();
