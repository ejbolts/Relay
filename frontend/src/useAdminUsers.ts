import { useCallback, useEffect, useRef, useState } from 'react';
import { requestsFirst, withAdminActivity } from './adminAccounts';
import { onAdminActivity } from './adminActivity';
import { api } from './api';
import type { AdminUser, FriendPresence } from './types';

/** Update only user cards; incoming activity never reloads editable server settings. */
export function useAdminUsers(active: boolean) {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  /** Counts the server lists applied, so a caller can wait for one loaded after a request. */
  const [snapshots, setSnapshots] = useState(0);
  const generation = useRef(0);
  const revision = useRef(0);
  const updates = useRef(new Map<string, { revision: number; presence: FriendPresence }>());
  const loadUsers = useCallback(async () => {
    const request = ++generation.current;
    const before = revision.current;
    const snapshot = await api.admin.users();
    if (request !== generation.current) return;
    setUsers(
      requestsFirst(snapshot).map((user) => {
        const update = updates.current.get(user.id);
        return update && update.revision > before ? withAdminActivity(user, update.presence) : user;
      }),
    );
    setSnapshots((count) => count + 1);
  }, []);

  const invalidate = useCallback(() => {
    ++generation.current;
    updates.current.clear();
  }, []);

  useEffect(() => {
    if (!active) return;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') void loadUsers().catch(() => undefined);
    };
    const stop = onAdminActivity((activity) => {
      if (!activity) {
        refresh();
        return;
      }
      updates.current.set(activity.userId, {
        revision: ++revision.current,
        presence: activity.presence,
      });
      setUsers(
        (current) =>
          current?.map((user) =>
            user.id === activity.userId ? withAdminActivity(user, activity.presence) : user,
          ) ?? null,
      );
    });
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      stop();
      invalidate();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [active, loadUsers, invalidate]);

  return { users, setUsers, loadUsers, snapshots };
}
