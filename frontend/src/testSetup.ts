import { beforeAll } from 'vitest';
import { loadAllLazyComponents } from './lazyComponent';

// The app downloads some screens and dialogs only when they are needed (`lazyScreens.tsx`). Tests
// load them all before their first test, so they render at once, as they do once prefetched.
// Before the split these files loaded with the test file's imports, which have no time limit;
// with many test files at once, loading them can take longer than a hook's usual 10 s.
beforeAll(() => loadAllLazyComponents(), 120_000);
