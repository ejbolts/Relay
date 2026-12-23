import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { sameScreen } from './sameScreen';

const Card = () => null;
const Other = () => null;
const workouts = [{ id: 'one' }];
const screen = (props: Record<string, unknown> = {}) =>
  createElement(Card, {
    workouts,
    pending: { workouts: false },
    onOpen: () => undefined,
    action: createElement('button', { onClick: () => undefined }, 'Open'),
    ...props,
  } as object);

describe('sameScreen', () => {
  it('ignores new handlers, wherever they sit', () => {
    expect(sameScreen(screen(), screen())).toBe(true);
    expect(sameScreen({ edit: () => 1, saving: false }, { edit: () => 2, saving: false })).toBe(
      true,
    );
  });

  it('sees changed data, at the top and inside objects and elements', () => {
    expect(sameScreen(screen(), screen({ active: false }))).toBe(false);
    expect(sameScreen(screen(), screen({ workouts: [...workouts] }))).toBe(false);
    expect(sameScreen(screen(), screen({ pending: { workouts: true } }))).toBe(false);
    expect(sameScreen(screen(), screen({ action: createElement('button', {}, 'Close') }))).toBe(
      false,
    );
    expect(sameScreen(screen(), screen({ action: undefined }))).toBe(false);
  });

  it('sees a handler appear or go, another screen and another key', () => {
    expect(sameScreen(screen(), screen({ onOpen: undefined }))).toBe(false);
    expect(sameScreen(createElement(Card), createElement(Other))).toBe(false);
    expect(sameScreen(createElement(Card, { key: 'a' }), createElement(Card, { key: 'b' }))).toBe(
      false,
    );
  });

  it('counts anything it cannot compare as changed', () => {
    expect(sameScreen(new Map(), new Map())).toBe(false);
    expect(sameScreen(null, {})).toBe(false);
    let deep: object = {};
    let copy: object = {};
    for (let level = 0; level < 20; level += 1) [deep, copy] = [{ deep }, { deep: copy }];
    expect(sameScreen(deep, copy)).toBe(false);
  });
});
