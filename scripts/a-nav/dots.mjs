import { open,wait } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const o=await open({port:8111,account:'sample-regular',device:'390x844'});const p=o.page;
await SCREENS.exercise(p);const b=p.locator('.exercise-options-trigger:visible');await b.screenshot({path:'shots/dots-ex.png'});
console.log(await b.evaluate(e=>{const s=e.querySelector('svg');const c=[...s.querySelectorAll('*')].map(x=>{const y=getComputedStyle(x);return [x.tagName,y.fill,y.stroke,y.strokeWidth,x.getAttribute('r'),x.getAttribute('d')]});return [s.outerHTML.slice(0,400),getComputedStyle(e).color,JSON.stringify(c)]}));
await SCREENS.live2(p);const l=p.locator('.live-workout-options:visible');await l.screenshot({path:'shots/dots-live.png'});
console.log(await l.evaluate(e=>e.innerHTML.slice(0,400)+' '+getComputedStyle(e).color));
const h=p.locator('.live-workout-header');await h.screenshot({path:'shots/live-head.png'});
await o.close();
