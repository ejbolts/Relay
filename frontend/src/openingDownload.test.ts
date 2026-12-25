import { expect, it } from 'vitest';

const sources = import.meta.glob<string>(['./*.ts', './*.tsx', '!./*.test.*'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** `type X` or `{ type A, type B }`: nothing is left of such an import in the build. */
function onlyTypes(imported = ''): boolean {
  if (imported.startsWith('type ')) return true;
  const names = /^\{([^}]*)\}$/.exec(imported)?.[1].split(',') ?? [];
  const given = names.map((name) => name.trim()).filter(Boolean);
  return given.length > 0 && given.every((name) => name.startsWith('type '));
}

/** Every source file that `file` brings with it: its imports, except types and `import()`. */
function withImports(file: string, found = new Set<string>()): Set<string> {
  if (found.has(file)) return found;
  found.add(file);
  for (const [, imported, path] of sources[file].matchAll(
    /^(?:import|export)\s+(?:([^'";]*?)\s+from\s+)?'(\.\/[^']+)'/gm,
  )) {
    if (onlyTypes(imported)) continue;
    const next = [`${path}.ts`, `${path}.tsx`].find((name) => name in sources);
    if (next) withImports(next, found);
  }
  return found;
}

const opening = withImports('./App.tsx', withImports('./main.tsx'));

// Every kilobyte before Home is a fiftieth of a second on a poor connection. What these files
// hold is only needed after a tap, so they load later (`lazyScreens.tsx`). An import in a file
// that Home uses, however small, brings the whole file back into the opening download.
it.each([
  ['TrendChart.tsx', 'the full trend chart; the cards have small ones of their own'],
  ['FollowNotifications.tsx', 'the rows of the inbox'],
  ['ZoomablePhoto.tsx', 'zooming in the photo viewer'],
  ['bundledReleaseHistory.ts', "the text of What's new"],
  ['PasswordChangeRequired.tsx', 'the form after a password reset'],
])('opens Home without %s (%s)', (file) => {
  expect([...opening]).toContain('./TodayScreen.tsx');
  expect(Object.keys(sources)).toContain(`./${file}`);
  expect([...opening]).not.toContain(`./${file}`);
});
