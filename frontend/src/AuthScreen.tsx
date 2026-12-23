import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import {
  DEFAULT_AUTH_CONFIG,
  submitAuthForm,
  type AuthFieldErrors,
  type AuthMode,
} from './authForm';
import { AuthBrand } from './AuthBrand';
import { AuthField, Spinner } from './AuthField';
import { advanceOnEnter, describedBy } from './authFields';
import { CreateAccountForm } from './CreateAccountForm';
import { ForgotPasswordDialog } from './ForgotPasswordDialog';
import { ForgotUsernameDialog } from './ForgotUsernameDialog';
import { queueHomeScreenGuide } from './homeScreenGuideState';
import { queueAppGuide } from './appGuideState';
import { pendingRegistrationInvite } from './friendInvite';
import { motionReduced } from './motion';
import { PasswordInput } from './PasswordInput';
import { requestPhonePushPermissionFromTap } from './push';
import { SampleProfileDialog } from './SampleProfileDialog';
import { newSignup, usernameToSignInWith } from './signupRules';
import type { AuthConfig, User } from './types';

interface AuthScreenProps {
  /** Null while the public config is still loading; the form falls back to safe defaults. */
  config: AuthConfig | null;
  onAuthenticated: (user: User) => Promise<void> | void;
  initialMode?: AuthMode;
  /** Why the screen is showing, such as a session that ended on another device. */
  notice?: string;
  /** Starts the username field, such as the account whose session just ended. */
  initialUsername?: string;
  /** Signed in: the screen plays its exit above the app, then calls `onExited`. */
  exiting?: boolean;
  onExited?: () => void;
}

/** The whole exit: the card closes, the logo glides to the centre and fades, then the screen
 *  fades. Matches the screen animation in auth.css. */
export const AUTH_EXIT_MS = 1500;
const AUTH_EXIT_REDUCED_MS = 250;

/**
 * The logo's glide, as fractions of AUTH_EXIT_MS. It runs through the Web Animations API with
 * measured pixel distances: Safari does not pick up a CSS variable set as its keyframes start.
 */
function brandMarkExit(shift: number): Keyframe[] {
  const centred = `translateY(${shift}px) scale(1.04)`;
  return [
    { offset: 0, transform: 'translateY(0) scale(1)', opacity: 1 },
    {
      offset: 0.24,
      transform: 'translateY(0) scale(1)',
      opacity: 1,
      easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    },
    { offset: 0.6, transform: centred, opacity: 1 },
    { offset: 0.66, transform: centred, opacity: 1, easing: 'ease-in' },
    // Gone before the screen starts fading at 82% (auth.css), so it never overlaps the app.
    { offset: 0.8, transform: `translateY(${shift}px) scale(1.1)`, opacity: 0 },
    { offset: 1, transform: `translateY(${shift}px) scale(1.1)`, opacity: 0 },
  ];
}

