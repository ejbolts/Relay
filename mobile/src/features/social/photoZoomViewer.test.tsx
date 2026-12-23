import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { PhotoViewer } from './PhotoViewer';

interface Gesture {
  enabled?: boolean;
  onTouchesDown?: (event: { numberOfTouches: number }) => void;
  onActivate?: (event: object) => void;
  onUpdate?: (event: object) => void;
  onFinalize?: () => void;
}
interface PhotoGestures {
  pinch: Gesture;
  pan: Gesture;
  tap: Gesture;
}
/** The gestures each page last rendered with, first page first. */
let mockPages: PhotoGestures[] = [];

jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useId } = jest.requireActual<typeof import('react')>('react');
  const ids: string[] = [];
  return {
    GestureHandlerRootView: View,
    GestureDetector: ({ gesture, children }: { gesture: PhotoGestures; children: ReactNode }) => {
      const id = useId();
      if (!mockPages.length) ids.length = 0;
      if (!ids.includes(id)) ids.push(id);
      mockPages[ids.indexOf(id)] = gesture;
      return children;
    },
    usePinchGesture: (config: Gesture) => config,
    usePanGesture: (config: Gesture) => config,
    useTapGesture: (config: Gesture) => config,
    useSimultaneousGestures: (pinch: Gesture, pan: Gesture, tap: Gesture) => ({ pinch, pan, tap }),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../data/authorisedImage', () => ({
  useAuthorisedImageSource: (url: string) => ({
    source: { uri: `data:${url}` },
    unavailable: false,
    shared: false,
  }),
  useAuthorisedImage: () => null,
}));

// Jest's screen is 750 × 1334; the viewer's bar takes 52 of it.
const MIDDLE = { x: 375, y: 641 };

beforeEach(() => {
  mockPages = [];
  // Photos jump to their place, so each step can be read straight away.
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());

/** The viewer on your own workout: Remove takes the photo away, and the rest stay open. */
function Viewer({ count, onClose }: { count: number; onClose: () => void }) {
  const [photos, setPhotos] = useState(() =>
    Array.from({ length: count }, (_, n) => ({
      id: `p${n}`,
      url: `/full/${n}`,
      label: `Photo ${n + 1}`,
    })),
  );
  return (
    <PhotoViewer
      photos={photos}
      title={(index) => `${index + 1} of ${count}`}
      onClose={onClose}
      onRemove={(removed) => setPhotos((all) => all.filter((photo) => photo.id !== removed.id))}
    />
  );
}

async function open(count = 2) {
  const onClose = jest.fn();
  await render(<Viewer count={count} onClose={onClose} />);
  await act(async () => undefined);
  for (let n = 1; n <= count; n += 1)
    await fireEvent(screen.getByLabelText(`Photo ${n}`), 'load', {
      nativeEvent: { source: { width: 750, height: 1282 } },
    });
  return onClose;
}

/** Where the photo is, with the larger size it is laid out at taken back out. */
function placed(label = 'Photo 1') {
  // The layer around the photo moves; the photo itself fills it.
  const layer = screen.getByLabelText(label).parent!;
  const transform = StyleSheet.flatten(layer.props.style).transform as [
    { translateX: number },
    { translateY: number },
    { scale: number },
  ];
  return [transform[2].scale * 3, transform[0].translateX, transform[1].translateY].map((value) =>
    Math.round(value),
  );
}
const swipes = () => screen.getByTestId('photo-pages').props.scrollEnabled;
const pinch = (scale: number, x: number, y: number, numberOfPointers = 2) => ({
  scale,
  focalX: x,
  focalY: y,
  numberOfPointers,
});

async function pinchTo(scale: number) {
  await act(async () => {
    mockPages[0].pinch.onTouchesDown?.({ numberOfTouches: 2 });
    mockPages[0].pinch.onActivate?.(pinch(1, MIDDLE.x, MIDDLE.y));
    mockPages[0].pinch.onUpdate?.(pinch(scale, MIDDLE.x, MIDDLE.y));
  });
}
const lift = () => act(async () => mockPages[0].pinch.onFinalize?.());

test('a pinch zooms the photo and stops the pages until it is whole again', async () => {
  await open();
  expect(swipes()).toBe(true);
  expect(mockPages[0].pan.enabled).toBe(false);
  await pinchTo(2);
  expect(swipes()).toBe(false);
  await lift();
  expect(placed()).toEqual([2, 0, 0]);
  expect(placed('Photo 2')).toEqual([1, 0, 0]);
  expect(swipes()).toBe(false);
  expect(mockPages[0].pan.enabled).toBe(true);
  await pinchTo(0.4);
  await lift();
  expect(placed()).toEqual([1, 0, 0]);
  expect(swipes()).toBe(true);
});

test('two fingers alone hold the pages, and letting go frees them', async () => {
  await open();
  await act(async () => mockPages[0].pinch.onTouchesDown?.({ numberOfTouches: 2 }));
  expect(swipes()).toBe(false);
  await lift();
  expect(swipes()).toBe(true);
});

test('one finger drags a zoomed photo as far as its edge', async () => {
  await open();
  await pinchTo(2);
  await lift();
  await act(async () => {
    mockPages[0].pan.onActivate?.({ translationX: 10, translationY: 0 });
    mockPages[0].pan.onUpdate?.({ translationX: -90, translationY: 50 });
    mockPages[0].pan.onFinalize?.();
  });
  // Turning the pinch's flag on and off again re-renders, which shows the values as they are.
  await act(async () => mockPages[0].pinch.onTouchesDown?.({ numberOfTouches: 2 }));
  expect(placed()).toEqual([2, -100, 50]);
  await act(async () => {
    mockPages[0].pan.onActivate?.({ translationX: 0, translationY: 0 });
    mockPages[0].pan.onUpdate?.({ translationX: 2000, translationY: 0 });
    mockPages[0].pan.onFinalize?.();
  });
  await lift();
  expect(placed()).toEqual([2, 375, 50]);
});

test('a double tap zooms in on that spot and a second one returns; closing still works', async () => {
  const onClose = await open(1);
  await act(async () => mockPages[0].tap.onActivate?.({ x: MIDDLE.x + 100, y: MIDDLE.y }));
  expect(placed()).toEqual([3, -150, 0]);
  await act(async () => mockPages[0].tap.onActivate?.({ x: 10, y: 10 }));
  expect(placed()).toEqual([1, 0, 0]);
  await fireEvent.press(screen.getByLabelText('Close'));
  expect(onClose).toHaveBeenCalled();
});

test('removing a zoomed photo leaves the others free to swipe', async () => {
  await open(3);
  await pinchTo(2);
  await lift();
  expect(swipes()).toBe(false);
  await fireEvent.press(screen.getByLabelText('Remove photo'));
  expect(screen.queryByLabelText('Photo 1')).toBeNull();
  expect(screen.getByLabelText('Photo 2')).toBeTruthy();
  expect(swipes()).toBe(true);
});
