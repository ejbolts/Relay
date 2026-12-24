// node layouts.mjs <port> : the exercise card in two arrangements, measured from 320 to 440 px
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const s = await open({ port: process.argv[2], account: 'sample-edge', device: '390x844' }); const { page } = s; await ready(page);
await page.locator('.app-tab').first().click(); await page.getByRole('button', { name: /^Edit split$/ }).first().click();
const ed = page.locator('dialog.routine-editor-screen'); await ed.waitFor(); await page.waitForTimeout(900);
// Every day open, so all planned exercises count.
const names = ['Barbell Bench Press', 'Single-Arm Half-Kneeling Landmine Press'];
const B = `.routine-editor .routine-exercise-card{position:relative}.routine-editor .routine-exercise-actions{position:absolute;top:2px;right:0;background:none}.routine-editor .routine-exercise-card-name{padding-right:84px;display:block}`;
let tag;
for (const [name, css] of [['A name first, buttons below', ''], ['B buttons beside the name', B]]) {
  await tag?.evaluate((e) => e.remove()); tag = css ? await page.addStyleTag({ content: css }) : undefined;
  for (const w of [320, 330, 340, 350, 360, 370, 380, 390, 400, 412, 420, 430, 440]) {
    await page.setViewportSize({ width: w, height: 1300 }); await page.waitForTimeout(200); const all = { cards: 0, twoLines: 0, height: 0, muscleLines: 0 };
    const days = await ed.locator('.routine-day').count();
    for (let d = 0; d < days; d += 1) { const day = ed.locator('.routine-day').nth(d); if (!(await day.evaluate((e) => e.classList.contains('is-open')))) { await day.locator('button').first().click(); await page.waitForTimeout(450); }
      const r = await day.evaluate((e) => { const lines = (x) => { const g = document.createRange(); g.selectNodeContents(x); const t = []; for (const q of g.getClientRects()) if (q.height > 8 && !t.some((y) => Math.abs(y - q.top) < 8)) t.push(q.top); return t.length; }; return [...e.querySelectorAll('.routine-exercise-card')].map((c) => [lines(c.querySelector('.routine-exercise-card-name')), Math.round(c.getBoundingClientRect().height), lines(c.querySelector('.routine-exercise-main small') ?? c)]); });
      for (const [n, h, m] of r) { all.cards += 1; if (n > 1) all.twoLines += 1; all.height += h; all.muscleLines += m; } }
    console.log(name, w, `cards ${all.cards}, names on two lines ${all.twoLines}, muscle lines ${all.muscleLines}, height ${all.height}`);
    if ([320, 360, 390].includes(w)) { await ed.locator('.routine-day').first().evaluate((e) => { if (!e.classList.contains('is-open')) e.querySelector('button').click(); }); await page.waitForTimeout(500); await ed.locator('.routine-cycle-heading').evaluate((e) => e.scrollIntoView({ block: 'start' })); await page.waitForTimeout(200); await page.screenshot({ path: `layout-${name[0]}-${w}.png` }); }
  }
}
await s.close();
