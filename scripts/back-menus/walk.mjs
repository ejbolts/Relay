// node walk.mjs <port> <device> [groups] : every menu with Back, Escape and a tap outside.
import { writeFileSync } from 'node:fs';
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, device = '390x844', only = '', scheme = 'light', account = 'sample-regular'] = process.argv.slice(2);
const wanted = only ? only.split(',') : null;
const app = await open({ port: Number(port), account, device, context: { colorScheme: scheme } });
const { page } = app;
page.setDefaultTimeout(20000);
const wait = (ms) => page.waitForTimeout(ms);
const rows = [];
const LIVE = '.live-workout-sheet:not([hidden])';
const state = () => page.evaluate(() => {
  const a = document.activeElement;
  return {
    left: false, hash: location.hash, idx: history.state?.index,
    live: !!document.querySelector('.live-workout-sheet:not([hidden]):not(.is-closing)'),
    dialogs: document.querySelectorAll('dialog[open]:not(.is-closing)').length,
    focus: a ? `${a.tagName.toLowerCase()} ${(a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 34)}` : 'none',
  };
}).catch(() => ({ left: true, hash: page.url(), focus: '' }));
const quiet = async () => { // put away popups that open by themselves
  for (let i = 0; i < 20; i++) {
    const d = page.locator('dialog[open]:is(.weekly-review-popup, .unlock-spotlight)');
    if (!(await d.count())) return;
    await d.last().locator('.popup-dialog-close, button[aria-label^="Close"]').first().evaluate((e) => e.click()).catch(() => {});
    await wait(500);
  }
};
const js = (sel, n = 0) => page.locator(`${sel} >> visible=true`).nth(n).evaluate((e) => { e.scrollIntoView({ block: 'center' }); e.click(); });
const tapReal = async (sel, n = 0) => { const l = page.locator(`${sel} >> visible=true`).nth(n); await l.scrollIntoViewIfNeeded(); await l.tap(); };
const back = async () => { await page.evaluate(() => history.back()).catch(() => {}); await wait(700); };
const outsideTap = async (sel) => { // a harmless spot: far from menu and controls
  const spot = await page.evaluate((menu) => {
    const box = document.querySelector(menu)?.getBoundingClientRect();
    for (let y = 70; y < innerHeight - 90; y += 14) for (const x of [6, 14, innerWidth / 2, innerWidth - 6]) {
      if (box && x > box.left - 4 && x < box.right + 4 && y > box.top - 4 && y < box.bottom + 4) continue;
      const e = document.elementFromPoint(x, y);
      if (!e || e.closest('button,a,input,select,textarea,summary,label,[role=button],[role=menu],.body-history-actions,.movement-overflow-menu,.live-workout-header,.movement-card > header,.workout-sheet-grab')) continue;
      return [x, y];
    }
    return null;
  }, sel);
  if (!spot) throw new Error('no free spot');
  if (device === '1440x900') await page.mouse.click(...spot); else await page.touchscreen.tap(...spot);
  await wait(500);
};
/** sel: matches only while the menu is open; opener: opens it; ready: gets back to the starting point. */
async function menu(name, sel, opener, ready, { ways = ['Back', 'Escape', 'tap outside'] } = {}) {
  for (const way of ways) {
    try {
      await ready(); await quiet();
      if (await page.locator(sel).count()) { await opener(); await wait(300); }
      await opener(); await wait(450);
      if (!(await page.locator(sel).count())) throw new Error('did not open');
      if (way === 'Back' && process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\W+/g, '-')}-open-${device}.png` });
      const before = await state();
      if (way === 'Back') await back(); else if (way === 'Escape') { await page.keyboard.press('Escape'); await wait(700); } else await outsideTap(sel);
      const after = await state();
      const openStill = after.left ? '-' : await page.locator(sel).count() ? 'open' : 'closed';
      const stayed = !after.left && after.hash === before.hash && after.live === before.live && after.dialogs === before.dialogs;
      const ok = openStill === 'closed' && stayed;
      rows.push({ name, way, ok, menu: openStill, screen: stayed ? 'stayed' : `${before.hash}${before.live ? ' live' : ''}${before.dialogs ? ' dialog' : ''} -> ${after.left ? 'left the app' : after.hash + (after.live ? ' live' : '') + (after.dialogs ? ' dialog' : '')}`, focus: after.focus });
      console.log(ok ? 'ok  ' : 'BAD ', name, '|', way, '| menu', openStill, '|', rows.at(-1).screen, '| focus', after.focus);
      if (after.left) { await page.goto(app.base + '/'); await page.locator('.app-tab').first().waitFor(); await wait(1500); }
    } catch (e) { rows.push({ name, way, ok: null, error: e.message.split('\n')[0] }); console.log('??  ', name, '|', way, '|', e.message.split('\n')[0]); }
  }
}
const group = async (id, fn) => { if (!wanted || wanted.includes(id)) try { await fn(); } catch (e) { console.log('GROUP', id, e.message.split('\n')[0]); } };
const tab = async (label) => { await page.locator('.app-tab:visible', { hasText: label }).first().evaluate((e) => e.click()); await wait(900); };
/** A tab with a screen beneath it, so that Back has somewhere to go inside the app. */
const deepTab = async (label) => {
  await tab('Home');
  await js('button[aria-label="Settings"]'); await wait(700);
  await tab(label);
};
const live = async () => {
  if (await page.locator('dialog[open]').count()) { await page.keyboard.press('Escape'); await wait(600); }
  if (await page.locator(LIVE).count()) return;
  const start = page.locator('.app-tab-start:visible').first();
  const label = await start.getAttribute('aria-label');
  await start.evaluate((e) => e.click()); await wait(500);
  if (label === 'Start workout') { await js('.start-menu-option[aria-label^="Up next"]'); }
  await page.locator(LIVE).waitFor(); await wait(1200);
};
await wait(6000); await quiet(); await wait(2500); await quiet();
await group('live', async () => {
  await live();
  await menu('exercise menu', `${LIVE} details.movement-overflow[open]`, () => js(`${LIVE} .movement-overflow > summary`), live);
  await menu('set type menu', `${LIVE} .set-type-menu`, () => js(`${LIVE} button.set-number-cell[aria-haspopup]`, 1), live);
  await menu('workout ··· menu', `${LIVE} .live-workout-menu`, () => js(`${LIVE} .live-workout-options`), live);
  await menu('workout type list', `${LIVE} .live-workout-menu-back`, async () => { if (!(await page.locator('.live-workout-menu').count())) await js(`${LIVE} .live-workout-options`); await wait(200); await page.locator('.live-workout-menu-type:visible').first().evaluate((e) => e.click()); }, live);
  await menu('workout details', `${LIVE} .workout-details-toggle[aria-expanded=true]`, () => js(`${LIVE} .workout-details-toggle`), live, { ways: ['Back', 'Escape'] });
  await menu('plate bubble (in dialog)', 'dialog[open] .plate-picker.is-open', async () => { if (!(await page.locator('dialog[open] .plate-picker').count())) await js(`${LIVE} .plate-calculator-button`); await wait(500); await js('dialog[open] .plate-calculator-plates button'); }, live, { ways: ['Back', 'Escape'] });
  await live();
  const s0 = await state(); await back(); const s1 = await state();
  console.log(!s1.live ? 'ok  ' : 'BAD ', 'nothing open | Back | minimised:', !s1.live, s0.hash, '->', s1.hash);
  await live(); await page.keyboard.press('Escape'); await wait(900); const s2 = await state();
  console.log(!s2.live ? 'ok  ' : 'BAD ', 'nothing open | Escape | minimised:', !s2.live, '->', s2.hash);
});
await group('start', async () => {
  await menu('Start menu', '.start-menu.open', () => js('.app-tab-start'), () => deepTab('Training'));
});
await group('body', async () => {
  await menu('Body row menu', '.body-row-menu[open]', () => js('.body-row-menu > summary'), () => deepTab('Body'));
});
await group('friend', async () => {
  await menu('friend’s … menu', '.profile-follow-menu', () => js('.profile-follow-menu-wrap > button'), async () => {
    if (await page.locator('.profile-follow-menu-wrap:visible').count()) return;
    await tab('Social'); await page.locator('.segmented-control button:visible, [role=tab]:visible').filter({ hasText: /^Friends/ }).first().evaluate((e) => e.click()); await wait(700);
    await js('.friend-open'); await wait(1300);
  });
});
await group('sessions', async () => {
  await menu('Export menu', '.workout-share-options', () => js('.workout-share-trigger'), async () => {
    await deepTab('Training');
    if (!(await page.locator('.workout-share-trigger:visible').count())) { await js('.history-card-summary'); await wait(800); }
  });
});
await group('exercises', async () => {
  const list = async () => { await deepTab('Training'); await page.locator('.segmented-control button:visible, [role=tab]:visible').filter({ hasText: /^Exercises$/ }).first().evaluate((e) => e.click()); await wait(800); };
  await menu('Add menu (exercise list)', '.exercise-add-menu [role=menu]', () => js('.exercise-library-add'), list);
  await menu('exercise page ··· menu', '.exercise-options:not(.exercise-add-menu) [role=menu]', () => js('.exercise-options-trigger'), async () => {
    if (await page.locator('.exercise-options-trigger:visible').count()) return;
    await list(); await js('.exercise-list-open'); await wait(1000);
  });
});
await group('home', async () => {
  const home = async () => { await js('button[aria-label="Settings"]').catch(() => {}); await wait(500); await tab('Home'); };
  await menu('Home tips', '.home-tip-popover', () => js('.home-tip-button'), home);
});
await group('split', async () => {
  const editor = async () => {
    if (!(await page.locator('dialog[open] .routine-editor').count())) {
      await deepTab('Training'); await tab('Home');
      await page.locator('button:visible').filter({ hasText: /^(Edit split|Set up split)$/ }).first().evaluate((e) => e.click()); await page.locator('dialog[open] .routine-editor').waitFor(); await wait(900);
    }
    if (!(await page.locator('.routine-exercise-menu:visible').count())) { await js('.routine-editor .routine-day:not(.is-open) .routine-day-toggle'); await wait(600); }
  };
  await menu('split editor ⋮ menu', '.routine-exercise-menu[open]', () => js('.routine-exercise-menu > summary'), editor);
  await menu('split editor search', '.routine-exercise-search', () => js('.routine-add-exercise'), editor, { ways: ['Back', 'Escape'] });
});
await group('offline', async () => {
  await deepTab('Training');
  await app.context.setOffline(true);
  await page.locator('.offline-notice-pill').waitFor({ timeout: 60000 }); await wait(500);
  await menu('offline notice', '.offline-notice-pill[aria-expanded=true]', () => js('.offline-notice-pill'), async () => {}, );
  await app.context.setOffline(false);
});
console.log('problems', JSON.stringify(app.problems));
writeFileSync(`/tmp/relay-review/back-menus/walk-${port}-${device}${only ? '-' + only.replace(/,/g, '_') : ''}.json`, JSON.stringify(rows, null, 1));
await app.close();
