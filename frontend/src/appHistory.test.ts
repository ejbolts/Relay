// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHistory, POPUP_VIEW } from './appHistory';
import { isAppHistoryState, type AppPlace, type AppTab } from './appNavigation';

const HOME: AppPlace = { tab: 'dashboard' };
const LIST: AppPlace = { tab: 'progress' };
const BENCH: AppPlace = { tab: 'progress', view: 'bench' };
const POPUP: AppPlace = { tab: 'dashboard', view: POPUP_VIEW };
const to = (tab: AppTab): AppPlace => ({ tab });

/** The app, as far as its history goes: the place on screen, which follows Back and Forward. */
let app: AppHistory;
let screen: AppPlace;

/** What came of the last popstate, once the browser has got there. */
async function travelled(press: () => void = () => undefined) {
  const moved = new Promise<PopStateEvent>((resolve) =>
    window.addEventListener('popstate', resolve, { once: true }),
  );
  press();
  const { state } = await moved;
  const arrival = app.arrived(state);
  if (arrival !== 'settled' && isAppHistoryState(state)) {
    app.follow(state, state.tab);
    screen = { tab: state.tab, ...(state.view !== undefined && { view: state.view }) };
  }
  return arrival;
}
const back = () => travelled(() => window.history.back());
const forward = () => travelled(() => window.history.forward());

function show(place: AppPlace, how: 'open' | 'tab' | 'replace' = 'open') {
  screen = place;
  app.show(place, how);
}
/** The entry the browser is at must be the one on screen, whatever happened before. */
function expectAt(place: AppPlace, index: number) {
  expect(screen).toEqual(place);
  expect(window.history.state).toMatchObject({ ...place, index });
  expect(window.history.state.view).toBe(place.view);
  expect(window.location.hash).toBe(`#${place.tab}`);
  expect(app.entry).toEqual(window.history.state);
}

beforeEach(() => {
  window.history.pushState(null, '', '#dashboard');
  app = new AppHistory();
  show(HOME, 'replace');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the entries the app adds', () => {
  it('keeps one tab above Home, so Back from any tab goes there', async () => {
    for (const tab of ['training', 'social', 'body'] as const) show(to(tab), 'tab');
    expectAt(to('body'), 1);
    await back();
    expectAt(HOME, 0);
  });

  it('goes back through what was opened, one place at a time', async () => {
    show(LIST, 'tab');
    show(BENCH);
    expect(app.entry).toMatchObject({ index: 2, home: 0, from: 'progress' });
    show(to('log'));
    await back();
    expectAt(BENCH, 2);
    await back();
    expectAt(LIST, 1);
    await back();
    expectAt(HOME, 0);
  });

  it('returns to the Home beneath, however far down, and not to what lies under a tab', async () => {
    show(to('profile'));
    show(to('training'), 'tab');
    show(HOME, 'tab');
    // The address and the entry are right at once; the step back over the others follows.
    expect(window.location.hash).toBe('#dashboard');
    expect(await travelled()).toBe('settled');
    expectAt(HOME, 0);
  });

  it('never leaves the app when no Home lies beneath', () => {
    const go = vi.spyOn(window.history, 'go');
    window.history.pushState(null, '', '#training');
    app = new AppHistory();
    show(to('training'), 'replace');
    show(HOME, 'tab');
    expect(go).not.toHaveBeenCalled();
    expectAt(HOME, 0);
    expect(app.back()).toBe(false);
  });

  it('puts another tab in the place of the first after a page was opened from it', async () => {
    show(LIST, 'tab');
    show(BENCH);
    show(to('social'), 'tab');
    expect(await travelled()).toBe('settled');
    expectAt(to('social'), 1);
    expect(app.entry.from).toBeUndefined();
    await back();
    expectAt(HOME, 0);
  });

  it('keeps its place in entries of an app version that did not note where Home was', async () => {
    window.history.pushState({ gymLogger: true, index: 0, tab: 'dashboard' }, '');
    window.history.pushState({ gymLogger: true, index: 1, tab: 'body' }, '');
    app = new AppHistory();
    show(to('body'), 'replace');
    show(HOME, 'tab');
    await travelled();
    expectAt(HOME, 0);
  });
});

