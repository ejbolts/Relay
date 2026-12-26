import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert, Platform, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { addDays } from '../../../../../frontend/src/trainingSummary';
import { calendarMonths } from '../../../../../frontend/src/calendarRange';
import type {
  Exercise,
  Routine,
  RoutineDay,
  TrainingPreferences,
  TrainingSplit,
} from '../../../../../frontend/src/types';
import { localDate } from '../../../../../frontend/src/utils';
import { DEFAULT_WORKOUT_TYPES } from '../../../../../frontend/src/workoutTypes';
import { apiGet, apiSend } from '../../../data/api';
import { OFFLINE_MESSAGE } from '../../../data/offline';
import { showMenu } from '../../../ui/prompts';
import { showToast } from '../../../ui/Toast';
import { coachHighlight } from '../../guides/GuideCoach';
import {
  activeSetupGuide,
  exitSetupGuide,
  resetSetupGuideForTests,
  setupGuideTicket,
  startSetupGuide,
  updateSetupGuide,
} from '../../guides/setupGuides';
import { nextSessionEpoch } from '../../../session/sessionEpoch';
import { resetTipsForTests, tipsFor } from '../../guides/tips';
import { splitRoutes } from './friendSplits';
import { SplitEditorScreen } from './SplitEditorScreen';
import { expectOfflineUntilOnline } from '../../../testing/offlineScreen';
import { SplitLibraryScreen } from './SplitLibraryScreen';

const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => true,
  // Header buttons render in place, so tests can press them.
  Stack: {
    Screen: ({ options }: { options?: { headerRight?: () => ReactElement } }) =>
      options?.headerRight?.() ?? null,
  },
}));
jest.mock('../../../data/api', () => ({
  ...jest.requireActual<typeof import('../../../data/api')>('../../../data/api'),
  apiGet: jest.fn(),
  apiSend: jest.fn(),
}));
jest.mock('../../../ui/prompts', () => ({ showMenu: jest.fn(), promptText: jest.fn() }));
jest.mock('../../../ui/Toast', () => ({ showToast: jest.fn() }));

const today = localDate();
const type = (id: string) => DEFAULT_WORKOUT_TYPES.find((item) => item.id === id)!;
const bench: Exercise = {
  id: 'bench',
  name: 'Bench press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: null,
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const set = {
  reps: null,
  weight_kg: null,
  duration_seconds: null,
  distance_km: null,
  rest_seconds: null,
  set_type: 'normal' as const,
};
const day = (typeId: string | null, sets = 3): RoutineDay => ({
  workout_type_id: typeId,
  workout_type: typeId ? type(typeId) : null,
  movements: typeId ? [{ exercise_id: 'bench', exercise: bench, sets: Array(sets).fill(set) }] : [],
});
const ppl: Routine = {
  id: 'ppl',
  name: 'Push / Pull / Legs',
  shared: false,
  days: [day('push'), day('pull'), day('lower'), day(null)],
};
const upper: Routine = {
  id: 'ul',
  name: 'Upper day',
  shared: false,
  days: [day('upper'), day(null)],
};
const split: TrainingSplit = {
  name: ppl.name,
  routine_id: 'ppl',
  enabled: true,
  start_date: today,
  progression: 'workouts',
  next_step: 0,
  next_date: today,
  steps: ppl.days.map((item) => ({ workout_type_id: item.workout_type_id })),
};
const preferences: TrainingPreferences = {
  preferred_weight_unit: 'kg',
  week_start: 'monday',
  zone2_goal_minutes: 150,
  weekly_muscle_set_goal: 10,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  mockParams = {};
  const responses: Record<string, unknown> = {
    '/api/routines': [ppl, upper],
    '/api/training-split': split,
    '/api/workout-types': DEFAULT_WORKOUT_TYPES,
    '/api/exercises': [bench],
    '/api/workouts/snapshot': { revision: '1', workouts: [] },
    '/api/training-preferences': preferences,
    '/api/cardio-preferences': { heart_rate_zones: [], goals: [] },
  };
  jest.mocked(apiGet).mockImplementation(async (path: string) => {
    const key = path.split('?')[0];
    if (!(key in responses)) throw new Error(`Unexpected ${path}`);
    return responses[key];
  });
  jest
    .mocked(apiSend)
    .mockImplementation(async (path: string, _method, body) =>
      path.startsWith('/api/routines') && body ? { id: 'saved', ...(body as object) } : split,
    );
});

