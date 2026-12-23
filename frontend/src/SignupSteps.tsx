import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { MIN_PASSWORD_LENGTH, type AuthFieldErrors } from './authRules';
import { AuthField } from './AuthField';
import { describedBy } from './authFields';
import { Icon } from './Icon';
import { PasswordInput } from './PasswordInput';
import { profileInitial } from './profileDisplay';
import {
  checkableUsername,
  MAX_INVITE_CODE_LENGTH,
  MAX_PROFILE_NAME_LENGTH,
  PROFILE_NAME_HINT,
  SIGNUP_USERNAME_HINT,
  type SignupDraft,
} from './signupRules';
import type { UsernameStatus } from './useUsernameCheck';

export interface SignupFieldIds {
  invite: string;
  name: string;
  username: string;
  password: string;
}

/** How friends will see the account so far. */
function SignupPreview({ draft, id }: { draft: SignupDraft; id: string }) {
  const name = draft.displayName.trim().replace(/\s+/g, ' ');
  const username = checkableUsername(draft.username);
  return (
    <div className="signup-preview" role="group" aria-labelledby={id}>
      <span className="profile-avatar signup-preview-avatar" aria-hidden="true">
        {name ? profileInitial({ display_name: name, username: '' }) : <Icon name="user" />}
      </span>
      <div className="signup-preview-copy">
        <small id={id}>How friends will see you</small>
        <strong className={name ? undefined : 'is-empty'}>{name || 'Your name'}</strong>
        <span>
          {username ? `@${username}` : name ? 'You choose your @username next' : '@username'}
        </span>
      </div>
    </div>
  );
}

export function SignupProfileFields({
  ids,
  draft,
  errors,
  showInviteCode,
  onInviteCode,
  onDisplayName,
}: {
  ids: SignupFieldIds;
  draft: SignupDraft;
  errors: AuthFieldErrors;
  showInviteCode: boolean;
  onInviteCode: (value: string) => void;
  onDisplayName: (value: string) => void;
}) {
  return (
    <>
      {showInviteCode && (
        <AuthField id={ids.invite} label="Invite code" error={errors.inviteCode}>
          <input
            id={ids.invite}
            name="invite-code"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            required
            maxLength={MAX_INVITE_CODE_LENGTH}
            value={draft.inviteCode}
            aria-invalid={Boolean(errors.inviteCode)}
            aria-describedby={describedBy(ids.invite, errors.inviteCode)}
            onChange={(event) => onInviteCode(event.target.value)}
          />
        </AuthField>
      )}
      <AuthField
        id={ids.name}
        label="Profile name"
        error={errors.displayName}
        hint={PROFILE_NAME_HINT}
      >
        <input
          id={ids.name}
          name="name"
          type="text"
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="next"
          required
          maxLength={MAX_PROFILE_NAME_LENGTH}
          placeholder="Sam Sample"
          value={draft.displayName}
          aria-invalid={Boolean(errors.displayName)}
          aria-describedby={describedBy(ids.name, errors.displayName, PROFILE_NAME_HINT)}
          onChange={(event) => onDisplayName(event.target.value)}
        />
      </AuthField>
      <SignupPreview draft={draft} id={`${ids.name}-preview`} />
    </>
  );
}

/** The result of the check, beside the label. The form announces it to screen readers. */
function UsernameState({ status }: { status: UsernameStatus }) {
  if (status.state === 'checking') return <span className="signup-availability">Checking…</span>;
  if (status.state === 'free')
    return (
      <span className="signup-availability is-free">
        <Icon name="check" />
        Available
      </span>
    );
  if (status.state === 'taken')
    return (
      <span className="signup-availability is-taken">
        <Icon name="close" />
        Taken
      </span>
    );
  return null;
}

