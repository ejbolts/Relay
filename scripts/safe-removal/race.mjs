// Another phone's change arrives in the same moment as the tap on Remove. Is it kept?
import { go, reset, logger, cards, draft, brief, tick, menu } from './lib.mjs';
const port = +process.argv[2];
await reset(port);
const r = await go({ port }); const { page } = r;
await logger(page); await page.waitForTimeout(1500);
console.log('start', brief(await draft(page)));
const out = await page.evaluate(async (K) => {
  const wait = async (f) => { for (let k = 0; k < 600; k++) { const v = f(); if (v) return v; await new Promise((d) => setTimeout(d, 20)); } throw new Error('waited ' + f); };
  const card = document.querySelectorAll('.live-workout-sheet .movement-card')[0];
  card.querySelector('.movement-overflow summary').click();
  const b = await wait(() => [...card.querySelectorAll('.movement-overflow button')].find((x) => /Remove exercise/.test(x.textContent)));
  await new Promise((d) => setTimeout(d, 1500));
  // What the sync does when the server's copy holds a set the other phone ticked: store it, then tell the logger.
  const remote = JSON.parse(localStorage.getItem(K));
  remote.movements[1].sets[0].completed = true; remote.movements[1].sets[0].weight_kg = 77; remote.updatedAt = Date.now();
  localStorage.setItem(K, JSON.stringify(remote));
  window.dispatchEvent(new CustomEvent('relay:remote-workout-applied', { detail: remote }));
  b.click(); // the tap that was already waiting
  await new Promise((d) => setTimeout(d, 2500));
  const cs = () => document.querySelectorAll('.live-workout-sheet .movement-card'); const last = cs()[cs().length - 1]; last.querySelector('.row-complete-button').click(); await new Promise((d) => setTimeout(d, 2500)); // the next set logged here
  const now = JSON.parse(localStorage.getItem(K));
  return { ticked: now.movements.map((m) => m.sets.map((s) => `${s.completed ? '*' : ''}${s.weight_kg}`).join(',')), screen: [...document.querySelectorAll('.live-workout-sheet .movement-card')].slice(0, 2).map((c) => c.querySelectorAll('.row-complete-button[aria-pressed="true"]').length) };
}, 'gym-video-logger.active-workout.v1');
console.log(JSON.stringify(out)); await r.close();
