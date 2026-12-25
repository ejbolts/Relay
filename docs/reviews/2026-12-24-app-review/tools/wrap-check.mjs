#!/usr/bin/env node
// Finds text and buttons that wrap, clip, overlap or spill at phone widths.
//
//   tools/serve.sh 8191 &                                   # the built app on a private data copy
//   node tools/wrap-check.mjs --port 8191                   # every account, screen and width
//   node tools/wrap-check.mjs --port 8191 --accounts sample-edge --screens home,body --widths 320,360 --out /tmp/wrap
//   node tools/wrap-check.mjs --port 8191 --baseline /tmp/before/wrap.json   # only what changed
//
// It opens each screen once (wrap-screens.mjs), resizes it through the widths and runs the rules in
// wrap-measure.mjs at each one. Results: <out>/wrap.json, <out>/wrap.md and <out>/crops/*.png.
// Exit code 1 means a run against --baseline found something new.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEVICES, PASSWORD, contextOptions } from './relay.mjs';
import { CHECKS, measure } from './wrap-measure.mjs';
import { SCREENS, Tour, clearDialogs } from './wrap-screens.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url));

const HELP = `node wrap-check.mjs --port <port> [options]
  --accounts a,b     sample-edge, sample-regular, sample-heavy, sample-new (default: all four)
  --screens a,b      Screen groups; --list prints them (default: all)
  --widths 320,360   Widths or WxH sizes, or a range such as 320-440:10 (default: that range plus
                     344, 375, 412, 466 and 690)
  --out <dir>        Where results go (default: ./wrap-out)
  --baseline <json>  An earlier wrap.json: report only new, wider, narrower and fixed problems
  --shots 320,390    Also save each state in full at these widths, in <out>/shots
  --jobs 3           Screens checked side by side
  --touch            Also list touch targets under 44 x 44
  --text 200         Text size in percent, set the way a browser's text setting does (root font size)
  --theme dark       light (default) or dark
  --fresh            Load the app again for every width instead of resizing (slow; to confirm)
  --no-crops         Skip the cropped screenshots
  --fail-on-new      Exit 1 for problems without a baseline too`;

// Wrapping that is meant to happen. Keep this short, and say why.
const ALLOW = [
  { selector: 'li.release', check: ['orphan', 'short-wrap'] }, // Release notes are prose in bullets.
  { selector: 'release-history', check: ['orphan', 'three-lines'] }, // Titles of old releases, written as sentences.
  { selector: 'calendar-day', check: ['row-orphan'] }, // A month can end on the first day of a week.
  { selector: 'span.reaction-pile', check: ['overlap'] }, // Emoji stacked like coins on purpose.
  { selector: 'profile-border', check: ['chart-overlap'] }, // The numeral drawn into a border's art.
  { selector: 'home-guide-' }, // A drawing of the phone's own menus in the install steps.
  { check: ['clip'], text: '^[A-Z]$' }, // Initials drawn larger than their avatar's line box.
];

function options() {
  const args = process.argv.slice(2);
  const all = { accounts: [], screens: [], widths: [], shots: [], jobs: 3, out: 'wrap-out', crops: true, theme: 'light' };
  for (let i = 0; i < args.length; i += 1) {
    const key = args[i].replace(/^--/, '');
    if (key === 'help' || key === 'h') return console.log(HELP), process.exit(0);
    if (key === 'list') return SCREENS.forEach((item) => console.log(`${item.id.padEnd(16)}${item.about}`)), process.exit(0);
    if (key === 'no-crops') all.crops = false;
    else if (['touch', 'fresh', 'fail-on-new'].includes(key)) all[key] = true;
    else {
      const value = args[(i += 1)];
      if (value === undefined) throw new Error(`--${key} needs a value\n${HELP}`);
      all[key] = ['accounts', 'screens', 'widths', 'shots'].includes(key) ? value.split(',') : value;
    }
  }
  if (!all.port) throw new Error(HELP);
  if (!all.accounts.length) all.accounts = ['sample-edge', 'sample-regular', 'sample-heavy', 'sample-new'];
  const range = all.widths.length ? all.widths : ['320-440:10', '344', '375', '412', '466', '690'];
  all.sizes = sizes(range);
  all.shotSizes = sizes(all.shots);
  return all;
}

