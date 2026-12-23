// The rules of the two-step sign-up: what each step asks for, what follows from what, and where
// each refusal belongs. Shared by the web and the native app (mobile/), so keep this file free of
// packages and browser APIs: the app bundles it as it is.

import {
  authErrorText,
  profileNameError,
  validateNewPassword,
  validateUsername,
  type AuthFieldErrors,
  type AuthFormValues,
} from './authRules';
import { suggestUsername } from './usernameSuggestion';

export type SignupStep = 'profile' | 'sign-in';

export const SIGNUP_STEPS: Record<SignupStep, { number: number; title: string }> = {
  profile: { number: 1, title: 'Your profile' },
  'sign-in': { number: 2, title: "How you'll sign in" },
};

export const PROFILE_NAME_HINT = 'What friends see on your profile.';
export const SIGNUP_USERNAME_HINT = "You'll sign in with this. Friends can use it to find you.";
/** Shown while there is no username to go by. */
export const USERNAME_RULE = 'Use 3 to 32 letters, numbers, dots, underscores or hyphens.';
/** The longest name and invite code the server accepts. */
export const MAX_PROFILE_NAME_LENGTH = 80;
export const MAX_INVITE_CODE_LENGTH = 200;

/** Everything typed so far. It outlives going back a step and looking at the Sign in tab. */
export interface SignupDraft extends AuthFormValues {
  step: SignupStep;
  /** The person typed or picked the username, so it no longer follows the profile name. */
  usernameChosen: boolean;
}

export function newSignup(inviteCode = ''): SignupDraft {
  return {
    step: 'profile',
    displayName: '',
    username: '',
    usernameChosen: false,
    password: '',
    inviteCode,
  };
}

/** A new profile name brings a new suggested username, unless the person chose their own. */
export function withProfileName(draft: SignupDraft, displayName: string): SignupDraft {
  return {
    ...draft,
    displayName,
    username: draft.usernameChosen ? draft.username : (suggestUsername(displayName) ?? ''),
  };
}

/** The username the person typed or picked. Clearing it asks for a suggestion again. */
export function withUsername(draft: SignupDraft, username: string): SignupDraft {
  return { ...draft, username, usernameChosen: username.trim() !== '' };
}

/** The username as the server compares it, or null while it breaks the rules. */
export function checkableUsername(username: string): string | null {
  return validateUsername(username) === null ? username.trim().toLowerCase() : null;
}

/** What is wrong with a username and how to fix it, or null when it follows the rules. */
export function usernameProblem(username: string): string | null {
  const wanted = username.trim();
  if (!wanted) return 'Choose a username.';
  if (!/^[a-zA-Z0-9._-]+$/.test(wanted))
    return 'Use only letters a to z, numbers, dots, underscores and hyphens, with no spaces.';
  if (!/^[a-zA-Z0-9]/.test(wanted)) return 'Start with a letter or number.';
  if (wanted.length < 3) return 'Use at least 3 characters.';
  return validateUsername(wanted) === null ? null : 'Use 32 characters or fewer.';
}

/** A problem that typing more will not fix, so it is worth saying before the person is done. */
export function usernameTypingProblem(username: string): string | null {
  const wanted = username.trim();
  return wanted && !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(wanted) ? usernameProblem(wanted) : null;
}

export function profileStepErrors(
  draft: SignupDraft,
  { inviteCodeRequired }: { inviteCodeRequired: boolean },
): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  if (inviteCodeRequired && !draft.inviteCode.trim()) errors.inviteCode = MISSING_INVITE_CODE;
  const nameError = profileNameError(draft.displayName);
  if (nameError) errors.displayName = nameError;
  return errors;
}

export function signInStepErrors(draft: SignupDraft): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const username = usernameProblem(draft.username);
  if (username) errors.username = username;
  const password = validateNewPassword(draft.password);
  if (password) errors.password = password;
  return errors;
}

const MISSING_INVITE_CODE = 'Enter the invite code you were given.';
// The server has one code, which its owner can change, so an old code fails like a wrong one.
const WRONG_INVITE_CODE =
  "That invite code isn't valid. Check it, or ask whoever invited you for the current one.";

export interface SignupRefusal {
  /** The step to show, or null when the refusal is not about something typed in a step. */
  step: SignupStep | null;
  fieldErrors: AuthFieldErrors;
  /** Shown above the button when no field is to blame. */
  message: string | null;
}

/** Where a refusal by the sign-up check or by registering belongs, and what to say there. */
export function signupRefusal(
  { code, message }: { code?: string; message: string },
  draft: SignupDraft,
): SignupRefusal {
  switch (code) {
    case 'invalid_invite_code':
      return {
        step: 'profile',
        // An empty code means the form did not know that this server asks for one.
        fieldErrors: {
          inviteCode: draft.inviteCode.trim() ? WRONG_INVITE_CODE : MISSING_INVITE_CODE,
        },
        message: null,
      };
    case 'display_name_taken':
      return {
        step: 'profile',
        fieldErrors: { displayName: authErrorText({ status: 409, code, message }) },
        message: null,
      };
    case 'username_taken':
      return {
        step: 'sign-in',
        fieldErrors: { username: usernameTakenText(draft.username) },
        message: null,
      };
    default:
      return { step: null, fieldErrors: {}, message };
  }
}

/** `suggestion` is a free username like it, or null when there is none to offer. */
export function usernameTakenText(username: string, suggestion?: string | null): string {
  const taken = `@${username.trim().toLowerCase()} is taken.`;
  return suggestion === null ? `${taken} Try adding a number or an initial.` : taken;
}

/** Refusals of the sign-up check that registering would repeat, so there is no point going on. */
const FINAL_REFUSALS = new Set([
  'invalid_invite_code',
  'registration_closed',
  'setup_required',
  'too_many_attempts',
]);

/**
 * Whether a refused sign-up check stops the person where they are. Anything else, such as an
 * older server without the check or too many checks from this address, lets them go on:
 * registering decides.
 */
export function signupCheckIsFinal(code: string | undefined): boolean {
  return FINAL_REFUSALS.has(code ?? '');
}
