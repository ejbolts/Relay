// node sweep.mjs <port> <tag> <account> <scheme> : counts faults in the split editor, library, volume sheet and Settings at every width and text size
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
import fs from 'node:fs';
const [port, tag, account, scheme = 'light'] = process.argv.slice(2);
const s = await open({ port, account, device: '390x844', context: { colorScheme: scheme } }); const { page } = s; await ready(page);
const wait = (ms) => page.waitForTimeout(ms);
const widths = [320, 330, 340, 344, 350, 360, 370, 380, 390, 400, 410, 412, 420, 430, 440];
const found = [];
/** Faults a person sees: sideways scroll, a control outside its card or screen, cut text, a control's label on two lines, a small target. */
const faults = (root) => {
  const top = [...document.querySelectorAll(root)].find((e) => e.offsetParent || e.tagName === 'DIALOG'); if (!top) return null;
  const out = []; const say = (kind, e, extra = '') => out.push([kind, `${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 2).join('.')}`, (e.getAttribute('aria-label') || e.textContent).trim().replace(/\s+/g, ' ').slice(0, 40), extra]);
  const scroller = top.tagName === 'DIALOG' ? top : document.scrollingElement; if (scroller.scrollWidth > scroller.clientWidth + 1) say('sideways', scroller, scroller.scrollWidth - scroller.clientWidth);
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1;
  const lines = (e) => { const g = document.createRange(); g.selectNodeContents(e); const h = parseFloat(getComputedStyle(e).fontSize); const tops = []; for (const r of g.getClientRects()) if (r.width > 0 && r.height > h * 0.6 && !tops.some((t) => Math.abs(t - r.top) < h * 0.8)) tops.push(r.top); return tops.length; };
  for (const e of top.querySelectorAll('button, select, input:not([type=file]), summary, label.pulse-button')) {
    if (!seen(e) || e.closest('.app-tab-bar')) continue; const r = e.getBoundingClientRect(); const card = e.closest('.routine-day, .settings-panel, .split-template-card')?.getBoundingClientRect() ?? { left: 0, right: innerWidth };
    if (r.left < Math.max(0, card.left) - 1 || r.right > Math.min(innerWidth, card.right) + 1) say('cut off', e, Math.round(Math.max(card.left - r.left, r.right - Math.min(innerWidth, card.right))));
    if (/checkbox|radio|range|color/.test(e.type)) continue;
    // What a finger hits, so an enlarged touch area counts: four points 21 px from the middle.
    if (r.width < 43.5 || r.height < 43.5) { const x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 80 || y > innerHeight - 90) continue; const hits = [[0, -21], [0, 21], [-21, 0], [21, 0]].filter(([a, b]) => { const h = document.elementFromPoint(x + a, y + b); return h && (e.contains(h) || h.contains(e) && h.tagName === 'LABEL'); }).length; if (hits < 4) say('small', e, `${Math.round(r.width)}x${Math.round(r.height)}`); }
    if (e.tagName === 'BUTTON' && !e.children.length && lines(e) > 1) say('label on lines', e, lines(e));
  }
  for (const e of top.querySelectorAll('*')) { if (e.children.length || !e.textContent.trim() || !seen(e) || /OPTION|SELECT|STYLE/.test(e.tagName)) continue; const c = getComputedStyle(e); if (c.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) say('cut text', e, `${Math.round((100 * e.clientWidth) / e.scrollWidth)}%`); }
  return out;
};
let textStyle; const setText = async (t) => { await textStyle?.evaluate((e) => e.remove()); textStyle = t === 100 ? undefined : await page.addStyleTag({ content: `:root{font-size:${t}%!important}` }); };
async function sweep(name, root) {
  for (const text of [100, 150, 200]) { await setText(text); const by = {};
    for (const w of widths) { await page.setViewportSize({ width: w, height: 2600 }); await wait(140); const f = await page.evaluate(faults, root); if (!f) { console.log(tag, name, 'not there'); return; }
      for (const [kind, el, words, extra] of f) { by[kind] = (by[kind] ?? 0) + 1; found.push({ tag, account, name, text, w, kind, el, words, extra }); }
      if ([320, 360].includes(w)) await page.screenshot({ path: `/tmp/relay-review/split-wraps/sw-${name}-${tag}-${account.slice(7)}-${scheme}-${text}-${w}.png` }); }
    console.log(tag, account, scheme, name, `${text}%`, JSON.stringify(by)); }
  await setText(100); await page.setViewportSize({ width: 390, height: 844 }); await wait(200);
}
try {
  await page.locator('.app-tab').first().click(); await page.getByRole('button', { name: /^Edit split$/ }).first().click();
  const ed = page.locator('dialog.routine-editor-screen'); await ed.waitFor(); await wait(1000);
  await sweep('editor', 'dialog.routine-editor-screen');
  await ed.locator('.split-volume-row').first().click(); await wait(700); await sweep('volume-sheet', 'dialog:has(.split-muscle-stepper)');
  await page.keyboard.press('Escape'); await wait(500);
  await ed.locator('.split-editor-all').click(); await page.locator('.split-library-templates').waitFor(); await wait(700); await sweep("library-all", ".routine-panel"); console.log(tag, "DONE"); await s.close(); process.exit(0);
  for (const group of ['Training', 'Data', 'Account']) { await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor(); await wait(300);
    await page.locator('.settings-category-card:visible').filter({ hasText: group }).first().click(); await wait(900); await sweep(`settings-${group.toLowerCase()}`, '.settings-hub'); }
} catch (e) { console.log(tag, 'FAILED', e.message.split('\n')[0], e.stack.match(/sweep.mjs:\d+/g)); await page.screenshot({ path: `/tmp/relay-review/split-wraps/fail-sweep-${tag}.png` }); }
fs.writeFileSync(`/tmp/relay-review/split-wraps/sweep-${tag}-${account.slice(7)}-${scheme}.json`, JSON.stringify(found));
console.log(tag, 'problems', JSON.stringify(s.problems)); await s.close();