/** "360", "844x390" and "320-440:10" as [{ width, height }], each width once. */
function sizes(list) {
  const known = Object.keys(DEVICES).map((key) => key.split('x').map(Number));
  const result = new Map();
  const add = (width, height) => {
    const tall = height ?? known.find(([w]) => w === width)?.[1] ?? Math.round(width * 2.16);
    const key = height ? `${width}x${height}` : String(width);
    if (![...result.values()].some((item) => item.width === width && item.height === tall))
      result.set(key, { key: width > tall ? `${width}x${tall}` : String(width), width, height: tall });
  };
  for (const item of list) {
    const span = item.match(/^(\d+)-(\d+):(\d+)$/);
    if (span) for (let w = +span[1]; w <= +span[2]; w += +span[3]) add(w);
    else add(...item.split('x').map(Number));
  }
  return [...result.values()].sort((a, b) => a.width - b.width);
}

/** Every style rule in the app's source as [selector, "file:line"], so a finding can name its own. */
function styleRules() {
  const folder = join(here, '../../../../frontend/src');
  const rules = [];
  if (!existsSync(folder)) return rules;
  for (const file of readdirSync(folder).filter((item) => item.endsWith('.css'))) {
    const text = readFileSync(join(folder, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (note) => note.replace(/[^\n]/g, ' '));
    let line = 1;
    let part = '';
    let from = 1;
    for (const letter of text) {
      if (letter === '{' || letter === '}' || letter === ';') {
        const selector = part.replace(/\s+/g, ' ').trim();
        if (letter === '{' && selector && !/^@|^(from|to|[\d.]+%)/.test(selector) && !selector.includes('::'))
          rules.push([selector, `${file}:${from}`]);
        part = '';
      } else {
        if (!part.trim() && letter.trim()) from = line;
        part += letter;
      }
      if (letter === '\n') line += 1;
    }
  }
  return rules;
}

const run = options();
const rules = styleRules();
const out = run.out;
mkdirSync(join(out, 'crops'), { recursive: true });
if (run.shotSizes.length) mkdirSync(join(out, 'shots'), { recursive: true });
const findings = new Map();
const states = [];
const missed = [];
const shell = process.env.RELAY_CHROMIUM;
const browser = await chromium.launch(shell ? { executablePath: shell } : {});

const slug = (text) => text.replace(/[^\w-]+/g, '_').slice(0, 70);
/** One frame, in which charts notice their new size, and a moment for them to be drawn again. */
const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        requestAnimationFrame(() => setTimeout(done, 50));
        setTimeout(done, 1500); // A page that is given no frames must not stop the run.
      }),
  );
const resize = async (page, size) => {
  const now = page.viewportSize();
  if (now.width !== size.width || now.height !== size.height)
    await page.setViewportSize({ width: size.width, height: size.height });
  await settle(page);
};

/** Makes the window tall enough for the whole page or sheet, takes the picture, and puts it back. */
async function fullShot(page, size, path) {
  const extra = await page.evaluate(() => {
    let most = document.documentElement.scrollHeight - innerHeight;
    const sheet = document.querySelector('.live-workout-sheet');
    const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? (sheet?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ? sheet : null);
    if (top) most = 0;
    for (const el of top ? [top, ...top.querySelectorAll('*')] : [])
      if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.clientHeight > 160)
        most = Math.max(most, el.scrollHeight - el.clientHeight);
    return most;
  });
  if (extra > 0) await page.setViewportSize({ width: size.width, height: Math.min(4200, size.height + extra + 24) });
  await settle(page);
  await page.screenshot({ path, scale: 'css', timeout: 30000, animations: 'disabled' });
  if (extra > 0) await page.setViewportSize({ width: size.width, height: size.height });
}

