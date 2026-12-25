// @vitest-environment jsdom
import { act, useLayoutEffect, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { remembered } from './rememberedCard';
import { TrainingPreferencesContext, useWeightUnit } from './trainingPreferencesContext';
import type { TrainingPreferences } from './types';
import { localDate } from './utils';

interface CardProps {
  sets: { reps: number }[];
  records?: Map<string, string[]>;
  strip?: ReactNode;
  /** Stands for a prop another change adds later. */
  extra?: unknown;
  onTick?: () => void;
  onDrawn?: () => void;
}

const drawn = vi.fn();
const Card = remembered(function Card({ sets, records, strip, extra, onTick, onDrawn }: CardProps) {
  drawn();
  const unit = useWeightUnit();
  useLayoutEffect(() => onDrawn?.());
  return (
    <div>
      <button onClick={onTick}>{sets.map((set) => set.reps).join('/')}</button>
      <i>{onTick ? 'can tick' : 'read only'}</i>
      <b>{[...(records ?? [])].map(([key, labels]) => key + labels.join()).join()}</b>
      <u>{unit}</u>
      <s>{typeof extra === 'function' ? String(extra()) : JSON.stringify(extra)}</s>
      <time>{localDate()}</time>
      {strip}
    </div>
  );
});
const Strip = ({ partners }: { partners: { name: string; set: number }[] }) => (
  <em>{partners.map(({ name, set }) => `${name} ${set}`).join()}</em>
);

let host: HTMLElement;
let root: Root;
const show = (element: ReactElement) => act(async () => root.render(element));
const text = (selector: string) => host.querySelector(selector)?.textContent;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T23:59:00'));
  drawn.mockClear();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('remembered', () => {
  it('leaves the card alone while everything it shows is the same', async () => {
    const card = () => (
      <Card
        sets={[{ reps: 8 }]}
        records={new Map([['a', ['1RM']]])}
        strip={<Strip partners={[{ name: 'Sam', set: 1 }]} />}
        extra={{ rows: [1, null] }}
        onTick={() => undefined}
      />
    );
    await show(card());
    drawn.mockClear();
    await show(card());
    expect(drawn).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<CardProps>, string, string]>([
    ['a number deep in a list', { sets: [{ reps: 8 }, { reps: 9 }] }, 'button', '8/9'],
    ['a new record', { records: new Map([['a', ['1RM', 'Volume']]]) }, 'b', 'a1RM,Volume'],
    ['a record taken away', { records: new Map() }, 'b', ''],
    ['a partner’s set', { strip: <Strip partners={[{ name: 'Sam', set: 2 }]} /> }, 'em', 'Sam 2'],
    ['a partner leaving', { strip: undefined }, 'em', ''],
    ['a handler that goes away', { onTick: undefined }, 'i', 'read only'],
    ['a prop it knows nothing about', { extra: { held: true } }, 's', '{"held":true}'],
    ['a function that is no handler', { extra: () => 'new' }, 's', 'new'],
  ])('shows %s', async (_name, change, selector, expected) => {
    const props: CardProps = {
      sets: [{ reps: 8 }, { reps: 8 }],
      records: new Map([['a', ['1RM']]]),
      strip: <Strip partners={[{ name: 'Sam', set: 1 }]} />,
      extra: () => 'old',
      onTick: () => undefined,
    };
    await show(<Card {...props} />);
    await show(<Card {...props} {...change} />);
    expect(text(selector) ?? '').toBe(expected);
  });

  it('calls the latest handler without drawing the card again', async () => {
    const [first, latest] = [vi.fn(), vi.fn()];
    await show(<Card sets={[]} onTick={first} />);
    drawn.mockClear();
    await show(<Card sets={[]} onTick={latest} />);
    expect(drawn).not.toHaveBeenCalled();
    host.querySelector('button')!.click();
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledOnce();
  });

  it('has the latest handler ready for the card’s own effects', async () => {
    const [first, latest] = [vi.fn(), vi.fn()];
    await show(<Card sets={[]} onDrawn={first} />);
    first.mockClear();
    await show(<Card sets={[{ reps: 8 }]} onDrawn={latest} />);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledOnce();
  });

  it('follows the weight unit, and the date after midnight', async () => {
    const sets: CardProps['sets'] = [];
    const inUnit = (unit: 'kg' | 'lb') => (
      <TrainingPreferencesContext.Provider
        value={{
          preferences: { preferred_weight_unit: unit } as TrainingPreferences,
          error: null,
          applySaved: () => undefined,
        }}
      >
        <Card sets={sets} />
      </TrainingPreferencesContext.Provider>
    );
    await show(inUnit('kg'));
    await show(inUnit('lb'));
    expect(text('u')).toBe('lb');
    vi.setSystemTime(new Date('2026-12-25T00:01:00'));
    await show(inUnit('lb'));
    expect(text('time')).toBe('2026-12-25');
  });
});
