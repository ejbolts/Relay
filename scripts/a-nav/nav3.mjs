import { open,snap,state,wait,settle,chromium,inter } from './lib.mjs';
const browser=await chromium.launch();
const sh=(s)=>`${s.hash} idx${s.idx} y${s.scroll} dlg=[${s.dialogs}] live=${s.live} focus=${s.focus}`;
const where=async(p)=>p.url().startsWith('about')?'LEFT THE APP ('+p.url()+')':sh(await state(p));
const o=await open({port:8111,account:'sample-regular',device:'390x844',browser});const p=o.page;const l=console.log;
const go=async()=>{await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);};
await go();l('live',await where(p));
const live=p.locator('.live-workout-sheet');
await p.goBack();await wait(p,1000);l('Back',await where(p));await snap(p,'a-live-min-390x844');
await p.locator('.app-tab-navigation .app-tab-start').click();await wait(p,1200);l('Resume',await where(p));
await p.keyboard.press('Escape');await wait(p,900);l('Escape in live',await where(p));
if(!(await state(p)).live){await p.locator('.app-tab-navigation .app-tab-start').click();await wait(p,1200);}
// menus and sheets in the workout
const trial=async(n,openFn,shot)=>{try{await openFn();await wait(p,900);if(shot)await snap(p,'a-live-'+shot+'-390x844');l(n,'open',await where(p),'menus='+await p.locator('[role=menu]:visible, details.movement-overflow[open]').count());
 await p.keyboard.press('Escape');await wait(p,800);l(n,'Esc ',await where(p),'menus='+await p.locator('[role=menu]:visible, details.movement-overflow[open]').count());
 if(!(await state(p)).live){l(n,'>> Escape left the workout');await p.locator('.app-tab-navigation .app-tab-start').click();await wait(p,1200);}
 await openFn();await wait(p,900);await p.goBack();await wait(p,900);l(n,'Back',await where(p),'menus='+await p.locator('[role=menu]:visible, details.movement-overflow[open]').count());
 if(!(await state(p)).live){await p.locator('.app-tab-navigation .app-tab-start').click();await wait(p,1200);}
 }catch(e){l(n,'ERR',e.message.split('\n')[0]);await snap(p,'x-'+shot);for(let i=0;i<3;i++){await p.keyboard.press('Escape');await wait(p,400);}if(!(await state(p)).live){await p.locator('.app-tab-navigation .app-tab-start').click();await wait(p,1200);}}};
await trial('workout options menu',()=>live.locator('.live-workout-options').click(),'menu');
await trial('exercise menu',()=>live.locator('summary[aria-label="Actions for Back Squat"]').click(),'exmenu');
await trial('set type menu',()=>live.locator('.set-number-cell').nth(1).click(),'setmenu');
await trial('edit set',()=>live.locator('button[aria-label^="Edit weight for set 3"]').first().click(),'editset');
await trial('plate calc',()=>live.locator('.plate-calculator-button').first().click(),'plates');
await trial('add exercise',()=>live.locator('.add-exercise-button').click(),'picker');
await trial('finish',()=>live.locator('.live-workout-header button',{hasText:'Finish'}).click(),'finish');
await trial('history',()=>live.locator('.movement-history-link').first().click(),'history');
await trial('workout details',()=>live.locator('.workout-details-toggle').click(),'details');
await trial('time',()=>live.locator('.workout-header-time-button').click(),'time');
console.log(o.problems);await o.close();await browser.close();
