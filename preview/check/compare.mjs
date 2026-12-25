// Compares the stand-in's answers with the real server's, recorded by capture/replay.py.
//   node compare.mjs <account> <answers.json> [log.json] [--only=part of a path] [--changed]
// Set TZ=UTC: the server that answered runs in it.
import { readFileSync } from 'node:fs';
import { open } from './standin.mjs';

const flags = process.argv.slice(2).filter((value) => value.startsWith('--'));
const [key, file, log] = process.argv.slice(2).filter((value) => !value.startsWith('--'));
const only = flags.find((value) => value.startsWith('--only='))?.slice(7) ?? '';
const { answers, ids } = JSON.parse(readFileSync(file, 'utf8'));
const preview = open(key);
const account = await preview.signIn();
if (flags.includes('--changed')) account.changed = true;

/** Ids each side made for itself, in pairs. */
const pairs = new Map();
const ID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;
/**
 * Ids inside a workout, addresses of pictures and the cache revision are the stand-in's own. The
 * server names merged exercises only in the exercise list, which is the only place the app looks.
 */
const own = /(\.revision|\.movements\[\d+\]\.id|\.sets\[\d+\]\.id|movement_id|set_id|_url|public_key|superset_group_id|source_movement_index|\.exercise\.merged_from_ids\S*|\.exercises\.[\da-f-]+\.merged_from_ids\S*)$/;
const madeHere = (value) => typeof value === 'string' && /-0000\d{4}[\da-f]{4}(:|$)/.test(value);
const now = (value) => typeof value === 'string' && /^2026-12-23T1[5-9]:/.test(value);

function same(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-6;
  if ((a ?? null) === (b ?? null) || madeHere(b) || (now(a) && now(b))) return true;
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (pairs.get(a) === b) return true;
  if (!ID.test(a) || !ID.test(b) || pairs.has(a)) return false;
  pairs.set(a, b);
  return true;
}

function* differences(a, b, at = '') {
  if (own.test(at)) return;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) !== Array.isArray(b)) yield [at, a, b];
    else if (Array.isArray(a) && a.length !== b.length) yield [`${at}.length`, a.length, b.length];
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)]))
      yield* differences(a[name], b[name], Array.isArray(a) ? `${at}[${name}]` : `${at}.${name}`);
  } else if (!same(a, b)) yield [at, a, b];
}

const short = (value) => (JSON.stringify(value) ?? 'missing').slice(0, 90);
let agree = 0;
function report(path, server, here, took) {
  const found = [...differences(server.body, here.body)];
  if (Math.floor(server.status / 100) !== Math.floor(here.status / 100)) found.unshift(['status', server.status, `${here.status} ${short(here.body)}`]);
  if (!found.length) agree += 1;
  else console.log(`DIFFERS ${path}: ${found.length}`);
  for (const [at, a, b] of found.slice(0, only ? 25 : 5)) console.log(`   ${at}  server ${short(a)}  here ${short(b)}`);
  if (took > 200) console.log(`   slow: ${path} ${took} ms`);
}

const writes = log ? JSON.parse(readFileSync(log, 'utf8')) : [];
/** Ids in the log to the ones this run made for the same things. */
const mine = new Map();
const swapped = (value) => {
  let text = JSON.stringify(value);
  for (const [old, made] of mine) text = text.replaceAll(old, made);
  return JSON.parse(text);
};
for (const [number, item] of writes.entries()) {
  const started = performance.now();
  const here = await preview.ask(item.m, swapped(item.p), swapped(item.b));
  if (item.i[0] && here.body?.id) {
    mine.set(item.i[0], here.body.id);
    pairs.set(ids[item.i[0]], here.body.id);
  }
  const name = `WRITE ${number} ${item.m} ${item.p}`;
  report(name, answers[name], here, Math.round(performance.now() - started));
}
for (const [path, server] of Object.entries(answers)) {
  if (path.startsWith('WRITE') || !path.includes(only)) continue;
  const started = performance.now();
  const here = await preview.ask('GET', path);
  // In the order of their ids, which each side makes for itself.
  if (path === '/api/routines') here.body.sort((a, b) => (a.name < b.name ? -1 : 1));
  report(path, server, here, Math.round(performance.now() - started));
}
console.log(`${key}: ${agree} of ${Object.keys(answers).length} answers agree`);
// Anything the README does not list as expected needs a look before the preview is shown.
process.exitCode = agree === Object.keys(answers).length ? 0 : 1;

// Closed and opened again, the saved changes give the same answers.
if (log) {
  const again = open(key);
  await again.signIn();
  let kept = 0;
  const paths = Object.keys(answers).filter((path) => !path.startsWith('WRITE') && path.includes(only));
  for (const path of paths) {
    const [before, after] = [await preview.ask('GET', path), await again.ask('GET', path)];
    const found = [...differences(before.body, after.body)].filter(([at]) => !at.endsWith('.revision') || path === '/api/active-workout');
    if (!found.length) kept += 1;
    else console.log(`DIFFERS once reopened ${path}: ${found.length}`);
    for (const [at, a, b] of found.slice(0, 5)) console.log(`   ${at}  before ${short(a)}  after ${short(b)}`);
  }
  console.log(`${key}: ${kept} of ${paths.length} answers agree once reopened`);
  if (kept < paths.length) process.exitCode = 1;
}