/** Checks what is on screen now at every size; `again` reopens something a resize closed. */
async function sweep(tour, state, again) {
  const { page, account } = tour;
  const id = `${tour.screen}/${state}`;
  const here = new Map();
  const signature = () =>
    page.evaluate(() => `${document.querySelectorAll('dialog[open]').length}/${document.querySelectorAll('[role=menu],details[open]').length}`);
  const before = await signature();
  const start = page.viewportSize();
  for (const size of tour.sizes) {
    tour.alive();
    await resize(page, size);
    if (again && (await signature()) !== before) await again();
    const list = await page.evaluate(measure, { allow: ALLOW, touch: Boolean(run.touch) });
    for (const item of list) {
      const key = `${id} | ${item.check} | ${item.selector}`;
      if (!findings.has(key)) findings.set(key, { key, screen: id, check: item.check, selector: item.selector, css: '', parentCss: '', notes: {}, seen: {}, crops: {} });
      const entry = findings.get(key);
      const texts = (entry.seen[account] ??= {});
      const widths = (texts[item.text] ??= []);
      if (!widths.includes(size.key)) widths.push(size.key);
      entry.notes[item.text] ??= item.note;
      entry.typed = (entry.typed ?? true) && item.typed;
      here.set(`${key}|${item.text}`, { ...item, key });
    }
    if (run.shotSizes.some((item) => item.key === size.key)) {
      await fullShot(page, size, join(out, 'shots', `${slug(id)}--${account.replace('sample-', '')}--${size.key}.png`));
    }
  }
  if ((await signature()) !== before && !again) missed.push({ account, screen: id, why: 'changed while resizing' });
  if (run.crops) await crop(tour, here, again);
  await resize(page, start);
  states.push({ account, screen: id, sizes: tour.sizes.map((item) => item.key) });
}

/** The rules that match the marked element and its parent: usually where the fix goes. */
const matching = (page) =>
  page.evaluate((all) => {
    const el = document.querySelector('[data-wrap-mark]');
    const best = (node) => {
      let found = '';
      let most = 0;
      for (const [selector, place] of all) {
        try {
          if (!node.matches(selector)) continue;
        } catch {
          continue; // A selector only another browser knows.
        }
        // The longest class path wins; later rules win ties, much as they would in the browser.
        const weight = selector.split(/,(?![^(]*\))/)[0].split(/[.#[:]/).length;
        if (weight >= most) [found, most] = [place, weight];
      }
      return found;
    };
    return el ? [best(el), el.parentElement ? best(el.parentElement) : ''] : ['', ''];
  }, rules);

/** One picture of each new problem, at the most common phone width that shows it. */
async function crop(tour, here, again) {
  const { page, account } = tour;
  const client = await page.context().newCDPSession(page);
  const wanted = new Map();
  for (const item of here.values()) {
    const entry = findings.get(item.key);
    if (entry.crops[account] || (old && old.has(item.key))) continue;
    if (Object.keys(entry.crops).length && item.typed) continue;
    const widths = entry.seen[account][item.text];
    const at = ['390', '360', '412', '440', '344'].find((key) => widths.includes(key)) ?? widths.at(-1);
    entry.crops[account] = 'pending';
    if (!wanted.has(at)) wanted.set(at, []);
    wanted.get(at).push(item);
  }
  for (const [at, list] of wanted) {
    const size = tour.sizes.find((item) => item.key === at);
    await resize(page, size);
    if (again) await again().catch(() => {});
    for (const item of list) {
      tour.alive();
      const entry = findings.get(item.key);
      delete entry.crops[account];
      await page.evaluate(() => document.querySelector('[data-wrap-mark]')?.removeAttribute('data-wrap-mark'));
      await page.evaluate(measure, { allow: ALLOW, touch: item.check === 'touch', mark: item });
      const box = await page.evaluate(() => {
        const el = document.querySelector('[data-wrap-mark]');
        if (!el) return null;
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        const own = el.getBoundingClientRect();
        return { top: own.top, height: own.height, vh: innerHeight, vw: document.documentElement.clientWidth, scroll: scrollY };
      });
      if (!box) continue;
      if (!entry.css) [entry.css, entry.parentCss] = await matching(page);
      const pad = 44;
      const y = Math.max(0, box.top - pad);
      const height = Math.min(box.vh - y, Math.min(420, box.height + 2 * pad));
      if (height < 10) continue;
      const file = `crops/${slug(`${item.check}--${entry.screen}--${item.selector.split(' > ').at(-1)}`)}--${account.replace('sample-', '')}-${at}.png`;
      // Twice the page's own density, so small text in the crop can be read.
      await client
        .send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: y + box.scroll, width: box.vw, height, scale: 2 }, captureBeyondViewport: false })
        .then(({ data }) => {
          writeFileSync(join(out, file), Buffer.from(data, 'base64'));
          entry.crops[account] = file;
        })
        .catch(() => {});
    }
  }
}

