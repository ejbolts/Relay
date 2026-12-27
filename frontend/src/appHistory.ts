import {
  createAppHistoryState,
  isAppHistoryState,
  isHomePlace,
  type AppHistoryState,
  type AppPlace,
  type AppTab,
} from './appNavigation';

/** A step the browser has not taken after this long is given up. */
const STEP_LOST_MS = 2000;

/**
 * Home's `view` while a popup or menu is open there. Nothing lies beneath Home, so without an entry
 * of its own Back would close the app instead of the popup.
 */
export const POPUP_VIEW = 'popup';

/**
 * How a place comes on screen: opened from the one before it, chosen in the tab bar, or instead of
 * the one before it.
 */
export type ShowPlace = 'open' | 'tab' | 'replace';

/**
 * The app's entries in the browser's history, so that Back goes one place back. Home lies at the
 * bottom, once; a tab is the entry above it, and what is opened from there follows. Going Home or
 * to another tab therefore steps back over the entries above, which the browser does a moment
 * later. Until then the entry being left shows the new place, and only one step runs at a time.
 */
export class AppHistory {
  /** The entry the app is at. */
  entry: AppHistoryState;
  private shown: { place: AppPlace; how: ShowPlace };
  /** The app's own step on its way. */
  private step: {
    to: number;
    /** The person asked for it with `back`, so the screen goes along. */
    follows: boolean;
    /** They asked during another step, and it comes after that one. */
    thenBack: boolean;
    /** Up again to `entry`, which a refused Back had left: the browser is beneath it until then. */
    up: boolean;
    /** Given up, though a very busy phone may still take it. */
    late: boolean;
    timer: number;
  } | null = null;

  constructor() {
    const { state } = window.history;
    this.entry = isAppHistoryState(state) ? state : createAppHistoryState('dashboard', 0);
    this.shown = { place: this.entry, how: 'replace' };
  }

  /** The place on screen. Its entry may still be on its way. */
  get place(): AppPlace {
    return this.shown.place;
  }

  /** Puts the place now on screen in the history. */
  show(place: AppPlace, how: ShowPlace) {
    this.shown = { place, how };
    this.giveUpLateStep();
    const { entry, step } = this;
    const { tab, view } = place;
    if (step) {
      // `settle` puts it in order. A tap after the header's arrow counts more than the arrow.
      if (how !== 'replace') step.follows = step.thenBack = false;
      if (!step.up) this.write({ ...entry, tab, view, leftFor: step.to });
      return;
    }
    if (entry.view === POPUP_VIEW && how === 'open') {
      // What was opened from the popup takes its place.
      this.write({ ...entry, tab, view, from: entry.tab, leftFor: undefined });
      return;
    }
    const home = isHomePlace(entry) ? entry.index : entry.home;
    if (!isHomePlace(place) && (how === 'open' || (how === 'tab' && isHomePlace(entry)))) {
      const from = how === 'open' ? entry.tab : undefined;
      // Forward must not come back to an entry whose popup has closed.
      const leftFor = view === POPUP_VIEW ? entry.index : undefined;
      const index = entry.index + 1;
      this.write({ ...createAppHistoryState(tab, index), view, home, from, leftFor }, 'add');
      return;
    }
    let { index } = entry;
    if (isHomePlace(place)) index = entry.home ?? 0;
    else if (how === 'tab') index = home === undefined ? 0 : home + 1;
    const leftFor = index < entry.index ? index : undefined;
    const from = how === 'tab' ? undefined : entry.from;
    this.write({ ...entry, tab, view, from, leftFor });
    if (leftFor !== undefined) this.go(leftFor, false);
  }

  /** Goes one entry back, and the screen follows. Returns false at the app's first entry. */
  back(): boolean {
    this.giveUpLateStep();
    const { entry, step } = this;
    if (entry.index === 0) return false;
    if (!step) {
      this.go(entry.index - 1, true);
    } else if (!step.follows) {
      // The app's first entry, without Home beneath it.
      if (step.to === 0 && entry.home === undefined) return false;
      step.thenBack = true;
    }
    // A second tap must not go further than the first.
    return true;
  }