let client: QueryClient;
afterEach(() => client.clear());

async function show(element: ReactElement) {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>{element}</QueryClientProvider>
    </SafeAreaProvider>,
  );
}

/**
 * Opens the exercise picker for the open day. Its button is off until the exercise list has
 * loaded, and pressing it before that does nothing.
 */
async function pressAddExercise() {
  const button = () => screen.getAllByRole('button', { name: 'Add exercise' })[0];
  await waitFor(() => expect(button()).toBeEnabled(), { timeout: 5000 });
  await fireEvent.press(button());
}

describe('the split library', () => {
  it('leads with the active split and its week, collapses exercises by default, and marks saved templates', async () => {
    await show(<SplitLibraryScreen />);
    expect(
      await screen.findByRole('button', { name: 'Push / Pull / Legs, 4 days, active' }),
    ).toBeTruthy();
    expect(screen.getByText('Next 7 days')).toBeTruthy();
    expect(screen.getByText('Change schedule')).toBeTruthy();
    const toggle = screen.getByRole('button', { name: 'Exercises & sets' });
    expect(toggle).toHaveProp('accessibilityState', { expanded: false });
    expect(screen.queryByText('Bench press')).toBeNull();
    await fireEvent.press(toggle);
    expect(toggle).toHaveProp('accessibilityState', { expanded: true });
    expect(screen.getAllByText('Bench press').length).toBeGreaterThan(0);
    const pplTemplate = screen.getByRole('button', {
      name: 'Push / Pull / Legs template, already in My splits',
    });
    expect(pplTemplate).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Upper / Lower template' }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/split/edit',
      params: { template: 'upper-lower' },
    });
  });

  it("opens at a friend's split just saved, as the web's View my splits", async () => {
    mockParams = { open: upper.id };
    await show(<SplitLibraryScreen />);
    const card = await screen.findByRole('button', {
      name: `${upper.name}, ${upper.days.length} days`,
    });
    expect(card).toHaveProp('accessibilityState', { expanded: true });
    expect(screen.getByRole('button', { name: 'Push / Pull / Legs, 4 days, active' })).toHaveProp(
      'accessibilityState',
      { expanded: false },
    );
  });

  it('says it is offline instead of spinning, then loads once back online', async () => {
    onlineManager.setOnline(false);
    try {
      await show(<SplitLibraryScreen />);
      expect(await screen.findByText(OFFLINE_MESSAGE)).toBeVisible();
      expect(screen.queryByLabelText('Loading splits')).toBeNull();
      expect(apiGet).not.toHaveBeenCalled();
      // Retry while still offline keeps the offline state rather than a spinner.
      await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
      expect(screen.getByText(OFFLINE_MESSAGE)).toBeVisible();
      await act(async () => onlineManager.setOnline(true));
      expect(await screen.findByText('My splits')).toBeVisible();
      expect(screen.queryByText(OFFLINE_MESSAGE)).toBeNull();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('says the split editor is offline instead of spinning, then loads once back online', async () => {
    mockParams = { template: 'ppl' };
    await expectOfflineUntilOnline(
      jest.mocked(apiGet),
      () => show(<SplitEditorScreen />),
      () => expect(screen.getByDisplayValue('Push / Pull / Legs')).toBeTruthy(),
    );
  });

  it('shows the same active split in both preview views', async () => {
    await show(<SplitLibraryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Show two-month calendar' }));
    for (const month of calendarMonths(today, 2)) {
      expect(screen.getByRole('header', { name: month.title })).toBeVisible();
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Show next 7 days' }));
    expect(screen.getByText('Next 7 days')).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Splits guide' }));
    expect(screen.getByRole('header', { name: 'Start from a template' })).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('header', { name: 'Plan your days' })).toBeVisible();
  });

  it('uses another split from the chosen day', async () => {
    await show(<SplitLibraryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Use split' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Starts a day later' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Use this split' }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Using Upper day'));
    expect(apiSend).toHaveBeenCalledWith(`/api/routines/ul/use?on_date=${today}`, 'POST', {
      start_date: addDays(today, 1),
      progression: 'workouts',
    });
  });

  it('deletes a split only after confirming, and not the active one', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await show(<SplitLibraryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Delete Upper day' }));
    expect(screen.queryByRole('button', { name: 'Delete Push / Pull / Legs' })).toBeNull();
    expect(screen.queryByText(/Only you|On profile/)).toBeNull();
    expect(alert.mock.calls[0][0]).toBe('Delete split?');
    expect(apiSend).not.toHaveBeenCalled();
    alert.mock.calls[0][2]!.find((button) => button.style === 'destructive')!.onPress!();
    await waitFor(() => expect(apiSend).toHaveBeenCalledWith('/api/routines/ul', 'DELETE'));
  });
});

describe('the split editor', () => {
  it('starts a new split from a template and saves it into the library', async () => {
    mockParams = { template: 'ppl' };
    await show(<SplitEditorScreen />);
    expect(await screen.findByDisplayValue('Push / Pull / Legs')).toBeTruthy();
    expect(screen.getByText('Cycle · 4 days')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(apiSend).toHaveBeenCalledWith('/api/routines', 'POST', {
      name: 'Push / Pull / Legs',
      shared: false,
      days: [
        expect.objectContaining({ workout_type_id: 'push', movements: [] }),
        expect.objectContaining({ workout_type_id: 'pull' }),
        expect.objectContaining({ workout_type_id: 'lower' }),
        expect.objectContaining({ workout_type_id: null }),
      ],
    });
    expect(showToast).toHaveBeenCalledWith('Split saved.');
  });

  it('saves a split and uses it in one step, saying what it replaces', async () => {
    mockParams = { template: 'ppl' };
    await show(<SplitEditorScreen />);
    const inUse = await screen.findByLabelText('Use this split');
    // The split in use is never replaced unasked.
    expect(screen.queryByText('Starts')).toBeNull();
    await fireEvent(inUse, 'valueChange', true);
    expect(screen.getByText('Replaces Push / Pull / Legs.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(jest.mocked(apiSend).mock.calls[0][2]).toMatchObject({
      schedule: { start_date: today, enabled: true, progression: 'workouts' },
    });
    expect(showToast).toHaveBeenCalledWith('Split saved. Now using Push / Pull / Legs.');
  });

  it('opened from Edit split, reaches the library through All splits', async () => {
    expect(splitRoutes.editActive(split)).toEqual({
      pathname: '/split/edit',
      params: { id: 'ppl', direct: '1' },
    });
    expect(splitRoutes.editActive({ ...split, enabled: false })).toBe('/split');
    mockParams = { id: 'ppl', direct: '1' };
    await show(<SplitEditorScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'All splits' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/split');
    await act(async () => client.clear());

    mockParams = { id: 'ppl' };
    await show(<SplitEditorScreen />);
    expect(await screen.findByDisplayValue('Push / Pull / Legs')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'All splits' })).toBeNull();
  });

  it('edits the active split with its schedule: sets, rep ranges and days', async () => {
    mockParams = { id: 'ppl' };
    await show(<SplitEditorScreen />);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'One more set of Bench press on day 1' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Rep range for Bench press on day 1: Any' }),
    );
    jest
      .mocked(showMenu)
      .mock.calls.at(-1)![1]
      .find((item) => item.label === '8–12')!
      .onPress();
    await fireEvent.press(screen.getByRole('button', { name: 'Add rest day' }));
    expect(screen.getByText('Cycle · 5 days')).toBeTruthy();
    await fireEvent(screen.getByLabelText('Use this split'), 'valueChange', false);
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    const [path, method, body] = jest.mocked(apiSend).mock.calls[0];
    expect([path, method]).toEqual(['/api/routines/ppl', 'PUT']);
    const saved = body as Routine & { schedule: TrainingSplit };
    expect(saved.days).toHaveLength(5);
    expect(saved.days[0].movements[0].sets).toHaveLength(4);
    expect(saved.days[0].movements[0].rep_range).toEqual({ min: 8, max: 12 });
    expect(saved.schedule).toEqual({ start_date: today, enabled: false, progression: 'workouts' });
  });

  it("reorders a day's exercises from their menus, as the logger does", async () => {
    const row: Exercise = { ...bench, id: 'row', name: 'Cable row', category: 'pull' };
    const push = day('push');
    const twoExercises: Routine = {
      ...ppl,
      days: [
        {
          ...push,
          movements: [...push.movements, { exercise_id: 'row', exercise: row, sets: [set] }],
        },
        ...ppl.days.slice(1),
      ],
    };
    const answer = jest.mocked(apiGet).getMockImplementation()!;
    jest
      .mocked(apiGet)
      .mockImplementation(async (path: string) =>
        path.split('?')[0] === '/api/routines' ? [twoExercises, upper] : answer(path),
      );
    mockParams = { id: 'ppl' };
    await show(<SplitEditorScreen />);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Actions for Cable row on day 1' }),
    );
    const labels = () =>
      jest
        .mocked(showMenu)
        .mock.calls.at(-1)![1]
        .map((item) => item.label);
    // The last exercise can only move up.
    expect(labels()).toEqual(['Swap exercise', 'Move up', 'Remove exercise']);
    await act(async () =>
      jest
        .mocked(showMenu)
        .mock.calls.at(-1)![1]
        .find((item) => item.label === 'Move up')!
        .onPress(),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Actions for Cable row on day 1' }));
    expect(labels()).toEqual(['Swap exercise', 'Move down', 'Remove exercise']);
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(apiSend).toHaveBeenCalled());
    const saved = jest.mocked(apiSend).mock.calls[0][2] as Routine;
    expect(saved.days[0].movements.map((item) => item.exercise_id)).toEqual(['row', 'bench']);
  });

  it('picks existing exercises only, as the web routine editor does', async () => {
    mockParams = { id: 'ppl' };
    await show(<SplitEditorScreen />);
    await pressAddExercise();
    const search = await screen.findByLabelText('Search exercises');
    await fireEvent.changeText(search, 'Zercher');
    expect(screen.queryByRole('button', { name: 'Create new exercise' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Create / })).toBeNull();
  });

  it('explains what to fix instead of saving', async () => {
    mockParams = { id: 'ul' };
    await show(<SplitEditorScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Split name'), '  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a split name.');
    await fireEvent.changeText(screen.getByLabelText('Split name'), 'Upper day');
    await fireEvent.press(screen.getByRole('button', { name: 'Day 1 workout type: Upper body' }));
    await act(async () => jest.mocked(showMenu).mock.calls.at(-1)![1][0].onPress());
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Include at least one workout day.');
    expect(apiSend).not.toHaveBeenCalled();
  });

  it('mixes workout types on a day and saves them with it', async () => {
    mockParams = { id: 'ul' };
    await show(<SplitEditorScreen />);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Add a workout type to day 1' }),
    );
    const choices = jest.mocked(showMenu).mock.calls.at(-1)![1];
    // The day's main type isn't offered again.
    expect(choices.map((item) => item.label)).not.toContain('Upper body');
    await act(async () => choices.find((item) => item.label === 'Cardio')!.onPress());
    expect(screen.getByText('Day 1 · Upper body + Cardio')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Day 1 workout type 2: Cardio' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    const [, , body] = jest.mocked(apiSend).mock.calls[0];
    const saved = body as Routine;
    expect(saved.days.map((item) => item.extra_workout_type_ids)).toEqual([['cardio'], []]);
  });

  it('removes an extra workout type from a mixed day', async () => {
    mockParams = { id: 'ul' };
    const mixed = { ...upper, days: [{ ...day('upper'), extra_workout_type_ids: ['cardio'] }] };
    jest.mocked(apiGet).mockImplementation(async (path: string) => {
      const key = path.split('?')[0];
      if (key === '/api/routines') return [ppl, mixed];
      if (key === '/api/training-split') return split;
      if (key === '/api/workout-types') return DEFAULT_WORKOUT_TYPES;
      if (key === '/api/exercises') return [bench];
      if (key === '/api/workouts/snapshot') return { revision: '1', workouts: [] };
      if (key === '/api/training-preferences') return preferences;
      return { heart_rate_zones: [], goals: [] };
    });
    await show(<SplitEditorScreen />);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Day 1 workout type 2: Cardio' }),
    );
    const options = jest.mocked(showMenu).mock.calls.at(-1)![1];
    await act(async () => options.find((item) => item.label === 'Remove from this day')!.onPress());
    expect(screen.getByText('Day 1 · Upper body')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /workout type 2/ })).toBeNull();
  });

  it("opens a muscle's goal and exercises, and highlights them in the split", async () => {
    mockParams = { id: 'ppl' };
    await show(<SplitEditorScreen />);
    const chest = () => screen.getByRole('button', { name: /^Chest: / });
    expect((await screen.findByRole('button', { name: /^Chest: / })).props.accessibilityLabel).toBe(
      'Chest: 15.8 of 10 sets a week, on target',
    );
    await fireEvent.press(chest());
    // A four-day cycle: each day's three bench sets are 5.25 sets a week.
    expect(screen.getByLabelText('15.8 of 10 sets a week')).toBeTruthy();
    expect(screen.getByText('On target')).toBeTruthy();
    expect(screen.getAllByLabelText(/^Bench press, day \d · .+, 5\.3 sets a week$/)).toHaveLength(
      3,
    );
    expect(screen.getByLabelText('Bench press, day 3 · Lower body, 5.3 sets a week')).toBeTruthy();

    // Its steppers change the split, and the chart follows.
    await fireEvent.press(
      screen.getByRole('button', { name: 'One more set of Bench press on day 2' }),
    );
    expect(screen.getByLabelText(/^Bench press, day 2 · .+, 7 sets a week$/)).toBeTruthy();
    expect(chest().props.accessibilityLabel).toBe('Chest: 17.5 of 10 sets a week, on target');

    // Show in split closes it, marks the days and highlights the exercise on the open day.
    await fireEvent.press(screen.getByRole('button', { name: 'Show in split' }));
    expect(screen.queryByText('On target')).toBeNull();
    expect(screen.getAllByText('+3 sets')).toHaveLength(2);
    expect(screen.getByText('+4 sets')).toBeTruthy();
    expect(highlighted('Bench press')).toBe(true);

    // Closing it clears the highlight.
    await fireEvent.press(chest());
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('+3 sets')).toBeNull();
    expect(highlighted('Bench press')).toBe(false);
  });
});

