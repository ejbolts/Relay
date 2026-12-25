// perf.mjs: the first opening of Training with the whole calendar, and one arrow key, before (8452) and after (8451), 4x slower CPU.
import { open } from './tools/relay.mjs';
const rounds = Number(process.argv[2] ?? 4);
const res = { 8452: [], 8451: [] }; const keys = [], taps = { 8452: [], 8451: [] };
for (let r=0;r<rounds;r++) for (const port of r%2?[8451,8452]:[8452,8451]) {
  const { page, context, close } = await open({ port, account:'sample-heavy', device:'390x844', cpu: 4, context:{ reducedMotion:'reduce' } });
  await page.waitForTimeout(2500);
  const c = await context.newCDPSession(page); await c.send('Performance.enable');
  const m = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const a = await m(); await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(4500);
  // everything: swipe to the start of the loaded months a few times, so that all history is drawn
  for (let i=0;i<5;i++) { await page.locator('.history-calendar-panel .calendar-scroll').evaluate(e=>{e.scrollLeft=0}); await page.waitForTimeout(900); }
  const b = await m(); res[port].push({ script: b.ScriptDuration-a.ScriptDuration, style: b.RecalcStyleDuration-a.RecalcStyleDuration, layout: b.LayoutDuration-a.LayoutDuration, task: b.TaskDuration-a.TaskDuration, months: await page.locator('.history-calendar-panel [data-month]').count() });
  taps[port].push(await page.evaluate(async()=>{ const days=[...document.querySelectorAll('.history-calendar-panel .calendar-month:last-child button.calendar-day')].slice(3,13); const out=[]; for (const d of days){ const t=performance.now(); d.focus({preventScroll:true}); document.body.offsetHeight; out.push(performance.now()-t); await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,30))); } out.sort((x,y)=>x-y); return out[5]; }));
  if (port===8451) keys.push(await page.evaluate(async()=>{ const out=[]; const day=document.querySelector('.history-calendar-panel .calendar-month:last-child button.calendar-day'); day.focus(); for (let i=0;i<20;i++){ const t=performance.now(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true})); document.body.offsetHeight; out.push(performance.now()-t); await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,30))); } out.sort((x,y)=>x-y); return { median: out[10], max: out[19] }; }));
  await close();
}
const med=(a)=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
for (const p of [8452,8451]) console.log(p===8452?'before':'after ', Object.fromEntries(['script','style','layout','task'].map(k=>[k,Math.round(1000*med(res[p].map(x=>x[k])))+' ms'])), 'months', res[p][0].months, 'focus on a tap', med(taps[p]).toFixed(1)+' ms');
console.log('one arrow key', keys.map(k=>`${k.median.toFixed(1)}/${k.max.toFixed(1)}`).join(' '));
