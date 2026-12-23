import { open,wait,snap,state,inter,chromium } from './lib.mjs';
import { SCREENS } from './screens.mjs';
import { execFileSync } from 'child_process';
import fs from 'fs';
const browser=await chromium.launch();const l=console.log;
const nm=(p)=>p.evaluate(()=>{const a=document.activeElement;return (a.getAttribute('aria-label')||a.labels?.[0]?.textContent||a.textContent||'').trim().slice(0,46)+' <'+a.tagName+'>'});
const T={
 async startKb(p){await p.locator('.app-tab-navigation .app-tab-start').focus();await p.keyboard.press('Enter');await wait(p,800);l('focus after Enter:',await nm(p));for(let i=0;i<3;i++){await p.keyboard.press('Tab');l(' Tab ->',await nm(p));}
  await p.locator('.app-tab-navigation .app-tab-start').focus();for(let i=0;i<4;i++){await p.keyboard.press('Shift+Tab');l(' Shift+Tab ->',await nm(p));}},
 async rings(p){ // pixel diff focus vs not for suspected no-ring controls
  const test=async(sel,n)=>{const e=p.locator(sel).first();try{await e.scrollIntoViewIfNeeded({timeout:4000});await p.evaluate(()=>document.activeElement?.blur());await wait(p,250);const b=await e.boundingBox();const clip={x:Math.max(0,b.x-8),y:Math.max(0,b.y-8),width:Math.min(390-Math.max(0,b.x-8),b.width+16),height:b.height+16};const f1='/tmp/relay-review/a-nav/ct/r1.png',f2='/tmp/relay-review/a-nav/ct/r2.png';await p.screenshot({path:f1,clip,scale:'css'});await p.keyboard.press('Shift');await e.focus();await wait(p,350);await p.screenshot({path:f2,clip,scale:'css'});
   l(n,'fv='+await e.evaluate(x=>x.matches(':focus-visible')),execFileSync('./py.sh',['-c',`from PIL import Image,ImageChops
a=Image.open('${f1}').convert('RGB');b=Image.open('${f2}').convert('RGB')
d=ImageChops.difference(a,b);n=sum(1 for q in d.getdata() if max(q)>24);print(n,'px changed of',a.width*a.height,'max',max(max(q) for q in d.getdata()))`]).toString().trim());}catch(e){l(n,'ERR',e.message.split('\n')[0]);}};
  await test('.quick-bodyweight-form input','quick weight');await test('.discussion-reaction-count','reaction count');
  await SCREENS.exercises(p);await test('input[placeholder="Search exercises"]','exercise search');
  await SCREENS.body(p);await test('.body-figure-label','body figure label');await test('button:has-text("February goal")','goal stat');
  await p.locator('.app-tab-navigation .app-tab',{hasText:'Home'}).click();await wait(p,600);
  await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);
  const L='.live-workout-sheet ';await test(L+'.workout-type-chip select','workout type');await test(L+'.movement-history-link','exercise name');await test(L+'.movement-expand-toggle','collapse');await test(L+'.set-insert-button','insert set');await test(L+'.set-drag-handle','drag handle');await test(L+'.rest-between-controls select','rest select');},
 async picker(p){await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);await p.locator('.live-workout-sheet .add-exercise-button').click();await wait(p,1500);await snap(p,'a-picker-390x844');l(await p.locator('.exercise-search').evaluate(e=>e.outerHTML+' | '+e.parentElement.outerHTML.slice(0,300)));l((await inter(p,'dialog[open]')).slice(0,16).join('\n'));},
 async drag(p){const c=await p.context().newCDPSession(p);await SCREENS['settings-account'](p);await p.locator('button',{hasText:/^Sign out$/}).click();await wait(p,900);const a=await p.evaluate(()=>scrollY);const b=await p.locator('dialog[open]').boundingBox();const x=195,y=b.y+b.height/2;await snap(p,'a-signout');await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=12;i++){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*20}]});await wait(p,16);}await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(p,700);l('short dialog drag on its content: page scroll',a,'->',await p.evaluate(()=>scrollY));},
 async h1(p){for(const n of ['home','training','exercise','social','friendProfile','body','profile','settings']){await SCREENS[n](p);l(n,await p.evaluate(()=>[...document.querySelectorAll('h1')].filter(e=>e.checkVisibility()).map(e=>e.textContent)),'title:',await p.title(),'focus:',(await state(p)).focus);await p.evaluate(()=>scrollTo(0,0));if(['exercise','friendProfile','profile','settings'].includes(n)){await p.locator('.app-tab-navigation .app-tab',{hasText:'Home'}).click();await wait(p,500);}}},
};
for(const k of process.argv[2].split(',')){const o=await open({port:8112,account:'sample-regular',device:'390x844',browser});l('## '+k);try{await T[k](o.page)}catch(e){l('ERR',e.message.split('\n').slice(0,3).join(' '));await snap(o.page,'x-misc-'+k).catch(()=>{});}await o.close();}
await browser.close();
