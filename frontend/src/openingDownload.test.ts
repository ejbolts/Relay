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
  ['ZoomablePhoto.tsx', 'zooming in the photo viewer'],
  ['bundledReleaseHistory.ts', "the text of What's new"],
  ['PasswordChangeRequired.tsx', 'the form after a password reset'],
  ['exerciseMachines.ts', "an exercise's machines"],
  ['machineWeights.ts', "a machine's own weight steps"],
  ['machineWeightsForm.ts', "the form of a machine's weight steps"],
  ['machineHistory.ts', 'the sets done on a machine'],
])('opens Home without %s (%s)', (file) => {
  expect([...opening]).toContain('./TodayScreen.tsx');
  expect(Object.keys(sources)).toContain(`./${file}`);
  expect([...opening]).not.toContain(`./${file}`);
});

// Home uses one small part of each of these. That part has a file of its own, which the large
// file passes on to the screens that need all of it. Import it from the small file on Home.
it.each([
  ['activeWorkoutSyncDiff.ts', 'workoutDraft.ts'],
  ['authForm.ts', 'authErrorMessage.ts'],
  ['authRules.ts', 'authErrorText.ts'],
  ['cardioForm.ts', 'cardioWorkout.ts'],
  ['cardioTrend.ts', 'cardioDistance.ts'],
  ['friendConnections.ts', 'socialReadAhead.ts'],
  ['motionHooks.ts', 'heightAnimation.ts'],
  ['profileUnlocks.ts', 'moreRewardsLabel.ts'],
  ['splitTargets.ts', 'exerciseSetCredits.ts'],
  ['timeline.ts', 'socialReadAhead.ts'],
  ['trainingBlockForm.ts', 'nextBlock.ts'],
  ['trainingBlockSuggestion.ts', 'trainedWeeks.ts'],
  ['trainTogetherView.ts', 'partnerStart.ts'],
  ['workoutFinish.ts', 'finishedSet.ts'],
  ['WorkoutRestTimer.tsx', 'RestOvertime.tsx'],
  ['workoutSupersets.ts', 'loneSupersets.ts'],
])('opens Home without %s, with only %s', (large, small) => {
  expect([...opening]).toContain(`./${small}`);
  expect(Object.keys(sources)).toContain(`./${large}`);
  expect([...opening]).not.toContain(`./${large}`);
});

// `homeStyles.ts` keeps every rule that the opening code could name. To it, `release-${id}` is the
// start of a class name, so such a React key keeps all `.release-…` rules in the page.
it('gives no React key on Home the look of a class name', () => {
  const keys = [...opening].flatMap((file) =>
    [...sources[file].matchAll(/key=\{[^}\n]*`[^`\n]*[\w]-\$\{[^`\n]*`/g)].map(
      ([key]) => `${file}: ${key}`,
    ),
  );
  expect(keys, 'use a colon: `release:${id}`').toEqual([]);
});
