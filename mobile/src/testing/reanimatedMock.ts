import { useState } from 'react';
import { View } from 'react-native';

// Reanimated and Worklets run on a native UI runtime that Jest doesn't have (their own Jest mocks
// still start it). These stand-ins keep shared values on the JS thread, work an animated style
// out on each render and call a scheduled function straight away. A test can mock them itself.

export interface SharedValueStandIn<T> {
  value: T;
  get: () => T;
  set: (next: T) => void;
}

export function useSharedValue<T>(initial: T): SharedValueStandIn<T> {
  return useState(() => {
    const box: SharedValueStandIn<T> = {
      value: initial,
      get: () => box.value,
      set: (next) => {
        box.value = next;
      },
    };
    return box;
  })[0];
}

export function useAnimatedStyle<T>(update: () => T): T {
  return update();
}

export function createAnimatedComponent<C>(component: C): C {
  return component;
}

const Animated = { View, createAnimatedComponent };
export default Animated;

export function scheduleOnRN<A extends unknown[]>(fun: (...args: A) => void, ...args: A) {
  fun(...args);
}
