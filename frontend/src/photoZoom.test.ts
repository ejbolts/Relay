import { describe, expect, it, vi } from 'vitest';
import {
  dragPhoto,
  fitPhoto,
  FULL_PHOTO,
  glidePhoto,
  photoZoomer,
  pinchPhoto,
  settlePhoto,
  zoomPhotoAbout,
  type PhotoPoint,
  type PhotoStage,
  type PhotoView,
} from './photoZoom';

const area = { width: 400, height: 800 };
/** A landscape photo fitted to a tall screen: 400 × 200, with empty space above and below. */
const landscape: PhotoStage = { area, photo: fitPhoto(area, { width: 1600, height: 800 }) };
const portrait: PhotoStage = { area, photo: fitPhoto(area, { width: 900, height: 1800 }) };

/** The spot of the photo (at rest) that shows under a point of the screen. */
const under = (view: PhotoView, point: PhotoPoint) => ({
  x: (point.x - view.x) / view.zoom,
  y: (point.y - view.y) / view.zoom,
});

it('fits a whole photo inside its area, and fills it until the photo’s size is known', () => {
  expect(landscape.photo).toEqual({ width: 400, height: 200 });
  expect(portrait.photo).toEqual({ width: 400, height: 800 });
  expect(fitPhoto(area, null)).toEqual(area);
  expect(fitPhoto(area, { width: 0, height: 0 })).toEqual(area);
});

describe('pinching', () => {
  it('keeps the spot under the fingers under them while they spread and move', () => {
    const start = { zoom: 1.5, x: 30, y: -20 };
    const from = { x: 80, y: 40 };
    const to = { x: 60, y: 90 };
    const next = pinchPhoto(start, 2, from, to);
    expect(next.zoom).toBeCloseTo(3);
    expect(under(next, to).x).toBeCloseTo(under(start, from).x);
    expect(under(next, to).y).toBeCloseTo(under(start, from).y);
  });

  it('gives a little past either limit, and carries on from there without a jump', () => {
    const at = { x: 0, y: 0 };
    const small = pinchPhoto(FULL_PHOTO, 0.5, at, at).zoom;
    const large = pinchPhoto(FULL_PHOTO, 30, at, at).zoom;
    expect(small).toBeLessThan(1);
    expect(small).toBeGreaterThan(0.5);
    expect(large).toBeGreaterThan(4);
    expect(large).toBeLessThan(6);
    expect(pinchPhoto({ zoom: large, x: 0, y: 0 }, 1, at, at).zoom).toBeCloseTo(large);
    expect(pinchPhoto({ zoom: small, x: 0, y: 0 }, 1, at, at).zoom).toBeCloseTo(small);
  });
});

describe('settling', () => {
  it('stops at the photo’s own edges, not at the empty space around it', () => {
    // Twice the size, the landscape photo is still shorter than the screen: it stays centred.
    expect(settlePhoto(landscape, { zoom: 2, x: 900, y: 300 })).toEqual({ zoom: 2, x: 200, y: 0 });
    // Four times: 800 tall, exactly the screen's height.
    expect(settlePhoto(landscape, { zoom: 4, x: -900, y: 300 })).toEqual({
      zoom: 4,
      x: -600,
      y: 0,
    });
    expect(settlePhoto(portrait, { zoom: 2, x: -900, y: 900 })).toEqual({
      zoom: 2,
      x: -200,
      y: 400,
    });
  });

  it('returns to the whole photo, or to the largest zoom about the fingers', () => {
    expect(settlePhoto(portrait, { zoom: 0.8, x: 40, y: 9 })).toEqual(FULL_PHOTO);
    const at = { x: 50, y: 60 };
    const past = zoomPhotoAbout(FULL_PHOTO, 4.5, at);
    const settled = settlePhoto(portrait, past, at);
    expect(settled.zoom).toBe(4);
    expect(under(settled, at).x).toBeCloseTo(50);
    expect(under(settled, at).y).toBeCloseTo(60);
  });

  it('reaches both edges of an area whose middle is not the photo’s', () => {
    const uneven = { ...portrait, middle: { x: 0, y: 9 } };
    expect(settlePhoto(uneven, { zoom: 2, x: 0, y: 900 }).y).toBe(409);
    expect(settlePhoto(uneven, { zoom: 2, x: 0, y: -900 }).y).toBe(-391);
  });
});

