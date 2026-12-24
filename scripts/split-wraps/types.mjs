import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, tag] = process.argv.slice(2);
const s = await open({ port, account: 'sample-edge', device: '390x844' }); const { page } = s; await ready(page);
await page.locator('.app-tab').first().click(); await page.getByRole('button', { name: /^Edit split$/ }).first().click();
const ed = page.locator('dialog.routine-editor-screen'); await ed.waitFor(); await page.waitForTimeout(900); const day = ed.locator('.routine-day.is-open');
await day.locator('.routine-day-add-type').click(); await page.waitForTimeout(200); await day.locator('.routine-day-add-type').click(); await page.waitForTimeout(300);
for (const w of [320, 344, 360, 390, 440]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(200);
  console.log(tag, w, JSON.stringify(await day.locator('.routine-day-type').evaluateAll((all) => all.map((e) => { const c = document.createElement('canvas').getContext('2d'); const f = getComputedStyle(e); c.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`; const need = Math.round(c.measureText(e.selectedOptions[0].text).width); const has = Math.round(e.clientWidth - parseFloat(f.paddingLeft) - parseFloat(f.paddingRight)); return `${e.selectedOptions[0].text}: needs ${need}, has ${has}, pill ${Math.round(e.getBoundingClientRect().width)}, ${f.fieldSizing}`; }))));
  await day.locator('.routine-day-tools').screenshot({ path: `types-${tag}-${w}.png` }); }
await s.close();
