// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { AuthScreen } from './AuthScreen';
import * as push from './push';
import { closeSecondStep } from './secondStepHistory';
import type { AuthConfig, SignupCheck, SignupCheckInput, User } from './types';
import { USERNAME_CHECK_DELAY_MS } from './useUsernameCheck';

const PASSWORD = 'sample signup password';
const invited: AuthConfig = { registration_open: true, invite_code_required: true };
const user: User = {
  id: 'new-account',
  username: 'sam.sample',
  display_name: 'Sam Sample',
  is_admin: false,
  can_upload_videos: false,
  created_at: '2026-12-23T00:00:00Z',
};
const taken = new Set<string>();

/** Answers as the server does: "sam" is offered as "sam2" once it is taken. */
function answer({ display_name, username }: SignupCheckInput): SignupCheck {
  return {
    display_name_available: display_name ? !taken.has(display_name) : null,
    username_available: username ? !taken.has(username) : null,
    username_suggestion: username ? (taken.has(username) ? `${username}2` : username) : null,
  };
}

let container: HTMLDivElement;
let root: Root;
const signedIn = vi.fn();
const check = vi.spyOn(api.auth, 'signupCheck');
const register = vi.spyOn(api.auth, 'register');
const login = vi.spyOn(api.auth, 'login');
const askForPush = vi.spyOn(push, 'requestPhonePushPermissionFromTap');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  taken.clear();
  signedIn.mockReset();
  check.mockReset().mockImplementation((payload) => Promise.resolve(answer(payload)));
  register.mockReset().mockResolvedValue(user);
  login.mockReset().mockResolvedValue(user);
  askForPush.mockReset();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  // jsdom goes back on a later task: let it, before the next test adds an entry.
  const closed = closeSecondStep();
  await vi.runAllTimersAsync();
  await closed;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open(config: AuthConfig | null = invited) {
  await act(async () =>
    root.render(
      <AuthScreen config={config} onAuthenticated={signedIn} initialMode="create-account" />,
    ),
  );
}

const field = (name: string) => container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const button = (name: string) =>
  [...container.querySelectorAll<HTMLButtonElement>('button:not([role="tab"])')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent?.trim()) === name,
  )!;
const click = (name: string) => act(async () => button(name).click());
const openTab = (name: string) =>
  act(async () =>
    [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
      .find((tab) => tab.textContent === name)!
      .click(),
  );
const heading = () => container.querySelector('.signup-header h2')?.textContent;
const focused = () => document.activeElement?.getAttribute('name');
const pause = (ms = USERNAME_CHECK_DELAY_MS) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
/** The Back of the browser or phone. */
const pressBack = () =>
  act(async () => {
    window.history.back();
    await vi.advanceTimersByTimeAsync(10);
  });
/** What a screen reader reads after the field's own name. */
const described = (name: string) =>
  (field(name).getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');
const announced = () =>
  [...container.querySelectorAll('.sr-only[role="status"]')]
    .map((item) => item.textContent)
    .filter(Boolean)
    .join(' ');
/** The form takes its own history entry out before it hands over, which jsdom does on a later task. */
const eventually = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => {});
    check();
  });

/** What live regions say from here on, repeats included. */
function listen() {
  const heard: string[] = [];
  new MutationObserver((changes) => {
    const regions = changes.map(({ target }) =>
      (target instanceof Element ? target : target.parentElement)?.closest('[role="status"]'),
    );
    for (const region of new Set(regions))
      if (region?.isConnected && region.textContent) heard.push(region.textContent);
  }).observe(container, { subtree: true, childList: true, characterData: true });
  return heard;
}

async function type(name: string, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      field(name),
      value,
    );
    field(name).dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function press(name: string, key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  await act(async () => {
    field(name).dispatchEvent(event);
    // A browser submits the form when Return is not handled.
    if (!event.defaultPrevented) field(name).form!.requestSubmit();
  });
}

async function toSecondStep(name = 'Sam Sample') {
  await open();
  await type('invite-code', 'code');
  await type('name', name);
  await click('Continue');
}

