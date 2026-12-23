/**
 * Zooming a full-screen photo, for the web's viewer and the app's. A photo rests fitted to its
 * area; pinching, dragging and double tapping move it about, never past its own edges for long.
 *
 * Points are in the screen's pixels, measured from the middle of the photo at rest.
 */

export type PhotoPoint = { x: number; y: number };
export type PhotoSize = { width: number; height: number };
/** How a photo is shown: its magnification, and how far its middle has moved from rest. */
export type PhotoView = { zoom: number; x: number; y: number };
export type PhotoStage = {
  /** The space the photo can fill. */
  area: PhotoSize;
  /** The photo at rest, without any empty space beside it. */
  photo: PhotoSize;
  /** The middle of the area, when uneven margins rest the photo away from it. */
  middle?: PhotoPoint;
};

export const FULL_PHOTO: PhotoView = { zoom: 1, x: 0, y: 0 };
export const MAX_PHOTO_ZOOM = 4;
export const DOUBLE_TAP_PHOTO_ZOOM = 2.5;
/** How long a photo takes to spring back, or to zoom in or out on a double tap. */
const SETTLE_MS = 220;
/** Let go this close to its full size, a photo returns to it. */
const NEARLY_FULL = 1.05;
/** How much of a pinch or drag past a limit still shows while fingers are down. */
const PAST_FULL = 0.4;
const PAST_MAX = 0.15;
const PAST_EDGE = 0.35;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Eases a zoom that is past a limit by a power of how far past it is; 1 / the power undoes it. */
function easeZoom(zoom: number, pastFull: number, pastMax: number) {
  if (zoom < 1) return zoom ** pastFull;
  return zoom > MAX_PHOTO_ZOOM ? MAX_PHOTO_ZOOM * (zoom / MAX_PHOTO_ZOOM) ** pastMax : zoom;
}
/** A position within its limits, or partly past them. */
function easeOffset(value: number, { min, max }: { min: number; max: number }) {
  const within = clamp(value, min, max);
  return within + (value - within) * PAST_EDGE;
}

export const photoZoomed = (view: PhotoView) => view.zoom > 1;

/** The size of a whole photo fitted inside `area`; the area itself until its size is known. */
export function fitPhoto(area: PhotoSize, natural: PhotoSize | null): PhotoSize {
  if (!natural || !(natural.width > 0) || !(natural.height > 0)) return area;
  const scale = Math.min(area.width / natural.width, area.height / natural.height);
  return { width: natural.width * scale, height: natural.height * scale };
}

/** How far a photo's middle may move at a zoom: until its edge reaches the area's edge. */
function reach(area: number, photo: number, zoom: number, middle: number) {
  const spare = (photo * zoom - area) / 2;
  return { min: Math.min(0, middle - spare), max: Math.max(0, middle + spare) };
}

function limits({ area, photo, middle }: PhotoStage, zoom: number) {
  return {
    x: reach(area.width, photo.width, zoom, middle?.x ?? 0),
    y: reach(area.height, photo.height, zoom, middle?.y ?? 0),
  };
}

/** Changes the zoom so whatever was under `from` ends up under `to`. */
export function zoomPhotoAbout(
  view: PhotoView,
  zoom: number,
  from: PhotoPoint,
  to: PhotoPoint = from,
): PhotoView {
  const ratio = zoom / view.zoom;
  return {
    zoom,
    x: to.x - (from.x - view.x) * ratio,
    y: to.y - (from.y - view.y) * ratio,
  };
}

/** Where a photo comes to rest: within the zoom limits (changed about `at`) and its own edges. */
export function settlePhoto(
  stage: PhotoStage,
  view: PhotoView,
  at: PhotoPoint = { x: 0, y: 0 },
): PhotoView {
  if (view.zoom <= 1) return FULL_PHOTO;
  const next = zoomPhotoAbout(view, Math.min(view.zoom, MAX_PHOTO_ZOOM), at);
  const { x, y } = limits(stage, next.zoom);
  return { zoom: next.zoom, x: clamp(next.x, x.min, x.max), y: clamp(next.y, y.min, y.max) };
}

/** Two fingers whose middle went `from` one point `to` another while spreading by `ratio`. */
export function pinchPhoto(
  start: PhotoView,
  ratio: number,
  from: PhotoPoint,
  to: PhotoPoint,
): PhotoView {
  // A pinch can start past a limit, while the photo is still springing back: undo that first.
  const raw = easeZoom(start.zoom, 1 / PAST_FULL, 1 / PAST_MAX) * Math.max(0.001, ratio);
  return zoomPhotoAbout(start, easeZoom(raw, PAST_FULL, PAST_MAX), from, to);
}

