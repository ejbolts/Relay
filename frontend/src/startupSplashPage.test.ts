import { expect, it } from 'vitest';
import { showSplashFirst } from '../vite.config';

it('lets the page draw the logo before the stylesheet arrives', () => {
  const link = '<link rel="stylesheet" crossorigin href="/assets/index-1.css">';
  const page = `<html><head><title>Relay</title>${link}</head><body><div id="root"></div></body></html>`;
  const moved = showSplashFirst(page);
  expect(moved).toBe(
    `<html><head><title>Relay</title></head><body><div id="root"></div>${link}\n</body></html>`,
  );
  // Already moved: left alone.
  expect(showSplashFirst(moved)).toBe(moved);
});
