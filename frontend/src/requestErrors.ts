// What a failed request says when the server gave no reason of its own. Only text, with no browser
// APIs, so the web and the app can share it.

/** Nothing usable came back: no connection, or a server that is down or took too long. */
export const UNREACHABLE_TEXT = 'Cannot reach the server. Check your connection and try again.';

/** Refusals that the same request would only meet again. */
const REFUSALS: Partial<Record<number, string>> = {
  403: 'You do not have access to this',
  404: 'This could not be found',
  413: 'This is too large to send',
};

/**
 * An answer without a reason. Only a 5xx is the server's own fault, and trying again is only
 * suggested where it can help. The status stays in the text, because nobody can look it up on a
 * phone and it is what a feedback report needs. A no-break space keeps "Try again" on one line.
 */
export function requestFailureText(status: number): string {
  if (status >= 500) return `Something went wrong on our side (${status}). Try\u00a0again.`;
  const what = `${REFUSALS[status] ?? 'Something went wrong'} (${status}).`;
  // A request that took too long, or one of too many.
  return status === 408 || status === 429 ? `${what} Try\u00a0again.` : what;
}
