import { open,wait,snap,chromium } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const browser=await chromium.launch();
const an=(p)=>p.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').map(a=>{const t=a.effect?.getComputedTiming?.()||{};const e=a.effect?.target;return `${a.animationName||a.transitionProperty||'waapi'}:${Math.round(t.duration)}ms x${t.iterations} .${(e?.className?.baseVal??e?.className??'').toString().split(' ')[0]}`}));
for(const rm of ['no-preference','reduce']){const o=await open({port:8112,account:'sample-regular',device:'390x844',browser,context:{reducedMotion:rm}});const p=o.page;
 for(const n of ['home','training','social','body','profile','collection','live2']){try{
  await SCREENS[n](p);await wait(p,1500);const a=await an(p);console.log(rm,n,a.length,[...new Set(a)].slice(0,8).join(' ; '));
  if(n==='collection'){await p.keyboard.press('Escape');await wait(p,500);}
  if(n==='profile'||n==='collection'){await p.locator('.app-tab-navigation .app-tab',{hasText:'Home'}).click();await wait(p,500);}
 }catch(e){console.log(rm,n,'ERR',e.message.split('\n')[0]);}}
 await p.keyboard.press('Escape');await wait(p,1500);console.log(rm,'minimised',[...new Set(await an(p))].join(' ; '));
 // transition when opening a sheet
 await p.locator('.app-tab-navigation .app-tab',{hasText:'Training'}).click();await wait(p,900);await p.locator('.calendar-day.trained:visible').last().click();await wait(p,30);console.log(rm,'sheet opening',[...new Set(await an(p))].slice(0,6).join(' ; '));
 console.log('viewport',await p.evaluate(()=>document.querySelector('meta[name=viewport]').content));
 await o.close();}
await browser.close();