const baseline = run.baseline ? JSON.parse(readFileSync(run.baseline, 'utf8')) : null;
const old = baseline && new Map(baseline.findings.map((item) => [item.key, item]));

const base = `http://127.0.0.1:${run.port}`;
const phone = contextOptions('390x844', { reducedMotion: 'reduce', deviceScaleFactor: 1, colorScheme: run.theme });
const signedIn = new Map();
/** Signs in once per account, puts the start-up popups away, and keeps that for every screen. */
function sessionFor(account) {
  if (!signedIn.has(account))
    signedIn.set(
      account,
      (async () => {
        const context = await browser.newContext(phone);
        const answer = await context.request.post(`${base}/api/auth/login`, { data: { username: account, password: PASSWORD } });
        if (!answer.ok()) throw new Error(`sign-in as ${account}: ${answer.status()}`);
        const page = await context.newPage();
        await page.goto(base);
        await page.locator('.app-tab').first().waitFor();
        await clearDialogs(page, 5000);
        const state = await context.storageState();
        await context.close();
        return state;
      })(),
    );
  return signedIn.get(account);
}

async function visit(account, screen, chosen) {
  const who = screen.account === undefined ? account : screen.account;
  // The popups that open by themselves are remembered on the device, so that screen signs in anew.
  const context = await browser.newContext({ ...phone, ...(who && !screen.prompts ? { storageState: await sessionFor(who) } : {}) });
  if (who && screen.prompts) await context.request.post(`${base}/api/auth/login`, { data: { username: who, password: PASSWORD } });
  const session = { context, base, page: await context.newPage(), close: () => context.close() };
  const { page } = session;
  page.setDefaultTimeout(30000); // Generous: only a step that is really stuck should count as missed.
  // As on iPhones: a page in full screen cannot be resized here, and the app has its own large view.
  await page.addInitScript(() => delete Element.prototype.requestFullscreen);
  // The blur behind frosted cards is slow to redraw in a software browser. It is painted on layers of
  // its own, so only the blur goes: turning the glass setting off would also change paddings.
  await page.addInitScript(() => {
    const add = () => document.head.appendChild(document.createElement('style')).append('::before,::after,::backdrop{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}');
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  });
  await page.goto(base);
  if (who) await page.locator('.app-tab').first().waitFor({ timeout: 60000 });
  if (run.text) {
    // Only the root size: phones multiply it with text-size-adjust, so both together drew 400 %.
    const style = `html{font-size:${run.text}% !important}`;
    // Again on every load: a screen that reloads the page would otherwise go on at the normal size.
    await page.addInitScript((css) => {
      const add = () => document.head.appendChild(document.createElement('style')).append(css);
      if (document.head) add();
      else document.addEventListener('DOMContentLoaded', add);
    }, style);
    await page.addStyleTag({ content: style });
  }
  const debug = async (name) => {
    if (process.env.WRAP_DEBUG) await page.screenshot({ path: join(out, `failed-${account}-${screen.id}-${slug(name)}.png`) }).catch(() => {});
  };
  const tour = new Tour({ ...session, account, screen: screen.id, sizes: chosen, sweep, failed: debug });
  // Closing the page ends a wait that would never finish, and the screen is listed as not reached.
  const watch = setInterval(() => Date.now() - tour.at > 180000 && context.close().catch(() => {}), 5000);
  try {
    if (who && !screen.prompts) await clearDialogs(page, 1000);
    if (who && !screen.prompts) await tour.still();
    await screen.visit(tour);
  } catch (error) {
    missed.push({ account, screen: screen.id, why: error.message.split('\n')[0].slice(0, 160) });
    await debug('visit');
  }
  clearInterval(watch);
  missed.push(...tour.missed.map((item) => ({ account, ...item })));
  for (const item of missed.filter((entry) => entry.account === account && entry.screen.startsWith(screen.id)))
    if (!item.told) console.error(`  not reached: ${account} ${item.screen}: ${item.why}`), (item.told = true);
  await session.close().catch(() => {});
}

