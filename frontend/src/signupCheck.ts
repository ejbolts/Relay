import { api, ApiError, isConnectionFailure } from './api';
import { authErrorMessage } from './authForm';
import { registrationFields, type AuthFormValues } from './authRules';
import { signupCheckIsFinal } from './signupRules';
import type { SignupCheck, SignupCheckInput } from './types';

/** A check that has not answered by now counts as unreachable, so nobody waits on it. */
export const SIGNUP_CHECK_TIMEOUT_MS = 10_000;

export type SignupCheckResult =
  | { kind: 'answered'; answer: SignupCheck }
  /** Registering would be refused for the same reason. */
  | { kind: 'refused'; code: string; message: string }
  | { kind: 'unreachable'; message: string }
  /** The server could not say, so registering decides. */
  | { kind: 'skipped' };

/** Asks the server about the names given and turns any failure into what to do next. */
export async function checkSignup(
  {
    inviteCode,
    displayName = '',
    username = '',
  }: Pick<AuthFormValues, 'inviteCode'> & Partial<AuthFormValues>,
  signal: AbortSignal,
  ask: typeof api.auth.signupCheck = api.auth.signupCheck,
): Promise<SignupCheckResult> {
  const fields = registrationFields({ inviteCode, displayName, username, password: '' });
  const payload: SignupCheckInput = { invite_code: fields.invite_code };
  if (fields.display_name) payload.display_name = fields.display_name;
  if (fields.username) payload.username = fields.username;

  const attempt = new AbortController();
  const cancel = () => attempt.abort();
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, SIGNUP_CHECK_TIMEOUT_MS);
  try {
    return { kind: 'answered', answer: await ask(payload, attempt.signal) };
  } catch (reason) {
    if (isConnectionFailure(reason)) {
      // Not the browser's own wording for a request that was cut off.
      const failure = reason instanceof ApiError ? reason : new ApiError('unreachable');
      return { kind: 'unreachable', message: authErrorMessage(failure) };
    }
    const code = reason instanceof ApiError ? reason.code : '';
    return signupCheckIsFinal(code)
      ? { kind: 'refused', code, message: authErrorMessage(reason) }
      : { kind: 'skipped' };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
