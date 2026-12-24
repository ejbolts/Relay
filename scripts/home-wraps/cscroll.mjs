// node scroll.mjs port size screen n1,n2.. : seeds comments, taps the button low on the screen, reports where things are
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, size, counts='0,3,8,14,24', reduced=''] = process.argv; const [w,h]=size.split('x').map(Number);
const s = await open({ port:+port, account:'sample-regular', device:size, context:{deviceScaleFactor:1.5, ...(reduced?{reducedMotion:'reduce'}:{})} });
const { page, context, base } = s;
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.locator('.discussion-comments-button:visible').nth(5).waitFor({timeout:60000}).catch(()=>console.log('few cards')); await page.waitForTimeout(2500); await clearDialogs(page,1200);
const ids = await page.locator('.discussion-comments-button:visible').evaluateAll(b=>b.map(e=>e.getAttribute('aria-controls').slice(11)));
console.log('cards',ids.length);
const want=counts.split(',').map(Number); const used=[];
for (let i=0;i<want.length;i++) { const id=ids[i+1]; const have=(await (await context.request.get(`${base}/api/sharing/workouts/${id}/comments?offset=0`)).json()).total; for (let k=have;k<want[i];k++) { const r=await context.request.post(`${base}/api/sharing/workouts/${id}/comments`,{data:{body:k%3?`Nice session, comment ${k+1}`:`Comment ${k+1}: that last set looked heavy, how did the squat feel after the long run on Sunday?`,reply_to_id:null,reaction:null}}); if(!r.ok()) { console.log(r.status(), await r.text()); break; } } used.push([id,want[i]]); }
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page,1200);
await page.locator('.app-tab:visible').filter({hasText:'Social'}).evaluate(e=>e.click()); await page.waitForTimeout(3500); await clearDialogs(page,900);
await page.evaluate(()=>setInterval(()=>{const d=document.querySelector('dialog.unlock-spotlight[open]'); if(d){const b=[...d.querySelectorAll('button')]; (b.find(x=>/close|done|continue|skip|later|nice|ok/i.test((x.getAttribute('aria-label')||'')+x.textContent))||b.at(-1))?.click();}},150)); await page.waitForTimeout(3000);
for (const [id,n] of used) {
  const btn=page.locator(`.discussion-comments-button[aria-controls="discussion-${id}"]:visible`); await btn.waitFor();
  await btn.evaluate((e,h)=>window.scrollBy({top:e.getBoundingClientRect().bottom-(h-95),behavior:'instant'}),h); await page.waitForTimeout(400);
  const y0=await page.evaluate(()=>scrollY);
  await page.waitForFunction(()=>!document.querySelector('dialog[open]')); { const b=await btn.boundingBox(); await page.mouse.click(b.x+b.width/2,b.y+b.height/2); } await page.waitForTimeout(2600);
  console.log(port,size,`n=${n}`,JSON.stringify(await page.evaluate(([id,y0])=>{const r=e=>e&&[Math.round(e.getBoundingClientRect().top),Math.round(e.getBoundingClientRect().bottom)];const t=document.getElementById('discussion-'+id);return {moved:Math.round(scrollY-y0),button:r(document.querySelector(`[aria-controls="discussion-${id}"]`)),first:r(t.querySelector('.workout-comment')),composer:r(t.querySelector('.comment-composer')),bar:Math.round(document.querySelector('.app-tab').getBoundingClientRect().top),focus:document.activeElement.className.slice(0,40)}},[id,y0])));
  await page.screenshot({path:`/tmp/relay-review/home-wraps/lab/cs-${port}-${size}-n${n}${reduced}.png`});
  if (process.env.NEXT) continue;
  // read to the end, then close there
  await page.evaluate((id)=>document.querySelector('#discussion-'+id+' .comment-composer').scrollIntoView({block:'end',behavior:'instant'}),id); await page.waitForTimeout(300);
  await btn.evaluate(e=>e.click()); await page.waitForTimeout(900);
  console.log('   closed: button', JSON.stringify(await btn.evaluate(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]})));
}
console.log(s.problems.slice(0,4)); await s.close();