/** One finger, or the mouse, dragging a photo from one point to another. */
export function dragPhoto(
  stage: PhotoStage,
  start: PhotoView,
  from: PhotoPoint,
  to: PhotoPoint,
): PhotoView {
  const { x, y } = limits(stage, start.zoom);
  return {
    zoom: start.zoom,
    x: easeOffset(start.x + to.x - from.x, x),
    y: easeOffset(start.y + to.y - from.y, y),
  };
}

/** A double tap zooms in on that spot, or shows the whole photo when already zoomed. */
export function doubleTapPhoto(stage: PhotoStage, view: PhotoView, at: PhotoPoint): PhotoView {
  return photoZoomed(view)
    ? FULL_PHOTO
    : settlePhoto(stage, zoomPhotoAbout(view, DOUBLE_TAP_PHOTO_ZOOM, at));
}

/** Part of the way from one place to another, slowing down; `to` itself once `elapsed` ms are up. */
export function glidePhoto(from: PhotoView, to: PhotoView, elapsed: number): PhotoView {
  if (elapsed >= SETTLE_MS) return to;
  const eased = 1 - (1 - Math.max(0, elapsed) / SETTLE_MS) ** 3;
  const between = (a: number, b: number) => a + (b - a) * eased;
  return {
    zoom: between(from.zoom, to.zoom),
    x: between(from.x, to.x),
    y: between(from.y, to.y),
  };
}

/** What each app provides to a zoomable photo. */
export interface PhotoZoomScreen {
  stage: () => PhotoStage;
  /** Puts the photo there, gliding when `glide`. Reduced motion is up to the app. */
  show: (view: PhotoView, glide: boolean) => void;
  /** Where the photo is now while it glides to its place, or null once it is there. */
  gliding: () => PhotoView | null;
}

/** Follows the fingers on one photo. Both apps pass their own gestures to it. */
export function photoZoomer(screen: PhotoZoomScreen) {
  let view = FULL_PHOTO;
  let hold: {
    fingers: 1 | 2;
    from: PhotoPoint;
    last: PhotoPoint;
    spread: number;
    view: PhotoView;
    stage: PhotoStage;
  } | null = null;

  function show(next: PhotoView, glide: boolean) {
    const same = next.zoom === view.zoom && next.x === view.x && next.y === view.y;
    view = next;
    if (!same || (!glide && screen.gliding())) screen.show(next, glide);
  }

  function release() {
    if (!hold) return;
    const { last, stage } = hold;
    hold = null;
    const near = view.zoom < NEARLY_FULL;
    show(near ? FULL_PHOTO : settlePhoto(stage, view, last), true);
  }

  return {
    view: () => view,
    /** Fingers are down at `at` (the middle of two), `spread` apart in any steady unit. */
    follow(fingers: 1 | 2, at: PhotoPoint, spread = 1) {
      // One finger lifted from a pinch: the photo settles, then the other drags it from there.
      if (hold && hold.fingers > fingers) release();
      const now = screen.gliding();
      if (now && fingers === 1) {
        hold = null;
        return;
      }
      if (hold?.fingers !== fingers) {
        if (now) show(now, false);
        hold = { fingers, from: at, last: at, spread, view, stage: screen.stage() };
        return;
      }
      hold.last = at;
      if (fingers === 2) {
        show(pinchPhoto(hold.view, spread / Math.max(0.001, hold.spread), hold.from, at), false);
      } else if (photoZoomed(hold.view)) {
        show(dragPhoto(hold.stage, hold.view, hold.from, at), false);
      }
    },
    /** Every finger is up. */
    release,
    doubleTap(at: PhotoPoint) {
      hold = null;
      show(doubleTapPhoto(screen.stage(), view, at), true);
    },
    /** A step in or out about the middle, for a key. */
    step(factor: number) {
      hold = null;
      const zoom = clamp(view.zoom * factor, 1, MAX_PHOTO_ZOOM);
      show(settlePhoto(screen.stage(), zoomPhotoAbout(view, zoom, { x: 0, y: 0 })), true);
    },
    /** Keeps the photo within its edges after its area changed size. */
    refit() {
      hold = null;
      show(settlePhoto(screen.stage(), view), false);
    },
    /** Back to the whole photo. */
    reset(glide = false) {
      hold = null;
      show(FULL_PHOTO, glide);
    },
  };
}
