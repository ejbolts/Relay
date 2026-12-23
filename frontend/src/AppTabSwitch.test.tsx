// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './api';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';
import type { BodyCompositionScreen } from './BodyCompositionScreen';
import type { DashboardData, User } from './types';
import { UserContext } from './userContext';

vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));
/** Body stands in for every main screen: it reports its renders and what it was given. */
const body = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock('./BodyCompositionScreen', () => ({
  BodyCompositionScreen: (props: Parameters<typeof BodyCompositionScreen>[0]) => {
    body.render(props);
    return <p>Body screen</p>;
  },
}));

const user: User = {
  id: 'member-1',
  username: 'member',
  display_name: 'Sample Member',
  is_admin: false,
  can_upload_videos: false,
  created_at: '2026-10-29T10:00:00Z',
};
let root: Root;
let host: HTMLDivElement;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 404 })),
  );
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '#dashboard');
  vi.spyOn(api.trainingBlocks, 'get').mockResolvedValue({ blocks: [] });
  vi.spyOn(api, 'workoutRevision').mockResolvedValue({ revision: 'rev-1' });
  vi.spyOn(api, 'dashboard').mockResolvedValue({
    recommendation: null,
    heatmap: [],
  } as unknown as DashboardData);
  vi.spyOn(api, 'listExercises').mockResolvedValue([]);
  vi.spyOn(api, 'listWorkouts').mockResolvedValue([]);
  vi.spyOn(api, 'listBodyMeasurements').mockResolvedValue([]);
  vi.spyOn(api, 'listPersonalRecords').mockResolvedValue([]);
  vi.spyOn(api, 'savedStartupData').mockResolvedValue(null);
  vi.spyOn(api, 'rememberStartupData').mockResolvedValue(undefined);
  vi.spyOn(api, 'exerciseLibrary').mockResolvedValue([]);
  vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <UserContext.Provider
        value={{ user, updateUser: vi.fn(), signOut: vi.fn(), accountDeleted: vi.fn() }}
      >
        <App />
      </UserContext.Provider>,
    ),
  );
  for (const name of ['Body', 'Training', 'Social', 'Home']) await openTab(name);
  body.render.mockClear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openTab(name: string) {
  const tab = [...host.querySelectorAll<HTMLButtonElement>('.app-tab')].find(
    (item) => item.textContent === name,
  )!;
  await act(async () => tab.click());
}

it('renders a screen once as it opens, once as it closes, and not while it stays hidden', async () => {
  await openTab('Body');
  expect(body.render).toHaveBeenCalledOnce();

  body.render.mockClear();
  await openTab('Training');
  expect(body.render).toHaveBeenCalledOnce();

  body.render.mockClear();
  await openTab('Social');
  await openTab('Home');
  await openTab('Training');
  expect(body.render).not.toHaveBeenCalled();
});

it('still gives a hidden screen new data', async () => {
  vi.mocked(api.listBodyMeasurements).mockResolvedValue([
    {
      id: 'check-in',
      measurement_date: '2026-10-28',
      weight_kg: 80,
      body_fat_pct: null,
      notes: null,
    } as never,
  ]);
  vi.mocked(api.workoutRevision).mockResolvedValue({ revision: 'rev-2' });
  await act(async () => {
    window.dispatchEvent(new Event('training-blocks-updated'));
  });
  expect(body.render.mock.lastCall![0].measurements).toHaveLength(1);
});