describe('the profile step', () => {
  it('shows how friends will see the person as they type', async () => {
    await open();
    const preview = () => container.querySelector('.signup-preview')!.textContent;
    expect(preview()).toContain('Your name@username');
    await type('name', '  Sam   Sample ');
    expect(preview()).toBe('SHow friends will see youSam Sample@sam.sample');
    await type('name', '🔥 李娜');
    expect(preview()).toBe('🔥How friends will see you🔥 李娜You choose your @username next');
  });

  it('checks the invite code and name before going on, and creates nothing', async () => {
    await toSecondStep();
    expect(check).toHaveBeenCalledExactlyOnceWith(
      { invite_code: 'code', display_name: 'Sam Sample', username: 'sam.sample' },
      expect.any(AbortSignal),
    );
    expect(register).not.toHaveBeenCalled();
    expect(askForPush).not.toHaveBeenCalled();
    expect(heading()).toBe("Step 2 of 2 How you'll sign in");
    expect(announced()).toBe("Step 2 of 2: How you'll sign in @sam.sample is available.");
    // The username is done, so the password is next.
    expect(field('username').value).toBe('sam.sample');
    expect(focused()).toBe('password');
  });

  it('names each missing answer beside its field without asking the server', async () => {
    await open();
    await click('Continue');
    expect(described('invite-code')).toBe('Enter the invite code you were given.');
    expect(described('name')).toBe('Enter a name to show in the app.');
    expect(field('name').getAttribute('aria-invalid')).toBe('true');
    expect(focused()).toBe('invite-code');
    expect(check).not.toHaveBeenCalled();
  });

  it('stays put when the invite code is wrong or has been changed', async () => {
    check.mockRejectedValue(new ApiError('x', 'invalid_invite_code', 403));
    await toSecondStep();
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(described('invite-code')).toBe(
      "That invite code isn't valid. Check it, or ask whoever invited you for the current one.",
    );
    expect(focused()).toBe('invite-code');
    expect(field('name').value).toBe('Sam Sample');
    // Typing clears the message about the old code.
    await type('invite-code', 'new code');
    expect(field('invite-code').getAttribute('aria-invalid')).toBe('false');
  });

  it('asks for an invite code the form did not know about', async () => {
    check.mockRejectedValueOnce(new ApiError('x', 'invalid_invite_code', 403));
    await open(null);
    expect(field('invite-code')).toBeNull();
    await type('name', 'Sam Sample');
    await click('Continue');
    expect(described('invite-code')).toBe('Enter the invite code you were given.');
    expect(focused()).toBe('invite-code');
  });

  it('says a profile name is taken before the second step', async () => {
    taken.add('Sam Sample');
    await toSecondStep();
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(described('name')).toContain('Add a surname, initial or nickname.');
    expect(focused()).toBe('name');
  });

  it.each([
    [new TypeError('Failed to fetch'), 'Cannot reach the server. Check your connection'],
    [new ApiError('x', 'too_many_attempts', 429), 'Too many attempts. Wait a few minutes'],
    [new ApiError('x', 'registration_closed', 403), 'New accounts are not being accepted'],
  ])('waits here after %s, which registering would meet too', async (reason, message) => {
    check.mockRejectedValueOnce(reason);
    await toSecondStep();
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(message);
    await click('Continue');
    expect(heading()).toBe("Step 2 of 2 How you'll sign in");
  });

  it('drops the answer to a check that typing has overtaken', async () => {
    let answerNow!: (value: SignupCheck) => void;
    check.mockImplementationOnce(() => new Promise((resolve) => (answerNow = resolve)));
    await toSecondStep();
    expect(container.querySelector('.auth-submit')?.textContent).toBe('Checking…');
    await type('invite-code', 'another code');
    await act(async () => answerNow(answer({ invite_code: 'code' })));
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(container.querySelector('.auth-submit')?.textContent).toBe('Continue');
  });
});

