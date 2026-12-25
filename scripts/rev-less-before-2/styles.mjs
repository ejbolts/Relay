// styles.mjs <port> <out.json> <light|dark> <account> <groups,…>: every state of wrap-screens.mjs with place, size and all styles that can be lost, for comparing two builds.
import fs from 'node:fs'; import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { SCREENS, Tour, clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [port, out, scheme, account, groups] = process.argv.slice(2); const states = {}; const missed = []; const errors = [];
const measure = () => {
  const P = ['color', 'backgroundColor', 'backgroundImage', 'fontSize', 'fontWeight', 'lineHeight', 'display', 'position', 'borderTopWidth', 'borderTopColor', 'borderTopLeftRadius', 'paddingTop', 'paddingLeft', 'marginTop', 'gap', 'gridTemplateColumns', 'opacity', 'boxShadow', 'textAlign', 'overflowX', 'fill', 'stroke'];
  const rows = [];
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.closest('script,style')) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden') continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join(' ').slice(0, 40);
    rows.push([`${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ').slice(0, 2).join('.')}`, own, [r.x, r.y, r.width, r.height].map((v) => Math.round(v)).join(','), P.map((p) => s[p]).join('|')]);
  }
  return rows;
};
for (const id of groups.split(',')) {
  const group = SCREENS.find((s) => s.id === id); if (!group) { console.log('no group', id); continue; }
  const session = await open({ port: +port, account: account === 'none' ? null : account, device: '390x844', context: { colorScheme: scheme, reducedMotion: 'reduce' } });
  const tour = new Tour(session); tour.screen = id; await clearDialogs(tour.page, 700);
  tour.sweep = async (t, name) => { await t.page.waitForTimeout(250); states[`${id}/${name}`] = await t.page.evaluate(measure); };
  const stop = setTimeout(() => session.browser.close().catch(() => {}), 240000);
  await group.visit(tour).catch((e) => missed.push({ screen: id, why: e.message.split('\n')[0].slice(0, 160) }));
  clearTimeout(stop); missed.push(...tour.missed); errors.push(...session.problems); await session.close().catch(() => {});
}
fs.writeFileSync(out, JSON.stringify({ states, missed, errors })); console.log(out.split('/').pop(), Object.keys(states).length, 'states,', missed.length, 'missed,', errors.length, 'errors');
