// Shared by this challenger's checks: a phone with Home settled and prompts away.
import { launch, phone, clearPrompts, settle, tap, stat, median } from '/tmp/relay-review/b-browser/benchlib.mjs';
export { launch, phone, clearPrompts, settle, tap, stat, median };
export const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
export const gotIt = (page) => page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /Got it|Not now|Close|Skip/.test(b.textContent + (b.getAttribute('aria-label') ?? '')))?.click());
/** Closes every prompt that opened by itself, until none has shown for a while. */
export async function shut(page, quiet = 1600, limit = 30000) {
  const end = Date.now() + limit; let last = Date.now();
  while (Date.now() < end && Date.now() - last < quiet) {
    const hit = await page.evaluate(() => {
      const d = [...document.querySelectorAll('dialog[open], [role="dialog"]')].filter((e) => e.checkVisibility() && !e.classList.contains('live-workout-sheet') && !e.closest('.live-workout-sheet > *') && !e.classList.contains('exercise-picker')).at(-1);
      if (!d) return null;
      const bs = [...d.querySelectorAll('button')].filter((x) => x.checkVisibility());
      const b = bs.find((x) => /^(Got it|Skip|Not now|Close|Done|Maybe later|Dismiss|Exit guide|Keep)/i.test(x.getAttribute('aria-label') || x.textContent.trim()));
      b?.click(); return (d.className + ' :: ' + (b ? b.textContent || b.getAttribute('aria-label') : 'NO BUTTON ' + d.innerText.slice(0, 80)));
    });
    if (hit) { last = Date.now(); (page.__shut ??= []).push(hit); }
    await page.waitForTimeout(250);
  }
  return page.__shut ?? [];
}
export async function home(browser, port, account, opts = {}) {
  const p = await phone(browser, port, account, opts);
  await p.page.goto(p.base + '/');
  await p.page.waitForSelector('.next-session h2, .live-session', { timeout: 60000 });
  await shut(p.page, 6000);
  return p;
}
export async function logger(p) {
  const T = (sel, text, ready = () => true, readyArg, after = 400) => tap(p.page, p.cdp, byText, ready, { arg: [sel, text], after, readyArg });
  const go = (s, t) => p.page.evaluate(byText.toString().replace(/^/, '(') + `)([${JSON.stringify(s)},${JSON.stringify(t)}])?.click()`);
  if (await p.page.evaluate(() => !!document.querySelector('.live-session'))) await go('.live-session button', 'Resume');
  else await go('.next-session-actions .primary', 'Start workout');
  await p.page.waitForSelector('.workout-browser .add-set-button', { timeout: 40000 });
  await shut(p.page, 2000);
  return T;
}
