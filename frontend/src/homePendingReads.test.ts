import { expect, it } from 'vitest';
import { NO_HOME_READS_SHOWN, pendingHomeReads, withHomeReadsShown } from './homePendingReads';

it('marks reads as shown and keeps the same object when nothing changes', () => {
  const some = withHomeReadsShown(NO_HOME_READS_SHOWN, 'records');
  expect(some).toEqual({ workouts: false, records: true, checkIns: false });
  expect(withHomeReadsShown(some, 'records')).toBe(some);
  expect(withHomeReadsShown(some, 'workouts', 'checkIns')).toEqual({
    workouts: true,
    records: true,
    checkIns: true,
  });
});

it('reports the reads still on their way', () => {
  const some = withHomeReadsShown(NO_HOME_READS_SHOWN, 'checkIns');
  expect(pendingHomeReads(some)).toEqual({ workouts: true, records: true, checkIns: false });
  expect(pendingHomeReads(withHomeReadsShown(some, 'workouts', 'records'))).toBeUndefined();
});
