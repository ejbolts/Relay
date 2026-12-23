// Every style and layout pass while the picker opens and closes, with who asked for it. node trace.mjs port account
import { launch, home, logger } from '/tmp/relay-review/b-ch2/common.mjs';
const [port, account] = process.argv.slice(2);
const b = await launch(); const p = await home(b, port, account); await logger(p); const { page } = p;
const bc = await b.newBrowserCDPSession(); let ev = []; bc.on('Tracing.dataCollected', (e) => ev.push(...e.value));
for (const [name, act, wait] of [['open', `[...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent) && x.checkVisibility()).click()`, 3500], ['close', `document.querySelector('.exercise-picker .popup-dialog-close').click()`, 1800]]) {
  ev = []; await bc.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.stack'] } });
  await page.evaluate(act); await page.waitForTimeout(wait);
  const done = new Promise((r) => bc.once('Tracing.tracingComplete', r)); await bc.send('Tracing.end'); await done;
  const main = ev.filter((e) => ['Layout', 'UpdateLayoutTree', 'FunctionCall'].includes(e.name)); const t0 = Math.min(...main.map((e) => e.ts));
  console.log('==', name); for (const e of ev.filter((e) => ['Layout', 'UpdateLayoutTree'].includes(e.name)).sort((x, y) => x.ts - y.ts)) { const st = e.args?.beginData?.stackTrace; const n = e.args.elementCount ?? e.args.beginData?.dirtyObjects; if ((e.dur ?? 0) < 1500 && n < 50) continue; console.log(Math.round((e.ts - t0) / 1000), e.name === 'Layout' ? 'layout' : 'style ', ((e.tdur ?? e.dur) / 1000).toFixed(1) + 'ms cpu', 'n=' + n, st?.slice(0, 3).map((f) => f.functionName + '@' + f.url.split('/').pop().slice(0, 18) + ':' + f.columnNumber).join(' < ') ?? '-'); }
}
await b.close();
