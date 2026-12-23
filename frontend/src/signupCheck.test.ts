import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { checkSignup, SIGNUP_CHECK_TIMEOUT_MS } from './signupCheck';

const free = {
  display_name_available: true,
  username_available: true,
  username_suggestion: 'sam.sample',
};
const values = { inviteCode: ' code ', displayName: ' Sam Sample ', username: 'Sam.Sample' };
const signal = () => new AbortController().signal;

afterEach(() => vi.useRealTimers());

describe('checkSignup', () => {
  it('sends the names as registering would and leaves out what is not known', async () => {
    const ask = vi.fn().mockResolvedValue(free);
    expect(await checkSignup(values, signal(), ask)).toEqual({ kind: 'answered', answer: free });
    expect(ask).toHaveBeenLastCalledWith(
      { invite_code: 'code', display_name: 'Sam Sample', username: 'sam.sample' },
      expect.any(AbortSignal),
    );
    await checkSignup({ inviteCode: ' ' }, signal(), ask);
    expect(ask).toHaveBeenLastCalledWith({ invite_code: null }, expect.any(AbortSignal));
  });

  it.each(['invalid_invite_code', 'registration_closed', 'too_many_attempts'])(
    'is refused by %s, as registering would be',
    async (code) => {
      const ask = vi.fn().mockRejectedValue(new ApiError('x', code, 403));
      expect(await checkSignup(values, signal(), ask)).toMatchObject({ kind: 'refused', code });
    },
  );

  it.each([
    ['an older server without the check', new ApiError('Not found', 'not_found', 404)],
    ['a server that takes no more checks', new ApiError('x', 'too_many_checks', 429)],
    ['a server error in the check itself', new ApiError('x', 'internal', 500)],
  ])('leaves it to registering after %s', async (_, reason) => {
    const ask = vi.fn().mockRejectedValue(reason);
    expect(await checkSignup(values, signal(), ask)).toEqual({ kind: 'skipped' });
  });

  it('says the server cannot be reached when offline, down or silent', async () => {
    const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await checkSignup(values, signal(), offline)).toEqual({
      kind: 'unreachable',
      message: 'Cannot reach the server. Check your connection and try again.',
    });
    const down = vi.fn().mockRejectedValue(new ApiError('Bad gateway', undefined, 502));
    expect(await checkSignup(values, signal(), down)).toMatchObject({ kind: 'unreachable' });

    vi.useFakeTimers();
    const silent = vi.fn(
      (_: unknown, attempt?: AbortSignal) =>
        new Promise<never>((_resolve, reject) =>
          attempt!.addEventListener('abort', () => reject(attempt!.reason)),
        ),
    );
    const result = checkSignup(values, signal(), silent);
    await vi.advanceTimersByTimeAsync(SIGNUP_CHECK_TIMEOUT_MS);
    expect(await result).toEqual({
      kind: 'unreachable',
      message: 'Cannot reach the server. Check your connection and try again.',
    });
  });

  it('cancels the request with the check', async () => {
    const cancelled = new AbortController();
    const ask = vi.fn().mockResolvedValue(free);
    const result = checkSignup(values, cancelled.signal, ask);
    cancelled.abort();
    await result;
    expect((ask.mock.calls[0][1] as AbortSignal).aborted).toBe(true);
  });
});
