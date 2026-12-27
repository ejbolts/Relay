import { ApiError } from './api';
import { authErrorText } from './authErrorText';
import { UNREACHABLE_TEXT } from './requestErrors';

export function isNetworkFailure(reason: unknown): boolean {
  if (reason instanceof ApiError) return reason.status === 0 && reason.code === 'request_failed';
  return reason instanceof TypeError;
}

/** Friendly, specific copy for each error code the auth and profile endpoints can return. */
export function authErrorMessage(reason: unknown): string {
  if (isNetworkFailure(reason)) {
    return UNREACHABLE_TEXT;
  }
  if (reason instanceof ApiError) return authErrorText(reason);
  return reason instanceof Error ? reason.message : 'Something went wrong. Try again.';
}