describe('the username', () => {
  it('starts free when the one made from the name is taken, and says why', async () => {
    taken.add('sam.sample');
    await toSecondStep();
    expect(field('username').value).toBe('sam.sample2');
    expect(described('username')).toContain('@sam.sample is taken. This one is free.');
    expect(announced()).toContain('@sam.sample2 is available.');
    expect(focused()).toBe('password');
    // It was already checked.
    await pause();
    expect(check).toHaveBeenCalledOnce();
  });

  it('is left to the person when the name gives no suggestion', async () => {
    await toSecondStep('李娜');
    expect(field('username').value).toBe('');
    expect(focused()).toBe('username');
    expect(button('Edit username')).toBeUndefined();
    await pause(500);
    await click('Create account');
    expect(described('username')).toBe(
      'Choose a username. Use 3 to 32 letters, numbers, dots, underscores or hyphens.',
    );
    expect(described('password')).toBe('Use at least 10 characters.');
    expect(focused()).toBe('username');
    expect(register).not.toHaveBeenCalled();
  });

  it('can be edited, and is checked once typing pauses', async () => {
    await toSecondStep();
    await click('Edit username');
    expect(focused()).toBe('username');
    await type('username', 'lif');
    await pause(100);
    await type('username', 'lifter');
    expect(container.querySelector('.signup-availability')?.textContent).toBe('Checking…');
    expect(announced()).not.toContain('available');
    await pause();
    expect(check).toHaveBeenCalledTimes(2);
    expect(check).toHaveBeenLastCalledWith(
      { invite_code: 'code', username: 'lifter' },
      expect.any(AbortSignal),
    );
    expect(announced()).toContain('@lifter is available.');
  });

  it('says so when it is taken and swaps to a free one in one tap', async () => {
    taken.add('lifter');
    await toSecondStep();
    await type('username', 'Lifter');
    await pause();
    expect(described('username')).toBe('@lifter is taken.');
    expect(field('username').getAttribute('aria-invalid')).toBe('true');
    expect(announced()).toContain('@lifter is taken. @lifter2 is available.');

    await type('password', PASSWORD);
    await click('Create account');
    expect(register).not.toHaveBeenCalled();
    expect(focused()).toBe('username');

    await click('Use lifter2');
    expect(field('username').value).toBe('lifter2');
    expect(container.querySelector('.signup-availability')?.textContent).toBe('Available');
    expect(document.activeElement).toBe(button('Create account'));
    await click('Create account');
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ username: 'lifter2' }));
  });

  it('ignores the answer about an earlier spelling', async () => {
    taken.add('lifter');
    await toSecondStep();
    let answerLate!: () => void;
    check.mockImplementationOnce(
      (payload) => new Promise((resolve) => (answerLate = () => resolve(answer(payload)))),
    );
    await type('username', 'lifter');
    await pause();
    await type('username', 'lifter90');
    await act(async () => answerLate());
    expect(container.querySelector('.signup-availability')?.textContent).toBe('Checking…');
    await pause();
    expect(container.querySelector('.signup-availability')?.textContent).toBe('Available');
  });

  it('points out letters the rules do not allow while typing, without checking them', async () => {
    await toSecondStep();
    await type('username', 'josé');
    expect(described('username')).toContain('Use only letters a to z');
    await type('username', 'jo');
    expect(field('username').getAttribute('aria-invalid')).toBe('false');
    await pause();
    expect(check).toHaveBeenCalledOnce();
  });

  it.each([
    ['offline', new TypeError('Failed to fetch')],
    ['on an older server', new ApiError('Not found', 'not_found', 404)],
    ['past the limit', new ApiError('x', 'too_many_checks', 429)],
  ])('does not hold anyone up when it cannot be checked %s', async (_, reason) => {
    await toSecondStep();
    check.mockRejectedValue(reason);
    await type('username', 'lifter');
    await pause();
    expect(described('username')).toContain("Couldn't check if it's free. You can still go on.");
    await type('password', PASSWORD);
    await click('Create account');
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ username: 'lifter' }));
  });

  it('stops asking once the server refuses, so a changed code costs one attempt', async () => {
    await toSecondStep();
    check.mockRejectedValue(new ApiError('x', 'invalid_invite_code', 403));
    await type('username', 'lifter');
    await pause();
    await type('username', 'lifter9');
    await pause();
    await type('username', 'lifter90');
    await pause();
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('goes on to the second step without the check on an older server', async () => {
    check.mockRejectedValue(new ApiError('Not found', 'not_found', 404));
    await toSecondStep();
    expect(heading()).toBe("Step 2 of 2 How you'll sign in");
    expect(field('username').value).toBe('sam.sample');
    await pause();
    expect(check).toHaveBeenCalledOnce();
  });
});

describe('a username too long for its field', () => {
  it('shows it in full below, unless an error names it already', async () => {
    const long = 'maximiliana.wolfeschlegelsteinha';
    // jsdom measures nothing: about 20 letters fit.
    const room = vi.spyOn(HTMLInputElement.prototype, 'clientWidth', 'get').mockReturnValue(20);
    const needed = vi.spyOn(HTMLInputElement.prototype, 'scrollWidth', 'get');
    needed.mockImplementation(function (this: HTMLInputElement) {
      return Math.max(20, this.value.length);
    });
    await toSecondStep();
    const full = () => container.querySelector('.signup-full-username')?.textContent;
    expect(full()).toBeUndefined();
    await type('username', long);
    await pause();
    expect(full()).toBe(`@${long}`);

    taken.add(`${long.slice(0, -1)}b`);
    await type('username', `${long.slice(0, -1)}b`);
    await pause();
    expect(full()).toBeUndefined();
    expect(described('username')).toBe(`@${long.slice(0, -1)}b is taken.`);
    room.mockRestore();
    needed.mockRestore();
  });
});