describe('a popup on Home', () => {
  it('has an entry until it closes, and Forward does not come back to it', async () => {
    show(POPUP);
    expectAt(POPUP, 1);
    show(HOME, 'replace');
    expect(await travelled()).toBe('settled');
    expectAt(HOME, 0);
    expect(await forward()).toBe('settled');
    expect(await travelled()).toBe('settled');
    expectAt(HOME, 0);
  });

  it('is not where Forward goes after Back has left it', async () => {
    show(POPUP);
    expect(await back()).toBe('moved');
    expectAt(HOME, 0);
    expect(await forward()).toBe('settled');
    await travelled();
    expectAt(HOME, 0);
  });

  it('gives its entry to what was opened from it', async () => {
    show(POPUP);
    show(BENCH);
    expectAt(BENCH, 1);
    expect(app.entry).toMatchObject({ home: 0, from: 'dashboard' });
    expect(app.entry.leftFor).toBeUndefined();
    await back();
    expectAt(HOME, 0);
  });

  it('gets its entry when it opens during the step back to Home', async () => {
    show(to('log'));
    show(HOME);
    show(POPUP);
    await travelled();
    expectAt(POPUP, 1);
    show(HOME, 'replace');
    await travelled();
    expectAt(HOME, 0);
  });
});

describe('while a step back is under way', () => {
  it('gives a second tap its entry once it has landed on Home', async () => {
    show(to('training'), 'tab');
    show(HOME, 'tab');
    show(to('body'), 'tab');
    expect(window.location.hash).toBe('#body');
    await travelled();
    expectAt(to('body'), 1);
    await back();
    expectAt(HOME, 0);
  });

  it('takes one step for three taps', async () => {
    show(to('training'), 'tab');
    const go = vi.spyOn(window.history, 'go');
    show(HOME, 'tab');
    show(to('training'), 'tab');
    show(HOME, 'tab');
    await travelled();
    expect(go).toHaveBeenCalledTimes(1);
    expectAt(HOME, 0);
  });

  it('keeps a workout opened in that moment, above Home', async () => {
    show(to('training'), 'tab');
    show(HOME, 'tab');
    show(to('log'));
    await travelled();
    expectAt(to('log'), 1);
  });

  it('goes on to Home when that was tapped during the step to another tab', async () => {
    show(LIST, 'tab');
    show(BENCH);
    show(to('social'), 'tab');
    show(HOME, 'tab');
    await travelled();
    await travelled();
    expectAt(HOME, 0);
  });

  it('goes one place back however often the arrow is tapped', async () => {
    show(LIST, 'tab');
    show(BENCH);
    const go = vi.spyOn(window.history, 'go');
    expect(app.back()).toBe(true);
    expect(app.back()).toBe(true);
    expect(await travelled()).toBe('asked');
    expect(go).toHaveBeenCalledTimes(1);
    expectAt(LIST, 1);
  });

  it('counts a tab tapped after the arrow, but not the app putting a screen right', async () => {
    show(LIST, 'tab');
    show(to('log'));
    app.back();
    show(HOME, 'replace');
    expect(await travelled()).toBe('asked');
    expectAt(LIST, 1);

    show(BENCH);
    app.back();
    show(to('social'), 'tab');
    expect(await travelled()).toBe('settled');
    expectAt(to('social'), 1);
  });

  it('gives up a step the browser does not take', () => {
    vi.useFakeTimers();
    vi.spyOn(window.history, 'go').mockImplementation(() => undefined);
    show(to('training'), 'tab');
    show(HOME, 'tab');
    vi.advanceTimersByTime(2000);
    show(to('body'), 'tab');
    expect(app.entry).toMatchObject({ tab: 'body', index: 2 });
  });
});

