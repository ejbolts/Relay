// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { LAST_USER_KEY } from './deviceAccount';
import { bringBackExercises } from './serverExercises';
import type { StoredDraftMovement } from './workoutDraft';

const signIn = (id: string) =>
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id, display_name: id }));
const movement = (id: string): StoredDraftMovement => ({
  key: id,
  exerciseId: id,
  exercise: { id, name: id, category: 'push', kind: 'strength', muscle_group: '', equipment: '' },
  notes: '',
  machinePhotoIds: [],
  supersetKey: null,
  sets: [],
});

beforeEach(() => signIn('mine'));

it("makes nothing in another account that signs in while the first one's exercises are made", async () => {
  const list = vi.spyOn(api, 'listServerExercises').mockResolvedValue([]);
  const create = vi.spyOn(api, 'createExercise').mockImplementation(async () => {
    signIn('other');
    throw new Error('The signed-in account changed.');
  });
  await expect(bringBackExercises([movement('fly'), movement('row')])).rejects.toMatchObject({
    code: 'account_changed',
  });
  expect(create).toHaveBeenCalledOnce();
  expect(list).toHaveBeenCalledOnce();
});