it('drags with the finger, and only part of the way past an edge', () => {
  const start = { zoom: 2, x: 0, y: 0 };
  const from = { x: 10, y: 10 };
  expect(dragPhoto(portrait, start, from, { x: -90, y: 60 })).toEqual({ zoom: 2, x: -100, y: 50 });
  const past = dragPhoto(portrait, start, from, { x: 310, y: 10 }).x;
  expect(past).toBeGreaterThan(200);
  expect(past).toBeLessThan(300);
});

it('glides from one place to another, and says when it is there', () => {
  const to = { zoom: 3, x: 100, y: -50 };
  expect(glidePhoto(FULL_PHOTO, to, 0)).toEqual(FULL_PHOTO);
  const part = glidePhoto(FULL_PHOTO, to, 100);
  expect(part.zoom).toBeGreaterThan(2);
  expect(part.zoom).toBeLessThan(3);
  expect(glidePhoto(FULL_PHOTO, to, 1000)).toBe(to);
});

describe('following the fingers', () => {
  function setUp(stage = portrait) {
    const show = vi.fn<(view: PhotoView, glide: boolean) => void>();
    let gliding: PhotoView | null = null;
    const zoomer = photoZoomer({ stage: () => stage, show, gliding: () => gliding });
    return { zoomer, show, glide: (view: PhotoView | null) => (gliding = view) };
  }

  it('leaves a whole photo alone under one finger', () => {
    const { zoomer, show } = setUp();
    zoomer.follow(1, { x: 0, y: 0 });
    zoomer.follow(1, { x: 80, y: 0 });
    zoomer.release();
    expect(show).not.toHaveBeenCalled();
  });

  it('zooms with two fingers, then drags with the one that stays down', () => {
    const { zoomer } = setUp();
    zoomer.follow(2, { x: 0, y: 0 }, 100);
    zoomer.follow(2, { x: 0, y: 0 }, 300);
    expect(zoomer.view()).toEqual({ zoom: 3, x: 0, y: 0 });
    zoomer.follow(1, { x: 150, y: 0 });
    expect(zoomer.view()).toEqual({ zoom: 3, x: 0, y: 0 });
    zoomer.follow(1, { x: 110, y: 25 });
    expect(zoomer.view()).toEqual({ zoom: 3, x: -40, y: 25 });
  });

  it('springs back when let go below full size, barely above it, or past an edge', () => {
    const { zoomer, show } = setUp();
    for (const spread of [60, 103]) {
      zoomer.follow(2, { x: 0, y: 0 }, 100);
      zoomer.follow(2, { x: 5, y: 5 }, spread);
      expect(zoomer.view()).not.toEqual(FULL_PHOTO);
      zoomer.release();
      expect(show).toHaveBeenLastCalledWith(FULL_PHOTO, true);
    }
    zoomer.follow(2, { x: 0, y: 0 }, 100);
    zoomer.follow(2, { x: 0, y: 0 }, 200);
    zoomer.follow(1, { x: 0, y: 0 });
    zoomer.follow(1, { x: 900, y: 0 });
    zoomer.release();
    expect(show).toHaveBeenLastCalledWith({ zoom: 2, x: 200, y: 0 }, true);
  });

  it('picks a gliding photo up where it is, but only with a pinch', () => {
    const { zoomer, show, glide } = setUp();
    zoomer.doubleTap({ x: 0, y: 0 });
    glide({ zoom: 1.5, x: 0, y: 0 });
    zoomer.follow(1, { x: 0, y: 0 });
    zoomer.follow(1, { x: 50, y: 0 });
    expect(zoomer.view().zoom).toBe(2.5);
    zoomer.follow(2, { x: 0, y: 0 }, 100);
    expect(show).toHaveBeenLastCalledWith({ zoom: 1.5, x: 0, y: 0 }, false);
  });

  it('zooms in on a double tapped spot, then back out', () => {
    const { zoomer, show } = setUp();
    const at = { x: 60, y: -100 };
    zoomer.doubleTap(at);
    expect(zoomer.view().zoom).toBe(2.5);
    expect(under(zoomer.view(), at).x).toBeCloseTo(60);
    expect(under(zoomer.view(), at).y).toBeCloseTo(-100);
    zoomer.doubleTap(at);
    expect(show).toHaveBeenLastCalledWith(FULL_PHOTO, true);
  });

  it('keeps steps from the keyboard within the limits', () => {
    const { zoomer } = setUp();
    zoomer.step(0.5);
    expect(zoomer.view()).toEqual(FULL_PHOTO);
    zoomer.step(100);
    expect(zoomer.view().zoom).toBe(4);
    zoomer.reset();
    expect(zoomer.view()).toEqual(FULL_PHOTO);
  });
});
