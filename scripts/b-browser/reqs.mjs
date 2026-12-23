import { launch, phone, clearPrompts } from './lib.mjs';
const [port=8123,account='sample-regular']=process.argv.slice(2); const b=await launch(); const p=await phone(b,port,account,{});
await p.page.goto(p.base+'/'); await p.page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:60000}); await clearPrompts(p.page,4000); await p.page.waitForTimeout(8000); await p.page.close();
const page=await p.context.newPage(); const t0=Date.now(); const seen=[]; page.on('response',r=>{const u=new URL(r.url());if(u.pathname.startsWith('/api/'))seen.push([Date.now()-t0,r.status(),r.request().method(),u.pathname+u.search,r.headers()['content-length']||'']);}); await page.goto(p.base+'/'); await page.waitForTimeout(9000); for(const s of seen)console.log(s.join(' ')); await b.close();
