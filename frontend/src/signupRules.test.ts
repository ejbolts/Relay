import { describe, expect, it } from 'vitest';
import { validateUsername } from './authRules';
import {
  atStep,
  checkableUsername,
  lateRefusalText,
  newSignup,
  profileStepErrors,
  signInStepErrors,
  signupCheckIsFinal,
  signupRefusal,
  usernameProblem,
  usernameTakenText,
  usernameToSignInWith,
  usernameTypingProblem,
  withProfileName,
  withUsername,
} from './signupRules';

describe('the username while the profile name changes', () => {
  it('follows the name until the person chooses their own', () => {
    let draft = withProfileName(newSignup('code'), 'Sam Sample');
    expect(draft).toMatchObject({ displayName: 'Sam Sample', username: 'sam.sample' });
    draft = withProfileName(draft, 'Sam Example');
    expect(draft.username).toBe('sam.example');

    draft = withProfileName(withUsername(draft, 'lifter'), 'Someone Else');
    expect(draft).toMatchObject({ displayName: 'Someone Else', username: 'lifter' });
    expect(draft.inviteCode).toBe('code');
  });

  it('is empty when the name gives nothing to suggest, and suggested again once cleared', () => {
    expect(withProfileName(newSignup(), '李娜').username).toBe('');
    // A name that stops giving a suggestion does not keep the last one.
    expect(withProfileName(withProfileName(newSignup(), 'Sam'), 'Sa').username).toBe('');
    const cleared = withUsername(withUsername(newSignup(), 'lifter'), ' ');
    expect(withProfileName(cleared, 'Sam Sample').username).toBe('sam.sample');
  });
});

describe('moving between the steps', () => {
  it('keeps everything, and suggests a username again once it was cleared', () => {
    const draft = { ...withProfileName(newSignup('code'), 'Sam Sample'), password: 'typed' };
    expect(atStep(draft, 'sign-in')).toEqual({ ...draft, step: 'sign-in' });

    const edited = atStep(withUsername(draft, 'lifter'), 'sign-in');
    expect(atStep(edited, 'profile')).toEqual({ ...edited, step: 'profile' });
    const swapped = { ...atStep(draft, 'sign-in'), username: 'sam.sample2' };
    expect(atStep(swapped, 'profile').username).toBe('sam.sample2');

    const cleared = atStep(withUsername(edited, '  '), 'profile');
    expect(cleared).toMatchObject({ username: 'sam.sample', usernameChosen: false });
    expect(cleared.password).toBe('typed');
  });

  it('carries only a username that may be an account of theirs to signing in', () => {
    const draft = withProfileName(newSignup(), 'Sam Sample');
    expect(usernameToSignInWith(draft)).toBe('');
    expect(usernameToSignInWith(withUsername(draft, 'lifter'))).toBe('lifter');
    // Registering found the suggested one taken, and the person then picked another.
    const refused = { ...draft, takenUsername: 'sam.sample' };
    expect(usernameToSignInWith(withUsername(refused, 'sam.sample2'))).toBe('sam.sample');
  });
});

describe('username problems', () => {
  it.each([
    ['', 'Choose a username.'],
    ['sa', 'Use at least 3 characters.'],
    ['.sam', 'Start with a letter or number.'],
    ['sam sample', /no spaces/],
    ['josé', /letters a to z/],
    ['sam@example.com', /letters a to z/],
    ['x'.repeat(33), 'Use 32 characters or fewer.'],
  ])('says how to fix "%s"', (username, problem) => {
    expect(usernameProblem(username)).toMatch(problem);
  });

  it('agrees with the username rules', () => {
    for (const username of ['abc', '123', ' Lift.er_01-2 ', 'a'.repeat(32), 'ab', '-ab', 'ßab', ''])
      expect(usernameProblem(username) === null, username).toBe(
        validateUsername(username) === null,
      );
  });

  it('only mentions what more typing will not fix while the person types', () => {
    expect(usernameTypingProblem('')).toBeNull();
    expect(usernameTypingProblem('sa')).toBeNull();
    expect(usernameTypingProblem('sam ')).toBeNull();
    expect(usernameTypingProblem('sam s')).toMatch(/no spaces/);
    expect(usernameTypingProblem('.')).toBe('Start with a letter or number.');
  });

  it('compares usernames the way the server does', () => {
    expect(checkableUsername(' Sam.Sample ')).toBe('sam.sample');
    expect(checkableUsername('sa')).toBeNull();
  });
});

