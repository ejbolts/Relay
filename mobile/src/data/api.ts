import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { GATEWAY_FAILURES } from '../../../frontend/src/connectionMonitor';
import type { User } from '../../../frontend/src/types';
import {
  finishSignOut,
  forgetSessionTokenIf,
  pendingSignOuts,
  saveSessionToken,
  sessionToken,
  startSignOut,
} from './session';
import { heardEtag } from './etagCapture';
import { reportRequestOutcome } from './requestOutcome';
import { reportServerRevision } from './serverRevision';
import { sessionEpoch } from '../session/sessionEpoch';

export const apiOrigin = process.env.EXPO_PUBLIC_RELAY_API_ORIGIN?.trim();

const TIMEOUT_MS = 15_000;
const UNREACHABLE = 'Could not reach Relay. Check your connection, then try again.';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** The server's error code, such as `invalid_password` or `sharing_required`, when it sent one. */
    readonly code?: string,
    /**
     * A 401 for a session that is no longer this phone's: another account signed in while the
     * request was on its way. It says nothing about the session saved now. A refusal when nothing
     * is saved is not stale: that session has ended.
     */
    readonly staleSession = false,
    /** Train together's `train_not_friends`: the member to add as a friend first. */
    readonly member?: { user_id: string; name: string },
  ) {
    super(message);
  }
}

/**
 * A request that never got Relay's own answer: nothing came back in time, or a proxy said Relay is
 * down. Retrying later can work, and the offline notice already tells the person.
 */
export function relayUnreachable(error: unknown) {
  return !(error instanceof ApiError) || GATEWAY_FAILURES.has(error.status);
}

/** The `member` an error body names (train together's `train_not_friends`), when well formed. */
function errorMember(value: unknown): { user_id: string; name: string } | undefined {
  const member = value as { user_id?: unknown; name?: unknown } | null | undefined;
  return member && typeof member.user_id === 'string' && typeof member.name === 'string'
    ? { user_id: member.user_id, name: member.name }
    : undefined;
}

export function serverOrigin() {
  const origin = new URL(apiOrigin!);
  const loopback = __DEV__ && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (
    (origin.protocol !== 'https:' && !(loopback && origin.protocol === 'http:')) ||
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash
  ) {
    throw new Error('Set a valid HTTPS preview origin for Relay.');
  }
  return origin.origin;
}

export function clientVersionHeaders(): Record<string, string> {
  const config = Constants.expoConfig;
  const version = config?.version;
  const compatibility: unknown = config?.extra?.relayCompatibilityVersion;
  return {
    // Set by app.config.js from the Relay release at bundle time.
    ...(typeof compatibility === 'string' && { 'X-Relay-Version': compatibility }),
    ...((Platform.OS === 'ios' || Platform.OS === 'android') &&
      version && { 'X-Relay-Client': `${Platform.OS}/${version}` }),
  };
}

/** Asks a conditional GET's ETag, and hears the answer's (see `apiGetConditional`). */
interface Conditional {
  etag: string | null;
  answer?: string | null;
}

/** What `request` returns for a conditional GET the server answered `304 Not Modified`. */
const NOT_MODIFIED = Symbol('not modified');

/**
 * Sends the saved session as a bearer header. Cookies are never sent or kept, so the session is
 * exactly the token in secure storage. `token` overrides it: null for none, or a given token.
 * The saved session is the one at the moment of the call: when it changes before the request
 * goes out, the request is never sent and rejects with `SessionChanged`.
 */
export async function request<T>(
  path: string,
  init: RequestInit = {},
  token?: string | null,
  conditional?: Conditional,
): Promise<T> {
  const origin = serverOrigin();
  const requestEpoch = sessionEpoch();
  const bearer = token === undefined ? await sessionToken(origin) : token;
  // React Native's fetch has no timeout of its own, so a dropped connection would wait forever.
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const caller = init.signal;
  if (caller?.aborted) cancel();
  caller?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(origin + path, {
      ...init,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        ...clientVersionHeaders(),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...(conditional?.etag ? { 'If-None-Match': conditional.etag } : {}),
      },
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch (error) {
    if (caller?.aborted) throw error;
    reportRequestOutcome({ kind: 'unreachable' });
    throw new Error(UNREACHABLE);
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener('abort', cancel);
  }
  reportRequestOutcome({ kind: 'answered', status: response.status });
  // Unchanged since the answer the app already holds: no body to read.
  if (response.status === 304 && conditional?.etag) {
    if (token === undefined)
      reportServerRevision(response.headers?.get?.('X-Workout-Revision'), requestEpoch);
    return NOT_MODIFIED as T;
  }
  if (!response.ok) {
    // The session ended on the server (signed out elsewhere, password changed or expired).
    // Only while it is still the saved one: a late refusal of a previous account's token mustn't
    // delete the account that signed in since.
    const stale =
      response.status === 401 &&
      token === undefined &&
      !!bearer &&
      (await forgetSessionTokenIf(origin, bearer)) === 'other';
    const body = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      body?.error?.message ?? 'Relay could not complete this request.',
      typeof body?.error?.code === 'string' ? body.error.code : undefined,
      stale,
      errorMember(body?.error?.member),
    );
  }
  if (token === undefined) {
    const method = (init.method ?? 'GET').toUpperCase();
    const fromLocalWrite = method !== 'GET' && method !== 'HEAD';
    reportServerRevision(response.headers?.get?.('X-Workout-Revision'), requestEpoch, {
      fromLocalWrite,
    });
    if (!fromLocalWrite) heardEtag(path, response.headers?.get?.('ETag'));
  }
  if (conditional) conditional.answer = response.headers?.get?.('ETag') ?? null;
  return response.status === 204 ? (undefined as T) : response.json();
}

