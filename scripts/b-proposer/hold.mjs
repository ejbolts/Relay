// Does a 60 ms tap count as a long press when the page is busy? node hold.mjs port account
import { launch, phone, clearPrompts } from '/tmp/relay-review/b-browser/benchlib.mjs';
const [port,account]=process.argv.slice(2);const b=await launch();const p=await phone(b,port,account,{});const {page,cdp}=p;
await page.goto(p.base+'/');await page.waitForSelector('.next-session h2, .live-session');await clearPrompts(page,8000);
for(let k=0;k<4;k++){await page.evaluate(()=>[...document.querySelectorAll('dialog[open] button')].find(b=>/Got it/.test(b.textContent))?.click());await page.waitForTimeout(1200);}
await page.evaluate(()=>{window.__h=[];window.__busy=0;addEventListener('pointerdown',e=>{__h.push(['down',Math.round(performance.now()-e.timeStamp)]);window.__d=e.timeStamp;if(__busy)setTimeout(()=>{const t=performance.now();while(performance.now()-t<__busy);},0);},true);addEventListener('pointerup',e=>__h.push(['up',Math.round(e.timeStamp-__d),'handled',Math.round(performance.now()-__d)]),true);});
for(const busy of [0,300,800,800,800,1500]){
 await page.evaluate((b)=>{__h.length=0;__busy=b;scrollTo(0,0);},busy);await page.waitForTimeout(300);
 // A Home card's plain heading: nothing opens there on a tap.
 const at=await page.evaluate(()=>{const e=[...document.querySelectorAll('[data-home-section] h2')].find(x=>x.checkVisibility()&&x.getBoundingClientRect().top>200&&x.getBoundingClientRect().bottom<innerHeight-120);const r=e.getBoundingClientRect();return{x:r.left+15,y:r.top+r.height/2,text:e.textContent};});
 const one=cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:at.x,y:at.y}]});await new Promise(r=>setTimeout(r,60));const two=cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await Promise.all([one,two]);
 await page.waitForTimeout(busy+900);
 const r=await page.evaluate(()=>({editing:!!document.querySelector('.home-sections.is-editing'),h:__h.map(x=>x.join(' '))}));console.log(port,'busy',busy,'on',at.text,JSON.stringify(r));
 if(r.editing){await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Cancel'&&b.checkVisibility())?.click());await page.waitForTimeout(900);}
}
await b.close();
