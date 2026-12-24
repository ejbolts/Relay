// What a failed request says when the server gave no reason of its own. Only text, with no browser
// APIs, so the web and the app can share it.

/** Nothing usable came back: no connection, or a server that is down or took too long. */
export const UNREACHABLE_TEXT = 'Cannot reach the server. Check your connection and try again.';

/**
 * An answer without a reason. Only a 5xx is the server's own fault. The status stays in the text,
 * because nobody can look it up on a phone and it is what a feedback report needs.
 */
export function requestFailureText(status: number): string {
  const what = status >= 500 ? 'Something went wrong on our side' : 'Something went wrong';
  return `${what} (${status}). Try again.`;
}
