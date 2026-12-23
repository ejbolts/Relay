import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RollingNumber } from './RollingNumber';

const digits = (value: string) =>
  [
    ...renderToStaticMarkup(<RollingNumber value={value} />).matchAll(
      /rolling-digit ([^"]*)" style="--digit:(\d)/g,
    ),
  ]
    .map(([, unused, digit]) => (unused ? '-' : digit))
    .join('');

describe('RollingNumber', () => {
  it('keeps the units in the same place whatever the length, so each digit rolls', () => {
    expect(digits('55')).toBe('--55');
    expect(digits('135')).toBe('-135');
    expect(digits('0')).toBe('---0');
    expect(digits('1,250')).toBe('1250');
  });

  it('reads as the plain number once', () => {
    const page = renderToStaticMarkup(<RollingNumber value="67.5" />);
    expect(page.replace(/<[^>]*>/g, '')).toBe('67.5');
    expect(page).toContain('data-fraction="5"');
  });
});
