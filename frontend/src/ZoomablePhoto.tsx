import { useEffect, useRef, type CSSProperties } from 'react';
import { motionReduced } from './motion';
import {
  FULL_PHOTO,
  fitPhoto,
  glidePhoto,
  photoZoomed,
  photoZoomer,
  type PhotoPoint,
  type PhotoView,
} from './photoZoom';
import './profilePhotoViewer.css';

const DOUBLE_TAP_MS = 300;
/** A finger that moves further than this between taps, or during one, isn't tapping. */
const TAP_SLOP_PX = 24;
const KEY_ZOOM_STEP = 1.5;
/** A trackpad pinch is over once its steps stop for this long. */
const WHEEL_END_MS = 200;

/** Safari's own pinch event, which a Mac's trackpad sends instead of a wheel. */
type SafariGestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };

/**
 * A full-screen viewer's photo, fitted to the space around it. Pinch, double tap, ctrl and the
 * wheel, or + − 0 zoom it; dragging looks around while zoomed. It fills its nearest positioned
 * parent and takes that parent's padding as the photo's margins.
 */
export function ZoomablePhoto({
  src,
  alt,
  width,
  height,
  style,
  onError,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  /** Such as a smaller copy to show behind the photo until it arrives. */
  style?: CSSProperties;
  onError: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const reset = useRef<() => void>(() => undefined);

  useEffect(() => {
    const stage = stageRef.current;
    const image = imageRef.current;
    if (!stage || !image) return;
    const fingers = new Map<number, PhotoPoint>();
    let shown = FULL_PHOTO;
    let frame = 0;
    /** The finger that may turn out to be tapping, and the tap before it. */
    let press: { point: PhotoPoint; time: number } | null = null;
    let tap: { point: PhotoPoint; time: number } | null = null;
    let usingMouse = false;

    // Written straight to the photo, so following a finger never waits for a render. Its own layer
    // keeps it smooth while it moves; at rest the browser draws it again at full sharpness.
    const paint = (view: PhotoView, moving: boolean) => {
      shown = view;
      image.style.willChange = moving ? 'transform' : '';
      image.style.transform =
        view.zoom === 1 && !view.x && !view.y
          ? ''
          : `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
    };
    const stopGlide = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const zoomer = photoZoomer({
      stage: () => {
        const box = { width: image.offsetWidth, height: image.offsetHeight };
        return {
          area: { width: stage.clientWidth, height: stage.clientHeight },
          photo: fitPhoto(box, { width: image.naturalWidth, height: image.naturalHeight }),
          middle: {
            x: stage.clientWidth / 2 - image.offsetLeft - box.width / 2,
            y: stage.clientHeight / 2 - image.offsetTop - box.height / 2,
          },
        };
      },
      show: (view, glide) => {
        stopGlide();
        stage.toggleAttribute('data-zoomed', photoZoomed(view));
        if (!glide || motionReduced()) {
          paint(view, fingers.size > 0);
          return;
        }
        const from = shown;
        let began: number | null = null;
        const step = (now: number) => {
          began ??= now;
          const next = glidePhoto(from, view, now - began);
          frame = next === view ? 0 : requestAnimationFrame(step);
          paint(next, next !== view || fingers.size > 0);
        };
        frame = requestAnimationFrame(step);
      },
      gliding: () => (frame ? shown : null),
    });

    const point = (event: { clientX: number; clientY: number }): PhotoPoint => {
      const rect = stage.getBoundingClientRect();
      return {
        x: event.clientX - rect.left - image.offsetLeft - image.offsetWidth / 2,
        y: event.clientY - rect.top - image.offsetTop - image.offsetHeight / 2,
      };
    };
    const follow = () => {
      const [first, second] = [...fingers.values()];
      if (!first) zoomer.release();
      else if (!second) zoomer.follow(1, first);
      else
        zoomer.follow(
          2,
          { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
          Math.hypot(second.x - first.x, second.y - first.y),
        );
    };
    const near = (a: PhotoPoint, b: PhotoPoint) => Math.hypot(a.x - b.x, a.y - b.y) <= TAP_SLOP_PX;

    const onPointerDown = (event: PointerEvent) => {
      usingMouse = event.pointerType === 'mouse';
      if ((usingMouse && event.button !== 0) || fingers.size >= 2) return;
      stage.setPointerCapture?.(event.pointerId);
      const at = point(event);
      fingers.set(event.pointerId, at);
      press = fingers.size === 1 ? { point: at, time: event.timeStamp } : null;
      if (!press) tap = null;
      follow();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!fingers.has(event.pointerId)) return;
      const at = point(event);
      fingers.set(event.pointerId, at);
      if (press && !near(press.point, at)) press = null;
      follow();
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId)) return;
      follow();
      if (!fingers.size && !frame) image.style.willChange = '';
      const ended = press;
      press = null;
      // A mouse has its own double click, at the speed set on the computer.
      if (usingMouse || event.type !== 'pointerup') return;
      if (!ended || event.timeStamp - ended.time > DOUBLE_TAP_MS) {
        tap = null;
      } else if (tap && ended.time - tap.time <= DOUBLE_TAP_MS && near(tap.point, ended.point)) {
        tap = null;
        zoomer.doubleTap(ended.point);
      } else {
        tap = { point: ended.point, time: event.timeStamp };
      }
    };
    const onDoubleClick = (event: MouseEvent) => {
      if (usingMouse) zoomer.doubleTap(point(event));
    };
    // Trackpads report a pinch as wheel events with ctrlKey set, and no end to it.
    let wheelSpread = 1;
    let wheelTimer: number | undefined;
    const endWheel = () => {
      window.clearTimeout(wheelTimer);
      wheelTimer = undefined;
      wheelSpread = 1;
      if (!fingers.size) zoomer.release();
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      // A mouse wheel's notch is far larger than a trackpad's step.
      const step = Math.max(-30, Math.min(30, event.deltaY * (event.deltaMode ? 16 : 1)));
      if (fingers.size) return;
      const at = point(event);
      if (wheelTimer === undefined) zoomer.follow(2, at, wheelSpread);
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(endWheel, WHEEL_END_MS);
      wheelSpread *= Math.exp(-step / 100);
      zoomer.follow(2, at, wheelSpread);
    };
    // Safari would zoom or scroll the page as well.
    const onTouchMove = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
    };
    const onGesture = (event: Event) => {
      event.preventDefault();
      if (fingers.size) return;
      const gesture = event as SafariGestureEvent;
      if (event.type === 'gestureend') zoomer.release();
      else zoomer.follow(2, point(gesture), gesture.scale);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '+' || event.key === '=') zoomer.step(KEY_ZOOM_STEP);
      else if (event.key === '-') zoomer.step(1 / KEY_ZOOM_STEP);
      else if (event.key === '0') zoomer.reset(true);
      else return;
      event.preventDefault();
    };

    reset.current = () => zoomer.reset();
    const dialog = stage.closest('dialog');
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerEnd);
    stage.addEventListener('pointercancel', onPointerEnd);
    stage.addEventListener('dblclick', onDoubleClick);
    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('gesturestart', onGesture);
    stage.addEventListener('gesturechange', onGesture);
    stage.addEventListener('gestureend', onGesture);
    dialog?.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', zoomer.refit);
    return () => {
      stopGlide();
      window.clearTimeout(wheelTimer);
      dialog?.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', zoomer.refit);
    };
  }, []);

  // Another photo in the same viewer starts whole again.
  useEffect(() => reset.current(), [src]);

  return (
    <div className="zoomable-photo" ref={stageRef}>
      <img
        ref={imageRef}
        src={src}
        width={width}
        height={height}
        style={style}
        alt={alt}
        draggable={false}
        // The previous photo stays until this one arrives, and may have been zoomed meanwhile.
        onLoad={() => reset.current()}
        onError={onError}
      />
    </div>
  );
}
