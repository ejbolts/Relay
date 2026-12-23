import { useEffect, useState } from 'react';
import { checkSignup, type SignupCheckResult } from './signupCheck';
import { checkableUsername, lateRefusalText } from './signupRules';

/** Long enough that ordinary typing asks once, when it pauses. */
export const USERNAME_CHECK_DELAY_MS = 450;

/** `suggestion` is undefined while a free username is being looked up, null when there is none. */
export type UsernameStatus =
  | { state: 'none' | 'checking' | 'free' | 'unknown' }
  | { state: 'taken'; suggestion: string | null | undefined };

type KnownUsername = UsernameStatus & { username: string };

function knownFrom(username: string, result: SignupCheckResult): KnownUsername {
  const answer = result.kind === 'answered' ? result.answer : null;
  if (answer?.username_available) return { username, state: 'free' };
  if (answer?.username_available === false)
    return { username, state: 'taken', suggestion: answer.username_suggestion ?? null };
  return { username, state: 'unknown' };
}

/**
 * Whether the username being typed is free. It asks when typing pauses, ignores answers about
 * earlier spellings and never stands in the way: without an answer the state is `unknown`, and
 * registering decides. `active` is false while the username is not on screen.
 */
export function useUsernameCheck(typed: string, inviteCode: string, active: boolean) {
  const [known, setKnown] = useState<KnownUsername | null>(null);
  // The server refused a check: asking again would be refused too, and a wrong invite code would
  // even use up this address's attempts.
  const [stopped, setStopped] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const username = checkableUsername(typed);
  const current = known?.username === username ? known : null;
  const lookingUp = current?.state === 'taken' && current.suggestion === undefined;
  const ask = active && username !== null && !stopped && (current === null || lookingUp);

  useEffect(() => {
    if (!ask) return;
    const cancelled = new AbortController();
    const timer = setTimeout(
      () => {
        void checkSignup({ inviteCode, username }, cancelled.signal).then((result) => {
          if (cancelled.signal.aborted) return;
          const answer = knownFrom(username, result);
          setKnown(
            lookingUp && answer.state === 'unknown'
              ? { username, state: 'taken', suggestion: null }
              : answer,
          );
          setStopped(result.kind === 'refused' || result.kind === 'skipped');
          setRefusal(result.kind === 'refused' ? lateRefusalText(result) : null);
        });
      },
      lookingUp ? 0 : USERNAME_CHECK_DELAY_MS,
    );
    return () => {
      clearTimeout(timer);
      cancelled.abort();
    };
  }, [ask, username, inviteCode, lookingUp]);

  let status: UsernameStatus;
  if (username === null) status = { state: 'none' };
  else if (lookingUp) status = { state: 'taken', suggestion: stopped ? null : undefined };
  // Nothing is being checked once the account is being created: registering finds out.
  else status = current ?? { state: stopped ? 'unknown' : active ? 'checking' : 'none' };

  return {
    status,
    /** Why registering would be refused as well, when a check found that out. */
    refusal,
    /** Takes the answer of a check made elsewhere, such as the one before this step. */
    learn(asked: string | null, result: SignupCheckResult) {
      setKnown(asked === null ? null : knownFrom(asked, result));
      setStopped(result.kind !== 'answered');
      setRefusal(null);
    },
    /** Registering found the username taken: say so, and look for a free one. */
    taken(asked: string) {
      setKnown({ username: asked, state: 'taken', suggestion: undefined });
    },
    /** The person picked a username this check already found to be free. */
    free(asked: string) {
      setKnown({ username: asked, state: 'free' });
    },
  };
}
