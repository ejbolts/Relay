import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const S='/tmp/relay-review/b-browser/shots/';
const {page,close,problems}=await open({port:8121,account:process.argv[2]||'sample-heavy',device:'390x844'});
const shot=async n=>{await page.screenshot({path:S+n+'.png'});};
await page.waitForTimeout(3000);
await shot('home');
const dump=async()=>page.evaluate(()=>({nodes:document.querySelectorAll('*').length,panels:[...document.querySelectorAll('.cached-tab-panel')].map(p=>[p.hidden,p.querySelectorAll('*').length,(p.firstElementChild?.className||'').slice(0,60)])}));
console.log('home',JSON.stringify(await dump()));
for(const t of ['Training','Social','Body']){
 await page.locator('.app-tab',{hasText:t}).tap();
 await page.waitForTimeout(2500);
 await shot(t);console.log(t,JSON.stringify(await dump()));
 console.log(await page.evaluate(()=>[...document.querySelectorAll('button,[role=tab],a')].filter(e=>e.offsetParent).slice(0,45).map(e=>(e.className+'|'+(e.getAttribute('aria-label')||e.textContent).trim().slice(0,40))).join('\n')));
}
console.log(problems);
await close();