/** Whether the field is too narrow to show all of its text. */
function useCutOff(input: RefObject<HTMLInputElement | null>, text: string): boolean {
  const [cutOff, setCutOff] = useState(false);
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    const measure = () => setCutOff(field.scrollWidth > field.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(field);
    return () => observer.disconnect();
  }, [input, text]);
  return cutOff;
}

/** How much of a long suggestion always shows. Its ending is what sets it apart. */
const SUGGESTION_ENDING = 6;

function UseSuggestion({ username, onUse }: { username: string; onUse: () => void }) {
  return (
    <button type="button" className="signup-way" aria-label={`Use ${username}`} onClick={onUse}>
      <span>Use</span>
      <span className="signup-way-name">
        <span>{username.slice(0, -SUGGESTION_ENDING)}</span>
        <span>{username.slice(-SUGGESTION_ENDING)}</span>
      </span>
    </button>
  );
}

export function SignupSignInFields({
  ids,
  draft,
  errors,
  status,
  note,
  onSignIn,
  onUsername,
  onUseSuggestion,
  onPassword,
}: {
  ids: SignupFieldIds;
  draft: SignupDraft;
  errors: AuthFieldErrors;
  status: UsernameStatus;
  /** Extra help under the username. */
  note: string | null;
  /** Offered when the taken username may be the person's own. */
  onSignIn?: () => void;
  onUsername: (value: string) => void;
  onUseSuggestion: (username: string) => void;
  onPassword: (value: string) => void;
}) {
  const suggestion = status.state === 'taken' ? status.suggestion : undefined;
  const usernameError = errors.username;
  const noteId = `${ids.username}-note`;
  const input = useRef<HTMLInputElement>(null);
  const cutOff = useCutOff(input, draft.username);

  function edit() {
    input.current?.focus();
    input.current?.setSelectionRange(draft.username.length, draft.username.length);
  }

  return (
    <>
      <AuthField
        id={ids.username}
        label="Username"
        error={usernameError}
        hint={SIGNUP_USERNAME_HINT}
        labelAction={
          <>
            <UsernameState status={status} />
            {draft.username && (
              <button
                type="button"
                className="signup-edit"
                aria-label="Edit username"
                onClick={edit}
              >
                Edit
              </button>
            )}
          </>
        }
        footer={
          <>
            {note && (
              <small id={noteId} className="auth-hint">
                {note}
              </small>
            )}
            {(suggestion || onSignIn) && (
              <div className="signup-ways">
                {suggestion && (
                  <UseSuggestion username={suggestion} onUse={() => onUseSuggestion(suggestion)} />
                )}
                {onSignIn && (
                  <button type="button" className="signup-way" onClick={onSignIn}>
                    Sign in instead
                  </button>
                )}
              </div>
            )}
          </>
        }
      >
        <div className="auth-handle signup-username">
          <span className="auth-handle-at" aria-hidden="true">
            @
          </span>
          <input
            ref={input}
            id={ids.username}
            name="username"
            type="text"
            inputMode="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            required
            maxLength={32}
            value={draft.username}
            aria-invalid={Boolean(usernameError)}
            aria-describedby={[
              describedBy(ids.username, usernameError, SIGNUP_USERNAME_HINT),
              note && noteId,
            ]
              .filter(Boolean)
              .join(' ')}
            onChange={(event) => onUsername(event.target.value)}
          />
        </div>
        {/* Not with an error, which names a taken one in full. Screen readers read all of the field. */}
        {cutOff && !usernameError && (
          <small className="auth-hint signup-full-username" aria-hidden="true">
            @{draft.username}
          </small>
        )}
      </AuthField>

      <AuthField
        id={ids.password}
        label="Password"
        error={errors.password}
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
      >
        <PasswordInput
          id={ids.password}
          name="password"
          autoComplete="new-password"
          enterKeyHint="go"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={draft.password}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={describedBy(ids.password, errors.password, 'hint')}
          onChange={(event) => onPassword(event.target.value)}
        />
      </AuthField>
    </>
  );
}
