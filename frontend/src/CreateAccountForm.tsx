import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { submitAuthForm, type AuthSubmitResult } from './authForm';
import { validateNewPassword, type AuthFieldErrors } from './authRules';
import { Spinner } from './AuthField';
import { advanceOnEnter } from './authFields';
import { Icon } from './Icon';
import { requestPhonePushPermissionFromTap } from './push';
import { checkSignup, type SignupCheckResult } from './signupCheck';
import {
  atStep,
  checkableUsername,
  profileStepErrors,
  SIGNUP_STEPS,
  signInStepErrors,
  signupRefusal,
  USERNAME_RULE,
  usernameTakenText,
  usernameTypingProblem,
  withProfileName,
  withUsername,
  type SignupDraft,
} from './signupRules';
import { closeSecondStep, useSecondStepBack } from './secondStepHistory';
import { SignupProfileFields, SignupSignInFields, type SignupFieldIds } from './SignupSteps';
import type { AuthConfig } from './types';
import { useUsernameCheck } from './useUsernameCheck';

type Created = Extract<AuthSubmitResult, { ok: true }>;
type FocusTarget = keyof SignupFieldIds | 'heading' | 'submit';

const FIELD_ORDER: { field: keyof AuthFieldErrors; id: keyof SignupFieldIds }[] = [
  { field: 'inviteCode', id: 'invite' },
  { field: 'displayName', id: 'name' },
  { field: 'username', id: 'username' },
  { field: 'password', id: 'password' },
];

/** A second tap or Return this soon after the second step opened was meant for the first. */
const DOUBLE_TAP_MS = 500;
const UNCHECKED = "Couldn't check if it's free. You can still go on.";

/**
 * Creating an account in two steps: the profile friends see, then how the person signs in. The
 * invite code and profile name are checked before the second step, so nobody fills it in for
 * nothing. Registering still decides, and whatever it refuses shows beside its field.
 */
