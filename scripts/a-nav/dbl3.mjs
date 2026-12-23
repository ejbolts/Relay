import { open,wait,snap,state } from './lib.mjs';
const l=console.log;const {page:p,close}=await open({port:8111,account:'sample-regular',device:'390x844'});
await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,2500);
await p.evaluate(()=>{window.__t=[];const t0=performance.now();window.__mark=(m)=>window.__t.push([Math.round(performance.now()-t0),m]);
 for(const ev of ['pointerdown','click'])document.addEventListener(ev,e=>window.__mark(ev+' on '+((e.target.closest('button')?.getAttribute('aria-label'))||e.target.closest('button')?.textContent||e.target.tagName+'.'+(e.target.className?.baseVal??e.target.className)).slice(0,60)),true);
 let last='';const f=()=>{const b=[...document.querySelectorAll('.live-workout-sheet .movement-card')][0]?.querySelectorAll('.row-complete-button')[1];if(b){const r=b.getBoundingClientRect();const s=b.getAttribute('aria-label')+' @y'+Math.round(r.y+r.height/2)+' inert='+!!b.closest('[inert]')+' dis='+b.disabled;if(s!==last){last=s;window.__mark('ROW2 '+s);}}requestAnimationFrame(f)};f();});
const btn=()=>p.locator('.live-workout-sheet .movement-card').first().locator('.row-complete-button').nth(1);
const run=async(name,gaps)=>{if((await btn().getAttribute('aria-label')).startsWith('Mark')){await btn().click();await wait(p,1500);}
 await btn().scrollIntoViewIfNeeded();await wait(p,900);const r=await btn().boundingBox();const x=r.x+r.width/2,y=r.y+r.height/2;
 await p.evaluate(()=>window.__t.length=0);await p.touchscreen.tap(x,y);for(const g of gaps){await wait(p,g);await p.touchscreen.tap(x,y);}await wait(p,1800);
 l('##',name,'final:',await btn().getAttribute('aria-label'));l((await p.evaluate(()=>window.__t.splice(0))).map(a=>'  '+a.join(' ')).join('\n'));};
await run('single tap',[]);await run('single tap again',[]);for(const g of [80,150,250,400,700])await run('double '+g,[g]);
await snap(p,'a-dbl-tick2');await close();
