import { open,wait,snap,state } from './lib.mjs';
const l=console.log;const {page:p,close}=await open({port:8111,account:'sample-regular',device:'390x844'});
await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,2500);
const L='.live-workout-sheet ';
if(!(await p.locator(L+'.movement-card').count())){await p.locator(L+'.add-exercise-button').click();await wait(p,1200);await p.locator('dialog[open] .exercise-option-select').first().click();await wait(p,900);l('after picking',await state(p));const c=p.locator('dialog[open] .popup-dialog-actions button, dialog[open] button',{hasText:/^Add/}).last();if(await p.locator('dialog[open]').count())await c.click({timeout:4000}).catch(e=>l(e.message.split('\n')[0]));await wait(p,1500);}
l('classes',await p.evaluate(()=>[...new Set([...document.querySelectorAll('.live-workout-sheet article')].map(e=>e.className))]));
const rows=()=>p.evaluate(()=>{const s=document.querySelector('.live-workout-sheet');return {cards:[...s.querySelectorAll('.movement-card')].slice(0,2).map(c=>({name:c.querySelector('h2')?.textContent,rows:c.querySelectorAll('.set-details').length,ticks:[...c.querySelectorAll('.row-complete-button')].map(b=>b.getAttribute('aria-label')).join(', ')}))}});
const at=async(loc,dt)=>{await loc.scrollIntoViewIfNeeded();await wait(p,500);const r=await loc.boundingBox();const x=r.x+r.width/2,y=r.y+r.height/2;const hit=await p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y)?.closest('button');return e?(e.getAttribute('aria-label')||e.textContent.trim()):null},[x,y]);l(' tapping',Math.round(x),Math.round(y),'hits:',hit);
 await p.touchscreen.tap(x,y);if(dt){await wait(p,dt);const h2=await p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y)?.closest('button');return e?(e.getAttribute('aria-label')||e.textContent.trim()):null},[x,y]);l('  second tap would hit:',h2);await p.touchscreen.tap(x,y);}await wait(p,1500);};
l('start',JSON.stringify(await rows()));
const add=()=>p.locator(L+'.movement-card').first().locator('button',{hasText:'Add set'}).last();
await at(add(),0);l('single Add set',JSON.stringify((await rows()).cards[0]));
for(const g of [60,120,250]){await at(add(),g);l(`double Add set gap ${g}`,JSON.stringify((await rows()).cards[0]));}
const tick=()=>p.locator(L+'.movement-card').first().locator('button[aria-label^="Complete set"]').first();
await at(tick(),0);l('single tick',JSON.stringify((await rows()).cards[0].ticks));
for(const g of [60,120,250,400]){await at(tick(),g);l(`double tick gap ${g}`,JSON.stringify((await rows()).cards[0].ticks));}
await snap(p,'a-dbl-tick');await close();
