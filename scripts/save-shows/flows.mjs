import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const fail = (e) => { console.log('FAILED', String(e.message).split('\n').slice(0, 5).join(' / '), (e.stack.match(/cases.mjs:\d+/) ?? [''])[0]); process.exit(1); }; process.on('unhandledRejection', fail); process.on('uncaughtException', fail);
import { line } from './line.mjs';
export const say = (...a) => console.log(...a);
export async function start({ target = 8422, account = 'sample-regular', hash = '#history', offset = 10000, device = '390x844' } = {}) {
  const L = await line(target, target + offset).start();
  const a = await open({ port: target + offset, account, device, hash });
  const unlock = a.page.locator('dialog.unlock-spotlight');
  await a.page.addLocatorHandler(unlock, async () => { await a.page.keyboard.press('Escape'); await unlock.waitFor({ state: 'hidden', timeout: 2000 }).catch(() => {}); });
  await a.page.waitForTimeout(3000);
  return { ...a, L, end: async () => { await a.close(); L.stop(); } };
}
/** Watches `look()` every half second and prints each change with the second it was first seen. */
export async function watch(page, seconds, look) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < seconds * 1000) {
    const v = await look().catch((e) => 'gone: ' + e.message.slice(0, 60));
    const s = JSON.stringify(v);
    if (s !== last) { say(`  ${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${s}`); last = s; }
    await page.waitForTimeout(250);
  }
}
export const text = async (page, sel) => (await page.locator(sel).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).join(' | ').slice(0, 260);
export const btn = (page, name) => page.getByRole('button', { name: new RegExp(name) }).first();
/** The sign that something is loading, and any notice. */
export const signs = async (page) => (await page.locator('[role=status]:visible, .app-toast:visible, [class*=offline-notice]:visible').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').slice(0, 120);
