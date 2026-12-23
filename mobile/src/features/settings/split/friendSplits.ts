import type { QueryClient } from '@tanstack/react-query';
import { activeSplitId } from '../../../../../frontend/src/splitEditing';
import type { Routine, TrainingSplit } from '../../../../../frontend/src/types';
import { ApiError, request, serverOrigin } from '../../../data/api';
import { forgetSessionTokenIf, sessionToken } from '../../../data/session';
import { queryKeys } from '../../../data/queries';
import { isToastAccountCurrent, toastAccount } from '../../../ui/Toast';
import { refreshSplits, settingsKeys } from '../settingsData';

/** Where splits open: the library (at a split Save split just copied, say), or the editor. */
export const splitRoutes = {
  library: (openId?: string) =>
    openId ? ({ pathname: '/split', params: { open: openId } } as const) : ('/split' as const),
  edit: (id: string) => ({ pathname: '/split/edit', params: { id } }) as const,
  /**
   * Edit split buttons go straight to the active split's editor, or to the library without one.
   * `direct` marks an editor with no library under it.
   */
  editActive: (split: TrainingSplit | null | undefined) => {
    const id = activeSplitId(split);
    return id
      ? ({ pathname: '/split/edit', params: { id, direct: '1' } } as const)
      : ('/split' as const);
  },
};

/** The outcome of Save split: the independent copy, or nothing when the account changed meanwhile. */
export type FriendSplitCopy = { kind: 'saved'; routine: Routine } | { kind: 'stale' };

/**
 * Saves an independent copy of a friend's shared split into your own library, as the web's
 * `api.routines.copy`. The server maps its workout types and exercises onto yours, adding any you
 * lack, so the split library, the workout types and the exercise catalogue are all read again.
 *
 * The save is bound to the session that starts it: the account is captured at once and the request
 * carries that session's own token, read before anything else can change. If the session changed
 * while the token was read (or there is none), nothing is sent. A copy that answers after a switch
 * writes nothing into the new account's cache and reports `stale`.
 */
export async function copyFriendSplit(
  client: QueryClient,
  ownerId: string,
  routineId: string,
): Promise<FriendSplitCopy> {
  const account = toastAccount();
  const origin = serverOrigin();
  const token = await sessionToken(origin);
  // A switch (or sign-out) while the token was read: never send with another session's token.
  if (!token || !isToastAccountCurrent(account)) return { kind: 'stale' };
  let routine: Routine;
  try {
    routine = await request<Routine>(
      `/api/routines/profile/${encodeURIComponent(ownerId)}/${encodeURIComponent(routineId)}/copy`,
      { method: 'POST' },
      token,
    );
  } catch (error) {
    // The session ended on the server (signed out everywhere, password changed or expired). The
    // request layer forgets a refused token only for implicit requests, so forget this one here:
    // only while it is still the saved one, so a later account's token survives.
    if (error instanceof ApiError && error.status === 401)
      await forgetSessionTokenIf(origin, token);
    throw error;
  }
  if (!isToastAccountCurrent(account)) return { kind: 'stale' };
  // The library shows the copy at once, and its editor can open on it before the refresh lands.
  client.setQueryData<Routine[]>(settingsKeys.routines, (current) =>
    current ? [routine, ...current.filter((item) => item.id !== routine.id)] : current,
  );
  await Promise.all([
    refreshSplits(client),
    client.invalidateQueries({ queryKey: queryKeys.workoutTypes }),
    // A friend's custom exercise is added to your catalogue, so the pickers must offer it.
    client.invalidateQueries({ queryKey: queryKeys.exercises }),
  ]);
  return isToastAccountCurrent(account) ? { kind: 'saved', routine } : { kind: 'stale' };
}
