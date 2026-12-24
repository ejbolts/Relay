// node bars.mjs <port> <tag> <account> <scheme> <text%> <widths,> [css file] [shot 0/1]: Weekly volume measured: every row's sets, goal, bar start in its cell, bar track and fill
import { readFileSync } from 'node:fs';
import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const [port, tag, account = 'sample-regular', scheme = 'light', text = '100', widths = '320,344,360,390,440', css = '', shot = '0'] = process.argv.slice(2);
const s = await start(port, account, scheme, '390x844', text, 7000); const { page } = s;
try {
  await editor(page); await page.waitForTimeout(3000); if (css) await page.addStyleTag({ content: readFileSync(css, 'utf8') });
  for (const w of widths.split(',').map(Number)) {
    await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const ul = document.querySelector('.split-volume ul'); if (!ul) return null; const ed = ul.closest('dialog');
      const rows = [...ul.querySelectorAll('li')].map((li) => { const r = (e) => e.getBoundingClientRect(); const L = r(li); const t = li.querySelector('.split-volume-track'); const v = li.querySelector('.split-volume-value'); const n = li.querySelector('.split-volume-name'); const g = document.createRange(); g.selectNodeContents(v); const vt = g.getBoundingClientRect(); const T = r(t); const lines = document.createRange(); lines.selectNodeContents(n);
        return { cardio: li.classList.contains('is-cardio'), name: n.textContent, sets: Number.parseFloat(v.querySelector('b').textContent), text: li.querySelector('.sr-only').textContent, start: Math.round((T.left - L.left) * 10) / 10, track: Math.round(T.width * 10) / 10, fill: Math.round(r(li.querySelector('.split-volume-fill')).width * 10) / 10, over: lines.getBoundingClientRect().right > vt.left + 0.5 || vt.right > L.right + 0.5 || n.scrollWidth > n.clientWidth + 1, h: Math.round(L.height), lines: new Set([...lines.getClientRects()].map((x) => Math.round(x.top))).size, mark: false }; });
      const first = ed.querySelector('.routine-day-list');
      const body = ed.querySelector('.routine-editor') ?? ed; const scr = ed; return { rows, ul: Math.round(ul.getBoundingClientRect().width), ulH: Math.round(ul.getBoundingClientRect().height), day: first && Math.round(first.getBoundingClientRect().top - ed.getBoundingClientRect().top + scr.scrollTop), side: ed.scrollWidth - ed.clientWidth };
    });
    if (!m) { console.log(tag, account, text, w, 'no volume'); continue; }
    const goal = (r) => Number((/(?:goal|of|\/)\D*([\d.]+)/i.exec(r.text) ?? [])[1] ?? NaN); const sets = m.rows.filter((r) => !r.cardio); let wrong = 0; const ex = [];
    for (const a of sets) for (const b of sets) if (a.sets > b.sets && goal(a) === goal(b) && a.fill < b.fill - 0.3) { wrong++; if (ex.length < 2) ex.push(`${a.name} ${a.sets}=${a.fill}px < ${b.name} ${b.sets}=${b.fill}px`); }
    let across = 0; const exa = []; for (const a of sets) for (const b of sets) if (a.sets > b.sets && goal(a) !== goal(b) && a.fill < b.fill - 0.3) { across++; exa.push(`${a.name} ${a.sets} of ${goal(a)} < ${b.name} ${b.sets} of ${goal(b)}`); }
    const u = (k) => [...new Set(sets.map((r) => r[k]))].sort((x, y) => x - y).join('/');
    console.log(tag, account, scheme, `${text}%`, w, `rows ${sets.length} ul ${m.ul}x${m.ulH} day ${m.day} side ${m.side} | start ${u('start')} track ${u('track')} goals ${[...new Set(sets.map(goal))].join('/')} | more sets shorter bar: ${wrong} ${ex.join('; ')} (other goal: ${across} ${exa.slice(0, 2).join('; ')}) | name or number cut or touching ${sets.filter((r) => r.over || r.mark).length} | names on 2 lines ${sets.filter((r) => r.lines > 1).map((r) => r.name).join(', ') || 0} heights ${u('h')}`);
    if (w === 320 && process.env.V) console.log(JSON.stringify(m.rows.slice(0, 3)));
    if (shot === '1') await page.screenshot({ path: `/tmp/relay-review/split-wraps/bars/${tag}-${account.slice(7)}-${text}-${w}.png` });
  }
} catch (e) { console.log(tag, account, 'FAILED', String(e).slice(0, 200)); }
await s.close();