describe('a check that finds sign-up refused on the second step', () => {
  it.each([
    ['invalid_invite_code', 403, 'That invite code has stopped working. Go back and enter'],
    ['registration_closed', 403, 'New accounts are not being accepted right now.'],
    ['too_many_attempts', 429, 'Too many attempts. Wait a few minutes'],
  ])('says so for %s, not that the person can go on', async (code, status, message) => {
    await toSecondStep();
    check.mockRejectedValue(new ApiError('x', code, status));
    await type('username', 'lifter');
    await pause();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(message);
    expect(container.textContent).not.toContain('You can still go on');
    // It stays while the username changes, since that does not help.
    await type('username', 'lifter9');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(message);

    // A check that works again takes it away.
    check.mockImplementation((payload) => Promise.resolve(answer(payload)));
    await click('Back to your profile');
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await click('Continue');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});

describe('telling screen readers about problems', () => {
  it('announces a problem each time, also when focus is on its field already', async () => {
    await open();
    await type('invite-code', 'wrong');
    field('name').focus();
    const heard = listen();
    await press('name', 'Enter');
    await press('name', 'Enter');
    expect(heard).toEqual(Array(2).fill('Enter a name to show in the app.'));

    await type('name', 'Sam Sample');
    check.mockRejectedValue(new ApiError('x', 'invalid_invite_code', 403));
    heard.length = 0;
    await press('name', 'Enter');
    await press('invite-code', 'Enter');
    expect(heard).toEqual(Array(2).fill(expect.stringContaining("That invite code isn't valid.")));

    check.mockResolvedValue({ display_name_available: false });
    field('name').focus();
    heard.length = 0;
    await press('name', 'Enter');
    await press('name', 'Enter');
    expect(heard).toEqual(Array(2).fill(expect.stringContaining('already uses that name')));
  });

  it('announces a short password and letters that are not allowed', async () => {
    await toSecondStep();
    await type('password', 'short');
    const heard = listen();
    await press('password', 'Enter');
    await press('password', 'Enter');
    expect(heard).toEqual(Array(2).fill('Use at least 10 characters.'));

    heard.length = 0;
    await type('username', 'bad name');
    await type('username', 'bad names');
    // Once, not for every letter that follows.
    expect(heard).toEqual([expect.stringContaining('with no spaces')]);
  });
});

describe('the Back of the browser or phone', () => {
  it('returns to the first step with everything kept', async () => {
    await open();
    const entries = window.history.length;
    await type('invite-code', 'code');
    await type('name', 'Sam Sample');
    await click('Continue');
    await type('username', 'lifter');
    await type('password', PASSWORD);
    await pressBack();
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(document.activeElement?.tagName).toBe('H2');
    expect(field('name').value).toBe('Sam Sample');

    // Each time, without piling up entries.
    await click('Continue');
    expect(field('username').value).toBe('lifter');
    expect(field('password').value).toBe(PASSWORD);
    await pressBack();
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(window.history.length).toBeLessThanOrEqual(entries + 1);
  });

  it('leaves nothing behind when the step is left another way', async () => {
    const before = window.history.state as unknown;
    await toSecondStep();
    expect(window.history.state).not.toEqual(before);
    await click('Back to your profile');
    await eventually(() => expect(window.history.state).toEqual(before));
    expect(heading()).toBe('Step 1 of 2 Your profile');

    await click('Continue');
    await openTab('Sign in');
    await eventually(() => expect(window.history.state).toEqual(before));
    // Straight back to the second step, which stays open and can be left with Back again.
    await openTab('Create account');
    await openTab('Sign in');
    await openTab('Create account');
    await eventually(() => expect(window.history.state).not.toEqual(before));
    expect(heading()).toBe("Step 2 of 2 How you'll sign in");
    await pressBack();
    expect(heading()).toBe('Step 1 of 2 Your profile');
  });

  it('stays while the account is being created, and is gone before the app takes over', async () => {
    const before = window.history.state as unknown;
    await toSecondStep();
    await type('password', PASSWORD);
    let created!: () => void;
    register.mockImplementationOnce(() => new Promise((done) => (created = () => done(user))));
    let left: unknown = 'not called';
    signedIn.mockImplementation(() => void (left = window.history.state));
    await click('Create account');
    await pressBack();
    expect(heading()).toBe("Step 2 of 2 How you'll sign in");
    await act(async () => created());
    await eventually(() => expect(left).toEqual(before));
  });
});

describe('going back', () => {
  it('still asks for a password that is too short', async () => {
    await toSecondStep();
    await type('password', 'short');
    await click('Back to your profile');
    await click('Continue');
    expect(focused()).toBe('password');
  });

  it('suggests a username again once it was cleared', async () => {
    await toSecondStep();
    await type('username', '');
    await click('Back to your profile');
    expect(container.querySelector('.signup-preview')?.textContent).toContain('@sam.sample');
    await click('Continue');
    expect(field('username').value).toBe('sam.sample');
  });

  it('keeps everything and lets an untouched username follow the new name', async () => {
    await toSecondStep();
    await type('password', PASSWORD);
    await click('Back to your profile');
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(document.activeElement?.tagName).toBe('H2');
    expect(field('invite-code').value).toBe('code');
    expect(field('name').value).toBe('Sam Sample');

    await type('name', 'Jordan Reyes');
    await click('Continue');
    expect(field('username').value).toBe('jordan.reyes');
    expect(field('password').value).toBe(PASSWORD);
    // Nothing is left to fill in.
    expect(document.activeElement).toBe(button('Create account'));
  });

  it('never replaces a username the person edited', async () => {
    await toSecondStep();
    await type('username', 'lifter');
    await click('Back to your profile');
    await type('name', 'Jordan Reyes');
    expect(container.querySelector('.signup-preview')?.textContent).toContain('@lifter');
    taken.add('lifter');
    await click('Continue');
    // Not even when it has been taken meanwhile: the free one is offered instead.
    expect(field('username').value).toBe('lifter');
    expect(focused()).toBe('username');
    expect(button('Use lifter2')).toBeDefined();
  });

  it('keeps everything while the person looks at the Sign in tab', async () => {
    await toSecondStep();
    await type('username', 'lifter');
    await type('password', PASSWORD);
    await openTab('Sign in');
    // Their own username comes along, in case the account exists; the new password does not.
    expect(field('username').value).toBe('lifter');
    expect(field('password').value).toBe('');
    await openTab('Create account');
    expect(heading()).toBe("Step 2 of 2 How you'll sign in");
    expect(field('username').value).toBe('lifter');
    expect(field('password').value).toBe(PASSWORD);
  });
});

describe('creating the account', () => {
  it('ignores the second tap of a double tap on Continue', async () => {
    await toSecondStep();
    await click('Create account');
    expect(field('password').getAttribute('aria-invalid')).not.toBe('true');

    // With the password typed already, it would create the account under a username never shown.
    await type('password', PASSWORD);
    await click('Back to your profile');
    await type('name', 'Robin Race');
    await click('Continue');
    await click('Create account');
    expect(heading()).toBe("Step 2 of 2 How you'll sign in");
    expect(register).not.toHaveBeenCalled();
    await pause(500);
    await click('Create account');
    expect(register).toHaveBeenCalledOnce();
  });

  it('works with the keyboard alone', async () => {
    await open();
    field('invite-code').focus();
    await type('invite-code', 'code');
    await press('invite-code', 'Enter');
    expect(focused()).toBe('name');
    await type('name', 'Sam Sample');
    await press('name', 'Enter');
    expect(focused()).toBe('password');
    await type('password', PASSWORD);
    await press('password', 'Enter');
    expect(register).toHaveBeenCalledExactlyOnceWith({
      username: 'sam.sample',
      password: PASSWORD,
      display_name: 'Sam Sample',
      invite_code: 'code',
    });
    expect(askForPush).toHaveBeenCalledOnce();
    await eventually(() => expect(signedIn).toHaveBeenCalledExactlyOnceWith(user));
  });

  it('gives password managers one form with the username and new password', async () => {
    await toSecondStep();
    const form = field('password').form!;
    expect([...form.querySelectorAll('input')].map((input) => input.autocomplete)).toEqual([
      'username',
      'new-password',
    ]);
    let present = false;
    register.mockImplementation(() => {
      present = container.contains(form) && field('username').value === 'sam.sample';
      return Promise.resolve(user);
    });
    await type('password', PASSWORD);
    await click('Create account');
    expect(present).toBe(true);
    expect(container.contains(form)).toBe(true);
  });

  it('refuses a short password beside its field', async () => {
    await toSecondStep();
    await type('password', 'too short');
    await click('Create account');
    expect(described('password')).toBe('Use at least 10 characters.');
    expect(focused()).toBe('password');
    expect(register).not.toHaveBeenCalled();
    expect(askForPush).not.toHaveBeenCalled();
  });

  it('offers a free username when it was taken in the meantime', async () => {
    await toSecondStep();
    await type('password', PASSWORD);
    taken.add('sam.sample');
    register.mockRejectedValueOnce(new ApiError('x', 'username_taken', 409));
    await click('Create account');
    expect(described('username')).toBe("@sam.sample is taken. If that's you, sign in instead.");
    expect(focused()).toBe('username');
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await pause(0);
    await click('Use sam.sample2');
    await click('Create account');
    expect(register).toHaveBeenLastCalledWith(
      expect.objectContaining({ username: 'sam.sample2', password: PASSWORD }),
    );
    await eventually(() => expect(signedIn).toHaveBeenCalledOnce());
  });

  it('offers to sign in when an account was created without its reply arriving', async () => {
    await toSecondStep();
    await type('password', PASSWORD);
    // The server creates the account, but the connection drops before it can say so.
    register.mockImplementationOnce(() => {
      taken.add('sam.sample');
      return Promise.reject(new TypeError('Failed to fetch'));
    });
    await click('Create account');
    register.mockRejectedValueOnce(new ApiError('x', 'username_taken', 409));
    await click('Create account');
    await pause(0);
    expect(described('username')).toBe("@sam.sample is taken. If that's you, sign in instead.");
    expect(announced()).toContain(
      "@sam.sample is taken. If that's you, sign in instead. @sam.sample2 is available.",
    );

    await click('Sign in instead');
    expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
      'Sign in',
    );
    expect(field('username').value).toBe('sam.sample');
    expect(field('password').value).toBe(PASSWORD);
    expect(field('password').autocomplete).toBe('current-password');
  });

  it('takes the suggested username to the Sign in tab once registering found it taken', async () => {
    await toSecondStep();
    await openTab('Sign in');
    // Only suggested so far, so it says nothing about an account of theirs.
    expect(field('username').value).toBe('');
    await openTab('Create account');
    await type('password', PASSWORD);
    taken.add('sam.sample');
    register.mockRejectedValueOnce(new ApiError('x', 'username_taken', 409));
    await click('Create account');
    await pause(0);
    await click('Use sam.sample2');
    // A check alone never suggests that a taken username is theirs.
    expect(button('Sign in instead')).toBeUndefined();
    await openTab('Sign in');
    expect(field('username').value).toBe('sam.sample');
  });

  it('says nothing is being checked while the account is being created', async () => {
    await toSecondStep();
    await type('password', PASSWORD);
    await type('username', 'lifter');
    register.mockImplementationOnce(() => new Promise(() => {}));
    await click('Create account');
    expect(container.querySelector('.auth-submit')?.textContent).toBe('Creating account…');
    expect(container.querySelector('.signup-availability')).toBeNull();
  });

  it('says how to change a taken username when no free one can be looked up', async () => {
    await toSecondStep();
    await type('password', PASSWORD);
    register.mockRejectedValueOnce(new ApiError('x', 'username_taken', 409));
    check.mockRejectedValue(new TypeError('Failed to fetch'));
    await click('Create account');
    await pause(0);
    expect(described('username')).toBe(
      "@sam.sample is taken. If that's you, sign in instead. Try adding a number or an initial.",
    );
  });

  it.each([
    ['display_name_taken', 409, 'name', 'Add a surname, initial or nickname.'],
    ['invalid_invite_code', 403, 'invite-code', 'ask whoever invited you for the current one.'],
  ])('returns to the first step for %s, keeping everything', async (code, status, name, text) => {
    await toSecondStep();
    await type('username', 'lifter');
    await type('password', PASSWORD);
    register.mockRejectedValueOnce(new ApiError('x', code, status));
    await click('Create account');
    expect(heading()).toBe('Step 1 of 2 Your profile');
    expect(described(name)).toContain(text);
    expect(focused()).toBe(name);

    await type(name, 'Another Answer');
    await click('Continue');
    expect(field('username').value).toBe('lifter');
    expect(field('password').value).toBe(PASSWORD);
  });

  it('keeps the form ready to try again when the server cannot be reached', async () => {
    await toSecondStep();
    await type('password', PASSWORD);
    register.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await click('Create account');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Cannot reach the server.',
    );
    await click('Create account');
    await eventually(() => expect(signedIn).toHaveBeenCalledOnce());
  });
});
