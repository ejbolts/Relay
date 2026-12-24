// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { restoreDialogOpener } from './dialogFocus';

beforeEach(() => {
  document.body.innerHTML = `
    <button id="plain">Plain</button>
    <details id="menu">
      <summary id="menu-button">More</summary>
      <button id="item">Swap exercise</button>
    </details>
    <dialog id="dialog"></dialog>`;
});
afterEach(() => (document.body.innerHTML = ''));

const element = (id: string) => document.getElementById(id)!;
const close = (openerId: string) =>
  restoreDialogOpener(element(openerId), element('dialog') as HTMLDialogElement);

describe('focus after a popup closes', () => {
  it('goes back to the button that opened it', () => {
    close('plain');
    expect(document.activeElement).toBe(element('plain'));
  });

  it("goes to a menu's own button when the menu has closed around the item", () => {
    close('item');
    expect(document.activeElement).toBe(element('menu-button'));
  });

  it('goes to the item while its menu is still open', () => {
    element('menu').setAttribute('open', '');
    close('item');
    expect(document.activeElement).toBe(element('item'));
  });

  it("goes to a menu's button that opened the popup itself", () => {
    close('menu-button');
    expect(document.activeElement).toBe(element('menu-button'));
  });

  it('stays on a control that has taken it meanwhile', () => {
    element('plain').focus();
    close('item');
    expect(document.activeElement).toBe(element('plain'));
  });
});
