// The workout type exercises editor (Settings > Training > Workout types): same cards as the split's day.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, tag, account = 'sample-edge', scheme = 'light'] = process.argv.slice(2);
const s = await open({ port, account, device: '390x844', context: { colorScheme: scheme } }); const { page } = s; await ready(page);
await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor(); await page.waitForTimeout(300);
await page.locator('.settings-category-card:visible').filter({ hasText: 'Training' }).first().click(); await page.waitForTimeout(800);
const list = page.locator('.workout-types-exercises:visible'); if (!(await list.count())) await page.getByRole('button', { name: /^Workout types/ }).first().click(); await page.waitForTimeout(500);
await list.first().click(); const d = page.locator('.type-exercises-dialog'); await d.waitFor(); await page.waitForTimeout(700);
for (const name of ['Barbell Bench Press', 'Incline Dumbbell Press', 'Single-Arm Half-Kneeling Landmine Press']) { await d.locator('.routine-add-exercise').click(); await d.locator('.routine-exercise-search-box input').fill(name); await page.waitForTimeout(500); await d.locator('.routine-exercise-search-results > button').first().click(); await page.waitForTimeout(400); }
for (const text of [100, 200]) { const style = text > 100 ? await page.addStyleTag({ content: `:root{font-size:${text}%!important}` }) : null;
  for (const w of [320, 344, 360, 390, 412, 440, 1440]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200);
    console.log(tag, account, `${text}%`, w, JSON.stringify(await d.evaluate((e) => { const cards = [...e.querySelectorAll('.routine-exercise-card')]; const cut = cards.flatMap((c) => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('button, summary, select')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1 || q.right > innerWidth); }); }).length; const small = [...e.querySelectorAll('.routine-exercise-card :is(button, summary, .routine-rep-range select)')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && (q.width < 43.5 || q.height < 43.5); }).length; return { sideways: e.scrollWidth - e.clientWidth, cards: cards.length, cut, small }; })));
    if ([320, 390, 1440].includes(w)) await page.screenshot({ path: `te-${tag}-${text}-${w}.png` }); }
  await style?.evaluate((x) => x.remove()); }
console.log('problems', JSON.stringify(s.problems)); await s.close();