describe('a step the browser takes only after it was given up', () => {
  /** Has the browser hold back the app's own steps; the result lets them go. */
  function hold() {
    vi.useFakeTimers();
    const go = window.history.go.bind(window.history);
    const held: number[] = [];
    const spy = vi.spyOn(window.history, 'go').mockImplementation((steps) => {
      held.push(steps ?? 0);
    });
    return () => {
      vi.advanceTimersByTime(3000);
      vi.useRealTimers();
      spy.mockRestore();
      held.forEach((steps) => go(steps));
    };
  }

  it('keeps the tab that was tapped', async () => {
    show(LIST, 'tab');
    show(BENCH);
    const release = hold();
    show(to('social'), 'tab');
    expect(await travelled(release)).toBe('settled');
    expectAt(to('social'), 1);
    await back();
    expectAt(HOME, 0);
  });

  it('goes back when that was asked for', async () => {
    show(LIST, 'tab');
    show(BENCH);
    const release = hold();
    app.back();
    expect(await travelled(release)).toBe('asked');
    expectAt(LIST, 1);
  });
});

describe('Forward', () => {
  it('opens a page again, and passes over the entry Home was tapped at', async () => {
    show(LIST, 'tab');
    show(BENCH);
    await back();
    expect(await forward()).toBe('moved');
    expectAt(BENCH, 2);

    show(HOME, 'tab');
    await travelled();
    await forward();
    expect(screen).toEqual(LIST);
    expect(await forward()).toBe('settled');
    expect(await travelled()).toBe('settled');
    expectAt(LIST, 1);
  });

  it('does not show the same tab twice', async () => {
    show(to('training'), 'tab');
    show(HOME, 'tab');
    await travelled();
    expect(await forward()).toBe('settled');
    expect(await travelled()).toBe('settled');
    expectAt(HOME, 0);
  });
});

/** Goes back, or as told, and has the app stay where it is. */
async function refused(press = () => window.history.back()) {
  const moved = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true }),
  );
  press();
  await moved;
  expect(app.arrived(window.history.state)).toBe('moved');
  app.stay(window.history.state);
}

describe('a Back or Forward that is refused', () => {
  it('stays at the same place in the same order', async () => {
    show(to('training'), 'tab');
    show(to('split'));
    await refused();
    expect(await travelled()).toBe('settled');
    expectAt(to('split'), 2);
    await back();
    expectAt(to('training'), 1);

    await refused(() => window.history.forward());
    expect(await travelled()).toBe('settled');
    expectAt(to('training'), 1);
  });

  it('comes back to its entry after a Back over several', async () => {
    show(to('profile'));
    show(to('split'));
    await refused(() => window.history.go(-2));
    expect(await travelled()).toBe('settled');
    expectAt(to('split'), 2);
    show(HOME, 'tab');
    await travelled();
    expectAt(HOME, 0);
  });

  it('adds no entry, so that the Back button does not pass over all of them', async () => {
    show(to('training'), 'tab');
    show(to('split'));
    const add = vi.spyOn(window.history, 'pushState');
    for (let press = 0; press < 3; press += 1) {
      await refused();
      await travelled();
      expectAt(to('split'), 2);
    }
    expect(add).not.toHaveBeenCalled();
    await back();
    expectAt(to('training'), 1);
  });

  it('counts a second Back that comes before the app is at its entry again', async () => {
    show(to('training'), 'tab');
    show(to('log'));
    show(to('split'));
    // The second press takes the place of the step up to the entry.
    vi.spyOn(window.history, 'go').mockImplementationOnce(() => undefined);
    await refused();
    await refused();
    expect(await travelled()).toBe('settled');
    expectAt(to('split'), 3);
  });

  it('leaves the entries beneath as they are when the screen changes in that moment', async () => {
    show(LIST, 'tab');
    show(to('split'));
    await refused();
    // The editor closed, and asks to go back: only once the app is at its entry.
    expect(app.back()).toBe(true);
    await expect(travelled()).resolves.toBe('settled');
    await expect(travelled()).resolves.toBe('asked');
    expectAt(LIST, 1);

    show(BENCH);
    await refused();
    show(to('social'), 'tab');
    expect(window.history.state).toMatchObject({ ...LIST, index: 1 });
    await travelled();
    await travelled();
    expectAt(to('social'), 1);
  });

  it('keeps what was opened in that moment above its entry', async () => {
    show(LIST, 'tab');
    show(BENCH);
    await refused();
    show(to('log'));
    await travelled();
    expectAt(to('log'), 3);
    await back();
    expectAt(BENCH, 2);
  });

  it('does not load the page again when the browser is at its entry already', async () => {
    show(to('split'));
    const go = vi.spyOn(window.history, 'go');
    app.stay(window.history.state);
    expect(go).not.toHaveBeenCalled();
    expectAt(to('split'), 1);
  });

  it('takes the popup it closed off the history', async () => {
    show(POPUP);
    await refused();
    show(HOME, 'replace');
    await travelled();
    await travelled();
    expectAt(HOME, 0);
    expect(await forward()).toBe('settled');
    await travelled();
    expectAt(HOME, 0);
  });
});

