import { describe, expect, it } from 'vitest';
import { workoutNotesUnsaved } from './workoutNotesSave';

describe('workoutNotesUnsaved', () => {
  it('is false while the notes match those last saved', () => {
    expect(workoutNotesUnsaved('', '')).toBe(false);
    expect(workoutNotesUnsaved('Short on time', 'Short on time')).toBe(false);
  });

  it('is true once the notes are typed, changed or cleared', () => {
    expect(workoutNotesUnsaved('Short on time', '')).toBe(true);
    expect(workoutNotesUnsaved('Short on time, felt strong', 'Short on time')).toBe(true);
    expect(workoutNotesUnsaved('', 'Short on time')).toBe(true);
  });

  it('ignores spaces at either end', () => {
    expect(workoutNotesUnsaved('Short on time  ', 'Short on time')).toBe(false);
    expect(workoutNotesUnsaved('   ', '')).toBe(false);
  });
});