export function AuthScreen({
  config,
  onAuthenticated,
  initialMode = 'sign-in',
  notice: arrivalNotice,
  initialUsername = '',
  exiting = false,
  onExited,
}: AuthScreenProps) {
  const effectiveConfig = config ?? DEFAULT_AUTH_CONFIG;
  const registrationOpen = effectiveConfig.registration_open;
  const idPrefix = useId();
  const [requestedMode, setMode] = useState<AuthMode>(initialMode);
  const mode: AuthMode = registrationOpen ? requestedMode : 'sign-in';
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  // Kept here, so what was typed survives a look at the other tab.
  const [signup, setSignup] = useState(() => newSignup(pendingRegistrationInvite() ?? ''));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The arrival notice stays until the person submits the form or switches tab.
  const [notice, setNotice] = useState<string | null>(arrivalNotice ?? null);
  const [closedNoteOpen, setClosedNoteOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [sampleOpen, setSampleOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState<'username' | 'password' | null>(null);

  const screenRef = useRef<HTMLElement>(null);
  const shellTopRef = useRef<number | null>(null);
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;

  useLayoutEffect(() => {
    if (!exiting) return;
    const screen = screenRef.current;
    const shell = screen?.querySelector<HTMLElement>('.auth-shell');
    const mark = screen?.querySelector<HTMLElement>('.auth-brand-mark');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
    const reduced = motionReduced();
    let glide: Animation | undefined;
    if (shell && mark) {
      // The screen is now a fixed overlay; keep the form where it was on screen.
      const offset =
        (shellTopRef.current ?? shell.getBoundingClientRect().top) -
        shell.getBoundingClientRect().top;
      shell.style.transform = `translateY(${offset}px)`;
      if (!reduced && typeof mark.animate === 'function') {
        const box = mark.getBoundingClientRect();
        const shift = window.innerHeight / 2 - (box.top + box.height / 2);
        glide = mark.animate(brandMarkExit(shift), { duration: AUTH_EXIT_MS, fill: 'forwards' });
      }
    }
    const timer = window.setTimeout(
      () => onExitedRef.current?.(),
      reduced ? AUTH_EXIT_REDUCED_MS : AUTH_EXIT_MS,
    );
    return () => {
      window.clearTimeout(timer);
      glide?.cancel();
    };
  }, [exiting]);

  const creating = mode === 'create-account';
  const ids = { username: `${idPrefix}-username`, password: `${idPrefix}-password` };

  function switchMode(next: AuthMode) {
    if (submitting || next === mode) return;
    setMode(next);
    // Someone whose own username turned out to be taken may already have an account.
    if (next === 'sign-in' && !username) setUsername(usernameToSignInWith(signup));
    setError(null);
    setNotice(null);
    setFieldErrors({});
  }

  /** From sign-up, when the taken username is the person's own account after all. */
  function signInInstead(theirUsername: string, theirPassword: string) {
    switchMode('sign-in');
    setUsername(theirUsername.trim());
    // Typed or generated moments ago, and perhaps saved nowhere else.
    setPassword(theirPassword);
    window.requestAnimationFrame(() => document.getElementById(ids.password)?.focus());
  }

  /** Signed in: hands over to the app, remembering where the form was for its exit. */
  async function enter(user: User) {
    shellTopRef.current =
      screenRef.current?.querySelector('.auth-shell')?.getBoundingClientRect().top ?? null;
    try {
      await onAuthenticated(user);
    } finally {
      setSubmitting(false);
    }
  }

  async function accountCreated({ user, needsSignIn }: { user: User; needsSignIn?: true }) {
    queueHomeScreenGuide(user.id);
    queueAppGuide(user.id);
    if (!needsSignIn) return enter(user);
    // Created, but the sign-in that follows did not go through: finish it from the form.
    setMode('sign-in');
    setSignup(newSignup());
    setUsername(user.username);
    setPassword('');
    setNotice('Account created. Sign in with your password.');
    setSubmitting(false);
    window.requestAnimationFrame(() => document.getElementById(ids.password)?.focus());
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    // Phone alerts start on for each account; this tap is the only chance to ask permission.
    requestPhonePushPermissionFromTap();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    setFieldErrors({});
    const result = await submitAuthForm(
      'sign-in',
      { displayName: '', username, password, inviteCode: '' },
      effectiveConfig,
    );
    if (result.ok) return enter(result.user);
    setSubmitting(false);
    setError(result.message);
    setFieldErrors(result.fieldErrors);
    const firstInvalid = (['username', 'password'] as const).find(
      (field) => result.fieldErrors[field],
    );
    if (firstInvalid)
      window.requestAnimationFrame(() => document.getElementById(ids[firstInvalid])?.focus());
  }

  const busy = submitting || exiting;

  return (
    <main
      ref={screenRef}
      className={`auth-screen${exiting ? ' auth-exiting' : ''}`}
      inert={exiting}
      aria-hidden={exiting || undefined}
    >
      <div className="auth-shell">
        <AuthBrand />
        <section className="auth-card" aria-label="Account access">
          <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button
              type="button"
              role="tab"
              id={`${idPrefix}-tab-sign-in`}
              aria-selected={!creating}
              aria-controls={`${idPrefix}-form`}
              className={!creating ? 'active' : ''}
              onClick={() => switchMode('sign-in')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              id={`${idPrefix}-tab-create`}
              aria-selected={creating}
              aria-controls={`${idPrefix}-form`}
              // Stays tappable while closed, to say why it is unavailable.
              aria-disabled={!registrationOpen}
              className={creating ? 'active' : ''}
              onClick={() =>
                registrationOpen
                  ? switchMode('create-account')
                  : setClosedNoteOpen((current) => !current)
              }
            >
              Create account
            </button>
          </div>

          {!registrationOpen && closedNoteOpen && (
            <p className="auth-note" role="status">
              New accounts are closed on this server. Ask whoever runs it for access.
            </p>
          )}

          {notice && (
            <p className="auth-note" role="status">
              {notice}
            </p>
          )}

          {creating ? (
            <div
              id={`${idPrefix}-form`}
              className="signup"
              role="tabpanel"
              aria-labelledby={`${idPrefix}-tab-create`}
            >
              <CreateAccountForm
                draft={signup}
                onDraft={setSignup}
                config={effectiveConfig}
                busy={busy}
                onBusy={setSubmitting}
                onCreated={accountCreated}
                onSignIn={signInInstead}
                onSampleProfile={() => setSampleOpen(true)}
              />
            </div>
          ) : (
            <form
              id={`${idPrefix}-form`}
              role="tabpanel"
              aria-labelledby={`${idPrefix}-tab-sign-in`}
              noValidate
              onKeyDown={advanceOnEnter}
              onSubmit={(event) => void signIn(event)}
            >
              <AuthField
                id={ids.username}
                label="Username"
                error={fieldErrors.username}
                labelAction={
                  <button
                    type="button"
                    className="auth-forgot"
                    onClick={() => setForgotOpen('username')}
                  >
                    Forgot username?
                  </button>
                }
              >
                <input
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
                  value={username}
                  aria-invalid={Boolean(fieldErrors.username)}
                  aria-describedby={describedBy(ids.username, fieldErrors.username)}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </AuthField>

              <AuthField
                id={ids.password}
                label="Password"
                error={fieldErrors.password}
                labelAction={
                  <button
                    type="button"
                    className="auth-forgot"
                    onClick={() => setForgotOpen('password')}
                  >
                    Forgot password?
                  </button>
                }
              >
                <PasswordInput
                  id={ids.password}
                  name="password"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  required
                  value={password}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={describedBy(ids.password, fieldErrors.password)}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </AuthField>

              <div className="auth-error-region" aria-live="polite" aria-atomic="true">
                {error && (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                )}
              </div>

              <button type="submit" className="auth-submit" disabled={busy} aria-busy={busy}>
                {busy && <Spinner />}
                <span>{busy ? 'Signing in…' : 'Sign in'}</span>
              </button>
            </form>
          )}
          {creating && sampleOpen && (
            <SampleProfileDialog
              displayName={signup.displayName}
              username={signup.username}
              onClose={() => setSampleOpen(false)}
            />
          )}
          {!creating && forgotOpen === 'password' && (
            <ForgotPasswordDialog initialUsername={username} onClose={() => setForgotOpen(null)} />
          )}
          {!creating && forgotOpen === 'username' && (
            <ForgotUsernameDialog onClose={() => setForgotOpen(null)} />
          )}
        </section>
      </div>
    </main>
  );
}
