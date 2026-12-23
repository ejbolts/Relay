// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { AuthScreen } from './AuthScreen';

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <AuthScreen
        config={{ registration_open: true, invite_code_required: false }}
        onAuthenticated={vi.fn()}
        initialMode="create-account"
      />,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const buttonNamed = (name: string) =>
  [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === name)!;
const click = (element: HTMLElement) => act(async () => element.click());

async function type(name: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('account creation help', () => {
  /** What a field's own description says, as a screen reader reads it. */
  const description = (name: string) =>
    container
      .querySelector(`input[name="${name}"]`)!
      .getAttribute('aria-describedby')!
      .split(' ')
      .map((id) => document.getElementById(id)!.textContent)
      .join(' ');

  it('explains the profile name and username in plain sight', async () => {
    expect(description('name')).toBe('What friends see on your profile.');

    vi.spyOn(api.auth, 'signupCheck').mockResolvedValue({ username_available: true });
    await type('name', 'Sam Sample');
    await click(buttonNamed('Continue'));
    expect(description('username')).toBe(
      "You'll sign in with this. Friends can use it to find you.",
    );
    expect(description('password')).toBe('At least 10 characters.');
  });

  it('previews a sample profile as Sam Sample, then with the names typed', async () => {
    await click(buttonNamed('See a sample profile'));
    const dialog = () => document.querySelector('dialog.sample-profile-dialog');
    expect(dialog()?.querySelector('.sample-profile-name')?.textContent).toBe('Sam Sample');
    expect(dialog()?.querySelector('.sample-profile-username')?.textContent).toBe('@sam.sample');
    expect(dialog()?.querySelector('.profile-avatar')?.textContent).toBe('S');
    await click(buttonNamed('Close'));
    expect(dialog()).toBeNull();

    await type('name', '  Jordan   Reyes ');
    await click(buttonNamed('See a sample profile'));
    expect(dialog()?.querySelector('.sample-profile-name')?.textContent).toBe('Jordan Reyes');
    expect(dialog()?.querySelector('.sample-profile-username')?.textContent).toBe('@jordan.reyes');
    expect(dialog()?.querySelector('.profile-avatar')?.textContent).toBe('J');
  });
});
