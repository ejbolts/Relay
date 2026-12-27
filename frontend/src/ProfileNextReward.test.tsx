// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { refreshCollection, resetCollectionStore } from './collectionStore';
import { LAST_USER_KEY } from './deviceAccount';
import { replaceOfflineBackend } from './offlineStore';
import { ProfileNextReward } from './ProfileNextReward';
import { addDays, isoLocalDate } from './trainingSummary';
import type { ProfileBorder, ProfileCollection, TrackedWorkout, User } from './types';

const user = { id: 'sample-account', username: 'sample', display_name: 'Sample Lifter' } as User;
const regular = (current: number): ProfileBorder => ({
  key: 'regular',
  name: 'Regular',
  group: 'Consistency',
  rarity: 'rare',
  requirement: 'Log 50 workouts',
  unlocked: false,
  progress: { current, target: 50, unit: 'workouts' },
  needs_sex: false,
  family: 'workouts',
  tier: 2,
});
const firstSteps = { ...regular(43), key: 'first-steps', name: 'First Steps', tier: 1 };
const collection = (...borders: ProfileBorder[]) =>
  ({
    borders: { selected: null, sex: null, borders },
    badges: { pinned: [], badges: [{ key: 'first-pr', earned_on: '2026-11-01' }] },
  }) as unknown as ProfileCollection;
/** Every other day for four weeks. */
const workouts = Array.from({ length: 14 }, (_, index) => ({
  id: `w${index}`,
  workout_date: addDays(isoLocalDate(new Date()), -2 * index),
  duration_minutes: 60,
  is_sample: false,
  movements: [],
})) as unknown as TrackedWorkout[];

let root: Root;
let container: HTMLDivElement;
const opened = vi.fn();
const show = (loaded: TrackedWorkout[] | null = workouts) =>
  act(async () => root.render(<ProfileNextReward user={user} workouts={loaded} onOpen={opened} />));
const keep = (value: ProfileCollection) =>
  act(async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValue(value);
    await refreshCollection();
  });
const text = () => container.textContent?.replaceAll('\u00a0', ' ');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
  const values = new Map<string, unknown>();
  replaceOfflineBackend({
    get: async (key) => values.get(key),
    put: async (key, value) => void values.set(key, value),
    delete: async (keys) => keys.forEach((key) => values.delete(key)),
    clear: async () => values.clear(),
  });
  resetCollectionStore();
  opened.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('names the next reward beside the count and opens the Collection at it', async () => {
  await keep(collection({ ...firstSteps, unlocked: true }, regular(43)));
  await show();
  expect(text()).toContain('Next: Regular');
  expect(text()).toContain('43 / 50 workouts');
  expect(text()).toContain('2 collected');
  const line = container.querySelector('button')!;
  await act(async () => line.click());
  expect(opened).toHaveBeenCalledExactlyOnceWith('regular', line);
});

it('follows a fresh read of the Collection', async () => {
  await keep(collection({ ...firstSteps, unlocked: true }, regular(43)));
  await show();
  await keep(collection({ ...firstSteps, unlocked: true }, regular(44)));
  expect(text()).toContain('44 / 50 workouts');
});

it('starts a new account on First Steps, without counting what it has not got', async () => {
  const none = collection({ ...firstSteps, progress: { current: 0, target: 5, unit: 'workouts' } });
  none.badges.badges = [];
  await keep(none);
  await show([]);
  expect(text()).toContain('Next: First Steps');
  expect(text()).toContain('0 / 5 workouts');
  expect(text()).not.toContain('collected');
});

it('shows the count alone when nothing is within reach', async () => {
  await keep(collection({ ...firstSteps, unlocked: true }, regular(3)));
  await show([]);
  expect(text()).toBe('2 collected');
  expect(container.querySelector('button')).toBeNull();
});

it('says nothing before the Collection and the training are known', async () => {
  await show();
  expect(text()).toBe('');
  await keep(collection({ ...firstSteps, unlocked: true }, regular(43)));
  await show(null);
  expect(text()).toBe('');
});