describe('what each step needs', () => {
  it('asks for the invite code and name first, then the username and password', () => {
    const empty = newSignup();
    expect(profileStepErrors(empty, { inviteCodeRequired: true })).toEqual({
      inviteCode: 'Enter the invite code you were given.',
      displayName: 'Enter a name to show in the app.',
    });
    expect(profileStepErrors(empty, { inviteCodeRequired: false })).toEqual({
      displayName: 'Enter a name to show in the app.',
    });
    expect(signInStepErrors({ ...empty, password: '123456789' })).toEqual({
      username: 'Choose a username.',
      password: 'Use at least 10 characters.',
    });
    expect(signInStepErrors({ ...empty, username: 'sam', password: '1234567890' })).toEqual({});
  });
});

describe('where refusals go', () => {
  const draft = { ...newSignup('old code'), username: ' Sam ' };

  it('puts invite code and name refusals on the first step', () => {
    expect(signupRefusal({ code: 'invalid_invite_code', message: 'x' }, draft)).toEqual({
      step: 'profile',
      fieldErrors: {
        inviteCode:
          "That invite code isn't valid. Check it, or ask whoever invited you for the current one.",
      },
      message: null,
    });
    // The server asks for a code this form did not know about.
    expect(
      signupRefusal({ code: 'invalid_invite_code', message: 'x' }, { ...draft, inviteCode: ' ' })
        .fieldErrors.inviteCode,
    ).toBe('Enter the invite code you were given.');
    expect(signupRefusal({ code: 'display_name_taken', message: 'x' }, draft)).toMatchObject({
      step: 'profile',
      fieldErrors: { displayName: expect.stringContaining('Add a surname, initial or nickname') },
    });
  });

  it('puts a taken username on the second step', () => {
    expect(signupRefusal({ code: 'username_taken', message: 'x' }, draft)).toEqual({
      step: 'sign-in',
      fieldErrors: { username: '@sam is taken.' },
      message: null,
    });
    expect(usernameTakenText('sam', 'sam2')).toBe('@sam is taken.');
    expect(usernameTakenText('sam', null)).toContain('Try adding a number');
    expect(usernameTakenText('sam', 'sam2', true)).toBe(
      "@sam is taken. If that's you, sign in instead.",
    );
  });

  it('keeps any other refusal beside the button', () => {
    expect(signupRefusal({ code: 'registration_closed', message: 'Closed.' }, draft)).toEqual({
      step: null,
      fieldErrors: {},
      message: 'Closed.',
    });
  });

  it('says on the second step what a check there found out', () => {
    expect(lateRefusalText({ code: 'invalid_invite_code', message: 'x' })).toBe(
      'That invite code has stopped working. Go back and enter the current one.',
    );
    expect(lateRefusalText({ code: 'registration_closed', message: 'Closed.' })).toBe('Closed.');
  });

  it('only stops at a check that registering would repeat', () => {
    expect(signupCheckIsFinal('invalid_invite_code')).toBe(true);
    expect(signupCheckIsFinal('registration_closed')).toBe(true);
    expect(signupCheckIsFinal('setup_required')).toBe(true);
    expect(signupCheckIsFinal('too_many_attempts')).toBe(true);
    expect(signupCheckIsFinal('too_many_checks')).toBe(false);
    expect(signupCheckIsFinal('not_found')).toBe(false);
    expect(signupCheckIsFinal(undefined)).toBe(false);
  });
});