/** Whether a planned exercise has the accent edge that marks it as training the chosen row. */
function highlighted(name: string) {
  let node: ReturnType<typeof screen.getByText> | null = screen.getByText(name);
  while (node) {
    if (StyleSheet.flatten(node.props.style)?.borderLeftWidth === 3) return true;
    node = node.parent;
  }
  return false;
}

describe('the splits setup guide', () => {
  const withoutActiveSplit = () => {
    const answer = jest.mocked(apiGet).getMockImplementation()!;
    jest
      .mocked(apiGet)
      .mockImplementation(async (path: string) =>
        path.startsWith('/api/training-split') ? { ...split, enabled: false } : answer(path),
      );
  };
  const chooseReps = () =>
    jest
      .mocked(showMenu)
      .mock.calls.at(-1)![1]
      .find((item) => item.label === '8–12')!
      .onPress();
  beforeEach(() => {
    resetSetupGuideForTests();
    resetTipsForTests();
  });

  it('opens on the templates without an active split, and on Edit split with one', async () => {
    startSetupGuide('split', 'u1', []);
    await show(<SplitLibraryScreen />);
    expect(await screen.findByText('Open your split')).toBeTruthy();
    // The active split already plans exercises, so the guide skips planning days.
    expect(screen.getByText('Setup guide · 1 of 3')).toBeTruthy();
    expect(coachHighlight()).toBe('split.edit');
    await act(async () => client.clear());

    withoutActiveSplit();
    await show(<SplitLibraryScreen />);
    expect(await screen.findByText('Start from a template')).toBeTruthy();
    expect(screen.getByText('Setup guide · 1 of 4')).toBeTruthy();
    expect(coachHighlight()).toBe('split.templates');
  });

  it('builds a split from a template, saves it for later, then makes it active', async () => {
    withoutActiveSplit();
    const created: Routine = {
      id: 'created',
      name: 'Upper / Lower',
      shared: false,
      days: [day('upper', 3), day('lower', 0), day(null)],
    };
    startSetupGuide('split', 'u1', []);
    await show(<SplitLibraryScreen />);
    expect(await screen.findByText('Start from a template')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Upper / Lower template' }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/split/edit',
      params: { template: 'upper-lower' },
    });
    await act(async () => client.clear());

    mockParams = { template: 'upper-lower' };
    await show(<SplitEditorScreen />);
    expect(await screen.findByText('Plan your days')).toBeTruthy();
    expect(screen.getByText('Setup guide · 2 of 4')).toBeTruthy();
    expect(coachHighlight()).toBe('split.days');
    // Next waits until a day plans an exercise.
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await pressAddExercise();
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'Bench press' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add 1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Give an exercise a rep range')).toBeTruthy();
    expect(coachHighlight()).toBe('split.reps');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Rep range for Bench press on day 1: Any' }),
    );
    await act(async () => chooseReps());
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Save and start')).toBeTruthy();
    // Switched off, saving keeps it for later.
    await fireEvent(screen.getByLabelText('Use this split'), 'valueChange', false);
    expect(screen.getByText('Tap Save. Then you’ll make it the split you use.')).toBeTruthy();
    expect(coachHighlight()).toBe('split.save');
    jest.mocked(apiSend).mockImplementationOnce(async (_path, _method, body) => ({
      ...(body as object),
      id: 'created',
    }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    const [path, method, body] = jest.mocked(apiSend).mock.calls[0];
    expect([path, method]).toEqual(['/api/routines', 'POST']);
    expect((body as Routine).days[0].movements[0].rep_range).toEqual({ min: 8, max: 12 });
    // The new split still needs starting, so the guide moves on to Use split for the returned id.
    expect(activeSetupGuide()?.useRoutineId).toBe('created');
    await act(async () => client.clear());

    const answer = jest.mocked(apiGet).getMockImplementation()!;
    jest
      .mocked(apiGet)
      .mockImplementation(async (path: string) =>
        path.split('?')[0] === '/api/routines' ? [created, ppl, upper] : answer(path),
      );
    jest.mocked(apiSend).mockClear();
    await show(<SplitLibraryScreen />);
    expect(await screen.findByText('Make it your split')).toBeTruthy();
    expect(screen.getByText('Setup guide · 5 of 6')).toBeTruthy();
    expect(coachHighlight()).toBe('split.use');
    await fireEvent.press(
      within(screen.getByLabelText('Upper / Lower')).getByRole('button', { name: 'Use split' }),
    );
    expect(await screen.findByText('Pick a start date')).toBeTruthy();
    expect(screen.getByText('Setup guide · 6 of 6')).toBeTruthy();
    expect(coachHighlight()).toBe('split.confirm');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this split' }));
    await waitFor(() => expect(activeSetupGuide()).toBeNull());
    expect(jest.mocked(apiSend).mock.calls[0][0]).toMatch(/^\/api\/routines\/created\/use\?/);
    expect(tipsFor('u1').get().seen).toMatchObject({ split: 'learned', repRange: 'learned' });
  });

  it('adds a rep range to a saved split, and saving starts it and finishes the guide', async () => {
    withoutActiveSplit();
    startSetupGuide('split', 'u1', []);
    mockParams = { id: 'ul' };
    await show(<SplitEditorScreen />);
    expect(await screen.findByText('Plan your days')).toBeTruthy();
    expect(screen.getByText('Setup guide · 2 of 4')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Rep range for Bench press on day 1: Any' }),
    );
    await act(async () => chooseReps());
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(jest.mocked(apiSend).mock.calls[0].slice(0, 2)).toEqual(['/api/routines/ul', 'PUT']);
    expect(jest.mocked(apiSend).mock.calls[0][2]).toMatchObject({ schedule: { enabled: true } });
    expect(activeSetupGuide()).toBeNull();
  });

  it('a late split save moves on only its own guide, in this session or another account', async () => {
    withoutActiveSplit();
    for (const replace of ['same session', 'other account'] as const) {
      resetSetupGuideForTests();
      let answer!: (value: unknown) => void;
      jest.mocked(apiSend).mockReturnValueOnce(new Promise((done) => (answer = done)) as never);
      startSetupGuide('split', 'u1', []);
      mockParams = { id: 'ul' };
      await show(<SplitEditorScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Next' }));
      await fireEvent.press(
        screen.getByRole('button', { name: 'Rep range for Bench press on day 1: Any' }),
      );
      await act(async () => chooseReps());
      await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
      if (replace === 'other account') nextSessionEpoch();
      else exitSetupGuide('split');
      startSetupGuide('split', replace === 'other account' ? 'u2' : 'u1', []);
      const replacement = activeSetupGuide();
      await act(async () => answer({ ...upper }));
      await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
      expect(activeSetupGuide()).toBe(replacement);
      expect(activeSetupGuide()?.useRoutineId).toBeUndefined();
      await act(async () => client.clear());
      mockRouter.back.mockClear();
    }
  });

  it('a late Use split finishes only its own guide, in this session or another account', async () => {
    withoutActiveSplit();
    for (const replace of ['same session', 'other account'] as const) {
      resetSetupGuideForTests();
      resetTipsForTests();
      let answer!: (value: unknown) => void;
      jest.mocked(apiSend).mockReturnValueOnce(new Promise((done) => (answer = done)) as never);
      startSetupGuide('split', 'u1', []);
      updateSetupGuide(setupGuideTicket('split'), { useRoutineId: 'ul' });
      await show(<SplitLibraryScreen />);
      await fireEvent.press(
        within(await screen.findByLabelText('Upper day')).getByRole('button', {
          name: 'Use split',
        }),
      );
      await fireEvent.press(await screen.findByRole('button', { name: 'Use this split' }));
      if (replace === 'other account') nextSessionEpoch();
      else exitSetupGuide('split');
      startSetupGuide('split', replace === 'other account' ? 'u2' : 'u1', []);
      const replacement = activeSetupGuide();
      await act(async () => answer(split));
      expect(activeSetupGuide()).toBe(replacement);
      expect(tipsFor('u1').get().seen.split).toBeUndefined();
      expect(tipsFor('u2').get().seen.split).toBeUndefined();
      await act(async () => client.clear());
    }
  });

  it('adds a rep range to the active split, and saving it finishes the guide', async () => {
    startSetupGuide('split', 'u1', []);
    mockParams = { id: 'ppl' };
    await show(<SplitEditorScreen />);
    expect(await screen.findByText('Give an exercise a rep range')).toBeTruthy();
    expect(screen.getByText('Setup guide · 2 of 3')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Rep range for Bench press on day 1: Any' }),
    );
    await act(async () => chooseReps());
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(
      screen.getByText('Tap Save. Your next workout shows the target as you log.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Give an exercise a rep range')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save split' }));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(activeSetupGuide()).toBeNull();
    expect(tipsFor('u1').get().seen).toMatchObject({ split: 'learned', repRange: 'learned' });
  });

  it('shows no coaching outside a guide, and Skip guide leaves it without marking it', async () => {
    mockParams = { id: 'ppl' };
    await show(<SplitEditorScreen />);
    expect(await screen.findByDisplayValue('Push / Pull / Legs')).toBeTruthy();
    expect(screen.queryByText(/Setup guide/)).toBeNull();
    await act(async () => client.clear());

    startSetupGuide('split', 'u1', []);
    await show(<SplitLibraryScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Skip guide' }));
    expect(activeSetupGuide()).toBeNull();
    expect(screen.queryByText(/Setup guide/)).toBeNull();
    expect(tipsFor('u1').get().seen.split).toBeUndefined();
  });
});