// ---- Results.
const widthsOf = (entry) => [
  ...new Set(Object.values(entry.seen).flatMap((texts) => Object.values(texts).flat())),
].sort((a, b) => parseInt(a) - parseInt(b));
function results() {
  const list = [...findings.values()].map((entry) => ({ ...entry, widths: widthsOf(entry) }));
  list.sort((a, b) => a.check.localeCompare(b.check) || b.widths.length - a.widths.length || a.key.localeCompare(b.key));
  const result = {
    made: new Date().toISOString(),
    accounts: run.accounts,
    sizes: run.sizes.map((item) => item.key),
    text: run.text ?? '100',
    theme: run.theme,
    states,
    missed,
    findings: list,
  };
  writeFileSync(join(out, 'wrap.json'), `${JSON.stringify(result, null, 1)}\n`);
  return result;
}

// The server may still be copying its data.
for (let i = 0; !(await fetch(base).then((answer) => answer.ok, () => false)); i += 1) {
  if (i > 90) throw new Error(`Nothing answers at ${base}. Start it with tools/serve.sh ${run.port}.`);
  await new Promise((done) => setTimeout(done, 1000));
}
const began = Date.now();
const jobs = [];
for (const screen of SCREENS) {
  if (run.screens.length && !run.screens.includes(screen.id)) continue;
  for (const account of run.accounts) {
    if (screen.only && !screen.only.includes(account)) continue;
    if (screen.once && account !== run.accounts[0]) continue;
    jobs.push({ screen, account, order: screen.order ?? 1 });
  }
}
// Screens that change the account's data (a live workout) wait for the ones that only look.
for (const order of [...new Set(jobs.map((job) => job.order))].sort()) {
  const round = jobs.filter((job) => job.order === order);
  // Two screens that write to one account would disturb each other, so later rounds go one at a time per account.
  const queue = order > 1 ? run.accounts.map((account) => round.filter((job) => job.account === account)) : round.map((job) => [job]);
  const worker = async () => {
    for (let chain = queue.shift(); chain; chain = queue.shift())
      for (const job of chain) {
        const at = Date.now();
        for (const chosen of run.fresh ? run.sizes.map((size) => [size]) : [run.sizes])
          await visit(job.account, job.screen, chosen).catch((error) => {
            const why = error.message.split('\n')[0].slice(0, 160);
            missed.push({ account: job.account, screen: job.screen.id, why });
            console.error(`  not reached: ${job.account} ${job.screen.id}: ${why}`);
          });
        console.error(`${job.account} ${job.screen.id}: ${((Date.now() - at) / 1000).toFixed(1)} s`);
        results(); // After each screen, so a run that is stopped keeps what it found.
      }
  };
  await Promise.all(Array.from({ length: Math.min(Number(run.jobs), queue.length) }, worker));
}
await browser.close();
const result = results();
const list = result.findings;

