import type { FriendPresence } from './types';

export const ADMIN_ACTIVITY_SUBSCRIPTION_EVENT = 'relay:admin-activity-subscription';
export interface AdminActivity {
  userId: string;
  presence: FriendPresence;
}
type Listener = (activity: AdminActivity | null) => void;
const listeners = new Set<Listener>();

/** Null asks the screen to reconcile its snapshot after the socket subscribes again. */
export function publishAdminActivity(activity: AdminActivity | null): void {
  for (const listener of listeners) listener(activity);
}

export function hasAdminActivitySubscribers(): boolean {
  return listeners.size > 0;
}

export function onAdminActivity(listener: Listener): () => void {
  listeners.add(listener);
  window.dispatchEvent(new Event(ADMIN_ACTIVITY_SUBSCRIPTION_EVENT));
  return () => {
    listeners.delete(listener);
    window.dispatchEvent(new Event(ADMIN_ACTIVITY_SUBSCRIPTION_EVENT));
  };
}
