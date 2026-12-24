// By name, so the page's own small script does not carry the release notes (startupScript.ts).
import { version } from '../release.json';
import { localDate } from './utils';

/** Sent with every API request so the server can see which release is saving. */
export const CLIENT_VERSION_HEADER = 'X-Relay-Version';
export const CLIENT_VERSION: string = version;
/** The date where this device is, sent with it: the server counts in the member's days, not its own. */
export const DAY_HEADER = 'X-Relay-Day';
/** The server's answer to a save from a release older than it accepts. */
export const CLIENT_OUTDATED_CODE = 'client_outdated';

export function withClientVersion(headers?: HeadersInit): Headers {
  const next = new Headers(headers);
  next.set(CLIENT_VERSION_HEADER, CLIENT_VERSION);
  next.set(DAY_HEADER, localDate());
  return next;
}

export function isClientOutdated(status: number, code: string | undefined): boolean {
  return status === 426 && code === CLIENT_OUTDATED_CODE;
}
