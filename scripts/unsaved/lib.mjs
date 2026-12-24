import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '/tmp/relay-review/unsaved/ready.mjs';
export { open, ready };
export async function start(opts) {
  const s = await open(opts); const { page } = s; await ready(page);
  const wait = (ms) => page.waitForTimeout(ms);
  const h = {
    s, page, wait,
    editor: page.locator('dialog.routine-editor-screen'),
    q: page.locator('dialog.discard-changes-dialog'),
    back: async (ms = 700) => { await page.goBack({ waitUntil: 'commit', timeout: 4000 }).catch((e) => console.log('   (goBack:', e.message.split('\n')[0] + ')')); await wait(ms); },
    fwd: async (ms = 700) => { await page.goForward({ waitUntil: 'commit', timeout: 4000 }).catch((e) => console.log('   (goForward:', e.message.split('\n')[0] + ')')); await wait(ms); },
    hist: () => page.evaluate(() => `${location.hash} idx${history.state?.index} len${history.length}`),
    keep: async () => { await h.q.getByRole('button', { name: 'Keep editing' }).click(); await wait(400); },
    discard: async () => { await h.q.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(1000); },
    openEditor: async () => { await page.locator('.app-tab').first().click(); await wait(300); await page.getByRole('button', { name: 'Edit split' }).first().click(); await h.editor.waitFor(); await wait(600); },
    st: async (w) => console.log(w, '| asked', await h.q.count(), 'editor', await h.editor.count(), '|', await h.hist(), '| focus', await page.evaluate(() => { const a = document.activeElement; return a ? (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 40) + '<' + a.tagName : '-'; })),
    plus: () => h.editor.locator('.routine-day.is-open .routine-stepper button').nth(1).click(),
    minus: () => h.editor.locator('.routine-day.is-open .routine-stepper button').nth(0).click(),
    esc: async (ms = 500) => { await page.keyboard.press('Escape'); await wait(ms); },
  };
  return h;
}
