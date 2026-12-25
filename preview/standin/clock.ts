/**
 * The preview's clock. It starts on the day the sample members were made, so their last workouts
 * read "yesterday", and runs while the page is used: coming back a day later finds the same day,
 * also when the phone or computer slept with the page open.
 * Only "now" is moved; timers keep their own time.
 */
import { stored } from './storage';

const DAY = '2026-12-23';
/** Just after the last thing any sample member did. */
const START = Date.parse('2026-12-23T15:45:00Z');
const CLOCK_KEY = 'relay-preview:clock';

const RealDate = Date;
const realNow = Date.now.bind(Date);

function startInstant(): number {
  const local = new RealDate(START);
  const day = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
  if (day === DAY) return START;
  // Far east or west, the same instant falls on another day: use that place's evening instead.
  return new RealDate(2026, 11, 23, day > DAY ? 21 : 8, 0).getTime();
}

/**
 * The sample data, with its times moved as far as the start was: otherwise friends in the far east
 * of the world would have reacted later than now. Days without a time stay as they are.
 */
export function movedHere(json: string): string {
  const by = startInstant() - START;
  if (!by) return json;
  return json
    .replace(/"(\d{4}-\d\d-\d\d)([T ])(\d\d:\d\d:\d\d)(?=[.Z"])/g, (_, day, between, time) =>
      `"${new RealDate(RealDate.parse(`${day}T${time}Z`) + by).toISOString().slice(0, 19).replace('T', between)}`)
    .replace(/(At": ?)(\d{13})\b/g, (_, name, time) => name + (Number(time) + by));
}

/** A rest timer goes on behind a locked screen. After this long away, the clock waits. */
const PAUSE = 30 * 60_000;
let shift = 0;
/** When the page was last in front, by the real clock. */
let seen = realNow();
/** Set while saved writes are applied again, so each lands at the time it was first made. */
let replayAt: number | null = null;

export const now = () => replayAt ?? Math.min(realNow(), seen + PAUSE) + shift;

/** Goes on from where a long time away stopped the clock, so it never jumps nor turns back. */
function beat() {
  if (document.hidden) return;
  const real = realNow();
  shift -= Math.max(0, real - seen - PAUSE);
  seen = real;
}

export function at<T>(time: number, run: () => T): T {
  const before = replayAt;
  replayAt = time;
  try {
    return run();
  } finally {
    replayAt = before;
  }
}

/** Remembers the time the page was left at. Also called with every change, in case it is cut off. */
export const leave = () => stored.set(CLOCK_KEY, String(now()));

export function installClock(fresh: boolean) {
  const left = fresh ? 0 : Number(stored.get(CLOCK_KEY));
  // A time before the preview's own day was saved by another version of it, or is damaged.
  shift = (left > START - 86_400_000 ? left : startInstant()) - realNow();
  leave();
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => {
    beat();
    leave();
  });
  window.setInterval(beat, 60_000);
  const Shifted = new Proxy(RealDate, {
    construct(target, values, newTarget) {
      return Reflect.construct(target, values.length ? values : [now()], newTarget);
    },
    apply: () => new RealDate(now()).toString(),
    get(target, name) {
      return name === 'now' ? now : Reflect.get(target, name, target);
    },
  });
  RealDate.prototype.constructor = Shifted;
  window.Date = Shifted;
}

export function today(): string {
  const date = new RealDate(now());
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** As the server writes stored times: UTC without a zone. */
export const timestamp = () => new RealDate(now()).toISOString().slice(0, 23);
