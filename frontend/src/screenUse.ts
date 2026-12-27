/**
 * How the screen is being used, so nothing opens by itself under a finger, in the middle of a
 * scroll or after someone has started on something. Kept outside React: a touch or a scroll
 * notes a time and draws nothing.
 */
let fingerDown = false;
/** The latest scroll, key press or lifted finger. */
let movedAt = 0;
/** The latest use of a control in this visit; 0 before the first. */
let controlUsedAt = 0;
/** Something is about to open by itself. */
let opening = false;
let ignoreTapsUntil = 0;
/** The press now on the screen began just as something opened under it. */
let aimedElsewhere = false;

/** How long after something opened by itself a tap is taken to be meant for what was there before. */
export const AIMED_TAP_MS = 400;

const CONTROL =
  'button, a[href], input, select, textarea, label, summary, [role="button"], [role="link"], ' +
  '[role="tab"], [role="switch"], [role="checkbox"], [role="menuitem"], [contenteditable="true"]';

const moved = () => {
  movedAt = Date.now();
};

function pressed(event: PointerEvent) {
  aimedElsewhere = Date.now() < ignoreTapsUntil;
  // A finger is followed by its touches: the browser ends its pointer when a scroll begins.
  if (event.pointerType !== 'touch') fingerDown = true;
}

function released(event?: Event) {
  if ((event as PointerEvent | undefined)?.pointerType === 'touch' && event?.type !== 'click')
    return;
  fingerDown = false;
  moved();
}

function touched(event: TouchEvent) {
  fingerDown = event.touches.length > 0;
  moved();
  // A touch ends where it began. If that has left the page, as an outline does when what it stands
  // for arrives, the document never hears of it.
  if (event.type !== 'touchstart') return;
  for (const end of ['touchend', 'touchcancel'] as const)
    (event.target as HTMLElement).addEventListener(end, touched, { once: true, passive: true });
}

function clicked(event: MouseEvent) {
  released();
  if (aimedElsewhere) {
    aimedElsewhere = false;
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  const target = event.target;
  // A tap inside a popup belongs to the popup; what opened it was a control already.
  if (target instanceof Element && target.closest(CONTROL) && !target.closest('dialog'))
    controlUsedAt = Date.now();
}

let tracking = false;
function track() {
  if (tracking || typeof document === 'undefined' || !document.addEventListener) return;
  tracking = true;
  const options = { capture: true, passive: true };
  document.addEventListener('pointerdown', pressed, options);
  document.addEventListener('pointerup', released, options);
  document.addEventListener('pointercancel', released, options);
  document.addEventListener('touchstart', touched, options);
  document.addEventListener('touchend', touched, options);
  document.addEventListener('touchcancel', touched, options);
  document.addEventListener('scroll', moved, options);
  document.addEventListener('keydown', moved, options);
  document.addEventListener('visibilitychange', released);
  document.addEventListener('click', clicked, true);
}
track();

/** Starts counting afresh: the app was opened, or came back on another day. */
export function startVisit(): void {
  fingerDown = false;
  movedAt = 0;
  controlUsedAt = 0;
  opening = false;
  ignoreTapsUntil = 0;
}

/** Whether a control was used in this visit, or since `since` in it. */
export function controlUsed(since = 0): boolean {
  return controlUsedAt > since;
}

/** How long the screen has been left alone: 0 with a finger on it, and while typing. */
export function screenStillMs(): number {
  if (fingerDown || document.activeElement?.matches('input, textarea, select')) return 0;
  const still = Date.now() - movedAt;
  // A clock that was set back says nothing about the screen.
  return still < 0 ? Infinity : still;
}

/** Something is about to open by itself: a tap already on its way must not land in it. */
export function ignoreAimedTaps(): void {
  opening = true;
}

/** A popup is on screen now. Its code or a slow phone can bring it well after it was called for. */
export function popupShown(): void {
  if (!opening) return;
  opening = false;
  // Counted from when it has been drawn: until then nobody can have meant it, however slow the
  // phone is.
  ignoreTapsUntil = Infinity;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      ignoreTapsUntil = Date.now() + AIMED_TAP_MS;
    }),
  );
}
