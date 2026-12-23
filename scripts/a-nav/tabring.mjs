import { open,wait,chromium } from './lib.mjs';import { SCREENS } from './screens.mjs';import { execFileSync } from 'child_process';
const browser=await chromium.launch();const l=console.log;let n=0;
const run=async(p,sel,name)=>{const e=p.locator(sel).first();try{await e.waitFor({timeout:5000});
 // put focus on the element just before the target, then a real Tab
 const ok=await e.evaluate(x=>{const F='button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,a[href],summary,[tabindex="0"]';const all=[...document.querySelectorAll(F)].filter(y=>y.checkVisibility()&&!y.closest('[inert]'));const i=all.indexOf(x);if(i<1)return 'index '+i;all[i-1].focus();return true;});
 if(ok!==true){l(name,'cannot place',ok);return;}
 await e.scrollIntoViewIfNeeded();await wait(p,300);const b=await e.boundingBox();const clip={x:Math.max(0,b.x-14),y:Math.max(0,b.y-14),width:Math.min(390-Math.max(0,b.x-14),b.width+28),height:b.height+28};const f=[`ct/tr${n}a.png`,`ct/tr${n}b.png`];
 await p.screenshot({path:f[0],clip,scale:'css'});await p.keyboard.press('Tab');await wait(p,500);const b2=await e.boundingBox();const act=await e.evaluate(x=>x===document.activeElement);
 const clip2={...clip,x:clip.x+b2.x-b.x,y:clip.y+b2.y-b.y};await p.screenshot({path:f[1],clip:clip2,scale:'css'});
 l(n,name,'focused by Tab:',act,'moved',Math.round(b2.y-b.y),execFileSync('./py.sh',['-W','ignore','-c',`from PIL import Image,ImageChops
a=Image.open('${f[0]}').convert('RGB');b=Image.open('${f[1]}').convert('RGB').resize(a.size)
d=list(ImageChops.difference(a,b).getdata());print(sum(1 for q in d if max(q)>24),'px changed of',len(d))`]).toString().trim());n++;}catch(x){l(name,'ERR',x.message.split('\n')[0]);}};
let o=await open({port:8112,account:'sample-regular',device:'390x844',browser});let p=o.page;
await run(p,'.discussion-reaction-count:visible','Home reaction count');await run(p,'.quick-bodyweight-form input:visible','Home weight');
await SCREENS.social(p);await run(p,'.discussion-reaction-count:visible','Social reaction count');
await SCREENS.body(p);await run(p,'.body-figure-label:visible','Body figure label');await run(p,'button:visible:has-text("February goal")','Body goal tile');await run(p,'button:visible:has-text("Log weigh-in")','CONTROL Log weigh-in');
await p.locator('.app-tab-navigation .app-tab',{hasText:'Home'}).click();await wait(p,600);await SCREENS.live2(p);await run(p,'.live-workout-sheet .rest-between select:visible','Workout rest select');await run(p,'.live-workout-sheet .set-drag-handle:visible','Workout drag handle');await run(p,'.live-workout-sheet .movement-expand-toggle:visible','Workout collapse');
await o.close();await browser.close();
