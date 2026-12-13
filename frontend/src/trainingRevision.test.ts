import { describe, expect, it } from 'vitest';
import { needsTrainingRefresh, revisionChanged } from './trainingRevision';

describe('trainingRevision', () => {
  it('detects revision changes and ignores blank server revisions', () => {
    expect(revisionChanged('rev-1', 'rev-1')).toBe(false);
    expect(revisionChanged(' rev-1 ', 'rev-1')).toBe(false);
    expect(revisionChanged('rev-1', 'rev-2')).toBe(true);
    expect(revisionChanged(null, 'rev-1')).toBe(true);
    expect(revisionChanged('rev-1', null)).toBe(false);
    expect(revisionChanged('rev-1', '   ')).toBe(false);
  });

  it('requires refresh when either revision or calendar date moved', () => {
    expect(
      needsTrainingRefresh({
        knownRevision: 'rev-1',
        serverRevision: 'rev-1',
        cachedDate: '2026-11-22',
        today: '2026-11-22',
      }),
    ).toBe(false);

    expect(
      needsTrainingRefresh({
        knownRevision: 'rev-1',
        serverRevision: 'rev-2',
        cachedDate: '2026-11-22',
        today: '2026-11-22',
      }),
    ).toBe(true);

    expect(
      needsTrainingRefresh({
        knownRevision: 'rev-1',
        serverRevision: 'rev-1',
        cachedDate: '2026-11-21',
        today: '2026-11-22',
      }),
    ).toBe(true);
  });
});
