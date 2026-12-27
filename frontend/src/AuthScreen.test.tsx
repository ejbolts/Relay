import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AuthScreen } from './AuthScreen';
import relayLogo from './assets/relay-logo.webp';
import type { AuthConfig } from './types';

const open: AuthConfig = { registration_open: true, invite_code_required: false };

/** Lower-cased so assertions do not depend on how React cases attribute names. */
function render(config: AuthConfig | null, initialMode?: 'sign-in' | 'create-account') {
  return renderToStaticMarkup(
    <AuthScreen config={config} onAuthenticated={vi.fn()} initialMode={initialMode} />,
  ).toLowerCase();
}

describe('AuthScreen', () => {
  it('keeps a waiting friend invite out of the sign-in and create-account forms', () => {
    expect(render(open)).not.toContain('friend request');
    vi.stubGlobal('window', {
      sessionStorage: { getItem: () => 'd7131000-7937-40be-b8ee-8b02800f5a36' },
    });
    try {
      expect(render(open)).not.toContain('friend request');
      expect(render(open, 'create-account')).not.toContain('friend request');
      expect(render({ ...open, registration_open: false })).not.toContain('friend request');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('renders the branded sign-in form with accessible, autofill-friendly fields', () => {
    const markup = render(open);

    expect(markup).toContain('relay');
    expect(markup).toContain(`src="${relayLogo}"`);
    expect(markup).toContain('role="tablist"');
    expect(markup).toContain('autocomplete="current-password"');
    expect(markup).toContain('autocomplete="username"');
    expect(markup).toContain('inputmode="text"');
    expect(markup).not.toContain('type="email"');
    expect(markup).toContain('type="password"');
    expect(markup).toContain('aria-live="polite"');
    expect(markup).not.toContain('autocomplete="name"');
    expect(markup).not.toContain('invite code');
    expect(markup).toMatch(/<label for="[^"]+">username<\/label>/);
    expect(markup).toContain('>sign in</span>');
  });

  it('opens account creation on the profile step, without a username or password field', () => {
    const markup = render(open, 'create-account');

    expect(markup).toMatch(/step 1 of 2.*your profile/);
    expect(markup).toContain('autocomplete="name"');
    expect(markup).toContain('maxlength="80"');
    expect(markup).toContain('what friends see on your profile.');
    expect(markup).toContain('how friends will see you');
    expect(markup).toContain('>continue</span>');
    // Password managers pair the username and password, so neither shows before its own step.
    expect(markup).not.toContain('autocomplete="username"');
    expect(markup).not.toContain('type="password"');
    expect(markup).not.toContain('new profiles are public');
  });

  it('only asks for an invite code when the server requires one', () => {
    expect(render({ ...open, invite_code_required: true }, 'create-account')).toContain(
      'invite code',
    );
    expect(render(open, 'create-account')).not.toContain('invite code');
  });

  it('marks account creation unavailable when registration is closed', () => {
    const markup = render(
      { registration_open: false, invite_code_required: false },
      'create-account',
    );

    // The reason shows only once the unavailable tab is tapped.
    expect(markup).not.toContain('new accounts are closed');
    expect(markup).toMatch(/<button[^>]*role="tab"[^>]*aria-disabled="true"[^>]*>create account/);
    // A closed server always shows the sign-in form, even if create-account was requested.
    expect(markup).toContain('autocomplete="current-password"');
    expect(markup).not.toContain('autocomplete="name"');
  });

  it('falls back to a usable form while the config is still loading', () => {
    expect(render(null)).toContain('>sign in</span>');
  });
});
