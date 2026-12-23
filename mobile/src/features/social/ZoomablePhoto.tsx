import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import {
  FULL_PHOTO,
  fitPhoto,
  glidePhoto,
  photoZoomed,
  photoZoomer,
  type PhotoSize,
  type PhotoView,
} from '../../../../frontend/src/photoZoom';
import { ServerImage } from '../../ui/ServerImage';
import { useReduceMotion } from '../settings/devicePreferences';

/**
 * The photo is laid out this much larger than it shows, and scaled back down: iOS reads a picture
 * at the size it is laid out, which would leave it soft once zoomed.
 */
const DETAIL = 3;
/** Values the phone applies itself, without laying the screen out again. */
const NATIVE = { useNativeDriver: true };

interface TouchCount {
  numberOfTouches: number;
}
interface PinchEvent {
  numberOfPointers: number;
  focalX: number;
  focalY: number;
  scale: number;
}
interface PanEvent {
  translationX: number;
  translationY: number;
}

interface ZoomInput {
  width: number;
  height: number;
  reduced: boolean;
}
interface ZoomOutput {
  zoom: Animated.Value;
  x: Animated.Value;
  y: Animated.Value;
  setZoomed: (zoomed: boolean) => void;
  setPinching: (pinching: boolean) => void;
}

/**
 * Passes one photo's gestures to the shared zoom rule and its answers to the photo. The gestures
 * run on the JS thread, like the charts' pinch, so they can call that rule. They write to values
 * the phone applies itself, so nothing renders while fingers move.
 */
function photoGestures({ zoom, x, y, setZoomed, setPinching }: ZoomOutput) {
  let input: ZoomInput = { width: 0, height: 0, reduced: false };
  let natural: PhotoSize | null = null;
  let shown = FULL_PHOTO;
  let frame = 0;
  let pinchActive = false;
  const paint = (view: PhotoView) => {
    shown = view;
    zoom.setValue(view.zoom);
    x.setValue(view.x);
    y.setValue(view.y);
  };
  const stopGlide = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const zoomer = photoZoomer({
    stage: () => ({ area: input, photo: fitPhoto(input, natural) }),
    show: (view, glide) => {
      stopGlide();
      setZoomed(photoZoomed(view));
      if (!glide || input.reduced) {
        paint(view);
        return;
      }
      const from = shown;
      const began = Date.now();
      const step = () => {
        const next = glidePhoto(from, view, Date.now() - began);
        frame = next === view ? 0 : requestAnimationFrame(step);
        paint(next);
      };
      frame = requestAnimationFrame(step);
    },
    gliding: () => (frame ? shown : null),
  });
  const at = (px: number, py: number) => ({ x: px - input.width / 2, y: py - input.height / 2 });
  // With one finger lifted a pinch carries on, following the finger that is left.
  const pinchMoved = (event: PinchEvent) => {
    pinchActive = true;
    zoomer.follow(event.numberOfPointers < 2 ? 1 : 2, at(event.focalX, event.focalY), event.scale);
  };
  const pinchTouches = (event: TouchCount) => setPinching(event.numberOfTouches >= 2);
  const panMoved = (event: PanEvent) => {
    if (!pinchActive) zoomer.follow(1, { x: event.translationX, y: event.translationY });
  };
  return {
    stopGlide,
    setInput(next: ZoomInput) {
      const resized = next.width !== input.width || next.height !== input.height;
      input = next;
      // Turning the phone changes the space the photo has.
      if (resized) zoomer.refit();
    },
    setNatural(size: PhotoSize) {
      natural = size;
    },
    pinch: {
      runOnJS: true,
      // The second finger holds the pages still before either has moved far enough to swipe.
      onTouchesDown: pinchTouches,
      onTouchesUp: pinchTouches,
      onTouchesCancel: () => setPinching(false),
      onActivate: pinchMoved,
      onUpdate: pinchMoved,
      onFinalize: () => {
        setPinching(false);
        if (!pinchActive) return;
        pinchActive = false;
        zoomer.release();
      },
    },
    pan: {
      runOnJS: true,
      onActivate: panMoved,
      onUpdate: panMoved,
      onFinalize: () => {
        if (!pinchActive) zoomer.release();
      },
    },
    doubleTap: {
      runOnJS: true,
      numberOfTaps: 2,
      maxDelay: 300,
      maxDistance: 24,
      onActivate: (event: { x: number; y: number }) => {
        if (!pinchActive) zoomer.doubleTap(at(event.x, event.y));
      },
    },
  };
}

/**
 * A full-screen photo that zooms with a pinch or a double tap, and is dragged about while zoomed.
 * `onHold` says when the photo needs the fingers to itself, so the pages beside it stay still.
 */
export function ZoomablePhoto({
  url,
  placeholderUrl,
  label,
  width,
  height,
  onHold,
  onLoad,
  onError,
}: {
  url: string;
  /** A smaller copy already on the screen behind, drawn until the photo arrives. */
  placeholderUrl?: string;
  label: string;
  width: number;
  height: number;
  onHold: (held: boolean) => void;
  onLoad: () => void;
  onError: () => void;
}) {
  const reduced = useReduceMotion();
  const [zoomed, setZoomed] = useState(false);
  const [pinching, setPinching] = useState(false);
  const [{ gestures, transform }] = useState(() => {
    const zoom = new Animated.Value(1, NATIVE);
    const x = new Animated.Value(0, NATIVE);
    const y = new Animated.Value(0, NATIVE);
    return {
      gestures: photoGestures({ zoom, x, y, setZoomed, setPinching }),
      transform: [{ translateX: x }, { translateY: y }, { scale: Animated.divide(zoom, DETAIL) }],
    };
  });
  useEffect(() => gestures.stopGlide, [gestures]);
  useEffect(
    () => gestures.setInput({ width, height, reduced }),
    [gestures, width, height, reduced],
  );

  const held = zoomed || pinching;
  const holdRef = useRef(onHold);
  useEffect(() => {
    holdRef.current = onHold;
  });
  useEffect(() => {
    holdRef.current(held);
  }, [held]);

  const pinch = usePinchGesture(gestures.pinch);
  // At its full size a one-finger drag is a swipe to the next photo.
  const pan = usePanGesture(
    useMemo(() => ({ ...gestures.pan, enabled: zoomed }), [gestures, zoomed]),
  );
  const doubleTap = useTapGesture(gestures.doubleTap);
  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={[styles.stage, { width, height }]}>
        <Animated.View
          style={[
            styles.photo,
            {
              width: width * DETAIL,
              height: height * DETAIL,
              left: (width * (1 - DETAIL)) / 2,
              top: (height * (1 - DETAIL)) / 2,
            },
            { transform },
          ]}
        >
          <ServerImage
            url={url}
            placeholderUrl={placeholderUrl}
            contentFit="contain"
            style={StyleSheet.absoluteFill}
            accessibilityLabel={label}
            onLoad={(event) => {
              const { width: w, height: h } = event.source;
              gestures.setNatural({ width: w, height: h });
              onLoad();
            }}
            onError={onError}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // A zoomed photo stays within its own page.
  stage: { overflow: 'hidden' },
  photo: { position: 'absolute' },
});
