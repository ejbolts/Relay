import { withClientVersion } from './clientVersion';
import { readLastUser } from './deviceAccount';

const EARLY_SESSION = 'relayEarlySession';
type EarlyWindow = Window & { [EARLY_SESSION]?: Promise<Response> };

/**
 * Run by the page itself, before the app's first script has downloaded (`startupShell.ts`). On a
 * slow connection that script takes seconds, and the signed-in app and Home's data used to be
 * asked for only after it, one after the other. A device with no remembered account shows nothing
 * until the server says who is signed in, so ask that now. For someone who is signed in, the
 * signed-in app's files (`appFiles`) then start downloading too; the sign-in screen has no use for
 * them yet, so they never delay it.
 *
 * A remembered account opens from this device's saved copies and asks as it always has.
 */
export function askSessionEarly(appFiles: string[]): void {
  if (readLastUser()) return;
  const answer = fetch('/api/auth/me', {
    headers: withClientVersion(),
    credentials: 'same-origin',
  });
  (window as EarlyWindow)[EARLY_SESSION] = answer;
  answer.then(
    ({ ok }) => {
      if (ok) for (const file of appFiles) preloadScript(file);
    },
    () => undefined,
  );
}

function preloadScript(href: string) {
  const link = document.createElement('link');
  link.rel = 'modulepreload';
  link.crossOrigin = '';
  link.href = href;
  document.head.append(link);
}

/**
 * The page's early question, handed over once. Only a clear answer (signed in, or not) is used:
 * anything else is asked again with `ask`, as it would have been without the early question. So
 * is an answer from before another tab signed in, which has remembered its account by now.
 */
export async function earlySessionAnswer(ask: () => Promise<Response>): Promise<Response> {
  const early = typeof window === 'undefined' ? undefined : (window as EarlyWindow)[EARLY_SESSION];
  if (!early) return ask();
  delete (window as EarlyWindow)[EARLY_SESSION];
  if (readLastUser()) return ask();
  const answer = await early.catch(() => null);
  return answer && (answer.ok || answer.status === 401) && !readLastUser() ? answer : ask();
}