/** Runs of tested widths read better than a long list: 320-390, 412. */
const spans = (widths) => {
  const all = run.sizes.map((item) => item.key);
  const places = widths.map((key) => all.indexOf(key)).filter((i) => i >= 0);
  const parts = [];
  for (const place of places) {
    const last = parts.at(-1);
    if (last && place === last[1] + 1) last[1] = place;
    else parts.push([place, place]);
  }
  return parts.map(([a, b]) => (a === b ? all[a] : `${all[a]}-${all[b]}`)).join(', ');
};
const line = (entry) => {
  const texts = [...new Set(Object.values(entry.seen).flatMap((item) => Object.keys(item)))];
  const who = Object.keys(entry.seen).map((item) => item.replace('sample-', '')).join(' ');
  const cell = (text) => text.replaceAll('|', '\\|');
  return `| ${entry.screen} | \`${cell(entry.selector)}\` ${entry.css}${entry.parentCss ? ` (in ${entry.parentCss})` : ''} | ${cell(texts.slice(0, 2).map((text) => `“${text.slice(0, 60)}”`).join(' '))}${texts.length > 2 ? ` +${texts.length - 2}` : ''} | ${cell(entry.notes[texts[0]] ?? '')} | ${spans(entry.widths)} | ${who}${entry.typed ? ' (typed)' : ''} | ${Object.values(entry.crops)[0] ?? ''} |`;
};
const table = (title, entries) =>
  entries.length
    ? `\n## ${title} (${entries.length})\n\n| Screen | Element | Text | Detail | Widths | Accounts | Crop |\n| --- | --- | --- | --- | --- | --- | --- |\n${entries.map(line).join('\n')}\n`
    : '';
let report = `# Wrapping check\n\n${states.length} states, ${run.sizes.length} sizes, ${list.length} problems, ${Math.round((Date.now() - began) / 1000)} s. Sizes: ${result.sizes.join(', ')}.\n`;
let fresh = [];
if (old) {
  // Judge only an account, screen and size that both runs looked at: anything else is neither new nor fixed.
  const sizesIn = (all) => new Map(all.states.map((item) => [`${item.account} ${item.screen}`, item.sizes ?? all.sizes]));
  const [was, is] = [sizesIn(baseline), sizesIn(result)];
  const places = (entry) =>
    new Set(
      Object.entries(entry?.seen ?? {}).flatMap(([account, texts]) => {
        const state = `${account} ${entry.screen}`;
        return Object.values(texts).flat().filter((size) => was.get(state)?.includes(size) && is.get(state)?.includes(size)).map((size) => `${account} ${size}`);
      }),
    );
  const now = new Map(list.map((entry) => [entry.key, entry]));
  const all = [...new Map([...old, ...now]).keys()].map((key) => {
    const [before, after] = [places(old.get(key)), places(now.get(key))];
    return { entry: now.get(key) ?? old.get(key), before, after, more: [...after].some((place) => !before.has(place)), less: [...before].some((place) => !after.has(place)) };
  });
  const pick = (test) => all.filter(test).map((item) => item.entry);
  fresh = pick((item) => !item.before.size && item.after.size);
  const wider = pick((item) => item.before.size && item.more);
  const fewer = pick((item) => item.after.size && item.less && !item.more);
  const fixed = pick((item) => item.before.size && !item.after.size);
  const unknown = list.filter((entry) => Object.keys(entry.seen).every((account) => !was.has(`${account} ${entry.screen}`)));
  if (unknown.length) report += `\n${unknown.length} problems are on screens the baseline did not visit; they are only in wrap.json.\n`;
  report += `\nAgainst ${run.baseline}: ${fresh.length} new, ${wider.length} at more widths, ${fewer.length} at fewer widths, ${fixed.length} fixed.\n`;
  report += table('New', fresh) + table('At more widths', wider) + table('At fewer widths', fewer) + table('Fixed', fixed);
} else {
  for (const [check, about] of Object.entries(CHECKS)) report += table(`${check}: ${about}`, list.filter((entry) => entry.check === check));
}
if (missed.length) report += `\n## Not reached\n\n${missed.map((item) => `- ${item.account} ${item.screen}: ${item.why}`).join('\n')}\n`;
writeFileSync(join(out, 'wrap.md'), report);

const counts = Object.keys(CHECKS)
  .map((check) => [check, list.filter((entry) => entry.check === check).length])
  .filter(([, count]) => count);
console.log(`${states.length} states x ${run.sizes.length} sizes in ${Math.round((Date.now() - began) / 1000)} s`);
console.log(counts.map(([check, count]) => `${check} ${count}`).join(', ') || 'No problems');
if (old) console.log(report.match(/^Against.*$/m)[0]);
if (missed.length) console.log(`${missed.length} not reached (see wrap.md)`);
console.log(join(out, 'wrap.md'));
process.exitCode = fresh.length || (run['fail-on-new'] && list.length) ? 1 : 0;
