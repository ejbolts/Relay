// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import {
  prefetchBodyScreen,
  primeBodyGoalsFromDevice,
  readBodyWeightGoals,
} from './bodyScreenData';
import { rememberUser } from './deviceAccount';
import { TodayScreen } from './TodayScreen';
import { useHomeLayout } from './useHomeLayout';
import type { BodyMeasurement, BodyWeightGoal, User } from './types';
import { UserContext, type UserSession } from './userContext';

const TODAY = '2026-11-20';
const check = (measurement_date: string, weight_kg: number) =>
  ({ id: measurement_date, measurement_date, weight_kg, body_fat_pct: null }) as BodyMeasurement;
const goal = (start_weight_kg: number, target_weight_kg: number) =>
  ({
    id: 'goal',
    start_date: '2026-10-01',
    start_weight_kg,
    target_weight_kg,
    active: true,
  }) as BodyWeightGoal;

function Home({ weights }: { weights: [now: number, monthAgo: number] }) {
  return (
    <TodayScreen
      home={useHomeLayout()}
      data={null}
      workouts={[]}
      measurements={[check(TODAY, weights[0]), check('2026-10-22', weights[1])]}
      personalRecords={[]}
      categoryColors={{} as never}
      workoutStartedAt={null}
      todayBodyweight={null}
      onSaveBodyweight={vi.fn()}
      onStartTemplate={vi.fn()}
      onStartEmpty={vi.fn()}
      onOpenHistory={vi.fn()}
      onOpenProgress={vi.fn()}
      onOpenCardio={vi.fn()}
      onOpenBody={vi.fn()}
      onOpenSettings={vi.fn()}
      dataRevision="r1"
      today={TODAY}
    />
  );
}

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const caption = () =>
  [...host.querySelectorAll('span')].find((item) => /in 30 days$/.test(item.textContent ?? ''))!;

it.each([
  { name: 'a loss with a goal to lose', weights: [84, 86], goals: [goal(88, 82)], green: true },
  { name: 'a loss with a goal to gain', weights: [84, 86], goals: [goal(80, 90)], green: false },
  { name: 'a gain with a goal to gain', weights: [86, 84], goals: [goal(80, 90)], green: true },
  { name: 'a loss without a goal', weights: [84, 86], goals: [], green: false },
])('shows $name in green only when it helps the goal: $green', async (row) => {
  rememberUser({ id: `account-${row.name}`, display_name: 'Lifter' } as User);
  vi.spyOn(api, 'listBodyWeightGoals').mockResolvedValue(row.goals);
  await act(async () => root.render(<Home weights={row.weights as [number, number]} />));
  // The goals Body reads ahead arrive after Home is on screen.
  expect(caption().className).toBe('');
  await act(async () => void (await readBodyWeightGoals('r1')));
  expect(caption().className).toBe(row.green ? 'trend-towards-goal' : '');
});

it.each([
  { sex: 'male' as const, green: false },
  { sex: 'female' as const, green: true },
])('knows a low weight by the sex of the account: $sex', async ({ sex, green }) => {
  const user = { id: `account-light-${sex}`, display_name: 'Lifter', sex } as User;
  rememberUser(user);
  vi.spyOn(api, 'listBodyWeightGoals').mockResolvedValue([goal(60, 52)]);
  await act(async () =>
    root.render(
      <UserContext.Provider value={{ user } as UserSession}>
        <Home weights={[57, 59]} />
      </UserContext.Provider>,
    ),
  );
  await act(async () => void (await readBodyWeightGoals('r1')));
  expect(caption().className).toBe(green ? 'trend-towards-goal' : '');
});

it('has its colour on the first frame when this device has a copy of the goals', async () => {
  rememberUser({ id: 'account-saved-goals', display_name: 'Lifter' } as User);
  vi.spyOn(api.saved, 'bodyWeightGoals').mockResolvedValue([goal(88, 82)]);
  const reads = vi.spyOn(api, 'listBodyWeightGoals').mockResolvedValue([goal(80, 90)]);
  vi.spyOn(api, 'listBodySizes').mockResolvedValue([]);
  await primeBodyGoalsFromDevice();
  await act(async () => root.render(<Home weights={[84, 86]} />));
  expect(caption().className).toBe('trend-towards-goal');
  // Changed on another device since: the server's answer still counts.
  reads.mockClear();
  await act(async () => prefetchBodyScreen('r1'));
  await vi.waitFor(() => expect(caption().className).toBe(''));
  expect(reads).toHaveBeenCalledTimes(1);
});

it('stays grey for an opening without a copy, until Body has read the goals', async () => {
  rememberUser({ id: 'account-no-copy', display_name: 'Lifter' } as User);
  vi.spyOn(api.saved, 'bodyWeightGoals').mockResolvedValue(null);
  const reads = vi.spyOn(api, 'listBodyWeightGoals').mockResolvedValue([goal(88, 82)]);
  vi.spyOn(api, 'listBodySizes').mockResolvedValue([]);
  await primeBodyGoalsFromDevice();
  await act(async () => root.render(<Home weights={[84, 86]} />));
  await act(async () => prefetchBodyScreen('r1'));
  await act(async () => void (await reads.mock.results.at(-1)!.value));
  await act(async () => root.render(<Home weights={[84.1, 86]} />));
  expect(caption().className).toBe('');
  await act(async () => void (await readBodyWeightGoals('r1')));
  expect(caption().className).toBe('trend-towards-goal');
});