/** A link opened in the app, which adds an entry, and what the app does with it. */
async function openLink(take: () => void) {
  const moved = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true }),
  );
  window.location.hash = '#together=code';
  await moved;
  expect(app.arrived(window.history.state)).toBe('moved');
  take();
}

describe('going back while the app steps back itself', () => {
  it('leaves an editor that closes while a link is dropped', async () => {
    show(to('training'), 'tab');
    show(to('log'));
    await openLink(() => app.dropLink());
    // A save that finishes now goes back too, once, however often it is asked for.
    expect(app.back()).toBe(true);
    expect(app.back()).toBe(true);
    await expect(travelled()).resolves.toBe('settled');
    await expect(travelled()).resolves.toBe('asked');
    expectAt(to('training'), 1);
    await back();
    expectAt(HOME, 0);
  });

  it('stays on the screen a link was opened over when nothing closes it', async () => {
    show(to('training'), 'tab');
    show(to('log'));
    await openLink(() => app.dropLink());
    await travelled();
    expectAt(to('log'), 2);
    // Forward passes over the link's entry.
    await travelled(() => window.history.forward());
    await travelled();
    expectAt(to('log'), 2);
  });

  it('counts a tap on another tab more than the wish to go back', async () => {
    show(to('training'), 'tab');
    show(to('log'));
    await openLink(() => app.dropLink());
    app.back();
    show(to('social'), 'tab');
    await travelled();
    await travelled();
    expectAt(to('social'), 1);
  });

  it('goes on to Home from a tab that is still on its way', async () => {
    show(LIST, 'tab');
    show(BENCH);
    show(to('social'), 'tab');
    expect(app.back()).toBe(true);
    await travelled();
    await travelled();
    expectAt(HOME, 0);
  });

  it('says so when nothing lies beneath the screen', async () => {
    show(to('log'), 'replace');
    await openLink(() => app.dropLink());
    expect(app.back()).toBe(false);
    show(to('history'), 'replace');
    await travelled();
    expectAt(to('history'), 0);
  });
});

it('keeps its place when the address it is at is opened again', async () => {
  show(LIST, 'tab');
  show(to('training'), 'tab');
  // The browser puts the same address in place of the entry, without its state.
  const again = () => window.history.replaceState(null, '', '#training');
  again();
  app.stay(null);
  expectAt(to('training'), 1);
  again();
  app.follow(null, 'training');
  expectAt(to('training'), 1);
  await travelled(() => show(HOME, 'tab'));
  expectAt(HOME, 0);
});

it('gives an address typed in the app a place of its own', async () => {
  show(to('training'), 'tab');
  const moved = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true }),
  );
  window.location.hash = '#body';
  await moved;
  expect(app.arrived(window.history.state)).toBe('moved');
  app.follow(window.history.state, 'body');
  screen = to('body');
  expectAt(to('body'), 2);
  show(HOME, 'tab');
  await travelled();
  expectAt(HOME, 0);
});
