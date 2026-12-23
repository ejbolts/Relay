// Puts away a live workout left on a test server: node discard.mjs port account
import { launch, phone } from './lib.mjs';
const [port,account]=process.argv.slice(2); const b=await launch(); const p=await phone(b,port,account,{});
await p.page.goto(p.base+'/robots.txt').catch(()=>{});
console.log(await p.page.evaluate(async()=>{const l=await(await fetch('/api/active-workout')).json(); if(!l.draft) return 'none'; const r=await fetch('/api/active-workout',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({revision:l.revision,base:l.draft,draft:null})}); return r.status;}));
await b.close();