export function CreateAccountForm({
  draft,
  onDraft,
  config,
  busy,
  onBusy,
  onCreated,
  onSignIn,
  onSampleProfile,
}: {
  draft: SignupDraft;
  onDraft: (update: (draft: SignupDraft) => SignupDraft) => void;
  config: AuthConfig;
  /** The account is being created, or the screen is leaving. */
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onCreated: (result: Created) => Promise<void>;
  /** The username turned out to be the person's own account. */
  onSignIn: (username: string, password: string) => void;
  onSampleProfile: () => void;
}) {
  const idPrefix = useId();
  const ids = {
    invite: `${idPrefix}-invite`,
    name: `${idPrefix}-name`,
    username: `${idPrefix}-username`,
    password: `${idPrefix}-password`,
    heading: `${idPrefix}-heading`,
    submit: `${idPrefix}-submit`,
  } satisfies Record<FocusTarget, string>;
  const { step } = draft;
  const onProfile = step === 'profile';
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  // The server wants an invite code even though the config did not say so, or has not loaded.
  const [inviteWanted, setInviteWanted] = useState(false);
  const showInviteCode = config.invite_code_required || inviteWanted;
  const [replaced, setReplaced] = useState<{ username: string; by: string } | null>(null);
  const [moved, setMoved] = useState<'on' | 'back' | null>(null);
  const username = useUsernameCheck(draft.username, draft.inviteCode, !onProfile && !busy);
  const maybeTheirs =
    draft.takenUsername !== null && draft.takenUsername === checkableUsername(draft.username);
  const taken =
    username.status.state === 'taken'
      ? usernameTakenText(draft.username, username.status.suggestion, maybeTheirs)
      : undefined;

  const [checking, setChecking] = useState(false);
  const pendingCheck = useRef<AbortController | null>(null);
  useEffect(() => () => pendingCheck.current?.abort(), []);

  // Set together with the step or error it belongs to, so the field is on screen by then.
  const [focus, setFocus] = useState<{ on: FocusTarget } | null>(null);
  const focusId = focus && ids[focus.on];
  useLayoutEffect(() => {
    if (focus && focusId) document.getElementById(focusId)?.focus();
  }, [focus, focusId]);

  // Focus stays silent when it is already on the field with the problem, so problems are also
  // announced. Numbered, because the same one again has to be announced again.
  const [spoken, setSpoken] = useState<{ text: string; number: number } | null>(null);
  const spokenCount = useRef(0);
  function say(text: string) {
    spokenCount.current += 1;
    setSpoken({ text, number: spokenCount.current });
  }

  function show(found: AuthFieldErrors) {
    setErrors(found);
    const first = FIELD_ORDER.find(({ field }) => found[field]);
    if (!first) return;
    setFocus({ on: first.id });
    say(found[first.field]!);
  }

  function goTo(next: SignupDraft['step']) {
    if (next === step) return;
    setMoved(next === 'profile' ? 'back' : 'on');
    onDraft((current) => atStep(current, next));
  }

  /** Puts a refusal beside the field it is about, on the step that field is on. */
  function refuse(reason: { code?: string; message: string }) {
    const refusal = signupRefusal(reason, draft);
    setMessage(refusal.message);
    if (refusal.fieldErrors.inviteCode) setInviteWanted(true);
    if (refusal.step) goTo(refusal.step);
    show(refusal.fieldErrors);
  }

  // When the second step opened. Its button is where Continue was, so the second tap of a double tap
  // would create the account. Typing shows that the person has seen the step.
  const justOpenedAt = useRef<number | null>(null);

  /** Typing changes what is being checked, so the answer on its way no longer counts. */
  function edit(change: (current: SignupDraft) => SignupDraft, cleared: AuthFieldErrors) {
    justOpenedAt.current = null;
    pendingCheck.current?.abort();
    setChecking(false);
    setMessage(null);
    setSpoken(null);
    setErrors((current) => ({ ...current, ...cleared }));
    onDraft(change);
  }

  function editUsername(value: string) {
    const problem = usernameTypingProblem(value) ?? undefined;
    edit((current) => withUsername(current, value), { username: problem });
    // Once, not again for every letter that follows.
    if (problem && problem !== errors.username) say(problem);
  }

  async function goOn() {
    const found = profileStepErrors(draft, { inviteCodeRequired: showInviteCode });
    setMessage(null);
    setErrors(found);
    if (Object.keys(found).length > 0) return show(found);

    const check = new AbortController();
    pendingCheck.current = check;
    setChecking(true);
    const asked = checkableUsername(draft.username);
    const result = await checkSignup(
      {
        inviteCode: draft.inviteCode,
        displayName: draft.displayName,
        username: asked ?? undefined,
      },
      check.signal,
    );
    if (check.signal.aborted) return;
    setChecking(false);
    if (result.kind === 'refused') return refuse(result);
    if (result.kind === 'unreachable') return setMessage(result.message);
    if (result.kind === 'answered' && result.answer.display_name_available === false)
      return refuse({ code: 'display_name_taken', message: '' });
    arrive(asked, result);
  }

  /** What is left to do once the username is settled. */
  const afterUsername = (): FocusTarget =>
    validateNewPassword(draft.password) ? 'password' : 'submit';

  /** Opens the second step on whatever still needs the person. */
  function arrive(asked: string | null, result: SignupCheckResult) {
    const answer = result.kind === 'answered' ? result.answer : null;
    const free = answer?.username_suggestion ?? null;
    const taken = answer?.username_available === false;
    username.learn(asked, result);
    let settled = asked !== null && !taken;
    // A suggested username that is taken gives way to a free one like it; a chosen one never does.
    if (asked && taken && free && !draft.usernameChosen) {
      setReplaced({ username: asked, by: free });
      onDraft((current) => ({ ...current, username: free }));
      username.free(free);
      settled = true;
    }
    justOpenedAt.current = performance.now();
    goTo('sign-in');
    setFocus({ on: settled ? afterUsername() : 'username' });
  }

  function goBack() {
    setErrors({});
    setMessage(null);
    setSpoken(null);
    goTo('profile');
    setFocus({ on: 'heading' });
  }
  useSecondStepBack(!onProfile, busy, goBack);

  async function createAccount() {
    const found = signInStepErrors(draft);
    if (taken) found.username = taken;
    setMessage(null);
    setErrors(found);
    if (Object.keys(found).length > 0) return show(found);

    // Phone alerts start on for each account; this tap is the only chance to ask permission.
    requestPhonePushPermissionFromTap();
    onBusy(true);
    // Only the server knows whether the invite code is still right, so leave that to it.
    const result = await submitAuthForm('create-account', draft, {
      ...config,
      invite_code_required: false,
    });
    if (result.ok) {
      await closeSecondStep();
      return onCreated(result);
    }
    onBusy(false);
    const asked = checkableUsername(draft.username);
    if (result.code === 'username_taken' && asked) {
      username.taken(asked);
      onDraft((current) => ({ ...current, takenUsername: asked }));
      setFocus({ on: 'username' });
      return;
    }
    refuse(result);
  }

  // Not when the check found that registering would be refused, which shows above the button.
  const unchecked = username.status.state === 'unknown' && !username.refusal;

  /** Extra help under the username, when there is something to say. */
  function usernameNote(): string | null {
    if (!draft.username) return USERNAME_RULE;
    if (unchecked) return UNCHECKED;
    if (replaced?.by === draft.username) return `@${replaced.username} is taken. This one is free.`;
    return null;
  }

  /** What a screen reader hears about the username once it has been checked. */
  function usernameNews(): string {
    const { status } = username;
    const name = draft.username.trim().toLowerCase();
    if (status.state === 'free') return `@${name} is available.`;
    if (status.state === 'taken')
      return [taken, status.suggestion && `@${status.suggestion} is available.`]
        .filter(Boolean)
        .join(' ');
    return unchecked ? UNCHECKED : '';
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || checking) return;
    if (onProfile) return void goOn();
    const openedAt = justOpenedAt.current;
    if (openedAt !== null && performance.now() - openedAt < DOUBLE_TAP_MS) return;
    void createAccount();
  }

  const working = busy || checking;
  // On the second step a check can still find out that registering would be refused.
  const problem = message ?? (onProfile ? null : username.refusal);
  const { number, title } = SIGNUP_STEPS[step];

  return (
    <>
      <header className="signup-header">
        {!onProfile && (
          <button
            type="button"
            className="signup-back"
            aria-label="Back to your profile"
            disabled={busy}
            onClick={goBack}
          >
            <Icon name="chevron-left" />
          </button>
        )}
        <h2 id={ids.heading} tabIndex={-1}>
          <span className="signup-count">Step {number} of 2</span> <span>{title}</span>
        </h2>
        <span className="signup-progress" data-step={number} aria-hidden="true" />
      </header>
      {/* Says where the person is when focus goes straight to a field of the second step. */}
      <p className="sr-only" role="status">
        {onProfile ? '' : `Step ${number} of 2: ${title}`}
      </p>
      <p className="sr-only" role="status">
        {onProfile ? '' : usernameNews()}
      </p>
      <p className="sr-only" role="status">
        {spoken && <span key={spoken.number}>{spoken.text}</span>}
      </p>

      {/* A form for each step, so password managers see the username and password by themselves. */}
      <form
        key={step}
        className="signup-form"
        data-moved={moved ?? undefined}
        aria-labelledby={ids.heading}
        noValidate
        onKeyDown={advanceOnEnter}
        onSubmit={submit}
      >
        {onProfile ? (
          <SignupProfileFields
            ids={ids}
            draft={draft}
            errors={errors}
            showInviteCode={showInviteCode}
            onInviteCode={(inviteCode) =>
              edit((current) => ({ ...current, inviteCode }), { inviteCode: undefined })
            }
            onDisplayName={(name) =>
              edit((current) => withProfileName(current, name), { displayName: undefined })
            }
          />
        ) : (
          <SignupSignInFields
            ids={ids}
            draft={draft}
            errors={{ ...errors, username: taken ?? errors.username }}
            status={username.status}
            note={usernameNote()}
            onSignIn={maybeTheirs ? () => onSignIn(draft.username, draft.password) : undefined}
            onUsername={editUsername}
            onUseSuggestion={(value) => {
              username.free(value);
              edit((current) => withUsername(current, value), { username: undefined });
              setFocus({ on: afterUsername() });
            }}
            onPassword={(password) =>
              edit((current) => ({ ...current, password }), { password: undefined })
            }
          />
        )}

        <div className="auth-error-region" aria-live="polite" aria-atomic="true">
          {problem && (
            <p className="inline-error" role="alert">
              {problem}
            </p>
          )}
        </div>

        {/* Not `disabled` while it works, which would drop keyboard focus. */}
        <button
          id={ids.submit}
          type="submit"
          className="auth-submit"
          aria-disabled={working || undefined}
          aria-busy={working}
        >
          {working && <Spinner />}
          <span>
            {busy
              ? 'Creating account…'
              : checking
                ? 'Checking…'
                : onProfile
                  ? 'Continue'
                  : 'Create account'}
          </span>
        </button>

        {onProfile && (
          <button type="button" className="auth-sample-profile" onClick={onSampleProfile}>
            <Icon name="eye" />
            See a sample profile
          </button>
        )}
      </form>
    </>
  );
}
