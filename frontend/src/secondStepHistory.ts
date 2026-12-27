import { useEffect, useLayoutEffect, useRef } from 'react';

// Lets the browser's or phone's Back return from the second step of signing up to the first,
// rather than leave the page with everything typed. The step has a history entry of its own while
// it shows. Leaving the step any other way takes the entry out again, so Back never seems to do
// nothing.

/** Marks that entry. The address stays the same. */
const MARK = 'relaySecondStep';
/** Going back takes the browser a moment and is never waited for longer than this. */
const LONGEST_WAIT_MS = 500;

/** What to do on Back while the step shows. */
let onBack: (() => void) | null = null;
/** Waiting for the entry to be gone, once taking it out has started. */
let waiting: (() => void)[] | null = null;
let listening = false;

function onOwnEntry(): boolean {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && MARK in state;
}

function addEntry() {
  if (!onOwnEntry()) window.history.pushState({ ...window.history.state, [MARK]: true }, '');
}

function entryGone() {
  const done = waiting ?? [];
  waiting = null;
  for (const then of done) then();
}

function onPopState() {
  if (waiting) entryGone();
  else if (!onOwnEntry()) onBack?.();
}

function removeEntry(): Promise<void> {
  return new Promise((resolve) => {
    if (waiting) return void waiting.push(resolve);
    if (!onOwnEntry()) return resolve();
    const started = (waiting = [resolve]);
    window.setTimeout(() => waiting === started && entryGone(), LONGEST_WAIT_MS);
    window.history.back();
  });
}

function openStep(back: () => void) {
  if (!listening) window.addEventListener('popstate', onPopState);
  listening = true;
  onBack = back;
  // Opened again while its earlier entry was still on its way out.
  if (waiting) waiting.push(() => onBack === back && addEntry());
  else addEntry();
}

/** Takes the step's history entry out. Wait for it before handing over to the app's own history. */
export function closeSecondStep(): Promise<void> {
  onBack = null;
  return removeEntry();
}

/** While `open`, Back calls `back`. While `held`, as when the account is being created, it stays. */
export function useSecondStepBack(open: boolean, held: boolean, back: () => void) {
  const latest = useRef({ held, back });
  useLayoutEffect(() => {
    latest.current = { held, back };
  });
  useEffect(() => {
    if (!open) return;
    openStep(() => (latest.current.held ? addEntry() : latest.current.back()));
    return () => void closeSecondStep();
  }, [open]);
}
