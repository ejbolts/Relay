// The question: when it shows, keyboard, Escape, Back, focus, names; then sizes, dark and 200% text.
import { go, reset, logger, cards, draft, brief, menu, toastText, undoWhen, tick } from './lib.mjs';
const [port, account = 'sample-regular', part = 'keys'] = process.argv.slice(2);
if (account !== 'sample-edge') await reset(+port, account).catch((e) => console.log('reset', e.message.slice(0, 80)));
const r = await go({ port: +port, account }); const { page } = r;
await logger(page);
const ask = () => page.evaluate(async () => { const c = document.querySelector('.live-workout-sheet .movement-card'); c.querySelector('.movement-overflow summary').click(); await new Promise((d) => setTimeout(d, 400)); [...c.querySelectorAll('.movement-overflow button')].find((b) => /Remove exercise/.test(b.textContent)).click(); await new Promise((d) => setTimeout(d, 700)); return !!document.querySelector('dialog.remove-exercise-dialog[open]'); });
const state = () => page.evaluate(() => { const d = document.querySelector('dialog.remove-exercise-dialog[open]'); const a = document.activeElement; const s = getComputedStyle(a); return { open: !!d, focus: `${a.tagName.toLowerCase()} "${(a.getAttribute('aria-label') ?? a.textContent).trim().slice(0, 40)}"`, ring: `${s.outlineStyle} ${s.outlineWidth}`, hash: location.hash, sheet: !!document.querySelector('.live-workout-sheet:not([hidden])'), cards: document.querySelectorAll('.live-workout-sheet .movement-card').length, toast: document.querySelector('.toast')?.innerText.replace(/\n+/g, ' | ') ?? 'none' }; });
const log = async (t) => console.log(t.padEnd(44), JSON.stringify(await state()));
if (!(await cards(page).nth(0).locator('.row-complete-button[aria-pressed="true"]').count())) await cards(page).nth(0).locator('.row-complete-button').first().evaluate((e) => e.click());
await page.waitForTimeout(500);
if (part === 'keys') {
  console.log('start', brief(await draft(page)));
  // keyboard only
  await cards(page).nth(0).locator('.movement-overflow summary').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const item = cards(page).nth(0).locator('.movement-overflow button', { hasText: 'Remove exercise' }); await item.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(700); await log('keyboard: question');
  console.log(await page.locator('dialog.remove-exercise-dialog').ariaSnapshot().catch((e) => e.message), await page.locator('dialog.remove-exercise-dialog').evaluate((d) => ({ role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), label: document.getElementById(d.getAttribute('aria-labelledby'))?.textContent, desc: document.getElementById(d.getAttribute('aria-describedby'))?.textContent })));
  await page.keyboard.press('Tab'); await log('Tab'); await page.keyboard.press('Tab'); await log('Tab'); await page.keyboard.press('Tab'); await log('Tab');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); await log('Escape');
  await ask(); await page.goBack().catch((e) => console.log('back', e.message.slice(0, 60))); await page.waitForTimeout(900); await log('phone Back');
  if ((await state()).open) await page.keyboard.press('Escape'); if (!(await state()).sheet) await logger(page);
  console.log('asks again', await ask()); await page.mouse.click(5, 40); await page.waitForTimeout(500); await log('tap outside');
  await ask(); await page.locator('dialog.remove-exercise-dialog button', { hasText: 'Keep' }).evaluate((e) => e.click()); await page.waitForTimeout(400); await log('Keep');
  // double tap on Remove
  await ask(); await page.locator('dialog.remove-exercise-dialog button', { hasText: /^Remove$/ }).evaluate((e) => { e.click(); e.click(); }); await page.waitForTimeout(400); await log('Remove tapped twice');
  console.log('undo', await undoWhen(page)); await page.waitForTimeout(500); await log('undone'); console.log(brief(await draft(page)));
  // keyboard: remove, then where is focus and can Undo be reached with Tab?
  await ask(); await page.locator('dialog.remove-exercise-dialog button', { hasText: /^Remove$/ }).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300); await log('Enter on Remove');
  await page.keyboard.press('Tab'); await log('Tab after removal'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await log('Shift+Tab x2');
  await page.waitForTimeout(6000);
  // never otherwise: nothing ticked, only typed weights and a note
  await log('later'); console.log('asks with nothing ticked:', await ask(), brief(await draft(page))); await log('removed at once');
} else {
  const measure = () => page.evaluate(() => { const out = []; const W = innerWidth; const all = document.querySelectorAll('dialog.remove-exercise-dialog[open], dialog.remove-exercise-dialog[open] *, .toast, .toast *'); for (const e of all) { const b = e.getBoundingClientRect(); if (b.width && (b.left < -0.5 || b.right > W + 0.5 || b.bottom > innerHeight + 0.5 || b.top < -0.5)) out.push(`${e.className || e.tagName} ${Math.round(b.left)}..${Math.round(b.right)} y ${Math.round(b.top)}..${Math.round(b.bottom)}`); } const h = document.querySelector('dialog.remove-exercise-dialog h2'); const p = document.querySelector('.toast-text p'); const bs = [...document.querySelectorAll('dialog.remove-exercise-dialog footer button, .toast button')].map((b) => { const x = b.getBoundingClientRect(); return `${Math.round(x.width)}x${Math.round(x.height)}`; }); return { side: document.scrollingElement.scrollWidth - W, off: out.slice(0, 3), title: h && `${Math.round(h.clientHeight / parseFloat(getComputedStyle(h).fontSize) * 10) / 10}em cut ${h.scrollHeight > h.clientHeight + 1}`, toast: p && `${Math.round(p.clientHeight / parseFloat(getComputedStyle(p).lineHeight))} lines cut ${p.scrollHeight > p.clientHeight + 1}`, bs }; });
  const modes = [['light', 0], ['dark', 0], ['light', 200]];
  const sizes = [[320, 568], [330, 700], [340, 700], [344, 882], [350, 780], [360, 780], [370, 780], [375, 667], [390, 844], [400, 844], [412, 915], [430, 932], [440, 956], [466, 678], [690, 829], [1440, 900]];
  for (const [scheme, zoom] of modes) {
    await page.emulateMedia({ colorScheme: scheme }); await page.evaluate((z) => { document.documentElement.style.fontSize = z ? `${z}%` : ''; }, zoom); await page.waitForTimeout(300);
    console.log('==', scheme, zoom || 100, '% ask', await ask());
    for (const [w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); console.log(w, 'question', JSON.stringify(await measure())); if ([320, 360, 390, 440].includes(w)) await page.screenshot({ path: `shots/question-${account}-${scheme}-${zoom || 100}-${w}.png` }); }
    await page.locator('dialog.remove-exercise-dialog button', { hasText: /^Remove$/ }).evaluate((e) => e.click()); await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector('.toast-close')?.focus({ preventScroll: true }));
    for (const [w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); console.log(w, 'toast', JSON.stringify(await measure())); if ([320, 360, 390, 440].includes(w)) await page.screenshot({ path: `shots/toast-${account}-${scheme}-${zoom || 100}-${w}.png` }); }
    console.log('undo', await undoWhen(page)); await page.waitForTimeout(500); console.log(brief(await draft(page)));
  }
}
console.log('problems', r.problems.slice(0, 5)); await r.close();
