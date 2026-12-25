import { open, dismissPrompts } from './tools/relay.mjs';
const { page, close } = await open({ port:'8451', account:'sample-heavy', device:'390x844' }); page.setDefaultTimeout(6000); await dismissPrompts(page);
await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(1500); await page.locator('.calendar-scroll .trained').locator('visible=true').last().click(); await page.waitForTimeout(700); await page.locator('dialog[open] .edit-workout-button, dialog[open] button',{hasText:/^Edit/}).first().click(); await page.waitForTimeout(1500);
await page.evaluate(() => { const m=document.createElement('button'); document.body.prepend(m); m.focus(); m.remove(); }); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
for (let i=0;i<3;i++) { await page.keyboard.press('Tab'); console.log(await page.evaluate(()=>document.activeElement.outerHTML.slice(0,140)+' label='+[...(document.activeElement.labels??[])].map(l=>l.innerText.slice(0,30)))); }
await page.screenshot({ path:'px/edit-skip.png' }); await close();
