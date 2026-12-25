// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { ApiError, api } from './api';
import { ToastProvider } from './Toast';
import { TRAIN_ERRORS, type TrainSession } from './trainTogether';
import { installTrainInviteHashCapture, openTrainInvite } from './trainTogetherInvite';
import type { DashboardData, Exercise, TrackedWorkout, User } from './types';
import { UserContext, type UserSession } from './userContext';
import { writeActiveWorkoutDraft } from './workoutDraft';
import { createWorkoutSet } from './workoutSets';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

vi.mock('./workoutCache', () => ({
  readDashboardCache: vi.fn().mockResolvedValue(null),
  writeDashboardCache: vi.fn().mockResolvedValue(undefined),
  readWorkoutCache: vi.fn().mockResolvedValue(null),
  writeWorkoutCache: vi.fn().mockResolvedValue(undefined),
  clearWorkoutCache: vi.fn().mockResolvedValue(undefined),
}));

const USER: User = {
  id: 'u-alex',
  username: 'alex',
  display_name: 'Alex Sample',
  is_admin: false,
  can_upload_videos: true,
  created_at: '2026-10-29T10:00:00Z',
};

const BENCH: Exercise = {
  id: 'ex-bench',
  name: 'Bench Press',
  kind: 'strength',
  category: 'push',
  muscle_group: 'Chest',
  equipment: 'Barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};

const SAVED: TrackedWorkout = {
  id: 'saved-workout',
  name: 'Saved push',
  workout_date: '2026-11-20',
  category: 'push',
  notes: null,
  duration_minutes: 45,
  start_time: null,
  end_time: null,
  is_sample: true,
  revision: 3,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
  movements: [
    {
      id: 'saved-movement',
      order_index: 0,
      exercise: BENCH,
      notes: null,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets: [
        {
          ...createWorkoutSet('strength'),
          id: 'saved-set',
          order_index: 0,
          reps: 8,
          weight_kg: 80,
          incline_percent: null,
          speed_kph: null,
          bodyweight_kg: null,
          percentile: null,
          warmup: false,
          set_type: 'normal',
          failed: false,
          target_reps: null,
          completed: true,
        },
      ],
    },
  ],
};

function session(): TrainSession {
  const now = Date.now();
  const member = (id: string, name: string, self: boolean, ago: number) => ({
    user_id: id,
    username: name.toLowerCase(),
    display_name: name,
    photo_url: null,
    is_self: self,
    joined_at: new Date(now - ago).toISOString(),
    workout: null,
  });
  return {
    id: 'sess-1',
    started_at: new Date(now - 60_000).toISOString(),
    expires_at: new Date(now + 3_600_000).toISOString(),
    created_by: 'u-sam',
    max_members: 4,
    members: [member('u-sam', 'Sam', false, 60_000), member(USER.id, 'Alex', true, 0)],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

let host: HTMLDivElement;
let root: Root;
let releaseHashCapture: () => void;
let tokens = 0;

const settle = (ms = 30) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));

const button = (label: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent?.trim() === label,
  );

/** The saved workout's own editor; the live workout has no such button. */
const saveButton = () => host.querySelector<HTMLButtonElement>('.finish-workout-bottom');
const notes = () => host.querySelector<HTMLTextAreaElement>('.workout-notes textarea')!;
const liveOpen = () =>
  window.location.hash === '#log' && host.querySelector('.tt-deck-wrap') !== null;
const startSheet = () => document.querySelector('.train-together-start-sheet');
const discardDialog = () => document.querySelector('.discard-changes-dialog');

function liveWorkout() {
  const now = Date.now();
  writeActiveWorkoutDraft({
    version: 1,
    clientSessionId: '44444444-4444-4444-8444-444444444444',
    startedAt: now - 60_000,
    updatedAt: now - 5_000,
    lastActiveAt: now - 5_000,
    name: 'Live push',
    workoutDate: '2026-11-28',
    category: 'push',
    notes: '',
    movements: [],
  });
}

async function openEditor() {
  window.history.replaceState(null, '', '#training');
  await act(async () =>
    root.render(
      <ToastProvider>
        <UserContext.Provider
          value={
            {
              user: USER,
              confirmed: true,
              updateUser: vi.fn(),
              signOut: vi.fn(),
              accountDeleted: vi.fn(),
            } as UserSession
          }
        >
          <App />
        </UserContext.Provider>
      </ToastProvider>,
    ),
  );
  await settle();
  await act(async () => host.querySelector<HTMLButtonElement>('.history-card-summary')!.click());
  await act(async () => button('Edit', host.querySelector('.workout-actions')!)!.click());
}

/** Edits the saved workout's notes. */
async function typeCorrection(text = 'Corrected') {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      notes(),
      text,
    );
    notes().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function openLink(again = false) {
  if (!again) tokens += 1;
  await act(async () => {
    window.location.hash = `#train=JoinDuringEditToken${String(tokens).padStart(4, '0')}`;
  });
  await settle();
}

async function scanCode() {
  tokens += 1;
  await act(async () => openTrainInvite(`JoinDuringEditToken${String(tokens).padStart(4, '0')}`));
  await settle();
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.spyOn(api, 'workoutRevision').mockResolvedValue({ revision: 'initial' });
  vi.spyOn(api, 'dashboard').mockResolvedValue({
    recommendation: null,
    heatmap: [],
  } as unknown as DashboardData);
  vi.spyOn(api, 'listExercises').mockResolvedValue([BENCH]);
  vi.spyOn(api, 'listWorkouts').mockResolvedValue([SAVED]);
  vi.spyOn(api, 'listBodyMeasurements').mockResolvedValue([]);
  vi.spyOn(api, 'listPersonalRecords').mockResolvedValue([]);
  vi.spyOn(api, 'listMachinePhotos').mockResolvedValue([]);
  vi.spyOn(api, 'lastUsedMachinePhotos').mockResolvedValue([]);
  vi.spyOn(api, 'getWorkoutTypes').mockResolvedValue(DEFAULT_WORKOUT_TYPES);
  vi.spyOn(api, 'getTrainingPreferences').mockResolvedValue({
    preferred_weight_unit: 'kg',
    week_start: 'monday',
    zone2_goal_minutes: 150,
    weekly_muscle_set_goal: 10,
  });
  vi.spyOn(api, 'activeWorkout').mockResolvedValue({ revision: 0, draft: null });
  vi.spyOn(api.trainTogether, 'read').mockResolvedValue({ session: null, ended: null });
  vi.spyOn(api.trainTogether, 'join').mockImplementation(async () => {
    const joined = { session: session(), ended: null };
    vi.mocked(api.trainTogether.read).mockResolvedValue(joined);
    return joined;
  });
  releaseHashCapture = installTrainInviteHashCapture();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  releaseHashCapture();
  host.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Each opens the whole app, which takes a busy machine more than the usual five seconds.
describe(
  'joining Train together while a saved workout is being corrected',
  { timeout: 20_000 },
  () => {
    it('keeps the editor when the save then fails, and opens the session once it is saved', async () => {
      liveWorkout();
      const first = deferred<TrackedWorkout>();
      const save = vi.spyOn(api, 'updateWorkout').mockReturnValueOnce(first.promise);
      await openEditor();
      await typeCorrection();
      await act(async () => saveButton()!.click());
      await openLink();

      expect(api.trainTogether.join).toHaveBeenCalledOnce();
      expect(document.body.textContent).toContain(
        'Training with Sam once your edit is\u00a0saved.',
      );
      expect(saveButton()?.textContent).toBe('Saving…');
      expect(liveOpen()).toBe(false);

      await act(async () => first.reject(new TypeError('Failed to fetch')));
      await settle();
      expect(notes().value).toBe('Corrected');
      expect(host.querySelector('.logger-screen')?.textContent).toContain('Failed to fetch');
      expect(document.body.textContent).toContain(
        'Save or discard your changes to train with Sam.',
      );

      save.mockResolvedValueOnce({ ...SAVED, notes: 'Corrected', revision: 4 });
      await act(async () => saveButton()!.click());
      await settle();
      expect(save.mock.calls[1][1].notes).toBe('Corrected');
      expect(saveButton()).toBeNull();
      // The live workout stays open; before, the finished save stepped back out of it.
      expect(liveOpen()).toBe(true);
    });

    it('comes back to the editor when they had left it before the save failed', async () => {
      liveWorkout();
      const first = deferred<TrackedWorkout>();
      vi.spyOn(api, 'updateWorkout').mockReturnValueOnce(first.promise);
      await openEditor();
      await typeCorrection();
      await act(async () => saveButton()!.click());
      await act(async () => window.history.back());
      await settle();
      expect(window.location.hash).toBe('#training');
      await scanCode();
      expect(window.location.hash).toBe('#training');

      await act(async () => first.reject(new ApiError('Too many sets.', 'request_failed', 422)));
      await settle();
      expect(window.location.hash).toBe('#log');
      expect(notes().value).toBe('Corrected');
      expect(host.querySelector('.logger-screen')?.textContent).toContain('Too many sets.');
    });

    it('shows the editor again when the save had failed before they joined', async () => {
      const save = vi.spyOn(api, 'updateWorkout');
      const first = deferred<TrackedWorkout>();
      save.mockReturnValueOnce(first.promise);
      await openEditor();
      await typeCorrection();
      await act(async () => saveButton()!.click());
      await act(async () => window.history.back());
      await settle();
      await act(async () => first.reject(new TypeError('Failed to fetch')));
      await settle();
      expect(window.location.hash).toBe('#training');

      await scanCode();
      expect(window.location.hash).toBe('#log');
      expect(notes().value).toBe('Corrected');
      expect(startSheet()).toBeNull();

      // Without a workout running, the partner's start sheet follows the save.
      save.mockResolvedValueOnce({ ...SAVED, revision: 4 });
      await act(async () => saveButton()!.click());
      await settle();
      expect(saveButton()).toBeNull();
      expect(startSheet()).not.toBeNull();
    });

    it('joins from a link over changes that are not being saved, and waits for them', async () => {
      liveWorkout();
      await openEditor();
      await typeCorrection();
      await openLink();
      expect(api.trainTogether.join).toHaveBeenCalledOnce();
      expect(discardDialog()).toBeNull();
      expect(document.body.textContent).toContain(
        'Save or discard your changes to train with Sam.',
      );
      expect(notes().value).toBe('Corrected');

      await act(async () => window.history.back());
      await vi.waitFor(() => expect(discardDialog()).not.toBeNull());
      await act(async () => button('Discard', discardDialog()!)!.click());
      await settle();
      expect(saveButton()).toBeNull();
      expect(liveOpen()).toBe(true);
    });

    it('opens the session when the changes were undone and Back left the editor', async () => {
      liveWorkout();
      await openEditor();
      const before = notes().value;
      await typeCorrection();
      await openLink();
      await typeCorrection(before);
      await act(async () => window.history.back());
      await vi.waitFor(() => expect(liveOpen()).toBe(true));
      expect(discardDialog()).toBeNull();
    });

    it('says beside Save what the session waits for, until the edit is closed', async () => {
      liveWorkout();
      const first = deferred<TrackedWorkout>();
      vi.spyOn(api, 'updateWorkout').mockReturnValueOnce(first.promise);
      await openEditor();
      await typeCorrection();
      const note = () => host.querySelector('.workout-save-note')?.textContent;
      expect(note()).toBeUndefined();
      await openLink();
      expect(note()).toBe('Save or discard your changes to train with Sam.');
      await act(async () => saveButton()!.click());
      expect(note()).toBe('Training with Sam once your edit is\u00a0saved.');
      await act(async () => first.reject(new TypeError('Failed to fetch')));
      await settle();
      expect(note()).toBe('Save or discard your changes to train with Sam.');
    });

    it('says what the session waits for when its link is opened again', async () => {
      liveWorkout();
      await openEditor();
      await typeCorrection();
      await openLink();
      vi.mocked(api.trainTogether.join).mockRejectedValueOnce(
        new ApiError('This code has expired. Ask for a new one.', TRAIN_ERRORS.inviteExpired, 404),
      );
      await openLink(true);
      expect(api.trainTogether.join).toHaveBeenCalledTimes(2);
      expect(document.body.textContent).not.toContain('This code has expired');
      expect(notes().value).toBe('Corrected');
    });

    it('goes back to where the editor was opened when the session ended meanwhile', async () => {
      liveWorkout();
      const first = deferred<TrackedWorkout>();
      vi.spyOn(api, 'updateWorkout').mockReturnValueOnce(first.promise);
      await openEditor();
      await typeCorrection();
      await act(async () => saveButton()!.click());
      await openLink();
      vi.mocked(api.trainTogether.read).mockResolvedValue({
        session: null,
        ended: { session_id: 'sess-1', reason: 'left', by_user_id: 'u-sam', by_name: 'Sam' },
      } as never);
      await act(async () => window.dispatchEvent(new Event('online')));
      await settle();
      await act(async () => first.resolve({ ...SAVED, revision: 4 }));
      await vi.waitFor(() => expect(window.location.hash).toBe('#training'));
      expect(saveButton()).toBeNull();
    });

    it('leaves the editor alone when joining is refused', async () => {
      liveWorkout();
      vi.mocked(api.trainTogether.join).mockRejectedValueOnce(
        new ApiError('This code has expired. Ask for a new one.', TRAIN_ERRORS.inviteExpired, 404),
      );
      const first = deferred<TrackedWorkout>();
      vi.spyOn(api, 'updateWorkout').mockReturnValueOnce(first.promise);
      await openEditor();
      await typeCorrection();
      await act(async () => saveButton()!.click());
      await openLink();
      await vi.waitFor(() => expect(document.body.textContent).toContain('This code has expired'));
      expect(saveButton()?.textContent).toBe('Saving…');
      await act(async () => first.resolve({ ...SAVED, revision: 4 }));
      await vi.waitFor(() => expect(window.location.hash).toBe('#training'));
    });

    it('opens the session at once when nothing was changed in the editor', async () => {
      liveWorkout();
      await openEditor();
      await openLink();
      expect(saveButton()).toBeNull();
      expect(liveOpen()).toBe(true);
      expect(document.body.textContent).not.toContain('your changes');
    });

    describe('with something typed in a popup over the editor', () => {
      const popupField = () =>
        document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          '.workout-name-dialog input, .movement-note-dialog textarea',
        );
      const popupButton = (label: string) => button(label, popupField()!.closest('dialog')!)!;

      async function typeInPopup(text: string) {
        await act(async () => {
          const field = popupField()!;
          Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(
            field,
            text,
          );
          field.dispatchEvent(new Event('input', { bubbles: true }));
        });
      }

      async function openName() {
        await act(async () =>
          host.querySelector<HTMLButtonElement>('[aria-label="Edit workout name"]')!.click(),
        );
      }

      async function openNote() {
        await act(async () =>
          [...host.querySelectorAll<HTMLButtonElement>('.movement-overflow-menu button')]
            .find((item) => item.textContent === 'Add note')!
            .click(),
        );
      }

      /** Joins, and answers only once the popup holds something typed. */
      async function joinWhileTyping(openPopup: () => Promise<void>, text: string) {
        liveWorkout();
        await openEditor();
        const reply = deferred<void>();
        vi.mocked(api.trainTogether.join).mockImplementationOnce(async () => {
          await reply.promise;
          const joined = { session: session(), ended: null };
          vi.mocked(api.trainTogether.read).mockResolvedValue(joined);
          return joined;
        });
        await openLink();
        expect(api.trainTogether.join).toHaveBeenCalledOnce();
        await openPopup();
        await typeInPopup(text);
        await act(async () => reply.resolve());
        await settle();
      }

      it.each([
        ['workout name', openName, 'Save name', { name: 'Corrected push' }],
        ['exercise note', openNote, 'Save note', { movements: [{ notes: 'Corrected push' }] }],
      ])('keeps the %s being typed until the edit is saved', async (_, open, save, sent) => {
        await joinWhileTyping(open, 'Corrected push');
        expect(popupField()?.value).toBe('Corrected push');
        expect(liveOpen()).toBe(false);
        expect(document.body.textContent).toContain(
          'Save or discard your changes to train with Sam.',
        );

        await act(async () => popupButton(save).click());
        await settle();
        expect(popupField()).toBeNull();
        expect(liveOpen()).toBe(false);

        const update = vi
          .spyOn(api, 'updateWorkout')
          .mockResolvedValue({ ...SAVED, name: 'Corrected push', revision: 4 });
        const entries = window.history.length;
        await act(async () => saveButton()!.click());
        await settle();
        expect(update).toHaveBeenCalledOnce();
        expect(update.mock.calls[0][1]).toMatchObject(sent);
        expect(saveButton()).toBeNull();
        expect(liveOpen()).toBe(true);
        expect(window.history.length).toBe(entries);
      });

      it.each([
        ['workout name', openName],
        ['exercise note', openNote],
      ])('opens the session once the %s being typed is thrown away', async (_, open) => {
        await joinWhileTyping(open, 'Corrected push');
        const entries = window.history.length;
        await act(async () => popupButton('Cancel').click());
        await vi.waitFor(() => expect(liveOpen()).toBe(true));
        expect(popupField()).toBeNull();
        expect(saveButton()).toBeNull();
        await settle();
        expect(liveOpen()).toBe(true);
        expect(window.history.length).toBe(entries);
      });

      it('still waits for changes made in the editor when the popup is thrown away', async () => {
        await joinWhileTyping(async () => {
          await typeCorrection();
          await openName();
        }, 'Corrected push');
        await act(async () => popupButton('Cancel').click());
        await settle();
        expect(notes().value).toBe('Corrected');
        expect(liveOpen()).toBe(false);
      });

      it('joins from a link opened while the name is being typed', async () => {
        liveWorkout();
        await openEditor();
        await openName();
        await typeInPopup('Corrected push');
        await openLink();
        expect(api.trainTogether.join).toHaveBeenCalledOnce();
        expect(popupField()?.value).toBe('Corrected push');
        expect(liveOpen()).toBe(false);
        await act(async () => popupButton('Cancel').click());
        await vi.waitFor(() => expect(liveOpen()).toBe(true));
      });
    });
  },
);
