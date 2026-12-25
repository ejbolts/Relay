import { open, at, J, clear } from './lib.mjs';
const [port='8451',device='390x844']=process.argv.slice(2);
const { page, close } = await open({ port, account:'sample-regular', device }); const k=async(x,w=350)=>{await page.keyboard.press(x); await page.waitForTimeout(w);}; await clear(page);
const s=async()=>{const a=await at(page); return `${a.d} seen=${a.seen} sy=${a.sy}`};
await page.locator('.week-strip [data-date="2026-12-23"]').focus(); J('strip', await s());
for (const x of ['PageDown','ArrowRight','ArrowRight','Enter']) { await k(x); J("active", await page.evaluate(()=>{const a=document.activeElement;return a.tagName+"."+String(a.className).slice(0,50)+" in "+(a.closest("dialog")?.innerText.slice(0,80).replace(/\n/g,"|")??"page")})); J(x, x==='Enter'? await page.evaluate(()=>document.querySelector('dialog[open]')?.innerText.slice(0,40).replace(/\n/g,'|')):await s()); if (x==='ArrowRight') await page.screenshot({path:`px/f1-${port}-${device}.png`}); }
await close();
