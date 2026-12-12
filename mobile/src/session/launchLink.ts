import { usePathname, useRootNavigationState, useRouter, type Href } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { isWorkoutLink } from '../features/workout/workoutLink';
import { friendInviteFromUrl } from './friendInvite';

// A link that opens Relay from closed arrives while the session is still being checked. Until
// then the signed-in screens are guarded, so the router falls back to Sign in and then Home, and
// the link's own screen never opens. This keeps that launch link and opens it once the signed-in
// screens can, over Home, so Back leads somewhere.
//
// Only the launch link is kept, and only when it arrives before the first session check
// finishes: after that the router opens links itself. A visitor who has to sign in first still
// gets the screen they asked for. Friend invites and the rest timer's workout link have rules of
// their own (friendInvite.ts, workoutLink.ts).

/** How long a kept link may wait, for a slow session check or for signing in. */
export const LAUNCH_LINK_WAIT_MS = 10 * 60_000;
/** The screens a visitor sees before the signed-in routes open. */
const SIGNED_OUT_PATHS = new Set(['/sign-in', '/password-required']);

interface KeptLink {
  route: string;
  arrivedAt: number;
}

const listeners = new Set<() => void>();
let kept: KeptLink | null = null;
/** Whether the first session check has finished since the app launched. */
let sessionKnown = false;

const current = () => kept;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
function keep(link: KeptLink | null) {
  if (kept === link) return;
  kept = link;
  listeners.forEach((listener) => listener());
}

const pathOf = (route: string) => route.split('?')[0].replace(/(.)\/+$/, '$1');

/**
 * The app route a system link names: on Relay's scheme, through Expo Go, or already a path.
 * Null for a link that names no screen (a plain launch) or isn't the app's.
 */
export function launchRoute(url: string): string | null {
  const match = /^(?:relay-mobile:\/\/\/?|exps?:\/\/[^/?#]+\/--\/?|\/)([^#]*)$/.exec(url.trim());
  if (!match) return null;
  const route = `/${match[1]}`;
  const path = pathOf(route);
  return path === '/' || SIGNED_OUT_PATHS.has(path) ? null : route;
}

/** From `+native-intent`, which sees every system link: keeps the link that launched Relay. */
export function captureLaunchLink(url: string, initial: boolean) {
  if (!initial || sessionKnown) return;
  // These are kept by their own rules, which also open them.
  if (isWorkoutLink(url) || friendInviteFromUrl(url)) return;
  const route = launchRoute(url);
  if (route) keep({ route, arrivedAt: Date.now() });
}

/** Opens a kept launch link once the signed-in screens can open and the guard has left Sign in. */
export function useDeferredLaunchLink({
  loading,
  canOpen,
}: {
  /** The session is still being checked. */
  loading: boolean;
  /** Signed in, past any required password change. */
  canOpen: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const ready = !!useRootNavigationState()?.key;
  const link = useSyncExternalStore(subscribe, current);

  useEffect(() => {
    if (!loading) sessionKnown = true;
  }, [loading]);

  useEffect(() => {
    if (!link) return;
    const left = link.arrivedAt + LAUNCH_LINK_WAIT_MS - Date.now();
    if (left <= 0) {
      keep(null);
      return;
    }
    // Wait until the route guard has left Sign in: its reset to Home would undo an earlier jump.
    if (canOpen && ready && !SIGNED_OUT_PATHS.has(pathname)) {
      keep(null);
      if (pathname !== pathOf(link.route)) router.push(link.route as Href);
      return;
    }
    // Measured from the link's arrival, so a long wait on Sign in doesn't open it much later.
    const drop = setTimeout(() => keep(null), left);
    return () => clearTimeout(drop);
  }, [link, canOpen, ready, pathname, router]);
}

/** For tests: forget a kept link. */
export function resetLaunchLinkForTests() {
  kept = null;
  sessionKnown = false;
}
