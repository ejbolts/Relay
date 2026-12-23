import { open,snap,state,wait,settle,chromium,inter } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const browser=await chromium.launch();const l=console.log;
const sh=(s)=>`${s.hash} idx${s.idx} y${s.scroll} dlg=[${s.dialogs}] live=${s.live}`;
const where=async(p)=>p.url().startsWith('about')?'LEFT THE APP ('+p.url()+')':sh(await state(p));
const T={
 async minimise(p){await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);
  for(let i=0;i<2;i++){await p.locator('.workout-sheet-grab').click();await wait(p,1000);l('minimised',await where(p));if(i==0){await p.locator('.app-tab-navigation .app-tab-start').click();await wait(p,1200);l('resumed',await where(p));}}
  for(let i=0;i<6;i++){await p.goBack().catch(()=>{});await wait(p,1000);l('Back',await where(p));if(p.url().startsWith('about'))break;}},
 async historyLink(p){await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);
  await p.locator('.movement-history-link').first().click();await wait(p,1500);l('exercise from workout',await where(p));await snap(p,'a-live-exercise-390x844');
  l(await p.locator('.overlay-header-back:visible').getAttribute('aria-label'));await p.locator('.overlay-header-back:visible').click();await wait(p,1200);l('header back',await where(p));await snap(p,'a-live-exercise-back-390x844');},
 async scrollThrough(p){
  const c=await p.context().newCDPSession(p);
  const scroll=async(x,y,d)=>{await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=15;i++){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*d/15}]});await wait(p,16);}await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(p,700);return p.evaluate(()=>Math.round(scrollY));};
  const chk=async(n,o,x,y)=>{await o();await wait(p,900);const a=await p.evaluate(()=>Math.round(scrollY));const b=await scroll(x,y,300);const box=await p.evaluate(()=>{const r=document.querySelector('dialog[open]')?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height].map(Math.round):null});l(n,`bg scroll ${a} -> ${b}`,'at',x,y,'dialog',box);await p.evaluate(()=>scrollTo(0,0));};
  await chk('control (no dialog)',async()=>{},195,500);await p.evaluate(()=>scrollTo(0,0));
  await chk('notifications, on list',()=>SCREENS.notifications(p),195,400);
  await chk('notifications, on backdrop',async()=>{},195,760);
  await p.keyboard.press('Escape');await wait(p,500);
  await chk('start menu, on page',()=>SCREENS.startMenu(p),195,300);
  await p.keyboard.press('Escape');await wait(p,500);
  await p.locator('.app-tab-navigation .app-tab',{hasText:'Training'}).click();await wait(p,900);
  await chk('day sheet, content',async()=>{await p.locator('.calendar-day.trained:visible').last().click();},195,650);
  await chk('day sheet, backdrop',async()=>{if(!(await p.locator('dialog[open]').count()))await p.locator('.calendar-day.trained:visible').last().click();},195,200);
 },
};
for(const k of process.argv[2].split(',')){const o=await open({port:8111,account:'sample-regular',device:'390x844',browser});l('## '+k);try{await T[k](o.page)}catch(e){l('ERR',e.message.split('\n')[0]);await snap(o.page,'x-nav4-'+k).catch(()=>{});}await o.close();}
await browser.close();
