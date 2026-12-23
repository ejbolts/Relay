import { open,wait,snap } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const {page:p,close}=await open({port:8111,account:'sample-regular',device:'390x844'});
await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);
await p.evaluate(()=>{window.__l=[];const t0=performance.now();const S='[aria-live]:not([aria-live=off]),[role=status],[role=alert],[role=log],[role=timer]';
 new MutationObserver(ms=>{for(const m of ms){const t=m.target.nodeType===3?m.target.parentElement:m.target;const r=t?.closest?.(S);if(r)window.__l.push([Math.round(performance.now()-t0),r.getAttribute('role')||r.getAttribute('aria-live'),(r.className||'').toString().slice(0,40),r.textContent.trim().slice(0,90)]);for(const n of m.addedNodes||[]){if(n.nodeType===1){const q=n.matches?.(S)?n:n.querySelector?.(S);if(q)window.__l.push([Math.round(performance.now()-t0),'ADDED '+(q.getAttribute('role')||q.getAttribute('aria-live')),(q.className||'').toString().slice(0,40),q.textContent.trim().slice(0,90)]);}}}}).observe(document.body,{subtree:true,childList:true,characterData:true});});
const b=p.locator('.live-workout-sheet button[aria-label^="Complete set"]:visible').first();await b.click();await wait(p,12000);
let l=await p.evaluate(()=>window.__l.splice(0));console.log('after ticking a set, 12s:',l.length);console.log(l.slice(0,30).map(x=>x.join(' | ')).join('\n'));
console.log('rest pill html:',await p.evaluate(()=>document.querySelector('.rest-pill,[class*=rest-pill]')?.outerHTML.slice(0,1500)));
// end rest
await p.locator('.rest-pill-end').click();await wait(p,3000);l=await p.evaluate(()=>window.__l.splice(0));console.log('after End rest:',l.map(x=>x.join(' | ')).join('\n'));
await p.locator('.workout-sheet-grab').click();await wait(p,8000);l=await p.evaluate(()=>window.__l.splice(0));console.log('minimised 8s:',l.length,l.slice(0,5).map(x=>x.join(' | ')).join('\n'));
await close();
