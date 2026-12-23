import { open,wait,snap,state,inter } from './lib.mjs';
const {page:p,close}=await open({port:8111,account:'sample-regular',device:'390x844'});
await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,3500);
console.log(await state(p));await snap(p,'a-start-now');console.log((await inter(p,'.live-workout-sheet').catch(()=>['no sheet'])).slice(0,14).join('\n'));
console.log(await p.evaluate(()=>{const s=document.querySelector('.live-workout-sheet');return s?[...new Set([...s.querySelectorAll('*')].map(e=>e.className?.baseVal??e.className).filter(c=>/movement|set-details|set-row/.test(c)))].slice(0,20):null}));
await close();