  /**
   * Called when the browser has come to another entry. `settled`: by a step of the app's own, or
   * at an entry it had stepped back from, so the screen stays. `asked`: by `back`. `moved`: by the
   * browser's Back or Forward, or by a link.
   */
  arrived(state: unknown): 'settled' | 'asked' | 'moved' {
    const { step } = this;
    if (step) {
      window.clearTimeout(step.timer);
      this.step = null;
    }
    if (!isAppHistoryState(state)) return 'moved';
    if (step?.to === state.index) {
      if (step.follows) return 'asked';
      this.settle(state, step.up);
      if (step.thenBack) this.back();
      return 'settled';
    }
    if (state.leftFor === undefined || state.index <= this.entry.index) return 'moved';
    this.entry = state;
    this.go(state.leftFor, false);
    return 'settled';
  }

  /** The screen goes along to the entry the browser came to. */
  follow(state: unknown, tab: AppTab) {
    if (isAppHistoryState(state)) this.entry = state;
    else this.write({ ...createAppHistoryState(tab, 0), ...this.linked() }, 'keep');
    this.shown = { place: this.entry, how: 'replace' };
  }

  /** The screen stays although the browser has gone to another entry. */
  stay(state: unknown) {
    const { entry } = this;
    this.shown = { place: entry, how: 'replace' };
    if (!isAppHistoryState(state)) {
      this.write({ ...entry, ...this.linked() }, 'keep');
    } else if (state.index === entry.index) {
      this.write(entry);
    } else {
      // Back to the entry that was left. Adding it again without a tap would make the browser's
      // Back button pass over all of the app's entries, and so leave the app.
      if (state.index > entry.index) this.entry = state;
      this.go(entry.index, false, state.index);
    }
  }

  /**
   * Where the entry of a link or a typed address lies, which has no place of its own yet. The
   * browser adds one, but puts the address it is already at in place of itself.
   */
  private linked() {
    const { entry } = this;
    if (window.location.hash !== `#${entry.tab}`) return this.above(entry);
    return { index: entry.index, home: entry.home };
  }

  /** The app has taken up a link on the screen it is at: steps back over the entry it added. */
  dropLink() {
    const { entry } = this;
    this.write({ ...entry, ...this.above(entry), leftFor: entry.index });
    this.shown = { place: entry, how: 'replace' };
    this.go(entry.index, false);
  }

  private above(below: AppHistoryState) {
    return { index: below.index + 1, home: isHomePlace(below) ? below.index : below.home };
  }

  /** The app's own step has ended: the entry there becomes, or carries, the place on screen. */
  private settle(state: AppHistoryState, up: boolean) {
    const { place, how } = this.shown;
    this.entry = state;
    if (state.tab === place.tab && state.view === place.view) return;
    // Nothing of what happened on the way up has been noted yet.
    if (up) this.show(place, how);
    else if (isHomePlace(state)) this.show(place, how === 'replace' ? 'tab' : how);
    else if (state.tab === place.tab && state.view === undefined) this.show(place, 'open');
    else this.show(place, how === 'tab' ? 'tab' : 'replace');
  }

  private go(to: number, follows: boolean, from = this.entry.index) {
    const step = { to, follows, thenBack: false, up: to > from, late: false, timer: 0 };
    step.timer = window.setTimeout(() => (step.late = true), STEP_LOST_MS);
    this.step = step;
    window.history.go(to - from);
  }

  /** What happens next does not wait for a step that is late. */
  private giveUpLateStep() {
    if (this.step?.late) this.step = null;
  }

  /** `keep` leaves the address as it is, for the code that reads an invite from it. */
  private write(entry: AppHistoryState, how: 'add' | 'replace' | 'keep' = 'replace') {
    const { index, tab, view, home, from, leftFor } = entry;
    this.entry = {
      ...createAppHistoryState(tab, index),
      ...(view !== undefined && { view }),
      ...(home !== undefined && { home }),
      ...(from !== undefined && { from }),
      ...(leftFor !== undefined && { leftFor }),
    };
    if (how === 'add') window.history.pushState(this.entry, '', `#${tab}`);
    else window.history.replaceState(this.entry, '', how === 'keep' ? undefined : `#${tab}`);
  }
}
