import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { submitAuthForm, type AuthSubmitResult } from './authForm';
import type { AuthFieldErrors } from './authRules';
import { Spinner } from './AuthField';
import { advanceOnEnter } from './authFields';
import { Icon } from './Icon';
import { requestPhonePushPermissionFromTap } from './push';
import { checkSignup, type SignupCheckResult } from './signupCheck';
import {
  checkableUsername,
  profileStepErrors,
  SIGNUP_STEPS,
  signInStepErrors,
  signupRefusal,
  usernameTakenText,
  usernameTypingProblem,
  withProfileName,
  withUsername,
  type SignupDraft,
} from './signupRules';
import { SignupProfileFields, SignupSignInFields, type SignupFieldIds } from './SignupSteps';
import type { AuthConfig } from './types';
import { useUsernameCheck, type UsernameStatus } from './useUsernameCheck';

type Created = Extract<AuthSubmitResult, { ok: true }>;
type FocusTarget = keyof SignupFieldIds | 'heading' | 'submit';

const FIELD_ORDER: { field: keyof AuthFieldErrors; id: keyof SignupFieldIds }[] = [
  { field: 'inviteCode', id: 'invite' },
  { field: 'displayName', id: 'name' },
  { field: 'username', id: 'username' },
  { field: 'password', id: 'password' },
];

function availabilityMessage(username: string, status: UsernameStatus): string {
  if (status.state === 'free') return `@${username} is available.`;
  if (status.state === 'taken') {
    const taken = usernameTakenText(username, status.suggestion);
    return status.suggestion ? `${taken} @${status.suggestion} is available.` : taken;
  }
  if (status.state === 'unknown') return "Couldn't check the username. You can still go on.";
  return '';
}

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
  onSampleProfile,
}: {
  draft: SignupDraft;
  onDraft: (update: (draft: SignupDraft) => SignupDraft) => void;
  config: AuthConfig;
  /** The account is being created, or the screen is leaving. */
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onCreated: (result: Created) => Promise<void>;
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

  const [checking, setChecking] = useState(false);
  const pendingCheck = useRef<AbortController | null>(null);
  useEffect(() => () => pendingCheck.current?.abort(), []);

  // Set together with the step or error it belongs to, so the field is on screen by then.
  const [focus, setFocus] = useState<{ on: FocusTarget } | null>(null);
  const focusId = focus && ids[focus.on];
  useLayoutEffect(() => {
    if (focus && focusId) document.getElementById(focusId)?.focus();
  }, [focus, focusId]);

  function show(found: AuthFieldErrors) {
    setErrors(found);
    const first = FIELD_ORDER.find(({ field }) => found[field]);
    if (first) setFocus({ on: first.id });
  }

  function goTo(next: SignupDraft['step']) {
    if (next === step) return;
    setMoved(next === 'profile' ? 'back' : 'on');
    onDraft((current) => ({ ...current, step: next }));
  }

  /** Puts a refusal beside the field it is about, on the step that field is on. */
  function refuse(reason: { code?: string; message: string }) {
    const refusal = signupRefusal(reason, draft);
    setMessage(refusal.message);
    if (refusal.fieldErrors.inviteCode) setInviteWanted(true);
    if (refusal.step) goTo(refusal.step);
    show(refusal.fieldErrors);
  }

  /** Typing changes what is being checked, so the answer on its way no longer counts. */
  function edit(change: (current: SignupDraft) => SignupDraft, cleared: AuthFieldErrors) {
    pendingCheck.current?.abort();
    setChecking(false);
    setMessage(null);
    setErrors((current) => ({ ...current, ...cleared }));
    onDraft(change);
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
  const afterUsername = (): FocusTarget => (draft.password ? 'submit' : 'password');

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
    goTo('sign-in');
    setFocus({ on: settled ? afterUsername() : 'username' });
  }

  function goBack() {
    setErrors({});
    setMessage(null);
    goTo('profile');
    setFocus({ on: 'heading' });
  }

  async function createAccount() {
    const found = signInStepErrors(draft);
    if (username.status.state === 'taken')
      found.username = usernameTakenText(draft.username, username.status.suggestion);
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
    if (result.ok) return onCreated(result);
    onBusy(false);
    if (result.code === 'username_taken') {
      const asked = checkableUsername(draft.username);
      if (asked) username.taken(asked);
      setFocus({ on: 'username' });
      return;
    }
    refuse(result);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || checking) return;
    void (onProfile ? goOn() : createAccount());
  }

  const working = busy || checking;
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
        {onProfile ? '' : availabilityMessage(draft.username.trim().toLowerCase(), username.status)}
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
            errors={errors}
            status={username.status}
            replacedUsername={replaced?.by === draft.username ? replaced.username : null}
            onUsername={(value) =>
              edit((current) => withUsername(current, value), {
                username: usernameTypingProblem(value) ?? undefined,
              })
            }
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
          {message && (
            <p className="inline-error" role="alert">
              {message}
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