/** A conditional GET's answer: unchanged, or the server's data with the ETag it came with. */
export type ConditionalAnswer<T> =
  { notModified: true } | { notModified: false; data: T; etag: string | null };

/**
 * A signed-in GET that sends `etag` (the ETag of the data the app already holds) as
 * `If-None-Match`. The server answers `304 Not Modified` while that data is current; a server
 * without ETags answers in full, as a plain GET.
 */
export async function apiGetConditional<T>(
  path: string,
  etag: string | null,
  signal?: AbortSignal,
): Promise<ConditionalAnswer<T>> {
  const conditional: Conditional = { etag };
  const data = await request<T | typeof NOT_MODIFIED>(path, { signal }, undefined, conditional);
  if (data === NOT_MODIFIED) return { notModified: true };
  return { notModified: false, data, etag: conditional.answer ?? null };
}

async function sendPendingSignOut(origin: string) {
  try {
    // Each signed-out session is ended in turn; that also removes its phone alerts.
    for (const { id, token } of await pendingSignOuts(origin)) {
      try {
        await request<void>('/api/auth/logout-session', { method: 'POST' }, token);
      } catch (error) {
        // Kept unless the server ended it or says it had already ended (401); no connection, a
        // server error or any other refusal is tried again on the next reconnect or return.
        if (!(error instanceof ApiError && error.status === 401)) return;
      }
      await finishSignOut(id);
    }
  } catch {
    // Secure storage was unavailable; the next attempt tries again.
  }
}

let ending: Promise<void> | undefined;
let again = false;

/**
 * Ends sign-outs the server has not confirmed yet. Never throws. One attempt runs at a time; a
 * reconnect, return or new sign-out during it runs one more pass after it, so none is lost.
 */
function endPendingSignOut(origin: string) {
  if (ending) {
    again = true;
    return ending;
  }
  ending = (async () => {
    do {
      again = false;
      await sendPendingSignOut(origin);
    } while (again);
  })().finally(() => (ending = undefined));
  return ending;
}

/**
 * Retries sign-outs the server hasn't confirmed, such as when the connection or the app comes
 * back, even while signed out: until then the server can still alert this phone for them.
 */
export function retryPendingSignOut(): Promise<void> {
  try {
    return endPendingSignOut(serverOrigin());
  } catch {
    return Promise.resolve();
  }
}

export async function currentUser(signal: AbortSignal) {
  const origin = serverOrigin();
  void endPendingSignOut(origin);
  if (!(await sessionToken(origin))) throw new ApiError(401, 'Sign in to continue.');
  return request<User>('/api/auth/me', { signal });
}

export async function signIn(username: string, password: string) {
  const origin = serverOrigin();
  const user = await request<User & { session_token?: string | null }>(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, session: 'token' }),
    },
    null,
  );
  if (!user.session_token) throw new Error('Update Relay on the server to sign in from the app.');
  await saveSessionToken(origin, user.session_token);
  return user;
}

/**
 * Signs out on this phone at once, even offline: the server session ends now or once the app can
 * reach it. Only if the sign-out can't be saved on the phone must the server end it first.
 */
export async function signOut() {
  const origin = serverOrigin();
  const { token, journaled } = await startSignOut(origin);
  if (!token) return;
  if (journaled) {
    await endPendingSignOut(origin);
    return;
  }
  // The sign-out couldn't be saved, so the server must end the session now; until it does, this
  // phone stays signed in rather than lose the only way to end it.
  try {
    await request<void>('/api/auth/logout-session', { method: 'POST' }, token);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401))
      throw new Error("Couldn't sign out. Check your connection, then try again.");
  }
  await forgetSessionTokenIf(origin, token);
}

/** A signed-in GET, for queries. */
export const apiGet = <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal });

/** A signed-in JSON write. */
export const apiSend = <T>(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown,
  signal?: AbortSignal,
  token?: string | null,
) =>
  request<T>(
    path,
    {
      method,
      signal,
      ...(body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    },
    token,
  );
